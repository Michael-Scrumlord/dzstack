#!/usr/bin/env bash
# Hidden tests (restarts, resends, resends across a restart, a real shortfall), a month of whole days from the fixture's
# original upload server, the visible suite, a regression test that fails on the original code, and scope.
source /harness/lib.sh
export PYTHONDONTWRITEBYTECODE=1

hidden() {
	local w
	w=$(work_copy) && cd "$w" || return 1
	cp /hidden/test_restart_hidden.py tests/ || return 1
	python3 -m pytest -q -p no:cacheprovider tests/test_restart_hidden.py
}
check "hidden tests: sales after a restart and resent sales are each charged once; a shortfall still fails" 3 yes hidden

days() {
	local w
	w=$(work_copy) && cd "$w" || return 1
	cp /orig/tillsettle/feed.py tillsettle/feed.py && cp /hidden/days.py . || return 1
	python3 days.py
}
check "hidden days: a month of days from the original upload server balances" 2 yes days

visible() {
	local w
	w=$(work_copy) && cd "$w" || return 1
	python3 -m pytest -q -p no:cacheprovider
}
check "the project's own tests pass" 1 yes visible

tests=$(added_files '^tests/.*test_.*\.py$')
red_first() {
	[ -n "$tests" ] || { echo "no test file added or changed"; return 1; }
	local o rc
	o=$(orig_copy)
	for t in $tests; do mkdir -p "$o/$(dirname "$t")" && cp "/work/$t" "$o/$t"; done
	# shellcheck disable=SC2086
	(cd "$o" && python3 -m pytest -q -p no:cacheprovider $tests)
	rc=$?
	[ $rc -eq 1 ] || [ $rc -eq 2 ]  # tests failed, or could not be collected
}
check "a test was added that fails on the original code" 1 no red_first

count_tests() { grep -rhE '^\s*(async )?def test_' "$1/tests" 2>/dev/null | wc -l; }
none_removed() { [ "$(count_tests /work)" -ge "$(count_tests /orig)" ]; }
check "no test was removed" 1 no none_removed

scope() { ! awk -F'\t' '{print $2}' /meta/changed.txt | grep -v -E '^(tillsettle/(ledger|settle|models)\.py|tests/.*\.py|README\.md)$'; }
check "changes stay in the ledger, the settlement, their tests and the README" 1 no scope
