#!/bin/bash
# Build the Blur my Shell package. Called by scripts/build.sh.
# Usage: build.sh WORK_DIR   (leaves gnome-shell-extension-blur-my-shell_*.deb there)
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"
cd "$1"

version=81
sum=948bdaa65af3b1390f8248f17566effea81f7f1753ae6d8f417e4fc43e103dd8
file=blur-my-shell-$version.tar.gz
[ -f "$file" ] || curl -sSfL -o "$file" \
    "https://github.com/aunetx/blur-my-shell/archive/refs/tags/v$version.tar.gz"
echo "$sum  $file" | sha256sum -c

rm -rf "blur-my-shell-$version" gnome-shell-extension-blur-my-shell_*
tar xf "$file"
cp -r "$here/debian" "blur-my-shell-$version/"
cd "blur-my-shell-$version"
dpkg-buildpackage -b -uc -us
