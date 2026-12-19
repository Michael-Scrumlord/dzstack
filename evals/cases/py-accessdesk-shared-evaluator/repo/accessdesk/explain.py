"""Build the explanation shown in the workspace administration UI."""

from .model import Decision, Match, Rule
from .paths import ResourcePath, covers, path_text
from .policy import Policy


def explain_request(
    policy: Policy,
    subject: str,
    action: str,
    resource: ResourcePath,
) -> Decision:
    # Keep only the most specific occurrence of each rule, including losers.
    occurrences: dict[str, tuple[Rule, ResourcePath]] = {}
    for binding in policy.bindings_for(subject):
        if not covers(binding.scope, resource):
            continue
        for rule in policy.rules_for(binding):
            if rule.action not in ("*", action) or not covers(rule.scope, resource):
                continue
            scope = binding.scope if len(binding.scope) > len(rule.scope) else rule.scope
            previous = occurrences.get(rule.id)
            if previous is None or len(scope) > len(previous[1]):
                occurrences[rule.id] = (rule, scope)

    ordered = sorted(
        occurrences.values(),
        key=lambda entry: (
            -int(entry[0].terminal),
            -len(entry[1]),
            -int(entry[0].action == action),
            -int(entry[0].effect == "deny"),
            entry[0].id,
        ),
    )
    matches = tuple(
        Match(rule.id, rule.effect, path_text(scope), rule.action, rule.terminal)
        for rule, scope in ordered
    )
    if not matches:
        return Decision(False, None, ())
    first = matches[0]
    return Decision(first.effect == "allow", first.rule_id, matches)
