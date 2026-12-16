"""Unpack the GOG SimCity 3000 Unlimited installer (Inno Setup 5.6.2, GOG Galaxy part format) without running it.
usage: python3 unpack_gog_installer.py setup_simcity_3000_unlimited_....exe OUTDIR [--redist]
Every part is checked against the installer's SHA-1 and every finished file against GOG's MD5."""
import sys, os, re, struct, zlib, lzma, hashlib, mmap

def lzma1(raw):
    props = raw[0]; ds, = struct.unpack_from('<I', raw, 1)
    lc = props % 9; r = props // 9
    f = [{'id': lzma.FILTER_LZMA1, 'lc': lc, 'lp': r % 5, 'pb': r // 5, 'dict_size': ds}]
    return lzma.LZMADecompressor(lzma.FORMAT_RAW, filters=f).decompress(bytes(raw[5:]))

def read_block(m, pos):
    crc, size, comp = struct.unpack_from('<IIB', m, pos); pos += 9
    assert zlib.crc32(m[pos - 5:pos]) == crc
    raw = bytearray(); end = pos + size
    while pos < end:
        c, = struct.unpack_from('<I', m, pos); pos += 4
        d = m[pos:min(pos + 4096, end)]; pos += len(d)
        assert zlib.crc32(d) == c; raw += d
    return (lzma1(raw) if comp else bytes(raw)), pos

def main(exe, outdir, want_redist=False):
    f = open(exe, 'rb'); m = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
    t = m.find(b'rDlPtS\xcd\xe6\xd7\x7b\x0b\x2a'); assert t > 0, 'not an Inno Setup installer'
    off0, off1 = struct.unpack_from('<II', m, t + 32)
    sig = m[off0:off0 + 64].rstrip(b'\0').decode()
    assert sig == 'Inno Setup Setup Data (5.6.2) (u)', 'unexpected installer version: ' + sig
    b1, p = read_block(m, off0 + 64); b2, p = read_block(m, p)
    # setup header: 30 UTF-16 strings, 4 byte strings, then 16 entry counts
    pos = 0
    for _ in range(34): pos += 4 + struct.unpack_from('<I', b1, pos)[0]
    counts = struct.unpack_from('<16I', b1, pos); pos += 64
    nfiles, ndata = counts[7], counts[8]
    assert len(b2) == ndata * 74
    def entry(q):   # file entry: 10 strings + 43 fixed bytes (location index at +20)
        s = []
        for _ in range(10):
            if q + 4 > len(b1): return None
            n, = struct.unpack_from('<I', b1, q); q += 4
            if n > 200000 or n % 2 or q + n > len(b1): return None
            s.append(b1[q:q + n].decode('utf-16le', 'replace')); q += n
        if q + 43 > len(b1): return None
        loc, = struct.unpack_from('<I', b1, q + 20)
        if loc >= ndata and loc != 0xFFFFFFFF: return None
        return q + 43, s, loc
    files = None
    for start in range(pos, len(b1)):   # skip the language/message/etc. tables by finding where the file list parses
        q = start; acc = []
        for _ in range(nfiles):
            r = entry(q)
            if r is None: break
            q = r[0]; acc.append(r[1:])
        if len(acc) == nfiles: files = acc; break
    assert files, 'file list not found'
    bre = re.compile(r"before_install(_dependency)?\('([0-9a-f]+)', '(.*)', (\d+)\)$")
    are = re.compile(r"after_install(?:_dependency)?\('[0-9a-f]+', (\d+), (\d+)\)$")
    cur = None; done = 0; total = 0
    for s, loc in files:
        mb = bre.match(s[9]); ma = are.match(s[8])
        if mb:
            name = mb.group(3).replace('\\', '/').lstrip('/')
            skip = bool(mb.group(1)) and not want_redist
            path = os.path.join(outdir, name)
            if not skip: os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
            cur = dict(name=name, md5=hashlib.md5(), want=mb.group(2), parts=int(mb.group(4)), fh=None if skip else open(path, 'wb'))
        if ma and cur:
            if cur['fh']:
                coff, foff, fsize, csize = struct.unpack_from('<IQQQ', b2, loc * 74 + 8)
                sha = b2[loc * 74 + 36: loc * 74 + 56]
                at = off1 + coff; assert m[at:at + 4] == b'zlb\x1a'
                part = m[at + 4: at + 4 + csize][foff:foff + fsize]
                assert hashlib.sha1(part).digest() == sha, 'SHA-1 mismatch in ' + cur['name']
                data = zlib.decompress(part); assert len(data) == int(ma.group(2))
                cur['fh'].write(data); cur['md5'].update(data); total += len(data)
            cur['parts'] -= 1
            if cur['parts'] == 0:
                if cur['fh']:
                    cur['fh'].close(); done += 1
                    assert cur['md5'].hexdigest() == cur['want'], 'MD5 mismatch in ' + cur['name']
                cur = None
    print('extracted %d files, %d bytes, all checksums OK' % (done, total))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], '--redist' in sys.argv)
