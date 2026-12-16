"""Reader for the street sim's tables: the scripts, attributes, lanes and producers that drive SimCity 3000's
cars, people, trains, boats and aircraft.  docs/systems/STREETSIM-NOTES.md explains every field and where it was confirmed.

usage: python3 tools/ssim.py game [what] [--uk]
  what: check (default)  parse every record of every table and report counts
        scripts          Apps/Res/SIMSCRPT.IXF: the 24 scripts, step by step
        people           PATTRIB: each kind of person, its sprite, script and animations, and its pace in tiles a second
        vehicles         VATTRIB: each vehicle, its sprite, script, sounds, length and speed
        speeds           TRBLKATT: the speeds on the lanes of every kind of road, rail and highway piece
        block ID         TRBLKATT: one traffic block in full (ID as in the file: piece << 8 | rotation, hex or decimal)
        paths            VPATHATT and PPATHATT: every lane and pavement path, with its length in tiles
        producers        PPLPROD, VCLPROD, TRNPROD, AIRTRMGR: who and what each producer sends out
  --uk  read the lanes of the English-UK folder instead of ENGLISH

Units (from STRTSIM.DLL): a tile is 256 across; a speed of 115200 is one tile a second; times are microseconds."""
import os, re, struct, sys, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ixf import IXF

TILE = 256            # position units in a tile
SPEED = 115200        # a speed number over this is tiles a second (the game multiplies by 2.22222e-9 units a microsecond)
SCRIPT_TYPE, SCRIPT_SEGMENT = 0x822B51AA, 0xE22B51C4     # the key every script is named by: instance, type; group = number

def u32(d, o): return struct.unpack_from('<I', d, o)[0]
def find(root, *parts):
    """Path under root, whatever the letters' case on disk."""
    p = root
    for part in parts:
        hit = [n for n in os.listdir(p) if n.lower() == part.lower()]
        if not hit: raise FileNotFoundError(os.path.join(p, part))
        p = os.path.join(p, hit[0])
    return p
def records(root, *parts):
    x = IXF(find(root, *parts))
    return [(e[1], x.get(e)) for e in x.entries]

# ---- SIMSCRPT.IXF: text; a step count, then per step "op argc" and one argument a line
def scripts(game):
    out = {}
    for num, d in records(game, 'Apps', 'Res', 'SIMSCRPT.IXF'):
        t = d.decode('latin1').split(); n = int(t[0]); p = 1; steps = []
        for _ in range(n):
            op, c = int(t[p]), int(t[p + 1]); steps.append((op, [int(v) for v in t[p + 2:p + 2 + c]])); p += 2 + c
        assert p == len(t), num
        out[num] = steps
    return out
def tiles(v): return v / SPEED
def say_step(op, a, vehicle):
    if op == 0 and vehicle: return 'drive %s path pieces showing animation %d' % (spread(a[0], a[1]), a[2])
    if op == 0: return 'walk %s path pieces showing animation %d at %d +-%d (%.3f +-%.3f tiles/s)' % (spread(a[0], a[1]), a[2], a[3], a[4], tiles(a[3]), tiles(a[4]))
    if op == 1: return 'stand and play animation %d %s times' % (a[0], spread(a[1], a[2]))
    if op == 2: return 'run script %d %s times' % (a[2], spread(a[3], a[4]))
    if op == 3: return 'follow the vehicle in front showing animation %d' % a[0]
    return 'op %d %s (handled only by the parade-like vehicle classes)' % (op, a)
def spread(n, var): return '%d +-%d' % (n, var) if var else '%d' % n

# ---- ANSPRATT: a sprite's animations.  BIN\r, 8 bytes, u32 sprite, u32 count, then {u32 id, u8 n, n x u16 frame}
def animations(game):
    out = {}
    for f in ('ANSPRATT.IXF', 'AnSprAtt_Holidays.IXF'):
        for sprite, d in records(game, 'Apps', 'Res', 'SSimData', f):
            assert d[:4] == b'BIN\r'; n = u32(d, 16); p = 20; a = {}
            for _ in range(n):
                aid = u32(d, p); c = d[p + 4]; a[aid] = list(struct.unpack_from('<%dH' % c, d, p + 5)); p += 5 + 2 * c
            assert p == len(d), (f, sprite)
            out[sprite] = a
    return out

