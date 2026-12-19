import pytest

from lineweave import MarkerLabels, merge


def test_unchanged_mixed_endings():
    document = "heading\r\n\nbody\nlast"
    result = merge(document, document, document)
    assert result.text == document
    assert result.conflicts == 0


@pytest.mark.parametrize(
    ("base", "local", "incoming", "expected"),
    [
        ("", "", "new", "new"),
        ("heading\nitem\n", "heading\n", "heading\nitem\n", "heading\n"),
        ("heading\nitem\n", "heading\nitem\n", "item\n", "item\n"),
        ("old", "new", "new", "new"),
        ("old", "", "", ""),
    ],
)
def test_one_sided_and_agreed_changes(base, local, incoming, expected):
    result = merge(base, local, incoming)
    assert result.text == expected
    assert result.conflicts == 0


def test_separated_edits_are_independent():
    base = "browse\nbuild\nrelease\n"
    result = merge(base, "check\nbuild\nrelease\n", "browse\nbuild\npublish\n")
    assert result.text == "check\nbuild\npublish\n"
    assert result.conflicts == 0


def test_replacement_conflict_with_default_labels():
    result = merge(
        "prep\ninspect\nclose\n",
        "prep\ninspect twice\nclose\n",
        "prep\ninspect carefully\nclose\n",
    )
    assert result.conflicts == 1
    assert result.text == (
        "prep\n"
        "<<<<<<< LOCAL\ninspect twice\n=======\ninspect carefully\n"
        ">>>>>>> INCOMING\n"
        "close\n"
    )


def test_diff3_includes_base_and_puts_markers_on_separate_lines():
    result = merge(
        "heading\r\nmethod",
        "heading\r\nlocal method",
        "heading\r\nincoming method",
        style="diff3",
        labels=MarkerLabels(local="DESK", base="SHARED", incoming="FIELD"),
    )
    assert result.conflicts == 1
    assert result.text == (
        "heading\r\n<<<<<<< DESK\r\nlocal method\r\n"
        "||||||| SHARED\r\nmethod\r\n"
        "=======\r\nincoming method\r\n>>>>>>> FIELD\r\n"
    )


def test_identical_insertions_at_an_empty_base():
    result = merge("", "inspection\n", "inspection\n")
    assert result.conflicts == 0
    assert result.text == "inspection\n"


def test_one_sided_layout_edits_keep_branch_text():
    result = merge(
        "heading\nstep\nlast",
        "heading\nstep \t\nlast",
        "heading\nstep\nlast",
        ignore_trailing_space=True,
    )
    assert result.conflicts == 0
    assert result.text == "heading\nstep \t\nlast"


def test_relaxed_comparison_agrees_on_replacement_with_different_layout():
    result = merge(
        "heading\ninspection\n",
        "heading\nmanual inspection \n",
        "heading\nmanual inspection\t\n",
        ignore_trailing_space=True,
    )
    assert result.conflicts == 0
    assert result.text == "heading\nmanual inspection \n"


def test_exact_comparison_counts_trailing_tabs():
    result = merge("item\n", "item \n", "item\t\n")
    assert result.conflicts == 1
