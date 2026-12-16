"""SimCity 3000 sprite decoder.

Each sprite in a sprite .DAT (an IXF container) is two entries sharing a group id:
  instance 0: 16-byte header + u32 packed size + RefPack-compressed image
  instance 1: 8 bytes: x origin, y origin, width, base height (u16 each)
Image (after RefPack): u32 size, u16 width, u16 height, u16 ?, u16 ?, u16 colour key, u16 0,
then one 8-byte record per row (u32 first-pixel index, u16 left skip, u16 count | 0x8000 flag),
then the pixels.  Format 0x107/0x105: RGB565 pixels, colour key 0xF81F = transparent.
Format 0x003: plain width*height 8-bit alpha map with no row table (smoke, clouds, glows).
"""
import struct, zlib
import refpack

def decode(entry_bytes):
    """Return (width, height, rgba bytes, kind)."""
    fmt, _, _, bits = struct.unpack_from('<HHHH', entry_bytes, 0)
    raw = refpack.decompress(entry_bytes, 20)
    if fmt == 3:  # plain 8-bit alpha map, no row table
        w, h = struct.unpack_from('<II', entry_bytes, 8)
        out = bytearray(b'\xff\xff\xff\x00' * (w * h))
        out[3::4] = raw[:w * h]
        return w, h, bytes(out), 'alpha'
    size, w, h, a, b, key, z = struct.unpack_from('<IHHHHHH', raw, 0)
    base = 16 + 8 * h
    out = bytearray(w * h * 4)
    alpha = (fmt == 3)
    for r in range(h):
        off, skip, cnt = struct.unpack_from('<IHH', raw, 16 + 8 * r)
        n = cnt & 0x7fff
        if n == 0: continue
        o = (r * w + skip) * 4
        if alpha:
            px = raw[base + off: base + off + n]
            for v in px:
                out[o + 3] = v; o += 4
        else:
            px = struct.unpack_from('<%dH' % n, raw, base + 2 * off)
            for p in px:
                if p != key:
                    out[o] = ((p >> 11) * 527 + 23) >> 6
                    out[o + 1] = (((p >> 5) & 63) * 259 + 33) >> 6
                    out[o + 2] = ((p & 31) * 527 + 23) >> 6
                    out[o + 3] = 255
                o += 4
    return w, h, bytes(out), ('alpha' if alpha else 'rgb')

def write_png(path, w, h, rgba):
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    rows = b''.join(b'\0' + rgba[y * w * 4:(y + 1) * w * 4] for y in range(h))
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 6)) + chunk(b'IEND', b''))

class Canvas:
    def __init__(self, w, h, bg=(40, 44, 52, 255)):
        self.w, self.h = w, h; self.buf = bytearray(bytes(bg) * (w * h))
    def blit(self, x, y, w, h, rgba):
        for r in range(h):
            yy = y + r
            if yy < 0 or yy >= self.h: continue
            for c in range(w):
                a = rgba[(r * w + c) * 4 + 3]
                xx = x + c
                if a == 0 or xx < 0 or xx >= self.w: continue
                d = (yy * self.w + xx) * 4; s = (r * w + c) * 4
                if a == 255: self.buf[d:d + 4] = rgba[s:s + 4]
                else:
                    for k in range(3): self.buf[d + k] = (rgba[s + k] * a + self.buf[d + k] * (255 - a)) // 255
    def save(self, path): write_png(path, self.w, self.h, bytes(self.buf))