# ---- PATTRIB: BIN\r, sprite key (instance at 12), script key (number at 24)
def people(game):
    out = {}
    for f in ('PATTRIB.IXF', 'PAttrib_Holidays.IXF'):
        for kind, d in records(game, 'Apps', 'Res', 'SSimData', f):
            assert d[:4] == b'BIN\r' and len(d) == 28, (f, kind)
            out[kind] = dict(sprite=u32(d, 12), script=u32(d, 24))
    return out

# ---- VATTRIB: BIN\r, u8 emergency, 3 x u32 sound, u32 length, sprite key (instance at 29), script key (number at 41), u32 speed
def vehicles(game):
    out = {}
    for f in ('VATTRIB.IXF', 'VAttrib_Holidays.IXF'):
        for kind, d in records(game, 'Apps', 'Res', 'SSimData', f):
            assert d[:4] == b'BIN\r' and len(d) == 49, (f, kind)
            s1, s2, s3, length = struct.unpack_from('<4I', d, 5)
            out[kind] = dict(emergency=d[4], sounds=(s1, s2, s3), length=length, sprite=u32(d, 29), script=u32(d, 41), speed=u32(d, 45))
    return out

# ---- TRBLKATT: one traffic block per network piece and rotation: the pavements' and the lanes' graph across one tile
def block(d):
    assert d[:4] == b'BIN\r'
    out = dict(heights=struct.unpack_from('<4i', d, 4), flag=d[20], people=[], vehicles=[]); p = 21
    assert d[p:p + 4] == b'BIN\r'; n = u32(d, p + 4); p += 8
    for _ in range(n):
        i, x, y, z, k = struct.unpack_from('<I3iI', d, p); p += 20; links = []
        for _ in range(k):
            to, flag, path, rev = struct.unpack_from('<BBII', d, p); p += 10
            links.append(dict(to=to, flag=flag, path=path, reversed=rev))
        out['people'].append(dict(id=i, at=(x, y, z), links=links))
    if p < len(d):
        assert d[p:p + 4] == b'BIN\r'; n = u32(d, p + 4); p += 8
        for _ in range(n):
            i, b, x, y, z, k = struct.unpack_from('<IB3iI', d, p); p += 21; links = []
            for _ in range(k):
                to, flag, path, speed = struct.unpack_from('<BBII', d, p); p += 10
                links.append(dict(to=to, flag=flag, path=path, speed=speed))
            out['vehicles'].append(dict(id=i, b=b, at=(x, y, z), links=links))
    assert p == len(d)
    return out
def lanes_folder(uk): return 'English-UK' if uk else 'ENGLISH'
def blocks(game, uk=False):
    return {i: block(d) for i, d in records(game, 'Apps', 'Res', 'SSimData', lanes_folder(uk), 'TRBLKATT.IXF')}

# ---- VPATHATT / PPATHATT: BIN\r, u32 count, count x (i32 x, y, z), then headings and trailing numbers (see the notes)
def path(d):
    assert d[:4] == b'BIN\r'; n = u32(d, 4)
    pts = [struct.unpack_from('<3i', d, 8 + 12 * i) for i in range(n)]
    return dict(points=pts, tail=d[8 + 12 * n:])
def length(pts):
    return sum(sum((a - b) ** 2 for a, b in zip(p, q)) ** 0.5 for p, q in zip(pts, pts[1:])) / TILE
def vehicle_paths(game, uk=False):
    return {i: path(d) for i, d in records(game, 'Apps', 'Res', 'SSimData', lanes_folder(uk), 'VPATHATT.IXF')}
def people_paths(game):
    return {i: path(d) for i, d in records(game, 'Apps', 'Res', 'SSimData', 'PPATHATT.IXF')}

