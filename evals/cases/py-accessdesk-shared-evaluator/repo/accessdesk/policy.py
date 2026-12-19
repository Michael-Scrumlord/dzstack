"""Validate policy documents and index an immutable snapshot."""

from collections import defaultdict
from collections.abc import Iterator, Mapping
from dataclasses import dataclass
from types import MappingProxyType

from .model import Binding, Role, Rule
from .paths import ResourcePath, parse_path


@dataclass(frozen=True, slots=True)
class Policy:
    role_rules: Mapping[str, tuple[Rule, ...]]
    subject_bindings: Mapping[str, tuple[Binding, ...]]

    def bindings_for(self, subject: str) -> Iterator[Binding]:
        yield from self.subject_bindings.get(subject, ())
        yield from self.subject_bindings.get("*", ())

    def rules_for(self, binding: Binding) -> tuple[Rule, ...]:
        return self.role_rules[binding.role]


def load_policy(config: Mapping[str, object]) -> Policy:
    document = _mapping(config, "policy")
    role_entries = _mapping(document.get("roles"), "roles")
    binding_entries = _list(document.get("bindings"), "bindings")

    roles = _read_roles(role_entries)
    _validate_parents(roles)
    bindings = _read_bindings(binding_entries, roles)
    closures = {
        role: _rules_reachable_from(roles, role)
        for role in roles
    }

    return Policy(
        role_rules=MappingProxyType(closures),
        subject_bindings=MappingProxyType(bindings),
    )


def _read_roles(entries: Mapping[str, object]) -> dict[str, Role]:
    roles: dict[str, Role] = {}
    rule_ids: set[str] = set()
    for key, value in entries.items():
        name = _text(key, "role name")
        record = _mapping(value, f"role {name}")
        parents = tuple(
            _text(parent, f"parent of {name}")
            for parent in _list(record.get("inherits", []), f"{name}.inherits")
        )
        rules = tuple(
            _read_rule(entry, name, rule_ids)
            for entry in _list(record.get("rules", []), f"{name}.rules")
        )
        roles[name] = Role(name, parents, rules)
    return roles


def _read_rule(entry: object, role_name: str, rule_ids: set[str]) -> Rule:
    record = _mapping(entry, f"rule in {role_name}")
    rule_id = _text(record.get("id"), "rule id")
    if rule_id in rule_ids:
        raise ValueError(f"duplicate rule id: {rule_id}")
    effect = _text(record.get("effect"), f"{rule_id}.effect")
    if effect not in ("allow", "deny"):
        raise ValueError(f"unknown effect for rule {rule_id}")
    action = _text(record.get("action"), f"{rule_id}.action")
    scope = _scope(record, f"rule {rule_id}")
    terminal = record.get("terminal", False)
    if not isinstance(terminal, bool):
        raise ValueError(f"terminal flag must be a boolean for rule {rule_id}")
    if terminal and effect != "deny":
        raise ValueError(f"only deny rules can be terminal: {rule_id}")
    rule_ids.add(rule_id)
    return Rule(rule_id, effect, action, scope, terminal)


def _validate_parents(roles: Mapping[str, Role]) -> None:
    for role in roles.values():
        for parent in role.parents:
            if parent not in roles:
                raise ValueError(f"unknown parent {parent} for role {role.name}")


def _read_bindings(
    entries: list[object], roles: Mapping[str, Role]
) -> dict[str, tuple[Binding, ...]]:
    by_subject: dict[str, list[Binding]] = defaultdict(list)
    for i, entry in enumerate(entries, start=1):
        label = f"binding {i}"
        record = _mapping(entry, label)
        subject = _text(record.get("subject"), f"{label}.subject")
        role = _text(record.get("role"), f"{label}.role")
        if role not in roles:
            raise ValueError(f"unknown role {role} in {label}")
        scope = _scope(record, label)
        by_subject[subject].append(Binding(subject, role, scope))
    return {subject: tuple(group) for subject, group in by_subject.items()}


def _rules_reachable_from(
    roles: Mapping[str, Role], starting_role: str
) -> tuple[Rule, ...]:
    # Mark roles per root. Sharing a visited set between different roots would
    # make a binding to one role change the meaning of a binding to another.
    pending = [starting_role]
    seen: set[str] = set()
    rules: list[Rule] = []
    while pending:
        name = pending.pop()
        if name in seen:
            continue
        seen.add(name)
        role = roles[name]
        rules.extend(role.rules)
        pending.extend(reversed(role.parents))
    return tuple(rules)


def _mapping(value: object, label: str) -> Mapping[str, object]:
    if not isinstance(value, Mapping):
        raise ValueError(f"{label} must be a mapping")
    return value


def _list(value: object, label: str) -> list[object]:
    if not isinstance(value, list):
        raise ValueError(f"{label} must be a list")
    return value


def _text(value: object, label: str) -> str:
    if not isinstance(value, str) or not value:
        raise ValueError(f"{label} must be a nonempty string")
    return value


def _scope(record: Mapping[str, object], label: str) -> ResourcePath:
    try:
        return parse_path(record.get("scope"))
    except ValueError as error:
        raise ValueError(f"invalid scope in {label}: {error}") from error
