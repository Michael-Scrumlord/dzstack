"""Parse submitted URLs and check the configured origin allowlist."""

from collections.abc import Iterable
from dataclasses import dataclass
import re
from urllib.parse import urlsplit, urlunsplit

from .models import Origin, PreviewRejected


DEFAULT_PORTS = {"http": 80, "https": 443}
LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
HEX_NUMBER = re.compile(r"0x[0-9a-f]*")
AUTHORITY = re.compile(r"([a-zA-Z0-9.-]+)(?::([1-9][0-9]{0,4}))?")


@dataclass(frozen=True)
class Target:
    url: str
    origin: Origin

    @property
    def host(self) -> str:
        return self.origin.host


def _dns_host(host: str) -> str:
    if not host.isascii() or len(host) > 253:
        raise ValueError("Host must be an ASCII DNS name")
    normalized = host.lower()
    labels = normalized.split(".")
    if any(not LABEL.fullmatch(label) for label in labels):
        raise ValueError("Invalid DNS label")
    last_label = labels[-1]
    if HEX_NUMBER.fullmatch(last_label) or not any(
        "a" <= character <= "z" for character in last_label
    ):
        raise ValueError("Host must end in a DNS label")
    return normalized


def _port(value: int) -> int:
    if type(value) is not int or not 1 <= value <= 65535:
        raise ValueError("Invalid port")
    return value


def _configured_origin(origin: Origin) -> Origin:
    scheme = origin.scheme.lower()
    if scheme not in DEFAULT_PORTS:
        raise ValueError("Unsupported origin scheme")
    port = DEFAULT_PORTS[scheme] if origin.port is None else _port(origin.port)
    return Origin(scheme, _dns_host(origin.host), port)


def _check_raw_url(value: str) -> None:
    if not value or any(
        character.isspace() or ord(character) < 32 or character in "\x7f\\"
        for character in value
    ):
        raise PreviewRejected("URL contains forbidden characters")


class OriginPolicy:
    def __init__(self, origins: Iterable[Origin]):
        self._origins = frozenset(map(_configured_origin, origins))

    def target(self, value: str) -> Target:
        _check_raw_url(value)
        try:
            parts = urlsplit(value)
        except ValueError as exc:
            raise PreviewRejected("Malformed URL") from exc
        scheme = parts.scheme
        if scheme not in DEFAULT_PORTS:
            raise PreviewRejected("Unsupported URL scheme")

        # Restrictive mode allows only the authority form we can round-trip
        # directly. Default ports are implicit in that subset.
        match = AUTHORITY.fullmatch(parts.netloc)
        if match is None:
            raise PreviewRejected("Invalid URL authority")
        raw_host, raw_port = match.groups()
        default_port = DEFAULT_PORTS[scheme]
        try:
            host = _dns_host(raw_host)
            port = _port(int(raw_port)) if raw_port is not None else default_port
        except ValueError as exc:
            raise PreviewRejected("Invalid origin") from exc
        if raw_port is not None and port == default_port:
            raise PreviewRejected("Default port must be implicit")

        origin = Origin(scheme, host, port)
        if origin not in self._origins:
            raise PreviewRejected("Origin is not approved")
        authority = host if port == default_port else f"{host}:{port}"
        canonical = urlunsplit((scheme, authority, parts.path or "/", parts.query, ""))
        return Target(canonical, origin)
