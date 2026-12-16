"""Reader for Maxis IXF containers (SimCity 3000): .ixf .dat .sc3 .sct .st3 .snr .bld ..."""
import struct
MAGIC = b'\xd7\x81\xc3\x80'
class IXF:
    def __init__(self, path):
        self.path = path
        self.data = open(path, 'rb').read()
        if self.data[:4] != MAGIC: raise ValueError('not IXF: ' + path)
        self.entries = []
        pos = 4; first = len(self.data)
        while pos + 20 <= first:
            t, g, i, off, ln = struct.unpack_from('<5I', self.data, pos)
            if t == 0 and g == 0 and i == 0 and off == 0 and ln == 0: break
            self.entries.append((t, g, i, off, ln)); pos += 20
            if ln: first = min(first, off)
        self.dir_end = pos
    def get(self, e): return self.data[e[3]:e[3] + e[4]]
    def find(self, t=None, g=None, i=None):
        return [e for e in self.entries if (t is None or e[0] == t) and (g is None or e[1] == g) and (i is None or e[2] == i)]
def is_ixf(path):
    with open(path, 'rb') as f: return f.read(4) == MAGIC
