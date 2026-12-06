"""Telegram alarm for alert-only mode: tells the streamer a TikTok verification is waiting so they answer it in person.

Only sends messages (text, plus a snapshot of the dialog on the first alarm of each appearance). It never touches
the verification itself. Network errors are logged and swallowed so a dead bot or network never stops the watch loop.

Setup: talk to @BotFather -> /newbot -> copy the token; send any message to the bot, then open
https://api.telegram.org/bot<token>/getUpdates to read your chat id. Test with: python -m core.telegram_alert
"""

from __future__ import annotations

import ctypes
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
ALERT_BOX_COLOR_BGR = (0, 215, 255)
ALERT_BOX_TEXT_BGR = (20, 20, 20)
ALERT_BOX_THICKNESS_PX = 3
ALERT_LABEL_FONT_SCALE = 0.55
ALERT_LABEL_THICKNESS_PX = 2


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


SM_CXSCREEN = 0
SM_CYSCREEN = 1


def get_screen_size() -> tuple[int, int] | None:
    """Physical primary monitor resolution (width, height) on Windows, or None."""
    windll = getattr(ctypes, "windll", None)
    if windll is None:
        return None
    try:
        width = int(windll.user32.GetSystemMetrics(SM_CXSCREEN))
        height = int(windll.user32.GetSystemMetrics(SM_CYSCREEN))
        return (width, height) if width > 0 and height > 0 else None
    except (AttributeError, OSError):
        return None


def format_screen_info(capture_size: tuple[int, int] | None = None) -> str:
    monitor = get_screen_size()
    if monitor is not None and capture_size is not None and monitor != capture_size:
        return f"🖥️ Màn hình: {monitor[0]}x{monitor[1]} (khung quét {capture_size[0]}x{capture_size[1]})"
    size = monitor or capture_size
    if size is None:
        return ""
    return f"🖥️ Màn hình: {size[0]}x{size[1]}"


def format_box_coords(
    x: int,
    y: int,
    w: int,
    h: int,
    capture_size: tuple[int, int] | None = None,
) -> str:
    line = f"📐 Vị trí: x={x}, y={y}, w={w}, h={h}"
    screen_line = format_screen_info(capture_size)
    return f"{line}\n{screen_line}" if screen_line else line


def annotate_alert_box(image_bgr: np.ndarray, x: int, y: int, w: int, h: int) -> np.ndarray:
    """Draw a highlight frame and (x, y, w, h) label on a copy of `image_bgr`."""
    annotated = image_bgr.copy()
    img_h, img_w = annotated.shape[:2]
    x1 = max(0, min(img_w - 1, x))
    y1 = max(0, min(img_h - 1, y))
    x2 = max(x1 + 1, min(img_w - 1, x + w))
    y2 = max(y1 + 1, min(img_h - 1, y + h))
    cv2.rectangle(annotated, (x1, y1), (x2, y2), ALERT_BOX_COLOR_BGR, ALERT_BOX_THICKNESS_PX)
    label = f"x={x}, y={y}, {w}x{h}"
    (text_w, text_h), baseline = cv2.getTextSize(
        label, cv2.FONT_HERSHEY_SIMPLEX, ALERT_LABEL_FONT_SCALE, ALERT_LABEL_THICKNESS_PX
    )
    tag_y = y1 - text_h - baseline - 6 if y1 >= text_h + baseline + 8 else y1
    cv2.rectangle(annotated, (x1, tag_y), (min(img_w - 1, x1 + text_w + 8), tag_y + text_h + baseline + 6), ALERT_BOX_COLOR_BGR, -1)
    cv2.putText(
        annotated,
        label,
        (x1 + 4, tag_y + text_h + 2),
        cv2.FONT_HERSHEY_SIMPLEX,
        ALERT_LABEL_FONT_SCALE,
        ALERT_BOX_TEXT_BGR,
        ALERT_LABEL_THICKNESS_PX,
        cv2.LINE_AA,
    )
    return annotated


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

