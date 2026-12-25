#!/usr/bin/env python3
"""
The cast of "Mi Abuela Magica": every character, enemy, boss, friend, prop and
story picture, onto the game's 640x360 pixel grid. See docs/DISENO.md, part 7.

    art/gen/cast/*.png        what the generator returned (pose sheets on magenta)
    art/gen/cast/brush/*.png  the six kids with the giant paintbrush (2x2 grids)
    art/gen/story/*.png       16:9 story pictures
      -> art/cast/<key>.png + art/cast/cast.json
      -> art/gen/attack/<Kid>.png -> art/pixel/  (runs tools/pixelize.py itself)
      -> art/story/<name>.png

Same rules as the rest of the art: area-downsample to the exact size on screen,
hard edges, one fixed palette per sprite and a 1px dark outline, so nothing looks
"higher resolution" than its neighbour. Simple things (props, the paper plane,
the paper-clip fish...) are drawn here in code, big and flat, and go through the
very same downsample.

Frames sit bottom-centre in one shared cell (origin 0.5, 1) and face right.

Usage:
    python tools/build_cast.py                 # everything there is a source for
    python tools/build_cast.py props manchita  # only some parts or keys
"""

from __future__ import annotations

import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_gen_art as gen                                     # noqa: E402
from build_gen_art import OUTLINE, ST8, find_figures  # noqa: E402
import pixelize                                                # noqa: E402
from pixelize import downsample, finish, make_palette            # noqa: E402
from process_art import estimate_background, key_image           # noqa: E402

SRC = 'art/gen/cast'
OUT = 'art/cast'
STORY_SRC = 'art/gen/story'
STORY_OUT = 'art/story'


# --- the kids and the giant paintbrush -------------------------------------------

# Each kid paints with their own colour (js/hero-fx.js): the generator drew every
# brush dipped in turquoise, the paint is re-tinted here, keeping its shading.
PAINT = {
    'Baltazar': (255, 140, 40), 'Francisco': (70, 205, 80), 'Jo': (255, 105, 175),
    'Olimpia': (155, 95, 255), 'Pedro': (45, 140, 255), 'Sara': (255, 70, 75),
}


def tint_paint(rgba, color):
    """Re-tint the turquoise paint. Luminance is kept as a light-dark ramp around
    the new colour, so highlights and shaded edges survive."""
    f = rgba[..., :3].astype(np.float64)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    paint = (rgba[..., 3] > 0) & (np.minimum(g, b) - r > 38) & (g > b * 0.80)
    # The paint is one blob per brush; blue jeans or stripes that slip through the
    # colour test are far smaller in green than this.
    lab, n = ndimage.label(ndimage.binary_dilation(paint, ST8, iterations=3))
    if not n:
        return rgba
    sizes = np.bincount(lab[paint], minlength=n + 1); sizes[0] = 0
    paint &= sizes[lab] > 0.12 * sizes.max()
    lum = np.clip((0.35 * r + 0.45 * g + 0.2 * b) / 158.0, 0, 1.45)[..., None]
    c = np.array(color, np.float64)
    out = np.where(lum <= 1, c * (0.25 + 0.75 * lum), c + (255 - c) * (lum - 1) * 1.5)
    res = rgba.copy()
    res[paint, :3] = np.clip(out, 0, 255).astype(np.uint8)[paint]
    return res


# The generator gave the baby's wind-up a second brush head growing out of his
# forehead: this polygon (source pixels) is painted back to background.
ERASE = {'Baltazar': [(1600, 194), (1621, 214), (1648, 245), (1652, 277), (1667, 277), (1690, 292),
                      (1710, 327), (1721, 348), (1767, 335), (1817, 310), (1942, 252), (1942, 185),
                      (1900, 60), (1690, 60), (1590, 170)]}


def strip_glow(rgba):
    """Some brushes came with a pale blue glow outside the dark outline; at game
    size it reads as a second, dirty outline. Peel it off from the outside in."""
    f = rgba[..., :3].astype(int)
    halo = (rgba[..., 3] > 0) & (f[..., 2] > 120) & (f[..., 2] - f[..., 1] > 14) & (f[..., 2] - f[..., 0] > 10)
    out = rgba[..., 3] == 0
    for _ in range(40):
        peel = halo & ~out & ndimage.binary_dilation(out, ST8)
        if not peel.any():
            break
        out |= peel
    res = rgba.copy()
    res[out] = 0
    return res


def with_accents(base_frames, frames, ncol, extra, far=22):
    """A palette from 'base_frames' plus 'extra' slots for the colours it misses.
    Median cut spends its slots on area, so a few bright pixels that matter (the
    paint on a brush, the stars on a hat) would come out grey without this."""
    base = make_palette(base_frames, ncol)
    cols = np.array(base.getpalette()[:ncol * 3]).reshape(-1, 3)
    pix = np.concatenate([rgb[m] for rgb, m in frames], 0).astype(int)
    miss = np.sqrt(((pix[:, None] - cols[None]) ** 2).sum(-1)).min(1) > far
    if not extra or miss.sum() < 4:
        return base
    img = Image.fromarray(pix[miss].reshape(1, -1, 3).astype(np.uint8), 'RGB')
    more = img.quantize(colors=extra, method=Image.Quantize.MAXCOVERAGE, kmeans=4)
    n = len(more.getcolors())
    pal = Image.new('P', (1, 1))
    pal.putpalette(list(cols.ravel()) + more.getpalette()[:n * 3])
    return pal


def kids_palette(frames, ncol):
    """For pixelize.py: the kid's own colours from idle/run/jump, so those sheets
    keep their look, plus a few for the brush."""
    if len(frames) < 8:                       # a portrait: no brush in it
        return make_palette(frames, ncol)
    return with_accents(frames[:-4], frames[-4:], ncol, 14)


def build_kids():
    gen.SLASH_SRC = f'{SRC}/brush'
    p = f'{SRC}/brush/baltazar.png'
    if os.path.exists(p):
        im = Image.open(p).convert('RGB')
        ImageDraw.Draw(im).polygon(ERASE['Baltazar'], fill=(255, 0, 255))
        im.save(p)
    for c in gen.SLASH_CHARS:
        if not os.path.exists(f'{SRC}/brush/{c.lower()}.png'):
            continue
        gen.build_slash(c)
        p = f'{gen.ATTACK_OUT}/{c}.png'
        a = np.asarray(Image.open(p).convert('RGBA'))
        Image.fromarray(tint_paint(strip_glow(a), PAINT[c]), 'RGBA').save(p)
    pixelize.make_palette = kids_palette
    pixelize.main()
    build_julieta()                           # pixelize.py rewrote the manifest without her


# --- generated pose sheets --------------------------------------------------------

def crop_alpha(rgba, m):
    ys, xs = np.where(m)
    c = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
    c[~m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]] = 0
    return c


def flood_key(a, tol=90, inner=48):
    """Background = magenta reachable from the border, plus flat magenta islands
    (between an arm and the body). Unlike key_image it never eats crimson, pink or
    violet that the outline encloses."""
    bg = estimate_background(a)
    dist = np.linalg.norm(a - bg, axis=2)
    lab, _ = ndimage.label(dist < tol, structure=ST8)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    out = np.isin(lab, list(edge))
    lab, n = ndimage.label(dist < inner)
    if n:
        big = np.bincount(lab.ravel()) >= 40
        big[0] = False
        out |= ndimage.binary_dilation(big[lab], ST8) & (dist < tol * 1.6)
    # Anti-aliased edge pixels still carry magenta: drop the outermost ones.
    edge = ndimage.binary_dilation(out, ST8, iterations=2) & ~out
    spill = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    return ~(out | (edge & (spill > 60)))


def load_sheet(name, key):
    a = np.asarray(Image.open(f'{SRC}/{name}').convert('RGB')).astype(np.float64)
    if key == 'flood':
        rgb, alpha = a, flood_key(a).astype(np.float64)
    else:
        rgb, alpha, _ = key_image(a, estimate_background(a))
    rgba = np.concatenate([rgb, alpha[..., None] * 255], -1)
    return np.clip(rgba, 0, 255).astype(np.uint8), alpha


def grid_figures(alpha, cols, rows):
    """Figures by grid cell: every shape belongs to the cell its centre is in.
    For poses made of several loose pieces (steam, shavings, a stray star)."""
    lab, n = ndimage.label(alpha >= 0.5, structure=ST8)
    sizes = np.bincount(lab.ravel()); sizes[0] = 0
    owner = np.zeros_like(lab)
    H, W = alpha.shape
    for k, c in enumerate(ndimage.center_of_mass(lab > 0, lab, range(1, n + 1)), 1):
        if sizes[k] >= 60:
            owner[lab == k] = int(c[0] * rows / H) * cols + int(c[1] * cols / W) + 1
    return owner, list(range(1, cols * rows + 1))


def feet_x(px):
    """Centre of what touches the floor, in pixels from the left edge."""
    ys, xs = np.where(px[..., 3] > 0)
    y1 = ys.max()
    band = xs[ys >= y1 - max(2, int((y1 - ys.min()) * 0.08))]
    return (band.min() + band.max()) / 2


