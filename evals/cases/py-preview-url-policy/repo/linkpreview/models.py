"""Values shared by the worker and its two adapters."""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Protocol


class PreviewError(Exception):
    """The worker could not assemble a card."""


class PreviewRejected(PreviewError):
    """The outbound policy rejected the submission or a hop."""


class PreviewUnavailable(PreviewError):
    """An approved request encountered an adapter or response error."""


@dataclass(frozen=True)
class Origin:
    scheme: str
    host: str
    port: int | None = None


@dataclass(frozen=True)
class Preview:
    url: str
    title: str
    description: str


@dataclass(frozen=True)
class Response:
    status: int
    headers: Mapping[str, str]
    body: bytes

    def header(self, name: str) -> str | None:
        key = name.lower()
        for actual_name, value in self.headers.items():
            if actual_name.lower() == key:
                return value
        return None


class Resolver(Protocol):
    def __call__(self, host: str, /) -> Iterable[str]:
        """Return the address records for a normalized DNS host."""
        ...


class Fetcher(Protocol):
    def __call__(self, url: str, address: str, /) -> Response:
        """Make one request using the supplied address without doing DNS."""
        ...
