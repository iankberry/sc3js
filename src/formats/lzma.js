// LZMA and LZMA2 unpacking, the raw streams with no .xz or .7z wrapping round them: what an Inno
// Setup installer packs its files and its own records with (formats/inno-setup.js).  A plain ES
// module with no dependencies, like everything in formats/: it runs in a browser and in Node.
//
// The decoder takes its input in pieces and gives its output in pieces, so that a stream of
// hundreds of megabytes never has to be held whole: `feed` adds packed bytes, `run` unpacks until
// it has made a given number of bytes or needs more input, and every byte made is handed to the
// `sink` once, in order, as (window, start, end) — a view of the dictionary that is only good until
// `run` goes on.
//
// The format is the one the LZMA SDK's own reference decoder reads: a range coder over adaptive
// bit probabilities, literals coded against the byte at the last match distance, matches by length
// and distance, four distances remembered.  LZMA2 cuts that into chunks of at most 64 KB packed and
// 2 MB unpacked, each starting its range coder afresh and saying what it resets.

const LZMA_STATES = 12;
const LZMA_POS_STATES_MAX = 16;
const LZMA_PROB_INIT = 1024;
// the most packed bytes one symbol can take, with plenty to spare: `run` stops this far short of
// the end of its input unless the input is all there
const LZMA_SYMBOL_MOST = 64;

// The probabilities of a length coder: a choice between short, middle and long lengths, then a
// tree of 3, 3 or 8 bits for each position state.
function lzmaLengthProbs() {
  return new Uint16Array(2 + LZMA_POS_STATES_MAX * 8 * 2 + 256);
}

export class LzmaDecoder {
  // `kind` is 'lzma' (with `props` the stream's lc/lp/pb byte and `dictSize`) or 'lzma2' (with
  // `dictSize` from the stream's one byte of properties, `lzma2DictSize`).
  constructor(kind, { props = 0, dictSize }, sink) {
    this.lzma2 = kind === 'lzma2';
    this.sink = sink;
    // the dictionary: the last `size` bytes made, written round and round
    const size = Math.max(4096, Math.min(dictSize, 0x7ff00000));
    this.window = new Uint8Array(size);
    this.pos = 0;
    // where in the window the bytes not yet handed to the sink start
    this.flushed = 0;
    // whether the window has been written all the way round at least once
    this.full = false;
    // every byte made so far, and how many of them came before the dictionary was last reset
    // (positions within the stream count from there)
    this.total = 0;
    this.base = 0;
    this.input = new Uint8Array(0);
    this.inPos = 0;
    this.ended = false;
    this.finished = false;
    // a match cut short by the end of a run, to be copied first next time
    this.pendingLen = 0;
    this.probs = {
      isMatch: new Uint16Array(LZMA_STATES << 4),
      isRep: new Uint16Array(LZMA_STATES),
      isRepG0: new Uint16Array(LZMA_STATES),
      isRepG1: new Uint16Array(LZMA_STATES),
      isRepG2: new Uint16Array(LZMA_STATES),
      isRep0Long: new Uint16Array(LZMA_STATES << 4),
      posSlot: new Uint16Array(4 << 6),
      posSpecial: new Uint16Array(1 + 114),
      align: new Uint16Array(16),
      len: lzmaLengthProbs(),
      repLen: lzmaLengthProbs(),
      literal: null,
    };
    this.range = 0;
    this.code = 0;
    // LZMA2: what is left of the chunk being unpacked, and its kind
    this.chunkLeft = 0;
    this.chunkPacked = 0;
    this.chunkRaw = false;
    this.chunkEnd = 0;
    this.needProps = true;
    this.needDictReset = true;
    if (!this.lzma2) {
      this.setProps(props);
      this.resetState();
      this.rangeStart = true;
    }
  }

  // Adds packed bytes; `last` says that no more will come.
  feed(bytes, last = false) {
    const left = this.input.length - this.inPos;
    // an LZMA2 chunk's end is a place in the input, which starts afresh here
    this.chunkEnd -= this.inPos;
    if (!left) {
      this.input = bytes;
    } else {
      const joined = new Uint8Array(left + bytes.length);
      joined.set(this.input.subarray(this.inPos));
      joined.set(bytes, left);
      this.input = joined;
    }
    this.inPos = 0;
    this.ended = last;
  }

