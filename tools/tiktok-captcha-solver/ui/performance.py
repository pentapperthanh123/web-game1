"""CustomTkinter performance tweaks for a fixed-size window.

Call apply_ctk_performance_tweaks() BEFORE the first CTk widget is created.

- ScalingTracker polls monitor DPI every 100 ms. When the window is dragged onto a
  monitor with a different scale, it rescales every widget and fades the window to
  15 % alpha while doing so: that is the stutter seen while moving the window.
  The window is fixed-size, so the scale is taken once at launch and the poll
  loop never starts.
- AppearanceModeTracker wakes up every 30 ms to follow the OS light/dark theme.
  The app forces dark mode, so that loop is pure overhead.
Both trackers start their loop only while update_loop_running is False, so
marking them as running keeps the loops off without patching CTk internals.
"""

from __future__ import annotations

import customtkinter as ctk


def apply_ctk_performance_tweaks() -> None:
    ctk.ScalingTracker.update_loop_running = True
    ctk.AppearanceModeTracker.update_loop_running = True
