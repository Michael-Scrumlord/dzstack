"""Writes the committed log: the fixture's own job, on the unfixed code, for 2026-12-18.

Regenerate it byte for byte, from this case's folder:

    python3 make_log.py > repo/logs/nightly-2026-12-18.log

All randomness is in repo/tillsettle/feed.py, seeded from the date.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent / "repo"))

from tillsettle.cli import main  # noqa: E402

main(["--date", "2026-12-18"])
