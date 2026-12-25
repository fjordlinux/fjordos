#!/bin/bash
# Build the ghostty package. Called by scripts/build.sh.
# Usage: build.sh WORK_DIR   (leaves ghostty_*.deb there)
# Debian 13 has no Zig, so the official one is downloaded for the build.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"
cd "$1"

ghostty=1.4.0
zig=0.17.1

# The checksum of the source was taken after checking its minisign signature.
fetch() {
    [ -f "$(basename "$2")" ] || curl -sSfLO "$2"
    echo "$1  $(basename "$2")" | sha256sum -c
}
fetch cb188ac6c3a8278d5fd7bfef15d8c017104c87f638b5560eb38024a71ae0f005 \
    "https://release.files.ghostty.org/$ghostty/ghostty-$ghostty.tar.gz"
fetch 3581863e3cbcfd0fce0efc682ce7e9e93da96668a977791d356a26d2a7e9b17a \
    "https://ziglang.org/download/$zig/zig-x86_64-linux-$zig.tar.xz"

rm -rf "zig-x86_64-linux-$zig" "ghostty-$ghostty" ghostty_*
tar xf "zig-x86_64-linux-$zig.tar.xz"
tar xf "ghostty-$ghostty.tar.gz"
export PATH=$PWD/zig-x86_64-linux-$zig:$PATH
export ZIG_GLOBAL_CACHE_DIR=$PWD/zig-cache-$ghostty-$zig
export GHOSTTY_ZIG_PACKAGES=$PWD/zig-packages-$ghostty

# Zig names each download after the hash of its contents, and the build looks
# them up by the hashes in Ghostty's source, so nothing else can slip in.
if [ ! -d "$GHOSTTY_ZIG_PACKAGES" ]; then
    (cd "ghostty-$ghostty" && ./nix/build-support/fetch-zig-cache.sh)
    rm -rf unpack
    mkdir unpack
    for f in "$ZIG_GLOBAL_CACHE_DIR"/p/*.tar.gz; do tar xzf "$f" -C unpack; done
    # Zig 0.17 keeps the archive's own top folder, but --system expects it gone.
    for d in unpack/*/; do
        d=${d%/}
        inner=$(ls -A "$d")
        if [ "$(ls -A "$d" | wc -l)" = 1 ] && [ -d "$d/$inner" ]; then
            mv "$d/$inner" unpack/.inner
            rmdir "$d"
            mv unpack/.inner "$d"
        fi
    done
    mv unpack "$GHOSTTY_ZIG_PACKAGES"
fi

cp -r "$here/debian" "ghostty-$ghostty/"
cd "ghostty-$ghostty"
dpkg-buildpackage -b -uc -us
