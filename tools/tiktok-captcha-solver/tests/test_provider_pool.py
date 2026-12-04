"""Offline tests for the multi-provider pool (no network).

Covers key round-robin, cooldown on 429/402/401/timeout, provider fallback and
priority, HTTP failure classification, LLM answer parsing / coordinate
normalisation, the pooled API facade and backward-compatible config loading.
"""

from __future__ import annotations

import base64
import json
from pathlib import Path

import cv2
import numpy as np
import pytest

from core.config import AppConfig, ProviderConfig, load_config, normalize_api_keys
from core.provider_pool import (
    KEY_COOLDOWN_S,
    KeyFailure,
    PoolExhaustedError,
    ProviderCallError,
    ProviderKeyError,
    ProviderPool,
    mask_key,
)
from core.types import Box, CaptchaType, Point
from solvers.api_client import ApiError, ApiKeyFailureError, IconRequest, classify_http_failure, png_size
from solvers.captcha_services import SadCaptchaBackend, classify_task_error
from solvers import provider_router
from solvers.llm_vision_solver import LlmVisionBackend, extract_json_object, parse_points
from solvers.provider_router import PooledCaptchaApi, create_captcha_api


class FakeClock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def make_provider(provider_id: str, keys: list[str], priority: int = 1, enabled: bool = True) -> ProviderConfig:
    return ProviderConfig(id=provider_id, name=provider_id, type="gemini", api_keys=keys, priority=priority, enabled=enabled)


def always_supported(_provider: ProviderConfig) -> bool:
    return True


def flatten(points: list[Point]) -> list[float]:
    return [value for point in points for value in point]


def png_b64(width: int, height: int) -> str:
    is_ok, buffer = cv2.imencode(".png", np.zeros((height, width, 3), np.uint8))
    assert is_ok
    return base64.b64encode(buffer.tobytes()).decode("ascii")


# ---------------------------------------------------------------- pool
def test_round_robin_spreads_calls_over_keys() -> None:
    pool = ProviderPool([make_provider("p", ["k1", "k2", "k3"])])
    used = [pool.run(always_supported, lambda _provider, key: key) for _ in range(4)]
    assert used == ["k1", "k2", "k3", "k1"]


def test_rate_limited_key_cools_down_then_returns() -> None:
    clock = FakeClock()
    notices: list[str] = []
    pool = ProviderPool([make_provider("p", ["bad-key-0001", "good-key-002"])], notify=notices.append, clock=clock)

    def operation(_provider: ProviderConfig, key: str) -> str:
        if key == "bad-key-0001":
            raise ProviderKeyError("429", KeyFailure.RATE_LIMITED)
        return key

    assert pool.run(always_supported, operation) == "good-key-002"
    assert len(notices) == 1 and "429" in notices[0]
    assert pool.available_keys(pool.providers[0]) == ["good-key-002"]
    clock.now += KEY_COOLDOWN_S[KeyFailure.RATE_LIMITED] + 1
    assert set(pool.available_keys(pool.providers[0])) == {"bad-key-0001", "good-key-002"}


def test_retry_after_extends_cooldown() -> None:
    clock = FakeClock()
    pool = ProviderPool([make_provider("p", ["only"])], clock=clock)

    def operation(_provider: ProviderConfig, _key: str) -> str:
        raise ProviderKeyError("429", KeyFailure.RATE_LIMITED, retry_after_s=500)

    with pytest.raises(PoolExhaustedError):
        pool.run(always_supported, operation)
    clock.now += KEY_COOLDOWN_S[KeyFailure.RATE_LIMITED] + 1
    assert pool.available_keys(pool.providers[0]) == []
    clock.now += 500
    assert pool.available_keys(pool.providers[0]) == ["only"]


