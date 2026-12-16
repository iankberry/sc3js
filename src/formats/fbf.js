// The game's bitmap fonts (Apps/Res/Text/<language>/*.FBF): a sheet of every letter and a table
// saying where each is on it.  The layout is sc3kre's (sc3kre re/analysis/UI_STYLE.md), checked
// against the game's files and against the game on film (docs/ui/GAME-PAGE-NOTES.md).  A plain ES
// module: it runs in a browser and in Node.
//
//   four numbers: 1, the sheet's width (640), its height, 1
//   the sheet, a byte a pixel, top row first
//   256 colours, 16 bits each
//   for each of 256 characters five numbers: left, top, right, bottom (the last two one past the
//   end) and how far to move on
//
// On the sheet 16 is "no ink" and so is anything above it (17 rules the cells off); 1 to 15 is
// ink, 1 the strongest.  The plain fonts (MAIN9, MAIN10, SYSTEM9) have only 1.  The smooth ones
// (TITLE9, TITLE12, SERIF17) use the steps in between for their edges.  The two fonts of the load
// and save windows are in colour instead: every value is a colour of the file's own table.

// The value on the sheet that means "no ink".
const NO_INK = 16;

// Reads a font: { width, height, sheet, palette, glyphs, line, coloured }.  glyphs[c] is
// { left, top, right, bottom, advance } for the character with byte value c; line is the height of
// a line of text.
export function parseFont(bytes, coloured = false) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(4, true);
  const height = view.getUint32(8, true);
  const tables = 16 + width * height;
  if (view.getUint32(0, true) !== 1 || bytes.length !== tables + 512 + 256 * 20) {
    throw new Error('not a font of the game');
  }
  const sheet = bytes.subarray(16, tables);
  const palette = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    palette[i] = view.getUint16(tables + 2 * i, true);
  }
  const glyphs = [];
  let line = 0;
  for (let c = 0; c < 256; c++) {
    const at = tables + 512 + 20 * c;
    const glyph = {
      left: view.getUint32(at, true),
      top: view.getUint32(at + 4, true),
      right: view.getUint32(at + 8, true),
      bottom: view.getUint32(at + 12, true),
      advance: view.getUint32(at + 16, true),
    };
    glyphs.push(glyph);
    line = Math.max(line, glyph.bottom - glyph.top);
  }
  return { width, height, sheet, palette, glyphs, line, coloured };
}

// How much ink a value of the sheet is, from 0 (none) to 1 (full).
export const inkOf = (value) => (value >= 1 && value < NO_INK ? (NO_INK - value) / 15 : 0);

// How wide a text is in a font, in pixels.  Text is a string whose character codes are the
// game's own byte values (Windows-1252), which is how every text table is read.
export function textWidth(font, text) {
  let width = 0;
  for (let i = 0; i < text.length; i++) {
    width += font.glyphs[text.charCodeAt(i) & 255].advance;
  }
  return width;
}
