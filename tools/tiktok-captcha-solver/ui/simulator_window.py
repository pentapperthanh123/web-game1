"""Captcha Simulator: an interactive fake TikTok captcha popup for end-to-end tests.

The window title contains "TikTok LIVE Studio", so the DesktopDriver finds it with
the default window keyword. The pipeline then screenshots it, classifies, solves
(OpenCV / provider pool) and moves the REAL mouse; this window receives those real
mouse events exactly like a human drag/click and grades PASS / FAIL.

Rendering: one tk.Canvas image item backed by a persistent PhotoImage that is
re-pasted at most once per idle cycle (mouse-move bursts coalesce into one blit).
Scenes (ui/simulator_scenes.py) are pure numpy and work in panel coordinates.
"""

from __future__ import annotations

import tkinter as tk
from typing import Any, Callable

import customtkinter as ctk
import cv2
import numpy as np
from PIL import Image, ImageTk

from core.types import SOLVABLE_CAPTCHA_TYPES, CaptchaType, Point
from ui import strings
from ui.simulator_scenes import PANEL_HEIGHT_PX, PANEL_WIDTH_PX, SimScene, Verdict, create_scene

SIMULATOR_WINDOW_TITLE = "TikTok LIVE Studio — Captcha Simulator"
CANVAS_WIDTH_PX = 560
CANVAS_HEIGHT_PX = 480
CANVAS_BACKGROUND = "#1b1d22"  # dark "app" around the white dialog, like LIVE Studio
PAD_PX = 8
STATUS_FONT = ("Segoe UI", 15, "bold")
OVERLAY_FONT = ("Segoe UI", 30, "bold")
OVERLAY_SUB_FONT = ("Segoe UI", 13)
HINT_FONT = ("Segoe UI", 11)
PASS_COLOR = "#2ecc71"
FAIL_COLOR = "#e74c3c"
IDLE_COLOR = "gray80"
HINT_COLOR = "gray60"
NEUTRAL_BUTTON_COLOR = "gray30"
OVERLAY_SUB_OFFSET_PX = 40
SHAKE_OFFSETS_PX = (-10, 10, -8, 8, -5, 5, -2, 2, 0)
SHAKE_STEP_MS = 35
FAIL_NEXT_DELAY_MS = 1200
MIN_PASS_NEXT_DELAY_S = 2.0
MS_PER_S = 1000
TYPE_CHOICES: dict[str, CaptchaType | None] = {
    strings.SIM_TYPE_AUTO: None,
    **{captcha_type.label: captcha_type for captcha_type in SOLVABLE_CAPTCHA_TYPES},
}
TYPE_HINTS: dict[CaptchaType, str] = {
    CaptchaType.SLIDE: strings.SIM_HINT_SLIDE,
    CaptchaType.ROTATE: strings.SIM_HINT_ROTATE,
    CaptchaType.OBJECT_3D: strings.SIM_HINT_OBJECT_3D,
    CaptchaType.ICON_CLICK: strings.SIM_HINT_ICON,
}


