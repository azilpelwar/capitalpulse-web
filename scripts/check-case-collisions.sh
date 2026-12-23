#!/bin/sh
# Fails when two files under src/ differ only by upper/lower case or extension
# (AuthContext.tsx and authContext.ts). macOS and Windows treat such names as
# the same path, so imports break there.
dups=$(git ls-files src | sed 's/\.[^.]*$//' | tr '[:upper:]' '[:lower:]' | sort | uniq -d)
if [ -n "$dups" ]; then
  echo "Case-colliding paths:"
  echo "$dups"
  exit 1
fi
