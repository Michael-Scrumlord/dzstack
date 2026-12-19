"""Offline adapters shared by the visible worker tests."""

from dataclasses import dataclass, field

import pytest

from linkpreview import Origin, PreviewClient, Response


HOST = "articles.example.com"
ADDRESS = "192.0.2.18"


@dataclass
class Adapters:
    records: dict[str, list[str]] = field(default_factory=lambda: {HOST: [ADDRESS]})
    response: Response = field(
        default_factory=lambda: Response(
            200, {"Content-Type": "text/html"}, b"<title>Morning dispatch</title>"
        )
    )
    lookups: list[str] = field(default_factory=list)
    requests: list[tuple[str, str]] = field(default_factory=list)

    def resolve(self, host: str) -> list[str]:
        self.lookups.append(host)
        return self.records.get(host, [])

    def fetch(self, url: str, address: str) -> Response:
        self.requests.append((url, address))
        return self.response

    def client(self, **overrides) -> PreviewClient:
        settings = {
            "origins": [Origin("https", HOST)],
            "networks": ["192.0.2.0/24"],
            "resolver": self.resolve,
            "fetcher": self.fetch,
        }
        return PreviewClient(**(settings | overrides))


@pytest.fixture
def adapters() -> Adapters:
    return Adapters()
