// The list of records at the end of the unpacked city data: where each of the simulator's parts
// keeps what it saves.  sc3kre re/analysis/formats/CITY_SAVE.md has the layout (the sc3kre
// project's reading, checked here against all 59 of the game's files):
//
//   +0   the number of records
//   +4   where the list starts: the data's length less 16 for each record
//   ...  the records' bytes, one after another from +8, with nothing between them
//   list one entry of 16 bytes for each record: its type, its group (the class that wrote it), its
//        instance, and where it starts.  A record ends where the next one starts.
//
// The game keeps the entries in the order of group, then instance, then type (so in every one of
// its files).

const LIST_ENTRY = 16;

// The list of a city's unpacked data: [{ type, group, instance, offset }] in the file's order, or
// null where the data has no list that holds (a city an older build of this port made from a
// terrain, whose data lost the list's place; new-city.js makes the list again).
export function readDirectory(raw, view) {
  if (raw.length < 8 + LIST_ENTRY) {
    return null;
  }
  const count = view.getUint32(0, true);
  const start = view.getUint32(4, true);
  if (!count || start < 8 || start + count * LIST_ENTRY !== raw.length) {
    return null;
  }
  const out = [];
  const seen = new Set();
  for (let k = 0; k < count; k++) {
    const at = start + k * LIST_ENTRY;
    const offset = view.getUint32(at + 12, true);
    if (offset < 8 || offset > start || seen.has(offset)) {
      return null;
    }
    seen.add(offset);
    out.push({
      type: view.getUint32(at, true),
      group: view.getUint32(at + 4, true),
      instance: view.getUint32(at + 8, true),
      offset,
    });
  }
  return out;
}

// Where the list starts in data that has one.
export const directoryStart = (raw, view) => view.getUint32(4, true);

// Where the record that starts at `offset` ends: the start of the next one, or of the list.
export function recordEnd(directory, offset, listStart) {
  let end = listStart;
  for (const entry of directory) {
    if (entry.offset > offset && entry.offset < end) {
      end = entry.offset;
    }
  }
  return end;
}

// The game's order of the entries.
export const directoryOrder = (a, b) =>
  a.group - b.group || a.instance - b.instance || a.type - b.type;

// The list's bytes for entries [{ type, group, instance, offset }], in the game's order.
export function packDirectory(entries) {
  const sorted = [...entries].sort(directoryOrder);
  const bytes = new Uint8Array(sorted.length * LIST_ENTRY);
  const view = new DataView(bytes.buffer);
  sorted.forEach((entry, k) => {
    view.setUint32(k * LIST_ENTRY, entry.type >>> 0, true);
    view.setUint32(k * LIST_ENTRY + 4, entry.group >>> 0, true);
    view.setUint32(k * LIST_ENTRY + 8, entry.instance >>> 0, true);
    view.setUint32(k * LIST_ENTRY + 12, entry.offset >>> 0, true);
  });
  return bytes;
}
