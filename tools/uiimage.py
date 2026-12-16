"""Full-screen UI bitmaps (type 0x82B9B75C in UI/Shared/*.IXF): 24-byte header then RefPack'd raw RGB565.
usage: uiimage.py file.ixf index out.png"""
import sys, os, struct
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ixf import IXF
import refpack, sprite
def decode(d):
    ver, size, w, h, fmt, size2 = struct.unpack_from('<6I', d, 0)
    raw = refpack.decompress(d, 24)
    px = struct.unpack('<%dH' % (w * h), raw[:w * h * 2])
    out = bytearray(w * h * 4)
    for i, p in enumerate(px):
        out[4*i] = ((p >> 11) * 527 + 23) >> 6; out[4*i+1] = (((p >> 5) & 63) * 259 + 33) >> 6; out[4*i+2] = ((p & 31) * 527 + 23) >> 6; out[4*i+3] = 255
    return w, h, bytes(out)
if __name__ == '__main__':
    x = IXF(sys.argv[1]); e = x.find(t=0x82b9b75c)[int(sys.argv[2])]
    w, h, px = decode(x.get(e)); sprite.write_png(sys.argv[3], w, h, px); print(sys.argv[3], w, h)
