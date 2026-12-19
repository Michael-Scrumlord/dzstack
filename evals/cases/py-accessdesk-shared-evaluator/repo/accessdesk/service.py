"""Public service used by document endpoints and the administration UI."""

from collections.abc import Iterable, Mapping

from .cache import DecisionCache, RequestKey
from .collection import allowed_resources
from .explain import explain_request
from .gate import evaluate_gate
from .model import CacheInfo, Decision
from .paths import parse_path, request_identity
from .policy import load_policy


class AccessDesk:
    """Evaluate requests against one loaded workspace policy."""

    def __init__(
        self,
        config: Mapping[str, object],
        cache_size: int = 128,
    ) -> None:
        self._cache = DecisionCache(cache_size)
        self._policy = load_policy(config)

    def allows(self, subject: str, action: str, resource: str) -> bool:
        """Check a single resource, using the shared decision cache."""
        request_identity(subject, action)
        path = parse_path(resource)
        key = RequestKey(subject, action, path)
        cached = self._cache.lookup(key)
        if cached is not None:
            return cached

        allowed = evaluate_gate(self._policy, subject, action, path)
        self._cache.remember(key, allowed)
        return allowed

    def explain(self, subject: str, action: str, resource: str) -> Decision:
        """Explain the full decision without touching the boolean cache."""
        request_identity(subject, action)
        return explain_request(self._policy, subject, action, parse_path(resource))

    def filter_allowed(
        self,
        subject: str,
        action: str,
        resources: Iterable[str],
    ) -> list[str]:
        """Return original spellings of allowed paths in the supplied order."""
        request_identity(subject, action)
        return allowed_resources(self._policy, subject, action, resources)

    def cache_info(self) -> CacheInfo:
        """Return current cache counters and capacity."""
        return self._cache.info()

    def reload(self, config: Mapping[str, object]) -> None:
        """Install a new policy only once the full document has validated."""
        replacement = load_policy(config)
        self._policy = replacement
        self._cache.clear()
