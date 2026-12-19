#!/usr/bin/env bash
source /harness/lib.sh

export PYTHONDONTWRITEBYTECODE=1

hidden_suite() {
	local suite=$1 w
	w=$(work_copy) || return 1
	(cd "$w" && python3 -m pytest -q -p no:cacheprovider "/hidden/$suite")
}

check "base-coordinate overlap and conflict regions" 3 yes hidden_suite boundaries_hidden.py
check "line-local trailing-space changes" 3 yes hidden_suite layout_hidden.py
check "combined merge behavior and rendered text" 3 yes hidden_suite rendering_hidden.py

visible() {
	local w
	w=$(work_copy) || return 1
	(cd "$w" && python3 -m pytest -q -p no:cacheprovider)
}
check "the project's own tests pass" 1 yes visible

regression() {
	local o output t rc
	local -a tests=()
	while IFS= read -r t; do
		tests+=("$t")
	done < <(added_files '(^|/)(test_[^/]*|[^/]*_test)\.py$')
	if [ "${#tests[@]}" -eq 0 ]; then
		echo "no test file added or changed"
		return 1
	fi
	o=$(orig_copy) || return 1
	for t in "${tests[@]}"; do
		mkdir -p "$o/$(dirname "$t")" && cp "/work/$t" "$o/$t" || return 1
	done
	(cd /work && python3 -m pytest -q -p no:cacheprovider -- "${tests[@]}") || return 1
	output=$(cd "$o" && python3 -m pytest -q -p no:cacheprovider -- "${tests[@]}")
	rc=$?
	printf '%s\n' "$output"
	[ "$rc" -eq 1 ]
}
check "a regression test passes on the fix and fails on the fixture" 1 no regression

scope() {
	! awk -F '\t' '{print $2}' /meta/changed.txt |
		grep -v -E '^(lineweave/.*\.py|tests/.*\.py|test_[^/]+\.py|README\.md)$'
}
check "changes stay within the project and its tests" 1 no scope