  // How many fed bytes are still to be read.
  get unread() {
    return this.input.length - this.inPos;
  }

  setProps(byte) {
    if (byte >= 9 * 5 * 5) {
      throw new Error('bad LZMA properties');
    }
    this.lc = byte % 9;
    byte = (byte / 9) | 0;
    this.lp = byte % 5;
    this.pb = (byte / 5) | 0;
    if (this.lzma2 && this.lc + this.lp > 4) {
      throw new Error('bad LZMA2 properties');
    }
    const literals = 0x300 << (this.lc + this.lp);
    if (!this.probs.literal || this.probs.literal.length !== literals) {
      this.probs.literal = new Uint16Array(literals);
    }
  }

  resetState() {
    for (const table of Object.values(this.probs)) {
      table.fill(LZMA_PROB_INIT);
    }
    this.state = 0;
    this.rep0 = 0;
    this.rep1 = 0;
    this.rep2 = 0;
    this.rep3 = 0;
  }

  // ----- the range coder -----

  initRange() {
    if (this.input[this.inPos] !== 0) {
      throw new Error('bad LZMA stream start');
    }
    this.code =
      ((this.input[this.inPos + 1] << 24) |
        (this.input[this.inPos + 2] << 16) |
        (this.input[this.inPos + 3] << 8) |
        this.input[this.inPos + 4]) >>>
      0;
    this.range = 0xffffffff;
    this.inPos += 5;
  }

  bit(probs, i) {
    const p = probs[i];
    const bound = (this.range >>> 11) * p;
    let bit;
    if (this.code < bound) {
      this.range = bound;
      probs[i] = p + ((2048 - p) >>> 5);
      bit = 0;
    } else {
      this.range -= bound;
      this.code -= bound;
      probs[i] = p - (p >>> 5);
      bit = 1;
    }
    if (this.range < 0x1000000) {
      this.range *= 256;
      this.code = this.code * 256 + (this.input[this.inPos++] | 0);
    }
    return bit;
  }

  tree(probs, base, bits) {
    let m = 1;
    for (let i = 0; i < bits; i++) {
      m = (m << 1) | this.bit(probs, base + m);
    }
    return m - (1 << bits);
  }

  reverseTree(probs, base, bits) {
    let m = 1;
    let symbol = 0;
    for (let i = 0; i < bits; i++) {
      const b = this.bit(probs, base + m);
      m = (m << 1) | b;
      symbol |= b << i;
    }
    return symbol;
  }

  direct(bits) {
    let result = 0;
    for (let i = 0; i < bits; i++) {
      this.range = this.range >>> 1;
      let b = 0;
      if (this.code >= this.range) {
        this.code -= this.range;
        b = 1;
      }
      result = ((result << 1) | b) >>> 0;
      if (this.range < 0x1000000) {
        this.range *= 256;
        this.code = this.code * 256 + (this.input[this.inPos++] | 0);
      }
    }
    return result;
  }

  length(probs, posState) {
    if (!this.bit(probs, 0)) {
      return this.tree(probs, 2 + (posState << 3), 3);
    }
    if (!this.bit(probs, 1)) {
      return 8 + this.tree(probs, 2 + 128 + (posState << 3), 3);
    }
    return 16 + this.tree(probs, 2 + 256, 8);
  }

  // ----- the dictionary -----

  // Hands the bytes made since the last time to the sink.
  flush() {
    if (this.pos > this.flushed) {
      this.sink(this.window, this.flushed, this.pos);
    }
    this.flushed = this.pos;
  }

  put(byte) {
    this.window[this.pos++] = byte;
    this.total++;
    if (this.pos === this.window.length) {
      this.flush();
      this.pos = 0;
      this.flushed = 0;
      this.full = true;
    }
  }

  // The byte `distance` + 1 back.
  back(distance) {
    let i = this.pos - distance - 1;
    if (i < 0) {
      i += this.window.length;
    }
    return this.window[i];
  }

  // Copies `len` bytes from `rep0` + 1 back, or as many of them as `limit` allows; the rest wait.
  copy(len, limit) {
    const n = Math.min(len, limit - this.total);
    const w = this.window;
    const size = w.length;
    let from = this.pos - this.rep0 - 1;
    if (from < 0) {
      from += size;
    }
    for (let i = 0; i < n; i++) {
      w[this.pos++] = w[from++];
      if (from === size) {
        from = 0;
      }
      if (this.pos === size) {
        this.flush();
        this.pos = 0;
        this.flushed = 0;
        this.full = true;
      }
    }
    this.total += n;
    this.pendingLen = len - n;
  }

