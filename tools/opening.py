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
NAME, SLOGAN, BLUE = 'Our End', ['From a football fan,', 'for football fans'], '#1a44c8'
# Boro's copies are the same drawings in red, kept in public/boro. The page recolours its own copy of the art.
RED = {'#1a44c8': '#c8102e', '#0b1c55': '#3a0610', '#a9bdf7': '#f2b3bd', '#8ea6f3': '#e58a98', '#dbe4ff': '#ffe3e7', '#c3d1fb': '#f8cdd4', '#7f97ea': '#dd7a89'}
red = lambda s: re.sub('#[0-9a-f]{6}', lambda m: RED.get(m[0], m[0]), s)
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
MARK = '<rect x="-200" y="-200" width="912" height="912" fill="#1a44c8"/><path fill="#ffffff" d="M406 140H414V400H406Z"/><path fill="#a9bdf7" d="M414 140H422V400H414Z"/><path fill="#ffffff" d="M352 50L476 58L471 146L357 142Z"/><path fill="#0b1c55" d="M359 58L468 65L464 138L364 135Z"/><path fill="#ffe766" d="M364.8 64.5L394.0 66.3L394.8 94.3L366.5 92.9Z"/><path fill="#ffe766" d="M398.4 66.6L427.6 68.4L427.4 95.9L399.0 94.5Z"/><path fill="#ffe766" d="M431.9 68.6L461.2 70.4L459.9 97.5L431.6 96.1Z"/><path fill="#ffe766" d="M366.9 99.1L395.0 100.4L395.8 128.4L368.5 127.5Z"/><path fill="#ffe766" d="M399.2 100.6L427.3 101.9L427.1 129.4L399.8 128.5Z"/><path fill="#ffe766" d="M431.5 102.1L459.6 103.4L458.3 130.5L431.1 129.6Z"/><path fill="none" stroke="#8ea6f3" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" d="M50 108L88 292L140 398M62 190L140 150M75 240L140 210M90 296L140 274"/><path fill="none" stroke="#ffffff" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" d="M143 150V46L25 98V142L62 300L138 420"/><path fill="none" stroke="#ffffff" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" d="M143 46L302 182"/><path fill="none" stroke="#ffffff" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" d="M25 98L142 140M25 142L143 104M25 142L140 206M42 214L140 164M42 214L138 272M60 292L138 232M60 292L136 338M98 358L136 300"/><path fill="#ffffff" d="M136 150L356 410V712H122Z"/><path fill="#dbe4ff" d="M236 270L356 410V712H232Z"/><path fill="#1a44c8" d="M284 330L320 372V712H281Z"/><path fill="none" stroke="#dbe4ff" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" d="M302 340V712M280 402H322M279 450H322"/><path fill="none" stroke="#a9bdf7" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" d="M236 300L232 712"/><path fill="none" stroke="#c3d1fb" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" d="M250 326V712M266 342V712"/><ellipse cx="164" cy="274" rx="13" ry="14.500" fill="#1a44c8"/><ellipse cx="204" cy="326" rx="13" ry="14.500" fill="#1a44c8"/><ellipse cx="161" cy="352" rx="13" ry="14.500" fill="#1a44c8"/><ellipse cx="202" cy="404" rx="13" ry="14.500" fill="#1a44c8"/><ellipse cx="158" cy="430" rx="13" ry="14.500" fill="#1a44c8"/><ellipse cx="200" cy="482" rx="13" ry="14.500" fill="#1a44c8"/><path fill="#a9bdf7" d="M136 194L356 424V446L134 216Z"/><path fill="#ffd000" d="M137 140L302 184L486 336V420L352 420L137 194Z"/><path fill="#e3b400" d="M137 194L352 420H378L137 168Z"/><path fill="none" stroke="#ffffff" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" d="M356 424L138 194V141L302 184L485 337V420"/><path fill="#0b1c55" d="M340 404Q440 356 584 376L712 392V712H340Z"/><path fill="#c3d1fb" d="M340 404Q440 356 584 376L712 392V414L584 402Q440 382 340 430Z"/><path fill="#ffffff" d="M352 442L380 435V483L352 488Z"/><path fill="#7f97ea" d="M352 502L380 497V712H352Z"/><path fill="#ffffff" d="M394 432L432 426V474L394 478Z"/><path fill="#7f97ea" d="M394 492L432 488V712H394Z"/><path fill="#ffffff" d="M446 424L490 422V470L446 470Z"/><path fill="#7f97ea" d="M446 484L490 484V712H446Z"/><path fill="#ffffff" d="M504 422L552 424V472L504 468Z"/><path fill="#7f97ea" d="M504 482L552 486V712H504Z"/><path fill="#ffffff" d="M566 426L620 432V480L566 472Z"/><path fill="#7f97ea" d="M566 486L620 494V712H566Z"/>'

