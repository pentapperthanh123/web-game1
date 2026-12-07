"""Common solver interface and small helpers shared by the 4 solvers."""

from __future__ import annotations

import base64
from abc import ABC, abstractmethod
from typing import TYPE_CHECKING

import cv2
import numpy as np

from core.config import SolverConfig
from core.imaging import BGRA_CHANNELS, to_bgr
from core.types import Box, CaptchaSnapshot, CaptchaType, Point, SolvePlan

if TYPE_CHECKING:
    from solvers.api_client import CaptchaApiProvider

__all__ = ["BGRA_CHANNELS", "to_bgr", "CaptchaSolver", "SolverError"]

PNG_EXTENSION = ".png"


class SolverError(Exception):
    """The solver could not produce a plan (missing API key, no match, ...)."""


class CaptchaSolver(ABC):
    captcha_type: CaptchaType = CaptchaType.UNKNOWN

    def __init__(self, config: SolverConfig, api: "CaptchaApiProvider | None") -> None:
        self._config = config
        self._api = api

    @property
    def _usable_api(self) -> "CaptchaApiProvider | None":
        if self._api is None or not self._api.supports(self.captcha_type):
            return None
        return self._api

    def _require_api(self) -> "CaptchaApiProvider":
        api = self._usable_api
        if api is None:
            raise SolverError(f"{self.captcha_type.label} cần API provider hỗ trợ loại này (chưa cấu hình)")
        return api

    @abstractmethod
    def solve(self, snapshot: CaptchaSnapshot) -> SolvePlan:
        """Return the mouse actions (in frame coordinates) that solve the captcha."""


def require_image_box(snapshot: CaptchaSnapshot) -> Box:
    if snapshot.layout.image is None:
        raise SolverError("Không tìm thấy vùng ảnh captcha")
    return snapshot.layout.image


def require_slider(snapshot: CaptchaSnapshot) -> tuple[Box, Box]:
    track, handle = snapshot.layout.slider_track, snapshot.layout.slider_handle
    if track is None or handle is None:
        raise SolverError("Không tìm thấy thanh trượt / nút kéo")
    return track, handle


def encode_png_b64(image: np.ndarray) -> str:
    is_ok, buffer = cv2.imencode(PNG_EXTENSION, image)
    if not is_ok:
        raise SolverError("Không mã hoá được ảnh PNG")
    return base64.b64encode(buffer.tobytes()).decode("ascii")


def image_size(image: np.ndarray) -> tuple[int, int]:
    height, width = image.shape[:2]
    return width, height


def proportions_to_frame_points(box: Box, proportions: list[Point]) -> list[Point]:
    return [box.point_at(fraction_x, fraction_y) for fraction_x, fraction_y in proportions]


def main_image_for_api(snapshot: CaptchaSnapshot, image_box: Box) -> np.ndarray:
    """Prefer the full-resolution DOM image; otherwise the on-screen crop."""
    if snapshot.dom_images.main is not None:
        return to_bgr(snapshot.dom_images.main)
    return image_box.crop(snapshot.frame)


def confirm_point(snapshot: CaptchaSnapshot) -> Point | None:
    button = snapshot.layout.confirm_button
    return button.center if button is not None else None
