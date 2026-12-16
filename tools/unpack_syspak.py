"""Unpack Apps/Sys/SYS.PAK (the game's 51 settings files).  usage: python3 unpack_syspak.py game/Apps/Sys/SYS.PAK outdir
Format: u32 count, then per file: u32 name length, name, u32 offset.  A file runs to the next file's offset.
The .ini files inside are text with a length byte in front of each line; `strings` reads them fine."""
import struct, sys, os
pak = open(sys.argv[1], 'rb').read(); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
n, = struct.unpack_from('<I', pak, 0); p = 4; ents = []
for _ in range(n):
    ln, = struct.unpack_from('<I', pak, p); p += 4; name = pak[p:p + ln].decode('latin1'); p += ln
    off, = struct.unpack_from('<I', pak, p); p += 4; ents.append((name, off))
for i, (name, off) in enumerate(ents):
    end = ents[i + 1][1] if i + 1 < n else len(pak)
    open(os.path.join(out, os.path.basename(name)), 'wb').write(pak[off:end])
print(n, 'files written to', out)
