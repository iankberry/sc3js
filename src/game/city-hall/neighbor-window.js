// The game's Neighbors window: a map of the land round the city with the city in the middle and
// its four neighbours round it, each with its name, its people and a small picture for each deal
// in force; the national population; the compass; the chosen neighbour's name, which can be
// typed over; and the list of the deals with it, with each one's rate and what it brings in a
// month.  It opens from the toolbar's Neighbors button (Adjust & Review) and the Budget's
// Neighbor Deals button.  Where things go is neighbor-layout.js; the land round the city is
// region-map.js; docs/ui/NEIGHBORS-NOTES.md says what was read and what is an estimate.
import { page, state } from '../../app/state.js';
import { Control, EditField, Label, ListBox, StripButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { blankCanvas } from '../../gameui/paint.js';
import { UI_FILE } from '../../gameui/art.js';
import { viewXY } from '../../render/rotation.js';
import { budgetMoney } from './budget-layout.js';
import {
  DEAL_PICTURES,
  LETTER_PLACES,
  NEIGHBOR_AT,
  NEIGHBOR_COLOUR,
  NEIGHBOR_FONT,
  NEIGHBOR_LETTER_FONT,
  NEIGHBOR_OWN_WORDS,
  NEIGHBOR_PLACE,
  NEIGHBOR_TABLE,
  NEIGHBOR_TEXT,
  OUTLINE_POINTS,
  SPOTS,
  compassLetters,
  dealCells,
  dealMonthly,
  neighborOpensAt,
  popWords,
  spotAt,
  spotOfSide,
} from './neighbor-layout.js';
import { REGION, REGION_COLOURS_ROW, regionHeights, regionShade } from './region-map.js';
import { placeOf } from './business-layout.js';
import { openPetition } from '../advisers/petition-window.js';
import { ui } from '../screen.js';
import { onCommand } from '../frame/tools.js';

// What the toolbar's Neighbors button sends (MenuItem.INI: a command sending 0x630288e9), which
// the Budget's Neighbor Deals button sends too.
const NEIGHBORS_COMMAND = 0x630288e9;

// The window while it is up: the neighbour chosen (the game starts at the second of its four,
// 0x1005470e: on the manual's page, Castillo), where it was left, and the map of the land as
// last made, with what it was made for.
const neighborNow = { win: null, chosen: 1, at: null, land: null, landFor: '' };

const neighborWords = (art, number) =>
  art.text(NEIGHBOR_TABLE, number) || NEIGHBOR_OWN_WORDS[number] || '';

// The side of the screen a neighbour lies on as the city is being looked at, as one of SPOTS: its
// edge of the city (x = 0, y = 0, x = last, y = last) turned with the view.
export function neighborSpot(n) {
  const N = state.city.N;
  const last = N - 1;
  const half = N >> 1;
  const [x, y] = [
    [0, half],
    [half, 0],
    [last, half],
    [half, last],
  ][n];
  const [vx, vy] = viewXY(N, state.rot, x, y);
  const side =
    vx === 0 ? 'top right' : vy === 0 ? 'top left' : vx === last ? 'bottom left' : 'bottom right';
  return spotOfSide(side);
}

// The game's turn of the view for the port's (the two count the other way round): the compass's
// letters go by it.  At the port's turn 1 the neighbour on the city's x = 0 edge is at the bottom
// right, where the game puts it at its turn 3.
export const gameTurn = (rot) => (4 - rot) & 3;

// The map of the land as a picture of the land's box, made afresh when the city, its ground or the
// view's turn has changed.
function landPicture(paint) {
  const city = state.city;
  const signature = [state.cityIndex, state.rot, city.N, landSum(city)].join();
  if (neighborNow.land && neighborNow.landFor === signature) {
    return neighborNow.land;
  }
  const heights = regionHeights({
    N: city.N,
    land: (x, y) => city.landAt(x, y),
    water: (x, y) => city.waterAt(x, y),
  });
  const palette = paint.art.picture(UI_FILE.maps, 0x21);
  const colours = [];
  for (let k = 0; k < 12; k++) {
    const p = palette ? palette.px[REGION_COLOURS_ROW * palette.w + k] : 0xff808080;
    colours.push([p & 0xff, (p >>> 8) & 0xff, (p >>> 16) & 0xff]);
  }
  const [, , size] = NEIGHBOR_AT.land;
  const [canvas, g] = blankCanvas(size, size);
  const image = g.createImageData(size, size);
  const half = size / 2;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      // the land's square turned on its point: down the right edge is the view's first axis,
      // down the left its second
      const a = ((px + 0.5 - half + (py + 0.5)) / size) * REGION;
      const b = ((half - (px + 0.5) + (py + 0.5)) / size) * REGION;
      if (a < 0 || b < 0 || a >= REGION || b >= REGION) {
        continue;
      }
      // a point of the view is a point of the city turned back: the picture's rows are the
      // city's x, its columns its y
      const [x, y] = viewXY(REGION, (4 - state.rot) & 3, Math.floor(b), Math.floor(a), false);
      const colour = colours[regionShade(heights[x * REGION + y])];
      const o = (py * size + px) * 4;
      image.data[o] = colour[0];
      image.data[o + 1] = colour[1];
      image.data[o + 2] = colour[2];
      image.data[o + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  neighborNow.land = canvas;
  neighborNow.landFor = signature;
  return canvas;
}

// A cheap mark of the city's ground, so a changed ground makes the map again.
function landSum(city) {
  let sum = 0;
  for (let i = 0; i < city.land.length; i += 97) {
    sum = (sum * 31 + city.land[i] - city.water[i]) | 0;
  }
  return sum;
}

// The blue plate round the City field and Discuss Deal.
class NeighborPlate extends Control {
  constructor() {
    super('plate', 0, 0, 0, 0);
  }
  draw(g) {
    g.beginPath();
    NEIGHBOR_AT.plate.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = NEIGHBOR_COLOUR.plate;
    g.fill();
    g.save();
    g.translate(0.5, 0.5);
    g.strokeStyle = NEIGHBOR_COLOUR.plateEdge;
    g.lineWidth = 1;
    g.stroke();
    g.restore();
  }
}

// The map: the rings, the land, the outlines round the neighbours' land.  A click on a
// neighbour's land chooses it.
export class NeighborMap extends Control {
  constructor(pick) {
    super('map', ...NEIGHBOR_AT.ring);
    this.pick = pick;
    this.live = true;
    this.chosenSpot = null;
  }
  // The diamond inside a box [x, y, w], two pixels wide at each tip, as the game draws its rings.
  static diamond(g, x, y, w) {
    const h = w;
    const mx = x + (w >> 1);
    const my = y + (h >> 1);
    g.beginPath();
    g.moveTo(x, my - 1);
    g.lineTo(x, my);
    g.lineTo(mx - 1, y + h - 1);
    g.lineTo(mx, y + h - 1);
    g.lineTo(x + w - 1, my);
    g.lineTo(x + w - 1, my - 1);
    g.lineTo(mx, y);
    g.lineTo(mx - 1, y);
    g.closePath();
  }
  draw(g, paint) {
    const [rx, ry, rw] = NEIGHBOR_AT.ring;
    // the rings, a pixel each: lit on the right, the plate's blue on the left
    for (let k = 0; k < 2; k++) {
      const x = rx + k;
      const y = ry + k;
      const w = rw - 2 * k;
      const mx = x + (w >> 1);
      g.save();
      NeighborMap.diamond(g, x, y, w);
      g.clip();
      g.fillStyle = NEIGHBOR_COLOUR.ringShade;
      g.fillRect(x, y, mx - x, w);
      g.fillStyle = NEIGHBOR_COLOUR.ringLit;
      g.fillRect(mx, y, x + w - mx, w);
      g.restore();
    }
    const [lx, ly] = NEIGHBOR_AT.land;
    g.save();
    NeighborMap.diamond(g, lx, ly, NEIGHBOR_AT.land[2]);
    g.clip();
    g.drawImage(landPicture(paint), lx, ly);
    g.restore();
    // the outlines: the chosen neighbour's three pixels wide and blue, the others' faint
    for (const spot of SPOTS) {
      const [ox, oy] = NEIGHBOR_AT.outline[spot];
      const chosen = spot === this.chosenSpot;
      g.save();
      g.beginPath();
      OUTLINE_POINTS.forEach(([px, py], k) =>
        k ? g.lineTo(ox + px + 0.5, oy + py + 0.5) : g.moveTo(ox + px + 0.5, oy + py + 0.5),
      );
      g.closePath();
      g.strokeStyle = chosen ? NEIGHBOR_COLOUR.chosen : NEIGHBOR_COLOUR.unchosen;
      g.lineWidth = chosen ? 3 : 1;
      g.stroke();
      g.restore();
    }
  }
  has(x, y) {
    return spotAt(x, y) !== null;
  }
  press(x, y) {
    const spot = spotAt(x, y);
    if (spot && spot !== 'middle' && this.pick) {
      this.pick(spot);
    }
  }
}

// A small picture of the Maps file at (x, y).
export class MapsPicture extends Control {
  constructor(x, y, number) {
    super('picture', x, y, 0, 0);
    this.number = number;
  }
  draw(g, paint) {
    const image = paint.image(UI_FILE.maps, this.number);
    if (image) {
      g.drawImage(image, this.x, this.y);
    }
  }
}

// The compass's letters: each in its place of the compass, with a shadow.
export class Letter extends Label {
  draw(g, paint) {
    paint.text(g, this.font, this.text, this.x + 1, this.y + 1, NEIGHBOR_COLOUR.letterShadow);
    paint.text(g, this.font, this.text, this.x, this.y, this.colour);
  }
}

// The field with the chosen neighbour's name: white in a black line, as on the manual's page.
class NameField extends EditField {
  draw(g, paint, look) {
    const { x, y, w, h } = this;
    g.fillStyle = NEIGHBOR_COLOUR.fieldEdge;
    g.fillRect(x, y, w, h);
    g.fillStyle = NEIGHBOR_COLOUR.field;
    g.fillRect(x + 1, y + 1, w - 2, h - 2);
    const text = this.text;
    g.save();
    g.beginPath();
    g.rect(x + 1, y + 1, w - 2, h - 2);
    g.clip();
    paint.text(g, NEIGHBOR_FONT, text, x + 3, y + 2, NEIGHBOR_COLOUR.listText);
    if (this.focused) {
      const cx = Math.min(x + w - 3, x + 3 + paint.width(NEIGHBOR_FONT, text));
      g.fillStyle = NEIGHBOR_COLOUR.listText;
      g.fillRect(cx, y + 2, 1, Math.min(h - 4, paint.line(NEIGHBOR_FONT)));
    }
    g.restore();
    void look;
  }
}

// A cell's words cut to `most` pixels, ending in "..." when they do not fit (0x10054e20 cuts the
// deal's words at 145).
function neighborCut(paint, text, most) {
  if (!most || paint.width(NEIGHBOR_FONT, text) <= most) {
    return text;
  }
  let cut = text;
  while (cut && paint.width(NEIGHBOR_FONT, cut + '...') > most) {
    cut = cut.slice(0, -1);
  }
  return cut + '...';
}

// The chosen row's colour in the list: an estimate (no picture shows a chosen row).
const NEIGHBOR_COLOUR_CHOSEN = '#0000ff';

// The list of the chosen neighbour's deals: rows of 14 on the lavender of the game's boxes, three
// cells to a row under the three headings.
class DealList extends ListBox {
  constructor(rows) {
    super(...NEIGHBOR_AT.list, rows, rows.length ? 0 : -1, null);
  }
  get row() {
    return NEIGHBOR_AT.listRow;
  }
  draw(g, paint, look) {
    const { x, y, w, h } = this;
    paint.sunk(g, x, y, w, h, NEIGHBOR_COLOUR.list);
    const row = this.row;
    const wide = w - 2 - (this.scrolls ? 16 : 0);
    g.save();
    g.beginPath();
    g.rect(x + 1, y + 1, wide, h - 2);
    g.clip();
    for (let i = 0; i < this.fits && this.top + i < this.rows.length; i++) {
      const index = this.top + i;
      const top = y + 1 + i * row;
      const picked = index === this.chosen;
      if (picked) {
        g.fillStyle = NEIGHBOR_COLOUR_CHOSEN;
        g.fillRect(x + 1, top, wide, row);
      }
      this.rows[index].forEach((cell, k) => {
        paint.text(
          g,
          NEIGHBOR_FONT,
          neighborCut(paint, cell, NEIGHBOR_AT.listCuts[k]),
          x + NEIGHBOR_AT.listCells[k],
          top,
          picked ? '#ffffff' : NEIGHBOR_COLOUR.listText,
        );
      });
    }
    g.restore();
    // the scroll bar is the kit's, as every list's
    if (this.scrolls) {
      const rows = this.rows;
      this.rows = rows.map(() => '');
      const chosen = this.chosen;
      this.chosen = -1;
      const keepDraw = ListBox.prototype.draw;
      g.save();
      g.beginPath();
      g.rect(x + w - 17, y, 17, h);
      g.clip();
      keepDraw.call(this, g, paint, look);
      g.restore();
      this.rows = rows;
      this.chosen = chosen;
    }
  }
  get words() {
    return this.rows.map((cells) => cells.join(' | ')).join('\n');
  }
}

// Labels as the game's text controls lay their words: in the box [x, y, w, h], 2 in from its
// edges, wrapped to it, placed by the code's number.  Returns a label a line.
export function neighborLabels(paint, text, [x, y, w, h], code, colour, font = NEIGHBOR_FONT) {
  const pad = NEIGHBOR_AT.labelPad;
  const inner = w - 2 * pad;
  const lines = text
    .split('\n')
    .flatMap((part) => paint.wrap(font, part, inner))
    .filter((line, k, all) => line || all.length === 1);
  const line = paint.line(font);
  const [column, row] = placeOf(code);
  const tall = lines.length * line;
  const top = y + pad + Math.trunc(((h - 2 * pad - tall) * row) / 2);
  return lines.map((words, k) => {
    const wide = paint.width(font, words);
    const left = x + pad + Math.trunc(((inner - wide) * column) / 2);
    return new Label(left, top + k * line, words, font, colour);
  });
}

// The rows of a neighbour's deals in force.
function dealRows(sim, n, words) {
  const all = state.city.neighbors;
  if (!all) {
    return [];
  }
  const base = sim.tuning.deals.base;
  return dealsWith(n).map((deal) => {
    const cost = Math.max(
      deal.least,
      Math.floor((sim.boughtNow(deal.kind) * deal.rate) / base[deal.kind >> 1]),
    );
    return dealCells(deal, dealMonthly(deal, cost), budgetMoney, words);
  });
}

// The deals in force with a neighbour, in the list's order.
function dealsWith(n) {
  const all = state.city.neighbors;
  return all ? all.deals.filter((deal) => deal.neighbour === n && deal.months >= 0) : [];
}

// Discuss Deal: the petitioner of the chosen deal (sim/advisers/petitioners.js discussDeal) comes
// to the window, and the Neighbors window shuts.
function discussChosen(win) {
  const sim = state.sim;
  const list = win.controls.find((c) => c.name === 'list');
  const deal = list ? dealsWith(neighborNow.chosen)[list.chosen] : null;
  const key = deal && sim.discussDeal ? sim.discussDeal(deal.kind) : null;
  if (!key) {
    return;
  }
  const desk = ui.desk;
  desk.close(win);
  openPetition(desk, key);
}

// Lays the window out afresh from the city and its neighbours as they stand.
function neighborFill(win) {
  const desk = ui.desk;
  const sim = state.sim;
  const paint = desk.paint;
  const art = paint.art;
  const at = NEIGHBOR_AT;
  const words = (number) => neighborWords(art, number);
  const all = state.city.neighbors;
  const focused = desk.focus && win.controls.includes(desk.focus) ? desk.focus.name : '';
  win.clear();
  win.add(new NeighborPlate(), 'plate');
  // the compass and its letters
  const c = at.compass;
  win.add(new MapsPicture(c.x, c.y, c.picture), 'compass');
  const letters = compassLetters(gameTurn(state.rot));
  letters.forEach((number, k) => {
    const box = [
      c.x + c.letterIn,
      c.y + c.letterIn,
      c.size - 2 * c.letterIn,
      c.size - 2 * c.letterIn,
    ];
    const [label] = neighborLabels(
      paint,
      words(number),
      box,
      LETTER_PLACES[k],
      NEIGHBOR_COLOUR.letter,
      NEIGHBOR_LETTER_FONT,
    );
    win.add(new Letter(label.x, label.y, label.text, label.font, label.colour), 'letter' + k);
  });
  // the national population
  const national = state.city.nationalPop;
  neighborLabels(
    paint,
    words(NEIGHBOR_TEXT.nationalPop) + (national === null ? '' : '\n' + popWords(national)),
    at.nationalPop,
    NEIGHBOR_PLACE.nationalPop,
    NEIGHBOR_COLOUR.label,
  ).forEach((label, k) => win.add(label, 'nationalPop' + k));
  // the map, then the names on it
  const map = win.add(new NeighborMap((spot) => chooseSpot(spot)), 'map');
  const chosen = neighborNow.chosen;
  map.chosenSpot = all ? neighborSpot(chosen) : null;
  const named = [];
  if (all) {
    all.list.forEach((there, n) => named.push([neighborSpot(n), there.name, there.pop, n]));
  }
  named.push(['middle', state.name || '', populationNow(sim), -1]);
  // an arrow over the water to each neighbour not on the city's land (SIMUI 0x10055267: the
  // neighbour's record byte +0x30, read through SIMMISC's slot 0xa4, is 0)
  if (all) {
    all.list.forEach((there, n) => {
      if (there.land) {
        return;
      }
      const spot = neighborSpot(n);
      const [ax, ay, picture] = at.arrows[spot];
      win.add(new MapsPicture(ax, ay, picture), 'arrow-' + spot);
    });
  }
  for (const [spot, name, pop, n] of named) {
    const [left, top] = at.label[spot];
    const line = paint.line(NEIGHBOR_FONT);
    const shown = name.length > 30 ? name.slice(0, 30) + '...' : name;
    neighborLabels(
      paint,
      shown,
      [left, top, at.labelWide, 2 * line],
      NEIGHBOR_PLACE.names,
      NEIGHBOR_COLOUR.names,
    ).forEach((label, k) => win.add(label, 'name-' + spot + (k ? k + 1 : '')));
    const [popLabel] = neighborLabels(
      paint,
      popWords(pop),
      [left, top + 2 * line, at.labelWide, line],
      NEIGHBOR_PLACE.names,
      NEIGHBOR_COLOUR.names,
    );
    win.add(popLabel, 'pop-' + spot);
    // the small pictures of its deals in force, side by side under its people
    if (n >= 0) {
      const kinds = [0, 1, 2].filter((what) =>
        all.deals.some(
          (deal) => deal.neighbour === n && deal.months >= 0 && deal.kind >> 1 === what,
        ),
      );
      const [cx, iy] = at.icons[spot];
      const from = cx - Math.trunc((at.iconWide * kinds.length) / 2);
      kinds.forEach((what, k) =>
        win.add(
          new MapsPicture(from + at.iconWide * k, iy, DEAL_PICTURES[what]),
          'deal-' + spot + '-' + k,
        ),
      );
    }
  }
  // "City:" and the chosen neighbour's name, which can be typed over
  neighborLabels(
    paint,
    words(NEIGHBOR_TEXT.city),
    at.cityLabel,
    NEIGHBOR_PLACE.city,
    NEIGHBOR_COLOUR.label,
  ).forEach((label) => win.add(label, 'cityLabel'));
  const [fx, fy, fw, fh] = at.cityField;
  const field = win.add(
    new NameField(fx, fy, fw, fh, all ? all.list[chosen].name : '', at.cityMost, (text) =>
      renameNeighbour(chosen, text),
    ),
    'city',
  );
  if (focused === 'city') {
    desk.focus = field;
    field.focused = true;
  }
  // "Discuss Deal:" and its button: the game's talk with the neighbour over the chosen deal is the
  // petitioners' window (SIMUI 0x10003e62 posts 0x724a82e0 with the deal's kind), and the
  // Neighbors window shuts
  neighborLabels(
    paint,
    words(NEIGHBOR_TEXT.discuss),
    at.discussLabel,
    NEIGHBOR_PLACE.discuss,
    NEIGHBOR_COLOUR.label,
  ).forEach((label, k) => win.add(label, 'discussLabel' + (k ? k + 1 : '')));
  const discuss = win.add(
    new StripButton(
      at.discuss[0],
      at.discuss[1],
      {
        file: UI_FILE.maps,
        number: at.discussPicture,
        w: at.discussWide,
        h: at.discussTall,
      },
      () => discussChosen(win),
    ),
    'discuss',
  );
  // the headings and the list
  NEIGHBOR_TEXT.heads.forEach((number, k) =>
    neighborLabels(
      paint,
      words(number),
      at.heads[k],
      NEIGHBOR_PLACE.heads,
      NEIGHBOR_COLOUR.label,
    ).forEach((label, j) => win.add(label, 'head' + k + (j ? j + 1 : ''))),
  );
  const rows = all && sim ? dealRows(sim, chosen, words) : [];
  win.add(new DealList(rows), 'list');
  discuss.disabled = !rows.length || !sim.discussDeal;
  desk.touch();
}

// The city's people as the information bar shows them.
function populationNow(sim) {
  return sim && sim.ready ? (sim.shown === undefined ? sim.stats.pop : sim.shown) : 0;
}

// Chooses the neighbour whose land is at a place of the map.
function chooseSpot(spot) {
  const all = state.city.neighbors;
  if (!all) {
    return;
  }
  const n = [0, 1, 2, 3].find((k) => neighborSpot(k) === spot);
  if (n === undefined || n === neighborNow.chosen) {
    return;
  }
  neighborNow.chosen = n;
  if (ui.desk && ui.desk.heard) {
    ui.desk.heard('click');
  }
  if (neighborNow.win) {
    neighborFill(neighborNow.win);
  }
}

// Renames a neighbour, in the list of neighbours and in its deals and offers (the game keeps the
// name in each); the city is then unsaved.
function renameNeighbour(n, name) {
  const all = state.city && state.city.neighbors;
  if (!all) {
    return;
  }
  all.list[n].name = name;
  for (const deal of [...all.deals, ...all.offers]) {
    if (deal.neighbour === n) {
      deal.name = name;
    }
  }
  state.unsaved = true;
  // only the name on the map changes: the field keeps the keys
  const win = neighborNow.win;
  if (win) {
    neighborFill(win);
  }
}

// Opens the window, or brings it to the front where it is open already.  Returns it, or null
// where there is no city.
export function openNeighbors() {
  const desk = ui.desk;
  const sim = state.sim;
  if (!desk || !sim || !sim.ready || !state.city) {
    return null;
  }
  const before = desk.find('neighbors');
  if (before) {
    desk.open(before, before.x, before.y);
    neighborFill(before);
    return before;
  }
  const win = new GameWindow({
    name: 'neighbors',
    w: NEIGHBOR_AT.w,
    h: NEIGHBOR_AT.h,
    title: neighborWords(desk.paint.art, NEIGHBOR_TEXT.title),
    strip: false,
    close: () => {
      neighborNow.at = [win.x, win.y];
      neighborNow.win = null;
    },
  });
  neighborNow.win = win;
  neighborFill(win);
  const at = neighborNow.at || neighborOpensAt(desk.w, desk.h);
  return desk.open(win, at[0], at[1]);
}

// Has the toolbar's Neighbors button and the Budget's Neighbor Deals button open the window, and
// its figures follow the city each day.
export function wireNeighbors() {
  onCommand(NEIGHBORS_COMMAND, 0, openNeighbors);
  const ranBefore = page.dayRan;
  page.dayRan = (...args) => {
    ranBefore(...args);
    const win = neighborNow.win;
    if (win && !(ui.desk.focus && win.controls.includes(ui.desk.focus))) {
      neighborFill(win);
    }
  };
}
