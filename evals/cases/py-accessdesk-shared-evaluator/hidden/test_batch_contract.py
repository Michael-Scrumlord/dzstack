import sys
from pathlib import Path

from accessdesk import AccessDesk, Decision, Match


def section_policy(scope):
    return {
        "roles": {"reader": {"rules": [
            {"id": "read", "effect": "allow", "action": "read", "scope": scope},
        ]}},
        "bindings": [{"subject": "*", "role": "reader", "scope": "/"}],
    }


def test_batch_keeps_policy_snapshot_across_generator_callbacks():
    desk = AccessDesk(section_policy("/active"))

    def paths():
        yield "//active/inbox/"
        desk.reload(section_policy("/archived"))
        assert desk.explain("staff", "read", "/archived/new").allowed
        yield "/active/other"
        yield "/archived/new"
        yield "/active/inbox"
        yield "//active/inbox/"

    assert desk.filter_allowed("staff", "read", paths()) == [
        "//active/inbox/", "/active/other", "/active/inbox", "//active/inbox/",
    ]
    assert desk.cache_info().size == 0
    assert desk.filter_allowed("staff", "read", ["/active/inbox", "/archived/new"]) == [
        "/archived/new",
    ]


def test_boolean_calls_do_not_build_public_explanation_records():
    desk = AccessDesk(section_policy("/active"), cache_size=0)
    constructors = {
        code
        for record in (Decision, Match)
        for method in (record.__init__, record.__new__)
        if (code := getattr(method, "__code__", None)) is not None
    }
    trace_records = 0

    def record_construction(frame, event, arg):
        nonlocal trace_records
        if event == "call" and frame.f_code in constructors:
            trace_records += 1

    before = sys.getprofile()
    sys.setprofile(record_construction)
    try:
        assert desk.allows("staff", "read", "/active/a")
        assert desk.filter_allowed("staff", "read", ["/active/b", "/archived/a"]) == [
            "/active/b",
        ]
    finally:
        sys.setprofile(before)

    assert trace_records == 0


def _batch_work(branches):
    rules = [
        {
            "id": f"branch-{i}", "effect": "allow", "action": "read",
            "scope": f"/sections/branch-{i}",
        }
        for i in range(branches)
    ]
    desk = AccessDesk({
        "roles": {"reader": {"rules": rules}},
        "bindings": [{"subject": "staff", "role": "reader", "scope": "/sections"}],
    })
    paths = [
        path for i in range(branches // 3)
        for path in (f"/sections/branch-{i * 3}/doc", f"/sections/empty-{i}/doc")
    ]
    workspace = str(Path.cwd()) + "/"
    code_in_workspace = {}
    line_events = 0

    def count_lines(frame, event, arg):
        nonlocal line_events
        line_events += 1
        return count_lines

    def trace_workspace(frame, event, arg):
        if event != "call":
            return None
        code = frame.f_code
        if code not in code_in_workspace:
            code_in_workspace[code] = code.co_filename.startswith(workspace)
        return count_lines if code_in_workspace[code] else None

    before = sys.gettrace()
    sys.settrace(trace_workspace)
    try:
        result = desk.filter_allowed("staff", "read", iter(paths))
    finally:
        sys.settrace(before)

    assert result == paths[::2]
    return line_events


def test_list_does_not_revisit_unrelated_scopes_for_every_resource():
    small = _batch_work(600)
    large = _batch_work(1200)
    # Allow preparation, including sorting, with room for fixed dispatch
    # overhead. A full scan per resource grows close to fourfold.
    assert 2 * large <= 7 * small + 5000
