"""TikTok LIVE connection panel: drives the shared connection on the Node server.

Threading: HTTP calls run on daemon threads (a status poller + one thread per
button press); results reach Tk only through self._updates, drained by after().
"""

from __future__ import annotations

import queue
import threading
import tkinter as tk
from dataclasses import dataclass
from enum import Enum
from typing import Any, Callable

import customtkinter as ctk

from core.config import TikTokConfig
from core.tiktok_link import (
    ConnectionState,
    LiveCheck,
    ServerStatus,
    TikTokLinkError,
    TikTokServerClient,
    clean_username,
)
from ui import strings

UPDATE_POLL_MS = 250
PAD_PX = 6
BUTTON_HEIGHT_PX = 26
BUTTON_FONT = ("Segoe UI", 12, "bold")
SECTION_FONT = ("Segoe UI", 13, "bold")
STATUS_FONT = ("Segoe UI", 12, "bold")
STATUS_DOT = "●"
MESSAGE_WRAP_PX = 420
CONNECT_COLOR = "#1db97a"
DISCONNECT_COLOR = "#d9485f"
NEUTRAL_COLOR = "gray30"
STATE_COLORS: dict[ConnectionState, str] = {
    ConnectionState.CONNECTED: "#2ecc71",
    ConnectionState.CONNECTING: "#f39c12",
    ConnectionState.RECONNECTING: "#f39c12",
    ConnectionState.DISCONNECTED: "gray60",
    ConnectionState.ERROR: "#e74c3c",
    ConnectionState.SERVER_OFFLINE: "#e74c3c",
}
AUTO_CONNECT_STATES = frozenset({ConnectionState.DISCONNECTED, ConnectionState.ERROR})


class UpdateKind(str, Enum):
    STATUS = "status"
    MESSAGE = "message"


@dataclass(frozen=True)
class PanelUpdate:
    kind: UpdateKind
    status: ServerStatus | None = None
    text: str = ""


def describe_state(status: ServerStatus) -> str:
    template = strings.TIKTOK_STATE_LABELS[status.state.value]
    return template.format(username=status.username)


def describe_check(result: LiveCheck) -> str:
    return strings.TIKTOK_CHECK_RESULT.format(status=result.status, message=result.message, latency=result.latency_ms)


