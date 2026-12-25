#!/usr/bin/env python3
"""Draws the pictures of the boot splash into the folder given.

The throbber is a ferry's light crossing the fjord, 2 seconds per loop.
"""
import sys
from math import cos, pi
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(sys.argv[1])
S = 4  # drawn larger, then scaled down for smooth edges
MINT = (174, 249, 236)


def save(im, name):
    im.resize((im.width // S, im.height // S), Image.LANCZOS).save(OUT / name)


def canvas(w, h):
    return Image.new('RGBA', (w * S, h * S))


W, H, FRAMES = 200, 16, 60
for i in range(FRAMES):
    t = (1 - cos(pi * i / FRAMES)) / 2
    strength = min(1, 6 * i / FRAMES, 6 * (FRAMES - i) / FRAMES)
    im = canvas(W, H)
    px = im.load()
    x0, mid = (10 + t * (W - 20)) * S, H * S // 2
    for x in range(W * S):
        edge = min(1, x / (30 * S), (W * S - x) / (30 * S))
        base, wake = 0.16 * edge, 0.0
        if 0 <= x0 - x < 56 * S:
            wake = 0.75 * strength * edge * (1 - (x0 - x) / (56 * S)) ** 2
        a = max(base, wake)
        for y in range(mid - S // 2 - 1, mid + S // 2 + 1):
            px[x, y] = MINT + (round(255 * a),)
    dot = ImageDraw.Draw(im)
    r = 2.5 * S
    dot.ellipse((x0 - r, mid - r, x0 + r, mid + r), fill=MINT + (round(255 * strength),))
    save(im, f'throbber-{i + 1:04d}.png')

im = canvas(260, 40)
ImageDraw.Draw(im).rounded_rectangle((S, S, 259 * S, 39 * S), 10 * S,
                                     fill=(255, 255, 255, 26), outline=(255, 255, 255, 90), width=S)
save(im, 'entry.png')

im = canvas(10, 10)
ImageDraw.Draw(im).ellipse((S, S, 9 * S, 9 * S), fill=(255, 255, 255, 255))
save(im, 'bullet.png')

im = canvas(24, 40)
d = ImageDraw.Draw(im)
d.arc((7 * S, 10 * S, 17 * S, 22 * S), 180, 360, fill=(255, 255, 255, 220), width=2 * S)
d.rounded_rectangle((4 * S, 18 * S, 20 * S, 30 * S), 3 * S, fill=(255, 255, 255, 220))
d.rectangle((7 * S, 15 * S, 9 * S - 1, 19 * S), fill=(255, 255, 255, 220))
d.rectangle((15 * S + 1, 15 * S, 17 * S, 19 * S), fill=(255, 255, 255, 220))
save(im, 'lock.png')
