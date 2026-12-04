"""Pooled API: solvers call one CaptchaApiProvider; the pool picks provider + key per request."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable, TypeVar

from core.cancellation import StopCheck, never_stop
from core.config import ApiConfig, AppConfig, ProviderConfig
from core.constants import ProviderType
from core.provider_pool import PoolExhaustedError, ProviderCallError, ProviderKeyError, ProviderPool, mask_key
from core.types import CaptchaType, Point
from solvers.api_client import ApiError, CaptchaApiProvider, CaptchaBackend, IconRequest
from solvers.captcha_services import CapSolverBackend, SadCaptchaBackend, TwoCaptchaBackend
from solvers.llm_vision_solver import GeminiBackend, OpenAICompatibleBackend, OpenRouterBackend

BACKEND_CLASSES: dict[ProviderType, type[CaptchaBackend]] = {
    ProviderType.GEMINI: GeminiBackend,
    ProviderType.OPENROUTER: OpenRouterBackend,
    ProviderType.OPENAI_COMPATIBLE: OpenAICompatibleBackend,
    ProviderType.SADCAPTCHA: SadCaptchaBackend,
    ProviderType.CAPSOLVER: CapSolverBackend,
    ProviderType.TWOCAPTCHA: TwoCaptchaBackend,
}
POOL_NAME_PLACEHOLDER = "pool"
KEY_CHECK_FAILED = "❌ {error}"
KEY_CHECK_KEY_FAILED = "❌ {reason} — {error}"
CHECK_MESSAGE_MAX_CHARS = 140
KEY_CHECK_OK = "✅ {status}"
UNKNOWN_PROVIDER_TYPE = "Loại provider không hỗ trợ: {type}"

ResultT = TypeVar("ResultT")


def backend_class_for(provider: ProviderConfig) -> type[CaptchaBackend] | None:
    provider_type = provider.provider_type
    return BACKEND_CLASSES.get(provider_type) if provider_type is not None else None


def create_backend(provider: ProviderConfig, api_key: str, api_config: ApiConfig) -> CaptchaBackend:
    backend_cls = backend_class_for(provider)
    if backend_cls is None:
        raise ApiError(UNKNOWN_PROVIDER_TYPE.format(type=provider.type))
    return backend_cls(provider, api_key, api_config)


def provider_supports(provider: ProviderConfig, captcha_type: CaptchaType) -> bool:
    backend_cls = backend_class_for(provider)
    return backend_cls is not None and captcha_type in backend_cls.supported_types


class PooledCaptchaApi(CaptchaApiProvider):
    """`name` reports the provider that produced the last answer (one worker thread uses this)."""

    def __init__(self, pool: ProviderPool, api_config: ApiConfig) -> None:
        self._pool = pool
        self._api_config = api_config
        self.name = POOL_NAME_PLACEHOLDER

    def supports(self, captcha_type: CaptchaType) -> bool:
        return self._pool.has_provider(lambda provider: provider_supports(provider, captcha_type))

    def _run(self, captcha_type: CaptchaType, call: Callable[[CaptchaBackend], ResultT]) -> ResultT:
        def operation(provider: ProviderConfig, api_key: str) -> ResultT:
            backend = create_backend(provider, api_key, self._api_config)
            result = call(backend)
            self.name = backend.name
            return result

        try:
            return self._pool.run(lambda provider: provider_supports(provider, captcha_type), operation)
        except PoolExhaustedError as error:
            raise ApiError(str(error)) from error

    def solve_slide(self, puzzle_b64: str, piece_b64: str) -> float:
        return self._run(CaptchaType.SLIDE, lambda backend: backend.solve_slide(puzzle_b64, piece_b64))

    def solve_rotate(self, outer_b64: str, inner_b64: str) -> float:
        return self._run(CaptchaType.ROTATE, lambda backend: backend.solve_rotate(outer_b64, inner_b64))

    def solve_object3d(self, image_b64: str, size: tuple[int, int]) -> list[Point]:
        return self._run(CaptchaType.OBJECT_3D, lambda backend: backend.solve_object3d(image_b64, size))

    def solve_icon(self, request: IconRequest) -> list[Point]:
        return self._run(CaptchaType.ICON_CLICK, lambda backend: backend.solve_icon(request))


def create_captcha_api(
    config: AppConfig,
    notify: Callable[[str], None] | None = None,
    should_stop: StopCheck = never_stop,
) -> CaptchaApiProvider | None:
    """None when no provider is enabled with keys: solvers then run local-only."""
    usable = [provider for provider in config.usable_providers if backend_class_for(provider) is not None]
    if not usable:
        return None
    return PooledCaptchaApi(ProviderPool(usable, notify=notify, should_stop=should_stop), config.api)


@dataclass(frozen=True)
class KeyCheckResult:
    masked_key: str
    is_ok: bool
    message: str


def describe_check_error(error: ProviderCallError) -> str:
    compact = " ".join(str(error).split())[:CHECK_MESSAGE_MAX_CHARS]
    if isinstance(error, ProviderKeyError):
        return KEY_CHECK_KEY_FAILED.format(reason=error.failure.label, error=compact)
    return KEY_CHECK_FAILED.format(error=compact)


def check_provider_keys(provider: ProviderConfig, api_config: ApiConfig) -> list[KeyCheckResult]:
    """Ping every key of one provider (blocking: run off the UI thread)."""
    results: list[KeyCheckResult] = []
    for api_key in provider.api_keys:
        try:
            status = create_backend(provider, api_key, api_config).ping()
        except ProviderCallError as error:
            results.append(KeyCheckResult(mask_key(api_key), False, describe_check_error(error)))
            continue
        results.append(KeyCheckResult(mask_key(api_key), True, KEY_CHECK_OK.format(status=status)))
    return results
