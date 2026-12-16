"""Make a contact sheet PNG of sprites from one .DAT.  usage: sheet.py file.dat out.png [min_width] [max_count] [start]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ixf import IXF
import sprite
def main(path, out, minw=100, maxn=60, start=0, sheet_w=1600):
    x = IXF(path); import struct
    best = {}
    for e in x.find(i=0):      # group id = object id (high 16 bits) + zoom/rotation variant (low 16 bits)
        if e[4] < 24: continue
        w = struct.unpack_from('<I', x.get(e), 8)[0]
        k = e[1] >> 16
        if k not in best or w > best[k][0]: best[k] = (w, e)
    seen = best
    pick = [e for w, e in best.values() if w >= minw]
    pick = pick[start:start + maxn]
    imgs = [(e, sprite.decode(x.get(e))) for e in pick]
    xx = yy = 8; rowh = 0; pos = []
    for e, (w, h, px, kind) in imgs:
        if xx + w + 8 > sheet_w: xx = 8; yy += rowh + 8; rowh = 0
        pos.append((xx, yy)); xx += w + 8; rowh = max(rowh, h)
    c = sprite.Canvas(sheet_w, yy + rowh + 8)
    for (e, (w, h, px, kind)), (px_, py_) in zip(imgs, pos): c.blit(px_, py_, w, h, px)
    c.save(out); print(out, 'sprites', len(imgs), 'of', len(seen), 'objects; size', c.w, c.h)
if __name__ == '__main__':
    a = sys.argv
    main(a[1], a[2], *(int(v) for v in a[3:]))
