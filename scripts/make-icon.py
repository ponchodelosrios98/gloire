#!/usr/bin/env python3
"""Generates the Gloire app icon (Napoleon pixel bust on a macOS squircle).

Writes apps/desktop/resources/icon.png (1024), icon.svg and icon.icns (via iconutil).
Run: python3 scripts/make-icon.py
"""
import os
import shutil
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'apps', 'desktop', 'resources')

# Same palette as apps/desktop/src/renderer/src/components/Sprite.tsx
PALETTE = {
    'K': '#16121f', 'B': '#3b63d9', 'D': '#1d3a9c', 'W': '#fdfbf4', 'R': '#e84a3a',
    'G': '#ffd23f', 'S': '#f4cba4', 'H': '#4a2f1b',
}
HAT = ['......KKKK......', '...KKKKKKKKKK...', '.KKKKKKKKKKKKKK.', 'KKKKKBRWKKKKKKKK', '.KKKKKKKKKKKKKK.']
BODY = [
    '....HHSSSSHH....', '....HSSSSSSH....', '....SSKSSKSS....', '....SSSSSSSS....', '.....SSSSSS.....',
    '......SSSS......', '....BBWWWWBB....', '...GBBWWWWBBG...', '..GGBBWWWWBBGG..', '..BBBBWBBWBBBB..',
    '..BBBBWBBWBBBB..', '..BBBSSBBBBBBB..', '..BBBBBBBBBBBB..', '..DBBBBBBBBBBD..', '...DDBBBBBBDD...',
]
BUST = HAT + BODY  # 16 x 20

SIZE = 1024
SS = 4  # supersampling for the smooth shapes
NAVY_TOP, NAVY_BOT = (0x2a, 0x1d, 0x5e), (0x1b, 0x12, 0x40)
INK = (0x16, 0x12, 0x1f)
POSTIT = (0xff, 0xf1, 0x76)
POSTIT_DARK = (0xf0, 0xd9, 0x4f)
KRAFT = (0xc9, 0xa6, 0x6b)


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def squircle_mask(size, inset, radius, ss=SS):
    big = Image.new('L', (size * ss, size * ss), 0)
    d = ImageDraw.Draw(big)
    d.rounded_rectangle([inset * ss, inset * ss, (size - inset) * ss - 1, (size - inset) * ss - 1], radius=radius * ss, fill=255)
    return big.resize((size, size), Image.LANCZOS)


def gradient(size, top, bot):
    img = Image.new('RGB', (size, size))
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        c = tuple(int(top[i] + (bot[i] - top[i]) * t) for i in range(3))
        for x in range(size):
            px[x, y] = c
    return img


def draw_pixels(img, rows, x0, y0, cell, palette=PALETTE):
    d = ImageDraw.Draw(img)
    for r, row in enumerate(rows):
        for c, ch in enumerate(row):
            if ch == '.':
                continue
            x, y = x0 + c * cell, y0 + r * cell
            d.rectangle([x, y, x + cell - 1, y + cell - 1], fill=hexrgb(palette[ch]))


