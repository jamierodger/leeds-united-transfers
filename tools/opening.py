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

# The app icon, as shapes on a 512 grid: a stand in isometric view, with a floodlight. A picture inside the page would arrive a moment after everything else.
MARK = '<path fill="#ffffff" d="M352.4 234.7L367.1 243.2L367.1 148L352.4 139.5Z" stroke="#ffffff" stroke-width=".8" stroke-linejoin="round"/><path fill="#a9bdf7" d="M381.9 234.7L367.1 243.2L367.1 148L381.9 139.5Z" stroke="#a9bdf7" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffffff" d="M367.1 130.9L381.9 139.5L367.1 148L352.4 139.5Z" stroke="#ffffff" stroke-width=".8" stroke-linejoin="round"/><path fill="#0b1c55" d="M314.5 129.3L391.7 173.9L391.7 84.7L314.5 40.1Z" stroke="#0b1c55" stroke-width=".8" stroke-linejoin="round"/><path fill="#a9bdf7" d="M409.2 163.8L391.7 173.9L391.7 84.7L409.2 74.6Z" stroke="#a9bdf7" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffffff" d="M332 30L409.2 74.6L391.7 84.7L314.5 40.1Z" stroke="#ffffff" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffe766" d="M322.5 124.7L349.3 140.2L349.3 109.2L322.5 93.8Z" stroke="#ffe766" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffe766" d="M356.9 144.6L383.7 160L383.7 129.1L356.9 113.6Z" stroke="#ffe766" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffe766" d="M322.5 85L349.3 100.4L349.3 69.5L322.5 54Z" stroke="#ffe766" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffe766" d="M356.9 104.8L383.7 120.3L383.7 89.4L356.9 73.9Z" stroke="#ffe766" stroke-width=".8" stroke-linejoin="round"/><path fill="#a9bdf7" d="M205.6 301.6L402.2 415.1L402.2 244.9L205.6 131.3Z" stroke="#a9bdf7" stroke-width=".8" stroke-linejoin="round"/><path fill="#6f8cec" d="M414.5 408L402.2 415.1L402.2 244.9L414.5 237.8Z" stroke="#6f8cec" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffffff" d="M217.9 124.3L414.5 237.8L402.2 244.9L205.6 131.3Z" stroke="#ffffff" stroke-width=".8" stroke-linejoin="round"/><path fill="#a9bdf7" d="M167 267.1L363.6 380.7L363.6 346.2L167 232.7Z" stroke="#a9bdf7" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffffff" d="M205.6 210.4L402.2 323.9L363.6 346.2L167 232.7Z" stroke="#ffffff" stroke-width=".8" stroke-linejoin="round"/><path fill="#dba800" d="M188 232.7L267 278.3L267 258.1L188 212.5Z" stroke="#dba800" stroke-width=".8" stroke-linejoin="round"/><path fill="#b88c00" d="M290.9 264.5L267 278.3L267 258.1L290.9 244.2Z" stroke="#b88c00" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffd000" d="M211.9 198.6L290.9 244.2L267 258.1L188 212.5Z" stroke="#ffd000" stroke-width=".8" stroke-linejoin="round"/><path fill="#dba800" d="M284.5 288.5L363.5 334.1L363.5 313.8L284.5 268.2Z" stroke="#dba800" stroke-width=".8" stroke-linejoin="round"/><path fill="#b88c00" d="M387.5 320.3L363.5 334.1L363.5 313.8L387.5 300Z" stroke="#b88c00" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffd000" d="M308.5 254.4L387.5 300L363.5 313.8L284.5 268.2Z" stroke="#ffd000" stroke-width=".8" stroke-linejoin="round"/><path fill="#a9bdf7" d="M128.4 323.9L325 437.4L325 403L128.4 289.4Z" stroke="#a9bdf7" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffffff" d="M167 267.1L363.6 380.7L325 403L128.4 289.4Z" stroke="#ffffff" stroke-width=".8" stroke-linejoin="round"/><path fill="#dba800" d="M149.4 289.5L228.4 335.1L228.4 314.8L149.4 269.2Z" stroke="#dba800" stroke-width=".8" stroke-linejoin="round"/><path fill="#b88c00" d="M252.3 321.3L228.4 335.1L228.4 314.8L252.3 301Z" stroke="#b88c00" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffd000" d="M173.3 255.4L252.3 301L228.4 314.8L149.4 269.2Z" stroke="#ffd000" stroke-width=".8" stroke-linejoin="round"/><path fill="#dba800" d="M245.9 345.2L324.9 390.8L324.9 370.6L245.9 325Z" stroke="#dba800" stroke-width=".8" stroke-linejoin="round"/><path fill="#b88c00" d="M348.9 377L324.9 390.8L324.9 370.6L348.9 356.7Z" stroke="#b88c00" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffd000" d="M269.9 311.1L348.9 356.7L324.9 370.6L245.9 325Z" stroke="#ffd000" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffffff" d="M128.4 323.9L325 437.4L286.4 459.7L89.8 346.2Z" stroke="#ffffff" stroke-width=".8" stroke-linejoin="round"/><path fill="#dba800" d="M110.8 346.2L189.8 391.8L189.8 371.6L110.8 326Z" stroke="#dba800" stroke-width=".8" stroke-linejoin="round"/><path fill="#b88c00" d="M213.7 378L189.8 391.8L189.8 371.6L213.7 357.8Z" stroke="#b88c00" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffd000" d="M134.7 312.1L213.7 357.8L189.8 371.6L110.8 326Z" stroke="#ffd000" stroke-width=".8" stroke-linejoin="round"/><path fill="#dba800" d="M207.3 402L286.3 447.6L286.3 427.3L207.3 381.7Z" stroke="#dba800" stroke-width=".8" stroke-linejoin="round"/><path fill="#b88c00" d="M310.2 433.8L286.3 447.6L286.3 427.3L310.2 413.5Z" stroke="#b88c00" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffd000" d="M231.2 367.9L310.2 413.5L286.3 427.3L207.3 381.7Z" stroke="#ffd000" stroke-width=".8" stroke-linejoin="round"/><path fill="#a9bdf7" d="M89.8 368.5L286.4 482L286.4 459.7L89.8 346.2Z" stroke="#a9bdf7" stroke-width=".8" stroke-linejoin="round"/><path fill="#6f8cec" d="M402.2 415.1L402.2 323.9L363.6 346.2L363.6 380.7L325 403L325 437.4L286.4 459.7L286.4 482Z" stroke="#6f8cec" stroke-width=".8" stroke-linejoin="round"/><path fill="#a9bdf7" d="M155.8 155.3L360.8 273.6L360.8 261.5L155.8 143.1Z" stroke="#a9bdf7" stroke-width=".8" stroke-linejoin="round"/><path fill="#6f8cec" d="M422.2 238.2L360.8 273.6L360.8 261.5L422.2 226Z" stroke="#6f8cec" stroke-width=".8" stroke-linejoin="round"/><path fill="#ffffff" d="M217.2 107.6L422.2 226L360.8 261.5L155.8 143.1Z" stroke="#ffffff" stroke-width=".8" stroke-linejoin="round"/>'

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
for name, size, k in (('icon-180', 180, 1), ('icon-192', 192, 1), ('icon-512', 512, 1), ('icon-maskable', 512, .78)):
    o = 256 * (1 - k); svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="{BLUE}"/><svg x="{o}" y="{o}" width="{512 * k}" height="{512 * k}" viewBox="0 0 512 512">{MARK}</svg></svg>'
    Image.open(io.BytesIO(subprocess.run(['rsvg-convert', '-w', str(size)], input=svg.encode(), capture_output=True, check=True).stdout)).convert('RGB').save(PUB / f'{name}.png')
