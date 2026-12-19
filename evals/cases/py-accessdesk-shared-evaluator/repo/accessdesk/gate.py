"""Fast single-resource path for the document endpoints."""

from .model import Rule
from .paths import ResourcePath, covers
from .policy import Policy


def evaluate_gate(
    policy: Policy,
    subject: str,
    action: str,
    resource: ResourcePath,
) -> bool:
    winner: Rule | None = None
    best: tuple[bool, int, bool, bool] | None = None
    for binding in policy.bindings_for(subject):
        if not covers(binding.scope, resource):
            continue
        for rule in policy.rules_for(binding):
            if rule.action != action and rule.action != "*":
                continue
            if not covers(rule.scope, resource):
                continue
            # The binding can make an inherited rule more specific. Compare
            # the score for this occurrence, even if its ID has appeared before.
            score = (
                rule.terminal,
                max(len(binding.scope), len(rule.scope)),
                rule.action == action,
                rule.effect == "deny",
            )
            if best is None or score > best:
                best, winner = score, rule
            elif score == best and winner is not None and rule.id < winner.id:
                winner = rule

    if winner is None:
        return False
    return winner.effect == "allow"