  // ----- unpacking -----

  // Unpacks until `limit` bytes have been made in all, the input runs short, or the stream ends.
  // Returns 'done' (the limit reached), 'more' (feed more) or 'end' (the stream is over).
  run(limit = Infinity) {
    const status = this.lzma2 ? this.runLzma2(limit) : this.runLzma(limit);
    this.flush();
    return status;
  }

  // Raw LZMA up to `limit` bytes made in all.
  runLzma(limit) {
    if (this.rangeStart) {
      if (this.unread < 5) {
        return this.ended ? 'end' : 'more';
      }
      this.initRange();
      this.rangeStart = false;
    }
    if (this.pendingLen) {
      this.copy(this.pendingLen, limit);
    }
    const p = this.probs;
    const pbMask = (1 << this.pb) - 1;
    const lpMask = (1 << this.lp) - 1;
    const lc = this.lc;
    const safe = this.ended ? Infinity : this.input.length - LZMA_SYMBOL_MOST;
    while (this.total < limit) {
      if (this.inPos >= safe) {
        return 'more';
      }
      if (this.ended && this.inPos > this.input.length + LZMA_SYMBOL_MOST) {
        // past the end of the input: an LZMA stream with no end marker is over
        this.finished = true;
        return 'end';
      }
      const at = this.total - this.base;
      const posState = at & pbMask;
      const state = this.state;
      if (!this.bit(p.isMatch, (state << 4) + posState)) {
        // a literal
        const prev = at || this.full ? this.back(0) : 0;
        const base = 0x300 * (((at & lpMask) << lc) + (prev >> (8 - lc)));
        let symbol = 1;
        if (state >= 7) {
          let match = this.back(this.rep0);
          do {
            const matchBit = (match >> 7) & 1;
            match <<= 1;
            const b = this.bit(p.literal, base + ((1 + matchBit) << 8) + symbol);
            symbol = (symbol << 1) | b;
            if (matchBit !== b) {
              break;
            }
          } while (symbol < 0x100);
        }
        while (symbol < 0x100) {
          symbol = (symbol << 1) | this.bit(p.literal, base + symbol);
        }
        this.put(symbol & 0xff);
        this.state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
        continue;
      }
      let len;
      if (this.bit(p.isRep, state)) {
        if (!at && !this.full) {
          throw new Error('bad LZMA stream: a repeat before any byte');
        }
        if (!this.bit(p.isRepG0, state)) {
          if (!this.bit(p.isRep0Long, (state << 4) + posState)) {
            // a single byte from the last distance
            this.state = state < 7 ? 9 : 11;
            this.put(this.back(this.rep0));
            continue;
          }
        } else {
          let distance;
          if (!this.bit(p.isRepG1, state)) {
            distance = this.rep1;
          } else {
            if (!this.bit(p.isRepG2, state)) {
              distance = this.rep2;
            } else {
              distance = this.rep3;
              this.rep3 = this.rep2;
            }
            this.rep2 = this.rep1;
          }
          this.rep1 = this.rep0;
          this.rep0 = distance;
        }
        len = this.length(p.repLen, posState);
        this.state = state < 7 ? 8 : 11;
      } else {
        this.rep3 = this.rep2;
        this.rep2 = this.rep1;
        this.rep1 = this.rep0;
        len = this.length(p.len, posState);
        this.state = state < 7 ? 7 : 10;
        const lenState = len < 3 ? len : 3;
        const slot = this.tree(p.posSlot, lenState << 6, 6);
        if (slot < 4) {
          this.rep0 = slot;
        } else {
          const bits = (slot >>> 1) - 1;
          let distance = ((2 | (slot & 1)) << bits) >>> 0;
          if (slot < 14) {
            distance += this.reverseTree(p.posSpecial, distance - slot, bits);
          } else {
            distance += this.direct(bits - 4) * 16;
            distance += this.reverseTree(p.align, 0, 4);
          }
          if (distance === 0xffffffff) {
            // the end marker
            this.finished = true;
            return 'end';
          }
          this.rep0 = distance;
        }
        if (this.rep0 >= this.total - this.base && !this.full) {
          throw new Error('bad LZMA stream: a match before the start');
        }
      }
      this.copy(len + 2, limit);
    }
    return 'done';
  }

