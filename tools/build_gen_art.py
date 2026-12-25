#!/usr/bin/env python3
"""
Generated art (Higgsfield) -> game-ready pixel art.

Sources live in art/gen/src/ (what the generators returned, kept so this is
reproducible). This script converts them onto the game's 640x360 pixel grid
with the same rules the kids use -- area-downsample, hard edges, a fixed
palette per sprite, the 1px dark outline -- so generated and procedural art
sit together without one looking "higher resolution" than the other.

Writes into art/world/pride/ and art/pixel/, overriding the procedural
placeholders from make_world_art.py where a generated source exists.

Parts:
    bg       far.png, mid.png             (bg_far.png, bg_mid.png)
    kids     art/gen/attack/<Kid>.png     (slash/<kid>.png: 2x2 Keyblade slash)
             -> then run tools/pixelize.py to put the slash in the kids' sheets
    sprites  shadow.png, hyena.png, simba.png + sprites.json  (*_sheet.png)
    tiles    tiles.png, grass_fringe.png + world.json 'tileset'
             (earth_tex, rock_tex, ground_lip or grass_strip)
    scenery  platform.png, mover.png, acacia_N.png, savepoint.png, keyhole.png
             (platform, acacias, savepoint_src, keyhole_src)

Order matters: tools/make_world_art.py rewrites far/mid/tiles/world.json with
the procedural versions, so run it first and this script after it.

Worlds: each world has its own sources (art/gen/<folder>) and output folder
art/world/<world>; see WORLDS below. The seven worlds of the game are jardin,
sabana, helado, mar, ciudad, tejados and pagina. The first four entries of the
table (pride, arendelle, seoul, spider) are the previous edition: they stay
because the new worlds reuse their generic pieces (earth, snow, bricks, the
sleeping hippo) through 'files'. The last page (pagina) has no sources at all:
it is drawn in code, stroke by stroke, with the Sketch pencil below.

Usage:
    python tools/build_gen_art.py                       # every part, Pride Lands
    python tools/build_gen_art.py kids tiles            # only some parts
    python tools/build_gen_art.py --world mar           # every part, one world
    python tools/build_gen_art.py --world todos         # the seven worlds of the game
"""

from __future__ import annotations

import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixelize import downsample, make_palette, finish          # noqa: E402
from process_art import estimate_background, key_image          # noqa: E402

SRC = 'art/gen/src'
WORLD = 'art/world/pride'
H = 360
OUTLINE = (26, 18, 30)
ST8 = np.ones((3, 3), bool)
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0


def quantize(rgb, mask, ncol):
    pal = make_palette([(rgb, mask)], ncol)
    q = np.asarray(Image.fromarray(rgb, 'RGB').quantize(palette=pal, dither=Image.Dither.NONE).convert('RGB'))
    out = np.zeros((*mask.shape, 4), np.uint8)
    out[mask, :3] = q[mask]; out[mask, 3] = 255
    return out


def src(name):
    """Where a source picture lives: this world's folder, or the place its
    'files' entry points at (a generic piece reused from another world)."""
    return CFG.get('files', {}).get(name, f'{SRC}/{name}')


LUMA = np.array([0.299, 0.587, 0.114])


def retone(rgb, tone):
    """Recolour float RGB. 'ramp': gradient map, dark to light (with 'keep', how
    much of the original stays); 'sat': saturation kept; 'mul' / 'add': per
    channel; 'haze': [r, g, b, amount], distance fog."""
    if not tone:
        return rgb
    if not isinstance(tone, dict):
        return np.clip(rgb * tone, 0, 255)
    out = np.asarray(rgb, np.float64)
    if 'ramp' in tone:
        ramp = np.array(tone['ramp'], np.float64)
        lo, hi = tone.get('range', [0, 255])
        t = np.clip((out @ LUMA - lo) / (hi - lo), 0, 1) * (len(ramp) - 1)
        i = np.minimum(np.floor(t).astype(int), len(ramp) - 2)
        mapped = ramp[i] + (ramp[i + 1] - ramp[i]) * (t - i)[..., None]
        keep = tone.get('keep', 0.0)
        out = out * keep + mapped * (1 - keep)
    if 'sat' in tone:
        lum = (out @ LUMA)[..., None]
        out = lum + (out - lum) * tone['sat']
    out = out * tone.get('mul', [1, 1, 1]) + tone.get('add', [0, 0, 0])
    if 'haze' in tone:
        *c, k = tone['haze']
        out = out * (1 - k) + np.array(c, np.float64) * k
    return np.clip(out, 0, 255)


def toned(rgb, key):
    """uint8 RGB(A) recoloured with one of this world's tones, if it has it."""
    tone = CFG.get(key)
    if not tone:
        return rgb
    out = rgb.copy()
    out[..., :3] = retone(rgb[..., :3].astype(np.float64), tone).astype(np.uint8)
    return out


def key_white(im):
    """Generated sprites come on flat white. Key it like the magenta pipeline,
    but against white: anything close to the border colour and bright is out."""
    a = np.asarray(im.convert('RGB')).astype(np.float64)
    bg = estimate_background(a)
    return key_image(a, bg)


# --- backgrounds ---------------------------------------------------------------

def build_far():
    if CFG.get('draw'):
        return draw_far()
    im = Image.open(src('bg_far.png')).convert('RGBA')
    f = H / im.height
    rgb, mask = downsample(im, f)
    rgb = toned(rgb, 'far_tone')
    out = quantize(rgb, mask, 48)
    Image.fromarray(out, 'RGBA').save(f'{WORLD}/far.png')
    print('far', out.shape[1], 'x', out.shape[0])


def build_mid():
    if CFG.get('draw'):
        return draw_mid()
    im = Image.open(src('bg_mid.png')).convert('RGB')
    a = np.asarray(im).astype(np.float64)
    rgb, alpha, _ = key_image(a, estimate_background(a))
    # The generator painted faint "ghost" trees floating in the magenta sky.
    # Real trees are joined to the hills by their trunks; keep only shapes that
    # are connected to the bottom of the image.
    solid = alpha >= 0.5
    lab, n = ndimage.label(solid, structure=ST8)
    grounded = set(np.unique(lab[-3:, :])) - {0}
    keep = np.isin(lab, list(grounded))
    keep = ndimage.binary_dilation(keep, ST8, iterations=2) & (alpha > 0)
    alpha = np.where(keep, alpha, 0.0)
    rgba = np.concatenate([rgb, alpha[..., None] * 255], -1).astype(np.uint8)
    f = H / im.height
    rgb2, mask = downsample(Image.fromarray(rgba, 'RGBA'), f)
    rgb2 = toned(rgb2, 'mid_tone')
    if CFG.get('mid_drop'):                      # sit the layer lower on the screen
        d = CFG['mid_drop']
        rgb2 = np.concatenate([np.zeros_like(rgb2[:d]), rgb2[:-d]], 0)
        mask = np.concatenate([np.zeros_like(mask[:d]), mask[:-d]], 0)
    out = quantize(rgb2, mask, 40)
    # Mirror-double so the layer tiles seamlessly in a TileSprite.
    out = np.concatenate([out, out[:, ::-1]], 1)
    Image.fromarray(out, 'RGBA').save(f'{WORLD}/mid.png')
    print('mid', out.shape[1], 'x', out.shape[0])


# --- kids: Keyblade slash ------------------------------------------------------
#
# Each kid's slash comes back from the generator as a 2x2 grid on magenta:
#   ready | wind-up
#   strike | follow-through
# The figures are not inside tidy quadrants (a raised Keyblade crosses the
# middle line), so frames are found as connected shapes instead of by cutting.

SLASH_SRC = 'art/gen/src/slash'
ATTACK_OUT = 'art/gen/attack'
SLASH_CHARS = ['Baltazar', 'Francisco', 'Jo', 'Olimpia', 'Pedro', 'Sara']


def find_figures(alpha, n, by_x=False, min_ratio=0.2):
    """The n biggest shapes, with stray bits (a dangling keychain, a blade tip
    the generator drew detached) given to the nearest of them."""
    solid = alpha >= 0.5
    lab, cnt = ndimage.label(solid, structure=ST8)
    sizes = np.bincount(lab.ravel()); sizes[0] = 0
    order = list(np.argsort(sizes)[::-1][:n])
    if len(order) < n or sizes[order[-1]] < min_ratio * sizes[order[0]]:
        raise SystemExit(f'expected {n} figures, found sizes {sorted(sizes)[-6:]}')
    boxes = ndimage.find_objects(lab)
    owner = np.zeros_like(lab)
    for i, k in enumerate(order):
        owner[lab == k] = i + 1
    for k in range(1, cnt + 1):
        if k in order or sizes[k] < 40:
            continue
        sy, sx = boxes[k - 1]
        cy, cx = (sy.start + sy.stop) / 2, (sx.start + sx.stop) / 2
        best, bd = None, 1e9
        for i, j in enumerate(order):
            by, bx = boxes[j - 1]
            dy = max(by.start - cy, 0, cy - by.stop)
            dx = max(bx.start - cx, 0, cx - bx.stop)
            if dx + dy < bd:
                best, bd = i, dx + dy
        if bd < 60:
            owner[lab == k] = best + 1
    # Reading order: top row, then bottom row; left to right within a row.
    cents = []
    for i in range(n):
        ys, xs = np.where(owner == i + 1)
        cents.append((ys.mean(), xs.mean(), i))
    mid = alpha.shape[0] / 2
    cents.sort(key=(lambda c: c[1]) if by_x else (lambda c: (c[0] > mid, c[1])))
    return owner, [c[2] + 1 for c in cents]


