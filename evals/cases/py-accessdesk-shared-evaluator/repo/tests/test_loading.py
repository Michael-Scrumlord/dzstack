import copy

import pytest

from accessdesk import AccessDesk


def test_cache_uses_the_canonical_path(desk):
    assert desk.allows("press", "read", "/manual//contents")
    assert desk.allows("press", "read", "/manual/contents/")
    info = desk.cache_info()
    assert (info.hits, info.misses, info.size) == (1, 1, 1)


def test_explanations_do_not_populate_the_cache(desk):
    before = desk.cache_info()
    assert desk.explain("press", "read", "/manual").allowed
    assert desk.cache_info() == before


def test_successful_reload_discards_cached_allow(desk, workspace):
    assert desk.allows("press", "read", "/manual")
    new_config = copy.deepcopy(workspace)
    new_config["bindings"] = []
    desk.reload(new_config)
    assert desk.cache_info().size == 0
    assert not desk.allows("press", "read", "/manual")


def test_reload_rejects_bad_parent_and_keeps_previous_rules(desk, workspace):
    invalid = copy.deepcopy(workspace)
    invalid["roles"]["publisher"]["inherits"] = ["missing"]
    with pytest.raises(ValueError):
        desk.reload(invalid)
    assert desk.allows("press", "read", "/manual")


def test_construction_takes_a_snapshot(workspace):
    desk = AccessDesk(workspace)
    workspace["roles"]["reader"]["rules"].clear()
    workspace["bindings"].clear()
    assert desk.allows("press", "read", "/manual")
