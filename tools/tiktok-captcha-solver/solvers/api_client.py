"""Remote solving: the interface solvers call, typed errors and the shared HTTP layer.

Every backend returns *proportions* (0..1) or an angle, so solvers map results onto
whatever on-screen box they used:
- slide:    target left edge / puzzle width
- rotate:   slider angle in degrees (0..360)
- object3d: 2 points on the captcha image
- icon:     ordered points on the whole dialog FRAME (IconRequest says how the image sits in it)

HTTP failures are classified so the provider pool can rotate keys:
429 -> rate limited, 402 -> no credit, 401/403 -> bad key, timeout -> retry later,
5xx -> server error; anything else is a provider-level ApiError (next provider).
"""

from __future__ import annotations

import base64
import json
import struct
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any

import requests

from core.config import ApiConfig, ProviderConfig
from core.provider_pool import KeyFailure, ProviderCallError, ProviderKeyError
from core.types import Box, CaptchaType, Point
from solvers.base import SolverError

HTTP_PAYMENT_REQUIRED = 402
HTTP_UNAUTHORIZED = 401
HTTP_FORBIDDEN = 403
HTTP_TOO_MANY_REQUESTS = 429
HTTP_NOT_FOUND = 404
HTTP_SERVER_ERROR_MIN = 500
HTTP_SUCCESS_RANGE = range(200, 300)
RETRY_AFTER_HEADER = "Retry-After"
MODEL_NOT_FOUND_HINT = " → model/URL không tồn tại hoặc hết bản free: sửa Model trong 🔑 Provider & Keys"
ERROR_BODY_PREVIEW_CHARS = 200
INVALID_KEY_MARKERS = ("api_key_invalid", "invalid api key", "api key not valid", "invalid_api_key")
STATUS_FAILURES: dict[int, KeyFailure] = {
    HTTP_TOO_MANY_REQUESTS: KeyFailure.RATE_LIMITED,
    HTTP_PAYMENT_REQUIRED: KeyFailure.NO_CREDIT,
    HTTP_UNAUTHORIZED: KeyFailure.UNAUTHORIZED,
    HTTP_FORBIDDEN: KeyFailure.UNAUTHORIZED,
}

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
PNG_IHDR_SIZE_SLICE = slice(16, 24)
PNG_SIZE_FORMAT = ">II"


class ApiError(SolverError, ProviderCallError):
    """A provider failed or returned an unusable answer (pool: try the next provider)."""


class ApiKeyFailureError(ApiError, ProviderKeyError):
    """The key is rate limited / out of credit / invalid / timed out (pool: try the next key)."""

    def __init__(self, message: str, failure: KeyFailure, retry_after_s: float | None = None) -> None:
        ProviderKeyError.__init__(self, message, failure, retry_after_s)


@dataclass(frozen=True)
class IconRequest:
    """Icon-click inputs: the whole dialog frame plus where the captcha image sits inside it."""

    frame_b64: str
    frame_size: tuple[int, int]
    image_b64: str
    image_size: tuple[int, int]
    image_box: Box  # in frame coordinates
    challenge: str  # prompt text from DOM/OCR; may be empty

    def image_to_frame(self, points: list[Point]) -> list[Point]:
        frame_width, frame_height = self.frame_size
        box = self.image_box
        return [((box.x + x * box.w) / frame_width, (box.y + y * box.h) / frame_height) for x, y in points]


class CaptchaApiProvider(ABC):
    """What solvers call. Implemented by single backends and by the pooled router."""

    name: str = ""
    supported_types: frozenset[CaptchaType] = frozenset()

    def supports(self, captcha_type: CaptchaType) -> bool:
        return captcha_type in self.supported_types

    @abstractmethod
    def solve_slide(self, puzzle_b64: str, piece_b64: str) -> float:
        """Return the piece's target left edge as a proportion of the puzzle width."""

    @abstractmethod
    def solve_rotate(self, outer_b64: str, inner_b64: str) -> float:
        """Return the slider angle in degrees (0..360)."""

    @abstractmethod
    def solve_object3d(self, image_b64: str, size: tuple[int, int]) -> list[Point]:
        """Return 2 click proportions on the image."""

    @abstractmethod
    def solve_icon(self, request: IconRequest) -> list[Point]:
        """Return ordered click proportions on the dialog frame."""


