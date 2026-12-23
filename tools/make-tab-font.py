"""Makes assets/fonts/KantumruyPro-Tab-*.ttf: the digits of Kantumruy Pro with even widths, so a running
countdown does not shake (the font itself has no fixed-width digits). The shapes are unchanged, only the space
around them. Needs: pip install fonttools.   Run: python tools/make-tab-font.py"""
import pathlib
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

D = pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'fonts'
SETS = [range(0x30, 0x3A), range(0x17E0, 0x17EA)]           # 0-9: all even. Khmer: the wide 2, 3 and 7 keep their own width, or the others would stand far apart
for w in (400, 600, 700):
    f = instantiateVariableFont(TTFont(D / 'KantumruyPro.ttf'), {'wght': w})
    o = Options(); o.layout_features = []; o.name_IDs = ['*']; o.hinting = False
    s = Subsetter(o); s.populate(unicodes=[u for r in SETS for u in r]); s.subset(f)
    cmap, hmtx, glyf = f.getBestCmap(), f['hmtx'], f['glyf']
    for r in SETS:
        names = [cmap[u] for u in r]; mid = sorted(hmtx[n][0] for n in names)[4]
        names = [n for n in names if hmtx[n][0] < mid * 1.12]; wide = max(hmtx[n][0] for n in names)
        for n in names:
            adv, lsb = hmtx[n]; dx = (wide - adv) // 2; g = glyf[n]
            if g.isComposite():
                for c in g.components: c.x += dx
            else: g.coordinates.translate((dx, 0))
            g.recalcBounds(glyf); hmtx[n] = (wide, lsb + dx)
    for rec in f['name'].names:
        if rec.nameID in (1, 3, 4, 16): rec.string = f'Kantumruy Pro Tab {w}'
        if rec.nameID == 6: rec.string = f'KantumruyProTab-{w}'
    f.save(D / f'KantumruyPro-Tab-{w}.ttf')
