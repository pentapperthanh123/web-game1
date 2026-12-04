"""Optional OCR for the captcha prompt on desktop (no DOM text there).

Uses rapidocr-onnxruntime when installed (`pip install rapidocr-onnxruntime`);
otherwise every call returns "" and the classifier falls back to visual cues.
"""

from __future__ import annotations

import logging
from typing import Any

import numpy as np

LOGGER = logging.getLogger(__name__)
TEXT_INDEX_IN_RESULT = 1


class OptionalOcr:
    def __init__(self) -> None:
        self._engine: Any = None
        self._has_tried_loading = False

    def _load(self) -> Any:
        if self._has_tried_loading:
            return self._engine
        self._has_tried_loading = True
        try:
            from rapidocr_onnxruntime import RapidOCR  # type: ignore[import-not-found]
        except ImportError:
            LOGGER.info("rapidocr-onnxruntime is not installed; OCR disabled")
            return None
        self._engine = RapidOCR()
        return self._engine

    @property
    def is_available(self) -> bool:
        return self._load() is not None

    def read_text(self, image_bgr: np.ndarray) -> str:
        engine = self._load()
        if engine is None or image_bgr.size == 0:
            return ""
        result, _ = engine(image_bgr)
        if not result:
            return ""
        return " ".join(str(line[TEXT_INDEX_IN_RESULT]) for line in result)
