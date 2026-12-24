#!/usr/bin/env python3
"""Lays the pampa's plants out on one sheet for the 3D game to plant (src/three/plantCards.ts).

Each drawing of assets/campo is trimmed evenly to both sides of its foot, so that the middle of
its bottom edge is where it stands. The talas are shown well over their drawn size: they are
doubled first (Scale2x, which rounds the steps and adds no colour), so their pixels stay near
the size of everything else's.

    python3 tools/build_plant_atlas.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SHEET, TABLE = ROOT / 'assets/campo/3d/plantas.png', ROOT / 'src/three/plantAtlas.ts'
PLANTS = {
    'cortadera': 'abc', 'cardo': 'abc', 'tuna': 'abc', 'maiz': 'abc', 'junco': 'abc', 'tala': 'ab',
}
DOUBLED = {'tala'}
# The drawings are of a dry autumn, all straw, and by the 3D game's low warm sun straw comes out
# orange: greener stems, each kind keeping its own head. What each is multiplied by at its foot and
# at its top, and from how high up to how high (shares of its height) one turns into the other.
DYES = {
    'maiz': ((0.50, 0.74, 0.42), (0.90, 0.90, 0.62), 0.45, 1.0),
    'junco': ((0.62, 0.92, 0.55), (0.95, 0.88, 0.80), 0.50, 0.72),
    'cardo': ((0.80, 1.00, 0.66), (1.14, 0.80, 1.20), 0.60, 0.72),
    'cortadera': ((0.74, 0.84, 0.58), (0.94, 0.94, 0.90), 0.35, 0.60),
}
WIDE, GAP, FOOT = 1024, 2, 5  # the sheet's width, the clear pixels round each, the rows a foot is measured on


def doubled(image: Image.Image) -> Image.Image:
    w, h = image.size
    out, px = Image.new('RGBA', (w * 2, h * 2)), image.load()
    to = out.load()
    at = lambda x, y: px[min(w - 1, max(0, x)), min(h - 1, max(0, y))]
    for y in range(h):
        for x in range(w):
            p, a, b, c, d = at(x, y), at(x, y - 1), at(x + 1, y), at(x - 1, y), at(x, y + 1)
            to[x * 2, y * 2] = a if c == a and c != d and a != b else p
            to[x * 2 + 1, y * 2] = b if a == b and a != c and b != d else p
            to[x * 2, y * 2 + 1] = c if d == c and d != b and c != a else p
            to[x * 2 + 1, y * 2 + 1] = d if b == d and b != a and d != c else p
    return out


def dyed(image: Image.Image, kind: str) -> Image.Image:
    if kind not in DYES:
        return image
    low, high, start, end = DYES[kind]
    px = image.load()
    for y in range(image.height):
        k = min(1, max(0, ((1 - y / image.height) - start) / (end - start)))
        by = [a + (b - a) * k for a, b in zip(low, high)]
        for x in range(image.width):
            *rgb, a = px[x, y]
            px[x, y] = (*(min(255, round(c * m)) for c, m in zip(rgb, by)), a)
    return image


def leafy(image: Image.Image) -> Image.Image:
    """The flat greens of a crown stippled as the ombú's are, a drawn pixel at a time."""
    px = image.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = px[x, y]
            if a and g > 60 and g > b * 1.35:
                n = ((x // 2 * 374761393 + y // 2 * 668265263) ^ 0x5bd1e995) & 0xffffffff
                n = ((n ^ (n >> 13)) * 1274126177 & 0xffffffff) >> 16 & 255
                k = 0.80 if n < 58 else 1.16 if n > 205 else 1
                px[x, y] = (min(255, round(r * k)), min(255, round(g * k)), round(b * k), a)
    return image


def footed(image: Image.Image) -> Image.Image:
    """Trimmed, as far to one side of its foot as to the other."""
    solid = image.getchannel('A').point(lambda a: 255 if a > 127 else 0)
    left, top, right, bottom = solid.getbbox()
    a, b = solid.crop((0, bottom - FOOT, image.width, bottom)).getbbox()[0::2]
    foot = (a + b) // 2
    half = max(foot - left, right - foot)
    out = Image.new('RGBA', (half * 2, bottom - top))
    out.paste(image.crop((left, top, right, bottom)), (half - (foot - left), 0), solid.crop((left, top, right, bottom)))
    out.putalpha(out.getchannel('A').point(lambda a: 255 if a else 0))
    return out


pieces = []
for kind, which in PLANTS.items():
    for letter in which:
        image = Image.open(ROOT / f'assets/campo/{kind}_{letter}.png').convert('RGBA')
        pieces.append((kind, dyed(footed(leafy(doubled(image)) if kind in DOUBLED else image), kind)))

spots, x, y, row = {}, GAP, GAP, 0
for i in sorted(range(len(pieces)), key=lambda i: -pieces[i][1].height):
    image = pieces[i][1]
    if x + image.width + GAP > WIDE:
        x, y, row = GAP, y + row + GAP, 0
    spots[i] = (x, y)
    x, row = x + image.width + GAP, max(row, image.height)
sheet = Image.new('RGBA', (WIDE, y + row + GAP))
rects = {kind: [] for kind in PLANTS}
for i, (kind, image) in enumerate(pieces):
    sheet.paste(image, spots[i])
    rects[kind].append([*spots[i], *image.size])
sheet.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(SHEET, optimize=True)

lines = [f"  {kind}: {{ scale: {2 if kind in DOUBLED else 1}, drawings: {rects[kind]} }}," for kind in PLANTS]
TABLE.write_text('\n'.join([
    '// Written by tools/build_plant_atlas.py: where each drawing is on campo/3d/plantas.png (left, top,',
    '// width, height), and how many of its pixels make one of the drawing\'s own.',
    f'export const SHEET = {{ width: {sheet.width}, height: {sheet.height} }};',
    'export const DRAWINGS: Record<string, { scale: number; drawings: [number, number, number, number][] }> = {',
    *lines, '};', '']))
print(sheet.size, SHEET.stat().st_size, 'bytes')
