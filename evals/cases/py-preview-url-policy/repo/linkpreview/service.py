"""Coordinate one preview across policy, adapters and rendering."""

from collections.abc import Iterable

from .metadata import render_card
from .models import (
    Fetcher,
    Origin,
    Preview,
    PreviewRejected,
    PreviewUnavailable,
    Resolver,
    Response,
)
from .network import AddressPolicy
from .origins import OriginPolicy


REDIRECT_STATUSES = frozenset({301, 302, 303, 307, 308})


class PreviewClient:
    """Build link cards without granting the adapters discretion over routing."""

    def __init__(
        self,
        *,
        origins: Iterable[Origin],
        networks: Iterable[str],
        resolver: Resolver,
        fetcher: Fetcher,
        max_redirects: int = 3,
    ):
        if type(max_redirects) is not int or max_redirects < 0:
            raise ValueError("Expected a nonnegative redirect limit")
        self._origins = OriginPolicy(origins)
        self._addresses = AddressPolicy(networks)
        self._resolver = resolver
        self._fetcher = fetcher
        self._max_redirects = max_redirects

    def preview(self, url: str) -> Preview:
        target = self._origins.target(url)
        address = self._addresses.resolve(target.host, self._resolver)
        response = self._fetch_once(target.url, address)
        if response.status in REDIRECT_STATUSES:
            # Restrictive mode leaves redirect following disabled. The worker
            # owns redirect decisions, so the adapter must also leave them off.
            raise PreviewRejected("Redirect handling is disabled")
        return render_card(target.url, response)

    def _fetch_once(self, url: str, address: str) -> Response:
        try:
            return self._fetcher(url, address)
        except OSError as exc:
            raise PreviewUnavailable("Page request failed") from exc
