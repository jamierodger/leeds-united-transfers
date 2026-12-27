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

# The app icon, as shapes on a 512 grid: a cartoon of Elland Road's big sloping stand, with a floodlight. It runs past the edges on purpose.
# A picture inside the page would arrive a moment after everything else.
MARK = '<rect x="-200" y="-200" width="912" height="912" fill="#1a44c8"/><path fill="#ffffff" d="M397 154H406V420H397Z"/><path fill="#a9bdf7" d="M406 154H415V420H406Z"/><path fill="#ffffff" d="M334 44L472 56L466 156L340 152Z"/><path fill="#0b1c55" d="M341 52L464 63L459 148L346 144Z"/><path fill="#ffe766" d="M347.5 59.9L380.5 62.7L381.2 95.9L349.2 93.8Z"/><path fill="#ffe766" d="M385.4 63.1L418.4 65.9L417.9 98.3L385.9 96.2Z"/><path fill="#ffe766" d="M423.3 66.4L456.3 69.2L454.6 100.8L422.6 98.7Z"/><path fill="#ffe766" d="M349.5 101.1L381.3 103.1L382.0 136.3L351.2 135.0Z"/><path fill="#ffe766" d="M386.0 103.4L417.8 105.4L417.3 137.8L386.5 136.5Z"/><path fill="#ffe766" d="M422.5 105.6L454.3 107.6L452.7 139.2L421.9 137.9Z"/><path fill="none" stroke="#ffffff" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" d="M136 150V58L24 106L34 160L112 420"/><path fill="none" stroke="#ffffff" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" d="M136 58L290 212"/><path fill="none" stroke="#ffffff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" d="M24 106L132 160M34 160L136 118M34 160L128 226M58 238L130 178M58 238L124 292M80 312L126 250M80 312L120 352M100 376L122 318"/><path fill="#ffffff" d="M132 150L336 330V712H84Z"/><path fill="#dbe4ff" d="M232 238L336 330V712H226Z"/><path fill="none" stroke="#a9bdf7" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" d="M182 220L172 712M282 300L281 712"/><ellipse cx="160" cy="268" rx="15" ry="16" fill="#1a44c8"/><ellipse cx="206" cy="334" rx="15" ry="16" fill="#1a44c8"/><ellipse cx="154" cy="356" rx="15" ry="16" fill="#1a44c8"/><ellipse cx="202" cy="418" rx="15" ry="16" fill="#1a44c8"/><ellipse cx="148" cy="440" rx="15" ry="16" fill="#1a44c8"/><ellipse cx="198" cy="500" rx="15" ry="16" fill="#1a44c8"/><path fill="#1a44c8" d="M246 372L272 392V712H244Z"/><path fill="#ffd000" d="M130 122L470 318V400L344 404L128 186Z"/><path fill="#dba800" d="M128 186L344 404L330 404L128 206Z"/><path fill="none" stroke="#0b1c55" stroke-width="10" stroke-linejoin="round" stroke-linecap="round" d="M128 122L472 320"/><path fill="#0b1c55" d="M322 372Q420 336 560 356L712 372V712H322Z"/><path fill="#c3d1fb" d="M322 372Q420 336 560 356L712 372V402L560 390Q420 372 322 404Z"/><path fill="#ffffff" d="M336 420L366 414V474L336 478Z"/><path fill="#7f97ea" d="M336 494L366 490V712H336Z"/><path fill="#ffffff" d="M380 412L418 408V468L380 470Z"/><path fill="#7f97ea" d="M380 486L418 484V712H380Z"/><path fill="#ffffff" d="M434 407L476 407V467L434 465Z"/><path fill="#7f97ea" d="M434 481L476 483V712H434Z"/><path fill="#ffffff" d="M492 408L540 411V471L492 466Z"/><path fill="#7f97ea" d="M492 482L540 487V712H492Z"/><path fill="#ffffff" d="M556 413L610 418V478L556 471Z"/><path fill="#7f97ea" d="M556 487L610 494V712H556Z"/>'

def art():
    return (f'<clipPath id="tile"><rect x="84" y="2" width="132" height="132" rx="31"/></clipPath><g clip-path="url(#tile)"><svg x="84" y="2" width="132" height="132" viewBox="0 0 512 512">{MARK}</svg></g><rect x="84" y="2" width="132" height="132" rx="31" fill="none" stroke="#fff" stroke-width="4"/>'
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
for name, size, k in (('icon-180', 180, 1), ('icon-192', 192, 1), ('icon-512', 512, 1), ('icon-maskable', 512, .78)):
    v = 512 / k; svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{256 - v / 2} {256 - v / 2} {v} {v}">{MARK}</svg>'
    Image.open(io.BytesIO(subprocess.run(['rsvg-convert', '-w', str(size)], input=svg.encode(), capture_output=True, check=True).stdout)).convert('RGB').save(PUB / f'{name}.png')
