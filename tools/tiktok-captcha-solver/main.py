"""Entry point: `python main.py` (or run.bat / pnpm captcha:start)."""

from __future__ import annotations

import ctypes
import logging
import sys
from pathlib import Path

APP_ROOT = Path(__file__).resolve().parent
PER_MONITOR_DPI_AWARE = 2
LOG_FORMAT = "%(asctime)s %(levelname)s %(name)s: %(message)s"


def enable_dpi_awareness() -> None:
    """mss, pyautogui and Tk must all use physical pixels, or clicks land off-target on scaled displays."""
    windll = getattr(ctypes, "windll", None)
    if windll is None:
        return
    try:
        windll.shcore.SetProcessDpiAwareness(PER_MONITOR_DPI_AWARE)
    except (AttributeError, OSError):
        windll.user32.SetProcessDPIAware()


def main() -> None:
    if str(APP_ROOT) not in sys.path:
        sys.path.insert(0, str(APP_ROOT))
    logging.basicConfig(level=logging.INFO, format=LOG_FORMAT)
    enable_dpi_awareness()

    from ui.app_window import AppWindow

    AppWindow().mainloop()


if __name__ == "__main__":
    main()
