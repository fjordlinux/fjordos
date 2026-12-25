#!/bin/bash
# Build the fjord-* packages and the ISO. Runs on the Debian build machine.
# Usage: build.sh [packages|ghostty|blur-my-shell|iso|resume|all]
set -euo pipefail

src=$(cd "$(dirname "$0")/.." && pwd)
work=${FJORD_BUILD_DIR:-$HOME/fjord-build}
what=${1:-all}

set -a
. "$src/distro.conf"
set +a

vars=$(sed -n 's/^\([A-Z_]*\)=.*/\1/p' "$src/distro.conf")

# Replace @NAME@ in every *.in file below $1 and drop the suffix.
fill_templates() {
    local f v args=()
    for v in $vars; do args+=(-e "s|@$v@|${!v}|g"); done
    find "$1" -type f -name '*.in' | while read -r f; do
        sed "${args[@]}" "$f" > "${f%.in}"
        chmod --reference="$f" "${f%.in}"
        rm "$f"
        if grep -n '@[A-Z_]*@' "${f%.in}"; then
            echo "Unfilled placeholder in $f" >&2
            exit 1
        fi
    done
}

build_packages() {
    rm -rf "$work/packages"
    mkdir -p "$work/packages"
    cp -r "$src"/packages/. "$work/packages/"
    fill_templates "$work/packages"
    local p
    for p in "$work"/packages/*/; do
        (cd "$p" && dpkg-buildpackage -b -uc -us)
    done
    ls "$work"/packages/*.deb
}

# Download the packages in packages.list, or take them from the last time.
fetch_third_party() {
    local sum url file
    mkdir -p "$work/third-party"
    while read -r sum url; do
        case $sum in ''|'#'*) continue ;; esac
        file=$work/third-party/$(basename "$url")
        [ -f "$file" ] || curl -sSfL -o "$file" "$url"
        echo "$sum  $file" | sha256sum -c
        # live-build only takes files named PACKAGE_VERSION_ARCH.deb.
        cp "$file" "$1/$(dpkg-deb -W --showformat='${Package}_${Version}_${Architecture}.deb' "$file")"
    done < "$src/third-party/packages.list"
}

# Build third-party/$1, or take the last build if its recipe hasn't changed since.
build_third_party() {
    local name=$1 sum
    sum=$(cd "$src/third-party/$name" && find . -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum)
    if ! ls "$work/$name"/*.deb >/dev/null 2>&1 ||
            [ "$(cat "$work/$name/recipe" 2>/dev/null)" != "$sum" ]; then
        rm -f "$work/$name/recipe"
        "$src/third-party/$name/build.sh" "$work/$name"
        echo "$sum" > "$work/$name/recipe"
    fi
    cp "$work/$name"/*.deb "$2/"
}

build_iso() {
    mkdir -p "$work/image"
    cd "$work/image"
    # Start clean, but keep the package cache.
    sudo lb clean
    sudo rm -rf config auto
    cp -r "$src/image/." .
    mkdir -p config/packages.chroot
    cp "$work"/packages/*.deb config/packages.chroot/
    fetch_third_party config/packages.chroot
    build_third_party ghostty config/packages.chroot
    build_third_party blur-my-shell config/packages.chroot
    lb config
    run_build
}

# Carry on after a failed build: finished stages are kept. Only for changes
# that affect stages which haven't run yet; anything else needs "iso".
resume_iso() {
    cd "$work/image"
    rm -rf config/package-lists config/bootloaders
    cp -r "$src/image/config/package-lists" "$src/image/config/bootloaders" config/
    run_build
}

run_build() {
    sudo lb build 2>&1 | tee build.log
    mkdir -p "$work/out"
    mv -v ./*.iso "$work/out/"
    (cd "$work/out" && sha256sum ./*.iso > SHA256SUMS)
    ls -lh "$work/out"
}

case $what in
    packages) build_packages ;;
    ghostty|blur-my-shell) build_third_party "$what" "$work" ;;
    iso) build_iso ;;
    resume) resume_iso ;;
    all) build_packages; build_iso ;;
    *) echo "Usage: $0 [packages|ghostty|blur-my-shell|iso|resume|all]" >&2; exit 2 ;;
esac
