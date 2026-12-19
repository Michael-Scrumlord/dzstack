import copy

import pytest

from accessdesk import AccessDesk


def config(effect="allow"):
    return {
        "roles": {"readers": {"rules": [
            {"id": "read", "effect": effect, "action": "read", "scope": "/docs"},
        ]}},
        "bindings": [{"subject": "team", "role": "readers", "scope": "/"}],
    }


def stats(desk):
    info = desk.cache_info()
    return info.hits, info.misses, info.size, info.capacity


def test_cache_keys_results_and_lru_ignore_other_surfaces():
    desk = AccessDesk(config(), cache_size=2)
    assert not desk.allows("team", "read", "/")
    assert desk.allows("team", "read", "/docs/a")
    assert not desk.allows("team", "read", "////")
    assert stats(desk) == (1, 2, 2, 2)

    assert desk.explain("team", "read", "/docs/a").winner == "read"
    assert desk.filter_allowed("team", "read", ["/docs/a", "/docs/b"]) == [
        "/docs/a", "/docs/b",
    ]
    assert stats(desk) == (1, 2, 2, 2)
    assert not desk.allows("guest", "read", "/docs/a")
    assert not desk.allows("team", "read", "/")
    assert stats(desk) == (2, 3, 2, 2)
    assert desk.allows("team", "read", "//docs/a/")
    assert not desk.allows("team", "write", "/docs/a")
    assert stats(desk) == (2, 5, 2, 2)


def test_disabled_cache_and_reloads():
    desk = AccessDesk(config(), cache_size=0)
    assert desk.allows("team", "read", "/docs")
    assert desk.allows("team", "read", "/docs/")
    assert stats(desk) == (0, 2, 0, 0)

    replacement = config("deny")
    desk.reload(replacement)
    replacement["roles"]["readers"]["rules"][0]["effect"] = "allow"
    replacement["bindings"].clear()
    assert stats(desk) == (0, 0, 0, 0)
    assert not desk.allows("team", "read", "/docs")
    assert desk.explain("team", "read", "/docs").winner == "read"
    assert desk.filter_allowed("team", "read", ["/docs"]) == []
    assert stats(desk) == (0, 1, 0, 0)


def test_reload_failure_keeps_cache_and_reload_success_purges_both_outcomes():
    original = config()
    desk = AccessDesk(original, cache_size=3)
    original["roles"]["readers"]["rules"][0]["scope"] = "/old"
    assert desk.allows("team", "read", "/docs")
    assert not desk.allows("team", "read", "/old")

    invalid = config("deny")
    invalid["bindings"][0]["role"] = "missing-role"
    with pytest.raises(ValueError):
        desk.reload(invalid)
    assert stats(desk) == (0, 2, 2, 3)
    assert desk.allows("team", "read", "/docs/")
    assert stats(desk) == (1, 2, 2, 3)

    replacement = copy.deepcopy(original)
    desk.reload(replacement)
    assert stats(desk) == (0, 0, 0, 3)
    assert not desk.allows("team", "read", "/docs")
    assert desk.allows("team", "read", "/old")
    assert stats(desk) == (0, 2, 2, 3)