def test_falls_back_to_next_provider_by_priority() -> None:
    first = make_provider("first", ["a1", "a2"], priority=1)
    second = make_provider("second", ["b1"], priority=2)
    pool = ProviderPool([second, first])  # list order must not matter, priority does
    calls: list[str] = []

    def operation(provider: ProviderConfig, key: str) -> str:
        calls.append(key)
        if provider.id == "first":
            raise ProviderKeyError("402", KeyFailure.NO_CREDIT)
        return provider.id

    assert pool.run(always_supported, operation) == "second"
    assert calls == ["a1", "a2", "b1"]


def test_provider_error_skips_remaining_keys_of_that_provider() -> None:
    pool = ProviderPool([make_provider("flaky", ["x1", "x2"], priority=1), make_provider("ok", ["y1"], priority=2)])
    calls: list[str] = []

    def operation(provider: ProviderConfig, key: str) -> str:
        calls.append(key)
        if provider.id == "flaky":
            raise ProviderCallError("bad JSON")
        return key

    assert pool.run(always_supported, operation) == "y1"
    assert calls == ["x1", "y1"]


def test_disabled_and_keyless_providers_are_ignored() -> None:
    pool = ProviderPool([make_provider("off", ["k"], enabled=False), make_provider("empty", [])])
    assert pool.providers == []
    with pytest.raises(PoolExhaustedError):
        pool.run(always_supported, lambda _provider, key: key)


def test_exhausted_error_lists_every_failure() -> None:
    pool = ProviderPool([make_provider("p", ["key-number-one", "key-number-two"])])

    def operation(_provider: ProviderConfig, _key: str) -> str:
        raise ProviderKeyError("401", KeyFailure.UNAUTHORIZED)

    with pytest.raises(PoolExhaustedError) as caught:
        pool.run(always_supported, operation)
    assert str(caught.value).count(KeyFailure.UNAUTHORIZED.label) == 2


def test_mask_key_hides_the_middle() -> None:
    assert mask_key("AIzaSyABCDEFGHIJ1234") == "AIza…1234"
    assert mask_key("short") == "…"


# ---------------------------------------------------------------- error classification
@pytest.mark.parametrize(
    ("status", "body", "expected"),
    [
        (429, "", KeyFailure.RATE_LIMITED),
        (402, "", KeyFailure.NO_CREDIT),
        (401, "", KeyFailure.UNAUTHORIZED),
        (403, "", KeyFailure.UNAUTHORIZED),
        (503, "", KeyFailure.SERVER_ERROR),
        (400, '{"error": {"status": "INVALID_ARGUMENT", "reason": "API_KEY_INVALID"}}', KeyFailure.UNAUTHORIZED),
        (400, '{"error": "bad image"}', None),
    ],
)
def test_classify_http_failure(status: int, body: str, expected: KeyFailure | None) -> None:
    assert classify_http_failure(status, body) == expected


def test_classify_task_error_codes() -> None:
    assert classify_task_error("ERROR_ZERO_BALANCE") == KeyFailure.NO_CREDIT
    assert classify_task_error("ERROR_KEY_DOES_NOT_EXIST") == KeyFailure.UNAUTHORIZED
    assert classify_task_error("ERROR_NO_SLOT_AVAILABLE") == KeyFailure.RATE_LIMITED
    assert classify_task_error("ERROR_CAPTCHA_UNSOLVABLE") is None


def test_sadcaptcha_icon_without_prompt_falls_through_without_network() -> None:
    provider = ProviderConfig(id="sad", type="sadcaptcha", base_url="http://127.0.0.1:9", api_keys=["k"])
    backend = SadCaptchaBackend(provider, "k", AppConfig().api)
    request = IconRequest("", (100, 100), "", (50, 50), Box(0, 0, 50, 50), challenge="")
    with pytest.raises(ApiError):
        backend.solve_icon(request)


# ---------------------------------------------------------------- LLM parsing
def test_extract_json_tolerates_fences_and_prose() -> None:
    reply = 'Sure! Here it is:\n```json\n{"points": [{"x": 100, "y": 900}]}\n```\nGood luck.'
    assert extract_json_object(reply) == {"points": [{"x": 100, "y": 900}]}
    with pytest.raises(ApiError):
        extract_json_object("I cannot help with that.")


