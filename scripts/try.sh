#!/bin/bash
# Try the fjord-* packages without building an ISO: build them, install them
# into the running test system and restart its desktop. Runs on the build machine.
# Usage: try.sh [start|install|shot FILE|ssh [COMMAND]|reset]   (default: install)
#
# The test system is an installed FjordOS in a VM named "testbed":
#   vm/testbed.qcow2    its disk, with SSH and sudo without password for "test"
#   vm/testbed/key      the SSH key
#   vm/testbed-try.qcow2  what was changed since; `reset` throws it away
set -euo pipefail

src=$(cd "$(dirname "$0")/.." && pwd)
work=${FJORD_BUILD_DIR:-$HOME/fjord-build}
vm=$work/vm
port=2247

in_vm() {
    ssh -i "$vm/testbed/key" -o BatchMode=yes -o ConnectTimeout=5 -o LogLevel=ERROR \
        -o UserKnownHostsFile="$vm/testbed/known_hosts" -p $port test@127.0.0.1 "$@"
}

running() { [ -e "$vm/testbed/pid" ] && kill -0 "$(cat "$vm/testbed/pid")" 2>/dev/null; }

start() {
    running && return
    [ -e "$vm/testbed-try.qcow2" ] ||
        qemu-img create -q -f qcow2 -b testbed.qcow2 -F qcow2 "$vm/testbed-try.qcow2"
    sudo -n setfacl -m "u:$USER:rw" /dev/kvm
    python3 "$src/scripts/vm.py" start testbed --disk "$vm/testbed-try.qcow2" --uefi
    for _ in $(seq 60); do in_vm true 2>/dev/null && return; sleep 2; done
    echo "The test system didn't start" >&2
    exit 1
}

# Keep SSH from reading a calling script's input
[ "${1:-}" = ssh ] || exec < /dev/null

case ${1:-install} in
start) start ;;
install)
    start
    # Its own folder, so that this never disturbs an ISO build
    FJORD_BUILD_DIR=$work/try "$src/scripts/build.sh" packages > "$work/try.log" 2>&1 ||
        { tail -20 "$work/try.log" >&2; exit 1; }
    # Only what changed: reinstalling some of them rebuilds the boot image
    had=$(in_vm 'mkdir -p try; cd try; rm -f ./*.deb; cat installed 2>/dev/null || true')
    new=
    for p in $(in_vm "dpkg-query -W -f '\${Package} ' 'fjord-*'"); do
        deb=$(ls "$work/try/packages/${p}"_*.deb)
        sum="$p $(sha256sum < "$deb" | cut -d' ' -f1)"
        grep -qxF "$sum" <<< "$had" && continue
        in_vm "cat > try/$p.deb" < "$deb"
        had=$(grep -v "^$p " <<< "$had" || true)$'\n'$sum
        new+=" $p"
    done
    [ -n "$new" ] || { echo "Nothing changed"; exit 0; }
    in_vm 'sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -q --reinstall --allow-downgrades ./try/*.deb' \
        >> "$work/try.log" 2>&1 || { tail -20 "$work/try.log" >&2; exit 1; }
    in_vm 'cat > try/installed' <<< "$had"
    in_vm 'sudo systemctl restart gdm'
    echo "Installed:$new"
    ;;
shot) python3 "$src/scripts/vm.py" shot testbed "${2:?Usage: $0 shot FILE}" ;;
ssh) shift; in_vm "$@" ;;
reset)
    running && { python3 "$src/scripts/vm.py" stop testbed; sleep 2; }
    rm -f "$vm/testbed-try.qcow2"
    start
    ;;
*) sed -n '2,5s/^# //p' "$0" >&2; exit 2 ;;
esac
