"""Telegram alarm for alert-only mode: tells the streamer a TikTok verification is waiting so they answer it in person.

Only sends messages (text, plus a snapshot of the dialog on the first alarm of each appearance). It never touches
the verification itself. Network errors are logged and swallowed so a dead bot or network never stops the watch loop.

Setup: talk to @BotFather -> /newbot -> copy the token; send any message to the bot, then open
https://api.telegram.org/bot<token>/getUpdates to read your chat id. Test with: python -m core.telegram_alert
"""

from __future__ import annotations

import logging
import os
import threading
import time

import cv2
import numpy as np
import requests

from core.config import AlertConfig

LOGGER = logging.getLogger(__name__)

TELEGRAM_API_BASE = "https://api.telegram.org"
TELEGRAM_TOKEN_ENV_VAR = "TELEGRAM_BOT_TOKEN"
TELEGRAM_CHAT_ID_ENV_VAR = "TELEGRAM_CHAT_ID"
METHOD_SEND_MESSAGE = "sendMessage"
METHOD_SEND_PHOTO = "sendPhoto"
REQUEST_TIMEOUT_S = 10.0
PHOTO_JPEG_QUALITY = 85
PHOTO_FILE_NAME = "verification.jpg"
PHOTO_MIME_TYPE = "image/jpeg"
MAX_CAPTION_CHARS = 1024  # Telegram's caption limit; longer text goes out as a plain message instead
TIMESTAMP_FORMAT = "%H:%M:%S %d/%m/%Y"
TEST_MESSAGE = "✅ Tool cảnh báo xác minh TikTok LIVE đã kết nối Telegram thành công"


def _read_windows_user_env(name: str) -> str:
    """Fallback to HKCU\\Environment so newly saved Windows User env vars work without restarting the parent IDE."""
    try:
        import winreg
    except ImportError:
        return ""
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as key:
            value, _ = winreg.QueryValueEx(key, name)
            return str(value).strip()
    except OSError:
        return ""


def resolve_credentials(config: AlertConfig) -> tuple[str, str]:
    """Bot token + chat id from config, falling back to process env and Windows User env."""
    token = (
        config.telegram_bot_token.strip()
        or os.environ.get(TELEGRAM_TOKEN_ENV_VAR, "").strip()
        or _read_windows_user_env(TELEGRAM_TOKEN_ENV_VAR)
    )
    chat_id = (
        config.telegram_chat_id.strip()
        or os.environ.get(TELEGRAM_CHAT_ID_ENV_VAR, "").strip()
        or _read_windows_user_env(TELEGRAM_CHAT_ID_ENV_VAR)
    )
    return token, chat_id


def is_telegram_configured(config: AlertConfig) -> bool:
    token, chat_id = resolve_credentials(config)
    return bool(token and chat_id)


def with_timestamp(message: str) -> str:
    return f"{message}\n🕒 {time.strftime(TIMESTAMP_FORMAT)}"


def encode_jpeg(frame: np.ndarray) -> bytes | None:
    is_ok, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, PHOTO_JPEG_QUALITY])
    return buffer.tobytes() if is_ok else None


def _api_url(token: str, method: str) -> str:
    return f"{TELEGRAM_API_BASE}/bot{token}/{method}"


def _post_text(token: str, chat_id: str, text: str) -> bool:
    response = requests.post(
        _api_url(token, METHOD_SEND_MESSAGE),
        data={"chat_id": chat_id, "text": text, "disable_notification": False},
        timeout=REQUEST_TIMEOUT_S,
    )
    return response.ok


def _post_photo(token: str, chat_id: str, caption: str, photo: bytes) -> bool:
    response = requests.post(
        _api_url(token, METHOD_SEND_PHOTO),
        data={"chat_id": chat_id, "caption": caption},
        files={"photo": (PHOTO_FILE_NAME, photo, PHOTO_MIME_TYPE)},
        timeout=REQUEST_TIMEOUT_S,
    )
    return response.ok


def deliver(config: AlertConfig, message: str, frame: np.ndarray | None = None, include_timestamp: bool = True) -> bool:
    """Send now (blocking). Photo + caption when a frame is given and allowed, else (or on photo failure) text."""
    token, chat_id = resolve_credentials(config)
    if not token or not chat_id:
        return False
    text = with_timestamp(message) if include_timestamp else message
    try:
        photo = encode_jpeg(frame) if frame is not None and config.telegram_send_photo else None
        if photo is not None and len(text) <= MAX_CAPTION_CHARS and _post_photo(token, chat_id, text, photo):
            return True
        return _post_text(token, chat_id, text)
    except requests.RequestException as error:
        # The URL carries the bot token: log only the error type, never the request itself
        LOGGER.warning("Không gửi được cảnh báo Telegram (%s)", type(error).__name__)
        return False


def send_telegram_alert(
    config: AlertConfig,
    message: str,
    frame: np.ndarray | None = None,
    include_timestamp: bool = True,
) -> None:
    """Fire-and-forget: the watch loop keeps scanning while the message goes out."""
    if not is_telegram_configured(config):
        return
    snapshot = frame.copy() if frame is not None else None
    threading.Thread(target=deliver, args=(config, message, snapshot, include_timestamp), daemon=True).start()


def main() -> int:
    from core.config import load_config

    logging.basicConfig(level=logging.INFO)
    alert = load_config().alert
    if not is_telegram_configured(alert):
        print("Chưa có alert.telegram_bot_token / alert.telegram_chat_id (hoặc biến môi trường TELEGRAM_*)")
        return 1
    is_sent = deliver(alert, TEST_MESSAGE)
    print("Đã gửi tin thử lên Telegram" if is_sent else "Gửi thất bại: kiểm tra token, chat id và mạng")
    return 0 if is_sent else 1


if __name__ == "__main__":
    raise SystemExit(main())

