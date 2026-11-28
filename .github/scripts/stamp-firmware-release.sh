#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 4 ]]; then
  echo "usage: $0 <target-files-dir> <variant> <version> <builder-commit>" >&2
  exit 2
fi

files_dir="$1"
variant="$2"
version="$3"
builder_commit="$4"

if [[ ! -d "$files_dir" ]]; then
  echo "missing target files directory: $files_dir" >&2
  exit 1
fi

if [[ "$variant" != "argon" && "$variant" != "istore" ]]; then
  echo "invalid variant: $variant" >&2
  exit 2
fi

if [[ -z "$version" || "$version" =~ [[:space:]] || ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]; then
  echo "invalid version: $version" >&2
  exit 2
fi

if [[ -z "$builder_commit" || ! "$builder_commit" =~ ^[0-9A-Za-z._-]+$ ]]; then
  echo "invalid builder commit: $builder_commit" >&2
  exit 2
fi

mkdir -p "$files_dir/etc"
label="RE-SS-01 $variant v$version"

printf '%s\n' \
  "RE_SS_01_VARIANT='$variant'" \
  "RE_SS_01_VERSION='$version'" \
  "RE_SS_01_BUILDER_COMMIT='$builder_commit'" \
  "RE_SS_01_LABEL='$label'" \
  > "$files_dir/etc/re-ss-01-release"
