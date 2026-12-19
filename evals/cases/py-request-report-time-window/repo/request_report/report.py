"""Accumulate request metrics and render the final report."""

import json
from dataclasses import dataclass
from typing import Iterable, TextIO

from .records import Request


@dataclass
class ServiceMetrics:
    requests: int = 0
    errors: int = 0
    total_ms: int = 0

    def add(self, request: Request) -> None:
        self.requests += 1
        self.errors += request.status >= 500
        self.total_ms += request.duration_ms

    @property
    def avg_ms(self) -> float:
        return round(self.total_ms / self.requests, 1)


def select_requests(
    requests: Iterable[Request],
    service: str | None,
    min_status: int | None,
) -> Iterable[Request]:
    for request in requests:
        if service is not None and request.service != service:
            continue
        if min_status is not None and request.status < min_status:
            continue
        yield request


def summarize(requests: Iterable[Request]) -> dict[str, ServiceMetrics]:
    services: dict[str, ServiceMetrics] = {}
    for request in requests:
        if request.service not in services:
            services[request.service] = ServiceMetrics()
        services[request.service].add(request)
    return services


def write_json(services: dict[str, ServiceMetrics], output: TextIO) -> None:
    rows = [
        {
            "service": name,
            "requests": metrics.requests,
            "errors": metrics.errors,
            "avg_ms": metrics.avg_ms,
        }
        for name, metrics in sorted(services.items())
    ]
    report = {
        "requests": sum(metrics.requests for metrics in services.values()),
        "services": rows,
    }
    print(json.dumps(report, indent=2), file=output)


def write_table(services: dict[str, ServiceMetrics], output: TextIO) -> None:
    print("SERVICE", "REQUESTS", "ERRORS", "AVG_MS", sep="\t", file=output)
    for name, metrics in sorted(services.items()):
        print(
            name, metrics.requests, metrics.errors, f"{metrics.avg_ms:.1f}",
            sep="\t", file=output,
        )
