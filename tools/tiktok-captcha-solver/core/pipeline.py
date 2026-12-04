"""Detect -> Classify -> Solve -> Act -> Verify -> Retry loop.

Runs on a worker thread and talks to the UI only through emit(PipelineEvent).
A captcha "episode" ends when the captcha disappears (solved), when a solver
cannot plan (abort), or after max_retries failed attempts (alert + cooldown).
"""

from __future__ import annotations

import threading
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Callable

import numpy as np

from core.cancellation import StopRequested, interruptible_sleep, raise_if_stopped
from core.classifier import CONFIDENCE_DOM_HINT, CaptchaClassifier
from core.config import AppConfig
from core.constants import FORCE_TYPE_AUTO
from core.debug_artifacts import draw_plan, read_image, save_debug_snapshot
from core.detector import CaptchaDetector
from core.human_mouse import HumanMouse
from core.ocr import OptionalOcr
from core.types import SOLVABLE_CAPTCHA_TYPES, CaptchaSnapshot, CaptchaType, Classification, SolvePlan
from drivers.base import CaptchaDriver
from solvers import create_solver_registry
from solvers.base import CaptchaSolver, SolverError


class EventKind(str, Enum):
    INFO = "info"
    DETECTED = "detected"
    PLAN = "plan"
    SOLVED = "solved"
    RETRY = "retry"
    FAILED = "failed"
    ERROR = "error"
    STATS = "stats"
    PROVIDER = "provider"  # provider pool: key cooled down / switched provider


@dataclass
class TypeStats:
    attempts: int = 0
    solved: int = 0
    failed: int = 0


@dataclass
class PipelineEvent:
    kind: EventKind
    message: str
    captcha_type: CaptchaType | None = None
    preview: np.ndarray | None = None
    stats: dict[CaptchaType, TypeStats] | None = None


class AttemptOutcome(str, Enum):
    EXECUTED = "executed"
    ABORTED = "aborted"
    DRY_RUN = "dry_run"


EventSink = Callable[[PipelineEvent], None]

# Slide and rotate share the prompt and the slider: when one was only guessed from the picture and its solver
# gives up, the other one gets a go before the attempt is abandoned.
SLIDER_FALLBACK_TYPE: dict[CaptchaType, CaptchaType] = {
    CaptchaType.ROTATE: CaptchaType.SLIDE,
    CaptchaType.SLIDE: CaptchaType.ROTATE,
}
# A drag shorter than this cannot solve a slider captcha (the answer was empty, e.g. a 0° rotation).
MIN_DRAG_DISTANCE_PX = 4.0


def parse_forced_type(value: str) -> CaptchaType | None:
    if value == FORCE_TYPE_AUTO:
        return None
    try:
        return CaptchaType(value)
    except ValueError:
        return None


def execute_plan(plan: SolvePlan, snapshot: CaptchaSnapshot, mouse: HumanMouse) -> None:
    mouse.think()
    if plan.drag is not None:
        start = snapshot.to_capture_point(plan.drag.start)
        mouse.drag(start, (start[0] + plan.drag.distance, start[1]))
    if plan.clicks:
        mouse.click_sequence([snapshot.to_capture_point(point) for point in plan.clicks])
    if plan.confirm is not None:
        mouse.click(snapshot.to_capture_point(plan.confirm))


def play_alert() -> None:
    try:
        import winsound
    except ImportError:
        return
    winsound.MessageBeep(winsound.MB_ICONEXCLAMATION)


