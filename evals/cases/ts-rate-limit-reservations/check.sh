#!/usr/bin/env bash
source /harness/lib.sh

hidden_suite() {
	local w
	w=$(work_copy) || return
	mkdir "$w/.turngate-checks" &&
		cp /hidden/*.ts "$w/.turngate-checks/" &&
		cd "$w" &&
		node --test ".turngate-checks/$1.test.ts"
}

check "Atomic admission and impossible requests" 3 yes hidden_suite admission
check "Refill and exact composite retry timestamps" 4 yes hidden_suite retries
check "Refund ownership, refill, and guard integration" 4 yes hidden_suite refunds

baseline() {
	local w
	w=$(work_copy) || return
	mkdir "$w/.turngate-baseline" &&
		cp /orig/test/*.test.ts "$w/.turngate-baseline/" &&
		cd "$w" &&
		node --test .turngate-baseline/*.test.ts
}
check "Existing public behavior" 2 yes baseline

regression() {
	local w o path report
	local -a tests=()
	while IFS= read -r path; do
		tests+=("./$path")
	done < <(added_files '\.test\.ts$')
	if [ "${#tests[@]}" -eq 0 ]; then
		echo "No added or modified TypeScript tests"
		return 1
	fi

	w=$(work_copy) || return
	o=$(orig_copy) || return
	(cd "$w" && node --test "${tests[@]}") || return
	for path in "${tests[@]}"; do
		mkdir -p "$o/$(dirname "$path")" && cp "$w/$path" "$o/$path" || return
	done
	if report=$(cd "$o" && node --test --test-reporter=tap "${tests[@]}" 2>&1); then
		echo "The submitted tests also pass on the fixture"
		return 1
	fi
	printf '%s\n' "$report" | rg 'code: .?ERR_ASSERTION'
}
check "A submitted regression test distinguishes the fix" 1 no regression

scope() {
	local outside
	outside=$(cut -f2 /meta/changed.txt |
		rg -v '^(src/.*\.ts|test/.*|.*\.test\.ts|README\.md)$')
	if [ -n "$outside" ]; then
		printf '%s\n' "$outside"
		return 1
	fi
}
check "Changes stay in the limiter, tests, and README" 1 no scope
