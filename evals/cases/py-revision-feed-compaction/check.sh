#!/usr/bin/env bash
source /harness/lib.sh
export PYTHONDONTWRITEBYTECODE=1

w=$(work_copy)

compaction_output() {
	cd "$w" || return 1
	python3 -m pytest -p no:cacheprovider -q /hidden/test_compaction_output.py
}
check "Compaction preserves Python and JSON Lines output" 3 yes compaction_output

compaction_efficiency() {
	cd "$w" || return 1
	python3 -m pytest -p no:cacheprovider -q /hidden/test_compaction_efficiency.py
}
check "Large feeds stay within the key operation budget" 3 yes compaction_efficiency

collect_tests() {
	local directory=$1 collected
	collected=$(cd "$directory" && python3 -m pytest -p no:cacheprovider --collect-only -q) ||
		{ printf '%s\n' "$collected" >&2; return 1; }
	printf '%s\n' "$collected" | awk '/^[^[:space:]].*\.py::/' | LC_ALL=C sort -u
}

added_test() {
	local original before after
	local -a new_tests
	original=$(orig_copy)
	before=$(mktemp)
	after=$(mktemp)
	collect_tests "$original" > "$before" || return 1
	collect_tests "$w" > "$after" || return 1
	mapfile -t new_tests < <(LC_ALL=C comm -13 "$before" "$after")
	[ "${#new_tests[@]}" -gt 0 ] || { echo "No new pytest cases collected"; return 1; }
	cd "$w" || return 1
	python3 -m pytest -p no:cacheprovider -q -- "${new_tests[@]}"
}
check "The project has an added passing test" 1 no added_test
