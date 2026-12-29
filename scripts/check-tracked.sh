#!/bin/sh
set -eu

# Check the index even when a file was force-added. Keep private paths out of CI logs.
ignored=$(git ls-files --cached --ignored --exclude-from=.gitignore)
if [ -n "$ignored" ]; then
  echo 'Git 中存在应忽略的文件。请在本机执行 git ls-files -ci --exclude-from=.gitignore 核对。' >&2
  exit 1
fi
