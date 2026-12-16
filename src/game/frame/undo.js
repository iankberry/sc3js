// Undo and redo on the game page, beyond the game (app/extensions.js, 'undo'): the game has
// neither.  The clock runs while the player builds, and the simulation changes the city too (a
// building grows nearly every day in a growing city), so a change is not taken back by putting
// the whole city back as it was, which is the editor's own undo (edit/editor.js) and the viewer's:
// that would take back the simulation's days as well.  Each change is kept as what it did, read
// from the editor's snapshot before it and one after: the tiles whose zone, tag, trees, ground,
// water or blocked bit it changed, the buildings and network pieces it put down and took away, and
// its price.  Undo does the reverse of that alone, and redo does it again.
//
// A change is taken back only while what it touched is as it left it: every value it changed is
// still the one it set, and the buildings and pieces on its tiles are the ones it left there.  Once
// the simulation has changed any of that (a building grows on a tile just zoned, a fire burns the
// trees planted), undo refuses with the game's sound for a refusal and the history before it is
// dropped.  What the simulation did elsewhere, and the funds that came in or went out since, stay.
// docs/systems/EXTENSIONS-NOTES.md, "Undo and redo".
import { playSound } from '../../app/audio.js';
import { extensionOn } from '../../app/extensions.js';
import { state } from '../../app/state.js';
import { cityChanged, toolPreview } from '../../app/tool-preview.js';
import { SOUND } from '../../sound/one-shots.js';
import { showQuery } from './query-window.js';

// How many changes are kept, as the editor keeps.
const UNDO_KEPT = 60;

// The arrays of a snapshot kept tile by tile (`blocked` byte by byte, a bit a tile), and those kept
// corner by corner (N + 1 a row).
const TILE_ARRAYS = ['zone', 'zoneTags', 'flora', 'blocked'];

const CORNER_ARRAYS = ['land', 'water'];

// The changes that can be taken back and made again, each as changeOf() gives it, the last last;
// the editor they belong to; and the editor's count of changes when the last was kept.
const history = { editor: null, undo: [], redo: [], changes: 0 };

// Every tile a building stands on, as tile numbers (y * N + x).
function footprint(building, N) {
  const tiles = [];
  for (let j = 0; j < (building.d || 1); j++) {
    for (let i = 0; i < (building.w || 1); i++) {
      if (building.x + i < N && building.y + j < N) {
        tiles.push((building.y + j) * N + building.x + i);
      }
    }
  }
  return tiles;
}

// The buildings and network pieces of a snapshot that stand on any of `tiles` (a Set).
function standingOn(snap, tiles, N) {
  const found = new Set();
  for (const building of snap.buildings) {
    if (footprint(building, N).some((k) => tiles.has(k))) {
      found.add(building);
    }
  }
  for (const list of snap.nets) {
    for (const piece of list) {
      if (tiles.has(piece.y * N + piece.x)) {
        found.add(piece);
      }
    }
  }
  return found;
}

// What a change did, from the editor's snapshot before it and the one after: { values: for each
// array the places it changed with the value before and after, added and removed: the buildings
// and the pieces of each network it put down and took away, tiles: every tile it touched,
// before and after: what stood on those tiles, cost, links }.  Null when it changed nothing.
function changeOf(before, after, N) {
  const tiles = new Set();
  const values = {};
  const differ = (name, toTiles) => {
    const a = before[name];
    const b = after[name];
    if (!a || !b) {
      return;
    }
    const at = [];
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        at.push(i);
        toTiles(i);
      }
    }
    if (at.length) {
      values[name] = { at, before: at.map((i) => a[i]), after: at.map((i) => b[i]) };
    }
  };
  const tile = (x, y) => {
    if (x >= 0 && y >= 0 && x < N && y < N) {
      tiles.add(y * N + x);
    }
  };
  for (const name of TILE_ARRAYS) {
    differ(name, (i) => {
      if (name === 'blocked') {
        for (let bit = 0; bit < 8; bit++) {
          tiles.add(i * 8 + bit);
        }
      } else {
        tiles.add(i);
      }
    });
  }
  for (const name of CORNER_ARRAYS) {
    differ(name, (i) => {
      const x = i % (N + 1);
      const y = Math.floor(i / (N + 1));
      tile(x - 1, y - 1);
      tile(x, y - 1);
      tile(x - 1, y);
      tile(x, y);
    });
  }
  const gone = (from, to) => {
    const kept = new Set(to);
    return from.filter((one) => !kept.has(one));
  };
  const added = {
    buildings: gone(after.buildings, before.buildings),
    nets: after.nets.map((list, k) => gone(list, before.nets[k] || [])),
  };
  const removed = {
    buildings: gone(before.buildings, after.buildings),
    nets: before.nets.map((list, k) => gone(list, after.nets[k] || [])),
  };
  for (const building of [...added.buildings, ...removed.buildings]) {
    footprint(building, N).forEach((k) => tiles.add(k));
  }
  for (const piece of [...added.nets.flat(), ...removed.nets.flat()]) {
    tile(piece.x, piece.y);
  }
  const cost =
    before.funds === null || after.funds === null || before.funds === undefined
      ? 0
      : before.funds - after.funds;
  const links =
    before.links && JSON.stringify(before.links) !== JSON.stringify(after.links)
      ? { before: before.links, after: after.links }
      : null;
  if (!tiles.size && !cost && !links) {
    return null;
  }
  return {
    values,
    added,
    removed,
    tiles,
    before: standingOn(before, tiles, N),
    after: standingOn(after, tiles, N),
    cost,
    links,
  };
}

