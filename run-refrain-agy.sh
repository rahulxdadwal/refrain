#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
command -v agy >/dev/null || { echo "Antigravity CLI (agy) is missing from PATH"; exit 1; }
test -s ANTIGRAVITY-SAFARI.md
exec agy -i "$(cat ANTIGRAVITY-SAFARI.md)"
