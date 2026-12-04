"""TikTok Studio Web: Playwright attached over CDP to the user's own Chrome.

Chrome must run with --remote-debugging-port and its own --user-data-dir
(Chrome 136+ refuses remote debugging on the default profile). The "Mở Chrome
(CDP)" button calls launch_browser_with_cdp() for that.

The captcha DOM gives: exact element boxes, the prompt text, and the original
images, which beat screenshot heuristics. Screenshot analysis fills any gaps.
Coordinates are CSS pixels of the page viewport (same space as page.mouse).
"""

from __future__ import annotations

import base64
import logging
import os
import subprocess
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlparse

import cv2
import numpy as np

from core.config import WebConfig
from core.constants import CHROME_PROFILE_DIR
from core.detector import analyze_layout, handle_from_track
from core.human_mouse import MouseBackend
from core.imaging import to_bgr
from core.types import Box, CaptchaLayout, CaptchaSnapshot, CaptchaType, Circle, DomImages, Point
from drivers.base import CaptchaDriver, DriverError

LOGGER = logging.getLogger(__name__)

# Best-known TikTok captcha selectors at the time of writing. TikTok renames
# classes often: override any list via config.web.selectors.<key>.
DEFAULT_SELECTORS: dict[str, list[str]] = {
    "container": [
        "#captcha-verify-container-main-page",
        "#captcha_container",
        ".captcha-verify-container",
        "div[class*='captcha_verify_container']",
        "div[class*='captcha-verify-container']",
    ],
    "slider_handle": [
        ".secsdk-captcha-drag-icon",
        "#captcha_slide_button",
        "[class*='captcha_verify_slide--button']",
        "[class*='drag-icon']",
    ],
    "slider_track": [
        ".captcha_verify_slide--slidebar",
        "[class*='slidebar']",
        "#secsdk-captcha-drag-wrapper",
        "[class*='captcha-slider']",
    ],
    "confirm_button": [
        ".verify-captcha-submit-button",
        "button:has-text('Confirm')",
        "button:has-text('Xác nhận')",
        "div[class*='submit-button']",
    ],
    "prompt": [".captcha_verify_bar", "[class*='captcha_verify_bar']", "[class*='verify-bar']"],
    "rotate_outer": ["[data-testid='whirl-outer-img']", "img[class*='whirl-outer']"],
    "rotate_inner": ["[data-testid='whirl-inner-img']", "img[class*='whirl-inner']"],
    "slide_background": ["#captcha-verify-image", "img[class*='captcha_verify_img--wrapper']"],
    "slide_piece": [".captcha_verify_img_slide", "img[class*='verify_img_slide']"],
    "click_image": ["#captcha-verify-image", "img[class*='captcha_verify_img']"],
}

DEFAULT_CDP_PORT = 9222
LOCATOR_TIMEOUT_MS = 3000
MOUSE_START_OFFSET_PX = 40.0
DATA_URL_PREFIX = "data:"
BLOB_URL_PREFIX = "blob:"
BLOB_TO_DATA_URL_JS = """
async (img) => {
  const response = await fetch(img.src);
  const blob = await response.blob();
  return await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}
"""
BROWSER_CANDIDATES = (
    r"%ProgramFiles%\Google\Chrome\Application\chrome.exe",
    r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe",
    r"%LocalAppData%\Google\Chrome\Application\chrome.exe",
    r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe",
    r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe",
)


class PlaywrightMouse(MouseBackend):
    def __init__(self, page: Any, start: Point) -> None:
        self._page = page
        self._position = start

    def position(self) -> Point:
        return self._position

    def move_to(self, x: float, y: float) -> None:
        self._page.mouse.move(x, y)
        self._position = (x, y)

    def press(self) -> None:
        self._page.mouse.down()

    def release(self) -> None:
        self._page.mouse.up()


def resolve_browser_path(config: WebConfig) -> str:
    if config.chrome_path and Path(config.chrome_path).exists():
        return config.chrome_path
    for candidate in BROWSER_CANDIDATES:
        expanded = os.path.expandvars(candidate)
        if Path(expanded).exists():
            return expanded
    raise DriverError("Không tìm thấy Chrome/Edge. Điền đường dẫn trong cấu hình web.chrome_path")