@pytest.mark.parametrize(
    ("points", "expected"),
    [
        ([{"x": 250, "y": 500}], [(0.25, 0.5)]),  # 0..1000 grid (what we ask for)
        ([{"x": 0.25, "y": 0.5}], [(0.25, 0.5)]),  # fractions
        ([{"x": 1600, "y": 1200}], [(0.8, 0.6)]),  # raw pixels of a 2000x2000 image
        ([{"x": 1200, "y": -5}], [(0.6, 0.0)]),  # clamped into the image
    ],
)
def test_parse_points_normalises_coordinates(points: list[dict[str, float]], expected: list[Point]) -> None:
    assert flatten(parse_points({"points": points}, (2000, 2000))) == pytest.approx(flatten(expected))


class ScriptedLlm(LlmVisionBackend):
    """Backend whose model reply is fixed: tests the prompt -> parse path offline."""

    provider_type = "test"

    def __init__(self, reply: str) -> None:
        super().__init__(ProviderConfig(id="llm", type="gemini", api_keys=["k"]), "k", AppConfig().api)
        self._reply = reply
        self.prompts: list[str] = []

    def _complete(self, prompt: str, images_b64: list[str]) -> str:
        self.prompts.append(prompt)
        return self._reply

    def ping(self) -> str:
        return "ok"


def test_llm_icon_uses_frame_and_challenge_hint() -> None:
    llm = ScriptedLlm('{"points": [{"x": 500, "y": 100}, {"x": 100, "y": 500}]}')
    request = IconRequest("frame", (400, 300), "image", (200, 100), Box(10, 10, 200, 100), challenge="Click the cat")
    assert flatten(llm.solve_icon(request)) == pytest.approx([0.5, 0.1, 0.1, 0.5])
    assert "Click the cat" in llm.prompts[0]


def test_llm_object3d_needs_two_points() -> None:
    with pytest.raises(ApiError):
        ScriptedLlm('{"points": [{"x": 500, "y": 100}]}').solve_object3d("image", (100, 100))


def test_llm_rotate_and_slide() -> None:
    assert ScriptedLlm('{"angle": 400}').solve_rotate("outer", "inner") == pytest.approx(40)
    assert ScriptedLlm('{"gap_x": 600}').solve_slide(png_b64(320, 160), "piece") == pytest.approx(0.6)


def test_png_size_reads_header() -> None:
    assert png_size(png_b64(123, 45)) == (123, 45)


# ---------------------------------------------------------------- pooled API facade
class FakeBackend:
    def __init__(self, provider: ProviderConfig, api_key: str) -> None:
        self.name = provider.display_name
        self._api_key = api_key

    def solve_object3d(self, image_b64: str, size: tuple[int, int]) -> list[Point]:
        if self._api_key == "dead":
            raise ApiKeyFailureError("402", KeyFailure.NO_CREDIT)
        return [(0.1, 0.2), (0.3, 0.4)]


