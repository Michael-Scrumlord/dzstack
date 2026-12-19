import pytest

from lineweave import merge


def assert_merge(base, local, incoming, expected, conflicts=0, **options):
    result = merge(base, local, incoming, **options)
    assert result.text == expected
    assert result.conflicts == conflicts


@pytest.mark.parametrize(
    ("base", "local", "incoming", "expected"),
    [
        (
            "intro\ncheck\nclose\n",
            "intro\nverify\nclose\n",
            "header\ncheck\nclose\n",
            "header\nverify\nclose\n",
        ),
        (
            "intro\ncheck\nclose\n",
            "intro\nclose\n",
            "header\ncheck\nclose\n",
            "header\nclose\n",
        ),
        (
            "intro\ncheck\nclose\n",
            "intro\nrecord\ncheck\nclose\n",
            "intro\nverify\nclose\n",
            "intro\nrecord\nverify\nclose\n",
        ),
        (
            "intro\ncheck\nclose\n",
            "intro\ncheck\nrecord\nclose\n",
            "intro\nclose\n",
            "intro\nrecord\nclose\n",
        ),
        (
            "check\n",
            "prepare\ncheck\narchive\n",
            "verify\n",
            "prepare\nverify\narchive\n",
        ),
        (
            "check\n",
            "prepare\ncheck\n",
            "check\narchive\n",
            "prepare\ncheck\narchive\n",
        ),
    ],
    ids=[
        "adjacent-replacements",
        "adjacent-delete-and-replace",
        "insert-at-replacement-start",
        "insert-at-deletion-end",
        "insert-at-both-document-edges",
        "insertions-at-distinct-gaps",
    ],
)
def test_overlap_depends_on_shared_lines_or_an_interior_gap(
    base, local, incoming, expected
):
    assert_merge(base, local, incoming, expected)
    assert_merge(base, incoming, local, expected)


def test_interior_insertion_conflicts_with_a_replacement():
    assert_merge(
        "intro\nclose\n",
        "header\nfooter\n",
        "intro\nrecord\nclose\n",
        "<<<<<<< LOCAL\nheader\nfooter\n"
        "=======\nintro\nrecord\nclose\n>>>>>>> INCOMING\n",
        conflicts=1,
    )


@pytest.mark.parametrize("base", ["", "tail\n"])
def test_same_gap_insertions_agree_or_conflict(base):
    assert_merge(base, "sign\n" + base, "sign\n" + base, "sign\n" + base)
    assert_merge(
        base,
        "sign\n" + base,
        "record\n" + base,
        "<<<<<<< LOCAL\nsign\n||||||| BASE\n=======\nrecord\n>>>>>>> INCOMING\n"
        + base,
        conflicts=1,
        style="diff3",
    )


def test_boundary_insertions_stay_outside_a_transitive_conflict():
    assert_merge(
        "start\nalpha\nbeta\ngamma\ndelta\nend\n",
        "start\nlead\nalpha\nbeta\ndone\nend\n",
        "start\ncombine\ndelta\naudit\nend\n",
        (
            "start\nlead\n"
            "<<<<<<< LOCAL\nalpha\nbeta\ndone\n"
            "||||||| BASE\nalpha\nbeta\ngamma\ndelta\n"
            "=======\ncombine\ndelta\n"
            ">>>>>>> INCOMING\n"
            "audit\nend\n"
        ),
        conflicts=1,
        style="diff3",
    )


def test_transitive_overlap_keeps_base_lines_left_by_one_side():
    assert_merge(
        "intro\nalpha\nbridge\nomega\nend\n",
        "intro\nfirst\nbridge\nlast\nend\n",
        "intro\ncombined\nend\n",
        (
            "intro\n<<<<<<< LOCAL\nfirst\nbridge\nlast\n"
            "||||||| BASE\nalpha\nbridge\nomega\n"
            "=======\ncombined\n>>>>>>> INCOMING\nend\n"
        ),
        conflicts=1,
        style="diff3",
    )


def test_independent_insertions_at_end_of_a_delete_are_applied_after_it():
    assert_merge(
        "intro\ncheck\n",
        "intro\n",
        "intro\ncheck\narchive",
        "intro\narchive",
    )
