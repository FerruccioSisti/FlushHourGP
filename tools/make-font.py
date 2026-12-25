"""Turns the lettering in assets/atlas.png into a web font, so menus and HUD match.
Needs: pip install fonttools brotli pillow.  Run: python tools/make-font.py"""
import json
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from PIL import Image

U = 100  # font units per art pixel; 12 px tall cell, so 24px text is exactly 2 screen px per art px
atlas = json.load(open('assets/atlas.json'))
x0, y0, w, h = atlas['pos']['font']
sheet = Image.open('assets/atlas.png').convert('RGBA').crop((x0, y0, x0 + w, y0 + h))
on = lambda x, y: 0 <= x < w and 0 <= y < h and sheet.getpixel((x, y))[3] > 127
ax, aw = atlas['font']['A']
base = max(y for y in range(h) for x in range(ax, ax + aw) if on(x, y)) + 1

glyphs, widths, cmap = {}, {}, {}
def add(name, gx, gw):
    pen = TTGlyphPen(None)
    def rect(a, b, c, d):
        l, r, t, m = a * U, c * U, (base - b) * U, (base - d) * U
        pen.moveTo((l, m)); pen.lineTo((l, t)); pen.lineTo((r, t)); pen.lineTo((r, m)); pen.closePath()
    def runs(n, test):
        s = None
        for i in range(n + 1):
            if i < n and test(i): s = i if s is None else s
            elif s is not None: yield s, i; s = None
    # Rows and columns both, so there are no hairline gaps at odd zoom levels.
    for y in range(h):
        for a, b in runs(gw, lambda i: on(gx + i, y)): rect(a, y, b, y + 1)
    for x in range(gw):
        for a, b in runs(h, lambda i: on(gx + x, i)):
            if b - a > 1: rect(x, a, x + 1, b)
    glyphs[name] = pen.glyph(); widths[name] = (gw * U, 0)

add('.notdef', *atlas['font']['?'])
for ch, (gx, gw) in atlas['font'].items():
    n = 'space' if ch == ' ' else f'u{ord(ch):04x}'
    add(n, gx, gw); cmap[ord(ch)] = n
fb = FontBuilder(12 * U, isTTF=True)
fb.setupGlyphOrder(list(glyphs)); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
widths = {n: (a, fb.font['glyf'][n].xMin if fb.font['glyf'][n].numberOfContours else 0) for n, (a, _) in widths.items()}
fb.setupHorizontalMetrics(widths)
fb.setupHorizontalHeader(ascent=base * U, descent=-(h - base) * U)
fb.setupNameTable({'familyName': 'Flush Hour', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=base * U, sTypoDescender=-(h - base) * U, usWinAscent=base * U, usWinDescent=(h - base) * U)
fb.setupPost()
fb.font.flavor = 'woff2'
fb.save('src/client/flushhour.woff2')
print('ok', len(glyphs), 'glyphs, baseline', base)