# ---- producers
def people_producers(game):
    """PPLPROD: BIN!, u32 countries, each {name, u32 modes, each {u32 mode, u32 n, float rate, u32 k, n x (u32 weight, key)}}"""
    out = {}
    for f in ('PPLPROD.IXF', 'PplProd_Holidays.IXF'):
        for num, d in records(game, 'Apps', 'Res', 'SSimData', f):
            assert d[:4] == b'BIN!'; p = 8; countries = []
            for _ in range(u32(d, 4)):
                ln = u32(d, p); name = d[p + 4:p + 4 + ln].decode('latin1'); p += 4 + ln; modes = []
                nm = u32(d, p); p += 4
                for _ in range(nm):
                    mode, n, rate, k = struct.unpack_from('<IIfI', d, p); p += 16; who = []
                    for _ in range(n):
                        w, _g, _t, kind = struct.unpack_from('<4I', d, p); p += 16; who.append((kind, w))
                    modes.append(dict(mode=mode, rate=rate, k=k, who=who))
                countries.append((name, modes))
            assert p == len(d), (f, num)
            out.setdefault(num, []).extend(countries)
    return out
def vehicle_producers(game):
    """VCLPROD: BIN\\r, float rate, u32 n, n x (u32 weight, key)"""
    out = {}
    for num, d in records(game, 'Apps', 'Res', 'SSimData', 'VCLPROD.IXF'):
        rate, n = struct.unpack_from('<fI', d, 4); assert 12 + 16 * n == len(d)
        out[num] = dict(rate=rate, what=[(struct.unpack_from('<4I', d, 12 + 16 * i)[3], u32(d, 12 + 16 * i)) for i in range(n)])
    return out
def text_records(game, name):
    return {num: d.decode('latin1').split() for num, d in records(game, 'Apps', 'Res', name)}
def mode_name(m):
    if m <= 0xffff: return str(m)
    return '%d/%d to %d/%d' % (m >> 24, m >> 16 & 255, m >> 8 & 255, m & 255)      # month/day to month/day

# ---- names, from Occupant.ini inside SYS.PAK
def names(game):
    try: pak = open(find(game, 'Apps', 'Sys', 'SYS.PAK'), 'rb').read()
    except FileNotFoundError: return {}
    out = {}
    for m in re.finditer(rb'0x207EDC0E,0x0000057E,0x([0-9A-Fa-f]{8})=\((\d+)\) ', pak):
        line = pak[m.end():m.start() + u32(pak, m.start() - 4)]       # a u32 length sits in front of every line
        out[int(m.group(1), 16)] = line.decode('latin1').strip()
    return out

