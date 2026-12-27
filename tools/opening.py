#!/usr/bin/env python3
"""Draws the opening screen: public/start/*.png for iPhones and iPads, the copy inside public/index.html, and the app icons.
Run after changing the icon, name or slogan:  python3 tools/opening.py public/fonts/gabarito.woff2
Needs fonttools, brotli and Pillow, and the rsvg-convert command."""
import io, re, subprocess, sys
from pathlib import Path
from PIL import Image
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
NAME, SLOGAN, BLUE = 'Our End', ['By a Leeds fan,', 'for Leeds fans'], '#1a44c8'
PUB = Path(__file__).resolve().parent.parent / 'public'
# Width and height in points, then pixels per point. Apple needs an exact picture for each size.
PHONES = [(320,568,2),(375,667,2),(414,736,3),(375,812,3),(414,896,2),(414,896,3),(390,844,3),(393,852,3),(428,926,3),(430,932,3),(402,874,3),(420,912,3),(440,956,3),(466,678,3)]
TABLETS = [(744,1133,2),(768,1024,2),(810,1080,2),(820,1180,2),(834,1112,2),(834,1194,2),(834,1210,2),(1024,1366,2),(1032,1376,2),(626,890,3)]
W, H = 300, 268

def words(text, size, y, wght, fill):
    f = instantiateVariableFont(TTFont(sys.argv[1]), {'wght': wght}); g, cm, k = f.getGlyphSet(), f.getBestCmap(), size / f['head'].unitsPerEm
    n = [cm[ord(c)] for c in text]; x = (W - sum(g[c].width for c in n) * k) / 2; pen = SVGPathPen(g, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    for c in n: g[c].draw(TransformPen(pen, (k, 0, 0, -k, x, y))); x += g[c].width * k
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>'

# The app icon, as shapes on a 512 grid: the ground from above with one end lit. A picture inside the page would arrive a moment after everything else.
MARK = '<path d="M160 512V214H352V512Z" fill="#fff"/><path d="M206 214V282H306V214M160 430H352" fill="none" stroke="#1a44c8" stroke-width="15"/><path d="M228 289Q256 318 284 289Z" fill="#1a44c8"/><g fill="#ffd000"><path d="M160 190H352L394 146H118Z"/><path d="M104 130H408L450 86H62Z"/></g><g fill="#7d98ee"><path d="M136 214V512H94V170Z"/><path d="M376 214V512H418V170Z"/><path d="M78 154V512H36V110Z"/><path d="M434 154V512H476V110Z"/></g>'

def art():
    return (f'<svg x="78" y="0" width="144" height="144" viewBox="0 0 512 512">{MARK}</svg>'
            + words(NAME, 48, 188, 800, '#fff') + words(SLOGAN[0], 24, 226, 650, '#ffd000') + words(SLOGAN[1], 24, 256, 650, '#ffd000'))

big, links = art(), []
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
for tag, new in (('start pictures', '\n'.join(links)), ('opening art', f'<svg viewBox="0 0 {W} {H}" width="{W}" height="{H}">{big}</svg>')):
    t, n = re.subn(rf'((?:<!--|/\*) {tag} (?:-->|\*/`)).*?(`?(?:<!--|/\*) /{tag} (?:-->|\*/))', lambda m: m[1] + '\n' + new + '\n' + m[2], t, flags=re.S); assert n == 1, tag
page.write_text(t); print(len(links), 'pictures')
# App icons. The maskable one is smaller inside, because Android cuts the corners off.
for name, size, k in (('icon-180', 180, 1), ('icon-192', 192, 1), ('icon-512', 512, 1), ('icon-maskable', 512, .74)):
    o = 256 * (1 - k); svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="{BLUE}"/><svg x="{o}" y="{o}" width="{512 * k}" height="{512 * k}" viewBox="0 0 512 512">{MARK}</svg></svg>'
    Image.open(io.BytesIO(subprocess.run(['rsvg-convert', '-w', str(size)], input=svg.encode(), capture_output=True, check=True).stdout)).convert('RGB').save(PUB / f'{name}.png')
