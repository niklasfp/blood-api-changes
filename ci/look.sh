#!/bin/sh
# Prints `latest=` and `work=` for the workflow. A nightly run has work only when Blood has a
# release that the page does not; a push or a manual run always does.
set -eu
tags=$(git ls-remote --tags --refs "${BLOOD_REPO:-https://github.com/anomalyco/blood.git}" 'v*')
latest=$(printf '%s\n' "$tags" | sed -nE 's#.*refs/tags/v([0-9]+\.[0-9]+\.[0-9]+)$#\1#p' | sort -V | tail -n 1)
[ -n "$latest" ] || { echo "no Blood releases found" >&2; exit 1; }
have=$(sed -nE 's/.*"([0-9.]+)"\].*/\1/p' history/index.json)
work=true
if [ "${EVENT:-schedule}" = schedule ] && [ "$have" = "$latest" ]; then work=false; fi
echo "Have ${have:-none}, latest is $latest" >&2
echo "latest=$latest"
echo "work=$work"
