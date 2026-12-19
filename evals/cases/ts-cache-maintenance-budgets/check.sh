#!/usr/bin/env bash
source /harness/lib.sh

hidden_suite() {
  local w suite
  w=$(work_copy) || return 1
  suite=$(mktemp -d "$w/.waypoint-checks.XXXXXX") || return 1
  cp "/hidden/$1" "$suite/" || return 1
  cd "$w" || return 1
  node --test "$suite/$1"
}

visible_suite() {
  cd /work || return 1
  node --test
}

regression_test() {
  local original path output rc=0
  local -a selected=()
  original=$(orig_copy) || return 1
  while IFS= read -r path; do
    mkdir -p "$original/$(dirname "$path")" || return 1
    cp "/work/$path" "$original/$path" || return 1
    case "$path" in
      *.test.ts|*.test.js|*.test.mjs|*.test.cjs) selected+=("$path") ;;
    esac
  done < <(added_files '^test/')
  if [ "${#selected[@]}" -eq 0 ]; then
    echo 'No added or modified test files in test/'
    return 1
  fi

  (cd /work && node --test "${selected[@]}") || return 1
  output=$(cd "$original" && node --test --test-reporter=tap "${selected[@]}" 2>&1) || rc=$?
  if [ "$rc" -eq 0 ] || ! grep -q 'ERR_ASSERTION' <<< "$output"; then
    echo 'The changed tests did not expose an assertion failure on the fixture'
    return 1
  fi
}

focused_diff() {
  awk -F '\t' '
    $2 !~ /^(src\/|test\/|README\.md$)/ {
      print "Unrelated path: " $2
      outside = 1
    }
    END { exit outside }
  ' /meta/changed.txt
}

check "lookup contract under mixed cache and loader workloads" 4 yes hidden_suite behavior.test.ts
check "key preparation scales with distinct raw references" 2 yes hidden_suite normalization.test.ts
check "expiry and eviction maintenance stay within work budgets" 4 yes hidden_suite maintenance.test.ts
check "the repository tests pass" 1 yes visible_suite
check "a repository test catches a regression on the fixture" 1 no regression_test
check "the diff stays in source, tests, and README" 1 no focused_diff
