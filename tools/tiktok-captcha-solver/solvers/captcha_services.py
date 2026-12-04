"""Dedicated captcha-solving services as provider-pool backends.

Endpoint shapes follow each vendor's public docs at the time of writing; if a vendor
changes its API only this file needs to change. base_url comes from the provider entry.
- SadCaptcha (TikTok-specific): POST {base}/{puzzle|rotate|shapes|icon}?licenseKey=KEY
- 2Captcha (human workers):     POST {base}/createTask + /getTaskResult (CoordinatesTask, RotateTask)
- CapSolver (VisionEngine):     POST {base}/createTask, modules slider_1 / rotate_1 (best effort)
"""

from __future__ import annotations

import time
from typing import Any

from core.constants import ProviderType
from core.provider_pool import KeyFailure
from core.types import CaptchaType, Point
from solvers.api_client import (
    ApiError,
    ApiKeyFailureError,
    CaptchaBackend,
    IconRequest,
    png_size,
    require_number,
    send_request,
)

HTTP_POST = "POST"
HTTP_GET = "GET"
ALL_CAPTCHA_TYPES = frozenset({CaptchaType.SLIDE, CaptchaType.ROTATE, CaptchaType.OBJECT_3D, CaptchaType.ICON_CLICK})
PING_OK = "OK"
PING_BALANCE = "OK · số dư {balance}"

# 2Captcha / CapSolver share the createTask error-code vocabulary.
TASK_ERROR_FAILURES: tuple[tuple[str, KeyFailure], ...] = (
    ("BALANCE", KeyFailure.NO_CREDIT),
    ("KEY_DOES_NOT_EXIST", KeyFailure.UNAUTHORIZED),
    ("WRONG_USER_KEY", KeyFailure.UNAUTHORIZED),
    ("INVALID_KEY", KeyFailure.UNAUTHORIZED),
    ("KEY_DENIED", KeyFailure.UNAUTHORIZED),
    ("IP_BANNED", KeyFailure.UNAUTHORIZED),
    ("NO_SLOT", KeyFailure.RATE_LIMITED),
    ("TOO_MANY", KeyFailure.RATE_LIMITED),
    ("RATE_LIMIT", KeyFailure.RATE_LIMITED),
)


def classify_task_error(code: str) -> KeyFailure | None:
    upper = code.upper()
    for marker, failure in TASK_ERROR_FAILURES:
        if marker in upper:
            return failure
    return None


