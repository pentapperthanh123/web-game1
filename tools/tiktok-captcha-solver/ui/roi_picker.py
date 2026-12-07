"""Full-screen overlay to drag a rectangle around where the captcha appears."""

from __future__ import annotations

import time
import tkinter as tk
from typing import Any

from PIL import Image, ImageTk

from core.imaging import open_screen_grabber
from core.types import Box
from ui import strings

PRIMARY_MONITOR_INDEX = 1
HIDE_SETTLE_DELAY_S = 0.25
MIN_ROI_SIDE_PX = 40
OUTLINE_COLOR = "#fe2c55"
OUTLINE_WIDTH_PX = 3
HINT_COLOR = "#ffffff"
HINT_BACKGROUND = "#000000"
HINT_FONT = ("Segoe UI", 16, "bold")
HINT_MARGIN_PX = 24
CANCEL_KEY = "<Escape>"


class RoiPicker:
    def __init__(self, master: tk.Misc) -> None:
        self._master = master
        self._start: tuple[int, int] | None = None
        self._rectangle_id: int | None = None
        self._result: Box | None = None

    def _capture_primary_monitor(self) -> tuple[Image.Image, dict[str, int]]:
        with open_screen_grabber() as grabber:
            monitor = grabber.monitors[PRIMARY_MONITOR_INDEX]
            shot = grabber.grab(monitor)
        return Image.frombytes("RGB", shot.size, shot.rgb), monitor

    def pick(self) -> Box | None:
        """Blocks (nested event loop) until the user drags a region or presses Esc."""
        self._master.withdraw()
        self._master.update()
        time.sleep(HIDE_SETTLE_DELAY_S)
        try:
            screenshot, monitor = self._capture_primary_monitor()
            self._run_overlay(screenshot, monitor)
        finally:
            self._master.deiconify()
        return self._result

    def _run_overlay(self, screenshot: Image.Image, monitor: dict[str, int]) -> None:
        overlay = tk.Toplevel(self._master)
        overlay.overrideredirect(True)
        overlay.attributes("-topmost", True)
        overlay.geometry(f"{monitor['width']}x{monitor['height']}+{monitor['left']}+{monitor['top']}")
        canvas = tk.Canvas(overlay, width=monitor["width"], height=monitor["height"], highlightthickness=0, cursor="crosshair")
        canvas.pack()
        photo = ImageTk.PhotoImage(screenshot)
        canvas.create_image(0, 0, anchor="nw", image=photo)
        canvas.create_text(
            HINT_MARGIN_PX, HINT_MARGIN_PX, anchor="nw", text=strings.ROI_PICKER_HINT, fill=HINT_COLOR, font=HINT_FONT
        )
        canvas.bind("<ButtonPress-1>", lambda event: self._on_press(canvas, event))
        canvas.bind("<B1-Motion>", lambda event: self._on_drag(canvas, event))
        canvas.bind("<ButtonRelease-1>", lambda event: self._on_release(overlay, monitor, event))
        overlay.bind(CANCEL_KEY, lambda _event: overlay.destroy())
        overlay.focus_force()
        overlay.grab_set()
        overlay.photo = photo  # type: ignore[attr-defined]  # keep the image alive
        self._master.wait_window(overlay)

    def _on_press(self, canvas: tk.Canvas, event: Any) -> None:
        self._start = (event.x, event.y)
        self._rectangle_id = canvas.create_rectangle(
            event.x, event.y, event.x, event.y, outline=OUTLINE_COLOR, width=OUTLINE_WIDTH_PX
        )

    def _on_drag(self, canvas: tk.Canvas, event: Any) -> None:
        if self._start is None or self._rectangle_id is None:
            return
        canvas.coords(self._rectangle_id, self._start[0], self._start[1], event.x, event.y)

    def _on_release(self, overlay: tk.Toplevel, monitor: dict[str, int], event: Any) -> None:
        if self._start is None:
            return
        left, right = sorted((self._start[0], event.x))
        top, bottom = sorted((self._start[1], event.y))
        if right - left >= MIN_ROI_SIDE_PX and bottom - top >= MIN_ROI_SIDE_PX:
            self._result = Box(left + monitor["left"], top + monitor["top"], right - left, bottom - top)
        overlay.destroy()
