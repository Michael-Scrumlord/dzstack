import pytest


def test_inheritance_respects_the_binding(desk):
    assert desk.allows("press", "read", "/manual/contents")
    assert desk.allows("support", "read", "/manual/releases/current")
    assert not desk.allows("support", "read", "/manual/drafts")
    assert not desk.allows("support", "publish", "/manual/releases/current")
    assert not desk.allows("press", "read", "/manuals/contents")


def test_publish_explanation_includes_overridden_rule(desk):
    decision = desk.explain("press", "publish", "/manual/archive/old")
    assert not decision.allowed
    assert decision.winner == "archive"
    assert [(item.rule_id, item.scope) for item in decision.matches] == [
        ("archive", "/manual/archive"),
        ("publish", "/manual"),
    ]


def test_batch_accepts_a_generator_and_preserves_spellings(desk):
    paths = [
        "/manual/review",
        "/manual/archive",
        "/manual//review/",
        "/manual/review",
        "/handbook",
    ]
    result = desk.filter_allowed("press", "publish", (path for path in paths))
    assert result == [paths[0], paths[2], paths[3]]


def test_no_match_is_denied(desk):
    decision = desk.explain("guest", "read", "/manual/contents")
    assert not decision.allowed
    assert decision.winner is None
    assert decision.matches == ()


@pytest.mark.parametrize("path", ["relative", "/manual/./contents", "/manual/../"])
def test_invalid_resource(desk, path):
    with pytest.raises(ValueError):
        desk.allows("press", "read", path)


def test_paths_are_case_sensitive(desk):
    assert desk.allows("press", "read", "//manual//")
    assert not desk.allows("press", "read", "/Manual")
