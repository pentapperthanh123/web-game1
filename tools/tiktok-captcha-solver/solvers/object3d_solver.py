"""Type 3 - 3D Same-Object: API returns 2 points, click them, then Confirm."""

from __future__ import annotations

from core.types import CaptchaSnapshot, CaptchaType, PlanSource, SolvePlan
from solvers.base import (
    CaptchaSolver,
    SolverError,
    confirm_point,
    encode_png_b64,
    image_size,
    main_image_for_api,
    proportions_to_frame_points,
    require_image_box,
)

REQUIRED_POINT_COUNT = 2


class Object3DSolver(CaptchaSolver):
    captcha_type = CaptchaType.OBJECT_3D

    def solve(self, snapshot: CaptchaSnapshot) -> SolvePlan:
        api = self._require_api()
        image_box = require_image_box(snapshot)
        image = main_image_for_api(snapshot, image_box)
        proportions = api.solve_object3d(encode_png_b64(image), image_size(image))
        if len(proportions) < REQUIRED_POINT_COUNT:
            raise SolverError(f"API chỉ trả về {len(proportions)} điểm, cần {REQUIRED_POINT_COUNT}")
        clicks = proportions_to_frame_points(image_box, proportions[:REQUIRED_POINT_COUNT])
        return SolvePlan(
            captcha_type=self.captcha_type,
            source=PlanSource.API,
            detail=f"API {api.name}: 2 vật thể giống nhau",
            clicks=clicks,
            confirm=confirm_point(snapshot),
        )
