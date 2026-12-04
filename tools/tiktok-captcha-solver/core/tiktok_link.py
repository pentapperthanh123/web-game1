"""Bridge to the monorepo's Node server (server/, port 4000).

The server owns the single TikTok LIVE connection (tiktok-live-connector) that
every game overlay listens to. The tool never opens a second connection:
TikTok throttles/blocks duplicate clients and the games must follow one room.
Endpoints used (server/src/routes/tiktokRoutes.ts, configRoutes.ts):
    GET  /api/status            -> {status, username, error, connectedClients}
    POST /api/tiktok/check      -> TikTokCheckResult
    POST /api/tiktok/connect    -> {message, username}
    POST /api/tiktok/disconnect -> {message}
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Any

import requests

STATUS_PATH = "/api/status"
CHECK_PATH = "/api/tiktok/check"
CONNECT_PATH = "/api/tiktok/connect"
DISCONNECT_PATH = "/api/tiktok/disconnect"
REQUEST_TIMEOUT_S = 4.0
CHECK_TIMEOUT_S = 25.0  # the server probes TikTok itself during a check
HTTP_SUCCESS_MAX = 299
ERROR_PREVIEW_CHARS = 200
USERNAME_PREFIX = "@"


class ConnectionState(str, Enum):
    DISCONNECTED = "DISCONNECTED"
    CONNECTING = "CONNECTING"
    CONNECTED = "CONNECTED"
    RECONNECTING = "RECONNECTING"
    ERROR = "ERROR"
    SERVER_OFFLINE = "SERVER_OFFLINE"  # tool-side: the Node server did not answer


ACTIVE_STATES = frozenset({ConnectionState.CONNECTING, ConnectionState.CONNECTED, ConnectionState.RECONNECTING})


class TikTokLinkError(Exception):
    """The Node server is unreachable or rejected the request."""


@dataclass(frozen=True)
class ServerStatus:
    state: ConnectionState
    username: str = ""
    error: str = ""
    connected_clients: int = 0

    @staticmethod
    def offline(reason: str) -> "ServerStatus":
        return ServerStatus(ConnectionState.SERVER_OFFLINE, error=reason)


@dataclass(frozen=True)
class LiveCheck:
    is_live: bool
    status: str
    message: str
    room_id: str = ""
    viewer_count: int | None = None
    latency_ms: int = 0


def clean_username(raw: str) -> str:
    return raw.strip().lstrip(USERNAME_PREFIX).strip()


def parse_server_status(payload: dict[str, Any]) -> ServerStatus:
    raw_state = str(payload.get("status", ""))
    try:
        state = ConnectionState(raw_state)
    except ValueError:
        state = ConnectionState.ERROR
    return ServerStatus(
        state=state,
        username=str(payload.get("username") or ""),
        error=str(payload.get("error") or ""),
        connected_clients=int(payload.get("connectedClients") or 0),
    )


def parse_live_check(payload: dict[str, Any]) -> LiveCheck:
    viewer_count = payload.get("viewerCount")
    return LiveCheck(
        is_live=bool(payload.get("isLive")),
        status=str(payload.get("status") or ""),
        message=str(payload.get("message") or ""),
        room_id=str(payload.get("roomId") or ""),
        viewer_count=int(viewer_count) if isinstance(viewer_count, (int, float)) else None,
        latency_ms=int(payload.get("latencyMs") or 0),
    )


class TikTokServerClient:
    def __init__(self, base_url: str) -> None:
        self._base_url = base_url.strip().rstrip("/")

    def _request(self, method: str, path: str, body: dict[str, Any] | None, timeout_s: float, allow_error_body: bool = False) -> dict[str, Any]:
        try:
            response = requests.request(method, f"{self._base_url}{path}", json=body, timeout=timeout_s)
        except requests.RequestException as error:
            raise TikTokLinkError(f"Không gọi được server {self._base_url}: {error}") from error
        try:
            payload = response.json()
        except ValueError as error:
            raise TikTokLinkError(f"Server trả về không phải JSON: {response.text[:ERROR_PREVIEW_CHARS]}") from error
        if not isinstance(payload, dict):
            raise TikTokLinkError(f"Server trả về JSON không hợp lệ: {payload}")
        if response.status_code > HTTP_SUCCESS_MAX and not allow_error_body:
            raise TikTokLinkError(str(payload.get("error") or f"HTTP {response.status_code}"))
        return payload

    def get_status(self) -> ServerStatus:
        return parse_server_status(self._request("GET", STATUS_PATH, None, REQUEST_TIMEOUT_S))

    def check(self, username: str) -> LiveCheck:
        body = {"username": clean_username(username)} if clean_username(username) else {}
        return parse_live_check(self._request("POST", CHECK_PATH, body, CHECK_TIMEOUT_S, allow_error_body=True))

    def connect(self, username: str) -> str:
        payload = self._request("POST", CONNECT_PATH, {"username": clean_username(username)}, REQUEST_TIMEOUT_S)
        return str(payload.get("username") or clean_username(username))

    def disconnect(self) -> None:
        self._request("POST", DISCONNECT_PATH, {}, REQUEST_TIMEOUT_S)
