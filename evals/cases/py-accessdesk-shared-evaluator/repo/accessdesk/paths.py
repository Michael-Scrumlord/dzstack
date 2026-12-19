"""Canonical resource paths shared by policy loading and request validation."""

from collections.abc import Iterable, Iterator

ResourcePath = tuple[str, ...]


def parse_path(value: object) -> ResourcePath:
    """Convert an absolute path to a tuple of case-sensitive segments."""
    if not isinstance(value, str) or not value.startswith("/"):
        raise ValueError("resource paths must start with a slash")
    segments = tuple(segment for segment in value.split("/") if segment)
    if "." in segments or ".." in segments:
        raise ValueError("resource paths must not contain dot segments")
    return segments


def path_text(path: ResourcePath) -> str:
    return "/" + "/".join(path)


def covers(scope: ResourcePath, resource: ResourcePath) -> bool:
    return resource[: len(scope)] == scope


def request_identity(subject: str, action: str) -> None:
    if not isinstance(subject, str) or not subject or subject == "*":
        raise ValueError("a request requires a specific subject")
    if not isinstance(action, str) or not action or action == "*":
        raise ValueError("a request requires a specific action")


def resource_entries(
    resources: Iterable[str],
) -> Iterator[tuple[str, ResourcePath]]:
    """Keep the input form for list filtering while matching canonical paths."""
    for resource in resources:
        yield resource, parse_path(resource)