class CaptchaPipeline:
    def __init__(
        self,
        config: AppConfig,
        driver: CaptchaDriver,
        emit: EventSink,
        classifier: CaptchaClassifier | None = None,
        solvers: dict[CaptchaType, CaptchaSolver] | None = None,
    ) -> None:
        self._config = config
        self._driver = driver
        self._emit = emit
        self._classifier = classifier or CaptchaClassifier(OptionalOcr())
        self._stop_event = threading.Event()  # replaced by run()'s event; read lazily by the provider pool
        self._solvers = (
            solvers
            if solvers is not None
            else create_solver_registry(config, notify=self._notify_provider, should_stop=self._is_stopping)
        )
        self._forced_type = parse_forced_type(config.general.force_type)
        self._stats = {captcha_type: TypeStats() for captcha_type in SOLVABLE_CAPTCHA_TYPES}

    def _info(self, message: str, kind: EventKind = EventKind.INFO, captcha_type: CaptchaType | None = None) -> None:
        self._emit(PipelineEvent(kind, message, captcha_type))

    def _is_stopping(self) -> bool:
        return self._stop_event.is_set()

    def _notify_provider(self, message: str) -> None:
        self._emit(PipelineEvent(EventKind.PROVIDER, message))

    def _publish_stats(self) -> None:
        self._emit(PipelineEvent(EventKind.STATS, "", stats=dict(self._stats)))

    def run(self, stop_event: threading.Event, is_single_pass: bool = False) -> None:
        self._stop_event = stop_event
        self._driver.connect()
        self._info(f"Đã kết nối driver: {self._driver.name}")
        try:
            while not stop_event.is_set():
                has_captcha = self._handle_episode(stop_event)
                if is_single_pass:
                    if not has_captcha:
                        self._info("Không thấy captcha trên màn hình")
                    return
                stop_event.wait(self._config.general.scan_interval_s)
        except StopRequested:
            return  # Stop pressed mid-episode: the UI already logged it
        finally:
            self._driver.close()

    def _handle_episode(self, stop_event: threading.Event) -> bool:
        snapshot = self._driver.find_captcha()
        if snapshot is None:
            return False
        general = self._config.general
        last_type = CaptchaType.UNKNOWN
        for attempt in range(1, general.max_retries + 1):
            outcome, last_type = self._attempt(snapshot, attempt)
            if outcome == AttemptOutcome.ABORTED:
                break
            if outcome == AttemptOutcome.DRY_RUN:
                stop_event.wait(general.cooldown_after_fail_s)
                return True
            if stop_event.wait(general.verify_delay_s):
                return True
            next_snapshot = self._driver.find_captcha()
            if next_snapshot is None:
                # Gone once may just be TikTok reloading the picture: it must still be gone a moment later
                if stop_event.wait(general.verify_confirm_s):
                    return True
                next_snapshot = self._driver.find_captcha()
            if next_snapshot is None:
                self._record_result(last_type, is_solved=True)
                return True
            self._info(f"Lần {attempt} chưa qua, thử lại...", EventKind.RETRY, last_type)
            snapshot = next_snapshot
        self._record_result(last_type, is_solved=False)
        stop_event.wait(general.cooldown_after_fail_s)
        return True

    def _record_result(self, captcha_type: CaptchaType, is_solved: bool) -> None:
        stats = self._stats.get(captcha_type)
        if stats is not None:
            if is_solved:
                stats.solved += 1
            else:
                stats.failed += 1
        self._publish_stats()
        if is_solved:
            self._info(f"✅ Đã giải xong {captcha_type.label}", EventKind.SOLVED, captcha_type)
            return
        self._info(f"❌ Bỏ cuộc {captcha_type.label} — cần xử lý tay", EventKind.FAILED, captcha_type)
        if self._config.general.sound_alert:
            play_alert()

    def _save_debug(self, snapshot: CaptchaSnapshot, tag: str, plan: SolvePlan | None = None) -> None:
        if self._config.general.save_debug:
            save_debug_snapshot(snapshot, tag, plan)

    def _attempt(self, snapshot: CaptchaSnapshot, attempt: int) -> tuple[AttemptOutcome, CaptchaType]:
        classification = self._classifier.classify(snapshot, self._forced_type)
        captcha_type = classification.captcha_type
        self._emit(
            PipelineEvent(
                EventKind.DETECTED,
                f"[Lần {attempt}] {captcha_type.label} ({classification.confidence:.0%}: {classification.reason})",
                captcha_type,
                preview=draw_plan(snapshot, None),
            )
        )
        solver = self._solvers.get(captcha_type)
        if solver is None:
            self._info("Không nhận diện được loại captcha", EventKind.ERROR, captcha_type)
            self._save_debug(snapshot, captcha_type.value)
            return AttemptOutcome.ABORTED, captcha_type

        self._stats[captcha_type].attempts += 1
        try:
            plan = self._solve(solver, snapshot)
        except SolverError as error:
            fallback_type = self._slider_fallback(classification, snapshot)
            if fallback_type is None:
                self._info(f"Không giải được: {error}", EventKind.ERROR, captcha_type)
                self._save_debug(snapshot, f"{captcha_type.value}-error")
                return AttemptOutcome.ABORTED, captcha_type
            self._info(f"{captcha_type.label} không giải được ({error}) — thử {fallback_type.label}", captcha_type=fallback_type)
            self._save_debug(snapshot, f"{captcha_type.value}-error")
            captcha_type = fallback_type
            self._stats[captcha_type].attempts += 1
            try:
                plan = self._solve(self._solvers[captcha_type], snapshot)
            except SolverError as fallback_error:
                self._info(f"Không giải được: {fallback_error}", EventKind.ERROR, captcha_type)
                self._save_debug(snapshot, f"{captcha_type.value}-error")
                return AttemptOutcome.ABORTED, captcha_type

        self._emit(PipelineEvent(EventKind.PLAN, f"[{plan.source.value}] {plan.detail}", captcha_type, draw_plan(snapshot, plan)))
        self._save_debug(snapshot, f"{captcha_type.value}-plan", plan)
        if self._config.general.dry_run:
            self._info("Dry-run: không di chuột", captcha_type=captcha_type)
            return AttemptOutcome.DRY_RUN, captcha_type

        raise_if_stopped(self._is_stopping)  # the API answer may arrive after Stop: never move the mouse then
        self._driver.prepare_for_action()
        mouse = HumanMouse(self._driver.mouse_backend(), self._config.mouse, sleep=interruptible_sleep(self._stop_event))
        execute_plan(plan, snapshot, mouse)
        return AttemptOutcome.EXECUTED, captcha_type


    @staticmethod
    def _solve(solver: CaptchaSolver, snapshot: CaptchaSnapshot) -> SolvePlan:
        plan = solver.solve(snapshot)
        if plan.drag is not None and abs(plan.drag.distance) < MIN_DRAG_DISTANCE_PX:
            raise SolverError(f"khoảng kéo {plan.drag.distance:.1f}px quá ngắn")
        return plan

    def _slider_fallback(self, classification: Classification, snapshot: CaptchaSnapshot) -> CaptchaType | None:
        """The other slider type, only when the type was guessed from the picture (not forced / DOM)."""
        if classification.confidence >= CONFIDENCE_DOM_HINT or not snapshot.layout.has_slider:
            return None
        fallback_type = SLIDER_FALLBACK_TYPE.get(classification.captcha_type)
        return fallback_type if fallback_type in self._solvers else None


