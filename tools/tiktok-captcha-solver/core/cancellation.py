"""Cooperative stop for the worker thread: long steps check a flag instead of running to the end.

An in-flight HTTP request cannot be interrupted, so the pool checks between keys/providers,
the pipeline checks before touching the mouse, and every mouse pause wakes up on stop.
"""

from __future__ import annotations

import threading
from typing import Callable

StopCheck = Callable[[], bool]


class StopRequested(Exception):
    """The user pressed Stop: unwind the current episode without acting further."""


def never_stop() -> bool:
    return False


def raise_if_stopped(should_stop: StopCheck) -> None:
    if should_stop():
        raise StopRequested


def interruptible_sleep(stop_event: threading.Event) -> Callable[[float], None]:
    """A time.sleep replacement that raises StopRequested as soon as the event is set."""

    def sleep(seconds: float) -> None:
        if stop_event.wait(seconds):
            raise StopRequested

    return sleep