class SadCaptchaBackend(CaptchaBackend):
    provider_type = ProviderType.SADCAPTCHA.value
    supported_types = ALL_CAPTCHA_TYPES
    LICENSE_PARAM = "licenseKey"
    CREDITS_ENDPOINT = "license/credits"

    def _call(self, method: str, endpoint: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        url = f"{self._provider.base_url.rstrip('/')}/{endpoint}"
        params = {self.LICENSE_PARAM: self._api_key}
        return send_request(method, url, self.name, self._timeout_s, json=payload, params=params)

    def ping(self) -> str:
        result = self._call(HTTP_GET, self.CREDITS_ENDPOINT)
        return PING_BALANCE.format(balance=result.get("credits", "?"))

    def solve_slide(self, puzzle_b64: str, piece_b64: str) -> float:
        result = self._call(HTTP_POST, "puzzle", {"puzzleImageB64": puzzle_b64, "pieceImageB64": piece_b64})
        return require_number(result, "slideXProportion")

    def solve_rotate(self, outer_b64: str, inner_b64: str) -> float:
        result = self._call(HTTP_POST, "rotate", {"outerImageB64": outer_b64, "innerImageB64": inner_b64})
        return require_number(result, "angle")

    def solve_object3d(self, image_b64: str, size: tuple[int, int]) -> list[Point]:
        result = self._call(HTTP_POST, "shapes", {"imageB64": image_b64})
        return [
            (require_number(result, "pointOneProportionX"), require_number(result, "pointOneProportionY")),
            (require_number(result, "pointTwoProportionX"), require_number(result, "pointTwoProportionY")),
        ]

    def solve_icon(self, request: IconRequest) -> list[Point]:
        if not request.challenge:
            raise ApiError(f"{self.name} cần nội dung câu hỏi (chế độ Web hoặc cài rapidocr-onnxruntime)")
        result = self._call(HTTP_POST, "icon", {"challenge": request.challenge, "imageB64": request.image_b64})
        points = result.get("proportionalPoints")
        if not isinstance(points, list) or not points:
            raise ApiError(f"{self.name} icon trả về không có điểm: {result}")
        image_points = [(require_number(point, "proportionX"), require_number(point, "proportionY")) for point in points]
        return request.image_to_frame(image_points)


class TaskApiBackend(CaptchaBackend):
    """createTask / getTaskResult protocol shared by 2Captcha and CapSolver."""

    STATUS_READY = "ready"
    CREATE_ENDPOINT = "createTask"
    RESULT_ENDPOINT = "getTaskResult"
    BALANCE_ENDPOINT = "getBalance"

    def _call(self, endpoint: str, payload: dict[str, Any]) -> dict[str, Any]:
        url = f"{self._provider.base_url.rstrip('/')}/{endpoint}"
        result = send_request(HTTP_POST, url, self.name, self._timeout_s, json={"clientKey": self._api_key, **payload})
        if not result.get("errorId"):
            return result
        code = str(result.get("errorCode", ""))
        message = f"{self.name} lỗi {code}: {result.get('errorDescription', '')}"
        failure = classify_task_error(code)
        if failure is None:
            raise ApiError(message)
        raise ApiKeyFailureError(message, failure)

    def _run_task(self, task: dict[str, Any]) -> dict[str, Any]:
        created = self._call(self.CREATE_ENDPOINT, {"task": task})
        if created.get("status") == self.STATUS_READY:
            return created.get("solution") or {}  # synchronous modules answer immediately
        task_id = created.get("taskId")
        deadline = time.monotonic() + self._timeout_s
        while time.monotonic() < deadline:
            time.sleep(self._api_config.poll_interval_s)
            result = self._call(self.RESULT_ENDPOINT, {"taskId": task_id})
            if result.get("status") == self.STATUS_READY:
                return result.get("solution") or {}
        raise ApiKeyFailureError(f"{self.name} quá thời gian chờ kết quả", KeyFailure.TIMEOUT)

    def ping(self) -> str:
        return PING_BALANCE.format(balance=self._call(self.BALANCE_ENDPOINT, {}).get("balance", "?"))


class TwoCaptchaBackend(TaskApiBackend):
    provider_type = ProviderType.TWOCAPTCHA.value
    supported_types = frozenset({CaptchaType.ROTATE, CaptchaType.OBJECT_3D, CaptchaType.ICON_CLICK})
    ROTATE_ANGLE_STEP = 1
    OBJECT_3D_COMMENT = "Click the 2 objects that have exactly the same 3D shape"
    ICON_COMMENT = "Read the instruction at the top, then click the matching items in that exact order"
    ROTATE_COMMENT = "Rotate the inner circle so its picture lines up with the outer ring"

    def _coordinates(self, image_b64: str, size: tuple[int, int], comment: str) -> list[Point]:
        solution = self._run_task({"type": "CoordinatesTask", "body": image_b64, "comment": comment})
        coordinates = solution.get("coordinates") or []
        if not coordinates:
            raise ApiError(f"{self.name} không trả về toạ độ")
        width, height = size
        return [(require_number(item, "x") / width, require_number(item, "y") / height) for item in coordinates]

    def solve_slide(self, puzzle_b64: str, piece_b64: str) -> float:
        raise self._unsupported(CaptchaType.SLIDE)

    def solve_rotate(self, outer_b64: str, inner_b64: str) -> float:
        task = {"type": "RotateTask", "body": outer_b64, "angle": self.ROTATE_ANGLE_STEP, "comment": self.ROTATE_COMMENT}
        return require_number(self._run_task(task), "rotate")

    def solve_object3d(self, image_b64: str, size: tuple[int, int]) -> list[Point]:
        return self._coordinates(image_b64, size, self.OBJECT_3D_COMMENT)

    def solve_icon(self, request: IconRequest) -> list[Point]:
        # Workers read the instruction from the dialog themselves, so they get the whole frame.
        return self._coordinates(request.frame_b64, request.frame_size, self.ICON_COMMENT)


class CapSolverBackend(TaskApiBackend):
    """CapSolver VisionEngine (synchronous image modules). Module names may change on their side."""

    provider_type = ProviderType.CAPSOLVER.value
    supported_types = frozenset({CaptchaType.SLIDE, CaptchaType.ROTATE})
    TASK_TYPE = "VisionEngine"
    SLIDE_MODULE = "slider_1"
    ROTATE_MODULE = "rotate_1"

    def _vision(self, module: str, image_b64: str, background_b64: str) -> dict[str, Any]:
        task = {"type": self.TASK_TYPE, "module": module, "image": image_b64, "imageBackground": background_b64}
        return self._run_task(task)

    def solve_slide(self, puzzle_b64: str, piece_b64: str) -> float:
        distance_px = require_number(self._vision(self.SLIDE_MODULE, piece_b64, puzzle_b64), "distance")
        puzzle_width, _ = png_size(puzzle_b64)
        return distance_px / puzzle_width

    def solve_rotate(self, outer_b64: str, inner_b64: str) -> float:
        return require_number(self._vision(self.ROTATE_MODULE, inner_b64, outer_b64), "angle")

    def solve_object3d(self, image_b64: str, size: tuple[int, int]) -> list[Point]:
        raise self._unsupported(CaptchaType.OBJECT_3D)

    def solve_icon(self, request: IconRequest) -> list[Point]:
        raise self._unsupported(CaptchaType.ICON_CLICK)
