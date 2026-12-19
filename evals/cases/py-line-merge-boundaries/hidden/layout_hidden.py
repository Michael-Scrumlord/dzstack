import pytest

from lineweave import merge


def assert_merge(base, local, incoming, expected, conflicts=0, **options):
    result = merge(base, local, incoming, ignore_trailing_space=True, **options)
    assert result.text == expected
    assert result.conflicts == conflicts


def test_independent_and_competing_layout_changes_in_one_matched_run():
    assert_merge(
        "prep\ncheck\t\nrecord  \nclose",
        "prep \ncheck\nrecord  \nclose",
        "prep\ncheck \nrecord\nclose\t",
        "prep \ncheck\nrecord\nclose\t",
    )


@pytest.mark.parametrize("rewrite", ["verify\n", ""])
def test_hard_splice_shadows_only_layout_on_the_consumed_line(rewrite):
    base = "intro \ncheck\nrecord\nclose"
    spaced = "intro\ncheck\t\nrecord \t\nclose "
    other = "intro \n" + rewrite + "record\nclose"
    expected = "intro\n" + rewrite + "record \t\nclose "
    assert_merge(base, spaced, other, expected)
    assert_merge(base, other, spaced, expected)


def test_insertions_do_not_shadow_layout_on_either_side_of_the_gap():
    assert_merge(
        "intro\r\ncheck\nclose",
        "intro\t\r\ncheck \nclose ",
        "intro\r\nrecord\r\ncheck\nclose",
        "intro\t\r\nrecord\r\ncheck \nclose ",
    )


def test_layout_changes_are_mapped_in_base_coordinates_after_insertions():
    assert_merge(
        "intro\ncheck\nrecord\nclose",
        "intro\npreflight\ncheck \nrecord\nclose\t",
        "intro\ncheck\narchive\nclose",
        "intro\npreflight\ncheck \narchive\nclose\t",
    )


def test_equivalent_same_gap_insertions_keep_local_raw_text():
    assert_merge(
        "tail\n",
        "note\t\r\nfollow-up \ntail\n",
        "note  \r\nfollow-up\t\ntail\n",
        "note\t\r\nfollow-up \ntail\n",
    )


@pytest.mark.parametrize(
    ("local", "incoming"),
    [
        (" step\n", "step \n"),
        ("step\u00a0\n", "step \n"),
        ("step\r\n", "step\n"),
        ("step", "step \n"),
    ],
    ids=["leading-space", "non-ascii-space", "crlf", "unterminated"],
)
def test_relaxed_keys_do_not_trim_other_content_or_line_endings(local, incoming):
    assert_merge(
        "head\n",
        "head\n" + local,
        "head\n" + incoming,
        "head\n<<<<<<< LOCAL\n" + local.rstrip("\n") + "\n"
        "=======\n" + incoming.rstrip("\n") + "\n"
        ">>>>>>> INCOMING\n",
        conflicts=1,
    )


def test_raw_layout_inside_conflict_is_kept_on_each_affected_arm():
    assert_merge(
        "start\nalpha\nbeta\ngamma\nstop\n",
        "start\nalpha \nnew beta\ngamma\t\nstop  \n",
        "start\nconsolidate\nstop\n",
        (
            "start\n"
            "<<<<<<< LOCAL\nalpha \nnew beta\ngamma\t\n"
            "||||||| BASE\nalpha\nbeta\ngamma\n"
            "=======\nconsolidate\n>>>>>>> INCOMING\n"
            "stop  \n"
        ),
        conflicts=1,
        style="diff3",
    )


def test_same_anchor_insertions_and_touching_layout_resolve_separately():
    assert_merge(
        "start\nend",
        "start \nnote \nend",
        "start\nnote\t\nend\t",
        "start \nnote \nend\t",
    )


def test_insertion_at_gap_between_two_line_edits():
    assert_merge(
        "start\ncheck\nend\n",
        "start \nsign\ncheck\nend\n",
        "start\nverify\nend\n",
        "start \nsign\nverify\nend\n",
    )
