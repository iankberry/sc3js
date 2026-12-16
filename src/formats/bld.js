// The Building Architect's building file (.bld), as the game's Building List Editor reads it to
// list a building and show it before it is put on the list.  An IXF file whose records all carry
// the number 0xc3f8d4a9: the block model the Architect draws the game's pictures from, a record of
// the building's lot, name, architect and number, and one picture of 200 x 200, the building as
// the Architect draws it in the game's first view (sc3kre re/analysis/BLD_FORMAT.md, read on
// the 17 buildings of the game's Buildings folder).  The model itself is not read: the port does
// not draw buildings from blocks (docs/systems/CUSTOMIZE-NOTES.md, "The Building List Editor").
// A plain module with no page in it, like everything in formats/.
import { IXF } from './ixf.js';
import { refpack } from './refpack.js';

// The number every record of the file carries, and the two records read: the building's words
// (lot, name, architect, number) and its picture.
export const BLD_FILE = 0xc3f8d4a9;
const INFO = [0x63fbe1cc, 0xe3f87b0f];
const PREVIEW = [0xe3f8d655, 0xe3f87b0e];

// The colour the picture leaves out (magenta in 16 bits: 5 red, 6 green, 5 blue).
const LEFT_OUT = 0xf81f;

// The words record: a byte, the lot's width in tiles; the name and the architect, each a byte of
// length and its letters; a 32-bit length and a text (empty in all 17); last the building's own
// 32-bit number, the one the game files its pictures under when it puts it on the list.
export function parseBldInfo(bytes) {
  if (!bytes || bytes.length < 3) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 1;
  const short = () => {
    const length = bytes[at] || 0;
    let out = '';
    for (let i = at + 1; i < Math.min(bytes.length, at + 1 + length); i++) {
      out += String.fromCharCode(bytes[i]);
    }
    at += 1 + length;
    return out;
  };
  const name = short();
  const architect = short();
  if (at + 4 <= bytes.length) {
    at += 4 + view.getUint32(at, true);
  }
  const number = at + 4 <= bytes.length ? view.getUint32(at, true) : 0;
  return { lot: bytes[0], name, architect, number };
}

// The picture record: a 16-bit format (0x07f0), the width and the height, a 32-bit length, then
// the pixels packed with RefPack, 16 bits each (5 red, 6 green, 5 blue), magenta left out.
// Returns { w, h, px } with px as the asset library's pictures are (0xAABBGGRR, 0 left out).
export function parseBldPicture(bytes) {
  if (!bytes || bytes.length < 12) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const w = view.getUint16(2, true);
  const h = view.getUint16(4, true);
  const raw = refpack(bytes, 10);
  const px = new Uint32Array(w * h);
  for (let i = 0; i < w * h && 2 * i + 1 < raw.length; i++) {
    const colour = raw[2 * i] | (raw[2 * i + 1] << 8);
    if (colour === LEFT_OUT) {
      continue;
    }
    px[i] =
      (0xff000000 |
        ((((colour & 31) * 527 + 23) >> 6) << 16) |
        (((((colour >> 5) & 63) * 259 + 33) >> 6) << 8) |
        (((colour >> 11) * 527 + 23) >> 6)) >>>
      0;
  }
  return { w, h, px };
}

// A whole .bld: { lot, name, architect, number, category, picture }, or null if it is not one.
// The picture is decoded only when `picture` is true (the list needs the words alone).
export function parseBld(bytes, picture = true) {
  let ixf;
  try {
    ixf = new IXF(bytes);
  } catch {
    return null;
  }
  const record = (key) =>
    ixf.entries.find((e) => e.type === BLD_FILE && e.group === key[0] && e.number === key[1]);
  const info = record(INFO);
  const words = info && parseBldInfo(ixf.get(info));
  if (!words) {
    return null;
  }
  const kind = ixf.entries.find(
    (e) => e.type === BLD_FILE && e.group === 0xa44d71ab && e.number === 0x644d7179,
  );
  const category =
    kind && kind.length >= 4
      ? new DataView(bytes.buffer, bytes.byteOffset + kind.offset, 4).getUint32(0, true)
      : 0;
  const preview = picture ? record(PREVIEW) : null;
  return {
    ...words,
    category,
    picture: preview ? parseBldPicture(ixf.get(preview)) : null,
  };
}
