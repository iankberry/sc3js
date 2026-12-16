// LZMA and LZMA2 unpacking (formats/lzma.js), with no game files: three small streams made by
// Python's lzma module from a text the check makes itself, unpacked whole, then fed a few bytes
// at a time with the output asked for in small steps (the way the installer's chunks are read),
// then with a limit that cuts a match short.  Each must give the text back exactly.
//
// usage: node checks/checklzma.mjs
import { LzmaDecoder, lzma2DictSize } from '../src/formats/lzma.js';
import { checker } from './kit.mjs';

let failures = 0;
const check = checker('plain', () => failures++);

// The text the streams were made from: words and, every fiftieth, forty bytes of noise, by a
// linear congruential generator.
function text(words, seed) {
  const names =
    'road rail power water zone tree park school tax budget river hill tower port farm smog fire crime grid pipe'.split(
      ' ',
    );
  const out = [];
  let x = seed;
  const step = () => (x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff);
  for (let i = 0; i < words; i++) {
    step();
    for (const c of names[(x >> 8) % names.length]) {
      out.push(c.charCodeAt(0));
    }
    out.push((x >> 4) & 3 ? 32 : 10);
    if (i % 50 === 49) {
      for (let k = 0; k < 40; k++) {
        step();
        out.push((x >> 16) & 0xff);
      }
    }
  }
  return Uint8Array.from(out);
}

// Each stream: its kind, the properties the encoder was given, and the packed bytes.
const STREAMS = [
  [
    'lzma, lc 3 lp 0 pb 2, 64 KB dictionary',
    'lzma',
    3 + 9 * (0 + 5 * 2),
    1 << 16,
    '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' +
      '9juKOSrBSf/L51cS',
  ],
  [
    'lzma, lc 1 lp 2 pb 1, 4 KB dictionary',
    'lzma',
    1 + 9 * (2 + 5 * 1),
    1 << 12,
    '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' +
      'Yhdv/ST/81JOUQ==',
  ],
  [
    'lzma2, 64 KB dictionary',
    'lzma2',
    0,
    1 << 16,
    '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' +
      '9qZKkXmm9jrdE7IAAA==',
  ],
];

const plain = text(1500, 7);

// Unpacks `packed`, fed `piece` bytes at a time, asking for at most `step` bytes a run (or up to
// `stop` in all).  Returns what came out.
function unpack(kind, props, dictSize, packed, piece, step, stop = Infinity) {
  const out = [];
  const decoder = new LzmaDecoder(kind, { props, dictSize }, (w, a, b) =>
    out.push(...w.subarray(a, b)),
  );
  let at = 0;
  let status = 'more';
  for (let guard = 0; guard < 1e6; guard++) {
    // fed when it asks, or when little is left unread (an LZMA2 chunk is read only once whole)
    if ((status === 'more' || decoder.unread < 256) && at < packed.length) {
      const next = packed.subarray(at, at + piece);
      at += next.length;
      decoder.feed(next, at >= packed.length);
    } else if (status === 'more') {
      break;
    }
    status = decoder.run(Math.min(stop, decoder.total + step));
    if (status === 'end' || decoder.total >= stop) {
      break;
    }
  }
  return Uint8Array.from(out);
}

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

for (const [what, kind, props, dictSize, base64] of STREAMS) {
  const packed = Uint8Array.from(Buffer.from(base64, 'base64'));
  const whole = unpack(kind, props, dictSize, packed, packed.length, Infinity);
  check(same(whole, plain), what + ': unpacked whole', whole.length);
  const pieces = unpack(kind, props, dictSize, packed, 7, 333);
  check(same(pieces, plain), what + ': fed seven bytes at a time, 333 bytes a run', pieces.length);
  const cut = unpack(kind, props, dictSize, packed, 100, 1000, 5001);
  check(same(cut, plain.subarray(0, 5001)), what + ': stopped at 5,001 bytes', cut.length);
}
check(
  lzma2DictSize(0) === 4096 &&
    lzma2DictSize(19) === 3 * 2 ** 20 &&
    lzma2DictSize(40) === 0xffffffff,
  'LZMA2 dictionary sizes',
);
console.log(failures ? failures + ' FAILED' : 'all passed');
process.exit(failures ? 1 : 0);
