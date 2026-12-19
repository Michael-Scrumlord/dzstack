#!/usr/bin/env bash
# Each behavior group runs against its own writable copy of the submission.
source /harness/lib.sh

hidden_suite() {
	local w staged
	w=$(work_copy) || return 1
	staged=$(mktemp -d "$w/.relaybox-hidden.XXXXXXXX") || return 1
	cp "/hidden/$1" "$staged/" || return 1
	cd "$w" && node --test "$staged/$1"
}

check "route layering, ordering, resets, and retry inheritance" 4 yes hidden_suite route-layers.hidden.test.ts
check "environment route patches, precedence, coercion, and validation" 4 yes hidden_suite environment.hidden.test.ts
check "diagnostic redaction preserves the effective configuration" 2 yes hidden_suite dump.hidden.test.ts

visible() {
	local w staged
	w=$(work_copy) || return 1
	staged=$(mktemp -d "$w/.relaybox-visible.XXXXXXXX") || return 1
	cp /orig/test/*.test.ts "$staged/" || return 1
	cd "$w" && node --test "$staged"/*.test.ts
}
check "the fixture's existing public behavior still passes" 2 yes visible

regression() {
	local w o path output
	local -a tests=()
	while IFS= read -r path; do
		tests+=("$path")
	done < <(added_files '^test/.*\.test\.(ts|js|mts|mjs)$')

	if [ "${#tests[@]}" -eq 0 ]; then
		echo "no added or modified project test file"
		return 1
	fi
	w=$(work_copy) || return 1
	o=$(orig_copy) || return 1
	cp -a "$w/test/." "$o/test/" || return 1
	(cd "$w" && node --test "${tests[@]}") || return 1
	if output=$(cd "$o" && node --test --test-reporter=tap "${tests[@]}" 2>&1); then
		echo "the submitted tests also pass on the original implementation"
		return 1
	fi
	printf '%s\n' "$output" | grep -Fq "failureType: 'testCodeFailure'"
}
check "a submitted regression test fails on the original implementation" 1 no regression

scope() {
	! cut -f2- /meta/changed.txt | grep -Ev '^(src/[^/]+\.ts|test/.+|README\.md)$'
}
check "changes stay within loader sources, tests, and README" 1 no scope
