#!/usr/bin/env bash
source /harness/lib.sh

run_hidden() {
	local file=$1 workspace test_dir
	workspace=$(work_copy) || return 1
	test_dir=$(mktemp -d "$workspace/.hidden-XXXXXX") || return 1
	cp "/hidden/$file" "$test_dir/" || return 1
	(cd "$workspace" && node --test "$test_dir/$file")
}

visible() {
	local workspace
	workspace=$(work_copy) || return 1
	(cd "$workspace" && node --test)
}

check "invalid response header names are rejected" 3 yes run_hidden names.test.ts
check "invalid response header values are rejected" 4 yes run_hidden values.test.ts
check "valid headers retain their documented behavior" 3 yes run_hidden valid.test.ts
check "the project test suite passes" 1 yes visible

regression() {
	local workspace original path output
	local -a tests=()
	mapfile -t tests < <(added_files '^test/.*\.test\.ts$')
	if (( ${#tests[@]} == 0 )); then
		printf '%s\n' 'No test files added or modified.'
		return 1
	fi

	workspace=$(work_copy) || return 1
	(cd "$workspace" && node --test "${tests[@]}") || return 1
	original=$(orig_copy) || return 1
	for path in "${tests[@]}"; do
		mkdir -p "$original/$(dirname "$path")" || return 1
		cp "$workspace/$path" "$original/$path" || return 1
	done
	if output=$(cd "$original" && node --test --test-reporter=tap "${tests[@]}" 2>&1); then
		printf '%s\n' 'The changed tests also pass on the original source.'
		return 1
	fi
	printf '%s\n' "$output"
	grep -q 'ERR_ASSERTION' <<< "$output"
}
check "a regression test detects the original bug" 1 no regression

scope() {
	awk -F '\t' '$2 !~ /^(src\/.*\.ts|test\/.*\.test\.ts|README\.md)$/ { print $2; outside = 1 }
	             END { exit outside }' /meta/changed.txt
}
check "changes stay in the helper, its tests, and its documentation" 1 no scope
