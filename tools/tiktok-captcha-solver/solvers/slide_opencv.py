"""Type 1 - Slide Puzzle. Local OpenCV first (free), API fallback.

Two local strategies:
- DOM images (web): the piece PNG has an alpha mask; its outline is matched
  against the background's Canny edges (the gap has the same outline).
- Screenshot only (desktop): the piece sits at the left of the image and the gap
  is a darkened/lightened copy of the same pixels. Normalized cross-correlation
  on a high-pass image ignores that brightness change, so the piece's inner
  texture finds its gap.
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from core.types import Box, CaptchaSnapshot, CaptchaType, DragPlan, PlanSource, SolvePlan
from solvers.base import (
    BGRA_CHANNELS,
    CaptchaSolver,
    SolverError,
    encode_png_b64,
    require_image_box,
    require_slider,
    to_bgr,
)

PIECE_SIZE_RATIOS = (0.26, 0.31, 0.36)  # piece side / image height
MIN_PIECE_SIDE_PX = 16
PIECE_INNER_MARGIN = 0.2  # crop away the piece outline / knobs
PIECE_X_CANDIDATES_PX = (0, 4, 8)
Y_SEARCH_STEP_PX = 2
Y_TOLERANCE_PX = 4
MIN_GAP_DISTANCE_RATIO = 0.8  # of piece side, keeps the search off the piece itself
MIN_TEMPLATE_STD = 4.0
HIGH_PASS_BLUR_SIGMA = 4.0

ALPHA_VISIBLE_MIN = 32
PIECE_EDGE_PAD_PX = 3
PIECE_CANNY_THRESHOLDS = (100, 200)
BACKGROUND_CANNY_THRESHOLDS = (50, 150)
BACKGROUND_BLUR_KERNEL = (3, 3)
EDGE_SCORE_GOOD = 0.35  # raw edge-correlation score treated as full confidence


@dataclass(frozen=True)
class SlideMatch:
    distance_px: float  # in the analysed image's own pixels
    confidence: float  # 0..1
    method: str
    piece_box: Box | None = None


def high_pass(gray: np.ndarray) -> np.ndarray:
    gray_float = gray.astype(np.float32)
    return gray_float - cv2.GaussianBlur(gray_float, (0, 0), HIGH_PASS_BLUR_SIGMA)


def _best_gap_for_piece(texture: np.ndarray, piece_x: int, piece_y: int, side: int) -> tuple[float, float] | None:
    """Return (score, distance) for one piece hypothesis, or None if it is untestable."""
    height, width = texture.shape
    margin = int(side * PIECE_INNER_MARGIN)
    inner = side - 2 * margin
    template = texture[piece_y + margin : piece_y + margin + inner, piece_x + margin : piece_x + margin + inner]
    if template.shape != (inner, inner) or float(template.std()) < MIN_TEMPLATE_STD:
        return None
    search_left = piece_x + margin + int(side * MIN_GAP_DISTANCE_RATIO)
    top = max(0, piece_y + margin - Y_TOLERANCE_PX)
    bottom = min(height, piece_y + margin + inner + Y_TOLERANCE_PX)
    strip = texture[top:bottom, search_left:]
    if strip.shape[0] < inner or strip.shape[1] < inner:
        return None
    result = cv2.matchTemplate(strip, template, cv2.TM_CCOEFF_NORMED)
    _, score, _, location = cv2.minMaxLoc(result)
    gap_left = search_left + location[0]
    return float(score), float(gap_left - (piece_x + margin))


def find_slide_distance_in_screenshot(image_bgr: np.ndarray) -> SlideMatch | None:
    texture = high_pass(cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY))
    height = texture.shape[0]
    best: SlideMatch | None = None
    for ratio in PIECE_SIZE_RATIOS:
        side = int(height * ratio)
        if side < MIN_PIECE_SIDE_PX:
            continue
        for piece_y in range(0, height - side + 1, Y_SEARCH_STEP_PX):
            for piece_x in PIECE_X_CANDIDATES_PX:
                outcome = _best_gap_for_piece(texture, piece_x, piece_y, side)
                if outcome is None:
                    continue
                score, distance = outcome
                if best is None or score > best.confidence:
                    best = SlideMatch(distance, max(0.0, score), "screenshot-ncc", Box(piece_x, piece_y, side, side))
    return best


def _piece_alpha(piece: np.ndarray) -> np.ndarray:
    if piece.ndim == 3 and piece.shape[2] == BGRA_CHANNELS:
        return piece[:, :, 3]
    gray = piece if piece.ndim == 2 else cv2.cvtColor(piece, cv2.COLOR_BGR2GRAY)
    return np.where(gray > 0, 255, 0).astype(np.uint8)


def match_piece_on_background(background: np.ndarray, piece: np.ndarray) -> SlideMatch | None:
    """Return the gap's left edge (background pixels), assuming the piece canvas starts at x=0."""
    alpha = _piece_alpha(piece)
    rows, cols = np.nonzero(alpha >= ALPHA_VISIBLE_MIN)
    if rows.size == 0:
        return None
    crop_left, crop_top = int(cols.min()), int(rows.min())
    alpha_crop = alpha[crop_top : rows.max() + 1, crop_left : cols.max() + 1]
    # Canny finds no gradient on the image border, so give the outline room first.
    padded = cv2.copyMakeBorder(alpha_crop, *(PIECE_EDGE_PAD_PX,) * 4, cv2.BORDER_CONSTANT, value=0)
    piece_edges = cv2.Canny(padded, *PIECE_CANNY_THRESHOLDS)
    template_left = crop_left - PIECE_EDGE_PAD_PX  # piece-canvas column of the template's first column

    background_gray = cv2.cvtColor(to_bgr(background), cv2.COLOR_BGR2GRAY)
    background_edges = cv2.Canny(cv2.GaussianBlur(background_gray, BACKGROUND_BLUR_KERNEL, 0), *BACKGROUND_CANNY_THRESHOLDS)
    if background_edges.shape[0] < piece_edges.shape[0] or background_edges.shape[1] < piece_edges.shape[1]:
        return None
    result = cv2.matchTemplate(background_edges, piece_edges, cv2.TM_CCOEFF_NORMED)
    _, score, _, location = cv2.minMaxLoc(result)
    confidence = min(1.0, max(0.0, score / EDGE_SCORE_GOOD))
    return SlideMatch(float(location[0] - template_left), confidence, "dom-edge")


