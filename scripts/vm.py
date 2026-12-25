#!/usr/bin/env python3
"""Drive headless test VMs for the ISO. Runs on the build machine.

  vm.py start NAME [--iso ISO] [--disk DISK] [--uefi] [--offline]
  vm.py shot NAME FILE.png
  vm.py key NAME KEY...          e.g. ret, tab, alt-n
  vm.py type NAME TEXT
  vm.py click NAME X Y           pixels, as seen in a screenshot
  vm.py stop NAME

--uefi enables Secure Boot with Microsoft's keys. SSH to the guest is on the
port that "start" prints.
"""
import argparse, json, os, shutil, socket, subprocess, sys, time

ROOT = os.path.expanduser("~/fjord-build/vm")
W, H = 1280, 800


class Qmp:
    def __init__(self, name):
        self.s = socket.socket(socket.AF_UNIX)
        self.s.connect(f"{ROOT}/{name}/qmp")
        self.f = self.s.makefile("rw")
        self.f.readline()
        self.cmd("qmp_capabilities")

    def cmd(self, name, **args):
        self.f.write(json.dumps({"execute": name, "arguments": args}) + "\n")
        self.f.flush()
        while True:
            r = json.loads(self.f.readline())
            if "error" in r:
                sys.exit(r["error"]["desc"])
            if "return" in r:
                return r["return"]

    def keys(self, combo):
        self.cmd("send-key", keys=[{"type": "qcode", "data": k} for k in combo.split("-")])
        time.sleep(0.15)


def start(a):
    d = f"{ROOT}/{a.name}"
    os.makedirs(d, exist_ok=True)
    port = 2200 + sum(a.name.encode()) % 700
    kvm = os.access("/dev/kvm", os.W_OK)
    net = f"user,id=n,hostfwd=tcp:127.0.0.1:{port}-:22" + (",restrict=on" if a.offline else "")
    cmd = ["qemu-system-x86_64", "-machine", "q35,smm=on", "-m", "4096", "-smp", "3",
           "-accel", "kvm" if kvm else "tcg,thread=multi", "-cpu", "host" if kvm else "max",
           "-display", "none", "-device", f"VGA,xres={W},yres={H},edid=on",
           "-device", "qemu-xhci", "-device", "usb-tablet", "-device", "virtio-rng-pci",
           "-netdev", net, "-device", "virtio-net-pci,netdev=n",
           "-qmp", f"unix:{d}/qmp,server,nowait", "-serial", f"file:{d}/serial.log",
           "-daemonize", "-pidfile", f"{d}/pid"]
    if a.uefi:
        if not os.path.exists(f"{d}/vars.fd"):
            shutil.copy("/usr/share/OVMF/OVMF_VARS_4M.ms.fd", f"{d}/vars.fd")
        cmd += ["-global", "driver=cfi.pflash01,property=secure,value=on",
                "-drive", "if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.ms.fd",
                "-drive", f"if=pflash,format=raw,file={d}/vars.fd"]
    if a.disk:
        if not os.path.exists(a.disk):
            subprocess.check_call(["qemu-img", "create", "-q", "-f", "qcow2", a.disk, "40G"])
        cmd += ["-drive", f"if=virtio,file={a.disk},format=qcow2,cache=unsafe,discard=unmap"]
    if a.iso:
        cmd += ["-cdrom", a.iso, "-boot", "d"]
    subprocess.check_call(cmd)
    print(f"{a.name}: ssh port {port}, {'kvm' if kvm else 'emulated (slow)'}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("action", choices=["start", "shot", "key", "type", "click", "stop"])
    p.add_argument("name")
    p.add_argument("rest", nargs="*")
    p.add_argument("--iso")
    p.add_argument("--disk")
    p.add_argument("--uefi", action="store_true")
    p.add_argument("--offline", action="store_true")
    a = p.parse_args()
    if a.action == "start":
        return start(a)
    q = Qmp(a.name)
    if a.action == "shot":
        out = os.path.abspath(a.rest[0])
        q.cmd("screendump", filename=out, format="png")
    elif a.action == "key":
        for k in a.rest:
            q.keys(k)
    elif a.action == "type":
        special = {" ": "spc", "-": "minus", ".": "dot", "/": "slash", ",": "comma", "=": "equal",
                   ";": "semicolon", "*": "shift-8", "|": "shift-backslash", "_": "shift-minus",
                   ":": "shift-semicolon", ">": "shift-dot", "&": "shift-7", "$": "shift-4"}
        for c in a.rest[0]:
            q.keys(special.get(c, f"shift-{c.lower()}" if c.isupper() else c))
    elif a.action == "click":
        x, y = (int(v) for v in a.rest)
        q.cmd("input-send-event", events=[
            {"type": "abs", "data": {"axis": "x", "value": x * 32767 // W}},
            {"type": "abs", "data": {"axis": "y", "value": y * 32767 // H}}])
        for down in (True, False):
            time.sleep(0.2)
            q.cmd("input-send-event", events=[{"type": "btn", "data": {"button": "left", "down": down}}])
    elif a.action == "stop":
        q.cmd("quit")


main()
