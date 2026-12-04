"""Type 2 - Rotate / Whirl. Angle -> slider distance.

Angle source order: a confident local ring-match (free, instant) -> provider pool
(SadCaptcha / 2Captcha / CapSolver / Vision LLM) -> a weaker local match.

Slider mapping (same as TikTok's whirl widget):
    distance = (track_width - handle_width) * angle / 360

Local fallback (experimental): sample a thin ring just inside the inner disc and
just outside it, then find the circular shift that makes them agree. That shift
is the clockwise rotation the inner disc needs.
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from core.types import Box, CaptchaSnapshot, CaptchaType, Circle, DragPlan, PlanSource, SolvePlan
from solvers.base import (
    CaptchaSolver,
    SolverError,
    encode_png_b64,
    require_image_box,
    require_slider,
    to_bgr,
)

FULL_TURN_DEG = 360.0
RING_SAMPLES = 360
RING_OFFSET_PX = 5.0  # clear of a thin border/halo on the disc edge, even with a 1-2 px Hough error
RING_OFFSET_TIGHT_PX = 3.0  # more confident on fine textures, but fooled by a border ring
OFFSETS_AGREE_DEG = 6.0
RING_BAND_OFFSETS_PX = (-1.0, 0.0, 1.0)
REFINE_CENTER_OFFSETS_PX = (-1.0, 0.0, 1.0)  # wider searches let the samples reach the border and lock onto it
REFINE_RADIUS_OFFSETS_PX = (-1.0, 0.0, 1.0)
# TikTok never shows a disc that is already upright: an answer this close to 0° means the source saw nothing to
# rotate (often: the picture is a slide puzzle, not a rotate one). Dragging ~0 px would only waste the attempt.
MIN_ROTATE_ANGLE_DEG = 3.0
_SHIFT_INDEX = (np.arange(RING_SAMPLES)[None, :] - np.arange(RING_SAMPLES)[:, None]) % RING_SAMPLES  # [shift, i]


def is_upright_angle(angle_deg: float) -> bool:
    turned = angle_deg % FULL_TURN_DEG
    return min(turned, FULL_TURN_DEG - turned) < MIN_ROTATE_ANGLE_DEG


def compute_rotate_drag_distance(angle_deg: float, track_width: float, handle_width: float) -> float:
    return (track_width - handle_width) * (angle_deg % FULL_TURN_DEG) / FULL_TURN_DEG


def sample_ring(image_bgr: np.ndarray, center: tuple[float, float], radius: float) -> np.ndarray:
    """Mean colour along a ring, one row per degree; angle grows clockwise on screen."""
    angles = np.linspace(0, 2 * np.pi, RING_SAMPLES, endpoint=False, dtype=np.float32)
    rings = []
    for band_offset in RING_BAND_OFFSETS_PX:
        band_radius = radius + band_offset
        map_x = (center[0] + band_radius * np.cos(angles)).reshape(1, -1).astype(np.float32)
        map_y = (center[1] + band_radius * np.sin(angles)).reshape(1, -1).astype(np.float32)
        sampled = cv2.remap(image_bgr, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        rings.append(sampled.reshape(RING_SAMPLES, -1).astype(np.float32))
    return np.mean(rings, axis=0)


def match_ring(image_bgr: np.ndarray, circle: Circle, ring_offset_px: float) -> tuple[float, float]:
    """Compare a ring just inside the disc with one just outside: (clockwise degrees, confidence 0..1)."""
    center = (circle.cx, circle.cy)
    inner_ring = sample_ring(image_bgr, center, circle.radius - ring_offset_px)
    outer_ring = sample_ring(image_bgr, center, circle.radius + ring_offset_px)
    costs = np.abs(inner_ring[_SHIFT_INDEX] - outer_ring[None]).mean(axis=(1, 2))  # = np.roll(inner, shift) per row
    best_shift = int(np.argmin(costs))
    median_cost = float(np.median(costs))
    if median_cost <= 0:
        return float(best_shift), 0.0
    confidence = max(0.0, 1.0 - float(costs[best_shift]) / median_cost)
    return float(best_shift) * FULL_TURN_DEG / RING_SAMPLES, confidence


def circular_difference_deg(first: float, second: float) -> float:
    difference = abs(first - second) % FULL_TURN_DEG
    return min(difference, FULL_TURN_DEG - difference)


def combine_offsets(primary: tuple[float, float], secondary: tuple[float, float]) -> tuple[float, float]:
    """Trust the border-safe (wider) offset; the tight one only adds confidence when it agrees."""
    if circular_difference_deg(primary[0], secondary[0]) <= OFFSETS_AGREE_DEG:
        return primary[0], max(primary[1], secondary[1])
    return primary


def estimate_rotation_angle(image_bgr: np.ndarray, circle: Circle) -> tuple[float, float]:
    """Return (clockwise degrees for the inner disc, confidence 0..1)."""
    return combine_offsets(match_ring(image_bgr, circle, RING_OFFSET_PX), match_ring(image_bgr, circle, RING_OFFSET_TIGHT_PX))


def _best_match(image_bgr: np.ndarray, circles: list[Circle], ring_offset_px: float) -> tuple[float, float]:
    return max((match_ring(image_bgr, circle, ring_offset_px) for circle in circles), key=lambda match: match[1])


def estimate_rotation_angle_refined(image_bgr: np.ndarray, circle: Circle) -> tuple[float, float]:
    """Search 1 px around the detected circle (Hough is often that far off) and keep the most confident match."""
    circles = [
        Circle(circle.cx + dx, circle.cy + dy, circle.radius + dr)
        for dx in REFINE_CENTER_OFFSETS_PX
        for dy in REFINE_CENTER_OFFSETS_PX
        for dr in REFINE_RADIUS_OFFSETS_PX
    ]
    return combine_offsets(_best_match(image_bgr, circles, RING_OFFSET_PX), _best_match(image_bgr, circles, RING_OFFSET_TIGHT_PX))


@dataclass(frozen=True)
class LocalAngle:
    angle: float  # slider degrees
    confidence: float
    detail: str


def crop_inner_disc(frame: np.ndarray, circle: Circle) -> np.ndarray:
    radius = int(circle.radius)
    box = Box(int(circle.cx) - radius, int(circle.cy) - radius, 2 * radius, 2 * radius)
    clamped = box.clamped(frame.shape[1], frame.shape[0])
    if clamped is None:
        raise SolverError("Vòng tròn trong nằm ngoài khung hình")
    return clamped.crop(frame)


class RotateSolver(CaptchaSolver):
    captcha_type = CaptchaType.ROTATE

    def _angle_from_api(self, snapshot: CaptchaSnapshot, image_box: Box) -> tuple[float, str]:
        api = self._require_api()
        dom = snapshot.dom_images
        if dom.main is not None and dom.piece is not None:
            angle = api.solve_rotate(encode_png_b64(to_bgr(dom.main)), encode_png_b64(dom.piece))
        else:
            circle = snapshot.layout.inner_circle
            if circle is None:
                raise SolverError("Không tìm thấy vòng tròn trong để cắt ảnh gửi API")
            outer = image_box.crop(snapshot.frame)
            angle = api.solve_rotate(encode_png_b64(outer), encode_png_b64(crop_inner_disc(snapshot.frame, circle)))
        if is_upright_angle(angle):
            raise SolverError(f"API {api.name} trả góc {angle:.1f}° (không có gì để xoay)")
        return angle, f"API {api.name}"

    def _local_estimate(self, snapshot: CaptchaSnapshot) -> LocalAngle:
        circle = snapshot.layout.inner_circle
        if not self._config.rotate_local_enabled or circle is None:
            raise SolverError("Rotate local tắt hoặc không thấy vòng tròn")
        relative_angle, confidence = estimate_rotation_angle_refined(snapshot.frame, circle)
        if not self._config.rotate_inner_clockwise:
            relative_angle = FULL_TURN_DEG - relative_angle
        slider_angle = relative_angle / self._config.rotate_relative_factor
        return LocalAngle(slider_angle, confidence, f"local ring-match {relative_angle:.0f}° conf={confidence:.2f}")

    def _try_local(self, snapshot: CaptchaSnapshot) -> tuple[LocalAngle | None, str]:
        try:
            local = self._local_estimate(snapshot)
        except SolverError as local_error:
            return None, str(local_error)
        return local, f"Rotate local không chắc chắn (conf={local.confidence:.2f})"

    def _choose_angle(self, snapshot: CaptchaSnapshot, image_box: Box) -> tuple[float, PlanSource, str]:
        """Confident local match first (free), then the provider pool, then a weaker local match."""
        local, local_problem = self._try_local(snapshot)
        if local is not None and is_upright_angle(local.angle):
            local, local_problem = None, f"Rotate local ra góc {local.angle:.1f}° (không có gì để xoay)"
        if local is not None and local.confidence >= self._config.rotate_local_trust_confidence:
            return local.angle, PlanSource.LOCAL, local.detail
        try:
            angle, detail = self._angle_from_api(snapshot, image_box)
        except SolverError as api_problem:  # includes ApiError: every provider/key failed
            if local is not None and local.confidence >= self._config.rotate_local_min_confidence:
                return local.angle, PlanSource.LOCAL, local.detail
            raise SolverError(f"{api_problem}; {local_problem}") from api_problem
        return angle, PlanSource.API, detail

    def solve(self, snapshot: CaptchaSnapshot) -> SolvePlan:
        image_box = require_image_box(snapshot)
        track, handle = require_slider(snapshot)
        angle, source, detail = self._choose_angle(snapshot, image_box)
        distance = compute_rotate_drag_distance(angle, track.w, handle.w)
        return SolvePlan(
            captcha_type=self.captcha_type,
            source=source,
            detail=f"{detail}, góc {angle:.1f}° -> kéo {distance:.1f}px",
            drag=DragPlan(start=handle.center, distance=distance),
        )
