"""Filter a document listing using one snapshot and a request-local cache."""

from collections.abc import Iterable
from dataclasses import dataclass

from .model import Rule
from .paths import ResourcePath, covers, resource_entries
from .policy import Policy
from .prefix import PrefixIndex


@dataclass(frozen=True, slots=True)
class _PreparedRule:
    rule: Rule
    depth: int
    exact: bool


def allowed_resources(
    policy: Policy,
    subject: str,
    action: str,
    resources: Iterable[str],
) -> list[str]:
    # The input may be a generator that calls back into the service. Prepare
    # against the supplied snapshot and use it for the entire iteration.
    index = _prepare(policy, subject, action)
    decisions: dict[ResourcePath, bool] = {}
    allowed: list[str] = []
    for original, resource in resource_entries(resources):
        if resource not in decisions:
            decisions[resource] = _is_allowed(index, resource)
        if decisions[resource]:
            allowed.append(original)
    return allowed


def _prepare(
    policy: Policy, subject: str, action: str
) -> PrefixIndex[_PreparedRule]:
    index: PrefixIndex[_PreparedRule] = PrefixIndex()
    for binding in policy.bindings_for(subject):
        for rule in policy.rules_for(binding):
            if rule.action != action and rule.action != "*":
                continue

            # Index at the intersection of the two scopes. Disjoint scopes
            # have no possible request and should never enter the index.
            if covers(binding.scope, rule.scope):
                scope = rule.scope
            elif covers(rule.scope, binding.scope):
                scope = binding.scope
            else:
                continue

            index.add(scope, _PreparedRule(rule, len(scope), rule.action == action))
    return index


def _is_allowed(
    index: PrefixIndex[_PreparedRule],
    resource: ResourcePath,
) -> bool:
    winner: Rule | None = None
    priority: tuple[int, int, int, int, str] | None = None
    for candidate in index.on_path(resource):
        rule = candidate.rule
        candidate_priority = (
            -int(rule.terminal),
            -candidate.depth,
            -int(candidate.exact),
            -int(rule.effect == "deny"),
            rule.id,
        )
        if priority is None or candidate_priority < priority:
            priority = candidate_priority
            winner = rule

    return winner is not None and winner.effect == "allow"