class TikTokPanel(ctk.CTkFrame):
    def __init__(self, master: Any, config: TikTokConfig, on_log: Callable[[str], None]) -> None:
        super().__init__(master)
        self._server_url = config.server_url
        self._poll_interval_s = config.status_poll_s
        self._is_auto_connect_pending = config.auto_connect_on_launch
        self._on_log = on_log
        self._updates: queue.Queue[PanelUpdate] = queue.Queue()
        self._stop_polling = threading.Event()
        self._last_status: ServerStatus | None = None

        self._username = tk.StringVar(self, value=config.username)
        self._build_widgets()
        threading.Thread(target=self._poll_status_loop, daemon=True).start()
        self.after(UPDATE_POLL_MS, self._drain_updates)

    # ---------- layout ----------
    def _build_widgets(self) -> None:
        ctk.CTkLabel(self, text=strings.SECTION_TIKTOK, font=SECTION_FONT, anchor="w").pack(
            fill="x", padx=PAD_PX, pady=(PAD_PX // 2, 0)
        )
        ctk.CTkEntry(
            self, textvariable=self._username, height=28, placeholder_text=strings.TIKTOK_USERNAME_PLACEHOLDER
        ).pack(fill="x", padx=PAD_PX, pady=(PAD_PX // 2, PAD_PX // 2))

        actions = ctk.CTkFrame(self, fg_color="transparent")
        actions.pack(fill="x", padx=PAD_PX, pady=(0, PAD_PX // 2))
        buttons = (
            (strings.BUTTON_TIKTOK_CHECK, self._check, NEUTRAL_COLOR),
            (strings.BUTTON_TIKTOK_CONNECT, self._connect, CONNECT_COLOR),
            (strings.BUTTON_TIKTOK_DISCONNECT, self._disconnect, DISCONNECT_COLOR),
        )
        for col, (label, command, color) in enumerate(buttons):
            actions.grid_columnconfigure(col, weight=1, uniform="tt_btn")
            ctk.CTkButton(
                actions, text=label, command=command, fg_color=color, height=BUTTON_HEIGHT_PX, font=BUTTON_FONT
            ).grid(row=0, column=col, sticky="ew", padx=(0 if col == 0 else PAD_PX // 2, 0))

        self._status_label = ctk.CTkLabel(self, text="", font=STATUS_FONT, anchor="w")
        self._status_label.pack(fill="x", padx=PAD_PX)
        self._message_label = ctk.CTkLabel(self, text="", anchor="w", justify="left", wraplength=MESSAGE_WRAP_PX)
        self._message_label.pack(fill="x", padx=PAD_PX, pady=(0, PAD_PX // 2))

    # ---------- public ----------
    @property
    def username(self) -> str:
        return clean_username(self._username.get())

    def set_server_url(self, url: str) -> None:
        self._server_url = url  # read by the poller thread; str assignment is atomic

    def stop(self) -> None:
        self._stop_polling.set()

    # ---------- actions ----------
    def _run_in_background(self, task: Callable[[TikTokServerClient], str]) -> None:
        client = TikTokServerClient(self._server_url)

        def worker() -> None:
            try:
                text = task(client)
            except TikTokLinkError as error:
                text = strings.TIKTOK_LINK_ERROR.format(error=error)
            self._updates.put(PanelUpdate(UpdateKind.MESSAGE, text=text))

        threading.Thread(target=worker, daemon=True).start()

    def _check(self) -> None:
        username = self.username
        self._run_in_background(lambda client: describe_check(client.check(username)))

    def _connect(self) -> None:
        username = self.username
        if not username:
            self._show_message(strings.TIKTOK_NEED_USERNAME)
            return
        self._run_in_background(lambda client: strings.TIKTOK_CONNECT_SENT.format(username=client.connect(username)))

    def _disconnect(self) -> None:
        def task(client: TikTokServerClient) -> str:
            client.disconnect()
            return strings.TIKTOK_DISCONNECT_SENT

        self._run_in_background(task)

    # ---------- polling ----------
    def _poll_status_loop(self) -> None:
        while not self._stop_polling.is_set():
            try:
                status = TikTokServerClient(self._server_url).get_status()
            except TikTokLinkError as error:
                status = ServerStatus.offline(str(error))
            self._updates.put(PanelUpdate(UpdateKind.STATUS, status=status))
            self._stop_polling.wait(self._poll_interval_s)

    def _drain_updates(self) -> None:
        while True:
            try:
                update = self._updates.get_nowait()
            except queue.Empty:
                break
            if update.kind == UpdateKind.STATUS and update.status is not None:
                self._apply_status(update.status)
            else:
                self._show_message(update.text)
        if not self._stop_polling.is_set():
            self.after(UPDATE_POLL_MS, self._drain_updates)

    def _apply_status(self, status: ServerStatus) -> None:
        if not self.username and status.username:
            self._username.set(status.username)
        self._maybe_auto_connect(status)
        if status == self._last_status:
            return  # identical poll result: skip the canvas redraw
        label = describe_state(status)
        self._status_label.configure(text=f"{STATUS_DOT} {label}", text_color=STATE_COLORS[status.state])
        if self._last_status is None or status.state != self._last_status.state:
            detail = f" — {status.error}" if status.error and status.state != ConnectionState.CONNECTED else ""
            self._on_log(strings.TIKTOK_STATE_CHANGED.format(label=label) + detail)
        self._last_status = status

    def _maybe_auto_connect(self, status: ServerStatus) -> None:
        if not self._is_auto_connect_pending or status.state == ConnectionState.SERVER_OFFLINE:
            return  # wait until the server is up (it boots alongside the tool in dev:drink:all)
        self._is_auto_connect_pending = False
        if status.state not in AUTO_CONNECT_STATES or not self.username:
            return  # already live/connecting (e.g. from the drink-bar admin), or nothing to connect to
        self._on_log(strings.TIKTOK_AUTO_CONNECT.format(username=self.username))
        self._connect()

    def _show_message(self, text: str) -> None:
        self._message_label.configure(text=text)
        self._on_log(text)