  runLzma2(limit) {
    for (;;) {
      if (this.total >= limit) {
        return 'done';
      }
      if (this.chunkLeft) {
        if (this.chunkRaw) {
          const n = Math.min(this.chunkLeft, this.unread, limit - this.total);
          if (!n) {
            return this.ended ? 'end' : 'more';
          }
          for (let i = 0; i < n; i++) {
            this.put(this.input[this.inPos++]);
          }
          this.chunkLeft -= n;
          continue;
        }
        if (this.lzma2Chunk(limit)) {
          return 'done';
        }
        continue;
      }
      // a chunk's head, with the whole chunk after it: LZMA runs need all of theirs fed
      if (!this.unread) {
        return this.ended ? 'end' : 'more';
      }
      const control = this.input[this.inPos];
      if (control === 0) {
        this.inPos++;
        this.finished = true;
        return 'end';
      }
      if (control === 1 || control === 2) {
        if (this.unread < 3) {
          return this.ended ? 'end' : 'more';
        }
        if (control === 1) {
          this.resetDictionary();
        } else if (this.needDictReset) {
          throw new Error('bad LZMA2 stream: no dictionary reset at its start');
        }
        this.chunkLeft = ((this.input[this.inPos + 1] << 8) | this.input[this.inPos + 2]) + 1;
        this.chunkRaw = true;
        this.inPos += 3;
        continue;
      }
      if (control < 0x80) {
        throw new Error('bad LZMA2 control byte ' + control);
      }
      const reset = (control >> 5) & 3;
      const head = reset >= 2 ? 6 : 5;
      if (this.unread < head) {
        return this.ended ? 'end' : 'more';
      }
      const at = this.inPos;
      const unpacked =
        ((control & 0x1f) << 16) + (this.input[at + 1] << 8) + this.input[at + 2] + 1;
      const packed = (this.input[at + 3] << 8) + this.input[at + 4] + 1;
      if (this.unread < head + packed && !this.ended) {
        return 'more';
      }
      if (reset === 3) {
        this.resetDictionary();
      } else if (this.needDictReset) {
        throw new Error('bad LZMA2 stream: no dictionary reset at its start');
      }
      if (reset >= 2) {
        this.setProps(this.input[at + 5]);
        this.needProps = false;
      } else if (this.needProps) {
        throw new Error('bad LZMA2 stream: no properties at its start');
      }
      if (reset >= 1) {
        this.resetState();
      }
      this.inPos = at + head;
      this.chunkEnd = this.inPos + packed;
      this.chunkLeft = unpacked;
      this.chunkRaw = false;
      this.pendingLen = 0;
      this.rangeStart = true;
      if (this.lzma2Chunk(limit)) {
        return 'done';
      }
    }
  }

  // Unpacks the rest of an LZMA2 chunk of LZMA, or as much as `limit` allows.  Returns whether the
  // limit came first, the rest of the chunk waiting for the next run.
  lzma2Chunk(limit) {
    // the chunk's bytes are all fed, and its run reads only them: no margin is kept
    const wasEnded = this.ended;
    this.ended = true;
    const before = this.total;
    const status = this.runLzma(Math.min(limit, this.total + this.chunkLeft));
    this.ended = wasEnded;
    this.chunkLeft -= this.total - before;
    if (this.chunkLeft) {
      if (status !== 'done') {
        throw new Error('bad LZMA2 chunk: it ended early');
      }
      return true;
    }
    if (this.inPos > this.chunkEnd) {
      throw new Error('bad LZMA2 chunk: it read past its end');
    }
    this.inPos = this.chunkEnd;
    return false;
  }

  // Starts the dictionary afresh (LZMA2): nothing before this point can be copied.
  resetDictionary() {
    this.needDictReset = false;
    this.base = this.total;
    this.full = false;
  }
}

// The dictionary size an LZMA2 stream's one byte of properties gives.
export function lzma2DictSize(byte) {
  if (byte > 40) {
    throw new Error('bad LZMA2 dictionary size');
  }
  return byte === 40 ? 0xffffffff : (2 | (byte & 1)) * 2 ** ((byte >> 1) + 11);
}
