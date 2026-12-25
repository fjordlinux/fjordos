#!/bin/bash
# Sync the source to a build machine and build there.
# Usage: remote-build.sh USER@HOST [packages|ghostty|blur-my-shell|iso|resume|all]
set -euo pipefail
host=${1:?Usage: $0 USER@HOST [packages|ghostty|blur-my-shell|iso|resume|all]}
src=$(cd "$(dirname "$0")/.." && pwd)
rsync -a --delete --exclude .git --exclude out "$src/" "$host:fjord27/"
ssh "$host" fjord27/scripts/build.sh "${2:-all}"
