// The tables that describe what stands on a tile: TKB1 property lists (an occupant's attributes)
// and the BIN sprite tables (CSATTRIB) that say which picture to draw at each zoom and rotation,
// with the scripts that move a building's sign or sails.  docs/formats/SPRITES-NOTES.md and
// docs/systems/MOVING-PARTS-NOTES.md describe the formats.

// ---------- TKB1 property lists (occupant attributes) ----------
export function parseTKB(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const props = new Map();
  let at = 4;
  while (at + 8 <= bytes.length) {
    const id = view.getUint32(at, true);
    const type = view.getUint16(at + 4, true);
    const count = view.getUint16(at + 6, true);
    at += 8;
    const values = [];
    for (let k = 0; k < count; k++) {
      if (type === 7) {
        const length = view.getUint32(at, true);
        at += 4;
        values.push(String.fromCharCode(...bytes.subarray(at, at + length)));
        at += length;
      } else if (type === 8) {
        values.push([
          view.getUint32(at, true),
          view.getUint32(at + 4, true),
          view.getUint32(at + 8, true),
        ]);
        at += 12;
      } else if (type === 3) {
        values.push(view.getUint32(at, true));
        at += 4;
      } else if (type === 2) {
        values.push(view.getUint16(at, true));
        at += 2;
      } else if (type === 1) {
        values.push(bytes[at]);
        at += 1;
      } else {
        return props;
      }
    }
    props.set(id, values);
  }
  return props;
}

// ---------- BIN sprite tables (CSATTRIB): which sprite to use per zoom and rotation ----------
export function parseBIN(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const perState = bytes[15] || 20;
  const frames = bytes[16] || 1;
  // header: zoom levels, rotations, ?, entries per state, state count, ..., total entries
  const total = view.getUint16(22, true) || perState;
  const count = Math.min(total, Math.floor((bytes.length - 24) / 15));
  const entries = [];
  // An entry names its picture by two numbers, the type of the file it is in and its number there
  // (see Assets.addFile): `sprite` is the two together, which is what Assets.sprite() takes.
  for (let i = 0; i < count; i++) {
    const at = 24 + 15 * i;
    const type = view.getUint32(at + 2, true);
    const number = view.getUint32(at + 6, true);
    entries.push({ type, num: number, sprite: type + ':' + number, flag: bytes[at + 10] });
  }
  const tail = parseTail(bytes, 24 + 15 * count);
  return {
    flags: view.getUint32(8, true),
    zooms: bytes[12],
    rots: bytes[13],
    per: perState,
    frames,
    animated: bytes[17] !== 0 && bytes.length > 24 + 15 * count,
    entries,
    emitters: tail.emitters,
    scripts: tail.scripts,
  };
}

// What follows a table's entries: "BIN\r", a count of script lists, then each list as a name, a
// count and that many texts, and last a count and that many "Sprite[...]" texts.  Every text is a
// length and its bytes.
//
// "Sprite[zoom,turn,id,x,y,z]" puts the effect `id` (smoke, steam) on the building for one zoom
// (0..4) and one of the building's four drawings: x and y are in 1/256 of a tile from the
// building's own first corner, z in 1/256 of a height step above its ground (checked on the coal
// power plant: its four marks land on its four stack tops in all four drawings).
//
// "Script[zoom,turn,x,y]:step,step,..." runs one moving part of a building (a sign, a windmill's
// sails, a fountain) for one zoom and one drawing.  The building's own picture has a gap where the
// part goes; the part's pictures are further entries of the same table, and x, y say where their
// top left goes, in screen pixels from the left edge and the anchor row of the building's picture
// (in the "def" lists all 1.4 million pixels of the parts' first pictures fall in a gap, none on
// the building or outside it).  Only the three nearest zooms have scripts: further out the
// building's picture is whole and nothing moves.  See parseScript for the steps.
//
// A list's name says when it applies: "def" always, "def:holidays" and "us:holidays", "kr:holidays"
// ... for buildings that dress up for a season, by the country the game is set to; their parts lie
// over a whole building and change by the date.  More in docs/systems/MOVING-PARTS-NOTES.md.
function parseTail(bytes, start) {
  const out = { emitters: [], scripts: [] };
  if (bytes.length < start + 12) {
    return out;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = start + 4;
  let bad = false;
  const num = () => {
    if (at + 4 > bytes.length) {
      bad = true;
      return 0;
    }
    at += 4;
    return view.getUint32(at - 4, true);
  };
  const text = () => {
    const length = num();
    if (bad || at + length > bytes.length) {
      bad = true;
      return '';
    }
    let chars = '';
    for (let k = 0; k < length; k++) {
      chars += String.fromCharCode(bytes[at + k]);
    }
    at += length;
    return chars;
  };
  for (let lists = num(); lists > 0 && !bad; lists--) {
    const when = text();
    for (let left = num(); left > 0 && !bad; left--) {
      const script = parseScript(text());
      if (script) {
        script.when = when;
        out.scripts.push(script);
      }
    }
  }
  for (let left = num(); left > 0 && !bad; left--) {
    const match = text().match(/^Sprite\[(\d+),(\d+),([0-9a-fA-F]+),(-?\d+),(-?\d+),(-?\d+)\]/);
    if (match) {
      out.emitters.push({
        zoom: +match[1],
        turn: +match[2],
        id: parseInt(match[3], 16),
        x: +match[4] / 256,
        y: +match[5] / 256,
        z: +match[6] / 256,
      });
    }
  }
  return out;
}

// One script: { zoom, turn, x, y, steps }, each step [name, numbers...].  The steps the game's
// tables use:
//   S first count ms    show `count` entries of the table from `first`, one after the other, each
//                       for `ms` thousandths of a second
//   P first count ms    in seven scripts of one building (a Military Base), where the same part's
//                       other views have S: taken as S
//   W ms                wait;  WR ms more: wait `ms` and up to `more` on top, by chance
//   G n                 go on from step n (the first is 0)
//   R n                 skip up to n - 1 of the steps that follow, by chance (they are G steps: a
//                       choice of where to go on)
//   L n                 a place to come back to;  GL n: go on from "L n"
//   WL mmddmmdd n       outside these dates (month and day, from and to) go on from "L n"
//   DA entry x y, D n   draw an entry at a place, and take it away: only the smoke and steam tables
//                       use them, not buildings
//   END
// The numbers are the game's own; what each step does is read off how the scripts use them, not
// seen in the game's code.
function parseScript(text) {
  const match = text.match(/^Script\[(\d+),(\d+),(-?\d+),(-?\d+)\]:(.*)$/);
  if (!match) {
    return null;
  }
  const steps = match[5]
    .split(',')
    .map((stepText) => stepText.trim().split(/\s+/))
    .filter((words) => words[0])
    .map((words) =>
      words[0] === 'WL'
        ? ['WL', +words[1].slice(0, 4), +words[1].slice(4, 8), +words[2]]
        : [words[0], ...words.slice(1).map(Number)],
    );
  return { zoom: +match[1], turn: +match[2], x: +match[3], y: +match[4], steps };
}