def render(size=SIZE):
    inset = int(size * 0.10)          # Apple's icon grid: the shape sits inside a 10 % margin
    radius = int((size - 2 * inset) * 0.225)
    mask = squircle_mask(size, inset, radius)

    base = gradient(size, NAVY_TOP, NAVY_BOT).convert('RGBA')
    d = ImageDraw.Draw(base)

    # Subtle dot grid like the cork wall
    step = max(8, size // 64)
    for y in range(inset, size - inset, step):
        for x in range(inset, size - inset, step):
            d.point((x, y), fill=(255, 255, 255, 18))

    # Yellow post-it, slightly tilted, centred behind the bust (planner nod)
    pw = int(size * 0.60)
    postit = Image.new('RGBA', (pw, pw), (0, 0, 0, 0))
    pd = ImageDraw.Draw(postit)
    pd.rectangle([0, 0, pw - 1, pw - 1], fill=POSTIT + (255,))
    pd.rectangle([0, pw - pw // 10, pw - 1, pw - 1], fill=POSTIT_DARK + (255,))
    postit = postit.rotate(-7, resample=Image.BICUBIC, expand=True)
    shadow = Image.new('RGBA', postit.size, (0, 0, 0, 0))
    shadow.paste((0, 0, 0, 110), [0, 0, postit.size[0], postit.size[1]], postit.split()[3])
    px0, py0 = (size - postit.size[0]) // 2, int(size * 0.50) - postit.size[1] // 2
    base.alpha_composite(shadow, (px0 + size // 64, py0 + size // 64))
    base.alpha_composite(postit, (px0, py0))

    # Napoleon bust: 16 columns wide, head centred horizontally, torso bleeds off the bottom.
    cell = int((size - 2 * inset) * 0.78 / 16)
    cell -= cell % 2
    bust_w = 16 * cell
    x0 = (size - bust_w) // 2
    y0 = inset + int(size * 0.07)
    # Hard pixel shadow (ink), one cell down-right, like the app's shadows
    sh = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw_pixels(sh, BUST, x0 + cell // 2, y0 + cell // 2, cell, palette={k: '#16121f' for k in PALETTE})
    sh.putalpha(sh.split()[3].point(lambda a: int(a * 0.55)))
    base.alpha_composite(sh)
    draw_pixels(base, BUST, x0, y0, cell)

    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(base, (0, 0), mask)
    # Ink outline around the squircle so it reads on light docks too
    ring = squircle_mask(size, inset - max(2, size // 256), radius + max(2, size // 256))
    inner = Image.new('L', (size, size), 0)
    inner.paste(mask)
    ring_only = Image.composite(Image.new('L', (size, size), 255), Image.new('L', (size, size), 0), ring)
    ring_only = Image.composite(Image.new('L', (size, size), 0), ring_only, inner)
    ink_layer = Image.new('RGBA', (size, size), INK + (255,))
    final = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    final.paste(ink_layer, (0, 0), ring_only)
    final.alpha_composite(out)
    return final


def write_svg(path, size=1024):
    """Vector twin: same geometry, crisp rects."""
    inset = int(size * 0.10)
    radius = int((size - 2 * inset) * 0.225)
    cell = int((size - 2 * inset) * 0.78 / 16)
    cell -= cell % 2
    x0 = (size - 16 * cell) // 2
    y0 = inset + int(size * 0.07)
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}" shape-rendering="crispEdges">',
        '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1d5e"/><stop offset="1" stop-color="#1b1240"/></linearGradient>',
        f'<clipPath id="c"><rect x="{inset}" y="{inset}" width="{size - 2 * inset}" height="{size - 2 * inset}" rx="{radius}"/></clipPath></defs>',
        f'<rect x="{inset - 4}" y="{inset - 4}" width="{size - 2 * inset + 8}" height="{size - 2 * inset + 8}" rx="{radius + 4}" fill="#16121f"/>',
        f'<rect x="{inset}" y="{inset}" width="{size - 2 * inset}" height="{size - 2 * inset}" rx="{radius}" fill="url(#g)"/>',
        '<g clip-path="url(#c)">',
        f'<g transform="translate({size // 2} {int(size * 0.50)}) rotate(-7) translate({-int(size * 0.30)} {-int(size * 0.30)})"><rect x="16" y="16" width="{int(size * 0.60)}" height="{int(size * 0.60)}" fill="rgba(0,0,0,.45)"/>'
        f'<rect width="{int(size * 0.60)}" height="{int(size * 0.60)}" fill="#fff176"/><rect y="{int(size * 0.60 * 0.9)}" width="{int(size * 0.60)}" height="{int(size * 0.60 * 0.1)}" fill="#f0d94f"/></g>',
    ]
    for r, row in enumerate(BUST):
        for c, ch in enumerate(row):
            if ch != '.':
                parts.append(f'<rect x="{x0 + c * cell + cell // 2}" y="{y0 + r * cell + cell // 2}" width="{cell}" height="{cell}" fill="#16121f" fill-opacity=".55"/>')
    for r, row in enumerate(BUST):
        for c, ch in enumerate(row):
            if ch != '.':
                parts.append(f'<rect x="{x0 + c * cell}" y="{y0 + r * cell}" width="{cell}" height="{cell}" fill="{PALETTE[ch]}"/>')
    parts.append('</g></svg>')
    with open(path, 'w') as f:
        f.write(''.join(parts))


def main():
    os.makedirs(OUT, exist_ok=True)
    img = render()
    img.save(os.path.join(OUT, 'icon.png'))
    write_svg(os.path.join(OUT, 'icon.svg'))

    tmp = tempfile.mkdtemp()
    iconset = os.path.join(tmp, 'icon.iconset')
    os.makedirs(iconset)
    for pt in (16, 32, 128, 256, 512):
        for scale in (1, 2):
            px = pt * scale
            name = f'icon_{pt}x{pt}' + ('@2x' if scale == 2 else '') + '.png'
            img.resize((px, px), Image.LANCZOS).save(os.path.join(iconset, name))
    icns = os.path.join(OUT, 'icon.icns')
    subprocess.run(['iconutil', '-c', 'icns', iconset, '-o', icns], check=True)
    shutil.rmtree(tmp)
    print('wrote', os.path.join(OUT, 'icon.png'), os.path.join(OUT, 'icon.svg'), icns)


if __name__ == '__main__':
    sys.exit(main())