def art():
    return (f'<clipPath id="tile"><rect x="84" y="2" width="132" height="132" rx="31"/></clipPath><g clip-path="url(#tile)"><svg x="84" y="2" width="132" height="132" viewBox="0 0 512 512">{MARK}</svg></g><rect x="84" y="2" width="132" height="132" rx="31" fill="none" stroke="#fff" stroke-width="4"/>'
            + words(NAME, 48, 188, 800, '#fff') + words(SLOGAN[0], 24, 226, 650, '#ffd000') + words(SLOGAN[1], 24, 256, 650, '#ffd000'))

big, links = art(), []
def picture(w, h, r, land):
    a, b = (h, w) if land else (w, h); name = f'{a * r}x{b * r}.png'
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{a * r}" height="{b * r}" viewBox="0 0 {a} {b}"><rect width="{a}" height="{b}" fill="{BLUE}"/><svg x="{(a - W) / 2}" y="{(b - H) / 2}" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{big}</svg></svg>'
    for s, to in ((svg, PUB), (red(svg), PUB / 'boro')):
        png = subprocess.run(['rsvg-convert', '--unlimited'], input=s.encode(), capture_output=True, check=True).stdout
        im = Image.open(io.BytesIO(png)).convert('RGB'); assert im.size == (a * r, b * r); im.quantize(128, dither=Image.Dither.NONE).save(to / 'start' / name)
    links.append(f'<link rel="apple-touch-startup-image" href="start/{name}" media="(device-width:{w}px) and (device-height:{h}px) and (-webkit-device-pixel-ratio:{r}) and (orientation:{"landscape" if land else "portrait"})">')
(PUB / 'boro/start').mkdir(exist_ok=True)
for old in [*(PUB / 'start').glob('*.png'), *(PUB / 'boro/start').glob('*.png')]: old.unlink()
for s in PHONES: picture(*s, False)
for s in TABLETS: picture(*s, False); picture(*s, True)
page = PUB / 'index.html'; t = page.read_text()
for tag, new in (('start pictures', '\n'.join(links)), ('opening art', f'<svg viewBox="0 0 {W} {H}" width="{W}" height="{H}">{big}</svg>')):
    t, n = re.subn(rf'((?:<!--|/\*) {tag} (?:-->|\*/`)).*?(`?(?:<!--|/\*) /{tag} (?:-->|\*/))', lambda m: m[1] + '\n' + new + '\n' + m[2], t, flags=re.S); assert n == 1, tag
page.write_text(t); print(len(links), 'pictures')
# App icons. The maskable one is smaller inside, because Android cuts the corners off.
for name, size, k in (('icon-180', 180, 1), ('icon-192', 192, 1), ('icon-512', 512, 1), ('icon-maskable', 512, .78)):
    v = 512 / k; svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{256 - v / 2} {256 - v / 2} {v} {v}">{MARK}</svg>'
    for s, to in ((svg, PUB), (red(svg), PUB / 'boro')):
        Image.open(io.BytesIO(subprocess.run(['rsvg-convert', '-w', str(size)], input=s.encode(), capture_output=True, check=True).stdout)).convert('RGB').save(to / f'{name}.png')
