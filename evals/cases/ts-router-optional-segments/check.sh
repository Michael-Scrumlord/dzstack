#!/usr/bin/env bash
# Keep each hidden suite external to the checkout and exercise the public API.
source /harness/lib.sh

hidden_suite() (
	cd /work && node --test "/hidden/$1"
)
check "optional matching, validation, slash handling and methods" 3 yes hidden_suite optional-matching.test.ts
check "precedence of the matched shapes and capture assignments" 4 yes hidden_suite optional-precedence.test.ts
check "optional link generation and input validation" 3 yes hidden_suite optional-links.test.ts

baseline() (
	local checkout suite
	checkout=$(work_copy) || return 1
	suite=$(mktemp -d "$checkout/.waypost-baseline.XXXXXX") || return 1
	cp /orig/test/*.test.ts "$suite/" || return 1
	cd "$checkout" && node --test "$suite"/*.test.ts
)
check "the original router behavior still passes" 2 yes baseline

regression_test() (
	local files checkout path output
	files=$(added_files '^test/') || {
		echo "No test files added or modified"
		return 1
	}
	checkout=$(orig_copy) || return 1
	while IFS= read -r path; do
		mkdir -p "$checkout/$(dirname "$path")" &&
			cp "/work/$path" "$checkout/$path" || return 1
	done <<< "$files"
	(cd /work && node --test) || return 1
	output=$(cd "$checkout" && node --test --test-reporter=tap 2>&1) && {
		echo "The submitted tests also pass with the original implementation"
		return 1
	}
	# A missing import, syntax error or test runner crash is not a regression assertion.
	if ! grep -q "code: 'ERR_ASSERTION'" <<< "$output"; then
		echo "The transplanted tests did not report an assertion failure"
		return 1
	fi
)
check "a submitted regression assertion catches the missing feature" 1 no regression_test

scope() {
	awk -F'\t' '$2 !~ /^(src\/|test\/|README\.md$)/ { print $2; extra = 1 } END { exit extra }' /meta/changed.txt
}
check "changes stay in the router, its tests, and its README" 1 no scope