def launch_browser_with_cdp(config: WebConfig) -> subprocess.Popen[bytes]:
    port = urlparse(config.cdp_url).port or DEFAULT_CDP_PORT
    CHROME_PROFILE_DIR.mkdir(parents=True, exist_ok=True)
    arguments = [
        resolve_browser_path(config),
        f"--remote-debugging-port={port}",
        f"--user-data-dir={CHROME_PROFILE_DIR}",
        config.start_url,
    ]
    return subprocess.Popen(arguments)


def decode_image_bytes(data: bytes) -> np.ndarray | None:
    if not data:
        return None
    return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_UNCHANGED)


def decode_data_url(url: str) -> np.ndarray | None:
    _, _, encoded = url.partition(",")
    return decode_image_bytes(base64.b64decode(encoded))


class WebDriver(CaptchaDriver):
    name = "web"

    def __init__(self, config: WebConfig) -> None:
        self._config = config
        self._selectors = {**DEFAULT_SELECTORS, **config.selectors}
        self._playwright: Any = None
        self._browser: Any = None
        self._mouse: PlaywrightMouse | None = None

    def connect(self) -> None:
        from playwright.sync_api import Error as PlaywrightError
        from playwright.sync_api import sync_playwright

        self._playwright = sync_playwright().start()
        try:
            self._browser = self._playwright.chromium.connect_over_cdp(self._config.cdp_url)
        except PlaywrightError as error:
            self.close()
            raise DriverError(
                f"Không kết nối được Chrome tại {self._config.cdp_url}. Bấm 'Mở Chrome (CDP)' trước. ({error})"
            ) from error

    def close(self) -> None:
        if self._browser is not None:
            self._browser.close()  # over CDP this only disconnects; the user's Chrome stays open
            self._browser = None
        if self._playwright is not None:
            self._playwright.stop()
            self._playwright = None

    def mouse_backend(self) -> MouseBackend:
        if self._mouse is None:
            raise DriverError("Chưa có trang chứa captcha")
        return self._mouse

    def _tiktok_pages(self) -> list[Any]:
        if self._browser is None:
            raise DriverError("Web driver chưa connect()")
        keyword = self._config.url_keyword.lower()
        return [page for context in self._browser.contexts for page in context.pages if keyword in page.url.lower()]

    def _first_visible(self, scope: Any, key: str) -> Any | None:
        for selector in self._selectors.get(key, []):
            locator = scope.locator(selector).first
            if locator.count() and locator.is_visible():
                return locator
        return None

    def _locate_container(self) -> tuple[Any, Any] | None:
        from playwright.sync_api import Error as PlaywrightError

        for page in self._tiktok_pages():
            for frame in page.frames:
                try:
                    container = self._first_visible(frame, "container")
                except PlaywrightError:
                    continue  # frame navigated or detached mid-scan
                if container is not None:
                    return page, container
        return None

    def find_captcha(self) -> CaptchaSnapshot | None:
        from playwright.sync_api import Error as PlaywrightError

        located = self._locate_container()
        if located is None:
            return None
        page, container = located
        try:
            return self._build_snapshot(page, container)
        except PlaywrightError as error:
            LOGGER.info("Captcha DOM thay đổi khi đang đọc: %s", error)
            return None

    def _relative_box(self, locator: Any, origin: Point) -> Box | None:
        bounds = locator.bounding_box(timeout=LOCATOR_TIMEOUT_MS)
        if bounds is None:
            return None
        return Box(
            round(bounds["x"] - origin[0]), round(bounds["y"] - origin[1]), round(bounds["width"]), round(bounds["height"])
        )

    def _part_box(self, container: Any, key: str, origin: Point) -> Box | None:
        locator = self._first_visible(container, key)
        return self._relative_box(locator, origin) if locator is not None else None

    def _fetch_image(self, page: Any, image_locator: Any) -> np.ndarray | None:
        source = image_locator.get_attribute("src", timeout=LOCATOR_TIMEOUT_MS) or ""
        if source.startswith(DATA_URL_PREFIX):
            return decode_data_url(source)
        if source.startswith(BLOB_URL_PREFIX):
            return decode_data_url(image_locator.evaluate(BLOB_TO_DATA_URL_JS))
        if not source:
            return None
        response = page.request.get(urljoin(page.url, source))
        return decode_image_bytes(response.body()) if response.ok else None

    def _largest_image(self, container: Any, origin: Point) -> tuple[Any, Box] | None:
        boxed = []
        for image in container.locator("img").all():
            box = self._relative_box(image, origin)
            if box is not None and box.area > 0:
                boxed.append((image, box))
        if not boxed:
            return None
        return max(boxed, key=lambda item: item[1].area)

    def _read_prompt(self, container: Any) -> str:
        prompt = self._first_visible(container, "prompt")
        source = prompt if prompt is not None else container
        return source.inner_text(timeout=LOCATOR_TIMEOUT_MS).strip()

    def _dom_images(self, container: Any, origin: Point) -> tuple[CaptchaType | None, Any, Any]:
        """Return (type hint, main image locator, piece image locator)."""
        outer = self._first_visible(container, "rotate_outer")
        if outer is not None:
            return CaptchaType.ROTATE, outer, self._first_visible(container, "rotate_inner")
        piece = self._first_visible(container, "slide_piece")
        if piece is not None:
            return CaptchaType.SLIDE, self._first_visible(container, "slide_background"), piece
        main = self._first_visible(container, "click_image")
        if main is None:
            largest = self._largest_image(container, origin)
            main = largest[0] if largest is not None else None
        return None, main, None

    def _build_snapshot(self, page: Any, container: Any) -> CaptchaSnapshot | None:
        frame = decode_image_bytes(container.screenshot(scale="css", timeout=LOCATOR_TIMEOUT_MS))
        bounds = container.bounding_box(timeout=LOCATOR_TIMEOUT_MS)
        if frame is None or bounds is None:
            return None
        frame = to_bgr(frame)
        origin = (float(bounds["x"]), float(bounds["y"]))

        type_hint, main_locator, piece_locator = self._dom_images(container, origin)
        dom_layout = self._dom_layout(container, origin, main_locator, piece_locator)
        layout = merge_layouts(dom_layout, analyze_layout(frame), frame.shape[1])
        if not layout.is_complete:
            return None
        dom_images = DomImages(
            main=self._fetch_image(page, main_locator) if main_locator is not None else None,
            piece=self._fetch_image(page, piece_locator) if piece_locator is not None else None,
        )
        self._mouse = PlaywrightMouse(page, (origin[0] - MOUSE_START_OFFSET_PX, origin[1] - MOUSE_START_OFFSET_PX))
        return CaptchaSnapshot(
            frame=frame,
            origin=origin,
            layout=layout,
            prompt_text=self._read_prompt(container),
            type_hint=type_hint,
            dom_images=dom_images,
        )

    def _dom_layout(self, container: Any, origin: Point, main_locator: Any, piece_locator: Any) -> CaptchaLayout:
        image = self._relative_box(main_locator, origin) if main_locator is not None else None
        piece = self._relative_box(piece_locator, origin) if piece_locator is not None else None
        circle = None
        if piece is not None and self._first_visible(container, "rotate_inner") is not None:
            circle = Circle(piece.center[0], piece.center[1], piece.w / 2)
        return CaptchaLayout(
            image=image,
            slider_track=self._part_box(container, "slider_track", origin),
            slider_handle=self._part_box(container, "slider_handle", origin),
            confirm_button=self._part_box(container, "confirm_button", origin),
            inner_circle=circle,
        )


def merge_layouts(dom: CaptchaLayout, visual: CaptchaLayout, frame_width: int) -> CaptchaLayout:
    """DOM boxes win; screenshot heuristics fill whatever the selectors missed."""
    image = dom.image or visual.image
    track = dom.slider_track or visual.slider_track
    handle = dom.slider_handle or visual.slider_handle
    if handle is None and track is not None:
        handle = handle_from_track(track)
    if track is None and handle is not None and image is not None:
        track = Box(image.x, handle.y, image.w, handle.h)  # TikTok's track spans the image width
    header = visual.header
    if header is None and image is not None and image.y > 0:
        header = Box(0, 0, frame_width, image.y)
    return CaptchaLayout(
        image=image,
        header=header,
        slider_track=track,
        slider_handle=handle,
        confirm_button=dom.confirm_button or visual.confirm_button,
        inner_circle=dom.inner_circle or visual.inner_circle,
    )
