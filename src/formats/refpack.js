// RefPack, the compression the game's files use (Electronic Arts' "QFS", signature 10 FB):
// unpacking and packing.  A plain ES module with no dependencies, like everything in formats/: it
// runs in a browser and in Node.  docs/formats/IXF-REFPACK-NOTES.md describes the format.

// ---------- RefPack (EA "QFS", signature 10 FB) ----------
// Unpacks the RefPack data that starts at `pos` of `src`.  The data gives its unpacked size in three
// bytes, so of a size of 16 MB or more only the low 24 bits; where what holds the data keeps the
// whole size (a city file does, beside its data), `whole` is that size, used where its low 24 bits
// are the data's own.
export function refpack(src, pos = 0, whole = 0) {
  if (src[pos + 1] !== 0xfb) {
    throw new Error('not RefPack data');
  }
  const flags = src[pos];
  pos += 2;
  if (flags & 1) {
    pos += 3;
  }
  const short = (src[pos] << 16) | (src[pos + 1] << 8) | src[pos + 2];
  const size = whole > short && (whole & 0xffffff) === short ? whole : short;
  pos += 3;
  const out = new Uint8Array(size);
  let outPos = 0;
  for (;;) {
    const control = src[pos++];
    let plain;
    let copy = 0;
    let distance = 0;
    if (control < 0x80) {
      const b1 = src[pos++];
      plain = control & 3;
      copy = ((control & 0x1c) >> 2) + 3;
      distance = ((control & 0x60) << 3) + b1 + 1;
    } else if (control < 0xc0) {
      const b1 = src[pos++];
      const b2 = src[pos++];
      plain = b1 >> 6;
      copy = (control & 0x3f) + 4;
      distance = ((b1 & 0x3f) << 8) + b2 + 1;
    } else if (control < 0xe0) {
      const b1 = src[pos++];
      const b2 = src[pos++];
      const b3 = src[pos++];
      plain = control & 3;
      copy = ((control & 0x0c) << 6) + b3 + 5;
      distance = ((control & 0x10) << 12) + (b1 << 8) + b2 + 1;
    } else if (control < 0xfc) {
      plain = ((control & 0x1f) << 2) + 4;
    } else {
      plain = control & 3;
      while (plain--) {
        out[outPos++] = src[pos++];
      }
      break;
    }
    while (plain--) {
      out[outPos++] = src[pos++];
    }
    for (let from = outPos - distance; copy--;) {
      out[outPos++] = out[from++];
    }
  }
  return out;
}

// Packs data as RefPack.  Greedy matching with short hash chains; any RefPack reader, the one above
// included, unpacks it.  The size it writes is the low 24 bits of the data's (all of it below
// 16 MB), as the format has room for.
export function refpackCompress(src) {
  const total = src.length;
  const out = new Uint8Array(total + (total >> 4) + 64);
  const HASH_BITS = 16;
  const head = new Int32Array(1 << HASH_BITS).fill(-1);
  const prev = new Int32Array(total);
  let outPos = 0;
  let unwritten = 0;
  let pos = 0; // lit = first byte not yet written
  out[outPos++] = 0x10;
  out[outPos++] = 0xfb;
  out[outPos++] = (total >>> 16) & 255;
  out[outPos++] = (total >>> 8) & 255;
  out[outPos++] = total & 255;
  const hash = (at) =>
    Math.imul((src[at] << 16) | (src[at + 1] << 8) | src[at + 2], 0x9e3779b1) >>> (32 - HASH_BITS);
  const plainRuns = (end) => {
    while (end - unwritten >= 4) {
      const run = Math.min(112, (end - unwritten) & ~3);
      out[outPos++] = 0xe0 + (run >> 2) - 1;
      out.set(src.subarray(unwritten, unwritten + run), outPos);
      outPos += run;
      unwritten += run;
    }
  };
  while (pos < total) {
    let matchLength = 0;
    let matchDistance = 0;
    if (pos + 3 <= total) {
      const slot = hash(pos);
      const longest = Math.min(1028, total - pos);
      for (
        let candidate = head[slot], tries = 24;
        candidate >= 0 && tries-- && pos - candidate <= 131072;
        candidate = prev[candidate]
      ) {
        // only a candidate that agrees one byte past the best so far can beat it
        if (matchLength && src[candidate + matchLength] !== src[pos + matchLength]) {
          continue;
        }
        let length = 0;
        while (length < longest && src[candidate + length] === src[pos + length]) {
          length++;
        }
        if (length > matchLength) {
          matchLength = length;
          matchDistance = pos - candidate;
          if (length === longest) {
            break;
          }
        }
      }
      prev[pos] = head[slot];
      head[slot] = pos;
    }
    if (
      matchLength >= 3 &&
      (matchDistance <= 1024 || (matchLength >= 4 && matchDistance <= 16384) || matchLength >= 5)
    ) {
      plainRuns(pos);
      const plain = pos - unwritten;
      const distance = matchDistance - 1; // 0..3 plain bytes ride along with the copy
      if (matchDistance <= 1024 && matchLength <= 10) {
        out[outPos++] = ((distance >> 8) << 5) | ((matchLength - 3) << 2) | plain;
        out[outPos++] = distance & 255;
      } else if (matchDistance <= 16384 && matchLength <= 67) {
        out[outPos++] = 0x80 | (matchLength - 4);
        out[outPos++] = (plain << 6) | (distance >> 8);
        out[outPos++] = distance & 255;
      } else {
        out[outPos++] = 0xc0 | ((distance >> 16) << 4) | (((matchLength - 5) >> 8) << 2) | plain;
        out[outPos++] = (distance >> 8) & 255;
        out[outPos++] = distance & 255;
        out[outPos++] = (matchLength - 5) & 255;
      }
      for (let k = unwritten; k < pos; k++) {
        out[outPos++] = src[k];
      }
      for (let k = pos + 1; k < pos + matchLength && k + 3 <= total; k++) {
        const slot = hash(k);
        prev[k] = head[slot];
        head[slot] = k;
      }
      pos += matchLength;
      unwritten = pos;
    } else {
      pos++;
    }
  }
  plainRuns(total);
  out[outPos++] = 0xfc | (total - unwritten);
  for (let k = unwritten; k < total; k++) {
    out[outPos++] = src[k];
  }
  return out.slice(0, outPos);
}