def feet(mask):
    """(left edge of the back foot, bottom row) of a figure facing right. The
    Keyblade is always in front, so the back edge of the feet is a stable
    reference even when the blade sweeps down past the knees."""
    ys, xs = np.where(mask)
    y0, y1 = ys.min(), ys.max()
    band = mask[y1 - int((y1 - y0) * 0.12):y1 + 1]
    cols = np.where(band.any(0))[0]
    left = int(cols.min())
    # Bottom row measured on the back half only (blade tips can dip lower).
    back = mask[:, left:left + max(4, (xs.max() - left) // 3)]
    return left, int(np.where(back.any(1))[0].max()), cols


def build_slash(char):
    p = f'{SLASH_SRC}/{char.lower()}.png'
    if not os.path.exists(p):
        print('  no slash for', char)
        return
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.float64)
    rgb, alpha, _ = key_image(a, estimate_background(a))
    owner, ids = find_figures(alpha, 4)
    figs = []
    for k in ids:
        m = ndimage.binary_dilation(owner == k, ST8, iterations=2) & (alpha > 0)
        left, bottom, cols = feet(owner == k)
        figs.append(dict(mask=m, left=left, bottom=bottom, cols=cols))
    # Feet centre measured on the ready pose (blade held high, nothing near the
    # feet), then carried to the other frames as an offset from the back foot.
    d = (figs[0]['cols'].min() + figs[0]['cols'].max()) / 2 - figs[0]['left']
    L = R = T = B = 0
    for f in figs:
        ys, xs = np.where(f['mask'])
        f['ax'] = int(round(f['left'] + d)); f['ay'] = f['bottom']
        f['box'] = (xs.min(), ys.min(), xs.max(), ys.max())
        L = max(L, f['ax'] - xs.min()); R = max(R, xs.max() - f['ax'])
        T = max(T, f['ay'] - ys.min()); B = max(B, ys.max() - f['ay'])
    fw, fh = L + R + 1, T + B + 1
    rgba = np.concatenate([rgb, alpha[..., None] * 255], -1).astype(np.uint8)
    strip = np.zeros((fh, fw * len(figs), 4), np.uint8)
    for i, f in enumerate(figs):
        x0, y0, x1, y1 = f['box']
        crop = rgba[y0:y1 + 1, x0:x1 + 1].copy()
        crop[~f['mask'][y0:y1 + 1, x0:x1 + 1]] = 0
        ox, oy = i * fw + L - (f['ax'] - x0), T - (f['ay'] - y0)
        region = strip[oy:oy + crop.shape[0], ox:ox + crop.shape[1]]
        sel = crop[..., 3] > 0
        region[sel] = crop[sel]
    os.makedirs(ATTACK_OUT, exist_ok=True)
    Image.fromarray(strip, 'RGBA').save(f'{ATTACK_OUT}/{char}.png')
    json.dump({'frame': [int(fw), int(fh)], 'anchor': [int(L), int(T)],
               'frames': ['ready', 'windup', 'strike', 'follow'],
               'source': p}, open(f'{ATTACK_OUT}/{char}.json', 'w'), indent=2)
    print(f'  {char}: 4 frames {fw}x{fh}, feet at {L},{T}')


def build_kids():
    for c in SLASH_CHARS:
        build_slash(c)


# --- enemies and the friend ----------------------------------------------------
#
# 3x2 grids of six frames on magenta, side view facing right. Frames 0-3 are the
# walk/run cycle; 4 and 5 are poses (see SPRITES). Everything is scaled by one
# factor per sheet (from the walk frames' median height), so poses keep their
# true size relative to the walk, and each frame stands bottom-centre in a
# shared cell -- the game's sprites use origin (0.5, 1).

SPRITES_PRIDE = {
    'shadow': dict(src='shadow_sheet.png', height=34, colors=14, body=[16, 26], lift={5: 8}, inky=True,
                   anims={'walk': [0, 3], 'lunge': [5, 5]}, poses={'crouch': 4},
                   fps={'walk': 8, 'lunge': 1}, puddle=True),
    'hyena': dict(src='hyena_sheet.png', height=36, colors=22, body=[40, 26],
                  anims={'walk': [0, 3]}, poses={'crouch': 4, 'rest': 5}, fps={'walk': 10}),
    'simba': dict(src='simba_sheet.png', height=30, colors=22, body=[30, 22], lift={5: 6},
                  anims={'walk': [0, 3]}, poses={'crouch': 4, 'pounce': 5}, fps={'walk': 10}),
}
SPRITES_ARENDELLE = {
    'wolf': dict(src='wolf_sheet.png', height=38, colors=20, body=[40, 26],
                 anims={'walk': [0, 3]}, poses={'crouch': 4, 'rest': 5}, fps={'walk': 10}),
    'olaf': dict(src='olaf_sheet.png', height=38, colors=18, body=[20, 30], lift={5: 6},
                 anims={'walk': [0, 3]}, poses={'throw': 4, 'air': 5}, fps={'walk': 9}),
}
SPRITES_SEOUL = {
    'demon': dict(src='demon_sheet.png', height=38, colors=20, body=[22, 30],
                  anims={'walk': [0, 3]}, poses={'crouch': 4, 'rest': 5}, fps={'walk': 10}),
    'derpy': dict(src='derpy_sheet.png', height=32, colors=22, body=[30, 22], lift={5: 6},
                  anims={'walk': [0, 3]}, poses={'crouch': 4, 'pounce': 5}, fps={'walk': 10}),
}
SPRITES_SPIDER = {
    'goblin': dict(src='goblin_sheet.png', height=36, colors=20, body=[24, 28],
                   anims={'walk': [0, 3]}, poses={'crouch': 4, 'rest': 5}, fps={'walk': 10}),
}

# Per-world sources and settings. Each world reads art/gen/<src> and writes
# art/world/<id>. Terrain: (level letter, texture, colours, tone, top edge),
# top edge 'lip' = the generated ground edge + fringe, 'rim' = a lit rim.
WORLDS = {
    'pride': dict(src='art/gen/src', out='art/world/pride', sprites=SPRITES_PRIDE,
                  terrain=[('G', 'earth_tex.png', 14, None, 'lip'),
                           ('R', 'rock_tex.png', 14, [0.96, 0.84, 0.74], 'rim')],
                  slippery=[], trees=('acacias.png', [118, 138, 112], 22), shared_from=None,
                  # the hippo bounce pad is bigger than a snow pad; crumbling
                  # sandstone is the platform art, cracked (see cracked_platform)
                  bounce_w=58, crumble_src='platform.png',
                  # the hippo's pink belly and cheeks are too close to magenta
                  # for the colour key: cut it out by its outline instead
                  bounce_key='flood'),
    'arendelle': dict(src='art/gen/arendelle', out='art/world/arendelle', sprites=SPRITES_ARENDELLE,
                      terrain=[('G', 'earth_tex.png', 14, None, 'lip'),
                               ('R', 'ice_tex.png', 14, {'mul': [0.86, 0.92, 0.98], 'sat': 0.62}, 'rim'),
                               ('I', 'lake_tex.png', 12, None, 'rim')],
                      slippery=['I'], trees=('pines.png', [134, 156, 120], 20), shared_from='pride'),
    # World 3, the K-pop demon hunters' city: tiled hanok roofs over brick,
    # glass towers, neon platforms, speaker bounce pads and beat platforms.
    'seoul': dict(src='art/gen/seoul', out='art/world/seoul', sprites=SPRITES_SEOUL,
                  terrain=[('G', 'earth_tex.png', 14, {'mul': [1.3, 1.22, 1.3], 'sat': 1.0}, 'lip'),
                           ('R', 'rock_tex.png', 16, None, 'rim')],
                  slippery=[], trees=('decor.png', [126, 84, 136], 22), shared_from='pride',
                  bounce_w=50, bounce_key='flood', crumble_src='platform.png', beat=True),
    # World 4, the spider hero's city: sunny rooftops of brick under stone
    # parapets, stone towers, steel girders and a web trampoline.
    'spider': dict(src='art/gen/spider', out='art/world/spider', sprites=SPRITES_SPIDER,
                   terrain=[('G', 'earth_tex.png', 14, None, 'lip'),
                            ('R', 'rock_tex.png', 16, None, 'rim')],
                   slippery=[], trees=('decor.png', [118, 150, 92], 22), shared_from='pride',
                   bounce_w=52, crumble_src='platform.png', platform='girder', bounce_unpink=True,
                   trees_min_ratio=0.08),                 # the antenna mast is thin
    # ----- the seven worlds of "El libro sin colores" -----
    # 1. A garden seen by tiny children.
    'jardin': dict(src='art/gen/jardin', out='art/world/jardin', sprites={},
                   terrain=[('G', 'earth_tex.png', 32, None, 'lip'),
                            ('R', 'rock_tex.png', 16, {'sat': 0.86, 'mul': [0.94, 0.94, 0.96]}, 'rim')],
                   slippery=[], trees=('decor.png', [150, 112, 126], 22),
                   seam=9, bounce_w=54, crumble_src='platform.png',
                   mid_tone={'haze': [150, 214, 196, 0.42]}, mid_drop=46),
    # 2. The orange savanna: earth, sandstone, acacias and the hippo stay.
    'sabana': dict(src='art/gen/sabana2', out='art/world/sabana', sprites={},
                   files={n: f'art/gen/src/{n}' for n in ('bg_mid.png', 'earth_tex.png', 'rock_tex.png', 'ground_lip.png',
                                                          'platform.png', 'acacias.png', 'bounce_src.png')},
                   terrain=[('G', 'earth_tex.png', 14, None, 'lip'),
                            ('R', 'rock_tex.png', 14, [0.96, 0.84, 0.74], 'rim')],
                   slippery=[], trees=('acacias.png', [118, 138, 112], 22),
                   bounce_w=58, bounce_key='flood', crumble_src='platform.png',
                   platform_tone={'mul': [0.86, 0.74, 0.7]},
                   far_tone={'haze': [255, 222, 176, 0.2]}, mid_tone={'haze': [240, 176, 104, 0.22]}),
    # 3. Ice-cream mountains: the snow becomes whipped cream over chocolate,
    # the ice bricks wafer, the frozen lake mint ice (slippery).
    'helado': dict(src='art/gen/helado2', out='art/world/helado', sprites={},
                   files={n: f'art/gen/arendelle/{n}' for n in ('earth_tex.png', 'ice_tex.png', 'lake_tex.png', 'ground_lip.png',
                                                                'platform.png', 'crumble.png')},
                   terrain=[('G', 'earth_tex.png', 14, {'ramp': [[52, 28, 32], [98, 56, 50], [150, 96, 78], [226, 178, 150]], 'range': [10, 190]}, 'lip'),
                            ('R', 'ice_tex.png', 14, {'ramp': [[150, 88, 48], [206, 138, 76], [240, 188, 116], [255, 232, 180]], 'range': [90, 235]}, 'rim'),
                            ('I', 'lake_tex.png', 12, {'ramp': [[36, 128, 128], [84, 190, 178], [160, 232, 212], [238, 255, 248]], 'range': [70, 240]}, 'rim')],
                   lip_tone={'ramp': [[60, 32, 36], [112, 64, 56], [236, 122, 160], [255, 196, 210], [255, 250, 240]], 'range': [40, 250]},
                   platform_tone={'ramp': [[60, 28, 44], [214, 92, 134], [250, 160, 186], [255, 212, 218], [255, 252, 244]], 'range': [20, 250]},
                   crumble_tone={'ramp': [[70, 38, 30], [158, 90, 46], [200, 130, 66], [232, 170, 98], [255, 226, 168]], 'range': [20, 250]},
                   bounce='jelly',
                   slippery=['I'], trees=('decor.png', [138, 112, 122], 22),
                   platform_rim=True, mid_tone={'haze': [250, 216, 224, 0.45]}),
    # 4. Under a sea of ink.
    'mar': dict(src='art/gen/mar', out='art/world/mar', sprites={},
                terrain=[('G', 'earth_tex.png', 26, {'mul': [0.6, 0.62, 0.78], 'sat': 0.85}, 'lip'),
                         ('R', 'rock_tex.png', 16, {'mul': [0.92, 0.88, 0.94]}, 'rim')],
                slippery=[], trees=('decor.png', [150, 110, 66], 22),
                trees_tone={'haze': [92, 164, 204, 0.24]},
                seam=9, bounce_w=54, bounce_key='flood', platform='coral', crumble_src='platform.png',
                mid_tone={'haze': [128, 186, 222, 0.42]}),
    # 5. The musical city: a keyboard for a pavement, neon slabs on the beat.
    'ciudad': dict(src='art/gen/ciudad2', out='art/world/ciudad', sprites={},
                   files={n: f'art/gen/seoul/{n}' for n in ('earth_tex.png', 'rock_tex.png', 'platform.png', 'bounce_src.png')},
                   terrain=[('G', 'earth_tex.png', 14, {'mul': [1.35, 1.15, 1.75], 'sat': 1.0}, 'lip'),
                            ('R', 'rock_tex.png', 16, {'mul': [1.05, 0.92, 1.2]}, 'rim')],
                   trees_drop=[255, 140, 110, 60], lip='piano', slippery=[], trees=('decor.png', [140, 98, 132], 24),
                   bounce_w=50, bounce_key='flood', crumble_src='platform.png', beat=True,
                   platform_tone={'mul': [1.3, 1.22, 1.45], 'add': [16, 12, 30]},
                   far_tone={'haze': [156, 136, 212, 0.36]}, mid_tone={'haze': [112, 100, 184, 0.36]}),
    # 6. Red roofs and kites: clay roof tiles over brick.
    'tejados': dict(src='art/gen/tejados2', out='art/world/tejados', sprites={},
                    files={'earth_tex.png': 'art/gen/spider/earth_tex.png', 'ground_lip.png': 'art/gen/seoul/ground_lip.png'},
                    terrain=[('G', 'earth_tex.png', 14, {'mul': [0.9, 0.84, 0.86]}, 'lip'),
                             ('R', 'rock_tex.png', 18, {'mul': [0.97, 0.9, 0.82]}, 'rim')],
                    lip_tone={'ramp': [[44, 16, 20], [128, 42, 32], [204, 78, 46], [240, 128, 70], [255, 206, 142]], 'range': [8, 190]},
                    lip_rim=[255, 208, 146], slippery=[], trees=('decor.png', [122, 132, 90], 22), trees_min_ratio=0.08,
                    platform='bunting', bounce='trampoline', crumble_src='platform.png', kite=True,
                    far_tone={'haze': [255, 214, 170, 0.22]}, mid_tone={'haze': [246, 178, 138, 0.3]}),
    # 7. The last page: pencil on paper, all of it drawn in code.
    'pagina': dict(src='art/gen/pagina', out='art/world/pagina', sprites={}, draw=True,
                   terrain=[('G', 'paper_ruled', 20, None, 'lip'), ('R', 'paper_blocks', 18, None, 'rim')],
                   lip='paper', platform='pencil', bounce='spring', slippery=[]),
}
GAME_WORLDS = ['jardin', 'sabana', 'helado', 'mar', 'ciudad', 'tejados', 'pagina']
CFG = WORLDS['pride']


def puddle_frame(w, h):
    """The melted Shadow: a flat pool of darkness with two eyes peeking out."""
    out = np.zeros((h, w, 4), np.uint8)
    cx, rw, rh = w / 2 - 0.5, min(w / 2 - 1, 13), 3.2
    yy, xx = np.mgrid[0:h, 0:w]
    cy = h - 1 - rh
    d = ((xx - cx) / rw) ** 2 + ((yy - cy) / rh) ** 2
    out[d <= 1.0] = (*OUTLINE, 255)
    out[d <= 0.55] = (44, 30, 58, 255)
    for ex in (-3, 2):
        out[int(cy) - 1, int(cx) + ex:int(cx) + ex + 2] = (255, 226, 92, 255)
    return out


def inky(rgb):
    """Heartless black: every dark pixel onto one cold indigo ramp (keying
    leaves a warm magenta cast on dark edges), the glowing eyes untouched."""
    a = rgb.astype(np.float64)
    lum = a @ np.array([0.299, 0.587, 0.114])
    eye = (a[..., 0] > 150) & (a[..., 1] > 120) & (a[..., 2] < a[..., 1] * 0.8)
    ramp = np.stack([lum * 0.78 + 6, lum * 0.66 + 4, lum * 1.05 + 14], -1)
    out = np.where(eye[..., None], a, ramp)
    return np.clip(out, 0, 255).astype(np.uint8)


def build_sprite(name, cfg):
    p = f'{SRC}/{cfg["src"]}'
    if not os.path.exists(p):
        print('  no source for', name)
        return None
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.float64)
    rgb, alpha, _ = key_image(a, estimate_background(a))
    owner, ids = find_figures(alpha, 6)
    # Reading order for a 3x2 grid is what find_figures already returns.
    rgba = np.concatenate([rgb, alpha[..., None] * 255], -1).astype(np.uint8)
    crops = []
    for k in ids:
        m = ndimage.binary_dilation(owner == k, ST8, iterations=2) & (alpha > 0)
        ys, xs = np.where(m)
        y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
        c = rgba[y0:y1 + 1, x0:x1 + 1].copy()
        c[~m[y0:y1 + 1, x0:x1 + 1]] = 0
        crops.append(Image.fromarray(c, 'RGBA'))
    walk_h = float(np.median([c.height for c in crops[:4]]))
    f = (cfg['height'] - 2) / walk_h
    raw = [downsample(c, f) for c in crops]
    if cfg.get('inky'):
        raw = [(inky(r), m) for r, m in raw]
    pal = make_palette(raw, cfg['colors'])
    done = [finish(r, m, pal, OUTLINE) for r, m in raw]
    # Trim each frame to its pixels, then sit it bottom-centre in one cell.
    trimmed = []
    for px in done:
        ys, xs = np.where(px[..., 3] > 0)
        trimmed.append(px[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    lift = cfg.get('lift', {})
    cw = max(t.shape[1] for t in trimmed) + 2
    ch = max(t.shape[0] + lift.get(i, 0) for i, t in enumerate(trimmed)) + 1
    cw += cw % 2                                    # even, so 'centre' is exact
    frames = []
    for i, t in enumerate(trimmed):
        cell = np.zeros((ch, cw, 4), np.uint8)
        h, w = t.shape[:2]
        ox, oy = (cw - w) // 2, ch - h - lift.get(i, 0)
        cell[oy:oy + h, ox:ox + w] = t
        frames.append(cell)
    meta = {'frame': [cw, ch], 'body': cfg['body'], 'anims': cfg['anims'],
            'fps': cfg.get('fps', {}), 'source': 'generated'}
    meta.update(cfg.get('poses', {}))
    if cfg.get('puddle'):
        frames.append(puddle_frame(cw, ch))
        meta['puddle'] = len(frames) - 1
    Image.fromarray(np.concatenate(frames, 1), 'RGBA').save(f'{WORLD}/{name}.png')
    print(f'  {name}: {len(frames)} frames {cw}x{ch}')
    return meta


def build_sprites():
    path = f'{WORLD}/sprites.json'
    # The new worlds have no creatures of their own: they live in art/cast.
    sprites = json.load(open(path)) if CFG['sprites'] and os.path.exists(path) else {}
    for name, cfg in CFG['sprites'].items():
        meta = build_sprite(name, cfg)
        if meta:
            sprites[name] = meta
    json.dump(sprites, open(path, 'w'), indent=2)


# --- ground tiles ----------------------------------------------------------------
#
# Earth and rock are generated seamless textures, 128px square on screen. A
# terrain tile shows the 16x16 piece of the texture under its world position
# (8x8 variants), so the ground reads as one continuous painted surface rather
# than a stamp repeated every 16px. Each tile kind (top/side/corner) is the
# texture plus an edge treatment: golden grass on dirt tops, a sunlit rim on
# rock tops, a shaded lip on walls.
#
# Index = terrain base + kind * V*V + (y % V) * V + (x % V); see js/level.js.

TILE = 16
V = 8                                   # variants per axis -> 128px texture period
KINDS = 8                               # top single/left/mid/right, wall L/R, inside x2
TILES_COLS = 16


def seamless(img, sharp=2.5):
    """Make a texture wrap: blend it with a half-shifted copy of itself, the
    copy taking over near the edges (where its content is the continuous
    middle of the original)."""
    h, w = img.shape[:2]
    sh = np.roll(np.roll(img, h // 2, 0), w // 2, 1)
    yy, xx = np.mgrid[0:h, 0:w]
    wy = np.minimum(yy + 0.5, h - yy - 0.5) / (h / 2)
    wx = np.minimum(xx + 0.5, w - xx - 0.5) / (w / 2)
    wgt = np.clip(np.minimum(wx, wy) * sharp, 0, 1)[..., None]
    return img * wgt + sh * (1 - wgt)


def texture(name, ncol):
    if name in DRAWN_TEXTURES:
        return DRAWN_TEXTURES[name]().astype(np.float64)
    im = Image.open(src(name)).convert('RGB')
    s = min(im.size)
    im = im.crop((0, 0, s, s)).resize((TILE * V, TILE * V), Image.BOX)
    a = seamless(np.asarray(im).astype(np.float64), CFG.get('seam', 2.5))
    rgb = np.clip(a, 0, 255).astype(np.uint8)
    q = quantize(rgb, np.ones(rgb.shape[:2], bool), ncol)
    return q[..., :3].astype(np.float64)


def grass_strip():
    """Golden grass band, keyed, TILE*V wide and wrapping, with its alpha."""
    im = Image.open(f'{SRC}/grass_strip.png').convert('RGB')
    a = np.asarray(im).astype(np.float64)
    rgb, alpha, _ = key_image(a, estimate_background(a))
    # The real band is the longest run of nearly-solid rows (the generator
    # also painted a faint ghost of it higher up); its tufts are the rows
    # just above, up to where coverage dies out.
    cov = (alpha > 0.5).mean(1)
    best, run, start = (0, 0), 0, 0
    for y, c in enumerate(cov > 0.6):
        if c:
            if not run: start = y
            run += 1
            if run > best[1] - best[0]: best = (start, y + 1)
        else:
            run = 0
    y0, y1 = best[0], best[1] - 1
    while y0 > 0 and cov[y0 - 1] > 0.03:
        y0 -= 1
    band = np.concatenate([rgb, alpha[..., None] * 255], -1)[y0:y1 + 1].astype(np.uint8)
    # Keep the band's real proportions: scale so it spans the texture width
    # twice (so a tuft is a few pixels wide), then wrap it.
    h = band.shape[0]
    f = (TILE * V * 2) / band.shape[1]
    rgb2, mask = downsample(Image.fromarray(band, 'RGBA'), f)
    rgb2, mask = rgb2[:, :TILE * V], mask[:, :TILE * V]
    q = quantize(rgb2, mask, 10)
    # Only the top 9 rows are used: tufts + the dense part of the band.
    solid_rows = np.where(mask.mean(1) > 0.9)[0]
    top = max(0, (solid_rows.min() if len(solid_rows) else 0) - 4)
    q = q[top:top + 9]
    return q


FRINGE = 8               # grass tips drawn above the ground surface, behind the kid


def lip_strip():
    """The generated top edge of the ground -- tall golden grass, the dark
    shadow it casts, the first band of soil -- (TILE + FRINGE) rows tall and
    wrapping every TILE*V pixels. The top FRINGE rows are the grass tips, which
    the game draws above the surface (art/world/pride/grass_fringe.png); the
    rest is painted into the top ground tiles. Returns (tile_part, fringe), or
    the thin grass strip and None when there's no lip source."""
    if CFG.get('lip'):
        return DRAWN_LIPS[CFG['lip']]()
    p = src('ground_lip.png')
    if not os.path.exists(p):
        return grass_strip(), None
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.float64)
    bg = np.median(a[:8].reshape(-1, 3), 0)          # only the top is magenta
    rgb, alpha, _ = key_image(a, bg)
    solid = alpha > 0.5
    cov = solid.mean(1)
    y_top = int(np.where(cov > 0.02)[0].min())
    lum = rgb @ np.array([0.299, 0.587, 0.114])
    rowl = np.array([lum[y][solid[y]].mean() if solid[y].any() else 255 for y in range(a.shape[0])])
    lo, hi = y_top + 20, y_top + int(0.75 * (a.shape[0] - y_top))
    y_dark = lo + int(np.argmin(rowl[lo:hi]))          # the shadow under the grass
    y_end = y_dark + int((y_dark - y_top) * 0.2)
    band = np.concatenate([rgb, alpha[..., None] * 255], -1)[y_top:y_end + 1]
    band = np.clip(band, 0, 255).astype(np.uint8)
    rows = TILE + FRINGE
    rgb2, mask = downsample(Image.fromarray(band, 'RGBA'), rows / band.shape[0])
    rgb2, mask = rgb2[:rows], mask[:rows]
    # Averaging thin blades turns them to olive mush: sharpen and brighten.
    f = rgb2.astype(np.float64)
    blur = ndimage.uniform_filter(f, size=(3, 3, 1))
    f = np.clip((f + (f - blur) * 1.1) * 1.1, 0, 255)
    rgb2 = f.astype(np.uint8)
    # Half the period, then mirrored: a mirrored pair wraps with no seam.
    half = TILE * V // 2
    rgb2, mask = rgb2[:, :half], mask[:, :half]
    rgb2 = np.concatenate([rgb2, rgb2[:, ::-1]], 1)
    mask = np.concatenate([mask, mask[:, ::-1]], 1)
    q = quantize(toned(rgb2, 'lip_tone'), mask, 14)
    if CFG.get('lip_rim'):                       # a sunlit line right under the feet
        on = q[FRINGE, :, 3] > 0
        q[FRINGE, on, :3] = CFG['lip_rim']
    return q[FRINGE:], q[:FRINGE]


def edge_tiles(tex, top_fn, wall_shade, side_fn=None):
    """All KINDS x V x V tiles for one terrain. side_fn(piece, vy, left, right)
    draws the walls instead of the straight dark outline."""
    out = []
    P = TILE * V
    for kind in range(KINDS):
        top = kind <= 3
        left = kind in (0, 1, 4)
        right = kind in (0, 3, 5)
        for vy in range(V):
            for vx in range(V):
                t = np.zeros((TILE, TILE, 4), np.uint8)
                piece = tex[vy * TILE:(vy + 1) * TILE, vx * TILE:(vx + 1) * TILE].copy()
                if side_fn:
                    side_fn(piece, vy, left, right)
                else:
                    if left:
                        piece[:, 0] = OUTLINE; piece[:, 1:3] *= wall_shade
                    if right:
                        piece[:, -1] = OUTLINE; piece[:, -3:-1] *= wall_shade
                t[..., :3] = np.clip(piece, 0, 255).astype(np.uint8); t[..., 3] = 255
                if top:
                    top_fn(t, vx)
                if top and left:
                    t[0, 0:2, 3] = 0; t[1, 0, 3] = 0
                if top and right:
                    t[0, -2:, 3] = 0; t[1, -1, 3] = 0
                out.append(t)
    return out


def build_tiles():
    terr = CFG['terrain']
    need = [t[1] for t in terr]
    missing = [n for n in need if n not in DRAWN_TEXTURES and not os.path.exists(src(n))]
    if missing:
        print('  tiles: missing sources', missing)
        return
    texes = {}
    for letter, name, ncol, tone, _ in terr:
        texes[letter] = np.clip(retone(texture(name, ncol), tone), 0, 255)
    grass, fringe = lip_strip()
    gh = grass.shape[0]
    if fringe is not None:
        Image.fromarray(fringe, 'RGBA').save(f'{WORLD}/grass_fringe.png')
    yy, xx = np.mgrid[0:TILE, 0:TILE]

    def grass_top(t, vx):
        g = grass[:, vx * TILE:(vx + 1) * TILE]
        sel = g[..., 3] > 0
        # Above the dense line, a pixel with no grass is open sky.
        dense = np.where((g[..., 3] > 0).mean(1) > 0.9)[0]
        cut = dense.min() if len(dense) else 3
        sky = ~sel.copy(); sky[cut:] = False
        if gh >= TILE:
            # The lip's own soil fades into the earth texture over its last
            # rows (ordered dither), so the two never meet at a hard line.
            fade = (yy >= TILE - 5) & (BAYER[yy % 4, xx % 4] < (yy - (TILE - 6)) / 6.0)
            if not CFG.get('lip'):               # a drawn edge has its own alpha
                sel = sel & ~fade
        t[:gh][sel] = g[sel]
        t[:gh][sky] = 0
        # a dark root line where a thin grass strip meets the earth
        if gh < TILE:
            t[gh, :, :3] = (t[gh, :, :3] * 0.72).astype(np.uint8)

    def rock_top(t, vx):
        hi = np.clip(t[0:2, :, :3].astype(np.float64) * [1.25, 1.22, 1.15] + 12, 0, 255)
        t[0:2, :, :3] = hi.astype(np.uint8)
        t[2, :, :3] = (t[2, :, :3] * 0.8).astype(np.uint8)

    if CFG.get('draw'):
        rock_top = paper_rock_top
    side = paper_side if CFG.get('draw') else None
    tiles, bases = [], {}
    per = KINDS * V * V
    for letter, _, _, _, top in terr:
        bases[letter] = len(tiles)
        tiles += edge_tiles(texes[letter], grass_top if top == 'lip' else rock_top, 0.72, side)
    # One-way ledge tiles (hidden in the game when platform art exists): a thin
    # slab shaded in the first rocky terrain's own colours.
    rocky = next((texes[t[0]] for t in terr if t[4] == 'rim'), texes[terr[0][0]])
    cols = rocky.reshape(-1, 3)
    lum = cols @ np.array([0.299, 0.587, 0.114])
    order = np.argsort(lum)
    pick = lambda q: cols[order[int(q * (len(order) - 1))]]
    shade = [pick(0.97), pick(0.85), pick(0.6), pick(0.55), pick(0.5), pick(0.3), pick(0.15)]
    rng = np.random.default_rng(3)
    for kind in range(4):
        left, right = kind in (0, 1), kind in (0, 3)
        t = np.zeros((TILE, TILE, 4), np.uint8)
        for y, col in enumerate(shade):
            t[y, :, :3] = col.astype(np.uint8)
        speck = rng.random((3, TILE)) < 0.12
        t[2:5][speck, :3] = shade[5].astype(np.uint8)
        t[0:7, :, 3] = 255
        t[7, 2:TILE - 2, :3] = OUTLINE; t[7, 2:TILE - 2, 3] = 255
        if left:
            t[0:7, 0, 3] = 0; t[0, 1, 3] = 0; t[6, 1, 3] = 0; t[1:6, 1, :3] = OUTLINE
        if right:
            t[0:7, -1, 3] = 0; t[0, -2, 3] = 0; t[6, -2, 3] = 0; t[1:6, -2, :3] = OUTLINE
        tiles.append(t)
    rows = (len(tiles) + TILES_COLS - 1) // TILES_COLS
    sheet = np.zeros((rows * TILE, TILES_COLS * TILE, 4), np.uint8)
    for i, t in enumerate(tiles):
        y, x = divmod(i, TILES_COLS)
        sheet[y * TILE:(y + 1) * TILE, x * TILE:(x + 1) * TILE] = t
    Image.fromarray(sheet, 'RGBA').save(f'{WORLD}/tiles.png')
    n = len(terr)
    layout = {'variants': V, 'kindStride': V * V, 'terrain': bases,
              'ledge': n * per, 'solidMax': n * per - 1, 'count': len(tiles),
              'fringe': FRINGE if fringe is not None else 0,
              # Index ranges you slide on (a frozen lake).
              'slippery': [[bases[l], bases[l] + per - 1] for l in CFG['slippery']]}
    path, world = world_meta()
    world['tileset'] = layout
    json.dump(world, open(path, 'w'), indent=2)
    print(f'  tiles: {len(tiles)} in a {TILES_COLS}x{rows} grid', layout)


# --- scenery: platforms, trees, save point, Keyhole -------------------------------

PLATFORM_H = 28          # floating platform height on screen, grass to roots
BOUNCE_W = 44
CHEST_H = 22
GEM_H = 18
SAVE_W = 56
KEYHOLE_H = 76


def load_keyed(name, top_bg=False):
    a = np.asarray(Image.open(src(name)).convert('RGB')).astype(np.float64)
    bg = np.median(a[:8].reshape(-1, 3), 0) if top_bg else estimate_background(a)
    rgb, alpha, _ = key_image(a, bg)
    return rgb, alpha


def cut_figure(rgb, alpha, owner, k):
    m = ndimage.binary_dilation(owner == k, ST8, iterations=2) & (alpha > 0)
    ys, xs = np.where(m)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    rgba = np.concatenate([rgb, alpha[..., None] * 255], -1)[y0:y1 + 1, x0:x1 + 1]
    rgba = np.clip(rgba, 0, 255).astype(np.uint8)
    rgba[~m[y0:y1 + 1, x0:x1 + 1]] = 0
    return rgba


def pixel_sprite(rgba, f, ncol, outline=True):
    rgb, mask = downsample(Image.fromarray(rgba, 'RGBA'), f)
    pal = make_palette([(rgb, mask)], ncol)
    if outline:
        px = finish(rgb, mask, pal, OUTLINE)
    else:
        px = quantize(rgb, mask, ncol)
    ys, xs = np.where(px[..., 3] > 0)
    return px[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def world_meta():
    p = f'{WORLD}/world.json'
    return p, (json.load(open(p)) if os.path.exists(p) else {'tile': TILE})


def platform_pieces(src):
    """Cut a generated platform into same-height pieces: (left cap, 48px
    wrapping middle, right cap, surface row)."""
    rgb, alpha = load_keyed(src)
    owner, ids = find_figures(alpha, 1)
    fig = cut_figure(rgb, alpha, owner, ids[0])
    px = pixel_sprite(fig, (PLATFORM_H - 2) / fig.shape[0], 18)
    solid = px[..., 3] > 0
    h, w = solid.shape
    # Walking surface: the first row the slab fills nearly edge to edge (the
    # grass tufts above it are decoration the feet stand in front of).
    inner = solid[:, 4:w - 4]
    surface = int(np.where(inner.mean(1) > 0.85)[0].min())
    left, right = px[:, 0:TILE], px[:, w - TILE:w]
    c = w // 2
    mid = px[:, c - 12:c + 12]
    mid = np.concatenate([mid, mid[:, ::-1]], 1)            # 48px, wraps
    return left, mid, right, surface


def girder_pieces():
    """World 4's steel I-beam, drawn straight at pixel size (the generators
    kept drawing it tilted, then flagged it): (left cap, 48px wrapping
    middle, right cap, surface row), 26px tall with the dark outline."""
    C = {'hi': (255, 150, 90), 'top': (226, 86, 46), 'face': (200, 70, 38), 'web': (172, 56, 32),
         'shade': (130, 40, 24), 'deep': (96, 30, 20), 'hole': (52, 22, 20),
         'rivet': (255, 186, 120), 'rivs': (110, 34, 20)}
    H, W = 26, 48 + 32
    g = np.zeros((H, W, 4), np.uint8)
    g[..., 3] = 255
    def fill(y0, y1, x0, x1, c):
        g[y0:y1, x0:x1, :3] = C[c] if c in C else c
    fill(0, H, 0, W, OUTLINE)
    fill(1, H - 1, 0, W, 'web')
    fill(1, 2, 0, W, 'hi'); fill(2, 4, 0, W, 'top'); fill(4, 5, 0, W, 'shade'); fill(5, 6, 0, W, 'deep')
    fill(19, 20, 0, W, 'face'); fill(20, 23, 0, W, 'top'); fill(23, 25, 0, W, 'deep')
    yy, xx = np.mgrid[0:H, 0:W]
    for x0 in range(16, 16 + 48, 24):                    # two bays in the middle piece
        fill(6, 19, x0, x0 + 2, 'face'); fill(6, 19, x0 + 2, x0 + 3, 'shade')
        cx, cy, r = x0 + 13.5, 12, 3.6
        d2 = (xx - cx) ** 2 + (yy - cy) ** 2
        g[d2 <= r * r, :3] = C['hole']
        g[(d2 <= (r + 1) ** 2) & (d2 > r * r) & (yy > cy), :3] = C['face']
    for x in range(4, W - 4, 8):
        for y in (2, 21):
            g[y, x, :3] = C['rivet']; g[y, x + 1, :3] = C['rivs']
    # end caps: a darker end plate with the outline
    for x in (0,):
        fill(1, H - 1, 1, 3, 'shade')
    g[:, 0, :3] = OUTLINE
    left = g[:, 0:16].copy()
    mid = g[:, 16:64].copy()
    right = left[:, ::-1].copy()
    return left, mid, right, 1


def build_platform():
    """Floating platform pieces, all PLATFORM_H tall: single, left cap, three
    middles that wrap, right cap. The game draws a ledge run from these (the
    ledge tiles only provide the collision), and a moving platform is
    left + three middles + right."""
    drawn = {'girder': girder_pieces, 'pencil': pencil_pieces, 'coral': coral_pieces,
             'bunting': bunting_pieces}.get(CFG.get('platform'))
    left, mid, right, surface = drawn() if drawn else platform_pieces('platform.png')
    left, mid, right = (toned(p, 'platform_tone') for p in (left, mid, right))
    if CFG.get('platform_rim'):                  # pale top on a pale sky: close the outline
        for piece in (left, mid, right):
            for x in range(piece.shape[1]):
                ys = np.where(piece[:, x, 3] > 0)[0]
                if len(ys):
                    piece[ys[0], x, :3] = OUTLINE
    h = left.shape[0]
    single = np.concatenate([left[:, :TILE // 2], right[:, TILE // 2:]], 1)
    pieces = [single, left] + [mid[:, i * TILE:(i + 1) * TILE] for i in range(3)] + [right]
    Image.fromarray(np.concatenate(pieces, 1), 'RGBA').save(f'{WORLD}/platform.png')
    # Moving platforms are 5 tiles wide: a kid who holds 'right' through a
    # jump still has room to land.
    mover = ruler() if CFG.get('platform') == 'pencil' else np.concatenate([left, mid, right], 1)
    Image.fromarray(mover, 'RGBA').save(f'{WORLD}/mover.png')
    path, world = world_meta()
    world['platform'] = {'frame': [TILE, h], 'surface': surface, 'mids': 3,
                         'frames': {'single': 0, 'left': 1, 'mid': 2, 'right': 5}}
    world['mover'] = {'size': [mover.shape[1], mover.shape[0]], 'surface': surface}
    json.dump(world, open(path, 'w'), indent=2)
    print(f'  platform: pieces {TILE}x{h}, surface row {surface}')


def build_crumble():
    """Crumbling platform: 4 tiles that crack and drop after you land."""
    if CFG.get('draw'):
        img, surface = paper_strip(), 0
    elif os.path.exists(src('crumble.png')):
        left, mid, right, surface = platform_pieces('crumble.png')
        img = toned(np.concatenate([left, mid[:, :2 * TILE], right], 1), 'crumble_tone')
    else:
        img, surface = cracked_platform()
    Image.fromarray(img, 'RGBA').save(f'{WORLD}/crumble.png')
    path, world = world_meta()
    world['crumble'] = {'size': [img.shape[1], img.shape[0]], 'surface': surface}
    json.dump(world, open(path, 'w'), indent=2)
    print('  crumble:', img.shape[1], 'x', img.shape[0])


def cracked_platform():
    """No generated crumble art: crack this world's own platform instead --
    left cap, two middles, right cap, darkened, with jagged dark cracks."""
    sheet = np.asarray(Image.open(f'{WORLD}/platform.png').convert('RGBA'))
    path, world = world_meta()
    fw = world['platform']['frame'][0]
    piece = lambda i: sheet[:, i * fw:(i + 1) * fw]
    img = np.concatenate([piece(1), piece(2), piece(3), piece(5)], 1).astype(np.int32)
    solid = img[..., 3] > 0
    img[solid, :3] = (img[solid, :3] * 0.86).astype(np.int32)
    rng = np.random.default_rng(11)
    h, w = solid.shape
    for x0 in range(6, w - 4, 11):                      # a crack every ~11px
        x, y = x0 + int(rng.integers(-2, 3)), 1
        while y < h - 2:
            if solid[y, x]:
                img[y, x, :3] = OUTLINE
            y += 1
            x = int(np.clip(x + rng.integers(-1, 2), 1, w - 2))
    surface = world['platform']['surface']
    return img.astype(np.uint8), surface


def build_beat():
    """Beat platforms (World 3): 4 tiles of this world's platform art, two
    frames -- the neon in hot pink for group 1, in cyan for group 2."""
    path, world = world_meta()
    if CFG.get('draw'):
        out = highlighter_strokes()
        Image.fromarray(out, 'RGBA').save(f'{WORLD}/beat.png')
        world['beat'] = {'frame': [out.shape[1] // 2, out.shape[0]], 'surface': 0}
        json.dump(world, open(path, 'w'), indent=2)
        print('  beat:', out.shape[1] // 2, 'x', out.shape[0], 'x2')
        return
    sheet = np.asarray(Image.open(f'{WORLD}/platform.png').convert('RGBA')).astype(np.float64)
    fw = world['platform']['frame'][0]
    piece = lambda i: sheet[:, i * fw:(i + 1) * fw]
    img = np.concatenate([piece(1), piece(2), piece(3), piece(5)], 1)
    rgb, a = img[..., :3], img[..., 3]
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1)
    neon = (a > 0) & (mx > 120) & (sat > 0.35)
    lum = (rgb @ np.array([0.299, 0.587, 0.114])) / 255.0
    frames = []
    solid = a > 0
    # The walking surface: the first two solid rows of each column.
    top = np.zeros_like(solid)
    for x in range(solid.shape[1]):
        ys = np.where(solid[:, x])[0]
        if len(ys) > 2:
            top[ys[0] + 1:ys[0] + 3, x] = True
    for hue in ((255, 70, 170), (60, 230, 255)):
        f = img.copy()
        h = np.array(hue, np.float64)
        # The whole slab leans toward the group's colour, so it reads at a glance...
        f[solid, :3] = f[solid, :3] * 0.7 + h * 0.3
        t = np.clip(lum[neon] * 1.5, 0, 1)[:, None]
        f[neon, :3] = h * (0.55 + 0.45 * t) + 255 * np.clip(t - 0.75, 0, 1) * 1.6
        # ...with a glowing neon top edge you can stand on.
        f[top, :3] = h * 0.75 + 255 * 0.25
        frames.append(np.clip(f, 0, 255))
    out = np.concatenate(frames, 1).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(f'{WORLD}/beat.png')
    world['beat'] = {'frame': [img.shape[1], img.shape[0]], 'surface': world['platform']['surface']}
    json.dump(world, open(path, 'w'), indent=2)
    print('  beat:', img.shape[1], 'x', img.shape[0], 'x2')


STAGE_H = 150


def build_stage():
    """A backdrop behind the Keyhole (World 3's concert stage)."""
    rgb, alpha = load_keyed('stage_src.png')
    lab, n = ndimage.label(alpha >= 0.5, structure=ST8)
    sizes = np.bincount(lab.ravel()); sizes[0] = 0
    big = [k for k in range(1, n + 1) if sizes[k] > 400]          # drop specks
    owner = np.isin(lab, big).astype(int)
    fig = cut_figure(rgb, alpha, owner, 1)
    px = pixel_sprite(fig, (STAGE_H - 2) / fig.shape[0], 28)
    Image.fromarray(px, 'RGBA').save(f'{WORLD}/stage.png')
    path, world = world_meta()
    world['stage'] = {'size': [px.shape[1], px.shape[0]]}
    json.dump(world, open(path, 'w'), indent=2)
    print('  stage:', px.shape[1], 'x', px.shape[0])


def load_flood(name, tol=90):
    """Background = the magenta reachable from the image border; everything
    the dark outline encloses stays, whatever its colour (a pink belly too)."""
    a = np.asarray(Image.open(src(name)).convert('RGB')).astype(np.float64)
    bg = estimate_background(a)
    near = np.linalg.norm(a - bg, axis=2) < tol
    lab, _ = ndimage.label(near, structure=ST8)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    alpha = (~np.isin(lab, list(edge))).astype(np.float64)
    return a, alpha


def build_bounce():
    """Bounce pad (a single sprite; the game squashes it)."""
    if CFG.get('bounce') in DRAWN_BOUNCES:
        return save_piece('bounce', DRAWN_BOUNCES[CFG['bounce']]())
    if CFG.get('bounce_key') == 'flood':
        rgb, alpha = load_flood('bounce_src.png')
    else:
        rgb, alpha = load_keyed('bounce_src.png')
    # Only the pad itself -- no floating sparkles or sleepy Zzz's around it.
    lab, n = ndimage.label(alpha >= 0.5, structure=ST8)
    sizes = np.bincount(lab.ravel()); sizes[0] = 0
    owner = (lab == int(np.argmax(sizes))).astype(int)
    owner = ndimage.binary_fill_holes(owner).astype(int)
    alpha = np.maximum(alpha, owner)
    fig = cut_figure(rgb, alpha, owner, 1)
    px = pixel_sprite(fig, (CFG.get('bounce_w', BOUNCE_W) - 2) / fig.shape[1], 16)
    if CFG.get('bounce_unpink'):
        # A white web over magenta comes out pink: give it back its white.
        f = px[..., :3].astype(np.float64)
        pink = (px[..., 3] > 0) & (np.minimum(f[..., 0], f[..., 2]) - f[..., 1] > 25)
        lum = f @ np.array([0.299, 0.587, 0.114])
        px[pink, :3] = np.clip(np.stack([lum[pink] * 1.25 + 20] * 3, -1), 0, 255).astype(np.uint8)
    px = toned(px, 'bounce_tone')
    Image.fromarray(px, 'RGBA').save(f'{WORLD}/bounce.png')
    path, world = world_meta()
    world['bounce'] = {'size': [px.shape[1], px.shape[0]]}
    json.dump(world, open(path, 'w'), indent=2)
    print('  bounce:', px.shape[1], 'x', px.shape[0])


def save_piece(name, px):
    """One picture and its size in world.json."""
    Image.fromarray(px, 'RGBA').save(f'{WORLD}/{name}.png')
    path, world = world_meta()
    world[name] = {'size': [px.shape[1], px.shape[0]]}
    json.dump(world, open(path, 'w'), indent=2)
    print(f'  {name}:', px.shape[1], 'x', px.shape[0])


def build_trees():
    if CFG.get('draw'):
        return draw_trees()
    source, heights, ncol = CFG['trees']
    rgb, alpha = load_flood(source) if CFG.get('trees_key') == 'flood' else load_keyed(source)
    if CFG.get('trees_drop'):                    # a painted glow would get a hard outline
        *c, tol = CFG['trees_drop']
        glow = np.linalg.norm(rgb - np.array(c, np.float64), axis=-1) < tol
        alpha = np.where(ndimage.binary_dilation(glow, ST8, iterations=3), 0.0, alpha)
    owner, ids = find_figures(alpha, len(heights), by_x=True, min_ratio=CFG.get('trees_min_ratio', 0.2))
    sizes = []
    for i, k in enumerate(ids):
        fig = cut_figure(rgb, alpha, owner, k)
        px = toned(pixel_sprite(fig, (heights[i] - 2) / fig.shape[0], ncol), 'trees_tone')
        Image.fromarray(px, 'RGBA').save(f'{WORLD}/tree_{i}.png')
        sizes.append([px.shape[1], px.shape[0]])
    path, world = world_meta()
    world.pop('acacias', None)
    world['trees'] = sizes
    json.dump(world, open(path, 'w'), indent=2)
    print('  trees:', sizes)


def build_savepoint():
    """Frame 0 waiting (blue), frame 1 activated (green), like KH's save points."""
    rgb, alpha = load_keyed('savepoint_src.png')
    owner, ids = find_figures(alpha, 1)
    fig = cut_figure(rgb, alpha, owner, ids[0]).astype(np.float64)
    # The generator engraved a pentagram in the middle -- not for this game.
    # Cover the inner circle with plain stone and a soft glow.
    h, w = fig.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    cx, cy, rx, ry = 0.496 * w, 0.405 * h, 0.15 * w, 0.17 * h
    d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
    stone = np.median(fig[(fig[..., 3] > 0) & (fig[..., :3].sum(-1) < 240)][:, :3], 0)
    fig[d <= 1.0, :3] = stone
    fig[d <= 0.35, :3] = stone * 0.6 + np.array([120, 200, 255]) * 0.4
    fig = fig.astype(np.uint8)
    px = pixel_sprite(fig, (SAVE_W - 2) / w, 16)
    on = px.copy().astype(np.int32)
    blue = (on[..., 2] > on[..., 0] + 30) & (on[..., 3] > 0)
    on[blue, 1], on[blue, 2] = on[blue, 2], (on[blue, 1] * 0.75).astype(np.int32)
    sheet = np.concatenate([px, on.astype(np.uint8)], 1)
    Image.fromarray(sheet, 'RGBA').save(f'{WORLD}/savepoint.png')
    path, world = world_meta()
    world['savepoint'] = {'frame': [px.shape[1], px.shape[0]]}
    json.dump(world, open(path, 'w'), indent=2)
    print('  savepoint:', px.shape[1], 'x', px.shape[0])


def build_keyhole():
    rgb, alpha = load_keyed('keyhole_src.png')
    owner, ids = find_figures(alpha, 1)
    fig = cut_figure(rgb, alpha, owner, ids[0])
    px = pixel_sprite(fig, (KEYHOLE_H - 2) / fig.shape[0], 20)
    Image.fromarray(px, 'RGBA').save(f'{WORLD}/keyhole.png')
    path, world = world_meta()
    world['keyhole'] = {'size': [px.shape[1], px.shape[0]]}
    json.dump(world, open(path, 'w'), indent=2)
    print('  keyhole:', px.shape[1], 'x', px.shape[0])


def build_props():
    """Shared by every world: the treasure chest (closed, open) and the Star
    Gem. Built with the Pride Lands, loaded once by the game."""
    if os.path.exists(f'{SRC}/chest_src.png'):
        rgb, alpha = load_keyed('chest_src.png')
        owner, ids = find_figures(alpha, 2, by_x=True)
        figs = [cut_figure(rgb, alpha, owner, k) for k in ids]
        f = (CHEST_H - 2) / figs[0].shape[0]                # same scale for both
        pxs = [pixel_sprite(fg, f, 16) for fg in figs]
        cw = max(p.shape[1] for p in pxs) + 2
        ch = max(p.shape[0] for p in pxs) + 1
        cells = []
        for p in pxs:                                       # bottom-centre in one cell
            c = np.zeros((ch, cw, 4), np.uint8)
            c[ch - p.shape[0]:, (cw - p.shape[1]) // 2:(cw - p.shape[1]) // 2 + p.shape[1]] = p
            cells.append(c)
        Image.fromarray(np.concatenate(cells, 1), 'RGBA').save(f'{WORLD}/chest.png')
        path, world = world_meta()
        world['chest'] = {'frame': [cw, ch]}
        json.dump(world, open(path, 'w'), indent=2)
        print('  chest:', cw, 'x', ch)
    if os.path.exists(f'{SRC}/gem_src.png'):
        rgb, alpha = load_keyed('gem_src.png')
        owner, ids = find_figures(alpha, 1)
        fig = cut_figure(rgb, alpha, owner, ids[0])
        px = pixel_sprite(fig, (GEM_H - 2) / fig.shape[0], 12).astype(np.float64)
        # The glow keys out pale; put every pixel on a rich gold ramp by
        # brightness (the dark outline stays dark).
        lum = px[..., :3] @ np.array([0.299, 0.587, 0.114]) / 255.0
        ramp = np.array([[26, 18, 30], [150, 70, 10], [235, 150, 20], [255, 214, 60], [255, 248, 200]], float)
        t = np.clip((lum - 0.25) / 0.7, 0, 1) * (len(ramp) - 1)
        i = np.minimum(np.floor(t).astype(int), len(ramp) - 2)
        gold = ramp[i] + (ramp[i + 1] - ramp[i]) * (t - i)[..., None]
        keep = px[..., 3] > 0
        px[keep, :3] = np.where((lum[keep] < 0.22)[:, None], px[keep, :3], gold[keep])
        Image.fromarray(px.astype(np.uint8), 'RGBA').save(f'{WORLD}/gem.png')
        path, world = world_meta()
        world['gem'] = {'size': [px.shape[1], px.shape[0]]}
        json.dump(world, open(path, 'w'), indent=2)
        print('  gem:', px.shape[1], 'x', px.shape[0])


def share(name, key):
    """Use another world's built sprite as is (the save point, the Keyhole)."""
    import shutil
    other = WORLDS[CFG['shared_from']]['out']
    shutil.copy(f'{other}/{name}', f'{WORLD}/{name}')
    path, world = world_meta()
    world[key] = json.load(open(f'{other}/world.json'))[key]
    json.dump(world, open(path, 'w'), indent=2)
    print(f'  {key}: shared from {CFG["shared_from"]}')


# --- drawn in code ------------------------------------------------------------------
#
# Some things are better drawn than generated: straight piano keys, a kite, and
# the whole last page of the book (pagina), which is meant to look like a
# pencil drawing on paper. Sketch is that pencil.

GRAPHITE = (64, 60, 74)
INK = (44, 40, 54)              # the heavy line you walk on
LEAD = (92, 86, 98)             # outlines of scenery: lighter than the ground line
SOFT = (132, 126, 136)          # light pencil
CREAM = (236, 226, 203)         # the sketchbook page behind everything
SHEET = (252, 248, 237)         # the whiter paper the ground is made of
RULE = (160, 190, 222)          # the blue lines of a school notebook


class Sketch:
    """A slightly shaky hand: strokes are drawn SS times larger than the final
    pixel art and averaged down, so they get the uneven weight of a pencil.
    With wrap, whatever leaves one side comes back on the other."""
    SS = 4

    def __init__(self, w, h, seed=1, bg=None, wrap=''):
        self.w, self.h = w, h
        self.rng = np.random.default_rng(seed)
        self.im = Image.new('RGBA', (w * self.SS, h * self.SS), (*bg, 255) if bg else (0, 0, 0, 0))
        self.shifts = [(i * w, j * h) for i in ((-1, 0, 1) if 'x' in wrap else (0,))
                       for j in ((-1, 0, 1) if 'y' in wrap else (0,))]

    def shaky(self, pts, amp, closed=False):
        p = np.array(pts, np.float64)
        if closed:
            p = np.concatenate([p, p[:1]])
        d = np.hypot(*np.diff(p, axis=0).T)
        run = np.concatenate([[0], np.cumsum(d)])
        n = max(2, int(run[-1] / 2) + 1)
        t = np.linspace(0, run[-1], n)
        q = np.stack([np.interp(t, run, p[:, 0]), np.interp(t, run, p[:, 1])], 1)
        for lam, k in ((47, 0.6), (19, 0.35), (8, 0.2)):
            ph = self.rng.random(2) * 6.283
            q += amp * k * np.sin(t[:, None] * 6.283 / lam + ph)
        return q

    def lay(self, draw, box, col, a, clip):
        """Draw with draw(ImageDraw, offset) on a scrap the size of box (in
        final pixels) and lay it on the page with opacity a."""
        S = self.SS
        for sx, sy in self.shifts:
            x0, y0 = max(0, int((box[0] + sx) * S)), max(0, int((box[1] + sy) * S))
            x1, y1 = min(self.w * S, int((box[2] + sx) * S) + 1), min(self.h * S, int((box[3] + sy) * S) + 1)
            if x1 <= x0 or y1 <= y0:
                continue
            m = Image.new('L', (x1 - x0, y1 - y0), 0)
            draw(ImageDraw.Draw(m), sx * S - x0, sy * S - y0)
            m = np.asarray(m).astype(np.float64) * a
            if clip is not None:
                m *= clip[y0:y1, x0:x1]
            scrap = Image.new('RGBA', (x1 - x0, y1 - y0), (*col, 0))
            scrap.putalpha(Image.fromarray(m.astype(np.uint8), 'L'))
            self.im.alpha_composite(scrap, (x0, y0))

    def stroke(self, pts, width=1.0, col=GRAPHITE, a=1.0, wobble=0.6, closed=False, clip=None, taper=False):
        q, S = self.shaky(pts, wobble, closed), self.SS
        press = 1 + 0.25 * np.sin(np.arange(len(q)) * 0.55 + self.rng.random() * 6)
        if taper:                                     # a flick: thin at the far end
            press = press * np.linspace(1.15, 0.45, len(q))

        def draw(d, ox, oy):
            for i in range(len(q) - 1):
                r = width * press[i] * S / 2
                ax, ay, bx, by = q[i, 0] * S + ox, q[i, 1] * S + oy, q[i + 1, 0] * S + ox, q[i + 1, 1] * S + oy
                d.line([ax, ay, bx, by], fill=255, width=max(1, round(2 * r)))
                d.ellipse([bx - r, by - r, bx + r, by + r], fill=255)
        pad = width + 2
        self.lay(draw, (q[:, 0].min() - pad, q[:, 1].min() - pad, q[:, 0].max() + pad, q[:, 1].max() + pad), col, a, clip)
        return q

    def fill(self, pts, col, a=1.0, clip=None):
        q, S = np.array(pts, np.float64), self.SS
        self.lay(lambda d, ox, oy: d.polygon([(x * S + ox, y * S + oy) for x, y in q], fill=255),
                 (q[:, 0].min() - 1, q[:, 1].min() - 1, q[:, 0].max() + 1, q[:, 1].max() + 1), col, a, clip)

    def mask(self, pts):
        """A shape to stay inside of when shading (clip=)."""
        m = Image.new('L', self.im.size, 0)
        S = self.SS
        for sx, sy in self.shifts:
            ImageDraw.Draw(m).polygon([((x + sx) * S, (y + sy) * S) for x, y in pts], fill=255)
        return np.asarray(m) / 255.0

    def hatch(self, box, angle=60, gap=4, width=0.8, col=GRAPHITE, a=0.3, clip=None, wobble=0.5):
        x0, y0, x1, y1 = box
        cx, cy, r = (x0 + x1) / 2, (y0 + y1) / 2, np.hypot(x1 - x0, y1 - y0) / 2
        c, s = np.cos(np.radians(angle)), -np.sin(np.radians(angle))
        lim = self.mask([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
        lim = lim if clip is None else lim * clip
        for k in np.arange(-r, r, gap):
            k += self.rng.normal(0, gap * 0.14)
            e0, e1 = -r * self.rng.uniform(0.86, 1), r * self.rng.uniform(0.86, 1)
            self.stroke([(cx - s * k + c * e0, cy + c * k + s * e0), (cx - s * k + c * e1, cy + c * k + s * e1)],
                        width, col, a * self.rng.uniform(0.7, 1.1), wobble, clip=lim)

    def circle(self, cx, cy, r, ry=None, turns=1.0, start=0.0, **kw):
        t = np.linspace(0, 6.283 * turns, max(12, int(r * turns * 2))) + start
        return self.stroke(np.stack([cx + np.cos(t) * r, cy + np.sin(t) * (ry or r)], 1), **kw)

    def scribble(self, cx, cy, rx, ry, loops=9, **kw):
        """The loop-the-loop squiggle that fills a child's tree, in rows."""
        for row in (-0.55, 0.0, 0.55):
            t = np.linspace(0, 6.283 * loops, loops * 20)
            half = rx * np.sqrt(1 - row * row)
            r = half / loops * 1.25
            x = cx - half + r + (2 * half - 2 * r) * t / t[-1]
            self.stroke(np.stack([x - np.sin(t) * r, cy + row * ry - np.cos(t) * ry * 0.26], 1), **kw)

    def px(self, ncol=24, grain=0.0):
        a = np.asarray(self.im.resize((self.w, self.h), Image.BOX)).astype(np.float64)
        rgb, mask = a[..., :3], a[..., 3] >= 115
        if grain:                                     # the tooth of the paper
            n = self.rng.normal(0, 1, (self.h, self.w))
            dark = np.clip((235 - rgb @ LUMA) / 150, 0, 1)
            rgb = rgb + (n * dark * 60 * grain)[..., None]
        return quantize(np.clip(rgb, 0, 255).astype(np.uint8), mask, ncol)


def rounded(cx, cy, rx, ry, n=40, bumps=0, depth=0.0, phase=0.0):
    """Points of an ellipse, optionally with cloud bumps."""
    t = np.linspace(0, 6.283, n, endpoint=False)
    k = 1 + depth * np.abs(np.sin(t * bumps / 2 + phase)) if bumps else 1
    return np.stack([cx + np.cos(t) * rx * k, cy + np.sin(t) * ry * k], 1)


def draw_far():
    """An open sketchbook page: wire binding, construction lines nobody rubbed
    out, a coffee ring, and half-finished doodles."""
    W = 849
    k = Sketch(W, H, seed=7, bg=CREAM)
    # construction lines: horizon, a vanishing point, the circle of the sun
    vx, vy = 486, 232
    for y in (vy, vy + 1.5):
        k.stroke([(-10, y), (W + 10, y - 1)], 0.9, SOFT, 0.4, 0.8)
    for x in (-60, 60, 190, 320, 420, 560, 670, 790, 910):
        k.stroke([(vx, vy), (x, H + 20)], 0.8, SOFT, 0.28, 0.6)
    for x in (120, 300, 690, 860):
        k.stroke([(vx, vy), (x, 20)], 0.7, SOFT, 0.16, 0.5)
    # sun inside its construction square
    sx, sy, r = 668, 96, 44
    k.stroke([(sx - r - 14, sy), (sx + r + 14, sy)], 0.7, SOFT, 0.35)
    k.stroke([(sx, sy - r - 14), (sx, sy + r + 14)], 0.7, SOFT, 0.35)
    k.stroke([(sx - r, sy - r), (sx + r, sy - r), (sx + r, sy + r), (sx - r, sy + r)], 0.7, SOFT, 0.3, 0.8, closed=True)
    k.circle(sx, sy, r, turns=2.1, width=0.9, col=GRAPHITE, a=0.33, wobble=1.6)
    k.hatch((sx - r, sy - r, sx + r, sy + r), 48, 6, 0.8, a=0.16, clip=k.mask(rounded(sx + 8, sy + 9, r - 11, r - 12)))
    for i in range(14):
        t = i * 6.283 / 14 + 0.1
        r1 = r + (15 if i % 2 else 21)
        k.stroke([(sx + np.cos(t) * (r + 6), sy + np.sin(t) * (r + 6)), (sx + np.cos(t) * r1, sy + np.sin(t) * r1)], 1.1, a=0.36)
    # mountains, drawn twice like everything a child insists on
    def range_(peaks, base, a):
        for (x0, _), (x1, y1), (x2, _) in zip(peaks[::2], peaks[1::2], peaks[2::2]):
            tri = [(x0, base), (x1, y1), (x2, base)]
            k.fill(tri, CREAM, 0.85)
            k.stroke(tri, 1.2, a=a, wobble=1.3)
            k.stroke([(x0 + 3, base), (x1 + 1, y1 + 3), (x2 - 2, base)], 0.8, a=a * 0.6, wobble=1.5)
            k.hatch((x1 - 4, y1, x2, base), 62, 6, 0.8, a=a * 0.42, clip=k.mask([(x1, y1), (x2, base), (x1 + 6, base)]))
            h = base - y1                              # the snow line, a zigzag
            zx = np.linspace(x1 - (x1 - x0) * 0.3, x1 + (x2 - x1) * 0.3, 7)
            k.stroke([(x, y1 + h * (0.3 if i % 2 == 0 else 0.4)) for i, x in enumerate(zx)], 0.9, a=a * 0.8)
    range_([(20, 0), (92, 132), (160, 0), (214, 160), (268, 0), (320, 172), (372, 0)], vy, 0.34)
    range_([(96, 0), (160, 100), (232, 0)], vy, 0.42)
    range_([(560, 0), (606, 182), (650, 0), (712, 160), (776, 0), (820, 186), (870, 0)], vy, 0.3)
    # clouds: a row of bumps and a flat bottom
    for cx, cy, w, a in ((70, 66, 40, 0.34), (430, 74, 52, 0.36), (790, 58, 34, 0.3), (330, 132, 26, 0.24)):
        pts = [(cx - w, cy)] + [(cx - w + w * 2 * (i + u) / 4, cy - np.sin(np.pi * u) ** 0.7 * w * (0.24, 0.44, 0.36, 0.2)[i])
                                for i in range(4) for u in np.linspace(0.05, 0.95, 9)] + [(cx + w, cy)]
        k.fill(pts, (246, 239, 222), 0.8)
        k.stroke(pts, 1.1, a=a, wobble=0.7, closed=True)
        k.hatch((cx - w, cy - 10, cx + w, cy), 20, 4, 0.7, a=a * 0.4)
    # a whale that never got its tail finished: dashes where it should be
    wx, wy = 548, 128
    t = np.linspace(0, 1, 24)
    back = np.stack([wx - 34 + 78 * t, wy + 8 - np.sin(np.pi * t ** 0.8) * 26 + 4 * t], 1)
    belly = np.stack([wx - 34 + 74 * t, wy + 8 + np.sin(np.pi * t ** 0.7) * 12 + 1 * t], 1)
    k.fill(np.concatenate([back, belly[::-1]]), (244, 237, 220), 0.9)
    k.stroke(back, 1.2, a=0.42, wobble=0.5); k.stroke(belly, 1.2, a=0.42, wobble=0.5)
    k.stroke([(wx - 34, wy + 8), (wx - 24, wy + 9), (wx - 14, wy + 6)], 1.0, a=0.42)       # smile
    k.fill(rounded(wx - 14, wy - 1, 1.7, 2), GRAPHITE, 0.6)
    k.stroke([(wx + 2, wy + 8), (wx + 6, wy + 19), (wx + 14, wy + 10)], 1.1, a=0.4)        # fin
    for i in range(4):
        k.stroke([(wx - 22 + i * 7, wy + 12 + i * 0.8), (wx - 19 + i * 7, wy + 17 + i * 0.5)], 0.8, a=0.3, wobble=0.1)
    for x0, y0, x1, y1 in ((46, 9, 50, 3), (52, 0, 56, -5), (57, -7, 52, -11), (59, -6, 65, -8), (51, 11, 56, 6)):
        k.stroke([(wx + x0, wy + y0), (wx + x1, wy + y1)], 1.0, a=0.34, wobble=0.1)
    k.stroke([(wx - 8, wy - 20), (wx - 9, wy - 29), (wx - 16, wy - 33), (wx - 19, wy - 29)], 1.0, a=0.36, wobble=0.3)
    k.stroke([(wx - 7, wy - 20), (wx - 5, wy - 30), (wx + 2, wy - 33), (wx + 5, wy - 29)], 1.0, a=0.36, wobble=0.3)
    # a little house on the horizon
    k.stroke([(418, vy), (418, vy - 18), (430, vy - 29), (443, vy - 18), (443, vy)], 1.1, a=0.42)
    k.stroke([(415, vy - 17), (430, vy - 30), (446, vy - 17)], 1.1, a=0.42)
    k.stroke([(427, vy), (427, vy - 9), (433, vy - 9), (433, vy)], 0.9, a=0.4)
    k.stroke([(438, vy - 26), (440, vy - 34), (436, vy - 40), (442, vy - 47)], 0.9, a=0.3, wobble=1.0)
    # stars
    for cx, cy, r, a in ((250, 48, 8, 0.36), (570, 44, 6, 0.32), (372, 40, 5, 0.28), (18, 118, 6, 0.28), (828, 120, 7, 0.3)):
        t = np.arange(5) * 6.283 * 2 / 5 - 1.57
        k.stroke(np.stack([cx + np.cos(t) * r, cy + np.sin(t) * r], 1), 0.9, a=a, wobble=0.3, closed=True)
    # the coffee ring, darker where the drop dried, and two splashes
    cx, cy, R = 274, 102, 33
    for r, w, a in ((R, 3.4, 0.2), (R + 1.2, 1.2, 0.34), (R - 2.4, 0.9, 0.2)):
        k.circle(cx, cy, r, r * 0.96, width=w, col=(158, 112, 66), a=a, wobble=0.7)
    k.circle(cx, cy, R, R * 0.96, turns=0.22, start=0.5, width=4.4, col=(150, 104, 60), a=0.22, wobble=0.6)
    for x, y, r in ((cx + 47, cy + 20, 2.4), (cx + 54, cy + 9, 1.3), (cx - 44, cy + 27, 1.6)):
        k.fill(rounded(x, y, r, r), (166, 120, 74), 0.4)
    # wire binding along the top
    k.fill([(0, 0), (W, 0), (W, 3), (0, 3)], (206, 194, 168), 0.8)
    for x in range(12, W, 24):
        k.fill(rounded(x, 10, 3.2, 3.2), (186, 172, 146), 0.95)
        k.stroke([(x - 1, 10), (x - 4, 4), (x - 2, -3)], 1.7, (120, 116, 128), 0.8, 0.2)
        k.stroke([(x + 2, 10), (x - 1, 4), (x + 1, -3)], 1.1, (168, 164, 172), 0.8, 0.2)
    out = k.px(30, grain=0.12)
    Image.fromarray(out, 'RGBA').save(f'{WORLD}/far.png')
    print('far', out.shape[1], 'x', out.shape[0], '(drawn)')


def draw_mid():
    """Two rows of scribbled hills; wraps by itself, no mirror needed."""
    W = 1024
    k = Sketch(W, H, seed=21, wrap='x')
    x = np.arange(0, W + 1, 4)
    wave = lambda base, *parts: base - sum(a * np.sin(x * 6.283 * n / W + p) for a, n, p in parts)
    back = wave(252, (15, 3, 0.4), (9, 5, 1.9), (3, 11, 0))
    front = wave(292, (15, 2, 2.2), (10, 4, 0.7), (3, 9, 1))
    for ys, col, a, ha in ((back, (227, 216, 191), 0.46, 0.15), (front, (215, 203, 177), 0.62, 0.2)):
        shape = [(0, H)] + list(zip(x, ys)) + [(W, H)]
        k.fill(shape, col)
        crest = list(zip(x, ys))
        top = lambda px: float(np.interp(px % W, x, ys))
        clip = k.mask(shape)
        for x0 in range(0, W, 64):                   # shading that follows each slope
            y0 = top(x0 + 32)
            k.hatch((x0, y0 - 4, x0 + 64, y0 + 34 + (x0 * 7) % 23), 58 + (x0 * 5) % 17, 6, 0.8, a=ha, clip=clip)
        k.stroke(crest, 1.5, a=a, wobble=0.8)
        k.stroke([(px, py + 2) for px, py in crest], 0.8, a=a * 0.5, wobble=1.4)
        # Things that stick up over the crest are drawn opaque, in a lighter
        # pencil: half-transparent strokes would break up against the sky.
        lead = (150, 142, 144) if ys is back else (122, 114, 122)
        if ys is back:
            for px, s in ((70, 1.0), (96, 0.8), (318, 1.1), (560, 0.9), (584, 1.15), (606, 0.8), (870, 1.0)):
                y = top(px) + 2                          # pines: a zigzag that grows
                k.fill([(px, y - 36 * s), (px + 13 * s, y - 5 * s), (px - 13 * s, y - 5 * s)], (227, 216, 191))
                pts = [(px, y - 36 * s)]
                for i in range(1, 6):
                    pts += [(px - 2.6 * i * s, y - (35 - i * 5.8) * s), (px + 2.6 * i * s, y - (34 - i * 5.8) * s)]
                k.stroke(pts, 1.3, lead, wobble=0.4); k.stroke([(px, y - 6 * s), (px, y + 1)], 1.8, lead)
        else:
            for px, s in ((180, 1.1), (214, 0.8), (470, 1.0), (742, 1.2), (780, 0.85), (1000, 0.9)):
                y = top(px) + 2                          # round trees, scribbled in
                k.stroke([(px - 1, y + 1), (px, y - 20 * s)], 2.6, lead)
                k.fill(rounded(px, y - 32 * s, 15 * s, 14 * s, bumps=7, depth=0.14), (222, 211, 186))
                k.scribble(px, y - 32 * s, 12 * s, 12 * s, 4, width=0.8, a=0.34, wobble=0.3)
                k.stroke(rounded(px, y - 32 * s, 15 * s, 14 * s, bumps=7, depth=0.14), 1.5, lead, wobble=0.6, closed=True)
            for x0 in (300, 860):                        # a wonky fence
                for d in (4, 9):
                    k.stroke([(x0 - 4 + i * 6, top(x0 - 4 + i * 6) - d) for i in range(11)], 1.4, lead, wobble=0.4)
                for i in range(7):
                    y = top(x0 + i * 9)
                    k.stroke([(x0 + i * 9, y + 1), (x0 + i * 9 + (i % 3 - 1), y - 13)], 2.0, lead, wobble=0.2)
    # the page gets a little dirtier toward the bottom
    k.hatch((0, 326, W, H), 8, 5, 0.9, a=0.14)
    out = k.px(26, grain=0.12)
    Image.fromarray(out, 'RGBA').save(f'{WORLD}/mid.png')
    print('mid', out.shape[1], 'x', out.shape[0], '(drawn)')


def paper_ruled():
    """Ground: a school notebook page, blue lines, a red margin, a few doodles."""
    P = TILE * V
    k = Sketch(P, P, seed=5, bg=SHEET, wrap='xy')
    for y in range(11, P, 16):
        k.stroke([(0, y), (P / 2, y), (P, y)], 1.0, RULE, 0.95, 0.0)
    k.stroke([(37.5, 0), (37.5, P)], 1.0, (232, 150, 150), 0.9, 0.0)
    for (cx, cy, rx, ry), ang in (((62, 34, 17, 10), 58), ((108, 80, 17, 13), 64), ((16, 100, 14, 11), 52), ((72, 112, 15, 8), 60)):
        k.hatch((cx - rx, cy - ry, cx + rx, cy + ry), ang, 4, 0.9, a=0.24, clip=k.mask(rounded(cx, cy, rx, ry, bumps=5, depth=0.2)))
    t = np.linspace(0.6, 15, 60)                         # a spiral, a star, a flower, a squiggle
    k.stroke(np.stack([104 + np.cos(t) * t * 0.62, 30 + np.sin(t) * t * 0.62], 1), 1.1, a=0.55, wobble=0.2)
    s = np.arange(5) * 6.283 * 2 / 5 - 1.57
    k.stroke(np.stack([18 + np.cos(s) * 9, 58 + np.sin(s) * 9], 1), 1.1, a=0.55, wobble=0.3, closed=True)
    for i in range(6):
        k.circle(66 + np.cos(i * 1.047) * 6, 74 + np.sin(i * 1.047) * 6, 3.4, width=1.0, a=0.5, wobble=0.2)
    k.circle(66, 74, 2.4, width=1.2, a=0.6, wobble=0.1)
    k.stroke([(92 + i * 4, 114 + (4 if i % 2 else -4)) for i in range(8)], 1.1, a=0.5, wobble=0.3)
    return k.px(20, grain=0.1)[..., :3]


def paper_blocks():
    """Rock: blocks drawn on squared paper and shaded with a soft pencil."""
    P = TILE * V
    base = (228, 221, 206)
    k = Sketch(P, P, seed=9, bg=base, wrap='xy')
    for i in range(0, P, 8):
        k.stroke([(i + 0.5, 0), (i + 0.5, P)], 1.0, (178, 198, 214), 0.6, 0.0)
        k.stroke([(0, i + 0.5), (P, i + 0.5)], 1.0, (178, 198, 214), 0.6, 0.0)
    cuts = ((0, 44, 88), (22, 70, 104), (8, 52, 92), (30, 66, 112))
    for r, xs in enumerate(cuts):
        y0, y1 = r * 32 + 2, r * 32 + 30
        for x0, x1 in zip(xs, xs[1:] + (xs[0] + P,)):
            x0, x1 = x0 + 2, x1 - 2
            box = [(x0 + 3, y0), (x1 - 3, y0), (x1, y0 + 3), (x1, y1 - 3), (x1 - 3, y1), (x0 + 3, y1), (x0, y1 - 3), (x0, y0 + 3)]
            clip = k.mask(box)
            tone = 0.18 + 0.1 * ((x0 * 7 + r * 5) % 3)
            k.hatch((x0, y0, x1, y1), 56, 4, 0.9, a=tone, clip=clip)
            k.hatch((x0, y1 - 10, x1, y1), 124, 3.5, 0.9, a=0.34, clip=clip)
            k.stroke(box, 1.5, a=0.85, wobble=0.5, closed=True)
    return k.px(18, grain=0.14)[..., :3]


def paper_lip():
    """The edge you walk on: a heavy dark line gone over several times, short
    shading strokes hanging from it, and pencil grass above."""
    P = TILE * V
    k = Sketch(P, TILE + FRINGE, seed=13, wrap='x')
    y = FRINGE
    x = np.arange(0, P + 1, 4)
    k.fill([(0, y), (P, y), (P, y + 2.6)] + [(px, y + 2.8 + 0.7 * np.sin(px * 6.283 * 5 / P) + 0.4 * np.sin(px * 6.283 * 13 / P))
                                             for px in x[::-1]], INK)
    for i in range(0, P, 3):                             # shading, longer and shorter in waves
        n = 5 + 3 * np.sin(i * 6.283 * 3 / P) + k.rng.uniform(-1, 1.5)
        k.stroke([(i, y + 2), (i - 3, y + 2 + n)], 1.0, (96, 91, 104), 1.0, 0.1, taper=True)
    for px, s in ((7, 1.0), (31, 0.7), (52, 1.05), (83, 0.8), (101, 1.0), (118, 0.6)):
        for dx, h in ((-3, 5), (0, 7), (3, 5.5)):
            k.stroke([(px + dx * 0.4, y + 0.5), (px + dx * s, y - h * s)], 1.2, GRAPHITE, 1.0, 0.1)
    q = k.px(10)
    return q[FRINGE:], q[:FRINGE]


def wob(n, seed=0):
    """0 or 1 pixel of tremble that repeats every TILE * V pixels."""
    n = np.asarray(n) * 6.283 / (TILE * V)
    return (np.sin(n * 5 + seed) + np.sin(n * 11 + seed * 2.3) * 0.7 > 0.25).astype(int)


def paper_side(piece, vy, left, right):
    """Walls of the last page: a double pencil line and short sideways shading."""
    for on, flip, seed in ((left, False, 1), (right, True, 4)):
        if not on:
            continue
        view = piece[:, ::-1] if flip else piece
        for r in range(TILE):
            y = vy * TILE + r
            w = 1 + int(wob(y, seed))
            view[r, 0:w] = INK
            view[r, w] = view[r, w] * 0.5 + np.array(GRAPHITE) * 0.5
            if y % 3 == 0:
                n = 3 + (y * 5 + seed) % 4
                view[r, w:w + n] = view[r, w:w + n] * 0.45 + np.array(GRAPHITE) * 0.55


def paper_rock_top(t, vx):
    for c in range(TILE):
        h = 2 + int(wob(vx * TILE + c, 2))
        t[0:h, c, :3] = INK
        t[h, c, :3] = (t[h, c, :3] * 0.5 + np.array(GRAPHITE) * 0.5).astype(np.uint8)
        if (vx * TILE + c) % 3 == 0:
            n = 3 + (c * 7 + vx) % 4
            t[h:h + n, c, :3] = (t[h:h + n, c, :3] * 0.5 + np.array(GRAPHITE) * 0.5).astype(np.uint8)


def rows_of(colors, w):
    """A strip of flat rows, one colour per row."""
    a = np.zeros((len(colors), w, 4), np.uint8)
    for y, c in enumerate(colors):
        a[y, :, :3] = c; a[y, :, 3] = 255
    return a


def pencil_pieces():
    """One-way platforms of the last page: a long yellow pencil. Left cap the
    eraser, right cap the sharpened point."""
    Y = [INK, (255, 238, 150), (255, 214, 74), (255, 214, 74), (222, 158, 36), (250, 194, 52), (250, 194, 52),
         (250, 194, 52), (250, 194, 52), (214, 146, 32), (226, 160, 40), (206, 134, 30), (176, 108, 28), INK]
    h = len(Y)
    mid = rows_of(Y, 48)
    left = rows_of(Y, TILE)
    pink = [INK, (255, 196, 200), (248, 158, 168), (248, 158, 168)] + [(240, 136, 150)] * 5 + [(222, 112, 130)] * 3 + [(190, 88, 110), INK]
    tin = [INK, (240, 244, 248), (214, 220, 228), (200, 206, 216)] + [(176, 184, 198)] * 5 + [(150, 158, 174)] * 3 + [(118, 124, 142), INK]
    left[:, 0:7] = rows_of(pink, 7); left[:, 7:14] = rows_of(tin, 7)
    left[1:-1, 9, :3] = (110, 116, 134); left[1:-1, 11, :3] = (110, 116, 134); left[:, 14, :3] = INK
    left[:, 0, :3] = INK
    left[0, 0:2, 3] = 0; left[1, 0, 3] = 0; left[-1, 0:2, 3] = 0; left[-2, 0, 3] = 0
    left[1, 1, :3] = INK; left[-2, 1, :3] = INK
    right = rows_of(Y, TILE)
    for y in range(h):                                   # scalloped paint, wood, lead
        edge = 3 + (0, 2, 3, 2, 0, 1, 3, 4, 3, 1, 0, 2, 2, 0)[y]
        wood = np.array((246, 218, 170)) * (1.0 if y < 5 else 0.93 if y < 10 else 0.8)
        right[y, edge:, :3] = wood.astype(np.uint8)
        right[y, 12:, :3] = (74, 70, 84) if y > 5 else (108, 104, 118)
    top = [0] * 5 + [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6]    # the point tapers, flatter on top
    bot = [h - 1] * 4 + [h - 1, h - 2, h - 2, h - 3, h - 3, h - 4, h - 4, h - 5, h - 5, h - 6, h - 6, h - 7]
    for x in range(TILE):
        right[:top[x], x] = 0; right[bot[x] + 1:, x] = 0
        right[top[x], x, :3] = INK; right[bot[x], x, :3] = INK
    right[top[-1]:bot[-1] + 1, -1, :3] = INK
    return left, mid, right, 0


def coral_pieces():
    """Platforms of the ink sea: a ledge of warm coral under a strip of sand,
    with shells and seaweed (the generator kept flagging this harmless prompt)."""
    H, W = 27, 16 + 48 + 16
    k = Sketch(W, H, seed=6)
    C = {'body': (240, 124, 88), 'lite': (255, 168, 122), 'deep': (196, 76, 72), 'dark': (142, 48, 62),
         'sand': (255, 238, 176), 'sandlo': (232, 194, 116)}
    slab = [(0, 5), (2, 2), (5, 1), (W - 5, 1), (W - 2, 2), (W, 5), (W, 12), (W - 3, 16), (W - 8, 18), (8, 18), (3, 16), (0, 12)]
    for x, n, bend in ((9, 6, 1), (22, 8, -1), (25, 6, 1), (39, 7, 1), (53, 8, -1), (56, 5, 1), (70, 6, -1)):   # seaweed
        t = np.linspace(0, 1, 8)
        q = np.stack([x + bend * np.sin(t * 4.5) * 1.3, 17 + t * n], 1)
        k.stroke(q, 3.4, OUTLINE, 1, 0); k.stroke(q, 1.7, (84, 190, 96), 1, 0)
    k.fill(slab, OUTLINE)
    inner = [(W / 2 + (x - W / 2) * (W / 2 - 1) / (W / 2), 9.5 + (y - 9.5) * 7.6 / 8.5) for x, y in slab]
    clip = k.mask(inner)
    k.fill(inner, C['body'])
    k.fill([(0, 14), (W, 14), (W, 19), (0, 19)], C['deep'], clip=clip)
    k.fill([(0, 16), (W, 16), (W, 19), (0, 19)], C['dark'], clip=clip)
    k.fill([(0, 6.5), (W, 6.5), (W, 9.4), (0, 9.4)], C['lite'], clip=clip)
    for x, y, r in ((7, 11.5, 1.5), (12, 14, 1), (19, 13.5, 1.2), (29, 12.5, 1.4), (36, 11.5, 1), (42, 13, 1.5), (45, 10.5, 0.9), (51, 13, 1.2), (61, 12.5, 1.1), (68, 11.5, 1.5), (74, 13.5, 1.1)):
        k.fill(rounded(x, y, r, r), C['dark'], clip=clip); k.fill(rounded(x + 0.4, y + 0.6, r * 0.6, r * 0.5), C['deep'], clip=clip)
    x = np.arange(0, W + 1, 2)
    wave = 6.6 + 1.1 * np.sin(x * 6.283 / 16)            # the sand spills over in scallops
    k.fill([(0, 0)] + [(W, 0)] + list(zip(x[::-1], wave[::-1] + 1.1)), C['sandlo'], clip=clip)
    k.fill([(0, 0)] + [(W, 0)] + list(zip(x[::-1], wave[::-1])), C['sand'], clip=clip)
    k.fill([(0, 1.9), (W, 1.9), (W, 3), (0, 3)], (255, 252, 226), clip=clip)
    for cx, col in ((24, (255, 255, 255)), (56, (120, 208, 226))):            # shells, mid-tile
        k.fill(rounded(cx, 9.5, 3.6, 3.2), OUTLINE); k.fill(rounded(cx, 9.3, 2.6, 2.3), col)
        for d in (-1.2, 0.2, 1.6):
            k.stroke([(cx + 0.2, 11.4), (cx + d, 7.6)], 0.5, (170, 130, 130), 0.7, 0)
    g = k.px(26)
    solid = g[..., 3] > 0
    surface = int(np.where(solid[:, 4:-4].mean(1) > 0.85)[0].min())
    return g[:, :16], g[:, 16:64], g[:, 64:], surface


def bunting_pieces():
    """Platforms of the rooftops: a stout wooden plank with party flags hung
    under it. Everything repeats every 16px, so any run of tiles joins up."""
    W, H = 80, 22
    wood = [OUTLINE, (246, 196, 128), (226, 162, 92), (206, 138, 74), (206, 138, 74), (150, 92, 52), (190, 122, 66),
            (174, 108, 58), (128, 74, 46), OUTLINE]
    g = np.zeros((H, W, 4), np.uint8)
    g[:len(wood)] = rows_of(wood, W)
    for x in range(W):                                   # grain and nails
        if x % 16 in (3, 4, 5, 10, 11):
            g[3 + (x % 16 > 8), x, :3] = (184, 118, 62)
        if x % 16 in (6, 7, 8, 13):
            g[7, x, :3] = (148, 88, 50)
        if x % 16 == 1:
            g[2, x, :3] = (96, 60, 48); g[6, x, :3] = (96, 60, 48)
    flags = [((226, 58, 58), (172, 34, 48)), ((255, 212, 76), (224, 160, 40)), ((58, 150, 214), (34, 104, 168)),
             ((250, 240, 220), (214, 194, 170)), ((92, 178, 92), (54, 130, 72)), ((255, 146, 56), (214, 100, 34))]
    g[10, 1:-1] = (*OUTLINE, 255)
    for i in range(W // 8):
        col, deep = flags[i % 6]
        cx = i * 8 + 3.5
        for y in range(11, 20):
            half = (19.5 - y) * 0.44
            for x in range(i * 8, i * 8 + 8):
                d = abs(x - cx)
                if d <= half + 1:
                    g[y, x] = (*(OUTLINE if d > half or y == 19 else col if x <= cx else deep), 255)
    g[1:9, 0, :3] = OUTLINE; g[1:9, -1, :3] = OUTLINE
    for y, x in ((0, 0), (9, 0), (0, -1), (9, -1), (10, 0), (10, -1)):
        g[y, x] = 0
    left, mid, right = g[:, :16].copy(), g[:, 16:64].copy(), g[:, 64:].copy()
    return left, mid, right, 0


def jelly():
    """Bounce pad of the ice-cream mountains: a wobbly strawberry jelly on a
    plate, with a ridge of cream along the top."""
    w, h = 54, 32
    k = Sketch(w, h, seed=2)
    cx = w / 2
    k.fill(rounded(cx, 28.5, 26.5, 3.4), OUTLINE)                          # plate
    k.fill(rounded(cx, 27.9, 25.3, 2.4), (246, 246, 252)); k.fill(rounded(cx, 29.2, 23, 1.4), (178, 186, 214))
    ring = lambda g: [(cx - 22 + g, 27 - g * 0.4), (cx - 19.5 + g, 14), (cx - 16 + g, 7 + g), (cx + 16 - g, 7 + g), (cx + 19.5 - g, 14), (cx + 22 - g, 27 - g * 0.4)]
    k.fill(ring(0), OUTLINE)
    body = ring(1.2)
    clip = k.mask(body)
    k.fill(body, (236, 62, 104))
    for x in range(-18, 19, 9):                                            # fluted mould
        k.fill([(cx + x * 0.8 - 1.4, 8), (cx + x * 0.8 + 1.8, 8), (cx + x + 2.4, 27), (cx + x - 1.8, 27)], (255, 118, 146), clip=clip)
        k.fill([(cx + x * 0.8 + 2.6, 8), (cx + x * 0.8 + 4.4, 8), (cx + x + 5.6, 27), (cx + x + 3.4, 27)], (188, 32, 82), clip=clip)
    k.fill([(0, 23.5), (w, 23.5), (w, 28), (0, 28)], (176, 30, 78), 0.55, clip=clip)
    k.fill([(cx - 16, 12), (cx - 14, 12), (cx - 15.6, 20), (cx - 17.6, 20)], (255, 226, 232), clip=clip)
    for i in range(7):                                                     # cream
        x = cx - 16.5 + i * 5.5
        k.fill(rounded(x, 6, 4.2, 4.4), OUTLINE)
    k.fill([(cx - 17, 5), (cx + 17, 5), (cx + 17, 9.6), (cx - 17, 9.6)], OUTLINE)
    k.fill([(cx - 17, 5), (cx + 17, 5), (cx + 17, 8.6), (cx - 17, 8.6)], (255, 226, 214))
    for i in range(7):
        x = cx - 16.5 + i * 5.5
        k.fill(rounded(x, 6, 3.1, 3.3), (255, 226, 214)); k.fill(rounded(x - 0.3, 5, 2.4, 2), (255, 253, 246))
    return k.px(20)


def ruler():
    """Moving platforms of the last page: a school ruler, five tiles long."""
    G = [INK, (214, 250, 226), (164, 232, 192), (164, 232, 192)] + [(140, 216, 172)] * 8 + [(108, 186, 144), (84, 156, 120), INK]
    a = rows_of(G, 80)
    dark = (38, 92, 74)
    for i, x in enumerate(range(5, 77, 5)):
        n = 7 if i % 4 == 0 else 5 if i % 2 == 0 else 3
        a[1:1 + n, x, :3] = dark
    d2 = (np.mgrid[0:15, 0:80][0] - 9.5) ** 2 + (np.mgrid[0:15, 0:80][1] - 72) ** 2
    a[d2 <= 7.5, :3] = INK; a[d2 <= 2.6] = 0
    a[:, 0, :3] = INK; a[:, -1, :3] = INK
    for x, y in ((0, 0), (0, -1), (-1, 0), (-1, -1)):
        a[y, x] = 0
    return a


def paper_strip():
    """Crumbling platform of the last page: a strip torn off a notebook, with a
    ragged lower edge, a crease and little rips already starting."""
    w, h = 4 * TILE, 18
    a = np.zeros((h, w, 4), np.uint8)
    n = np.arange(w)
    low = (12 + np.round(1.6 * np.sin(n * 0.55) + 1.4 * np.sin(n * 1.7 + 1) + np.sin(n * 0.21))).astype(int)
    for x in range(w):
        end = min(x, w - 1 - x)                          # torn ends, slanted
        y0 = 0 if end > 1 else 1 + (x * 3) % 2
        a[y0:low[x] - (3 - end if end < 3 else 0), x] = (*SHEET, 255)
    a[5, a[5, :, 3] > 0, :3] = RULE; a[10, a[10, :, 3] > 0, :3] = RULE
    solid = a[..., 3] > 0
    under = solid & ~np.roll(solid, -1, 0)
    fibre = solid & ~np.roll(solid, -2, 0)
    a[fibre, :3] = (214, 206, 190)
    side = solid & ~(np.roll(solid, 1, 1) & np.roll(solid, -1, 1))
    a[under | side, :3] = GRAPHITE
    a[0:2, 2:-2, :3] = INK
    a[2, 2:-2:2, :3] = SOFT
    for x0, l in ((14, 5), (31, 8), (47, 6)):            # rips from below, open to the sky
        for i in range(l):
            x, y = x0 + (i % 3 == 1), low[x0] - 1 - i
            a[y, x, 3] = 0
            for d in (-1, 1):
                if a[y, x + d, 3]:
                    a[y, x + d, :3] = GRAPHITE
    a[3:9:2, 23, :3] = SOFT; a[4:10:2, 40, :3] = SOFT    # creases
    return a


def highlighter_strokes():
    """Beat platforms of the last page: two swipes of highlighter, pink, cyan."""
    w, h = 4 * TILE, 16
    rng = np.random.default_rng(4)
    ends = [(rng.integers(0, 4), rng.integers(0, 5)) for _ in range(h)]
    frames = []
    for main, lite, deep, line in (((255, 104, 178), (255, 168, 212), (232, 66, 148), (150, 24, 92)),
                                   ((62, 214, 242), (160, 240, 252), (24, 176, 214), (8, 92, 128))):
        a = np.zeros((h, w, 4), np.uint8)
        for y in range(h):
            l, r = ends[y] if 0 < y < h - 1 else (3, 5)
            a[y, l:w - r] = (*main, 255)
            if y in (5, 6, 11):                          # dry streaks of the felt tip
                for x0 in range(l + 4, w - r - 8, 13):
                    a[y, x0 + (y * 5) % 7:x0 + (y * 5) % 7 + 7, :3] = lite
        a[1:4, 4:w - 6, :3] = lite
        a[8:14, 6:9, :3] = deep; a[7:15, w - 14:w - 9, :3] = deep   # where the pen stopped
        a[12:15, 4:w - 6, :3] = deep
        solid = a[..., 3] > 0
        inner = solid.copy()
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            s = np.roll(solid, d, ax)
            if ax == 0:
                s[0 if d > 0 else -1] = False
            else:
                s[:, 0 if d > 0 else -1] = False
            inner &= s
        a[solid & ~inner, :3] = line
        frames.append(a)
    return np.concatenate(frames, 1)


def spring():
    """Bounce pad of the last page: a big sketched spring under a red cap."""
    w, h = 46, 32
    k = Sketch(w, h, seed=3)
    cx = w / 2
    for i in range(4):                                   # coils: back half pale, front half dark
        y = 10 + i * 4.6
        t = np.linspace(np.pi, 2 * np.pi, 16)
        k.stroke(np.stack([cx + np.cos(t) * 14, y + np.sin(t) * 1.6 + 1], 1), 1.8, (150, 146, 160), 1, 0.1)
    for i in range(4):
        y = 10 + i * 4.6
        t = np.linspace(0, np.pi, 16)
        q = np.stack([cx + np.cos(t) * 15, y + np.sin(t) * 2.6 + (1 - np.cos(t)) * 1.5], 1)
        k.stroke(q, 3.4, INK, 1, 0.1); k.stroke(q - [0, 0.4], 1.5, (206, 210, 224), 1, 0.1)
    def slab(x0, x1, y0, y1, col, lite, deep):
        k.fill([(x0, y0 + 1.5), (x0 + 1.5, y0), (x1 - 1.5, y0), (x1, y0 + 1.5), (x1, y1 - 1.5), (x1 - 1.5, y1), (x0 + 1.5, y1), (x0, y1 - 1.5)], INK)
        k.fill([(x0 + 1.2, y0 + 1.2), (x1 - 1.2, y0 + 1.2), (x1 - 1.2, y1 - 1.2), (x0 + 1.2, y1 - 1.2)], col)
        k.fill([(x0 + 2, y0 + 1.2), (x1 - 2, y0 + 1.2), (x1 - 2, y0 + 2.4), (x0 + 2, y0 + 2.4)], lite)
        k.fill([(x0 + 1.2, y1 - 2.4), (x1 - 1.2, y1 - 2.4), (x1 - 1.2, y1 - 1.2), (x0 + 1.2, y1 - 1.2)], deep)
    slab(5, w - 5, 26, 32, (228, 220, 204), (250, 246, 236), (176, 168, 160))
    slab(0, w, 0, 8, (238, 84, 84), (255, 176, 168), (176, 44, 60))
    return k.px(20)


def draw_trees():
    """Three sketched trees: scribbled crown, zigzag pine, tall poplar."""
    sizes = []

    def done(i, k):
        px = k.px(16, grain=0.12)
        ys, xs = np.where(px[..., 3] > 0)
        px = px[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        Image.fromarray(px, 'RGBA').save(f'{WORLD}/tree_{i}.png')
        sizes.append([px.shape[1], px.shape[0]])

    def trunk(k, cx, w0, w1, y0, y1):
        t = [(cx - w1, y0), (cx + w1, y0), (cx + w0, y1), (cx - w0, y1)]
        k.fill(t, (232, 222, 200))
        k.hatch((cx - w0, y0, cx + w0, y1), 84, 3, 1.0, a=0.45, clip=k.mask(t))
        for s in (-1, 1):
            k.stroke([(cx + s * w1, y0), (cx + s * (w1 + w0) / 2, (y0 + y1) / 2), (cx + s * w0 * 1.25, y1)], 1.8, LEAD, 1, 0.6)

    k = Sketch(104, 126, seed=2)                         # 0: the round one
    trunk(k, 52, 8, 5, 66, 125)
    k.stroke([(52, 84), (64, 70)], 1.8, LEAD, 1, 0.4)
    crown = rounded(52, 42, 41, 33, 90, bumps=9, depth=0.16)
    k.fill(crown, (244, 238, 222))
    clip = k.mask(crown)
    k.hatch((20, 38, 100, 82), 55, 5, 1.0, a=0.3, clip=clip)
    k.hatch((48, 48, 100, 82), 118, 5, 1.0, a=0.32, clip=clip)
    k.scribble(50, 38, 32, 26, 5, width=1.0, a=0.5, wobble=0.4, clip=clip)
    k.stroke(crown, 2.0, LEAD, 1, 0.8, closed=True)
    k.stroke(rounded(52.5, 42.5, 39, 31, 90, bumps=9, depth=0.16, phase=0.1), 1.0, GRAPHITE, 0.6, 1.0, closed=True, clip=clip)
    done(0, k)

    k = Sketch(92, 146, seed=8)                          # 1: the pine
    trunk(k, 46, 6, 5, 116, 145)
    tiers = [(6, 44, 20), (30, 76, 30), (60, 122, 41)]
    for y0, y1, r in tiers[::-1]:
        zig = [(46 + r - 2 * r * i / 8, y1 - (0 if i % 2 else 6)) for i in range(9)]
        tri = [(46, y0)] + zig
        k.fill(tri, (240, 234, 217))
        clip = k.mask(tri)
        k.hatch((46 - r, y0, 46 + r, y1), 62, 5, 1.0, a=0.32, clip=clip)
        k.hatch((48, y0, 46 + r, y1), 112, 4, 1.0, a=0.36, clip=clip)
        k.stroke(tri, 1.9, LEAD, 1, 0.6, closed=True)
    done(1, k)

    k = Sketch(64, 140, seed=11)                         # 2: the poplar, all swirls
    trunk(k, 32, 5, 4, 100, 139)
    leaf = [(32 + np.sin(t) * 24 * (0.55 + 0.45 * np.sin(t / 2) ** 2), 58 - np.cos(t) * 55) for t in np.linspace(0, 6.283, 60, endpoint=False)]
    k.fill(leaf, (242, 236, 219))
    clip = k.mask(leaf)
    k.hatch((32, 10, 62, 114), 66, 5, 1.0, a=0.36, clip=clip)
    for cy, r in ((30, 8), (52, 12), (78, 13), (98, 8)):
        t = np.linspace(0.8, 12, 50)
        k.stroke(np.stack([30 + np.cos(t) * t * r / 12, cy + np.sin(t) * t * r / 12], 1), 1.2, GRAPHITE, 0.8, 0.3, clip=clip)
    k.stroke(leaf, 1.9, LEAD, 1, 0.9, closed=True)
    done(2, k)

    path, world = world_meta()
    world.pop('acacias', None)
    world['trees'] = sizes
    json.dump(world, open(path, 'w'), indent=2)
    print('  trees:', sizes)


def piano_lip():
    """The ground of the musical city is a keyboard: two octaves of ivory keys
    every 128px over the dark brick. (tile part, fringe)."""
    P = TILE * V
    a = np.zeros((TILE, P, 4), np.uint8)
    edges = [round(i * P / 14) for i in range(15)]
    a[..., 3] = 255
    a[:, :, :3] = (34, 22, 52)
    for x0, x1 in zip(edges, edges[1:]):
        a[0:11, x0:x1, :3] = (240, 234, 226)
        a[0:2, x0:x1, :3] = (255, 252, 244)
        a[9:11, x0:x1, :3] = (206, 194, 214)
        a[1:11, x1 - 1, :3] = (96, 78, 122)              # the gap between keys
        a[1:11, x1 - 2, :3] = (214, 204, 216)
        a[10, x0, :3] = (96, 78, 122)
    for o in (0, 7):
        for i in (1, 2, 4, 5, 6):                        # C# D# F# G# A#
            c = edges[o + i]
            a[2:8, c - 3:c + 2, :3] = (30, 22, 44)
            a[2:7, c - 2, :3] = (92, 78, 128)
            a[7, c - 3:c + 2, :3] = (14, 10, 24)
    a[11, :, :3] = (18, 12, 30)
    a[13:, :, 3] = 0                                     # below: the wall itself
    a[12, ::2, 3] = 0
    fringe = np.zeros((FRINGE, P, 4), np.uint8)
    fringe[-1] = (*OUTLINE, 255)
    return a, fringe


def draw_kite():
    """The kites children swing from (tejados): four bright panels, cross spars."""
    S, w, h = 8, 26, 32
    im = Image.new('RGB', (w * S, h * S), (0, 0, 0))
    m = Image.new('L', im.size, 0)
    T, B, L, R, C = (13, 0), (13, 32), (0, 11.5), (26, 11.5), (13, 11.5)
    d, dm = ImageDraw.Draw(im), ImageDraw.Draw(m)
    at = lambda *ps: [(x * S, y * S) for x, y in ps]
    dm.polygon(at(T, R, B, L), fill=255)
    for tri, col in (((T, C, L), (255, 214, 64)), ((T, R, C), (238, 60, 62)),
                     ((L, C, B), (46, 160, 232)), ((C, R, B), (255, 150, 48))):
        d.polygon(at(*tri), fill=col)
    lerp = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
    d.polygon(at(lerp(T, L, .55), lerp(T, C, .55), lerp(T, C, .8), lerp(T, L, .8)), fill=(255, 240, 160))
    d.polygon(at(lerp(C, B, .45), lerp(R, B, .45), lerp(R, B, .65), lerp(C, B, .65)), fill=(255, 206, 120))
    d.line(at(T, B), fill=(120, 60, 40), width=S); d.line(at(L, R), fill=(120, 60, 40), width=S)
    rgb = np.concatenate([np.asarray(im), np.asarray(m)[..., None]], -1).astype(np.uint8)
    pad = np.zeros(((h + 2) * S, (w + 2) * S, 4), np.uint8)
    pad[S:-S, S:-S] = rgb
    return pixel_sprite(pad, 1 / S, 14)


def trampoline():
    """Bounce pad of the rooftops: a round trampoline of striped awning cloth."""
    S, w, h = 8, 50, 25
    im = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    e = lambda x0, y0, x1, y1, c: d.ellipse([x0 * S, y0 * S, x1 * S, y1 * S], fill=c)
    for x, y1 in ((4, 21), (43, 21), (15, 24.4), (32, 24.4)):     # legs
        d.rectangle([x * S, 9 * S, (x + 3) * S, y1 * S], fill=(92, 62, 52)); d.rectangle([x * S, 9 * S, (x + 1) * S, y1 * S], fill=(148, 104, 80))
    e(0.5, 3.5, 49.5, 19.5, (120, 74, 52))                        # wooden hoop, thick front
    e(0.5, 1, 49.5, 17, (222, 160, 96))
    e(3.5, 2.6, 46.5, 15.2, (110, 40, 44))
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).ellipse([4.5 * S, 3.6 * S, 45.5 * S, 15 * S], fill=255)
    cloth = Image.new('RGBA', im.size, (250, 240, 220, 255))
    dc = ImageDraw.Draw(cloth)
    for i, x in enumerate(range(4, 47, 6)):                       # stripes fan out a little: it sags
        if i % 2 == 0:
            f = lambda px: 25 + (px - 25) * 1.12
            dc.polygon([(x * S, 0), ((x + 6) * S, 0), (f(x + 6) * S, h * S), (f(x) * S, h * S)], fill=(232, 62, 58, 255))
    im.paste(cloth, (0, 0), m)
    a = np.asarray(im).copy()
    pad = np.zeros((a.shape[0] + 2 * S, a.shape[1] + 2 * S, 4), np.uint8)
    pad[S:-S, S:-S] = a
    return pixel_sprite(pad, 1 / S, 16)


DRAWN_TEXTURES = {'paper_ruled': paper_ruled, 'paper_blocks': paper_blocks}
DRAWN_LIPS = {'paper': paper_lip, 'piano': piano_lip}
DRAWN_BOUNCES = {'spring': spring, 'trampoline': trampoline, 'jelly': jelly}


# What a world of the game says about itself in world.json (js/level.js,
# js/mover.js, js/scene-play.js read these); anything else is left over from
# an older edition and gets dropped.
WORLD_KEYS = ('tile', 'tileset', 'platform', 'mover', 'crumble', 'bounce', 'beat', 'kite', 'trees')


def tidy_meta():
    path, world = world_meta()
    json.dump({k: world[k] for k in WORLD_KEYS if k in world}, open(path, 'w'), indent=2)


def build_scenery():
    if CFG.get('draw'):
        for fn in (build_platform, build_crumble, build_bounce, build_trees, build_beat, tidy_meta):
            fn()
        return
    game_world = CFG in (WORLDS[w] for w in GAME_WORLDS)
    drawn = {'platform.png': CFG.get('platform'), 'bounce_src.png': CFG.get('bounce')}
    parts = [(build_platform, 'platform.png', None),
             (build_crumble, 'platform.png' if CFG.get('platform') else CFG.get('crumble_src', 'crumble.png'), None),
             (build_bounce, 'bounce_src.png', None),
             (build_trees, CFG['trees'][0], None)]
    if not game_world:                           # the old goal and save point
        parts += [(build_savepoint, 'savepoint_src.png', ('savepoint.png', 'savepoint')),
                  (build_keyhole, 'keyhole_src.png', ('keyhole.png', 'keyhole'))]
    for fn, name, shared in parts:
        if drawn.get(name) or os.path.exists(src(name)):
            fn()
        elif shared and CFG['shared_from']:
            share(*shared)
        else:
            print('  no source', name)
    if CFG.get('beat'):
        build_beat()
    if not game_world and os.path.exists(src('stage_src.png')):
        build_stage()
    if CFG.get('kite'):
        save_piece('kite', draw_kite())
    if game_world:
        tidy_meta()


PARTS = {'bg': [build_far, build_mid], 'kids': [build_kids], 'sprites': [build_sprites],
         'tiles': [build_tiles], 'scenery': [build_scenery], 'props': [build_props]}


def main():
    global SRC, WORLD, CFG
    args = sys.argv[1:]
    world = 'pride'
    if '--world' in args:
        i = args.index('--world')
        world = args[i + 1]
        del args[i:i + 2]
    for name in GAME_WORLDS if world == 'todos' else [world]:
        CFG = WORLDS[name]
        SRC, WORLD = CFG['src'], CFG['out']
        want = args or [p for p in PARTS if p not in ('kids', 'props') or name == 'pride']
        os.makedirs(WORLD, exist_ok=True)
        print('world:', name)
        for p in want:
            for fn in PARTS[p]:
                fn()


if __name__ == '__main__':
    main()