def main(argv):
    uk = '--uk' in argv; argv = [a for a in argv if a != '--uk']
    if len(argv) < 2: print(__doc__); return 2
    game = argv[1]; what = argv[2] if len(argv) > 2 else 'check'; nm = names(game)
    if what == 'check':
        s, an, pe, ve = scripts(game), animations(game), people(game), vehicles(game)
        print('%d scripts, %d animated sprites, %d kinds of people, %d vehicles' % (len(s), len(an), len(pe), len(ve)))
        for k, v in list(pe.items()) + list(ve.items()):
            assert v['script'] == 0 or v['script'] in s, k
        for folder in (False, True):
            bl, vp = blocks(game, folder), vehicle_paths(game, folder); pp = people_paths(game)
            for b in bl.values():
                for nd in b['vehicles']:
                    for l in nd['links']: assert l['path'] in vp or (l['to'], l['path']) == (255, 0), hex(l['path'])
                for nd in b['people']:
                    for l in nd['links']: assert l['path'] in pp or (l['to'], l['path']) == (255, 0), hex(l['path'])
            print('%s: %d traffic blocks, %d lanes; %d pavement paths; every link names a path that exists' % (lanes_folder(folder), len(bl), len(vp), len(pp)))
        print('%d people producers, %d vehicle producers' % (len(people_producers(game)), len(vehicle_producers(game))))
    elif what == 'scripts':
        used = collections.defaultdict(list)
        for k, v in people(game).items(): used[v['script']].append('person %d' % k)
        ve = vehicles(game)
        for k, v in ve.items(): used[v['script']].append('vehicle %d' % k)
        all_scripts = scripts(game)
        for num, steps in all_scripts.items():
            for op, a in steps:
                if op == 2: used[a[2]].append('script %d' % num)
        for num, steps in all_scripts.items():
            vehicle = any(u.startswith('vehicle') for u in used[num])
            print('script %d   used by: %s' % (num, ', '.join(used[num]) or 'nothing in these tables'))
            for op, a in steps: print('    %d %s   %s' % (op, a, say_step(op, a, vehicle)))
    elif what == 'people':
        s, an = scripts(game), animations(game)
        for k, v in people(game).items():
            walk = [a for op, a in s.get(v['script'], []) if op == 0]
            pace = ', '.join('%.3f+-%.3f' % (tiles(a[3]), tiles(a[4])) for a in walk) or '-'
            print('person %3d  sprite %5d %-30s script %2d  tiles/s %-26s animations %s' % (k, v['sprite'], nm.get(v['sprite'], '?'), v['script'], pace,
                  ' '.join('%d:%d frames' % (i, len(f)) for i, f in an.get(v['sprite'], {}).items())))
    elif what == 'vehicles':
        for k, v in vehicles(game).items():
            print('vehicle %3d  sprite %5d %-34s script %4d  emergency %d  sounds %3d %3d %3d  length %3d  speed %6d (%.2f tiles/s)' % (
                  k, v['sprite'], nm.get(v['sprite'], '?'), v['script'], v['emergency'], *v['sounds'], v['length'], v['speed'], tiles(v['speed'])))
    elif what == 'speeds':
        by = collections.defaultdict(collections.Counter)
        for i, b in blocks(game, uk).items():
            for nd in b['vehicles']:
                for l in nd['links']: by[i >> 8][l['speed']] += 1
        for piece in sorted(by):
            print('%5d %-36s %s' % (piece, nm.get(piece, '?'), '  '.join('%d (%.3f tiles/s) x%d' % (sp, tiles(sp), c) for sp, c in sorted(by[piece].items()))))
    elif what == 'block':
        i = int(argv[3], 0); b = blocks(game, uk)[i]; vp = vehicle_paths(game, uk); pp = people_paths(game)
        print('block 0x%x: piece %d (%s) rotation %d, corner heights %s, flag %d' % (i, i >> 8, nm.get(i >> 8, '?'), i & 255, b['heights'], b['flag']))
        for who, paths, last in (('people', pp, 'reversed'), ('vehicles', vp, 'speed')):
            print(' ' + who)
            for nd in b[who]:
                print('  node %d at %s' % (nd['id'], nd['at']))
                for l in nd['links']:
                    if l['to'] == 255: print('    leaves the tile heading %d of 32, %s %d' % (l['flag'], last, l[last]))
                    else: print('    to node %d, flag %d, %s %d, path 0x%x %s' % (l['to'], l['flag'], last, l[last], l['path'], paths[l['path']]['points']))
    elif what == 'paths':
        for title, table in (('lane', vehicle_paths(game, uk)), ('pavement', people_paths(game))):
            for i, p in table.items():
                print('%s 0x%08x  %5.3f tiles  %s  tail %s' % (title, i, length(p['points']), p['points'], p['tail'].hex()))
    elif what == 'producers':
        for num, countries in people_producers(game).items():
            for name, modes in countries:
                for m in modes:
                    print('people %4d %-4s mode %-22s rate %-5.3g k %d   %s' % (num, name, mode_name(m['mode']), m['rate'], m['k'], ' '.join('%d:%d' % w for w in m['who'])))
        for num, v in vehicle_producers(game).items():
            print('vehicles %4d rate %-5.3g  %s' % (num, v['rate'], ' '.join('%d:%d' % w for w in v['what'])))
        for f in ('TRNPROD.IXF', 'AIRTRMGR.IXF'):
            for num, t in text_records(game, f).items(): print('%s %d: %s' % (f, num, ' '.join(t)))
    else: print(__doc__); return 2
if __name__ == '__main__': sys.exit(main(sys.argv))