class CaptchaBackend(CaptchaApiProvider):
    """One provider-pool entry bound to one API key."""

    provider_type: str = ""

    def __init__(self, provider: ProviderConfig, api_key: str, api_config: ApiConfig) -> None:
        self._provider = provider
        self._api_key = api_key
        self._api_config = api_config
        self.name = provider.display_name

    @property
    def _timeout_s(self) -> float:
        return self._api_config.timeout_s

    @abstractmethod
    def ping(self) -> str:
        """Cheapest call that proves the key works; returns a short status text."""

    def _unsupported(self, captcha_type: CaptchaType) -> ApiError:
        return ApiError(f"{self.name} không hỗ trợ {captcha_type.label}")


# ---------- HTTP ----------
def _retry_after_s(response: requests.Response) -> float | None:
    raw = response.headers.get(RETRY_AFTER_HEADER, "")
    try:
        return float(raw)
    except ValueError:
        return None  # absent, or an HTTP date we do not bother parsing


def classify_http_failure(status_code: int, body: str) -> KeyFailure | None:
    """Map a non-2xx response to a key failure, or None when the key is not to blame."""
    failure = STATUS_FAILURES.get(status_code)
    if failure is not None:
        return failure
    if status_code >= HTTP_SERVER_ERROR_MIN:
        return KeyFailure.SERVER_ERROR
    lowered = body.lower()
    if any(marker in lowered for marker in INVALID_KEY_MARKERS):
        return KeyFailure.UNAUTHORIZED  # e.g. Gemini answers 400 API_KEY_INVALID
    return None


def describe_error_body(body: str) -> str:
    """The vendor's own error message (JSON `error.message` + `metadata.raw`), else a raw preview.

    Keeps account details such as OpenRouter's `user_id` out of the log.
    """
    try:
        payload = json.loads(body)
    except ValueError:
        return body[:ERROR_BODY_PREVIEW_CHARS]
    error = payload.get("error") if isinstance(payload, dict) else None
    if isinstance(error, str):
        return error[:ERROR_BODY_PREVIEW_CHARS]
    if not isinstance(error, dict) or not isinstance(error.get("message"), str):
        return body[:ERROR_BODY_PREVIEW_CHARS]
    metadata = error.get("metadata")
    raw = metadata.get("raw") if isinstance(metadata, dict) else None
    detail = f"{error['message']} ({raw})" if isinstance(raw, str) else error["message"]
    return detail[:ERROR_BODY_PREVIEW_CHARS]


def raise_for_response(response: requests.Response, provider_name: str) -> None:
    if response.status_code in HTTP_SUCCESS_RANGE:
        return
    message = f"{provider_name} HTTP {response.status_code}: {describe_error_body(response.text)}"
    if response.status_code == HTTP_NOT_FOUND:
        message += MODEL_NOT_FOUND_HINT
    failure = classify_http_failure(response.status_code, response.text)
    if failure is None:
        raise ApiError(message)
    raise ApiKeyFailureError(message, failure, _retry_after_s(response))


def parse_json_object(response: requests.Response, provider_name: str) -> dict[str, Any]:
    try:
        payload = response.json()
    except ValueError as error:
        preview = response.text[:ERROR_BODY_PREVIEW_CHARS]
        raise ApiError(f"{provider_name} trả về dữ liệu không phải JSON: {preview}") from error
    if not isinstance(payload, dict):
        raise ApiError(f"{provider_name} trả về JSON không hợp lệ: {payload}")
    return payload


def send_request(method: str, url: str, provider_name: str, timeout_s: float, **kwargs: Any) -> dict[str, Any]:
    """HTTP call -> JSON object, with network/status failures mapped onto the pool's error types."""
    try:
        response = requests.request(method, url, timeout=timeout_s, **kwargs)
    except (requests.Timeout, requests.ConnectionError) as error:
        raise ApiKeyFailureError(f"{provider_name} không phản hồi: {error}", KeyFailure.TIMEOUT) from error
    except requests.RequestException as error:
        raise ApiError(f"{provider_name} lỗi request: {error}") from error
    raise_for_response(response, provider_name)
    return parse_json_object(response, provider_name)


def require_number(payload: Any, key: str) -> float:
    value = payload.get(key) if isinstance(payload, dict) else None
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        raise ApiError(f"Phản hồi API thiếu trường số '{key}': {payload}")
    return float(value)


def png_size(image_b64: str) -> tuple[int, int]:
    """Width/height straight from the PNG header (no decode)."""
    header = base64.b64decode(image_b64[:44])  # 44 b64 chars -> 33 bytes, covers the IHDR size fields
    if not header.startswith(PNG_SIGNATURE):
        raise ApiError("Ảnh gửi API không phải PNG")
    width, height = struct.unpack(PNG_SIZE_FORMAT, header[PNG_IHDR_SIZE_SLICE])
    return width, height
