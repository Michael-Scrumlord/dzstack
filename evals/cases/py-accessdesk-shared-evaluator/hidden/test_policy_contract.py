
import pytest

from accessdesk import AccessDesk


def rule(rule_id, effect, action="read", scope="/", terminal=False):
    return dict(id=rule_id, effect=effect, action=action, scope=scope, terminal=terminal)


def binding(role, scope="/", subject="editors"):
    return dict(role=role, subject=subject, scope=scope)


def expect(desk, subject, action, resource, allowed, matches):
    assert desk.allows(subject, action, resource) is allowed
    assert desk.filter_allowed(subject, action, iter([resource])) == (
        [resource] if allowed else []
    )
    decision = desk.explain(subject, action, resource)
    assert decision.allowed is allowed
    assert decision.winner == (matches[0][0] if matches else None)
    assert isinstance(decision.matches, tuple)
    assert [
        (item.rule_id, item.effect, item.scope, item.action, item.terminal)
        for item in decision.matches
    ] == matches


@pytest.mark.parametrize("reverse", [False, True])
def test_cycle_diamond_and_binding_depth(reverse):
    bindings = [
        binding("root", "/"),
        binding("right", "//docs/releases/", "*"),
        binding("limited-denial", "/docs"),
        binding("left", "/doc", "other"),
    ]
    desk = AccessDesk({
        "roles": {
            "root": {"inherits": ["left", "right"]},
            "left": {"inherits": ["shared", "root", "shared"]},
            "right": {"inherits": ["shared"]},
            "shared": {"rules": [
                rule("read-shared", "allow"),
                rule("wildcard-drafts", "allow", "*", "/docs/drafts"),
            ]},
            "limited-denial": {"rules": [
                rule("deny-docs", "deny", scope="/docs"),
                rule("out-of-binding", "deny", scope="/doc", terminal=True),
            ]},
        },
        "bindings": bindings[::-1] if reverse else bindings,
    })
    expect(desk, "editors", "read", "/docs/releases//today/", True, [
        ("read-shared", "allow", "/docs/releases", "read", False),
        ("deny-docs", "deny", "/docs", "read", False),
    ])
    expect(desk, "editors", "read", "/docs/drafts/item", True, [
        ("wildcard-drafts", "allow", "/docs/drafts", "*", False),
        ("deny-docs", "deny", "/docs", "read", False),
        ("read-shared", "allow", "/", "read", False),
    ])
    expect(desk, "editors", "read", "/docs", False, [
        ("deny-docs", "deny", "/docs", "read", False),
        ("read-shared", "allow", "/", "read", False),
    ])
    expect(desk, "editors", "read", "/doc", True, [
        ("read-shared", "allow", "/", "read", False),
    ])
    expect(desk, "visitors", "read", "/docs/releases", True, [
        ("read-shared", "allow", "/docs/releases", "read", False),
    ])
    expect(desk, "visitors", "read", "/docs/releases-old", False, [])
    expect(desk, "other", "read", "/doc/file", True, [
        ("read-shared", "allow", "/doc", "read", False),
    ])


def test_terminal_deny_keeps_full_trace_and_uses_remaining_ties():
    desk = AccessDesk({
        "roles": {
            "ordinary": {"rules": [
                rule("narrow-open", "allow", scope="/docs/release"),
                rule("ordinary-deny", "deny", "*", "/docs/release"),
            ]},
            "freeze": {"rules": [
                rule("terminal-root", "deny", terminal=True),
                rule("terminal-wild", "deny", "*", "/docs", terminal=True),
                rule("terminal-z", "deny", "read", "/docs", terminal=True),
                rule("terminal-a", "deny", "read", "/docs", terminal=True),
            ]},
        },
        "bindings": [binding("ordinary"), binding("freeze", subject="*")],
    })
    expect(desk, "editors", "read", "/docs/release/item", False, [
        ("terminal-a", "deny", "/docs", "read", True),
        ("terminal-z", "deny", "/docs", "read", True),
        ("terminal-wild", "deny", "/docs", "*", True),
        ("terminal-root", "deny", "/", "read", True),
        ("narrow-open", "allow", "/docs/release", "read", False),
        ("ordinary-deny", "deny", "/docs/release", "*", False),
    ])
    expect(desk, "editors", "write", "/docs/release/item", False, [
        ("terminal-wild", "deny", "/docs", "*", True),
        ("ordinary-deny", "deny", "/docs/release", "*", False),
    ])


def test_exact_action_breaks_scope_tie_before_effect_and_id():
    desk = AccessDesk({
        "roles": {
            "deny-everything": {"rules": [rule("0-wild", "deny", "*", "/work")]},
            "edit": {"rules": [
                rule("z-read", "allow"),
                rule("a-read", "allow"),
                rule("b-write", "allow", "write"),
                rule("z-write", "deny", "write"),
            ]},
        },
        "bindings": [binding("deny-everything"), binding("edit", "/work")],
    })
    expect(desk, "editors", "read", "//work/", True, [
        ("a-read", "allow", "/work", "read", False),
        ("z-read", "allow", "/work", "read", False),
        ("0-wild", "deny", "/work", "*", False),
    ])
    expect(desk, "editors", "write", "/work", False, [
        ("z-write", "deny", "/work", "write", False),
        ("b-write", "allow", "/work", "write", False),
        ("0-wild", "deny", "/work", "*", False),
    ])
    expect(desk, "editors", "Read", "/work", False, [
        ("0-wild", "deny", "/work", "*", False),
    ])
    expect(desk, "editors", "read", "/workspace", False, [])
    expect(desk, "editors", "read", "/Work", False, [])


@pytest.mark.parametrize("subject,action", [
    ("*", "read"), ("editors", "*"), ("", "read"), ("editors", ""),
])
def test_invalid_identities_are_rejected_even_in_an_empty_batch(subject, action):
    desk = AccessDesk({"roles": {}, "bindings": []})
    with pytest.raises(ValueError):
        desk.allows(subject, action, "/")
    with pytest.raises(ValueError):
        desk.explain(subject, action, "/")
    with pytest.raises(ValueError):
        desk.filter_allowed(subject, action, iter(()))
    assert desk.cache_info().misses == 0


@pytest.mark.parametrize("path", ["", "docs", "/docs/./entry", "/docs/../entry"])
def test_invalid_paths_are_rejected_on_every_surface(path):
    desk = AccessDesk({"roles": {}, "bindings": []})
    with pytest.raises(ValueError):
        desk.allows("editors", "read", path)
    with pytest.raises(ValueError):
        desk.explain("editors", "read", path)
    with pytest.raises(ValueError):
        desk.filter_allowed("editors", "read", iter(["/", path]))
    assert desk.cache_info().misses == 0
