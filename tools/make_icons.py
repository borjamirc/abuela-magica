#!/usr/bin/env python3
"""
Home-screen icons for the web app: the grandmother in her starry hat, in front
of a burst of the six kids' colours. The pixel art is only ever scaled by whole
numbers, so it stays crisp.

Writes icons/icon-180.png (iPhone home screen), icon-192.png and icon-512.png
(web app manifest). iOS rounds the corners itself, so the icons are square
and fully opaque.

Usage:
    python tools/make_icons.py
"""

import os

import numpy as np
from PIL import Image

FACE = 'art/cast/abuela_face.png'      # 64x64 frames; the first one smiles
OUT = 'icons'
# Baltazar, Jo, Olimpia, Pedro, Francisco, plus the gold of the last page.
RAYS = np.array([[255, 154, 46], [255, 111, 174], [155, 92, 255], [47, 141, 255], [79, 195, 74], [255, 210, 63]], float)


def burst(size, px):
    """Twelve rays from behind her head, lighter towards the middle."""
    n = -(-size // px)
    yy, xx = np.mgrid[0:n, 0:n]
    dy, dx = yy - n * 0.52, xx - n * 0.5
    ray = (np.floor((np.arctan2(dy, dx) / (2 * np.pi) + 0.5) * 12 + 0.25).astype(int)) % 6
    glow = np.clip(1 - np.hypot(dx, dy) / (n * 0.62), 0, 1)
    glow = np.floor(glow * 5) / 5 * 0.55                       # flat steps, like the rest of the art
    img = RAYS[ray] * (1 - glow[..., None]) + np.array([255, 250, 230]) * glow[..., None]
    return Image.fromarray(img.astype(np.uint8), 'RGB').resize((n * px, n * px), Image.NEAREST).crop((0, 0, size, size))


def icon(size):
    face = Image.open(FACE).convert('RGBA').crop((0, 0, 64, 64))
    face = face.crop(face.getbbox())
    scale = round(size * 0.76 / face.width)
    f = face.resize((face.width * scale, face.height * scale), Image.NEAREST)
    bg = burst(size, scale).convert('RGBA')
    bg.alpha_composite(f, ((size - f.width) // 2, size - f.height))
    return bg.convert('RGB')


def main():
    os.makedirs(OUT, exist_ok=True)
    for s in (180, 192, 512):
        icon(s).save(f'{OUT}/icon-{s}.png')
        print('wrote', f'{OUT}/icon-{s}.png')


if __name__ == '__main__':
    main()
