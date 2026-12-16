// The Query window: what is under the pointer, and the window that says what the game says about
// it.
import { pictureUnder, queryTileUnder } from '../app/pick.js';
import { canvas, state, underView } from '../app/state.js';
import { queryAt } from '../query/query.js';
import { drawThumb } from './picker.js';
import { showTab } from './dock.js';
import { showLayers } from './inspect.js';
import { $ } from './state.js';
import { TINT } from '../app/tool-marks.js';

// ----- the Query window -----
// What the game's Query tool says about the thing clicked.  query.js works the rows out; this lays
// them out, plainly for now.  The window stays open and follows the clock.  Nothing in the city
// marks what it is about: the game draws a queried building plain while its window is open (no
// line round it, no tint).  Its button or Esc closes it.
// The building, the trees or the piece of highway whose picture is under the pointer
// (app/pick.js).
export function spriteHit(cx, cy) {
  const b = canvas.getBoundingClientRect();
  return pictureUnder(cx - b.left, cy - b.top);
}

// the tile the Query tool would ask about at a pointer position: a tile of the building, the trees
// or the highway drawn there, or the tile itself
export function queryTile(cx, cy) {
  const b = canvas.getBoundingClientRect();
  return queryTileUnder(cx - b.left, cy - b.top);
}

// What the Query tool would open here, for the tint and the name beside the pointer.
export function queryPreview() {
  const at = state.hover;
  const answer =
    at && state.sim && state.sim.ready
      ? queryAt(state.sim, at[0], at[1], {
          underground: state.under,
          subway: underView() === 'subway',
        })
      : null;
  // a building or trees: the picture itself is tinted (drawPreview), as the game does it; anything
  // else, its tile
  const mark =
    answer &&
    (answer.what === 'building'
      ? (v) => v.item.ref === answer.building
      : answer.what === 'trees'
        ? (v) => v.item.at && v.item.at[0] === answer.x && v.item.at[1] === answer.y
        : null);
  return answer
    ? {
        fills: [{ tiles: answer.tiles, ...TINT.good, deck: true }],
        mark,
        ghosts: [],
        why: '',
        cost: null,
        note: answer.name + (answer.status ? ' ' + answer.status : ''),
        commit: () => ({ changed: false, note: '' }),
      }
    : null;
}

// Opens the Query window on a tile.
export function openQuery(x, y) {
  state.query = { x, y, under: underView(), sig: '', pic: '', tiles: null };
  $('query').hidden = false;
  $('qempty').hidden = true;
  showTab('inspect');
  showQuery();
}

// Closes the Query window.
export function closeQuery() {
  state.query = null;
  $('query').hidden = true;
  $('qempty').hidden = false;
  state.dirty = true;
  showLayers();
}

// Fills the Query window, again whenever what it says has changed.
export function showQuery() {
  const query = state.query;
  const sim = state.sim;
  const answer =
    query && sim && sim.ready
      ? queryAt(sim, query.x, query.y, {
          underground: !!query.under,
          subway: query.under === 'subway',
        })
      : null;
  if (!answer) {
    closeQuery();
    return;
  }
  const signature = JSON.stringify([answer.name, answer.status, answer.rows, answer.tiles.length]);
  query.tiles = answer.tiles;
  state.dirty = true;
  showLayers();
  if (signature === query.sig) {
    return;
  }
  query.sig = signature;
  $('qtitle').textContent = answer.title;
  $('qname').textContent = answer.name;
  $('qstatus').textContent = answer.status;
  const picture = $('qpic');
  const key = answer.picture ? answer.picture.typ + ':' + answer.picture.id : '';
  picture.hidden = !key;
  if (key && key !== query.pic) {
    picture.getContext('2d').clearRect(0, 0, picture.width, picture.height);
    drawThumb({ firstChild: picture }, answer.picture);
  }
  query.pic = key;
  $('qrows').replaceChildren(
    ...answer.rows.map((row) => {
      const tableRow = document.createElement('tr');
      const heading = document.createElement('th');
      const cell = document.createElement('td');
      heading.scope = 'row';
      heading.textContent = row.label;
      cell.textContent = row.gap ? 'not simulated yet' : row.value;
      cell.className = row.gap ? 'gap' : row.tone;
      tableRow.append(heading, cell);
      return tableRow;
    }),
  );
  $('qnote').hidden = !answer.rows.some((row) => row.gap);
}