def assemble(frames, lift=None, anchor='box', dx=None, pad=1, cell_size=None):
    """Trimmed RGBA frames -> one strip, bottom-centre in a shared cell."""
    lift, dx = lift or {}, dx or {}
    trimmed = []
    for px in frames:
        ys, xs = np.where(px[..., 3] > 0)
        trimmed.append(px[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    cen = []
    for i, t in enumerate(trimmed):
        mode = anchor[i] if isinstance(anchor, (list, tuple)) else anchor
        c = feet_x(t) if mode == 'feet' else (t.shape[1] - 1) / 2
        cen.append(c + dx.get(i, 0))
    half = max(max(c, t.shape[1] - 1 - c) for c, t in zip(cen, trimmed))
    cw = int(math.ceil(half + pad)) * 2
    ch = max(t.shape[0] + lift.get(i, 0) for i, t in enumerate(trimmed)) + pad
    if cell_size:
        cw, ch = cell_size
    cells = []
    for i, (t, c) in enumerate(zip(trimmed, cen)):
        cell = np.zeros((ch, cw, 4), np.uint8)
        if cell_size:                          # a portrait: cut it at the frame
            t = t[:ch, max(0, (t.shape[1] - cw) // 2):][:, :cw]
        h, w = t.shape[:2]
        ox = min(max(0, int(round(cw / 2 - 0.5 - c))), cw - w)
        oy = ch - h - lift.get(i, 0)
        cell[oy:oy + h, ox:ox + w] = t
        cells.append(cell)
    return cells


def assemble_pivot(frames, pivots, pad=1):
    """Same, but one point of the body (a screw, a shoulder) stays put in every
    frame: for things that flap or lunge. 'pivots' are pixels in each frame."""
    L = max(p[0] for p in pivots); R = max(f.shape[1] - 1 - p[0] for f, p in zip(frames, pivots))
    T = max(p[1] for p in pivots); B = max(f.shape[0] - 1 - p[1] for f, p in zip(frames, pivots))
    half = max(L, R) + pad
    cells = []
    for f, (px, py) in zip(frames, pivots):
        cell = np.zeros((T + B + 1 + pad, half * 2, 4), np.uint8)
        y, x = T + pad - py, half - px
        cell[y:y + f.shape[0], x:x + f.shape[1]] = f
        cells.append(cell)
    return cells


def margin(im, f):
    """Room around a tight crop, so the outline is not cut off at its extremes.
    Returns the image and how much was added on each side."""
    m = int(math.ceil(2 / f))
    out = Image.new('RGBA', (im.width + 2 * m, im.height + 2 * m), (0, 0, 0, 0))
    out.paste(im, (m, m))
    return out, m


def drop_specks(rgb, mask, n):
    lab, cnt = ndimage.label(mask, structure=ST8)
    if cnt:
        sz = np.bincount(lab.ravel()); sz[0] = 0
        mask = mask & (sz[lab] >= n)
    return rgb, mask


def breathe(px, at=0.72):
    """The same drawing one pixel shorter (a row gone at the dress): it breathes."""
    y = int(px.shape[0] * at)
    return np.concatenate([px[:y], px[y + 1:]], 0)


def shear(im, k):
    """Lean a figure: its top moves k of its height sideways, its feet stay."""
    w, h = im.size
    m = int(abs(k) * h) + 1
    out = Image.new('RGBA', (w + 2 * m, h), (0, 0, 0, 0))
    out.paste(im, (m, 0))
    return out.transform(out.size, Image.Transform.AFFINE, (1, k, -k * h, 0, 1, 0), Image.Resampling.NEAREST)


def stamp(px, x, y, rows, colors):
    """Draw a little character map onto a sprite; '.' leaves what is there."""
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch != '.' and 0 <= y + j < px.shape[0] and 0 <= x + i < px.shape[1]:
                px[y + j, x + i] = (*colors[ch], 255)


# Eyes a few pixels wide turn to mush in any downsample, and the eyes are the
# character: these are put back by hand, one glyph per eye (near, far).
EYES = {
    'glasses': (['WBW', 'WKW', 'WBW'], ['WBW', 'WKW', 'WBW']),
    'grumpy': (['OOO.', 'WWOO', 'WWKK', 'WWKK'], ['.OO', 'OWW', 'WKK', 'WKK']),
    'dizzy': (['WKW', 'KWK', 'WKW'], ['WKW', 'KWK', 'WKW']),
    'cat': (['YYKW', 'YYKK', 'YYKK'], ['YKW', 'YKK', 'YKK']),
    'squirrel': (['KWK', 'KKK', 'KKK'], ['KW', 'KK', 'KK']),
    'leafy': (['WK', 'WK', 'KK'], ['WK', 'WK', 'KK']),
}
EYE_COLORS = {'O': OUTLINE, 'K': (22, 20, 40), 'W': (255, 255, 255), 'B': (44, 132, 220), 'Y': (255, 200, 64)}

MANCHITA = {'O': OUTLINE, 'F': (36, 56, 128), 'D': (26, 38, 92), 'L': (92, 134, 232), 'W': (255, 255, 255),
            'R': (232, 84, 96), 'B': (86, 126, 220)}
FOOT = ['..OOOO..', '.OFLLFO.', 'OFFFFFFO', 'ODDDDDDO', '.OOOOOO.']


def manchita_walk(frames):
    """The generator drew the four steps all alike. Keep its body, bob it, and
    give it real steps with drawn feet; plus a mouth you can see on the navy."""
    out = []
    for i, px in enumerate(frames):
        if i < 4:
            px = frames[0]
            ys, xs = np.where(px[..., 3] > 0)
            body = px[ys.min():ys.max() - 4, xs.min():xs.max() + 1]       # without its feet
            h, w = body.shape[:2]
            up = i % 2                                                    # passing step: taller
            px = np.zeros((h + 3 + up, w + 6, 4), np.uint8)
            c, H = (w + 6) // 2 - 4, px.shape[0]
            # (x of the foot, raised): the back one first, the body over both.
            for x, rise in {0: ((c + 6, 1), (c - 7, 0)), 1: ((c - 1, 2), (c + 1, 0)),
                            2: ((c - 7, 1), (c + 6, 0)), 3: ((c + 1, 2), (c - 1, 0))}[i]:
                stamp(px, x, H - 5 - rise, FOOT, MANCHITA)
            sel = body[..., 3] > 0
            px[:h, 3:3 + w][sel] = body[sel]
        px = px.copy()
        ys, xs = np.where((px[..., 3] > 0) & (px[..., :3].min(-1) > 200))
        px[ys, xs, :3] = 255
        x, y = int(round(xs.mean())) + 1, int(ys.max()) + 3
        if i == 4:
            stamp(px, x - 1, y - 1, ['OO', 'RR'], MANCHITA)
        elif i == 5:
            stamp(px, x - 3, y - 1, ['OOOOO', 'OWWRO', '.ORO.'], MANCHITA)
        else:
            stamp(px, x - 3, y - 1, ['O...O', 'OWRRO', '.OOO.'], MANCHITA)
        out.append(px)
    return out


def white_eyes(frames):
    """Eyes painted on tinted glass come out mint: make them properly white."""
    for px in frames:
        f = px[..., :3].astype(int)
        px[(px[..., 3] > 0) & (f.min(-1) > 135) & (f[..., 1] - f[..., 0] < 60), :3] = 255
    return frames


def crayon(rgba, alpha):
    """Borron came back as black loops over see-through paper, stained by the
    magenta. Redraw him as what he is: heavy black crayon. Red tells ink from
    paper (magenta and paper are both red, ink is not); the eyes stay white."""
    f = rgba[..., :3].astype(np.float64)
    ink = np.clip(1.15 * (1 - f[..., 0] / 255.0), 0, 1)
    white = (f[..., :3].min(-1) > 236) & (alpha > 0)
    lab, n = ndimage.label(white, structure=ST8)
    size = np.bincount(lab.ravel(), minlength=n + 1); size[0] = 0
    eyes = ndimage.binary_closing(size[lab] > 900, ST8, iterations=12)
    paper, black = np.array([98.0, 94.0, 116.0]), np.array([16.0, 12.0, 24.0])
    out = paper + (black - paper) * ink[..., None]
    white_eye = 255.0 + (black - 255.0) * ink[..., None]
    out = np.where(eyes[..., None], white_eye, out)
    res = rgba.copy()
    res[..., :3] = np.clip(out, 0, 255).astype(np.uint8)
    return res, alpha


def no_ground(rgba, alpha):
    """Erase the ruled floor line the generator put under each pose."""
    alpha = alpha.copy()
    run = 480
    solid = (alpha >= 0.5).astype(int)
    full = ndimage.uniform_filter1d(solid * 1.0, run, axis=1) > 0.995
    dark = rgba[..., :3].max(-1) < 60
    line = ndimage.binary_dilation(full, np.ones((1, run + 1), bool)) & (ndimage.uniform_filter1d(dark * 1.0, 60, axis=1) > 0.5)
    for y in np.where(line.any(1))[0]:
        alpha[y, line[y]] = 0
    lab, n = ndimage.label(alpha >= 0.5, structure=ST8)          # crumbs of the line
    size = np.bincount(lab.ravel(), minlength=n + 1)
    alpha[(size[lab] < 4000)] = 0
    rgba = rgba.copy()
    rgba[alpha == 0] = 0
    return rgba, alpha


def no_bubble(rgba, alpha):
    (x0, y0), (x1, y1) = (1503, 1020), (1754, 1286)
    alpha = alpha.copy()
    alpha[y0:y1, x0:x1] = 0
    rgba = rgba.copy()
    rgba[alpha == 0] = 0
    return rgba, alpha


def build_sheet(name, cfg):
    p = f'{SRC}/{cfg["src"]}'
    if not os.path.exists(p):
        return None
    cols, rows = cfg.get('grid', (3, 2))
    n = cols * rows
    rgba, alpha = load_sheet(cfg['src'], cfg.get('key'))
    if cfg.get('fix'):
        rgba, alpha = cfg['fix'](rgba, alpha)
    if cfg.get('by') == 'cell':
        owner, ids = grid_figures(alpha, cols, rows)
    else:
        owner, ids = find_figures(alpha, n, by_x=rows == 1, min_ratio=cfg.get('min_ratio', 0.2))
    crops, corner = [], []
    for k in ids:
        m = ndimage.binary_dilation(owner == k, ST8, iterations=2) & (alpha > 0)
        ys, xs = np.where(m)
        corner.append((xs.min(), ys.min()))
        crops.append(Image.fromarray(crop_alpha(rgba, m), 'RGBA'))
    if cfg.get('main_only'):                                     # no loose ink, no crumbs
        crops = [pixelize.keep_main_body(c) for c in crops]
    order = list(cfg.get('order', range(n)))
    crops, corner = [crops[i] for i in order], [corner[i] for i in order]
    ref = cfg.get('ref', range(min(4, len(crops))))
    f = (cfg['height'] - 2) / float(np.median([crops[i].height for i in ref]))
    per = cfg.get('scale', {})
    crops = [shear(c, cfg['shear'][i]) if i in cfg.get('shear', {}) else c for i, c in enumerate(crops)]
    crops, pads = zip(*(margin(c, f * per.get(i, 1)) for i, c in enumerate(crops)))
    raw = [downsample(c, f * per.get(i, 1)) for i, c in enumerate(crops)]
    raw = [drop_specks(r, m, cfg.get('speck', 6)) for r, m in raw]
    pal = with_accents(raw, raw, cfg['colors'], cfg.get('accents', 6))
    done = [finish(r, m, pal, OUTLINE) for r, m in raw]
    for i, spots in enumerate(cfg.get('eyes', [])):
        kind = cfg['eye'][i] if isinstance(cfg['eye'], (list, tuple)) else cfg['eye']
        for (ex, ey), glyph in zip(spots, EYES[kind]):
            k, (x0, y0) = f * per.get(i, 1), corner[i]
            stamp(done[i], int(round((ex - x0 + pads[i]) * k - len(glyph[0]) / 2)),
                  int(round((ey - y0 + pads[i]) * k - len(glyph) / 2)), glyph, EYE_COLORS)
    for i in cfg.get('breathe', []):
        done[i] = breathe(done[i])
    if cfg.get('post'):
        done = cfg['post'](done)
    if 'pivot' in cfg:
        at = [(int(round((px - x0 + m) * f)), int(round((py - y0 + m) * f)))
              for (px, py), (x0, y0), m in zip(cfg['pivot'], corner, pads)]
        return save_strip(name, assemble_pivot(done, at), cfg, 'generated')
    return save_strip(name, assemble(done, cfg.get('lift'), cfg.get('anchor', 'box'), cfg.get('dx'),
                                     cell_size=cfg.get('cell')),
                      cfg, 'generated')


def save_strip(name, cells, cfg, source):
    ch, cw = cells[0].shape[:2]
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(np.concatenate(cells, 1), 'RGBA').save(f'{OUT}/{name}.png')
    meta = {'file': f'{name}.png', 'frame': [cw, ch], 'frames': len(cells),
            'anims': cfg.get('anims', {}), 'fps': cfg.get('fps', {})}
    meta.update(cfg.get('poses', {}))
    if 'body' in cfg:
        meta['body'] = cfg['body']
    meta.update(cfg.get('extra', {}))
    meta['source'] = source
    print(f'  {name}: {len(cells)} frames {cw}x{ch}')
    return meta


SHEETS = {
    # The generator drew eight poses in a 4x2 grid; 'order' picks the six of the
    # contract. Breathing (frame 1) is made in code: see breathe().
    'abuela': dict(src='abuela_sheet.png', grid=(4, 2), key='flood', order=[0, 0, 2, 4, 6, 7], height=72, colors=30, accents=10,
                   anchor='feet', breathe=[1], eye='glasses',
                   eyes=[[(338, 289), (420, 289)], [(338, 289), (420, 289)], [(1589, 289), (1669, 289)], [(342, 1120), (425, 1120)], [(1556, 1118), (1638, 1118)], [(2238, 1122), (2315, 1122)]],
                   anims={'idle': [0, 1], 'wave': [2, 3]},
                   fps={'idle': 2, 'wave': 5}, poses={'magic': 4, 'worried': 5}, body=[24, 60]),
    'manchita': dict(src='manchita.png', height=30, colors=14, accents=5, key='flood', lift={5: 6}, post=manchita_walk,
                     anims={'walk': [0, 3]}, fps={'walk': 8}, poses={'crouch': 4, 'jump': 5}, body=[18, 22]),
    'sacapuntin': dict(src='sacapuntin.png', height=34, colors=20, accents=6, key='flood',
                       eye=['grumpy'] * 5 + ['dizzy'],
                       eyes=[[(596, 516), (731, 482)], [(1384, 407), (1520, 360)], [(2191, 513), (2331, 484)], [(600, 1271), (738, 1233)], [(1336, 1073), (1458, 1018)], [(2169, 1362), (2302, 1340)]],
                       anims={'walk': [0, 3]}, fps={'walk': 10}, poses={'warn': 4, 'dizzy': 5}, body=[28, 24]),
    'goma': dict(src='goma.png', height=46, colors=18, accents=6, key='flood', shear={0: 0.05, 2: -0.05},
                 breathe=[1, 3], anims={'walk': [0, 3]}, fps={'walk': 5}, poses={'hit': 4, 'sleep': 5}, body=[34, 38]),
    'tintero': dict(src='tintero.png', grid=(3, 1), height=44, ref=[0], post=white_eyes, colors=20, accents=6, key='flood',
                    anchor='feet', poses={'idle': 0, 'charge': 1, 'fire': 2}, body=[24, 24]),
    'boss_sacapuntas': dict(src='boss_sacapuntas.png', height=124, ref=[0], colors=24, accents=8, key='flood',
                            anchor='feet', shear={2: -0.06, 3: 0.12, 4: 0.04}, breathe=[1],
                            anims={'idle': [0, 1]}, fps={'idle': 2},
                            poses={'warn': 2, 'attack': 3, 'dizzy': 4, 'beaten': 5}, body=[76, 108]),
    'boss_tijera': dict(src='boss_tijera.png', height=122, ref=[0], colors=24, accents=10, key='flood',
                        pivot=[(458, 507), (1313, 507), (2131, 507), (469, 1242), (1391, 1264), (2151, 1264)],
                        anims={'idle': [0, 1]}, fps={'idle': 5},
                        poses={'warn': 2, 'attack': 3, 'dizzy': 4, 'beaten': 5}, body=[64, 60]),
    'boss_borron': dict(src='boss_borron.png', height=132, ref=[0], colors=14, accents=4, key='flood', fix=crayon,
                        anchor='feet', speck=10, anims={'idle': [0, 1]}, fps={'idle': 2},
                        poses={'warn': 2, 'attack': 3, 'dizzy': 4, 'beaten': 5}, body=[62, 110]),
    'borroncito': dict(src='borroncito.png', grid=(2, 1), height=38, ref=[0], colors=20, accents=8, key='flood',
                       anims={'idle': [0, 1]}, fps={'idle': 2}, poses={'stand': 0, 'hop': 1}, lift={1: 4}, body=[24, 30]),
    # friends: walk 0-3, help 4, air 5
    'brote': dict(src='brote.png', height=34, colors=20, accents=8, key='flood', lift={5: 5}, eye='leafy',
                  eyes=[[(591, 329), (696, 322)], [(1407, 331), (1511, 322)], [(2229, 329), (2331, 320)], [(587, 1236), (693, 1220)], [(1400, 1347), (1509, 1340)], [(2216, 1176), (2320, 1164)]],
                  anims={'walk': [0, 3]}, fps={'walk': 9}, poses={'help': 4, 'air': 5}, body=[24, 20]),
    'bolita': dict(src='bolita.png', height=28, colors=20, accents=6, key='flood', lift={5: 5}, 
                  anims={'walk': [0, 3]}, fps={'walk': 10}, poses={'help': 4, 'air': 5}, body=[24, 20]),
    'cucurucho': dict(src='cucurucho.png', height=36, colors=20, accents=6, key='flood', lift={5: 5}, 
                  anims={'walk': [0, 3]}, fps={'walk': 8}, poses={'help': 4, 'air': 5}, body=[20, 28]),
    # The third drawing grew a mermaid tail: swim with the other three. Every frame
    # hangs from the eye, and the bubble is left for the game to blow.
    'burbuja': dict(src='burbuja.png', height=36, colors=20, accents=6, key='flood', fix=no_bubble,
                    order=[0, 1, 3, 1, 4, 5], ref=[0], pivot=[(483, 320), (1331, 320), (463, 1117), (1331, 320), (1280, 1100), (2189, 1120)],
                    anims={'walk': [0, 3], 'swim': [0, 3]}, fps={'walk': 5, 'swim': 5},
                    poses={'help': 4, 'air': 5}, body=[18, 28]),
    'bemol': dict(src='bemol.png', height=33, fix=no_ground, eye='cat',
                  eyes=[[(523, 366), (660, 360)], [(1366, 366), (1503, 360)], [(2217, 366), (2357, 360)], [(543, 1223), (680, 1220)], [(1366, 1400), (1497, 1397)]],
                  colors=20, accents=6, key='flood', lift={5: 5}, 
                  anims={'walk': [0, 3]}, fps={'walk': 9}, poses={'help': 4, 'air': 5}, body=[24, 20]),
    'chispa': dict(src='chispa.png', height=36, eye='squirrel',
                  eyes=[[(520, 331), (629, 317)], [(1371, 331), (1486, 317)], [(2186, 331), (2297, 317)], [(560, 1180), (669, 1169)]],
                  colors=20, accents=6, key='flood', lift={5: 5}, 
                  anims={'walk': [0, 3]}, fps={'walk': 9}, poses={'help': 4, 'air': 5}, body=[24, 20]),
    'boss_pulpo': dict(src='boss_pulpo.png', height=122, ref=[0], colors=22, accents=8, key='flood', main_only=True,
                       anchor='feet', anims={'idle': [0, 1]}, fps={'idle': 2},
                       poses={'warn': 2, 'attack': 3, 'dizzy': 4, 'beaten': 5}, body=[72, 104]),
    'abuela_face': dict(src='abuela_face.png', grid=(2, 2), key='flood', by='cell', height=65, colors=30, accents=10,
                        cell=(64, 64), poses={'happy': 0, 'proud': 1, 'worried': 2, 'magic': 3}),
}


# --- drawn in code ----------------------------------------------------------------
#
# Shapes are drawn 8x bigger in flat colours, in final-pixel coordinates, and go
# through the same downsample + palette + outline as the generated art.

SS = 8
INK = (24, 34, 84)
PAPER, PAPER_SH, PAPER_DK = (250, 248, 240), (206, 214, 230), (150, 164, 196)


class Pad:
    """A canvas in final pixels: Pad(34, 20).poly([(x, y), ...], color)."""

    def __init__(self, w, h):
        self.im = Image.new('RGBA', (w * SS, h * SS), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)

    @staticmethod
    def pt(p):
        return [(x * SS, y * SS) for x, y in p]

    def poly(self, p, c):
        self.d.polygon(self.pt(p), fill=c)
        return self

    def oval(self, cx, cy, rx, ry, c):
        self.d.ellipse([(cx - rx) * SS, (cy - ry) * SS, (cx + rx) * SS, (cy + ry) * SS], fill=c)
        return self

    def line(self, p, c, w=1.0):
        q = self.pt(p)
        self.d.line(q, fill=c, width=max(1, int(w * SS)), joint='curve')
        r = w * SS / 2 - 0.5
        for x, y in q:                                  # round caps and joints
            self.d.ellipse([x - r, y - r, x + r, y + r], fill=c)
        return self

    def rect(self, x0, y0, x1, y1, c):
        self.d.rectangle([x0 * SS, y0 * SS, x1 * SS - 1, y1 * SS - 1], fill=c)
        return self

    def curve(self, p, c, w=1.0, n=40):
        """A smooth line through the points (Catmull-Rom)."""
        q = [p[0]] + list(p) + [p[-1]]
        out = []
        for i in range(1, len(q) - 2):
            for t in np.linspace(0, 1, n // (len(q) - 3) + 2):
                a, b, c0, d0 = (np.array(v, float) for v in q[i - 1:i + 3])
                out.append(tuple(0.5 * (2 * b + (c0 - a) * t + (2 * a - 5 * b + 4 * c0 - d0) * t * t
                                        + (3 * b - a - 3 * c0 + d0) * t ** 3)))
        return self.line(out, c, w)

    def eye(self, x, y, r=2.0, look=(0.7, 0.1), white=(255, 255, 255)):
        self.oval(x, y, r, r * 1.1, white)
        self.oval(x + look[0], y + look[1], r * 0.52, r * 0.62, OUTLINE)
        return self


def shrink(im):
    """Exact SSxSS box average. (pixelize.downsample brightens half-covered edge
    pixels; harmless under the dark line of generated art, visible on flat shapes.)"""
    a = np.asarray(im).astype(np.float64)
    h, w = a.shape[0] // SS, a.shape[1] // SS
    a = a[:h * SS, :w * SS].reshape(h, SS, w, SS, 4)
    al = a[..., 3:4] / 255.0
    A = al.mean((1, 3))
    rgb = (a[..., :3] * al).mean((1, 3)) / np.maximum(A, 1e-6)
    return np.clip(np.round(rgb), 0, 255).astype(np.uint8), A[..., 0] >= 0.45


def ink_frames(pads, ncol=14, outline=True):
    raw = [shrink(p.im) for p in pads]
    pal = with_accents(raw, raw, ncol, 6)
    out = []
    for r, m in raw:
        if outline:
            out.append(finish(r, m, pal, OUTLINE))
        else:
            q = np.asarray(Image.fromarray(r, 'RGB').quantize(palette=pal, dither=Image.Dither.NONE).convert('RGB'))
            px = np.zeros((*m.shape, 4), np.uint8)
            px[m, :3] = q[m]; px[m, 3] = 255
            out.append(px)
    return same_cell(out)


def same_cell(frames):
    """Crop every frame to one shared box (keeps where each was drawn)."""
    a = np.max([f[..., 3] for f in frames], 0)
    ys, xs = np.where(a > 0)
    return [f[ys.min():ys.max() + 1, xs.min():xs.max() + 1] for f in frames]


def draw_avion():
    """A folded paper plane with a cheeky face; the wing flutters."""
    pads = []
    for up in (0, 1):
        p = Pad(44, 28)
        w = -2.5 * up
        p.poly([(9, 15), (40, 13), (13, 24 - up)], PAPER_DK)                 # far fold
        p.poly([(3, 9 + w), (41, 12.6), (12, 17)], PAPER)                    # near wing
        p.poly([(3, 9 + w), (12, 17), (9.5, 12.6 + w * 0.6)], PAPER_SH)       # turned-up tail
        p.poly([(12, 17), (41, 12.6), (15, 22)], PAPER_SH)                   # keel
        p.line([(12, 16.9), (41, 12.8)], PAPER_DK, 0.8)
        for k in (0.35, 0.6):                                                # ruled lines
            p.line([(6 + 9 * k, 9 + w + (17 - 9 - w) * k), (24 + 8 * k, 11.2 + 2.6 * k)], (150, 196, 236), 0.7)
        p.poly([(33, 11.4), (41, 12.7), (33, 14.0)], (236, 92, 74))          # crayon-red nose
        for ex, r in ((28.6, 3.0), (22.0, 3.6)):                             # frog eyes, over the wing
            p.oval(ex, 10.0, r + 0.6, r + 0.6, OUTLINE).oval(ex, 10.0, r, r, (255, 255, 255))
            p.rect(round(ex), 9, round(ex) + 2, 12, OUTLINE)
        p.curve([(23, 16.5), (26.5, 18.0), (31, 15.5)], OUTLINE, 1.1)         # grin
        pads.append(p)
    return ink_frames(pads, 14)


def draw_chinche():
    """A crab that is a red thumbtack upside down: do not step on the pin."""
    red, dark, lit = (226, 52, 58), (158, 28, 52), (255, 138, 120)
    steel, steel_d, steel_l = (170, 182, 204), (104, 116, 146), (236, 242, 250)
    pads = []
    for i in range(4):
        p = Pad(40, 34)
        s = [0, 1, 0, -1][i]
        bob = [0, -1, 0, -1][i]
        y = 24 + bob
        for side in (-1, 1):                                                 # six legs
            for k, dx in enumerate((6, 9.5, 13)):
                step = s * (1 if k % 2 else -1) * side
                kx = 20 + side * (dx + 1.5)
                p.line([(20 + side * (dx - 3), y + 1), (kx, y + 2 - k * 0.4),
                        (kx + side * 0.6 + step * 1.3, 31 - max(0, step) * 1.4)], dark, 1.5)
            ax, ay = 20 + side * 14.5, y - 7 - (s * side) * 1.2                # claws
            p.line([(20 + side * 9, y - 1), (20 + side * 13.5, y - 3), (ax, ay + 2)], dark, 1.8)
            p.oval(ax, ay, 3.0, 2.9, red)
            p.oval(ax - 0.7, ay + 0.6, 1.4, 1.2, lit)
            p.poly([(ax - 1.3, ay - 4), (ax + 1.3, ay - 4), (ax, ay - 0.4)], (0, 0, 0, 0))
        p.poly([(17.9, y - 5), (22.1, y - 5), (20.6, y - 20), (19.6, y - 20)], steel)  # the pin
        p.poly([(17.9, y - 5), (19.6, y - 5), (19.9, y - 20), (19.6, y - 20)], steel_l)
        p.poly([(21.1, y - 5), (22.1, y - 5), (20.6, y - 19)], steel_d)
        p.oval(20, y - 1, 11.5, 6.4, dark)                                    # plastic head
        p.oval(20, y - 2, 11, 5.6, red)
        p.oval(20, y - 5.2, 5.2, 1.9, dark)
        p.oval(20, y - 5.8, 4.4, 1.5, red)
        p.oval(13.2, y - 4, 2.2, 1.1, lit)
        p.eye(17.6, y - 1.2, 2.5, (0.8, 0.3)).eye(23.8, y - 1.2, 2.5, (0.8, 0.3))
        p.line([(15.2, y - 4.6), (19.0, y - 3.4)], OUTLINE, 1.1)
        p.line([(26.4, y - 4.6), (22.4, y - 3.4)], OUTLINE, 1.1)
        p.line([(18.8, y + 2.9), (22.8, y + 2.9)], OUTLINE, 0.9)
        pads.append(p)
    return ink_frames(pads, 16)


def draw_pezclip():
    """A fish bent out of one long orange paper clip, with paper fins."""
    wire, wire_d, wire_l = (255, 128, 40), (190, 70, 30), (255, 214, 130)
    pads = []
    for i in range(4):
        p = Pad(46, 30)
        s = [0, 1, 0, -1][i]
        yt = 15 + s * 1.6                                                    # tail flap
        p.poly([(12, 15), (3, 7.5 + s * 2.2), (6.6, yt), (3, 22.5 + s * 2.2)], PAPER)
        p.poly([(12, 15), (6.6, yt), (3, 22.5 + s * 2.2)], PAPER_SH)
        p.line([(9, 13), (5, 10 + s * 2)], (120, 180, 232), 0.8)
        p.line([(9, 17), (5, 20 + s * 2)], (120, 180, 232), 0.8)
        p.poly([(19, 8), (17 - s * 0.6, 1.5), (29, 6.5)], PAPER)               # back fin
        p.line([(20.5, 6.5), (20 - s * 0.5, 3.6)], (120, 180, 232), 0.8)
        p.oval(25, 15, 13.2, 8.0, (74, 168, 214))                            # see-through belly
        p.oval(26, 13, 11, 5.6, (120, 206, 236))
        def clip(c, w, oy=0.0):
            p.curve([(11, 18 + oy), (17, 21.8 + oy), (27, 23 + oy), (36.5, 19 + oy), (39.3, 15 + oy),
                     (36, 10.4 + oy), (27, 7 + oy), (18, 8.2 + oy), (11.5, 13.4 + oy)], c, w, 90)
            p.curve([(11.5, 13.4 + oy), (14.5, 18 + oy), (22, 19.3 + oy), (29, 18 + oy)], c, w, 40)
        clip(wire_d, 3.0, 0.5)
        clip(wire, 2.3)
        clip(wire_l, 0.7, -0.7)
        p.poly([(20, 14), (14.5, 12.5 - s * 1.6), (15, 17.6 - s * 1.6)], PAPER)  # side fin
        p.eye(30.5, 13.2, 3.1, (1.0, 0.1))
        p.curve([(33.4, 18.2), (35, 17.4), (36.2, 18.2)], OUTLINE, 0.9)
        pads.append(p)
    return ink_frames(pads, 18)


def star_points(cx, cy, r, inner=0.52, turn=0.0, n=5):
    return [(cx + math.sin(math.pi * k / n + turn) * (r if k % 2 == 0 else r * inner),
             cy - math.cos(math.pi * k / n + turn) * (r if k % 2 == 0 else r * inner)) for k in range(2 * n)]


def draw_star():
    """The orange star off the grandmother's hat, awake: a bit crooked, and with
    round blue glasses like hers."""
    p = Pad(24, 24)
    pts = star_points(12, 12.6, 8.6, 0.56, 0.16)
    p.line(pts + pts[:1], (206, 92, 24), 2.4).poly(pts, (206, 92, 24))
    top = star_points(11.7, 12.0, 8.4, 0.56, 0.16)
    p.line(top + top[:1], (255, 150, 40), 1.6).poly(top, (255, 150, 40))
    p.poly(star_points(11.2, 11.2, 5.2, 0.56, 0.16), (255, 190, 78))
    px = ink_frames([p], 10)[0].copy()
    h, w = px.shape[:2]
    face = ['.BBB.BBB.', 'BWKWBWKWB', 'BWKWBWKWB', '.BBB.BBB.', 'R.......R', '..K...K..', '...KKK...']
    stamp(px, w // 2 - 5, h // 2 - 4, face,
          {'B': (38, 92, 190), 'W': (255, 255, 255), 'K': (74, 26, 30), 'R': (240, 92, 70)})
    return [px]


def draw_drop():
    """White paint drop: the game tints it, so shading is all in greys."""
    p = Pad(11, 13)
    p.poly([(5.5, 1.0), (8.6, 6.4), (2.4, 6.4)], (206, 206, 206)).oval(5.5, 7.8, 3.5, 3.4, (206, 206, 206))
    p.poly([(5.3, 1.6), (7.6, 6.4), (2.6, 6.4)], (244, 244, 244)).oval(5.0, 7.3, 2.7, 2.7, (244, 244, 244))
    p.oval(4.2, 6.6, 0.9, 1.3, (255, 255, 255))
    p.oval(6.6, 9.8, 1.2, 0.7, (170, 170, 170))
    return ink_frames([p], 6)


def draw_brush():
    """The Great Brush on its own, bristles to the right."""
    p = Pad(34, 13)
    p.line([(2.4, 6.5), (15, 6.5)], (120, 66, 30), 2.8)
    p.line([(2.4, 6.0), (15, 6.0)], (176, 104, 48), 1.5)
    p.rect(14, 3.4, 20, 9.6, (214, 146, 28)).rect(14, 4.2, 20, 6.0, (255, 226, 110))
    p.rect(15.4, 3.4, 16.2, 9.6, (160, 96, 20))
    p.oval(22.6, 6.5, 4.4, 4.4, (226, 230, 238)).poly([(20, 3), (27, 3.2), (31.5, 5), (27, 10), (20, 10)], (246, 248, 252))
    p.poly([(25, 2.6), (32.4, 4.6), (29, 9.2), (25.2, 10.2), (26.4, 7.4), (24.4, 6.2)], (30, 200, 190))
    p.poly([(26.4, 3.6), (31.6, 4.8), (28, 6.6)], (150, 255, 236))
    return ink_frames([p], 14)


def draw_splat():
    """Three white paint splats, no outline (they are paint, and get tinted)."""
    pads = []
    for seed, lobes in ((3, 9), (11, 8), (24, 10)):
        rng = np.random.default_rng(seed)
        p = Pad(28, 28)
        for col, off, k in (((190, 190, 190), 0.7, 1.0), ((255, 255, 255), 0.0, 0.94)):
            rng = np.random.default_rng(seed)
            p.oval(14, 14 + off, 6.6 * k, 6.2 * k, col)
            for j in range(lobes):
                an = 2 * math.pi * (j + rng.uniform(-0.25, 0.25)) / lobes
                r = rng.uniform(6.6, 10.2)
                ex, ey = 14 + math.cos(an) * r, 14 + math.sin(an) * r * 0.95 + off
                p.line([(14, 14 + off), (ex, ey)], col, rng.uniform(2.6, 4.4) * k)
                rr = rng.uniform(1.5, 2.7) * k
                p.oval(ex, ey, rr, rr, col)
            for j in range(3):                                               # flung droplets
                an = rng.uniform(0, 2 * math.pi)
                p.oval(14 + math.cos(an) * 12.4, 14 + math.sin(an) * 12 + off, 1.1 * k, 1.1 * k, col)
        pads.append(p)
    return ink_frames(pads, 4, outline=False)


def draw_cracked():
    """A 2x2 block of tired cardboard and stone that Francisco and Pedro break."""
    n = 32
    rng = np.random.default_rng(5)
    base = np.zeros((n, n, 3), np.float64) + (198, 150, 96)
    y, x = np.mgrid[0:n, 0:n]
    base += (((y + (x // 3) * 0) % 4) < 1)[..., None] * -9.0                     # corrugated card
    base += rng.normal(0, 3.0, (n, n, 1))
    edge = np.minimum.reduce([x, y, n - 1 - x, n - 1 - y])
    lit = (edge == 1) & ((y == 1) | (x == 1))
    dim = (edge <= 2) & ((y >= n - 3) | (x >= n - 3)) & (edge >= 1)
    base[lit] = (240, 204, 146)
    base[dim] = (150, 104, 66)
    out = np.zeros((n, n, 4), np.uint8)
    out[..., :3] = np.clip(np.round(base / 10) * 10, 0, 255); out[..., 3] = 255
    im = Image.fromarray(out, 'RGBA')
    d = ImageDraw.Draw(im)
    cracks = [[(15, 1), (13, 6), (17, 10), (14, 15), (18, 20), (15, 25), (17, 30)],
              [(14, 15), (9, 13), (6, 16), (1, 14)], [(17, 10), (22, 8), (25, 11), (30, 9)],
              [(18, 20), (23, 21), (26, 26), (30, 27)], [(15, 25), (10, 26), (7, 30)]]
    for c in cracks:
        d.line([(a + 1, b + 1) for a, b in c], fill=(236, 198, 140, 255))
    for c in cracks:
        d.line(c, fill=(84, 48, 40, 255))
    d.line([(13, 6), (13, 7)], fill=(*OUTLINE, 255)); d.line([(14, 15), (15, 16)], fill=(*OUTLINE, 255))
    d.rectangle([0, 0, n - 1, n - 1], outline=(*OUTLINE, 255))
    for q in ((0, 0), (n - 1, 0), (0, n - 1), (n - 1, n - 1)):
        im.putpixel(q, (0, 0, 0, 0))
    return [np.asarray(im)]


def draw_sketch():
    """A platform somebody only drew: dashed pencil line on a ghost of paper."""
    w, h = 64, 20
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([1, 1, w - 2, h - 3], 5, fill=(250, 250, 255, 84))
    for x in range(8, w - 6, 9):                                             # hatching
        d.line([(x, h - 6), (x + 4, h - 11)], fill=(120, 126, 152, 150))
    ring = Image.new('L', (w, h), 0)
    ImageDraw.Draw(ring).rounded_rectangle([1, 1, w - 2, h - 3], 5, outline=255)
    pts = np.argwhere(np.asarray(ring) > 0)
    # Walk the outline by angle so the dashes keep an even length around corners.
    cx, cy = (w - 1) / 2, (h - 2) / 2
    per = {}
    for yy, xx in pts:
        if yy <= 3 or yy >= h - 5:
            t = xx if yy < cy else 2 * w + h - xx
        else:
            t = w + yy if xx > cx else 3 * w - 4 + (h - yy)
        per[(xx, yy)] = t
    for (xx, yy), t in per.items():
        if t % 6 < 4:
            im.putpixel((int(xx), int(yy)), (74, 80, 112, 255))
            if yy + 1 < h:
                below = im.getpixel((int(xx), int(yy) + 1))
                if below[3] < 255:
                    im.putpixel((int(xx), int(yy) + 1), (255, 255, 255, 190))
    return [np.asarray(im)]


def draw_spike():
    """Two sharp pencils, points up."""
    im = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    px = im.load()
    for k, (body, lit, dim) in enumerate((((236, 70, 66), (255, 140, 120), (168, 36, 58)),
                                          ((52, 132, 232), (128, 196, 255), (34, 80, 170)))):
        x0 = k * 8
        for y in range(16):
            half = min(3, max(0, (y - 1) // 3 + (0 if y < 2 else 0)))
            l, r = x0 + 3 - half, x0 + 4 + half
            for x in range(l, r + 1):
                u = x - x0
                if y < 5:
                    c = (58, 52, 74) if u != 3 else (120, 116, 148)            # graphite
                elif y < 11 + (1 if u in (1, 3, 5) else 0):
                    c = (244, 208, 150) if u < 4 else (206, 156, 100)          # wood
                else:
                    c = lit if u <= 2 else body if u <= 4 else dim
                if x in (l, r) and not (half == 0):
                    c = OUTLINE
                if half == 0:
                    c = OUTLINE if y == 0 else c
                px[x, y] = (*c, 255)
    return [np.asarray(im)]


def draw_arrow():
    """Three painted chevrons: this way, fast."""
    p = Pad(34, 16)
    for k, c in enumerate(((255, 120, 46), (255, 176, 40), (255, 226, 70))):
        x = 1.6 + k * 10
        p.poly([(x, 1.6), (x + 5, 1.6), (x + 11, 8), (x + 5, 14.4), (x, 14.4), (x + 5.4, 8)], c)
        p.line([(x + 1.2, 2.4), (x + 4.6, 2.4), (x + 9.4, 7.4)],
               tuple(int(v + (255 - v) * 0.55) for v in c), 1.0)
    return ink_frames([p], 10)


def draw_bubble():
    n = 24
    y, x = np.mgrid[0:n, 0:n]
    r = np.hypot(x - 11.5, y - 11.5)
    an = np.arctan2(y - 11.5, x - 11.5)
    out = np.zeros((n, n, 4), np.uint8)
    out[r <= 11.6] = (190, 236, 255, 46)
    ring = (r > 10.4) & (r <= 11.6)
    out[ring] = (140, 214, 255, 235)
    out[ring & (an > 0.2) & (an < 1.5)] = (255, 170, 220, 235)                  # rainbow sheen
    out[ring & (an > 1.5) & (an < 2.6)] = (180, 170, 255, 235)
    out[ring & (an < -2.0)] = (240, 252, 255, 255)
    inner = (r > 8.2) & (r <= 9.4)
    out[inner & (an > -2.75) & (an < -1.9)] = (255, 255, 255, 235)
    out[inner & (an > 0.5) & (an < 1.1)] = (255, 220, 240, 150)
    out[6:8, 6:8] = (255, 255, 255, 255)
    return [out]


def draw_ink():
    p = Pad(12, 12)
    p.oval(6, 6, 4.1, 4.1, INK).oval(5.4, 5.3, 2.8, 2.7, (48, 74, 160))
    p.oval(4.5, 4.4, 1.1, 0.9, (190, 226, 255))
    return ink_frames([p], 6)


# --- props cut out of one generated sheet -------------------------------------------

PROPS_SRC = 'props.png'


def prop_piece(rgba, alpha, seed):
    """The shape under a seed point (the sheet also came with a stray grandmother)."""
    lab, _ = ndimage.label(alpha >= 0.5, structure=ST8)
    m = ndimage.binary_dilation(lab == lab[seed[1], seed[0]], ST8, iterations=2) & (alpha > 0)
    ys, xs = np.where(m)
    return crop_alpha(rgba, m), (int(xs.min()), int(ys.min()))


def to_pixels(crops, f, colors, accents=8):
    raw = [drop_specks(*downsample(margin(Image.fromarray(c, 'RGBA'), f)[0], f), 6) for c in crops]
    pal = with_accents(raw, raw, colors, accents)
    return same_cell([finish(r, m, pal, OUTLINE) for r, m in raw])


def recolor(px, fn):
    out = px.copy()
    ink = (px[..., :3] == OUTLINE).all(-1)
    sel = (px[..., 3] > 0) & ~ink
    out[sel, :3] = np.clip(fn(px[sel, :3].astype(np.float64)), 0, 255).astype(np.uint8)
    return out


def build_hat(rgba, alpha):
    """Checkpoint: asleep (dusty, dim) and awake (bright, with a golden halo)."""
    crop, _ = prop_piece(rgba, alpha, (452, 610))
    px = to_pixels([crop], 32 / crop.shape[1], 16)[0]
    lum = np.array([0.299, 0.587, 0.114])
    dull = recolor(px, lambda c: 0.45 * c + 0.45 * (c @ lum)[:, None] + np.array([16, 18, 30]))
    lit = recolor(px, lambda c: c * 1.18 + np.where((c[:, :1] > c[:, 2:]) & (c[:, 1:2] > 90), 34, 6))
    h, w = px.shape[:2]
    cells = []
    for src, glow in ((dull, False), (lit, True)):
        cell = np.zeros((h + 7, w + 6, 4), np.uint8)
        cell[7:7 + h, 3:3 + w] = src
        if glow:
            solid = cell[..., 3] > 0
            ring = ndimage.binary_dilation(solid, ST8) & ~solid
            ring[-1] = False
            cell[ring] = (255, 222, 104, 255)
            for x, y, r in ((w - 3, 6, 2), (4, 24, 1), (15, 2, 1), (w + 2, 19, 1)):
                for k in range(-r, r + 1):
                    for xx, yy in ((x + k, y), (x, y + k)):
                        if 0 <= yy < cell.shape[0] and 0 <= xx < cell.shape[1] and not solid[yy, xx]:
                            cell[yy, xx] = (255, 255, 255, 255) if k == 0 else (255, 214, 90, 255)
        cells.append(cell)
    return save_strip('hat', cells, dict(poses={'off': 0, 'on': 1}, extra={'glowPad': [3, 7]}), 'generated')


def build_easel(rgba, alpha):
    """The goal. One easel for both frames; the child's painting is moved row by
    row from the second easel onto the first, so nothing jumps when it is won."""
    blank, _ = prop_piece(rgba, alpha, (1430, 400))
    a = rgba.copy()
    white = (rgba[..., :3].min(-1) > 225) & (alpha > 0)
    lab, _ = ndimage.label(white)
    canvas = ndimage.binary_closing(lab == lab[400, 1430], ST8, iterations=3)
    for y in np.where(canvas.any(1))[0]:
        xs = np.where(canvas[y])[0]
        x0 = xs.min()
        sx = np.clip((x0 + 758 + (xs - x0) * (396 / 428.0)).round().astype(int), 0, a.shape[1] - 1)
        a[y, xs, :3] = rgba[y, sx, :3]
    painted, _ = prop_piece(a, alpha, (1430, 400))
    cells = assemble(to_pixels([blank, painted], 90 / blank.shape[0], 20, 14))
    return save_strip('easel', cells, dict(poses={'blank': 0, 'painted': 1}), 'generated')


def build_cart(rgba, alpha):
    """Frame 0 the whole kart, frame 1 only what goes in front of the driver:
    draw 0, then the kid, then 1. 'seat' = the kid's feet from the origin."""
    crop, (x0, y0) = prop_piece(rgba, alpha, (300, 1400))
    f = 58 / crop.shape[1]
    px = to_pixels([crop], f, 26, 12)[0]
    near = [(0, 80), (60, 86), (130, 98), (160, 138), (195, 210), (470, 238), (488, 190), (488, 110), (560, 52),
            (655, 48), (658, 110), (625, 150), (700, 165), (760, 150), (1110, 200), (1110, 660), (0, 660)]
    big = Image.new('L', (px.shape[1] * SS, px.shape[0] * SS), 0)
    ImageDraw.Draw(big).polygon([(((x + 60 - x0) * f + 1) * SS, ((y + 1050 - y0) * f + 1) * SS) for x, y in near], fill=255)
    m = np.asarray(big.resize((px.shape[1], px.shape[0]), Image.BOX)) > 110
    front = px.copy()
    front[~m] = 0
    whole = np.zeros((px.shape[0] + 1, px.shape[1] + 1 + (px.shape[1] + 1) % 2, 4), np.uint8)
    cells = []
    for q in (px, front):
        c = whole.copy()
        c[1:, 1:1 + q.shape[1]] = q
        cells.append(c)
    return save_strip('cart', cells, dict(poses={'whole': 0, 'front': 1}, extra={'seat': [-13, -6]}), 'generated')


SHEET_PROPS = {'hat': build_hat, 'easel': build_easel, 'cart': build_cart}


def draw_page():
    """A lost page of the book: folded up, and open with a drawing on it."""
    cream, cream_d, cream_l = (246, 228, 184), (206, 172, 120), (255, 248, 224)
    a = Pad(28, 28)
    a.poly([(6, 9), (20, 6), (23, 21), (9, 24)], cream_d)
    a.poly([(5, 8), (19.4, 5), (22, 19), (8, 22)], cream)
    a.poly([(5, 8), (19.4, 5), (14.4, 14.6)], cream_l)
    a.line([(5.6, 8.4), (14.4, 14.6), (19, 5.6)], cream_d, 0.9)
    a.poly(star_points(14.2, 15.0, 4.6), (242, 150, 34)).poly(star_points(14.0, 14.4, 2.9), (255, 214, 92))
    b = Pad(28, 28)
    b.poly([(4, 6.4), (11, 4), (17, 6.4), (24, 4), (24, 21), (17, 23.4), (11, 21), (4, 23.4)], cream)
    b.poly([(11, 4), (17, 6.4), (17, 23.4), (11, 21)], cream_l)
    b.poly([(4, 22), (11, 19.6), (17, 22), (24, 19.6), (24, 21), (17, 23.4), (11, 21), (4, 23.4)], cream_d)
    for k, c in enumerate(((236, 70, 66), (255, 196, 50), (70, 190, 90), (60, 140, 240))):
        r = 7.6 - k * 1.5
        b.curve([(14 + math.cos(t) * r, 17 - math.sin(t) * r) for t in np.linspace(0.1, math.pi - 0.1, 9)], c, 1.5)
    b.poly([(5.4, 19), (9.5, 15.6), (14, 18.4), (19, 15.8), (22.6, 18), (22.6, 19.4), (17, 21.4), (11, 19), (5.4, 21)],
           (92, 196, 84))
    frames = ink_frames([a, b], 18)
    f = frames[1]
    for x, y in ((3, 2), (f.shape[1] - 4, f.shape[0] - 6), (f.shape[1] - 3, 3)):       # sparkles
        for dx, dy, c in ((0, 0, (255, 255, 255)), (1, 0, (255, 220, 96)), (-1, 0, (255, 220, 96)),
                          (0, 1, (255, 220, 96)), (0, -1, (255, 220, 96)), (2, 0, (255, 190, 60)),
                          (-2, 0, (255, 190, 60)), (0, 2, (255, 190, 60)), (0, -2, (255, 190, 60))):
            if 0 <= y + dy < f.shape[0] and 0 <= x + dx < f.shape[1]:
                f[y + dy, x + dx] = (*c, 255)
    return frames


DRAWN = {
    'page': (draw_page, dict(poses={'folded': 0, 'open': 1})),
    'avion': (draw_avion, dict(anims={'fly': [0, 1]}, fps={'fly': 6}, body=[30, 12])),
    'chinche': (draw_chinche, dict(anims={'walk': [0, 3]}, fps={'walk': 8}, body=[22, 20])),
    'pezclip': (draw_pezclip, dict(anims={'swim': [0, 3], 'walk': [0, 3]}, fps={'swim': 7, 'walk': 7}, body=[26, 14])),
    'star': (draw_star, {}), 'drop': (draw_drop, {}), 'brush': (draw_brush, {}), 'splat': (draw_splat, {}),
    'cracked': (draw_cracked, {}), 'sketch': (draw_sketch, {}), 'spike': (draw_spike, {}),
    'arrow': (draw_arrow, {}), 'bubble': (draw_bubble, {}), 'ink': (draw_ink, {}),
}


def build_drawn(name):
    fn, cfg = DRAWN[name]
    return save_strip(name, fn(), cfg, 'drawn')


# --- story pictures ----------------------------------------------------------------

# Where Borron stands in a picture that drew him as see-through loops on paper:
# (outline of the body, things in front of him to leave alone), in 640x360 pixels.
BORRON_IN = {
    'intro_2': ([(320, 126), (288, 134), (268, 162), (257, 200), (250, 250), (250, 288), (270, 293), (358, 292),
                 (366, 282), (362, 224), (366, 200), (363, 168), (352, 142), (336, 130)],
                [(331, 187), (364, 179), (367, 188), (331, 197)]),
}


def blacken_borron(im, body, keep):
    """Make him the heavy black crayon he is in the game (see crayon())."""
    a = np.asarray(im).astype(np.float64)
    lay = Image.new('L', im.size, 0)
    d = ImageDraw.Draw(lay)
    d.polygon(body, fill=255)
    d.polygon(keep, fill=0)
    m = np.asarray(lay) > 0
    lum = a @ np.array([0.299, 0.587, 0.114])
    # Paper outside his outline is not him: only what the dark line encloses.
    lab, _ = ndimage.label(lum > 150)
    out = lab == lab[body[0][1] - 20, body[0][0]]
    m &= ~out
    lab, n = ndimage.label(m & (a.min(-1) > 243), structure=ST8)
    size = np.bincount(lab.ravel(), minlength=n + 1); size[0] = 0
    eyes = ndimage.binary_closing(size[lab] > 60, ST8, iterations=5)
    ink = np.clip((250 - lum) / 235.0, 0, 1)[..., None]
    dark = np.array([98.0, 94.0, 116.0]) * (1 - ink) + np.array([16.0, 12.0, 24.0]) * ink
    a[m & ~eyes] = dark[m & ~eyes]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGB')


def silhouettes(im):
    """intro_4: the six children came with blank dark faces and dim clothes, which
    looks unfinished; one flat night colour makes them proper silhouettes."""
    a = np.asarray(im).astype(np.float64)
    lum = a @ np.array([0.299, 0.587, 0.114])
    # They hold hands, so they are few big shapes, cut off from the dark room by the
    # golden light on their edges once the brush (which touches the book) is out.
    lay = Image.new('L', im.size, 255)
    d = ImageDraw.Draw(lay)
    d.rectangle([147, 76, 533, 261], fill=0)
    d.line([(126, 146), (150, 200), (172, 250)], fill=255, width=17)
    d.polygon([(440, 76), (533, 76), (533, 172), (521, 174), (512, 156), (500, 148), (452, 120)], fill=255)  # room
    d.polygon([(519, 197), (533, 184), (533, 262), (502, 262), (506, 225)], fill=255)
    dark = (lum < 92) & (np.asarray(lay) == 0)
    lab, n = ndimage.label(dark)
    size = np.bincount(lab.ravel(), minlength=n + 1); size[0] = 0
    m = (size > 40)[lab]
    a[m] = 0.18 * a[m] + 0.82 * np.array([34.0, 22.0, 56.0])
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGB')


def julieta_shadow(im, foot, height):
    """intro_4: Julieta jumps in too, on her cloud: her arms-up pose as a silhouette
    with the same golden light on its edge as the others. 'foot' = bottom middle."""
    if not os.path.exists(f'{SRC}/julieta.png'):
        return im
    rgba, alpha = load_sheet('julieta.png', 'flood')
    owner, _ = grid_figures(alpha, 4, 2)
    up = crop_alpha(rgba, owner == 3)
    # Told apart on the big picture: all of her above the cloud, below it what is not cloud.
    baby = (up[..., 3] > 0) & (~cloud_like(up) | (np.indices(up.shape[:2])[0] < 392))
    baby = ndimage.binary_fill_holes(ndimage.binary_opening(baby, ST8, iterations=3))
    k = height / up.shape[0]
    _, mask = downsample(Image.fromarray(up, 'RGBA'), k)
    _, baby = downsample(Image.fromarray(np.where(baby[..., None], up, 0).astype(np.uint8), 'RGBA'), k)
    mask, baby = np.pad(mask, 2), np.pad(baby, 2)
    glow = ndimage.binary_dilation(mask, ST8) & ~mask
    a = np.asarray(im).copy()
    h, w = mask.shape
    x0, y0 = foot[0] - w // 2, foot[1] - h + 2
    at = a[y0:y0 + h, x0:x0 + w]
    at[mask] = (128, 108, 164)                                     # the cloud, a little lighter
    at[baby] = (37, 25, 58)
    at[ndimage.binary_dilation(baby, pixelize.CROSS) & mask & ~baby] = (226, 170, 84)
    at[glow] = (255, 214, 118)
    return Image.fromarray(a, 'RGB')


# Colours that matter but cover few pixels, so the story palette would grey them out:
# the kids' own sprites (Francisco's maroon shirt and rust trousers, the light skin),
# Baltazar's cream romper and the blonde eyebrows, the grandmother's stripes.
KIDS = [(116, 60, 61), (84, 45, 48), (188, 74, 45), (252, 189, 129), (238, 150, 92)]
ROSY = [(164, 44, 84), (120, 30, 62), (254, 202, 178), (247, 150, 136)]   # Julieta's vest, skin and cheeks
STORY_KEEP = {
    'final_2': KIDS,
    'final_3': KIDS + [(250, 246, 234), (226, 218, 206), (186, 126, 72)],
    'intro_3': [(172, 28, 46), (222, 62, 48), (242, 146, 92), (244, 132, 104)],
}
# final_3: Olimpia's face, neck and hand came out much darker than her sprite.
OLIMPIA_SKIN = [
    [(2010, 745), (2028, 728), (2047, 712), (2068, 706), (2090, 724), (2115, 734), (2140, 748), (2155, 768),
     (2160, 796), (2176, 792), (2202, 790), (2204, 816), (2190, 834), (2168, 842), (2150, 858), (2132, 874),
     (2095, 882), (2040, 882), (2014, 862), (2003, 842), (2003, 790)],
    [(2062, 880), (2128, 878), (2130, 910), (2066, 912)],
    [(2098, 1028), (2160, 1026), (2166, 1060), (2148, 1084), (2110, 1082), (2099, 1060)]]
# intro_3: only this part of the retouched picture (intro_3_face.png) is used. The
# rest of it painted in the lower half of the dress, which has to stay pencil.
FACE_IN = {'intro_3': [(470, 560), (520, 470), (650, 385), (745, 430), (765, 520), (775, 600),
                       (725, 660), (650, 690), (560, 670), (500, 640)]}


def poly_mask(size, polys, blur=0):
    m = Image.new('L', size, 0)
    for p in polys:
        ImageDraw.Draw(m).polygon(p, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m


def lighten_skin(im, polys, src=(217, 139, 66), dst=(252, 191, 126)):
    """Bring the skin inside 'polys' from tone 'src' to 'dst'. Lines, eyes, teeth
    and hair keep their colour: only warm, saturated, fairly bright pixels move."""
    a = np.asarray(im).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    warm = (r > g) & (g > b) & ((r - b) > 0.3 * r)
    t = np.clip((r - 135) / 50, 0, 1) * warm * (np.asarray(poly_mask(im.size, polys)) > 0)
    new = a * (np.array(dst) / np.array(src))
    blush = (g < 0.5 * r)[..., None]
    new = np.where(blush, a * 0.35 + np.array((250, 150, 118)) * 0.65, new)
    out = a * (1 - t[..., None]) + np.clip(new, 0, 255) * t[..., None]
    return Image.fromarray(out.astype(np.uint8), 'RGB')


# Julieta came later. In these pictures the generator was asked to add her to the
# finished one (<name>_julieta.png); only she is lifted from it, so nobody else can
# change. 'area': where she is; 'not': drops of paint that looked like beans.
JULIETA_IN = {
    'intro_1': dict(area=[(1480, 800), (1700, 590), (1880, 580), (2010, 690), (2000, 830), (1900, 970), (1650, 1000), (1500, 900)]),
    'final_2': dict(area=[(960, 1000), (1060, 730), (1260, 730), (1340, 850), (1420, 850), (1420, 890), (1385, 905), (1370, 1010), (1370, 1120),
                          (1150, 1180), (1000, 1160)],
                    no=[(1384, 780), (1450, 780), (1450, 846), (1384, 846)]),
    'final_3': dict(area=[(1681, 330), (1700, 312), (1741, 307), (1735, 200), (1790, 148), (1863, 148), (1919, 200), (1919, 280),
                          (1901, 290), (1933, 347), (1937, 420), (1887, 487), (1853, 487), (1823, 460), (1780, 468), (1737, 447),
                          (1737, 403), (1775, 403), (1775, 367), (1727, 361), (1693, 357)]),
}


def julieta_layer(im, name):
    """What the generator added inside 'area', as RGBA, her vest back to raspberry."""
    cfg = JULIETA_IN[name]
    a = np.asarray(im).astype(int)
    b = np.asarray(Image.open(f'{STORY_SRC}/{name}_julieta.png').convert('RGB')).astype(int)
    d = ndimage.uniform_filter(np.abs(a - b).max(-1).astype(float), 5) > 26
    d &= np.asarray(poly_mask(im.size, [cfg['area']])) > 0
    if 'no' in cfg:
        d &= np.asarray(poly_mask(im.size, [cfg['no']])) == 0
    d = ndimage.binary_opening(d, ST8, iterations=3)
    d = ndimage.binary_fill_holes(ndimage.binary_closing(d, ST8, iterations=6))
    lab, n = ndimage.label(d)
    size = np.bincount(lab.ravel()); size[0] = 0
    d = lab == np.argmax(size)
    r, g, bl = (b[..., k] for k in range(3))
    vest = d & (r > 62) & (r - g > 45) & (bl > g) & (r - bl > 14) & (g < 0.5 * r)
    out = b.astype(float)
    out[vest] = np.clip(out[vest] * np.array([1.18, 1.18, 1.22]), 0, 255)
    return np.dstack([out, d * 255]).astype(np.uint8)


def add_julieta(im, name):
    layer = julieta_layer(im, name)
    if name != 'final_3':
        im.paste(Image.fromarray(layer[..., :3], 'RGB'), (0, 0), Image.fromarray(layer[..., 3], 'L'))
        return im
    # The hug: she was put so high that the comic's frame hides her face when the
    # picture comes to rest (js/scene-comic.js), and the hat's brim cut her cloud.
    # So: a whole cloud, a little smaller and lower, passing behind Jo's hair.
    rgba, alpha = load_sheet('julieta.png', 'flood')
    owner, _ = grid_figures(alpha, 4, 2)
    k = 0.92
    baby = scaled(crop_alpha(layer, layer[..., 3] > 0), k, k)
    cloud = whole_cloud(crop_alpha(rgba, owner == 3))
    cloud = scaled(cloud, 340 * k / cloud.shape[1], 340 * k / cloud.shape[1])
    line = np.pad(cloud, ((6, 6), (6, 6), (0, 0)))               # an outline: cream on a pale sky
    edge = ndimage.binary_dilation(line[..., 3] > 0, ST8, iterations=5) & (line[..., 3] == 0)
    line[edge] = JULIETA['line'] + (255,)
    cloud = line
    x, y = 1718, 268
    # The star and the confetti that would sit on her head give way to the sky.
    a = np.asarray(im).astype(int).copy()
    star, bit = np.zeros(a.shape[:2], bool), np.zeros(a.shape[:2], bool)
    star[250:376, 1870:1996] = bit[222:304, 1756:1836] = True
    gone = (star & ((a[..., 0] - a[..., 2] > 25) | (a.max(-1) < 150))) | (bit & (a[..., 1] < 190))
    gone = ndimage.binary_dilation(gone, ST8, iterations=6)
    near = ndimage.distance_transform_edt(gone, return_distances=False, return_indices=True)
    im = Image.fromarray(a[near[0], near[1]].astype(np.uint8), 'RGB')
    old = np.asarray(im).astype(int)
    jo = (old[..., 0] > old[..., 1] + 3) & (np.asarray(poly_mask(im.size, [[(1660, 540), (1840, 520), (1975, 520), (1975, 800), (1660, 800)]])) > 0)
    jo = ndimage.binary_closing(jo, ST8, iterations=3)
    top = im.convert('RGBA')
    top.alpha_composite(Image.fromarray(cloud, 'RGBA'), (x + 128 - cloud.shape[1] // 2, y + round(182 * k) + 14))
    top.alpha_composite(Image.fromarray(baby, 'RGBA'), (x, y))
    out = np.asarray(top.convert('RGB')).copy()
    out[jo] = old[jo]
    return Image.fromarray(out.astype(np.uint8), 'RGB')


# intro_1: the six children on the floor were strangers, so the generator turned them
# into ours (_kids.png) and then made Francisco as small as he is (_kids2.png). Only
# the children are lifted from there. Each one: source, polygon to look in, and spots
# that count as changed although old and new are nearly the same colour.
KIDS_IN = {
    'intro_1': [
        ('kids', [(225, 920), (560, 920), (585, 1260), (600, 1440), (280, 1440), (225, 1200)],                      # Jo
         [[(262, 980), (330, 952), (500, 952), (515, 1010), (512, 1120), (460, 1160), (390, 1150), (335, 1080), (300, 1180), (268, 1180)]]),
        ('kids2', [(585, 890), (880, 890), (960, 1200), (960, 1490), (545, 1490), (600, 1300)], []),                # Francisco
        ('kids', [(960, 980), (1255, 980), (1270, 1200), (1350, 1340), (1340, 1536), (960, 1536)],                  # Sara
         [[(1040, 1020), (1200, 1020), (1240, 1300), (1020, 1300)]]),
        ('kids', [(1560, 1030), (1800, 1030), (1810, 1536), (1440, 1536), (1440, 1270), (1530, 1240)],              # Baltazar
         [[(1600, 1100), (1740, 1100), (1745, 1260), (1600, 1260)]]),
        ('kids', [(1915, 890), (2210, 890), (2200, 1500), (1820, 1500), (1820, 1300), (1900, 1180)],                # Pedro
         [[(1960, 1360), (2160, 1360), (2160, 1460), (1990, 1450)]]),
        ('kids', [(2170, 790), (2535, 790), (2535, 1420), (2170, 1420)], []),                                       # Olimpia
    ],
}


def add_kids(im, name):
    """The picture with our six in the places of the children it was drawn with."""
    a = np.asarray(im).astype(int)
    out = a.copy()
    for src, area, solid in KIDS_IN[name]:
        b = np.asarray(Image.open(f'{STORY_SRC}/{name}_{src}.png').convert('RGB')).astype(int)
        area = np.asarray(poly_mask(im.size, [area])) > 0
        d = (ndimage.uniform_filter(np.abs(a - b).max(-1).astype(float), 5) > 26) & area
        d = ndimage.binary_opening(d, ST8, iterations=2)
        if solid:
            d |= np.asarray(poly_mask(im.size, solid)) > 0
        d = ndimage.binary_closing(np.pad(d, 30), ST8, iterations=14)[30:-30, 30:-30] & area
        d = ndimage.binary_fill_holes(d)
        lab, _ = ndimage.label(d)
        size = np.bincount(lab.ravel()); size[0] = 0
        d = ndimage.binary_dilation(size[lab] > 3000, ST8, iterations=2)
        out[d] = b[d]
    return Image.fromarray(out.astype(np.uint8), 'RGB')


# The children's own colours: golden hair in three steps (the darkest is Baltazar's thin
# brown too), Olimpia's brown in two, white, its shade, and Pedro's dark pyjama.
KIDS_OWN = [(166, 88, 32), (200, 118, 24), (230, 155, 40), (62, 23, 8), (104, 42, 10),
            (253, 246, 228), (212, 196, 178), (60, 56, 52)]
# What makes room for them: colours the rest of the picture hardly uses and that have a
# close neighbour. (Letting a formula choose turned the greens of the quilt grey.)
KIDS_ROOM = [(142, 43, 114), (60, 110, 86), (155, 203, 222), (104, 20, 63),
             (174, 59, 74), (246, 244, 198), (83, 37, 50), (145, 77, 71)]


def seat_kids(q, full, before, own, room):
    """Put the six into the finished picture 'q'. Pixels they do not touch keep their
    colour; only those in the colours of 'room' move, to the nearest one that stays."""
    q, full = np.asarray(q).astype(int), np.asarray(full).astype(int)
    theirs = np.abs(full - np.asarray(before).astype(int)).max(-1) > 0
    cols = np.unique(q.reshape(-1, 3), axis=0)
    gone = {int(np.abs(cols - c).sum(-1).argmin()) for c in room[:max(0, len(cols) + len(own) - 64)]}
    stay = np.array([c for i, c in enumerate(cols) if i not in gone])
    out = stay[np.abs(q[:, :, None] - stay[None, None]).max(-1).argmin(-1)]
    pal = np.vstack([stay, own])
    pix = full[theirs]
    out[theirs] = pal[((pix[:, None] - pal[None]) ** 2).sum(-1).argmin(1)]
    return Image.fromarray(out.astype(np.uint8), 'RGB')


def small(im):
    """Centre crop to 16:9, then 640x360."""
    w, h = im.size
    if w * 9 > h * 16:
        k = round(h * 16 / 9); im = im.crop(((w - k) // 2, 0, (w - k) // 2 + k, h))
    elif w * 9 < h * 16:
        k = round(w * 9 / 16); im = im.crop((0, (h - k) // 2, w, (h - k) // 2 + k))
    return im.resize((640, 360), Image.BOX)


def story_picture(name, her, six=False):
    """One picture at 640x360, every colour still in it, with or without Julieta (and,
    in intro_1, with our six or with the children it was drawn with)."""
    im = Image.open(f'{STORY_SRC}/{name}.png').convert('RGB')
    if name in FACE_IN:
        face = Image.open(f'{STORY_SRC}/{name}_face.png').convert('RGB')
        im.paste(face, (0, 0), poly_mask(im.size, [FACE_IN[name]], 3))
    if her and name in JULIETA_IN:
        im = add_julieta(im, name)
    if six:
        im = add_kids(im, name)
    if name == 'final_3':
        im = lighten_skin(im, OLIMPIA_SKIN)
    im = small(im)
    if name in BORRON_IN:
        im = blacken_borron(im, *BORRON_IN[name])
    if name == 'intro_4':
        im = silhouettes(im)
        if her:
            im = julieta_shadow(im, (256, 127), 62)
    return im


def seat_julieta(q, full, before, safe, n=9):
    """Put her into a finished picture 'q' of 64 colours without touching the rest:
    the n colours missed least are given up, and only her own pixels get new ones.
    'safe': colours that stay whatever happens (the kids' clothes)."""
    q, full = np.asarray(q).copy(), np.asarray(full).astype(int)
    hers = np.abs(full - np.asarray(before).astype(int)).max(-1) > 0
    cols, idx = np.unique(q.reshape(-1, 3), axis=0, return_inverse=True)
    idx = idx.reshape(q.shape[:2])
    use = np.bincount(idx[~hers], minlength=len(cols)).astype(float)
    for c in safe:
        use[np.abs(cols.astype(int) - c).sum(-1) < 8] = 1e8
    cols, keep = cols.astype(int), np.ones(len(cols), bool)
    while keep.sum() > 64 - n:
        d = np.abs(cols[:, None] - cols[None]).sum(-1).astype(float)
        d[:, ~keep] = 1e9
        np.fill_diagonal(d, 1e9)
        cost = np.where(keep, use * np.minimum(d, 1e4).min(1) ** 2.5, 1e18)
        i = int(np.argmin(cost)); j = int(np.argmin(d[i]))
        idx[idx == i] = j; use[j] += use[i]; keep[i] = False
    out = cols[idx]
    pix = full[hers]
    own = Image.fromarray(pix.reshape(1, -1, 3).astype(np.uint8), 'RGB').quantize(
        colors=n - len(ROSY), method=Image.Quantize.MEDIANCUT, kmeans=4).convert('RGB')
    pal = np.concatenate([cols[keep], np.unique(np.asarray(own).reshape(-1, 3), axis=0).astype(int), np.array(ROSY)])
    out[hers] = pal[((pix[:, None] - pal[None]) ** 2).sum(-1).argmin(1)]
    return Image.fromarray(out.astype(np.uint8), 'RGB')


def build_story(name):
    """16:9 picture -> exactly 640x360, one palette of up to 64 colours."""
    im = story_picture(name, False)
    a = np.asarray(im)
    full = np.ones(a.shape[:2], bool)
    keep = STORY_KEEP.get(name, [])
    pal = with_accents([(a, full)], [(a, full)], 52 - len(keep), 12, far=26)
    if keep:
        flat = pal.getpalette()[:(64 - len(keep)) * 3]
        pal = Image.new('P', (1, 1))
        pal.putpalette(flat + [v for c in keep for v in c])
    out = im.quantize(palette=pal, dither=Image.Dither.NONE).convert('RGB')
    if name == 'intro_4' or name in JULIETA_IN:
        out = seat_julieta(out, story_picture(name, True), im, keep)
    if name in KIDS_IN:
        out = seat_kids(out, story_picture(name, True, True), story_picture(name, True), KIDS_OWN, KIDS_ROOM)
    os.makedirs(STORY_OUT, exist_ok=True)
    out.save(f'{STORY_OUT}/{name}.png', optimize=True)
    print(f'  story/{name}: 640x360')


# --- Julieta, the newborn on her cloud ----------------------------------------------
#
# She has no sheet in art/sheets, so pixelize.py does not know her: this makes the
# very same files (four strips, portrait, manifest entry) from two generated sheets.
#   julieta.png        4x2: sit, fly, arms up, top / going down, squash, front, asleep
#   brush/julieta.png  2x2: ready, wind-up, strike, follow-through
# The two poses in the air came without a cloud; it is taken from the arms-up pose.
# Everything stands on the middle of the cloud's bottom edge.

JULIETA = dict(height=44, paint=(255, 197, 61), brush=0.765, portrait=92,
               cream=(255, 246, 237), rim=(190, 122, 48), line=(104, 60, 26), skin=(254, 198, 171),
               ink=(22, 14, 24), glint=(255, 255, 255), blush=(248, 146, 132))
# Where her eyes are in the source poses (centres, pixels). They shrink to a smudge
# of a different grey in every frame, so they are set again on the final grid.
JULIETA_EYES = {
    'sit': [(297, 206), (389, 206)], 'fly': [(502, 206), (595, 206)], 'up': [(297, 194), (389, 194)],
    'top': [(131, 200), (223, 200)], 'down': [(228, 205), (320, 205)], 'squash': [(315, 188), (413, 188)],
    'swing': [[(374, 266), (487, 266)], [(445, 275), (558, 275)], [(373, 255), (487, 255)], [(374, 255), (487, 255)]]}


def cloud_like(rgb):
    """Cream or golden-brown rim: the cloud, not the pinkish-white baby suit."""
    r, g, b = (rgb[..., k].astype(int) for k in range(3))
    cream = (r > 222) & (g > 200) & (r - b >= 9) & (g - b >= 3)
    rim = (r > 105) & (r < 232) & (r - b > 62) & (g - b > 26) & (g > 0.52 * r)
    return cream | rim


def scaled(px, sx, sy):
    h, w = px.shape[:2]
    return np.asarray(Image.fromarray(px, 'RGBA').resize((round(w * sx), round(h * sy)), Image.NEAREST))


def cloud_x(px):
    """Middle of the cloud: of the lowest quarter of the pose."""
    a = px[..., 3] > 0
    xs = np.where((a & cloud_like(px))[-px.shape[0] // 5:].any(0))[0]
    return int(xs.min() + xs.max()) // 2


def on_cloud(baby, cloud, sink, eyes):
    """The baby in front of a cloud whose top is 'sink' pixels above her feet.
    Returns the picture, the x of the cloud's middle and the eyes."""
    bh, bw = baby.shape[:2]
    ch, cw = cloud.shape[:2]
    ys, xs = np.where(baby[int(bh * 0.9):, :, 3] > 0)
    bx = int(xs.min() + xs.max()) // 2
    W = max(bw, cw) * 2
    out = Image.new('RGBA', (W, bh + ch - sink), (0, 0, 0, 0))
    out.alpha_composite(Image.fromarray(cloud, 'RGBA'), (W // 2 - cw // 2, bh - sink))
    out.alpha_composite(Image.fromarray(baby, 'RGBA'), (W // 2 - bx, 0))
    return np.asarray(out), W // 2, [(x + W // 2 - bx, y) for x, y in eyes]


def puffs(px, ax, spots, eyes):
    """Little wisps of cloud left behind: (dx, dy, radius) from the cloud's bottom middle."""
    pad = 260
    im = Image.new('RGBA', (px.shape[1] + pad, px.shape[0]), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for dx, dy, r in spots:
        x, y = ax + pad + dx, px.shape[0] + dy
        d.ellipse((x - r, y - r * 0.8, x + r, y + r * 0.8), fill=(255, 227, 184, 255))
        d.ellipse((x - r, y - r * 0.8, x + r, y + r * 0.3), fill=JULIETA['cream'] + (255,))
    im.alpha_composite(Image.fromarray(px, 'RGBA'), (pad, 0))
    return np.asarray(im), ax + pad, [(x + pad, y) for x, y in eyes]


def set_eyes(px, eyes, shut=False):
    """Two black dots with a glint (or two short lashes) over rosy cheeks, the same in
    every frame."""
    ink, skin = JULIETA['ink'] + (255,), JULIETA['skin'] + (255,)
    for cx, cy in eyes:
        x, y = round(cx - 1) + 1, round(cy - 1.5) + 1
        old = px[y - 1:y + 4, x - 1:x + 3]
        grey = old[..., :3].max(-1) < 225
        grey[:, 3] &= old[:, 3, :3].max(-1) > 90                  # not the outline of the face
        old[grey] = skin
        if shut:
            px[y + 1, x - 1:x + 2] = ink
        else:
            px[y:y + 3, x:x + 2] = ink
            px[y, x + 1] = JULIETA['glint'] + (255,)
    for (cx, cy), cols in zip(eyes, ((-1, 0), (1,))):
        for c in cols:
            x, y = round(cx - 1) + 1 + c, round(cy - 1.5) + 5
            if px[y, x, :3].min() > 90:                           # skin, not a hand's outline
                px[y, x] = JULIETA['blush'] + (255,)


def raise_top(px, row, n=1):
    """Everything above 'row' goes up n pixels: she breathes in, the cloud stays."""
    out = np.zeros((px.shape[0] + n, px.shape[1], 4), np.uint8)
    out[n + row:] = px[row:]
    out[:row] = px[:row]
    out[row:row + n] = px[row]
    return out


def julieta_finish(rgb, mask, pal):
    """The usual 1px outline, in deep golden brown where it goes round the cloud."""
    px = finish(rgb, mask, pal, OUTLINE)
    c = px[..., :3].astype(int)
    row = np.indices(mask.shape)[0]
    warm = (c[..., 0] > 120) & (c[..., 0] - c[..., 2] > 8) & (c[..., 1] > 0.55 * c[..., 0])
    cloud = mask & (warm | (c.min(-1) > 235)) \
        & (row > row[mask].min() + 0.52 * np.ptp(row[mask]))
    ring = (px[..., 3] > 0) & ~mask
    soft = ring & ndimage.binary_dilation(cloud, pixelize.CROSS) \
        & ~ndimage.binary_dilation(mask & (c.max(-1) < 95), pixelize.CROSS)
    px[soft, :3] = JULIETA['line']
    return px


def whole_cloud(up):
    """A cloud with nobody on it: the lower part of the arms-up pose, the baby painted over."""
    cfg = JULIETA
    cloud = up[392:].copy()
    body = ndimage.binary_opening((cloud[..., 3] > 0) & ~cloud_like(cloud), ST8, iterations=4)
    lab, _ = ndimage.label(body, structure=ST8)
    body = lab == np.argmax(np.bincount(lab[body]))
    cloud[ndimage.binary_dilation(body, ST8, iterations=16) & (cloud[..., 3] > 0)] = cfg['cream'] + (255,)
    return cloud


def build_julieta():
    cfg = JULIETA
    if not (os.path.exists(f'{SRC}/julieta.png') and os.path.exists(f'{SRC}/brush/julieta.png')):
        return
    rgba, alpha = load_sheet('julieta.png', 'flood')
    owner, _ = grid_figures(alpha, 4, 2)
    sit, fly, up, top, down, squash, front, _asleep = [crop_alpha(rgba, owner == k) for k in range(1, 9)]

    cloud = whole_cloud(up)

    b_rgba, b_alpha = load_sheet('brush/julieta.png', 'flood')
    f = b_rgba.astype(int)
    b_rgba[(np.minimum(f[..., 0], f[..., 2]) - f[..., 1] > 95) & (f[..., 2] > 130)] = 0       # stray background
    b_rgba = tint_paint(b_rgba, cfg['paint'])
    f = b_rgba[..., :3].astype(int)
    speck = (b_rgba[..., 3] > 0) & (np.minimum(f[..., 1], f[..., 2]) - f[..., 0] > 20)
    b_rgba[speck, :3] = cfg['paint']
    b_owner, _ = grid_figures(b_alpha, 2, 2)
    swing = [crop_alpha(b_rgba, (b_owner == k) & (b_rgba[..., 3] > 0)) for k in range(1, 5)]

    # Source pictures as (pixels, x of the anchor, eyes).
    E = JULIETA_EYES
    fly = fly[:, 140:]                                           # the long tail: too wide, puffs instead
    fly_eyes = [(x - 140, y) for x, y in E['fly']]
    P = lambda px, eyes, sx=1.0, sy=1.0: (scaled(px, sx, sy), int(cloud_x(px) * sx),
                                          [(x * sx, y * sy) for x, y in eyes])
    wisps = [[(-272, -58, 27)], [(-288, -64, 25)], [(-300, -70, 21), (-252, -44, 19)],
             [(-272, -50, 25)], [(-288, -56, 27)], [(-300, -62, 21), (-256, -78, 19)]]
    raw = {
        'idle': [P(sit, E['sit'])] * 4,
        'run': [puffs(fly, 278, w, fly_eyes) for w in wisps],
        'jump': [P(squash, E['squash']), P(up, E['up'], 0.95, 1.05), P(up, E['up']),
                 on_cloud(top, scaled(cloud, 0.92, 0.80), 130, E['top']),
                 on_cloud(down, scaled(cloud, 0.88, 0.80), 118, E['down']),
                 P(sit, E['sit'], 1.03, 0.92)],
        'attack': [P(s, e) for s, e in zip(swing, E['swing'])],
    }
    shut = {('jump', 0), ('jump', 3)}
    k = (cfg['height'] - 2) / sit.shape[0]
    size = {a: k * (cfg['brush'] if a == 'attack' else 1) for a in raw}
    small = {a: [downsample(Image.fromarray(px, 'RGBA'), size[a]) for px, _, _ in frs] for a, frs in raw.items()}
    axs = {a: [int(round(ax * size[a])) for _, ax, _ in frs] for a, frs in raw.items()}
    # The last slots are fixed: the golden rim and its blends would borrow the paint's yellow.
    pal = with_accents(small['idle'][:1] + small['run'] + small['jump'], small['attack'], 26, 9)
    fixed = [cfg['rim'], (222, 170, 104), (240, 208, 160), cfg['ink'], cfg['glint'], cfg['skin'], cfg['blush']]
    base = pal.getpalette()[:35 * 3]
    pal = Image.new('P', (1, 1))
    pal.putpalette(base + [v for c in fixed for v in c])
    grow = lambda rgb, m: (np.pad(rgb, ((1, 1), (1, 1), (0, 0))), np.pad(m, 1))
    done = {a: [julieta_finish(*grow(*fr), pal) for fr in frs] for a, frs in small.items()}
    for a, frs in done.items():
        for i, px in enumerate(frs):
            set_eyes(px, [(x * size[a], y * size[a]) for x, y in raw[a][i][2]], (a, i) in shut)

    # Life added on the final grid, in whole pixels: (cloud up, body up, row the body
    # starts above). A blink every 4 frames would be a twitch, so she only breathes.
    waist = int(done['idle'][0].shape[0] * 0.56)
    lift = {'idle': [0, 0, 1, 1], 'run': [0, 1, 2, 2, 1, 0]}
    breath = {'idle': [0, 1, 1, 0]}
    cells = {}
    for a, frs in done.items():
        cells[a] = []
        for i, px in enumerate(frs):
            if breath.get(a, [0] * 9)[i]:
                px = raise_top(px, waist)
            ys, xs = np.where(px[..., 3] > 0)
            ax = axs[a][i] + 1
            crop = px[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
            cells[a].append((crop, ax - xs.min(), crop.shape[0] - 1 + lift.get(a, [0] * 9)[i]))
    every = [c for frs in cells.values() for c in frs]
    L = max(ax for _, ax, _ in every)
    R = max(px.shape[1] - 1 - ax for px, ax, _ in every)
    T = max(up_ for _, _, up_ in every)
    cw, chh, ax0, ay0 = L + R + 3, T + 3, L + 1, T + 1
    out = f'{pixelize.OUT}/Julieta'
    os.makedirs(out, exist_ok=True)
    for a, frs in cells.items():
        sheet = np.zeros((chh, cw * len(frs), 4), np.uint8)
        for i, (px, ax, up_) in enumerate(frs):
            ox, oy = i * cw + ax0 - ax, ay0 - up_
            region = sheet[oy:oy + px.shape[0], ox:ox + px.shape[1]]
            region[px[..., 3] > 0] = px[px[..., 3] > 0]
        Image.fromarray(sheet, 'RGBA').save(f'{out}/{a}.png')

    im = downsample(Image.fromarray(front, 'RGBA'), cfg['portrait'] / front.shape[0])
    im = grow(*im)
    face = Image.fromarray(julieta_finish(*im, make_palette([im], 28)), 'RGBA')
    face = face.crop(face.getbbox())
    face.save(f'{pixelize.OUT}/portraits/Julieta.png')

    ready, rax, _ = cells['attack'][0]
    r, g, b = (ready[..., c].astype(int) for c in range(3))
    tys, txs = np.where((ready[..., 3] > 0) & (np.indices(r.shape)[1] > rax + 10) & (r > 200) & (g > 130) & (b < 130))
    tip = int(np.argmin(tys))
    strike, sax, _ = cells['attack'][2]
    m = pixelize.measure(ready, rax)
    hx, hy = pixelize.hand_point(ready, m)
    idle = cells['idle'][0][0]
    path = f'{pixelize.OUT}/manifest.json'
    manifest = json.load(open(path))
    manifest['Julieta'] = {
        'cell': [int(cw), int(chh)], 'anchor': [int(ax0), int(ay0)],
        'animations': {a: len(frs) for a, frs in cells.items()},
        'figure': [int(idle.shape[1]), int(idle.shape[0])],
        'hand': [int(hx - rax), int(hy - m['by'])],
        'bladeTip': [int(txs[tip] - rax), int(tys[tip] - (ready.shape[0] - 1))],
        'generatedAttack': True,
        'attackReach': int(strike.shape[1] - 1 - sax),
        'colors': len(pal.getpalette()) // 3,
        'portrait': list(face.size),
    }
    json.dump(manifest, open(path, 'w'), indent=2)
    print(f"Julieta    cell {cw}x{chh}  stands {idle.shape[0]}px  {manifest['Julieta']}")


# --- main -------------------------------------------------------------------------

def main():
    want = sys.argv[1:]
    path = f'{OUT}/cast.json'

    def wanted(*names):
        return not want or any(n in want for n in names)

    if wanted('kids'):
        build_kids()
    elif wanted('julieta'):
        build_julieta()

    def put(name, meta):
        # Read and write around every sprite: the file is always usable.
        cast = json.load(open(path)) if os.path.exists(path) else {}
        if meta:
            cast[name] = meta
            json.dump(cast, open(path, 'w'), indent=2)

    for name, cfg in SHEETS.items():
        if wanted('sheets', name):
            put(name, build_sheet(name, cfg))
    if os.path.exists(f'{SRC}/{PROPS_SRC}') and wanted('props', *SHEET_PROPS):
        rgba, alpha = load_sheet(PROPS_SRC, 'flood')
        for name, fn in SHEET_PROPS.items():
            if wanted('props', name):
                put(name, fn(rgba, alpha))
    if os.path.isdir(STORY_SRC):
        for f in sorted(os.listdir(STORY_SRC)):
            if f.endswith('.png') and not f.endswith(('_face.png', '_julieta.png', '_kids.png', '_kids2.png')) and wanted('story', f[:-4]):
                build_story(f[:-4])
    for name in DRAWN:
        if wanted('drawn', 'props', name):
            put(name, build_drawn(name))


if __name__ == '__main__':
    main()
