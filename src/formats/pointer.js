// The game's mouse pointers (Apps/Res/UI/Shared/Cursors): each is two files of the same name.  The
// .cur is a Windows cursor, which here gives the pointer's hot spot (the pixel that points) and a
// black and white version of it; the .bmp is the same picture in colour, with pure magenta where
// the pointer is see-through.  A plain ES module: it runs in a browser and in Node.

// Reads a Windows .bmp of 24 or 8 bits a pixel, not compressed (a pointer's colours, a scenario's
// picture): { w, h, px } with px a Uint32Array of 0xAABBGGRR, top row first.
export function readBmp(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes[0] !== 0x42 || bytes[1] !== 0x4d) {
    throw new Error('not a BMP file');
  }
  const start = view.getUint32(10, true);
  const header = view.getUint32(14, true);
  const w = view.getInt32(18, true);
  const h = Math.abs(view.getInt32(22, true));
  const bottomUp = view.getInt32(22, true) > 0;
  const bits = view.getUint16(28, true);
  if ((bits !== 24 && bits !== 8) || view.getUint32(30, true) !== 0) {
    throw new Error('a BMP of a kind the pointers do not use');
  }
  const stride = (((w * bits + 31) >> 5) << 2) >>> 0;
  const palette = 14 + header;
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = start + (bottomUp ? h - 1 - y : y) * stride;
    for (let x = 0; x < w; x++) {
      const at = bits === 24 ? row + 3 * x : palette + 4 * bytes[row + x];
      px[y * w + x] = (0xff000000 | (bytes[at] << 16) | (bytes[at + 1] << 8) | bytes[at + 2]) >>> 0;
    }
  }
  return { w, h, px };
}

// A pointer from its two files: { w, h, hotX, hotY, px } with px a Uint32Array of 0xAABBGGRR, 0
// where it is see-through.
export function parsePointer(cursorBytes, pictureBytes) {
  const view = new DataView(cursorBytes.buffer, cursorBytes.byteOffset, cursorBytes.byteLength);
  // a cursor file: 0, the kind (2 for a cursor), how many pictures; then for the first its hot
  // spot.  One of the game's is an icon instead (kind 1), which has no hot spot: Windows points
  // with the middle of an icon used as a pointer.
  const kind = view.getUint16(2, true);
  if (view.getUint16(0, true) !== 0 || (kind !== 1 && kind !== 2) || !view.getUint16(4, true)) {
    throw new Error('not a cursor file');
  }
  const icon = kind === 1;
  const hotX = icon ? cursorBytes[6] >> 1 : view.getUint16(10, true);
  const hotY = icon ? cursorBytes[7] >> 1 : view.getUint16(12, true);
  const { w, h, px } = readBmp(pictureBytes);
  for (let i = 0; i < px.length; i++) {
    // magenta: red and blue full, no green
    if ((px[i] & 0xffffff) === 0xff00ff) {
      px[i] = 0;
    }
  }
  return { w, h, hotX: Math.min(hotX, w - 1), hotY: Math.min(hotY, h - 1), px };
}
