"""Provider & API-keys manager: a fixed-size modal over the main window.

Left: the provider list (tk.Listbox: one native widget, cheap to redraw).
Right: the form of the selected provider; edits are committed to the working copy
whenever the selection changes, and only handed back to the app on "Save".
Key checks run on a daemon thread; results come back through a queue drained by after().
"""

from __future__ import annotations

import queue
import threading
import tkinter as tk
from dataclasses import replace
from typing import Any, Callable

import customtkinter as ctk

from core.config import ApiConfig, ProviderConfig, assign_provider_ids, normalize_api_keys, preset_provider
from core.constants import PROVIDER_PRESETS, ProviderPreset, ProviderType
from solvers.provider_router import KeyCheckResult, check_provider_keys
from ui import strings

DIALOG_WIDTH_PX = 900
DIALOG_HEIGHT_PX = 620
LIST_WIDTH_PX = 280
FIELD_WIDTH_PX = 420
KEYS_HEIGHT_PX = 150
RESULT_HEIGHT_PX = 96
PAD_PX = 8
SMALL_PAD_PX = 3
GRAB_DELAY_MS = 120  # CTkToplevel must be mapped before grab_set succeeds on Windows
CHECK_POLL_MS = 150
NEW_PROVIDER_TYPE = ProviderType.GEMINI
EMPTY_PRESET = ProviderPreset(label="", base_url="", model="")
TYPE_VALUES = [provider_type.value for provider_type in ProviderType]
TEXT_START = "1.0"
TEXT_END = "end"
SECTION_FONT = ("Segoe UI", 14, "bold")
HINT_FONT = ("Segoe UI", 11)
LIST_FONT = ("Segoe UI", 11)
MONO_FONT = ("Consolas", 12)
HINT_COLOR = "gray65"
CHECK_BUTTON_COLOR = "gray30"
SAVE_BUTTON_COLOR = "#1db97a"
REMOVE_BUTTON_COLOR = "#b3261e"
LIST_COLORS = {
    "bg": "#2b2b2b",
    "fg": "#dce4ee",
    "selectbackground": "#1f6aa5",
    "selectforeground": "#ffffff",
}


class FormInvalidError(ValueError):
    """A form value cannot be stored (shown in the result box, the selection stays)."""


def copy_providers(providers: list[ProviderConfig]) -> list[ProviderConfig]:
    return [replace(provider, api_keys=list(provider.api_keys)) for provider in providers]


def describe_list_item(provider: ProviderConfig) -> str:
    state = strings.PROVIDER_STATE_ON if provider.enabled else strings.PROVIDER_STATE_OFF
    return strings.PROVIDER_LIST_ITEM.format(
        state=state, priority=provider.priority, name=provider.display_name, keys=len(provider.api_keys)
    )


def preset_for(type_value: str) -> ProviderPreset | None:
    try:
        return PROVIDER_PRESETS[ProviderType(type_value)]
    except ValueError:
        return None


def describe_check(results: list[KeyCheckResult]) -> str:
    if not results:
        return strings.PROVIDER_CHECK_NO_KEYS
    return "\n".join(strings.PROVIDER_CHECK_LINE.format(key=result.masked_key, message=result.message) for result in results)


