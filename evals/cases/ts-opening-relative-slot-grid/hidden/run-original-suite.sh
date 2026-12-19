#!/usr/bin/env bash
# Replay the shipped assertions if the agent also changed or added tests.
set -eu

cd "$1"
original_tests=$(mktemp -d .original-tests.XXXXXX)
cp -a "$2/." "$original_tests/"
node --test "$original_tests"/*.test.ts
