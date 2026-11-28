#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
violations=0

check_file() {
  local file="$1"
  local matches
  matches=$(grep -nE 'href="#"|href='"''"'' "$file" 2>/dev/null || true)
  if [ -n "$matches" ]; then
    echo "ERROR: placeholder link in $file:"
    echo "$matches"
    violations=$((violations + 1))
  fi
  matches=$(grep -nE 'onClick=\{\(\) => \{\}\}' "$file" 2>/dev/null || true)
  if [ -n "$matches" ]; then
    echo "ERROR: empty onClick handler in $file:"
    echo "$matches"
    violations=$((violations + 1))
  fi
}

while IFS= read -r -d '' file; do
  check_file "$file"
done < <(find "$root/app" "$root/components" -name '*.tsx' -print0 2>/dev/null)

if [ "$violations" -gt 0 ]; then
  echo "Found $violations placeholder link/handler violation(s). Fix them before committing."
  exit 1
fi

exit 0