class ProviderDialog(ctk.CTkToplevel):
    def __init__(
        self,
        master: Any,
        providers: list[ProviderConfig],
        api_config: ApiConfig,
        on_save: Callable[[list[ProviderConfig]], None],
    ) -> None:
        super().__init__(master)
        self._providers = copy_providers(providers)
        self._api_config = api_config
        self._on_save = on_save
        self._selected: int | None = None
        self._form_type = NEW_PROVIDER_TYPE.value
        self._check_results: queue.Queue[str] = queue.Queue()
        self._is_closed = False

        self.title(strings.PROVIDER_DIALOG_TITLE)
        self.geometry(self._centered_geometry(master))
        self.resizable(False, False)
        self.transient(master)
        self.protocol("WM_DELETE_WINDOW", self._cancel)

        self._name_var = tk.StringVar(self)
        self._type_var = tk.StringVar(self, value=self._form_type)
        self._base_url_var = tk.StringVar(self)
        self._model_var = tk.StringVar(self)
        self._priority_var = tk.StringVar(self)
        self._enabled_var = tk.BooleanVar(self, value=True)

        self.grid_columnconfigure(1, weight=1)
        self.grid_rowconfigure(0, weight=1)
        self._build_list_column()
        self._build_form()
        self._build_bottom_bar()
        self._refresh_list()
        self._select(0 if self._providers else None)
        self.after(GRAB_DELAY_MS, self._take_focus)

    # ---------- layout ----------
    def _centered_geometry(self, master: Any) -> str:
        master.update_idletasks()
        x = master.winfo_rootx() + max(0, (master.winfo_width() - DIALOG_WIDTH_PX) // 2)
        y = master.winfo_rooty() + max(0, (master.winfo_height() - DIALOG_HEIGHT_PX) // 2)
        return f"{DIALOG_WIDTH_PX}x{DIALOG_HEIGHT_PX}+{x}+{y}"

    def _take_focus(self) -> None:
        if self._is_closed:
            return
        self.lift()
        self.focus_force()
        try:
            self.grab_set()
        except tk.TclError:
            pass  # another grab is active (e.g. a file dialog): the dialog still works, just not modal

    def _build_list_column(self) -> None:
        column = ctk.CTkFrame(self, width=LIST_WIDTH_PX)
        column.grid(row=0, column=0, sticky="nsew", padx=(PAD_PX, 0), pady=PAD_PX)
        column.grid_rowconfigure(1, weight=1)
        column.grid_columnconfigure((0, 1), weight=1)
        ctk.CTkLabel(column, text=strings.PROVIDER_LIST_TITLE, font=SECTION_FONT, anchor="w").grid(
            row=0, column=0, columnspan=2, sticky="w", padx=PAD_PX, pady=(PAD_PX, SMALL_PAD_PX)
        )
        self._listbox = tk.Listbox(
            column,
            font=LIST_FONT,
            activestyle="none",
            exportselection=False,  # keep the selection while typing in the form
            highlightthickness=0,
            borderwidth=0,
            **LIST_COLORS,
        )
        self._listbox.grid(row=1, column=0, columnspan=2, sticky="nsew", padx=PAD_PX)
        self._listbox.bind("<<ListboxSelect>>", self._on_list_select)
        ctk.CTkButton(column, text=strings.BUTTON_PROVIDER_ADD, command=self._add_provider).grid(
            row=2, column=0, sticky="ew", padx=(PAD_PX, SMALL_PAD_PX), pady=PAD_PX
        )
        ctk.CTkButton(
            column, text=strings.BUTTON_PROVIDER_REMOVE, command=self._remove_provider, fg_color=REMOVE_BUTTON_COLOR
        ).grid(row=2, column=1, sticky="ew", padx=(SMALL_PAD_PX, PAD_PX), pady=PAD_PX)

    def _build_form(self) -> None:
        form = ctk.CTkFrame(self)
        form.grid(row=0, column=1, sticky="nsew", padx=PAD_PX, pady=PAD_PX)
        form.grid_columnconfigure(1, weight=1)
        self._form = form
        rows = (
            (strings.FIELD_PROVIDER_NAME, ctk.CTkEntry(form, textvariable=self._name_var, width=FIELD_WIDTH_PX)),
            (
                strings.FIELD_PROVIDER_TYPE,
                ctk.CTkOptionMenu(
                    form, values=TYPE_VALUES, variable=self._type_var, command=self._on_type_change, width=FIELD_WIDTH_PX
                ),
            ),
        )
        for row, (label, widget) in enumerate(rows):
            self._grid_field(row, label, widget)
        self._hint = ctk.CTkLabel(form, text="", font=HINT_FONT, text_color=HINT_COLOR, anchor="w")
        self._hint.grid(row=2, column=1, sticky="w", padx=PAD_PX)
        self._grid_field(3, strings.FIELD_PROVIDER_BASE_URL, ctk.CTkEntry(form, textvariable=self._base_url_var))
        self._grid_field(4, strings.FIELD_PROVIDER_MODEL, ctk.CTkEntry(form, textvariable=self._model_var))
        self._grid_field(5, strings.FIELD_PROVIDER_PRIORITY, ctk.CTkEntry(form, textvariable=self._priority_var))
        ctk.CTkSwitch(form, text=strings.FIELD_PROVIDER_ENABLED, variable=self._enabled_var).grid(
            row=6, column=1, sticky="w", padx=PAD_PX, pady=SMALL_PAD_PX
        )
        ctk.CTkLabel(form, text=strings.FIELD_PROVIDER_KEYS, anchor="w").grid(
            row=7, column=0, columnspan=2, sticky="w", padx=PAD_PX, pady=(PAD_PX, 0)
        )
        self._keys = ctk.CTkTextbox(form, height=KEYS_HEIGHT_PX, font=MONO_FONT, wrap="none")
        self._keys.grid(row=8, column=0, columnspan=2, sticky="nsew", padx=PAD_PX, pady=SMALL_PAD_PX)
        self._result = ctk.CTkTextbox(form, height=RESULT_HEIGHT_PX, font=MONO_FONT, state="disabled")
        self._result.grid(row=9, column=0, columnspan=2, sticky="nsew", padx=PAD_PX, pady=(SMALL_PAD_PX, PAD_PX))

    def _grid_field(self, row: int, label: str, widget: Any) -> None:
        ctk.CTkLabel(self._form, text=label, anchor="w").grid(row=row, column=0, sticky="w", padx=PAD_PX)
        widget.grid(row=row, column=1, sticky="ew", padx=PAD_PX, pady=SMALL_PAD_PX)

    def _build_bottom_bar(self) -> None:
        bar = ctk.CTkFrame(self, fg_color="transparent")
        bar.grid(row=1, column=0, columnspan=2, sticky="ew", padx=PAD_PX, pady=(0, PAD_PX))
        bar.grid_columnconfigure(0, weight=1)
        self._check_button = ctk.CTkButton(
            bar, text=strings.BUTTON_PROVIDER_CHECK, command=self._check_keys, fg_color=CHECK_BUTTON_COLOR
        )
        self._check_button.grid(row=0, column=0, sticky="w")
        ctk.CTkButton(bar, text=strings.BUTTON_PROVIDER_CANCEL, command=self._cancel, fg_color=CHECK_BUTTON_COLOR).grid(
            row=0, column=1, padx=PAD_PX
        )
        ctk.CTkButton(bar, text=strings.BUTTON_PROVIDER_SAVE, command=self._save, fg_color=SAVE_BUTTON_COLOR).grid(
            row=0, column=2
        )

    # ---------- list ----------
    def _refresh_list(self) -> None:
        self._listbox.delete(0, tk.END)
        for provider in self._providers:
            self._listbox.insert(tk.END, describe_list_item(provider))
        if self._selected is not None:
            self._listbox.selection_set(self._selected)

    def _on_list_select(self, _event: Any) -> None:
        picked = self._listbox.curselection()
        if not picked or picked[0] == self._selected:
            return
        if not self._commit_form_or_report():
            self._listbox.selection_clear(0, tk.END)
            self._listbox.selection_set(self._selected)
            return
        self._refresh_list()
        self._select(picked[0])

    def _select(self, index: int | None) -> None:
        self._selected = index
        self._listbox.selection_clear(0, tk.END)
        if index is None:
            self._load_form(None)
            self._show_result(strings.PROVIDER_EMPTY_HINT)
            return
        self._listbox.selection_set(index)
        self._listbox.see(index)
        self._load_form(self._providers[index])
        self._show_result("")

    def _add_provider(self) -> None:
        if not self._commit_form_or_report():
            return
        next_priority = max((provider.priority for provider in self._providers), default=0) + 1
        provider = preset_provider(NEW_PROVIDER_TYPE, [])
        provider.id = ""
        provider.priority = next_priority
        self._providers.append(provider)  # id is assigned on save, from the type chosen by then
        self._refresh_list()
        self._select(len(self._providers) - 1)

    def _remove_provider(self) -> None:
        if self._selected is None:
            return
        removed_index = self._selected
        self._providers.pop(removed_index)
        self._selected = None
        self._refresh_list()
        self._select(min(removed_index, len(self._providers) - 1) if self._providers else None)

    # ---------- form ----------
    def _load_form(self, provider: ProviderConfig | None) -> None:
        source = provider or ProviderConfig()
        self._form_type = source.type
        self._name_var.set(source.name)
        self._type_var.set(source.type)
        self._base_url_var.set(source.base_url)
        self._model_var.set(source.model)
        self._priority_var.set(str(source.priority))
        self._enabled_var.set(source.enabled)
        self._keys.delete(TEXT_START, TEXT_END)
        self._keys.insert(TEXT_START, "\n".join(source.api_keys))
        self._hint.configure(text=strings.PROVIDER_TYPE_HINTS.get(source.type, ""))

    def _commit_form(self) -> None:
        """Write the form into the selected provider; raises FormInvalidError."""
        if self._selected is None:
            return
        raw_priority = self._priority_var.get().strip()
        try:
            priority = int(raw_priority)
        except ValueError as error:
            raise FormInvalidError(strings.PROVIDER_INVALID_PRIORITY.format(value=raw_priority)) from error
        provider = self._providers[self._selected]
        provider.name = self._name_var.get().strip()
        provider.type = self._type_var.get()
        provider.base_url = self._base_url_var.get().strip()
        provider.model = self._model_var.get().strip()
        provider.priority = priority
        provider.enabled = bool(self._enabled_var.get())
        provider.api_keys = normalize_api_keys(self._keys.get(TEXT_START, TEXT_END))

    def _commit_form_or_report(self) -> bool:
        try:
            self._commit_form()
        except FormInvalidError as error:
            self._show_result(str(error))
            return False
        return True

    def _on_type_change(self, new_type: str) -> None:
        """Swap in the new type's preset wherever the user kept the previous preset (or left it blank)."""
        old_preset = preset_for(self._form_type) or EMPTY_PRESET
        new_preset = preset_for(new_type)
        self._form_type = new_type
        self._hint.configure(text=strings.PROVIDER_TYPE_HINTS.get(new_type, ""))
        if new_preset is None:
            return
        for variable, old_value, new_value in (
            (self._name_var, old_preset.label, new_preset.label),
            (self._base_url_var, old_preset.base_url, new_preset.base_url),
            (self._model_var, old_preset.model, new_preset.model),
        ):
            current = variable.get().strip()
            if not current or current == old_value:
                variable.set(new_value)
        if self._commit_form_or_report():
            self._refresh_list()  # the list shows the new name right away

    def _show_result(self, text: str) -> None:
        self._result.configure(state="normal")
        self._result.delete(TEXT_START, TEXT_END)
        self._result.insert(TEXT_START, text)
        self._result.configure(state="disabled")

    # ---------- key check ----------
    def _check_keys(self) -> None:
        if self._selected is None or not self._commit_form_or_report():
            return
        provider = replace(self._providers[self._selected], api_keys=list(self._providers[self._selected].api_keys))
        self._refresh_list()
        if not provider.api_keys:
            self._show_result(strings.PROVIDER_CHECK_NO_KEYS)
            return
        self._show_result(strings.PROVIDER_CHECKING.format(count=len(provider.api_keys), name=provider.display_name))
        self._check_button.configure(state="disabled")

        def worker() -> None:
            self._check_results.put(describe_check(check_provider_keys(provider, self._api_config)))

        threading.Thread(target=worker, daemon=True).start()
        self.after(CHECK_POLL_MS, self._poll_check)

    def _poll_check(self) -> None:
        if self._is_closed:
            return
        try:
            text = self._check_results.get_nowait()
        except queue.Empty:
            self.after(CHECK_POLL_MS, self._poll_check)
            return
        self._show_result(text)
        self._check_button.configure(state="normal")

    # ---------- close ----------
    def _save(self) -> None:
        if not self._commit_form_or_report():
            return
        assign_provider_ids(self._providers)
        self._providers.sort(key=lambda provider: provider.priority)
        self._on_save(self._providers)
        self._close()

    def _cancel(self) -> None:
        self._close()

    def _close(self) -> None:
        self._is_closed = True
        self.grab_release()
        self.destroy()
