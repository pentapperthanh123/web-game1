"""Tiny image helpers shared by drivers and solvers."""

from __future__ import annotations

from typing import Any

import cv2
import numpy as np

BGRA_CHANNELS = 4
GRAY_DIMENSIONS = 2


def open_screen_grabber() -> Any:
    """mss >= 10 renamed mss.mss() to mss.MSS(); support both."""
    import mss

    factory = getattr(mss, "MSS", None) or mss.mss
    return factory()


def to_bgr(image: np.ndarray) -> np.ndarray:
    if image.ndim == GRAY_DIMENSIONS:
        return cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
    if image.shape[2] == BGRA_CHANNELS:
        return cv2.cvtColor(image, cv2.COLOR_BGRA2BGR)
    return image