class CaptchaSimulatorWindow(ctk.CTkToplevel):
    def __init__(self, master: Any, pass_next_delay_s: float, on_log: Callable[[str], None]) -> None:
        super().__init__(master)
        self.title(SIMULATOR_WINDOW_TITLE)
        self.resizable(False, False)
        self.protocol("WM_DELETE_WINDOW", self._close)
        self._on_log = on_log
        self._rng = np.random.default_rng()
        self._pass_next_delay_s = max(MIN_PASS_NEXT_DELAY_S, pass_next_delay_s)
        self._scene: SimScene | None = None
        self._is_locked = False
        self._is_closed = False
        self._is_render_pending = False
        self._scheduled: list[str] = []
        self._pass_count = 0
        self._fail_count = 0

        self._type_var = tk.StringVar(self, value=strings.SIM_TYPE_AUTO)
        self._auto_next_var = tk.BooleanVar(self, value=True)
        self._topmost_var = tk.BooleanVar(self, value=True)

        self._build_toolbar()
        self._build_canvas()
        self._build_status()
        self._apply_topmost()
        self._new_challenge()

    # ---------- layout ----------
    def _build_toolbar(self) -> None:
        bar = ctk.CTkFrame(self, fg_color="transparent")
        bar.pack(fill="x", padx=PAD_PX, pady=(PAD_PX, 0))
        ctk.CTkLabel(bar, text=strings.SIM_TYPE_LABEL).pack(side="left", padx=(0, PAD_PX))
        ctk.CTkOptionMenu(bar, values=list(TYPE_CHOICES), variable=self._type_var, command=lambda _value: self._new_challenge()).pack(
            side="left", padx=(0, PAD_PX)
        )
        ctk.CTkButton(bar, text=strings.SIM_BUTTON_NEW, command=self._new_challenge, fg_color=NEUTRAL_BUTTON_COLOR, width=110).pack(
            side="left", padx=(0, PAD_PX)
        )
        options = ctk.CTkFrame(self, fg_color="transparent")
        options.pack(fill="x", padx=PAD_PX, pady=(PAD_PX // 2, 0))
        auto_text = strings.SIM_AUTO_NEXT.format(seconds=self._pass_next_delay_s)
        ctk.CTkSwitch(options, text=auto_text, variable=self._auto_next_var).pack(side="left", padx=(0, PAD_PX))
        ctk.CTkSwitch(options, text=strings.SIM_TOPMOST, variable=self._topmost_var, command=self._apply_topmost).pack(side="left")

    def _build_canvas(self) -> None:
        self._canvas = tk.Canvas(
            self, width=CANVAS_WIDTH_PX, height=CANVAS_HEIGHT_PX, background=CANVAS_BACKGROUND, highlightthickness=0
        )
        self._canvas.pack(padx=PAD_PX, pady=PAD_PX)
        self._panel_origin = ((CANVAS_WIDTH_PX - PANEL_WIDTH_PX) // 2, (CANVAS_HEIGHT_PX - PANEL_HEIGHT_PX) // 2)
        self._photo = ImageTk.PhotoImage(Image.new("RGB", (PANEL_WIDTH_PX, PANEL_HEIGHT_PX)))
        self._panel_item = self._canvas.create_image(*self._panel_origin, anchor="nw", image=self._photo)
        center = (CANVAS_WIDTH_PX // 2, CANVAS_HEIGHT_PX // 2)
        self._overlay_item = self._canvas.create_text(*center, text="", font=OVERLAY_FONT, fill=PASS_COLOR, state="hidden")
        self._overlay_sub_item = self._canvas.create_text(
            center[0], center[1] + OVERLAY_SUB_OFFSET_PX, text="", font=OVERLAY_SUB_FONT, fill=IDLE_COLOR, state="hidden"
        )
        self._canvas.bind("<ButtonPress-1>", self._on_press)
        self._canvas.bind("<B1-Motion>", self._on_motion)
        self._canvas.bind("<ButtonRelease-1>", self._on_release)

    def _build_status(self) -> None:
        self._status = ctk.CTkLabel(self, text="", font=STATUS_FONT, anchor="w", text_color=IDLE_COLOR)
        self._status.pack(fill="x", padx=PAD_PX)
        self._score = ctk.CTkLabel(self, text="", anchor="w", text_color=IDLE_COLOR)
        self._score.pack(fill="x", padx=PAD_PX)
        ctk.CTkLabel(self, text=strings.SIM_FOOTER_HINT, font=HINT_FONT, text_color=HINT_COLOR, anchor="w", justify="left").pack(
            fill="x", padx=PAD_PX, pady=(0, PAD_PX)
        )
        self._update_score()

    # ---------- challenge lifecycle ----------
    def _new_challenge(self) -> None:
        if self._is_closed:
            return
        self._cancel_scheduled()
        self._scene = create_scene(TYPE_CHOICES.get(self._type_var.get()), self._rng)
        self._is_locked = False
        self._canvas.coords(self._panel_item, *self._panel_origin)
        self._canvas.itemconfigure(self._panel_item, state="normal")
        self._canvas.itemconfigure(self._overlay_item, state="hidden")
        self._canvas.itemconfigure(self._overlay_sub_item, state="hidden")
        kind = self._scene.kind
        self._status.configure(text=strings.SIM_STATUS_NEW.format(label=kind.label, hint=TYPE_HINTS[kind]), text_color=IDLE_COLOR)
        self._request_render()

    def _finish(self, verdict: Verdict) -> None:
        if self._scene is None:
            return
        self._is_locked = True
        label = self._scene.kind.label
        color = PASS_COLOR if verdict.passed else FAIL_COLOR
        self._status.configure(text=strings.SIM_STATUS_RESULT.format(label=label, message=verdict.message), text_color=color)
        self._on_log(strings.SIM_LOG_RESULT.format(label=label, message=verdict.message))
        if verdict.passed:
            self._pass_count += 1
            self._show_pass_screen()
        else:
            self._fail_count += 1
            self._shake()
            self._schedule(FAIL_NEXT_DELAY_MS, self._new_challenge)
        self._update_score()

    def _show_pass_screen(self) -> None:
        """Hide the dialog (so the pipeline's verify step sees it gone), then maybe bring a new one."""
        self._canvas.itemconfigure(self._panel_item, state="hidden")
        self._canvas.itemconfigure(self._overlay_item, text=strings.SIM_OVERLAY_PASS, state="normal")
        is_auto_next = bool(self._auto_next_var.get())
        sub_text = strings.SIM_OVERLAY_NEXT.format(seconds=self._pass_next_delay_s) if is_auto_next else strings.SIM_OVERLAY_MANUAL
        self._canvas.itemconfigure(self._overlay_sub_item, text=sub_text, state="normal")
        if is_auto_next:
            self._schedule(int(self._pass_next_delay_s * MS_PER_S), self._new_challenge)

    def _shake(self) -> None:
        origin_x, origin_y = self._panel_origin
        for step, offset in enumerate(SHAKE_OFFSETS_PX):
            self._schedule(step * SHAKE_STEP_MS, lambda dx=offset: self._canvas.coords(self._panel_item, origin_x + dx, origin_y))

    def _update_score(self) -> None:
        self._score.configure(text=strings.SIM_SCORE.format(passed=self._pass_count, failed=self._fail_count))

    # ---------- mouse ----------
    def _to_panel(self, event: Any) -> Point:
        return (float(event.x - self._panel_origin[0]), float(event.y - self._panel_origin[1]))

    def _on_press(self, event: Any) -> None:
        if self._is_locked or self._scene is None:
            return
        verdict = self._scene.press(self._to_panel(event))
        self._request_render()
        if verdict is not None:
            self._finish(verdict)

    def _on_motion(self, event: Any) -> None:
        if self._is_locked or self._scene is None:
            return
        self._scene.drag(self._to_panel(event))
        self._request_render()

    def _on_release(self, event: Any) -> None:
        if self._is_locked or self._scene is None:
            return
        verdict = self._scene.release(self._to_panel(event))
        self._request_render()
        if verdict is not None:
            self._finish(verdict)

    # ---------- rendering ----------
    def _request_render(self) -> None:
        if self._is_render_pending:
            return
        self._is_render_pending = True
        self.after_idle(self._render)

    def _render(self) -> None:
        self._is_render_pending = False
        if self._is_closed or self._scene is None:
            return
        rgb = cv2.cvtColor(self._scene.render(), cv2.COLOR_BGR2RGB)
        self._photo.paste(Image.fromarray(rgb))

    # ---------- housekeeping ----------
    def _schedule(self, delay_ms: int, callback: Callable[[], None]) -> None:
        def guarded() -> None:
            if not self._is_closed:
                callback()

        self._scheduled.append(self.after(delay_ms, guarded))

    def _cancel_scheduled(self) -> None:
        for after_id in self._scheduled:
            try:
                self.after_cancel(after_id)
            except tk.TclError:
                pass  # already fired
        self._scheduled.clear()

    def _apply_topmost(self) -> None:
        # Topmost keeps the main window from covering the dialog the solver screenshots.
        self.attributes("-topmost", bool(self._topmost_var.get()))

    def _close(self) -> None:
        self._is_closed = True
        self._cancel_scheduled()
        self.destroy()
