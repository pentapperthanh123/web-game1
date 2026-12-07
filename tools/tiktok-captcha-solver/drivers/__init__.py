"""Driver factory keyed by run mode."""

from __future__ import annotations

from typing import Callable

from core.config import AppConfig
from core.constants import RunMode
from drivers.base import CaptchaDriver, DriverError


def _create_desktop(config: AppConfig) -> CaptchaDriver:
    from drivers.desktop_driver import DesktopDriver

    return DesktopDriver(config.desktop)


def _create_web(config: AppConfig) -> CaptchaDriver:
    from drivers.web_driver import WebDriver

    return WebDriver(config.web)


DRIVER_FACTORIES: dict[str, Callable[[AppConfig], CaptchaDriver]] = {
    RunMode.DESKTOP.value: _create_desktop,
    RunMode.WEB.value: _create_web,
}


def create_driver(config: AppConfig) -> CaptchaDriver:
    factory = DRIVER_FACTORIES.get(config.general.mode)
    if factory is None:
        raise DriverError(f"Chế độ không hỗ trợ: {config.general.mode}")
    return factory(config)
