import subprocess
import sys

from lineweave import merge


def test_cli_composes_layout_boundaries_and_diff3_markers(tmp_path):
    documents = (
        b"start\r\nprepare \r\nscan\nreview\r\npublish\nclose",
        b"start\r\nprepare\t\r\nscan\nreview locally \r\nclose ",
        b"start\r\nprepare \r\nscan\nreview offsite\t\npublish \t\narchive\nclose",
    )
    paths = [tmp_path / name for name in ("base.txt", "local.txt", "incoming.txt")]
    for path, document in zip(paths, documents, strict=True):
        path.write_bytes(document)

    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "lineweave",
            *paths,
            "--ignore-trailing-space",
            "--style",
            "diff3",
            "--local-label",
            "DESK",
            "--base-label",
            "SHARED",
            "--incoming-label",
            "FIELD",
        ],
        capture_output=True,
        check=False,
    )

    assert result.returncode == 1
    assert result.stdout == (
        b"start\r\nprepare\t\r\nscan\n"
        b"<<<<<<< DESK\r\nreview locally \r\n"
        b"||||||| SHARED\r\nreview\r\npublish\n"
        b"=======\r\nreview offsite\t\npublish \t\n"
        b">>>>>>> FIELD\r\n"
        b"archive\nclose "
    )


def test_clean_merge_keeps_non_terminating_characters_and_unterminated_tail():
    # The bare CR and Unicode line separator are inside physical lines.
    result = merge(
        "intro\rrevised\nstep\u2028two\r\nclose",
        "intro\rnew\nstep\u2028two\r\nclose",
        "intro\rrevised\nsign\nstep\u2028two\r\nclose",
    )
    assert result.conflicts == 0
    assert result.text == "intro\rnew\nsign\nstep\u2028two\r\nclose"


def test_unterminated_conflict_preserves_a_partially_unchanged_arm():
    result = merge(
        "head\r\nfinish",
        "head\r\narchive locally \t",
        "header\narchive remotely",
        style="diff3",
    )
    # Incoming has no matching base line here, so its entire replacement
    # overlaps the local tail replacement. Mixed endings remain in the arms.
    assert result.conflicts == 1
    assert result.text == (
        "<<<<<<< LOCAL\r\nhead\r\narchive locally \t\r\n"
        "||||||| BASE\r\nhead\r\nfinish\r\n"
        "=======\r\nheader\narchive remotely\r\n"
        ">>>>>>> INCOMING\r\n"
    )


def test_boundary_insertion_and_distant_layout_change_are_clean():
    result = merge(
        "prep\nreview\npublish",
        "prepare\nreview\npublish\t",
        "prep\nsign\nreview\npublish",
        ignore_trailing_space=True,
    )
    assert result.conflicts == 0
    assert result.text == "prepare\nsign\nreview\npublish\t"
