// The pictures of the game's interface (Apps/Res/UI/Shared/*.IXF): buttons, window parts, the
// advisers' faces and the rest.  Each is a 24-byte header and RefPack'd 16-bit colour, the format
// of docs/formats/SPRITES-NOTES.md; docs/ui/INTERFACE-NOTES.md lists the files.  A plain ES module:
// it runs in a browser and in Node.
import { refpack } from './refpack.js';

// The number an interface picture's entry carries where a sprite's carries its own type: in these
// files an entry is (the file's own number, the picture's number, this).
export const UI_PICTURE = 0x62b9da24;

// The colour that stands for "nothing here" in a picture that is not a rectangle: pure magenta.
const SEE_THROUGH = 0xf81f;

// The 16-bit colour 5-6-5 as the game's screen shows it (the bits repeated, so that full is 255),
// as 0xAABBGGRR.
const colourOf = (c) => {
  const r = c >> 11;
  const g = (c >> 5) & 63;
  const b = c & 31;
  return (
    (0xff000000 |
      (((b << 3) | (b >> 2)) << 16) |
      (((g << 2) | (g >> 4)) << 8) |
      ((r << 3) | (r >> 2))) >>>
    0
  );
};

// The 16-bit colour 5-5-5 (the top bit unused) the same way: the colour of the small maps saved
// in city files (formats/city-preview.js).
const colourOf555 = (c) => {
  const r = (c >> 10) & 31;
  const g = (c >> 5) & 31;
  const b = c & 31;
  return (
    (0xff000000 |
      (((b << 3) | (b >> 2)) << 16) |
      (((g << 3) | (g >> 2)) << 8) |
      ((r << 3) | (r >> 2))) >>>
    0
  );
};

// The size of a picture, from its header alone: { w, h, format } with format 7 for 16-bit colour
// 5-6-5 (all but one of the interface's), 5 for 16-bit colour 5-5-5 (the small map in a city
// file) and 3 for the one picture that is 8-bit.
export function uiPictureSize(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    w: view.getUint32(8, true),
    h: view.getUint32(12, true),
    format: view.getUint32(16, true),
  };
}

// Decodes a picture: { w, h, px } with px a Uint32Array of 0xAABBGGRR, 0 where the picture is
// see-through (only the 5-6-5 format has a see-through colour).  Returns null for the 8-bit
// format, which nothing here reads yet.
export function decodeUiPicture(bytes) {
  const { w, h, format } = uiPictureSize(bytes);
  if ((format !== 7 && format !== 5) || bytes.length < 26) {
    return null;
  }
  const raw = refpack(bytes, 24);
  if (raw.length < w * h * 2) {
    throw new Error('interface picture cut short');
  }
  const px = new Uint32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const colour = raw[2 * i] | (raw[2 * i + 1] << 8);
    px[i] = format === 5 ? colourOf555(colour) : colour === SEE_THROUGH ? 0 : colourOf(colour);
  }
  return { w, h, px };
}
