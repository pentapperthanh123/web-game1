"""End-to-end (offline) on the Captcha Simulator scenes.

Same chain as the live app, minus the screen and the real mouse:
scene.render() on a dark "window" -> CaptchaDetector -> CaptchaClassifier ->
solver (OpenCV locally; a fake API for 3D/Icon that answers like a provider) ->
the plan's drag/clicks replayed as press/drag/release on the scene -> PASS.
"""

from __future__ import annotations

import numpy as np
import pytest

from core.config import SolverConfig
from core.classifier import CaptchaClassifier
from core.detector import CaptchaDetector
from core.types import CaptchaSnapshot, CaptchaType, Point, SolvePlan
from solvers.api_client import CaptchaApiProvider, IconRequest
from solvers.icon_click_solver import IconClickSolver
from solvers.object3d_solver import Object3DSolver
from solvers.rotate_solver import RotateSolver
from solvers.slide_opencv import SlideSolver
from ui.simulator_scenes import (
    ClickScene,
    SimScene,
    SliderScene,
    Verdict,
    create_scene,
)

WINDOW_SIZE = (620, 640)  # height, width
WINDOW_COLOR = 30
PANEL_ORIGIN = (140, 110)  # x, y of the dialog inside the fake window
SEEDS = range(12)


class AnswerKeyApi(CaptchaApiProvider):
    """Stands in for a provider: answers with the scene's own solution."""

    name = "answer-key"
    supported_types = frozenset({CaptchaType.OBJECT_3D, CaptchaType.ICON_CLICK})

    def __init__(self, scene: ClickScene, snapshot: CaptchaSnapshot) -> None:
        self._frame_points = [panel_to_frame(point, snapshot) for point in scene.solution()]
        self._snapshot = snapshot

    def solve_slide(self, puzzle_b64: str, piece_b64: str) -> float:
        raise NotImplementedError

    def solve_rotate(self, outer_b64: str, inner_b64: str) -> float:
        raise NotImplementedError

    def solve_object3d(self, image_b64: str, size: tuple[int, int]) -> list[Point]:
        image = self._snapshot.layout.image
        assert image is not None
        return [((x - image.x) / image.w, (y - image.y) / image.h) for x, y in self._frame_points]

    def solve_icon(self, request: IconRequest) -> list[Point]:
        width, height = request.frame_size
        return [(x / width, y / height) for x, y in self._frame_points]


def place_in_window(scene: SimScene) -> np.ndarray:
    window = np.full((*WINDOW_SIZE, 3), WINDOW_COLOR, np.uint8)
    panel = scene.render()
    left, top = PANEL_ORIGIN
    window[top : top + panel.shape[0], left : left + panel.shape[1]] = panel
    return window


def detect(scene: SimScene) -> CaptchaSnapshot:
    window = place_in_window(scene)
    detected = CaptchaDetector().detect(window)
    assert detected is not None, "simulator dialog not detected"
    dialog, layout = detected
    return CaptchaSnapshot(frame=dialog.crop(window).copy(), origin=(float(dialog.x), float(dialog.y)), layout=layout)


def frame_to_panel(point: Point, snapshot: CaptchaSnapshot) -> Point:
    x, y = snapshot.to_capture_point(point)
    return (x - PANEL_ORIGIN[0], y - PANEL_ORIGIN[1])


def panel_to_frame(point: Point, snapshot: CaptchaSnapshot) -> Point:
    return (point[0] + PANEL_ORIGIN[0] - snapshot.origin[0], point[1] + PANEL_ORIGIN[1] - snapshot.origin[1])


def replay(plan: SolvePlan, scene: SimScene, snapshot: CaptchaSnapshot) -> Verdict | None:
    """Feed the plan to the scene the way HumanMouse drives the real window."""
    verdict: Verdict | None = None
    if plan.drag is not None:
        start = frame_to_panel(plan.drag.start, snapshot)
        end = (start[0] + plan.drag.distance, start[1])
        scene.press(start)
        scene.drag(((start[0] + end[0]) / 2, start[1]))
        verdict = scene.release(end)
    for click in plan.clicks:
        scene.press(frame_to_panel(click, snapshot))
    if plan.confirm is not None:
        verdict = scene.press(frame_to_panel(plan.confirm, snapshot))
    return verdict


@pytest.mark.parametrize("kind", [CaptchaType.SLIDE, CaptchaType.ROTATE, CaptchaType.OBJECT_3D, CaptchaType.ICON_CLICK])
@pytest.mark.parametrize("seed", SEEDS)
def test_simulator_round_trip_passes(kind: CaptchaType, seed: int) -> None:
    scene = create_scene(kind, np.random.default_rng(seed))
    snapshot = detect(scene)
    assert CaptchaClassifier().classify(snapshot).captcha_type == kind

    if isinstance(scene, SliderScene):
        solver_cls = SlideSolver if kind == CaptchaType.SLIDE else RotateSolver
        plan = solver_cls(SolverConfig(), None).solve(snapshot)  # local OpenCV only, no API
    else:
        assert isinstance(scene, ClickScene)
        solver = (Object3DSolver if kind == CaptchaType.OBJECT_3D else IconClickSolver)(SolverConfig(), AnswerKeyApi(scene, snapshot))
        plan = solver.solve(snapshot)

    verdict = replay(plan, scene, snapshot)
    assert verdict is not None and verdict.passed, f"{verdict} / {plan.detail}"


def test_wrong_answers_fail() -> None:
    slide = create_scene(CaptchaType.SLIDE, np.random.default_rng(1))
    assert isinstance(slide, SliderScene)
    handle = slide.handle
    slide.press(handle.center)
    verdict = slide.release(handle.center)  # not moved at all
    assert verdict is not None and not verdict.passed

    icon = create_scene(CaptchaType.ICON_CLICK, np.random.default_rng(2))
    assert isinstance(icon, ClickScene)
    for point in reversed(icon.solution()):
        icon.press(point)
    verdict = icon.press(icon.confirm.center)
    assert verdict is not None and not verdict.passed


def test_slider_ignores_press_outside_handle() -> None:
    scene = create_scene(CaptchaType.ROTATE, np.random.default_rng(3))
    assert isinstance(scene, SliderScene)
    track = scene.track
    scene.press((track.right - 5, track.y + 5))
    assert scene.release((track.x, track.y + 5)) is None
    assert scene.offset_px == 0
