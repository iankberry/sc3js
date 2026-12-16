"""TKB1 property lists (occupant attribute records in OccupantAttribs*.IXF, flora sets, building sets)."""
import struct
def parse(d):
    assert d[:4] == b'TKB1', d[:4]
    pos = 4; props = {}
    while pos + 8 <= len(d):
        pid, typ, cnt = struct.unpack_from('<IHH', d, pos); pos += 8
        if typ == 7:
            vals = []
            for _ in range(cnt):
                n, = struct.unpack_from('<I', d, pos); pos += 4
                vals.append(d[pos:pos + n].decode('latin1')); pos += n
        elif typ == 8:
            vals = [struct.unpack_from('<3I', d, pos + 12 * i) for i in range(cnt)]; pos += 12 * cnt
        elif typ == 3:
            vals = list(struct.unpack_from('<%dI' % cnt, d, pos)); pos += 4 * cnt
        elif typ == 1:
            vals = list(d[pos:pos + cnt]); pos += cnt
        elif typ == 2:
            vals = list(struct.unpack_from('<%dH' % cnt, d, pos)); pos += 2 * cnt
        else:
            raise ValueError('unknown TKB type %d for prop %x at %d' % (typ, pid, pos))
        props[pid] = vals
    return props
