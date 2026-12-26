#!/usr/bin/env python3
"""Draws the opening screen: public/start/*.png for iPhones and iPads, and the copy inside public/index.html.
Run after changing the icon, name or slogan:  python3 tools/opening.py path/to/archivo-latin-standard-normal.woff2
Needs fonttools, brotli and Pillow, and the rsvg-convert command."""
import base64, io, re, subprocess, sys
from pathlib import Path
from PIL import Image
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
NAME, SLOGAN, BLUE = 'Leeds Tracker', ['By a Leeds fan,', 'for Leeds fans'], '#1b46b5'
PUB = Path(__file__).resolve().parent.parent / 'public'
# Width and height in points, then pixels per point. Apple needs an exact picture for each size.
PHONES = [(320,568,2),(375,667,2),(414,736,3),(375,812,3),(414,896,2),(414,896,3),(390,844,3),(393,852,3),(428,926,3),(430,932,3),(402,874,3),(420,912,3),(440,956,3),(466,678,3)]
TABLETS = [(744,1133,2),(768,1024,2),(810,1080,2),(820,1180,2),(834,1112,2),(834,1194,2),(834,1210,2),(1024,1366,2),(1032,1376,2),(626,890,3)]
W, H = 300, 268

def words(text, size, y, wght, wdth, fill):
    f = instantiateVariableFont(TTFont(sys.argv[1]), {'wght': wght, 'wdth': wdth}); g, cm, k = f.getGlyphSet(), f.getBestCmap(), size / f['head'].unitsPerEm
    n = [cm[ord(c)] for c in text]; x = (W - sum(g[c].width for c in n) * k) / 2; pen = SVGPathPen(g, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    for c in n: g[c].draw(TransformPen(pen, (k, 0, 0, -k, x, y))); x += g[c].width * k
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>'

def art(px):
    b = io.BytesIO(); Image.open(PUB / 'icon-512.png').convert('RGB').resize((px, px), Image.LANCZOS).quantize(24, dither=Image.Dither.NONE).save(b, 'PNG', optimize=True)
    return (f'<defs><clipPath id="oc"><rect x="90" y="4" width="120" height="120" rx="28"/></clipPath></defs><image x="90" y="4" width="120" height="120" clip-path="url(#oc)" href="data:image/png;base64,{base64.b64encode(b.getvalue()).decode()}"/>'
            f'<rect x="88" y="2" width="124" height="124" rx="30" fill="none" stroke="#fff" stroke-width="4"/>'
            + words(NAME, 38, 176, 850, 106, '#fff') + words(SLOGAN[0], 23, 222, 700, 100, '#ffd21f') + words(SLOGAN[1], 23, 252, 700, 100, '#ffd21f'))

big, links = art(512), []
def picture(w, h, r, land):
    a, b = (h, w) if land else (w, h); name = f'{a * r}x{b * r}.png'
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{a * r}" height="{b * r}" viewBox="0 0 {a} {b}"><rect width="{a}" height="{b}" fill="{BLUE}"/><svg x="{(a - W) / 2}" y="{(b - H) / 2}" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{big}</svg></svg>'
    png = subprocess.run(['rsvg-convert', '--unlimited'], input=svg.encode(), capture_output=True, check=True).stdout
    im = Image.open(io.BytesIO(png)).convert('RGB'); assert im.size == (a * r, b * r); im.quantize(128, dither=Image.Dither.NONE).save(PUB / 'start' / name)
    links.append(f'<link rel="apple-touch-startup-image" href="start/{name}" media="(device-width:{w}px) and (device-height:{h}px) and (-webkit-device-pixel-ratio:{r}) and (orientation:{"landscape" if land else "portrait"})">')
for old in (PUB / 'start').glob('*.png'): old.unlink()
for s in PHONES: picture(*s, False)
for s in TABLETS: picture(*s, False); picture(*s, True)
page = PUB / 'index.html'; t = page.read_text()
for tag, new in (('start pictures', '\n'.join(links)), ('opening art', f'<svg viewBox="0 0 {W} {H}" width="{W}" height="{H}">{art(300)}</svg>')):
    t, n = re.subn(rf'(<!-- {tag} -->).*?(<!-- /{tag} -->)', lambda m: m[1] + '\n' + new + '\n' + m[2], t, flags=re.S); assert n == 1, tag
page.write_text(t); print(len(links), 'pictures')
