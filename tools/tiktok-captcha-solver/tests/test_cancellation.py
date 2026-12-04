"""Stop must take effect between provider keys and in the middle of mouse moves."""

from __future__ import annotations

import random
import threading

import pytest

from core.cancellation import StopRequested, interruptible_sleep
from core.config import MouseConfig, ProviderConfig
from core.human_mouse import HumanMouse
from core.provider_pool import KeyFailure, ProviderKeyError, ProviderPool
from core.types import Point

DRAG_START: Point = (10.0, 10.0)
DRAG_END: Point = (200.0, 10.0)
STEPS_BEFORE_STOP = 5


def make_provider(keys: list[str]) -> ProviderConfig:
    return ProviderConfig(id="p", name="p", type="gemini", base_url="", model="m", api_keys=keys, enabled=True, priority=1)


def test_pool_does_not_try_another_key_after_stop() -> None:
    stop_event = threading.Event()
    pool = ProviderPool([make_provider(["k1", "k2", "k3"])], should_stop=stop_event.is_set)
    tried: list[str] = []

    def operation(_provider: ProviderConfig, key: str) -> str:
        tried.append(key)
        stop_event.set()  # user presses Stop while this call is in flight
        raise ProviderKeyError("rate limited", KeyFailure.RATE_LIMITED)

    with pytest.raises(StopRequested):
        pool.run(lambda _provider: True, operation)
    assert tried == ["k1"]


class RecordingBackend:
    def __init__(self) -> None:
        self.point: Point = (0.0, 0.0)
        self.moves = 0
        self.is_pressed = False

    def position(self) -> Point:
        return self.point

    def move_to(self, x: float, y: float) -> None:
        self.point = (x, y)
        self.moves += 1

    def press(self) -> None:
        self.is_pressed = True

    def release(self) -> None:
        self.is_pressed = False


def test_stop_mid_drag_releases_the_button() -> None:
    stop_event = threading.Event()
    backend = RecordingBackend()
    sleep = interruptible_sleep(stop_event)

    def sleep_then_stop(_seconds: float) -> None:
        if backend.is_pressed and backend.moves >= STEPS_BEFORE_STOP:
            stop_event.set()
        sleep(0.0)  # keep the test instant; only the stop check matters

    mouse = HumanMouse(backend, MouseConfig(), rng=random.Random(1), sleep=sleep_then_stop)
    with pytest.raises(StopRequested):
        mouse.drag(DRAG_START, DRAG_END)
    assert backend.is_pressed is False
    assert backend.point[0] < DRAG_END[0]
