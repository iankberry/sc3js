// A table of the game's texts (Apps/Res/Text/<language>/*.IXF): each entry is one text, with its
// number where an IXF entry has its group.  A text is its length and that many bytes of
// Windows-1252.  A plain ES module: it runs in a browser and in Node.
import { IXF } from './ixf.js';

// Reads a table into a Map from a text's number to the text.  The text is kept byte for byte, each
// character's code its byte's value, which is what the game's fonts are indexed by
// (formats/fbf.js); for the letters of English that is the letter itself.
export function parseTextTable(bytes) {
  const texts = new Map();
  const ixf = new IXF(bytes);
  for (const entry of ixf.entries) {
    if (entry.length < 4) {
      continue;
    }
    // The text is read from the file, not from the entry's own bytes: in some tables (the
    // advisers') the index gives the text's length as the entry's, so the last four letters lie
    // past the entry's end.
    const at = entry.offset;
    const length = bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
    let text = '';
    for (let i = 0; i < length && at + 4 + i < bytes.length; i++) {
      text += String.fromCharCode(bytes[at + 4 + i]);
    }
    texts.set(entry.group, text);
  }
  return texts;
}
