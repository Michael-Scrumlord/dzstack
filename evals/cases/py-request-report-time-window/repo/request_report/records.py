"""Read and validate records from a request log."""

import json
from dataclasses import dataclass
from typing import Iterator, TextIO


class InputError(ValueError):
    """An invalid record in the input log."""


@dataclass(frozen=True)
class Request:
    service: str
    status: int
    duration_ms: int


def read_requests(source: TextIO) -> Iterator[Request]:
    for line_number, line in enumerate(source, start=1):
        if not line.strip():
            continue
        try:
            yield parse_request(line)
        except (json.JSONDecodeError, InputError) as exc:
            raise InputError(f"line {line_number}: {exc}") from exc


def parse_request(line: str) -> Request:
    record = json.loads(line)
    if not isinstance(record, dict):
        raise InputError("expected a JSON object")

    service = record.get("service")
    if (
        not isinstance(service, str)
        or not service
        or any(character.isspace() for character in service)
    ):
        raise InputError("service must be a nonempty name without whitespace")

    status = record.get("status")
    if type(status) is not int or not 100 <= status <= 599:
        raise InputError("status must be an integer from 100 through 599")

    duration_ms = record.get("duration_ms")
    if type(duration_ms) is not int or duration_ms < 0:
        raise InputError("duration_ms must be a nonnegative integer")

    return Request(service, status, duration_ms)
