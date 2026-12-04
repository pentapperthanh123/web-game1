"""Type 4 - Icon / Character Click: API returns ordered points, click them, then Confirm.

The request carries both the whole dialog frame and the captcha image crop, so each
backend picks what it needs: SadCaptcha uses image + prompt text (DOM on web, OCR on
desktop); 2Captcha workers and Vision LLMs read the prompt from the frame themselves.
Backends answer in frame proportions.
"""

from __future__ import annotations

from core.types import CaptchaSnapshot, CaptchaType, PlanSource, SolvePlan
from solvers.api_client import IconRequest
from solvers.base import (
    CaptchaSolver,
    confirm_point,
    encode_png_b64,
    image_size,
    main_image_for_api,
    proportions_to_frame_points,
    require_image_box,
)


def build_icon_request(snapshot: CaptchaSnapshot) -> IconRequest:
    image_box = require_image_box(snapshot)
    image = main_image_for_api(snapshot, image_box)
    return IconRequest(
        frame_b64=encode_png_b64(snapshot.frame),
        frame_size=image_size(snapshot.frame),
        image_b64=encode_png_b64(image),
        image_size=image_size(image),
        image_box=image_box,
        challenge=snapshot.prompt_text.strip(),
    )


class IconClickSolver(CaptchaSolver):
    captcha_type = CaptchaType.ICON_CLICK

    def solve(self, snapshot: CaptchaSnapshot) -> SolvePlan:
        api = self._require_api()
        proportions = api.solve_icon(build_icon_request(snapshot))
        return SolvePlan(
            captcha_type=self.captcha_type,
            source=PlanSource.API,
            detail=f"API {api.name}: {len(proportions)} điểm theo thứ tự",
            clicks=proportions_to_frame_points(snapshot.frame_box, proportions),
            confirm=confirm_point(snapshot),
        )
