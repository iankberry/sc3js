// Buildings with moving parts: shop signs, windmill sails, fountains.  Each is a separate picture
// that the game sets into a gap in the building's own and changes by a small script in the
// building's table.  docs/systems/MOVING-PARTS-NOTES.md has the details.
import { gameCountry } from '../assets/country.js';

// ----- buildings with moving parts -----
// The names of a table's lists of scripts that the game takes for a country (SIMSPR.DLL, the
// table's reader at 0x10003c9e): in the table's order, a list named for the country, and "def" if
// no list before it was taken.  A name may end ":holidays", and such a list is taken only while the
// city's holiday switch is on, which it always is (docs/systems/HOLIDAY-NOTES.md).
export function scriptLists(table, country) {
  const names = [...new Set(table.scripts.map((s) => s.when))];
  const taken = [];
  for (const name of names) {
    const bare = name.endsWith(HOLIDAYS) ? name.slice(0, -HOLIDAYS.length) : name;
    if (bare === country || (bare === 'def' && !taken.length)) {
      taken.push(name);
    }
  }
  return taken;
}

const HOLIDAYS = ':holidays';

// The scripts of a building's table (see parseTail in formats/tables.js) that apply at one zoom and
// one of its four drawings in a country.
function partScripts(table, zoom, turn, country) {
  if (!table.scripts || !table.scripts.length) {
    return NO_PARTS;
  }
  const by = table.partsAt || (table.partsAt = new Map());
  const key = country + ':' + (zoom * 4 + turn);
  let scripts = by.get(key);
  if (scripts) {
    return scripts;
  }
  const lists = scriptLists(table, country);
  scripts = table.scripts.filter(
    (s) =>
      lists.includes(s.when) &&
      s.zoom === zoom &&
      s.turn === turn &&
      s.steps.some((t) => t[0] === 'S' || t[0] === 'P') &&
      !s.steps.some((t) => t[0] === 'DA' || t[0] === 'D'),
  );
  by.set(key, scripts);
  for (const script of scripts) {
    for (const step of script.steps) {
      if (step[0] === 'WL') {
        DATE_RANGES.set(step[1] + '-' + step[2], [step[1], step[2]]);
      }
    }
  }
  return scripts;
}

const NO_PARTS = [];

// The ranges of days that the scripts of the buildings drawn so far wait for (the holidays'
// pictures), and which of them a date falls in: a picture made on one date shows the same parts as
// one made on another when the two give the same answer (app/clock.js makes the city's picture again
// when they do not).
const DATE_RANGES = new Map();
export const seasonOf = (date) =>
  [...DATE_RANGES.values()].map(([from, to]) => (inDates(date, from, to) ? 1 : 0)).join('');

// the parts of a table's picture for one zoom and drawing, each with its script, its place in the
// picture's own pixels and its first picture.  `country` is the game's (assets/country.js).
export function partsAt(table, zoom, turn, scale, date, country = 'us') {
  let parts = null;
  for (const script of partScripts(table, zoom, turn, country)) {
    const entry = table.entries[firstShown(script, date)];
    if (entry) {
      (parts || (parts = [])).push({
        script,
        x: script.x / scale,
        y: script.y / scale,
        rest: entry.sprite,
      });
    }
  }
  return parts;
}

// The name of a table's picture for one zoom and drawing with its parts set in, for
// Assets.sprite(): what to show of a building away from the map, as in a list of buildings.
export function wholeName(assets, table, zoom, turn, date) {
  const entry = table.entries[zoom * 4 + turn];
  if (!entry) {
    return null;
  }
  const parts = partsAt(table, zoom, turn, entry.flag === 2 ? 2 : 1, date, gameCountry(assets));
  return parts
    ? assets.whole(
        entry.sprite,
        parts.map((p) => [p.rest, p.x, p.y]),
      )
    : entry.sprite;
}

// Whether a date falls between two days of the year written as month * 100 + day (the range may run
// over the new year).
const inDates = (date, from, to) => {
  const md = date ? date.m * 100 + date.d : 101;
  return from <= to ? md >= from && md <= to : md >= from || md <= to;
};

// Runs one part's script on to the time `now` (seconds) and returns the table entry the part shows
// then, or -1 before its first.  `state` is the part's own state: {} to begin with.  Between two
// runs of pictures the last one stays up.  date is { m, d }.
export function runPart(script, state, now, date, random = Math.random) {
  const steps = script.steps;
  const label = (n) => {
    const i = steps.findIndex((step) => step[0] === 'L' && step[1] === n);
    return i < 0 ? steps.length : i;
  };
  if (state.pc === undefined) {
    state.pc = 0;
    state.at = now;
    state.shown = -1;
    state.run = null;
  }
  // long out of sight: carry on from here
  if (now - state.at > 30) {
    state.at = now;
  }
  let busy = 0;
  while (state.at <= now && state.pc < steps.length) {
    // a script that goes round without waiting
    if (++busy > 256) {
      state.at = now + 1;
      break;
    }
    const step = steps[state.pc++];
    switch (step[0]) {
      case 'S':
      case 'P':
        state.run = { first: step[1], n: step[2], step: step[3] / 1000, t0: state.at };
        state.at += (step[2] * step[3]) / 1000;
        break;
      case 'W':
        state.at += step[1] / 1000;
        break;
      case 'WR':
        state.at += (step[1] + random() * step[2]) / 1000;
        break;
      case 'G':
        state.pc = step[1];
        break;
      case 'R':
        state.pc += Math.floor(random() * step[1]);
        break;
      case 'GL':
        state.pc = label(step[1]);
        break;
      case 'WL':
        if (!inDates(date, step[1], step[2])) {
          state.pc = label(step[3]);
        }
        break;
      case 'L':
        break;
      // END
      default:
        state.pc = steps.length;
    }
  }
  if (state.run) {
    const run = state.run;
    state.shown =
      run.first + Math.min(run.n - 1, Math.max(0, Math.floor((now - run.t0) / run.step)));
  }
  return state.shown;
}

