# FjordOS

A Debian-based desktop system. First release: Fjord27 "Lysefjord".

- `distro.conf`: name, version and the Debian release it is built on
- `packages/`: the `fjord-*` packages that make Debian into FjordOS
  - `fjord-release`: the system's identity (`os-release`, login banners)
  - `fjord-desktop`: the desktop, its default apps and settings
  - `fjord-look`: the look and feel: colors, fonts, wallpaper, shortcuts, light/dark, top bar and lock screen
  - `fjord-installer`: the graphical installer's configuration (live ISO only)
- `image/`: the live-build configuration for the ISO
- `scripts/`: build tooling

Changes to the system belong in a package, not in the image, so that installed
systems receive them as updates.

## Building

On the Debian build machine (needs `live-build`, `debhelper`, `build-essential`, `dconf-cli`, `libglib2.0-bin`):

    scripts/build.sh            # packages and ISO, into ~/fjord-build
    scripts/build.sh packages   # packages only

From another computer, sync the source over and build there:

    scripts/remote-build.sh fjord@BUILD-MACHINE

Logo, colors and boot splash are placeholders for now.