// Whether two Sets hold the same things.
const sameSet = (a, b) => a.size === b.size && [...a].every((one) => b.has(one));

// Whether the city is still as the change left it (`back`: about to take it back) or as it was
// before it (about to make it again), on every tile the change touched.
function stillAsLeft(change, editor, back) {
  const city = editor.city;
  const side = back ? 'after' : 'before';
  for (const [name, list] of Object.entries(change.values)) {
    const now = city[name];
    if (!now || list.at.some((i, n) => now[i] !== list[side][n])) {
      return false;
    }
  }
  return sameSet(standingOn(editor.snapshot(), change.tiles, editor.N), change[side]);
}

// Takes a change back (`back`) or makes it again: the values, the buildings, the pieces, the
// connections to the neighbours and the price.
function apply(change, editor, back) {
  const city = editor.city;
  const side = back ? 'before' : 'after';
  for (const [name, list] of Object.entries(change.values)) {
    const now = city[name];
    list.at.forEach((i, n) => {
      now[i] = list[side][n];
    });
  }
  const [out, putBack] = back ? [change.added, change.removed] : [change.removed, change.added];
  const without = (list, drop) => {
    const set = new Set(drop);
    return set.size ? list.filter((one) => !set.has(one)) : list;
  };
  city.buildings = without(city.buildings, out.buildings).concat(putBack.buildings);
  city.nets = city.nets.map((list, k) => without(list, out.nets[k]).concat(putBack.nets[k]));
  if (change.links) {
    const links = change.links[side];
    for (const [kind, tiles] of links.tiles) {
      city.neighbors.links[kind] = [...tiles];
    }
    links.counts.forEach((counts, n) => {
      city.neighbors.list[n].counts = { ...counts };
    });
  }
  if (change.cost && city.funds !== null) {
    city.funds += back ? change.cost : -change.cost;
  }
  editor.changes++;
  editor.reindex();
}

// The player changed the city with a tool (game/frame/tools.js settle): the change is kept, read
// from the editor's snapshot before the first change since the last one kept and the city now,
// and nothing can be made again any more.
export function changeMade() {
  const editor = state.editor;
  if (!editor) {
    return;
  }
  if (history.editor !== editor) {
    Object.assign(history, { editor, undo: [], redo: [], changes: 0 });
  }
  const count = editor.changes - history.changes;
  history.changes = editor.changes;
  const stack = editor.undoStack;
  if (count < 1 || count > stack.length) {
    return;
  }
  const change = changeOf(stack[stack.length - count], editor.snapshot(), editor.N);
  if (change) {
    history.undo.push(change);
    if (history.undo.length > UNDO_KEPT) {
      history.undo.shift();
    }
    history.redo.length = 0;
  }
}

// Takes the last change back (`back` true) or makes the last one taken back again.  Returns
// whether the switch is on, so that the key is the page's; with nothing to take back, or a change
// whose tiles the simulation has changed since, the game's sound for a refusal plays.
export function takeBack(back) {
  if (!extensionOn('undo')) {
    return false;
  }
  const editor = state.editor;
  if (!editor || state.stroke || history.editor !== editor) {
    playSound(SOUND.error);
    return true;
  }
  const [from, to] = back ? [history.undo, history.redo] : [history.redo, history.undo];
  const change = from[from.length - 1];
  if (!change || !stillAsLeft(change, editor, back)) {
    // what the simulation changed cannot be taken back with it, nor anything before it
    from.length = 0;
    playSound(SOUND.error);
    return true;
  }
  from.pop();
  apply(change, editor, back);
  to.push(change);
  history.changes = editor.changes;
  cityChanged();
  if (state.query) {
    showQuery();
  }
  state.preview = toolPreview();
  state.dirty = true;
  return true;
}

// For the browser tests: how many changes can be taken back and made again.
export const undoCounts = () => [history.undo.length, history.redo.length];