class SlideSolver(CaptchaSolver):
    captcha_type = CaptchaType.SLIDE

    def _solve_locally(self, snapshot: CaptchaSnapshot, image_box: Box) -> tuple[SlideMatch, float] | None:
        """Return the match and its scale (on-screen px per analysed px)."""
        dom = snapshot.dom_images
        if dom.main is not None and dom.piece is not None:
            match = match_piece_on_background(dom.main, dom.piece)
            if match is not None:
                return match, image_box.w / dom.main.shape[1]
        match = find_slide_distance_in_screenshot(image_box.crop(snapshot.frame))
        if match is None:
            return None
        return match, 1.0

    def _solve_with_api(self, snapshot: CaptchaSnapshot, image_box: Box, local: SlideMatch | None) -> float:
        api = self._require_api()
        dom = snapshot.dom_images
        if dom.main is not None and dom.piece is not None:
            proportion = api.solve_slide(encode_png_b64(to_bgr(dom.main)), encode_png_b64(dom.piece))
            return proportion * image_box.w
        if local is None or local.piece_box is None:
            raise SolverError("Không tách được mảnh ghép để gửi API")
        puzzle = image_box.crop(snapshot.frame)
        piece = local.piece_box.crop(puzzle)
        proportion = api.solve_slide(encode_png_b64(puzzle), encode_png_b64(piece))
        return proportion * image_box.w - local.piece_box.x

    def _plan(self, snapshot: CaptchaSnapshot, distance: float, source: PlanSource, detail: str) -> SolvePlan:
        _, handle = require_slider(snapshot)
        scaled = distance * self._config.slide_ratio
        return SolvePlan(
            captcha_type=self.captcha_type,
            source=source,
            detail=f"{detail}, kéo {scaled:.1f}px",
            drag=DragPlan(start=handle.center, distance=scaled),
        )

    def solve(self, snapshot: CaptchaSnapshot) -> SolvePlan:
        image_box = require_image_box(snapshot)
        require_slider(snapshot)
        local = self._solve_locally(snapshot, image_box)
        if local is not None and local[0].confidence >= self._config.slide_min_confidence:
            match, scale = local
            detail = f"OpenCV {match.method} conf={match.confidence:.2f}"
            return self._plan(snapshot, match.distance_px * scale, PlanSource.LOCAL, detail)

        local_match = local[0] if local is not None else None
        if self._usable_api is not None:
            return self._plan(snapshot, self._solve_with_api(snapshot, image_box, local_match), PlanSource.API, "API puzzle")
        if local is None:
            raise SolverError("OpenCV không tìm được khe ghép và chưa cấu hình API")
        match, scale = local
        detail = f"OpenCV {match.method} conf thấp={match.confidence:.2f} (không có API, vẫn thử)"
        return self._plan(snapshot, match.distance_px * scale, PlanSource.LOCAL, detail)
