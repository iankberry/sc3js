// Pictures: the game's sprites (run-length coded, 8 bits a pixel through a palette) and its BMP
// palettes and colour tables.  docs/formats/SPRITES-NOTES.md describes the formats.
import { refpack } from './refpack.js';

// ---------- Sprites ----------
// returns {w, h, px (Uint32Array, 0xAABBGGRR, 0 = transparent), alpha:boolean (true = soft 8-bit
// mask)}
export function decodeSprite(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const format = view.getUint16(0, true);
  const raw = refpack(bytes, 20);
  if (format === 3) {
    const w = view.getUint32(8, true);
    const h = view.getUint32(12, true);
    const px = new Uint32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      px[i] = ((raw[i] << 24) | 0xffffff) >>> 0;
    }
    return { w, h, px, alpha: true };
  }
  const rawView = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const w = rawView.getUint16(4, true);
  const h = rawView.getUint16(6, true);
  const key = rawView.getUint16(12, true);
  const base = 16 + 8 * h;
  const px = new Uint32Array(w * h);
  for (let row = 0; row < h; row++) {
    const rowStart = rawView.getUint32(16 + 8 * row, true);
    const skip = rawView.getUint16(20 + 8 * row, true);
    const count = rawView.getUint16(22 + 8 * row, true) & 0x7fff;
    let out = row * w + skip;
    let at = base + 2 * rowStart;
    for (let k = 0; k < count; k++, at += 2, out++) {
      const colour = raw[at] | (raw[at + 1] << 8);
      if (colour === key) {
        continue;
      }
      px[out] =
        (0xff000000 |
          ((((colour & 31) * 527 + 23) >> 6) << 16) |
          (((((colour >> 5) & 63) * 259 + 33) >> 6) << 8) |
          (((colour >> 11) * 527 + 23) >> 6)) >>>
        0;
    }
  }
  return { w, h, px, alpha: false };
}

// uncompressed 24-bit BMP -> {w,h,rgb rows top-down}
export function parseBMP(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = view.getUint32(10, true);
  const w = view.getInt32(18, true);
  const h = Math.abs(view.getInt32(22, true));
  const stride = (w * 3 + 3) & ~3;
  const rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const from = start + (h - 1 - y) * stride + x * 3;
      const to = (y * w + x) * 3;
      rgb[to] = bytes[from + 2];
      rgb[to + 1] = bytes[from + 1];
      rgb[to + 2] = bytes[from];
    }
  }
  return { w, h, rgb };
}