// the first entry a script shows: what a part looks like in a picture that does not move
function firstShown(script, date) {
  const state = {};
  let time = 0;
  for (let i = 0; i < 64; i++) {
    const entry = runPart(script, state, time, date, () => 0);
    if (entry >= 0) {
      return entry;
    }
    if (!(state.at > time) || state.pc >= script.steps.length) {
      break;
    }
    time = state.at;
  }
  return -1;
}

// which pixels of the part being painted are taken already (kept between calls to save making it)
let partMask = new Uint8Array(0);

// Draws a list from Scene.parts() over a finished picture: px is the picture, w x h pixels with its
// top left at scene pixel (x0, y0); own is the record Scene.render() left of what each pixel of its
// surface shows (ownWidth pixels wide, top left at (ox, oy)).  A part is left out where something
// that stands in front of its building shows, or land nearer than it, or the cut face at the map's
// edge.
// What the scene drew over the building without hiding it is drawn again over the part's pixels, in
// the same order: the grid's lines, then the pieces that lie flat and the soft edges of the things
// in front.  The result is the picture the scene would have drawn with that part in place.
export function paintParts(px, w, h, x0, y0, own, ownWidth, ownHeight, ox, oy, list) {
  for (const part of list) {
    const sprite = part.sprite;
    const scale = part.s;
    const src = sprite.px;
    const spriteWidth = sprite.w;
    const partWidth = spriteWidth * scale;
    const partHeight = sprite.h * scale;
    const dashes = part.dashes;
    const c0 = Math.max(0, x0 - part.x, ox - part.x);
    const c1 = Math.min(partWidth, x0 + w - part.x, ox + ownWidth - part.x);
    const r0 = Math.max(0, y0 - part.y, oy - part.y);
    const r1 = Math.min(partHeight, y0 + h - part.y, oy + ownHeight - part.y);
    if (c0 >= c1 || r0 >= r1) {
      continue;
    }
    if (partMask.length < partWidth * partHeight) {
      partMask = new Uint8Array(partWidth * partHeight);
    } else {
      partMask.fill(0, 0, partWidth * partHeight);
    }
    // the cut face
    if (dashes) {
      for (let i = 0; i < dashes.length; i += 3) {
        if (dashes[i + 2] < 0) {
          const c = dashes[i] - part.x;
          const r = dashes[i + 1] - part.y;
          if (c >= c0 && c < c1 && r >= r0 && r < r1) {
            partMask[r * partWidth + c] = 2;
          }
        }
      }
    }
    let any = false;
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) {
        const pixel = src[((r / scale) | 0) * spriteWidth + ((c / scale) | 0)];
        if (!(pixel >>> 24) || partMask[r * partWidth + c]) {
          continue;
        }
        const t = own[(part.y + r - oy) * ownWidth + part.x + c - ox];
        if (t > part.at || (t < 0 && -t - 1 > part.row)) {
          continue;
        }
        px[(part.y + r - y0) * w + part.x + c - x0] = pixel;
        partMask[r * partWidth + c] = 1;
        any = true;
      }
    }
    if (!any) {
      continue;
    }
    if (dashes) {
      for (let i = 0; i < dashes.length; i += 3) {
        const c = dashes[i] - part.x;
        const r = dashes[i + 1] - part.y;
        const k = dashes[i + 2];
        if (k < 0 || c < c0 || c >= c1 || r < r0 || r >= r1 || partMask[r * partWidth + c] !== 1) {
          continue;
        }
        const at = (dashes[i + 1] - y0) * w + dashes[i] - x0;
        const under = px[at];
        px[at] =
          (0xff000000 |
            (((((under >>> 16) & 255) * k) >> 8) << 16) |
            (((((under >>> 8) & 255) * k) >> 8) << 8) |
            (((under & 255) * k) >> 8)) >>>
          0;
      }
    }
    for (const over of part.after) {
      const overScale = over.s;
      const asrc = over.sprite.px;
      const overWidth = over.sprite.w;
      const e0 = Math.max(c0, over.x - part.x);
      const e1 = Math.min(c1, over.x + overWidth * overScale - part.x);
      const f0 = Math.max(r0, over.y - part.y);
      const f1 = Math.min(r1, over.y + over.sprite.h * overScale - part.y);
      for (let r = f0; r < f1; r++) {
        for (let c = e0; c < e1; c++) {
          if (partMask[r * partWidth + c] !== 1) {
            continue;
          }
          const pixel =
            asrc[
              (((part.y + r - over.y) / overScale) | 0) * overWidth +
                (((part.x + c - over.x) / overScale) | 0)
            ];
          const alpha = pixel >>> 24;
          if (!alpha) {
            continue;
          }
          const at = (part.y + r - y0) * w + part.x + c - x0;
          if (alpha === 255) {
            px[at] = pixel;
          } else {
            const under = px[at];
            const inverse = 255 - alpha;
            px[at] =
              (0xff000000 |
                (((((pixel >>> 16) & 255) * alpha + ((under >>> 16) & 255) * inverse) >> 8) << 16) |
                (((((pixel >>> 8) & 255) * alpha + ((under >>> 8) & 255) * inverse) >> 8) << 8) |
                (((pixel & 255) * alpha + (under & 255) * inverse) >> 8)) >>>
              0;
          }
        }
      }
    }
  }
}
