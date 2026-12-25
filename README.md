# FjordOS

A Debian-based desktop system. First release: Fjord27 "Lysefjord".

- `distro.conf`: name, version and the Debian release it is built on
- `packages/`: the `fjord-*` packages that make Debian into FjordOS
  - `fjord-release`: the system's identity (`os-release`, login banners)
  - `fjord-desktop`: the desktop, its default apps and settings
  - `fjord-look`: the look and feel: colors, fonts, wallpaper, shortcuts, light/dark, top bar, lock and login screen
  - `fjord-branding`: logos and the boot splash, in place of Debian's `desktop-base`
  - `fjord-installer`: the graphical installer's configuration (live ISO only)
- `third-party/`: apps that Debian doesn't have
  - `packages.list`: shipped exactly as their makers built them
  - `ghostty/`: Ghostty's release, built by us
  - `blur-my-shell/`: the blur behind menus, notifications and the terminal, built by us
- `image/`: the live-build configuration for the ISO
- `scripts/`: build tooling

Changes to the system belong in a package, not in the image, so that installed
systems receive them as updates.

## Building

On the Debian build machine (needs `live-build`, `debhelper`, `build-essential`, `dconf-cli`, `libglib2.0-bin`, `librsvg2-bin`, `python3-pil`, `plymouth-themes`):

    scripts/build.sh            # packages and ISO, into ~/fjord-build
    scripts/build.sh packages   # packages only
    scripts/build.sh blur-my-shell
    scripts/build.sh ghostty    # one of ours only; the last build is reused until its folder in third-party/ changes

These builds also need what `third-party/*/debian/control` list.

From another computer, sync the source over and build there:

    scripts/remote-build.sh fjord@BUILD-MACHINE

## Trying changes without an ISO

An installed FjordOS runs in a VM on the build machine. This builds the
packages, installs the ones that changed there and restarts its desktop, in
under a minute:

    scripts/try.sh
    scripts/try.sh shot FILE.png   # a screenshot
    scripts/try.sh ssh             # a shell in it
    scripts/try.sh reset           # back to the fresh installation

The notes at the top of the script say what the VM needs. Changes to the
installer, the live system or the disk password screen still need an ISO.

## License

FjordOS's own code, settings and artwork are under the GNU General Public
License, version 3; see `LICENSE`. These parts keep their own licenses:

- Schibsted Grotesk, in `packages/fjord-look/font/`: SIL Open Font License 1.1, see `OFL.txt` there
- Blur my Shell, in `third-party/blur-my-shell/`: GPL 3.0 or later, downloaded during the build
- Ghostty and our patches for it, in `third-party/ghostty/`: MIT, see `debian/copyright` there
- The apps in `third-party/packages.list` (WordCraft, GridCraft, DeckCraft, PdfCraft and MailCraft) are downloaded during the build and aren't part of this repository: Apache License 2.0

The Debian packages and Flathub apps in the ISO come under their own licenses too.
