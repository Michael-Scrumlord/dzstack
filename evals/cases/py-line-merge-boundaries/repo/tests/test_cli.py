import subprocess
import sys

import pytest


@pytest.fixture
def inputs(tmp_path):
    def write(base, local, incoming):
        paths = [tmp_path / name for name in ("base.txt", "local.txt", "incoming.txt")]
        for path, data in zip(paths, (base, local, incoming), strict=True):
            path.write_bytes(data)
        return paths

    return write


def call(*args):
    return subprocess.run(
        [sys.executable, "-m", "lineweave", *args],
        capture_output=True,
        check=False,
    )


def test_stdout_preserves_line_endings_and_unicode(inputs):
    base = "énoncé\r\nétape\nfin".encode()
    local = "énoncé\r\nautre étape\nfin".encode()
    run = call(*inputs(base, local, base))
    assert run.returncode == 0
    assert run.stdout == local


def test_output_file_receives_conflicts(inputs, tmp_path):
    paths = inputs(b"prep\r\nstart", b"prep\r\nrestart", b"prep\r\nstop")
    destination = tmp_path / "merged.txt"
    run = call(*paths, "--output", destination, "--local-label", "DESK")
    assert run.returncode == 1
    assert run.stdout == b""
    assert destination.read_bytes() == (
        b"prep\r\n<<<<<<< DESK\r\nrestart\r\n=======\r\nstop\r\n"
        b">>>>>>> INCOMING\r\n"
    )


def test_cli_passes_spacing_mode(inputs):
    paths = inputs(b"old\r\n", b"start \r\n", b"start\t\r\n")
    run = call(*paths, "--ignore-trailing-space")
    assert run.returncode == 0
    assert run.stdout == b"start \r\n"


def test_invalid_utf8_does_not_replace_existing_output(inputs, tmp_path):
    paths = inputs(b"old", b"\xff", b"new")
    destination = tmp_path / "merged.txt"
    destination.write_bytes(b"previous result")
    run = call(*paths, "-o", destination)
    assert run.returncode == 2
    assert destination.read_bytes() == b"previous result"
