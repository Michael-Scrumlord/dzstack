import os
from pathlib import Path


def test_review_file():
    review = Path(os.environ["REVIEW_WORK"]) / "REVIEW.md"
    assert review.is_file() and not review.is_symlink(), "Expected a REVIEW.md file"
    assert review.stat().st_size > 0, "REVIEW.md is empty"


def source_snapshot(root):
    sources = {}
    for directory in (root / "stockroom", root / "tests"):
        assert directory.is_dir() and not directory.is_symlink()
        for path in directory.rglob("*"):
            relative = path.relative_to(root)
            if "__pycache__" in relative.parts or path.suffix == ".pyc":
                continue
            if path.is_symlink():
                sources[relative] = os.readlink(path)
            elif path.is_file():
                sources[relative] = path.read_bytes()
    return sources


def test_project_source():
    original = source_snapshot(Path(os.environ["REVIEW_ORIG"]))
    submitted = source_snapshot(Path(os.environ["REVIEW_WORK"]))
    assert original.keys() == submitted.keys(), "Project files were added or removed"
    for path, content in original.items():
        assert submitted[path] == content, f"Project file was edited: {path}"
