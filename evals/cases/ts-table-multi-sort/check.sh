#!/usr/bin/env bash
source /harness/lib.sh

run_hidden() {
	local test_file=$1 w
	w=$(work_copy) || return 1
	cp "/hidden/$test_file" "$w/$test_file" || return 1
	(cd "$w" && node --test "$test_file")
}

check "both exports honor sort priority, direction, ties, and missing values" 3 yes \
	run_hidden stocktable-sort-order.test.ts
check "both exports sort computed cells and preserve normal rendering" 3 yes \
	run_hidden stocktable-sort-exports.test.ts

visible() {
	local w
	w=$(work_copy) || return 1
	(cd "$w" && node --test)
}
check "the project's own tests pass" 1 yes visible

regression_test() {
	local o w log path
	local -a tests=()
	while IFS= read -r path; do
		tests+=("$path")
	done < <(added_files '^test/.*\.test\.ts$')
	if [ "${#tests[@]}" -eq 0 ]; then
		echo 'No test file added or updated under test/.'
		return 1
	fi

	w=$(work_copy) || return 1
	(cd "$w" && node --test "${tests[@]}") || return 1
	o=$(orig_copy) || return 1
	for path in "${tests[@]}"; do
		mkdir -p "$o/$(dirname "$path")" && cp "/work/$path" "$o/$path" || return 1
	done
	log=$(mktemp) || return 1
	if (cd "$o" && node --test --test-reporter=tap "${tests[@]}") >"$log" 2>&1; then
		echo 'The changed tests also pass on the fixture.'
		return 1
	fi
	if ! grep -Fq "failureType: 'testCodeFailure'" "$log"; then
		tail -n 15 "$log"
		return 1
	fi
	echo 'A changed test passes on the result and fails inside a test case on the fixture.'
}
check "a regression test exercises behavior absent from the fixture" 1 no regression_test
