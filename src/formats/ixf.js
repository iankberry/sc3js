// IXF, the container most of the game's files are: a list of entries, each with a type, a group, a
// number and its bytes.  docs/formats/IXF-REFPACK-NOTES.md describes the format.

// ---------- IXF container ----------
export class IXF {
  // Reads the file's index: entries of { type, group, number, offset, length }.
  constructor(bytes) {
    this.bytes = bytes;
    const view = (this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    if (bytes.length < 24 || view.getUint32(0, true) !== 0x80c381d7) {
      throw new Error('not an IXF file');
    }
    this.entries = [];
    let first = bytes.length;
    for (let at = 4; at + 20 <= first; at += 20) {
      const type = view.getUint32(at, true);
      const group = view.getUint32(at + 4, true);
      const number = view.getUint32(at + 8, true);
      const offset = view.getUint32(at + 12, true);
      const length = view.getUint32(at + 16, true);
      if (!type && !group && !number && !offset && !length) {
        break;
      }
      this.entries.push({ type, group, number, offset, length });
      if (length && offset < first) {
        first = offset;
      }
    }
  }
  // The bytes of one entry.
  get(entry) {
    return this.bytes.subarray(entry.offset, entry.offset + entry.length);
  }
}

// Whether these bytes begin as an IXF file does.
export const isIXF = (bytes) =>
  bytes.length >= 24 &&
  bytes[0] === 0xd7 &&
  bytes[1] === 0x81 &&
  bytes[2] === 0xc3 &&
  bytes[3] === 0x80;