def test_pooled_api_rotates_and_reports_provider(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(provider_router, "create_backend", lambda provider, key, _config: FakeBackend(provider, key))
    notices: list[str] = []
    config = AppConfig(providers=[make_provider("Gemini A", ["dead"], 1), make_provider("Gemini B", ["live"], 2)])
    api = create_captcha_api(config, notify=notices.append)
    assert isinstance(api, PooledCaptchaApi)
    assert api.supports(CaptchaType.OBJECT_3D)
    assert api.solve_object3d("img", (10, 10)) == [(0.1, 0.2), (0.3, 0.4)]
    assert api.name == "Gemini B"
    assert notices and "402" in notices[0]


def test_pooled_api_raises_solver_error_when_exhausted(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(provider_router, "create_backend", lambda provider, key, _config: FakeBackend(provider, key))
    api = create_captcha_api(AppConfig(providers=[make_provider("A", ["dead"])]))
    assert api is not None
    with pytest.raises(ApiError):
        api.solve_object3d("img", (10, 10))


def test_service_without_support_is_not_offered() -> None:
    config = AppConfig(providers=[ProviderConfig(id="c", type="capsolver", api_keys=["k"])])
    api = create_captcha_api(config)
    assert api is not None
    assert api.supports(CaptchaType.SLIDE)
    assert not api.supports(CaptchaType.ICON_CLICK)


def test_no_usable_provider_means_local_only() -> None:
    assert create_captcha_api(AppConfig(providers=[make_provider("off", ["k"], enabled=False)])) is None


# ---------------------------------------------------------------- config
def test_normalize_api_keys_accepts_text_and_dedupes() -> None:
    assert normalize_api_keys("  k1 \n\nk2\nk1\n") == ["k1", "k2"]
    assert normalize_api_keys(["k1", " ", "k1", "k3"]) == ["k1", "k3"]
    assert normalize_api_keys(None) == []


def test_legacy_single_key_is_migrated_into_the_pool() -> None:
    config = AppConfig.from_dict({"api": {"provider": "sadcaptcha", "api_key": "LEGACY-KEY"}})
    assert len(config.providers) == 1
    provider = config.providers[0]
    assert (provider.type, provider.api_keys, provider.enabled) == ("sadcaptcha", ["LEGACY-KEY"], True)
    assert provider.base_url.startswith("https://")
    assert (config.api.provider, config.api.api_key) == ("none", "")


def test_providers_get_unique_ids_and_survive_round_trip() -> None:
    data = {"providers": [{"type": "gemini", "api_keys": "a\nb"}, {"id": "x", "type": "openrouter"}, {"id": "x"}]}
    config = AppConfig.from_dict(data)
    ids = [provider.id for provider in config.providers]
    assert len(set(ids)) == 3 and ids[1] == "x"
    assert config.providers[0].api_keys == ["a", "b"]
    assert AppConfig.from_dict(config.to_dict()) == config


def test_old_local_config_gets_example_presets(tmp_path: Path) -> None:
    local, example = tmp_path / "local.json", tmp_path / "example.json"
    local.write_text(json.dumps({"general": {"max_retries": 7}}), encoding="utf-8")
    example.write_text(json.dumps({"providers": [{"id": "gemini-main", "type": "gemini"}]}), encoding="utf-8")
    config = load_config(local, example)
    assert config.general.max_retries == 7
    assert [provider.id for provider in config.providers] == ["gemini-main"]


# ---------------------------------------------------------------- error text / reasoning models
def test_error_body_keeps_vendor_message_without_account_details() -> None:
    from solvers.api_client import describe_error_body

    body = '{"error":{"message":"This model is unavailable for free.","code":404},"user_id":"user_secret_123"}'
    assert describe_error_body(body) == "This model is unavailable for free."
    upstream = '{"error":{"message":"Provider returned error","code":429,"metadata":{"raw":"model x is rate-limited"}}}'
    assert describe_error_body(upstream) == "Provider returned error (model x is rate-limited)"
    assert describe_error_body("<html>Bad gateway</html>") == "<html>Bad gateway</html>"


def test_reasoning_model_out_of_tokens_is_reported(monkeypatch: pytest.MonkeyPatch) -> None:
    from solvers import llm_vision_solver
    from solvers.llm_vision_solver import OpenRouterBackend

    sent: dict[str, object] = {}

    def fake_send(method: str, url: str, name: str, timeout_s: float, **kwargs: object) -> dict[str, object]:
        sent.update(kwargs["json"])  # type: ignore[arg-type]
        return {"choices": [{"finish_reason": "length", "message": {"content": None, "reasoning": "thinking..."}}]}

    monkeypatch.setattr(llm_vision_solver, "send_request", fake_send)
    provider = ProviderConfig(id="or", type="openrouter", base_url="https://openrouter.ai/api/v1", model="m", api_keys=["k"])
    with pytest.raises(ApiError, match="suy nghĩ"):
        OpenRouterBackend(provider, "k", AppConfig().api).solve_rotate("outer", "inner")
    assert sent["reasoning"] == {"effort": "low", "exclude": True}