@dataclass
class OfflineReport:
    lines: list[str] = field(default_factory=list)
    annotated: np.ndarray | None = None


def analyze_image_file(path: Path, config: AppConfig) -> OfflineReport:
    """Run detect + classify + solve on a saved screenshot. Never moves the mouse."""
    report = OfflineReport()
    image = read_image(path)
    if image is None:
        report.lines.append(f"Không đọc được ảnh: {path}")
        return report
    detected = CaptchaDetector().detect(image, use_whole_capture=True)
    if detected is None:
        report.lines.append("Không phát hiện captcha (thiếu vùng ảnh + thanh trượt/nút xác nhận)")
        report.annotated = image
        return report

    dialog, layout = detected
    snapshot = CaptchaSnapshot(frame=dialog.crop(image).copy(), origin=(float(dialog.x), float(dialog.y)), layout=layout)
    classification = CaptchaClassifier(OptionalOcr()).classify(snapshot, parse_forced_type(config.general.force_type))
    report.lines.append(f"Hộp thoại: {dialog.to_list()} | Loại: {classification.captcha_type.label} ({classification.reason})")
    solver = create_solver_registry(config).get(classification.captcha_type)
    plan = None
    if solver is None:
        report.lines.append("Không có solver cho loại này")
    else:
        try:
            plan = solver.solve(snapshot)
            report.lines.append(f"Kế hoạch [{plan.source.value}]: {plan.detail}")
        except SolverError as error:
            report.lines.append(f"Solver lỗi: {error}")
    report.annotated = draw_plan(snapshot, plan)
    return report
