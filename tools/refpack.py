"""EA RefPack / QFS decompression (signature 0x10FB)."""
def decompress(src, pos=0):
    b0 = src[pos]; assert src[pos + 1] == 0xFB, 'not refpack'
    pos += 2
    if b0 & 0x01: pos += 3
    size = (src[pos] << 16) | (src[pos + 1] << 8) | src[pos + 2]; pos += 3
    out = bytearray()
    while True:
        c = src[pos]; pos += 1
        if c < 0x80:
            b1 = src[pos]; pos += 1
            plain = c & 3; copy = ((c & 0x1c) >> 2) + 3; off = ((c & 0x60) << 3) + b1 + 1
        elif c < 0xC0:
            b1 = src[pos]; b2 = src[pos + 1]; pos += 2
            plain = b1 >> 6; copy = (c & 0x3f) + 4; off = ((b1 & 0x3f) << 8) + b2 + 1
        elif c < 0xE0:
            b1 = src[pos]; b2 = src[pos + 1]; b3 = src[pos + 2]; pos += 3
            plain = c & 3; copy = ((c & 0x0c) << 6) + b3 + 5; off = ((c & 0x10) << 12) + (b1 << 8) + b2 + 1
        elif c < 0xFC:
            plain = ((c & 0x1f) << 2) + 4; copy = 0; off = 0
        else:
            plain = c & 3; out += src[pos:pos + plain]; pos += plain
            break
        out += src[pos:pos + plain]; pos += plain
        if copy:
            start = len(out) - off
            if off >= copy: out += out[start:start + copy]
            else:
                for k in range(copy): out.append(out[start + k])
    assert len(out) == size, (len(out), size)
    return bytes(out)
