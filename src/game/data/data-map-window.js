// The game's Data Map window (View Data): the whole city as a square on its point with one of ten
// maps over its land (aura, crime, density, power, flammability, land value, pollution, traffic,
// water, zones), chosen by the buttons down its strip; the compass; the key of the map's colours;
// the police or fire stations' reach on the crime and flammability maps, and the three kinds of
// pollution on its map; and Use As Map, which has the small map show the same map.  It opens from
// the toolbar's View Data button and its hotkey.  What each map shows of the city is
// app/data-maps.js, where things go data-map-layout.js; docs/ui/DATA-MAPS-NOTES.md says what was
// read in the game and what is an estimate.  The strip's last two buttons turn the window to its
// Charts and Graphs pages (charts-page.js, graphs-page.js); a map's button turns it back.
import { DATA_MAPS, MAP_PALETTE, dataCells, stationRings } from '../../app/data-maps.js';
import { page, state } from '../../app/state.js';
import { setScene } from '../../app/view.js';
import { Control, Label, Radio, StripButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { blankCanvas } from '../../gameui/paint.js';
import { UI_FILE } from '../../gameui/art.js';
import {
  DATA_MAP_AT,
  DATA_MAP_COLOUR,
  DATA_MAP_COMMAND,
  DATA_MAP_TABLE,
  DATA_MAP_TEXT,
  DATA_MAP_WORDS,
  KEY_MASK,
  KEY_PICTURE,
  dataMapOpensAt,
  dataMapPixels,
  keySizes,
  keyWordPlaces,
  landColours,
  landRowOf,
  mapButtonAt,
  mapPointOf,
  ringRadius,
  windowPalette,
} from './data-map-layout.js';
import {
  LETTER_PLACES,
  NEIGHBOR_COLOUR,
  NEIGHBOR_LETTER_FONT,
  compassLetters,
} from '../city-hall/neighbor-layout.js';
import { CHARTS_TITLE } from './charts-layout.js';
import { fillCharts } from './charts-page.js';
import { GRAPHS_TITLE } from './graphs-layout.js';
import { fillGraphs } from './graphs-page.js';
import { Letter, MapsPicture, NeighborMap, gameTurn, neighborLabels } from '../city-hall/neighbor-window.js';
import { ui } from '../screen.js';
import { cityEdits, onCommand } from '../frame/tools.js';
import { wholeSection } from '../../formats/settings.js';

// The window while it is up, and what it was left showing: the map, the pollution map's kind,
// whether the stations' reach is shown, and the map's picture as last made with what it was made
// for.  The game opens on the first map (an estimate: the film opens it on crime, chosen before).
const dataMapNow = {
  win: null,
  // the page: 'map', 'charts' or 'graphs'
  page: 'map',
  map: 'aura',
  kind: 'air',
  coverage: true,
  at: null,
  picture: null,
  g: null,
  pictureFor: '',
};

const dataMapWords = (number) => (ui.desk ? ui.desk.paint.art.text(DATA_MAP_TABLE, number) : '');

const mapsPicture = (number) => (ui.desk ? ui.desk.paint.art.picture(UI_FILE.maps, number) : null);

// The row of the palette picture the city's land takes, by its landscape (data-map-layout.js).
function landRow(sim) {
  const assets = sim.editor && sim.editor.assets;
  const lines = assets && assets.ini ? assets.ini.get('sc3cityscheme.ini') : null;
  return landRowOf(lines, sim.city.sets ? sim.city.sets.landscape : null, wholeSection);
}

// What a map's picture depends on: the city, the view's turn, the map and its option, the month
// and the city's edits (a new building, a road, a power line changes the map at once).
function dataMapKey(size, map, kind) {
  const sim = state.sim;
  const date = sim && sim.ready ? sim.date : { y: 0, m: 0 };
  return [state.cityIndex, state.rot, size, map, kind, date.y * 12 + date.m, cityEdits()].join();
}

// The picture of a map `size` across as a canvas, made again only when what it shows changed.
// `kept` holds the canvas and its key (the window and the small map each keep their own).
export function dataMapCanvas(kept, size, map, kind) {
  const city = state.city;
  const sim = state.sim;
  if (!city || !sim || !sim.ready) {
    return null;
  }
  const key = dataMapKey(size, map, kind);
  if (kept.picture && kept.pictureFor === key) {
    return kept.picture;
  }
  const cells = dataCells(sim, map, kind);
  const pixels = dataMapPixels(
    { N: city.N, landAt: (x, y) => city.landAt(x, y), waterAt: (x, y) => city.waterAt(x, y) },
    cells,
    windowPalette(map, mapsPicture),
    landColours(mapsPicture, landRow(sim)),
    state.rot,
    size,
  );
  if (!kept.picture || kept.picture.width !== size) {
    [kept.picture, kept.g] = blankCanvas(size, size);
  }
  const image = kept.g.createImageData(size, size);
  image.data.set(pixels);
  kept.g.putImageData(image, 0, 0);
  kept.pictureFor = key;
  return kept.picture;
}

// An etched box: a dark line along its top and left and a light one along its bottom and right,
// the window's clouds inside.
function etch(g, [x, y, w, h]) {
  g.fillStyle = DATA_MAP_COLOUR.etchDark;
  g.fillRect(x, y, w, 1);
  g.fillRect(x, y, 1, h);
  g.fillStyle = DATA_MAP_COLOUR.etchLight;
  g.fillRect(x, y + h - 1, w, 1);
  g.fillRect(x + w - 1, y, 1, h);
}

// A key's etched box with its corner cut beside the colours' cut: at the top left (`foot` false)
// or at the bottom left (`foot` true), the slant dark as the left side.
function etchCut(g, [x, y, w, h], cut, foot) {
  g.fillStyle = DATA_MAP_COLOUR.etchDark;
  g.fillRect(x + (foot ? 0 : cut), y, w - (foot ? 0 : cut), 1);
  g.fillRect(x, y + (foot ? 0 : cut), 1, h - cut);
  for (let k = 0; k < cut; k++) {
    g.fillRect(x + k, foot ? y + h - cut + k : y + cut - k, 1, 1);
  }
  g.fillStyle = DATA_MAP_COLOUR.etchLight;
  g.fillRect(x + (foot ? cut : 0), y + h - 1, w - (foot ? cut : 0), 1);
  g.fillRect(x + w - 1, y, 1, h);
}

// The map: its two rings, the land with the chosen map's colours, and on the crime and
// flammability maps the stations' reach.
class DataMapView extends Control {
  constructor() {
    super(
      'map',
      DATA_MAP_AT.ring[0],
      DATA_MAP_AT.ring[1],
      DATA_MAP_AT.ring[2],
      DATA_MAP_AT.ring[2],
    );
  }
  draw(g) {
    const [rx, ry, rw] = DATA_MAP_AT.ring;
    for (let k = 0; k < 2; k++) {
      const x = rx + k;
      const y = ry + k;
      const w = rw - 2 * k;
      const mx = x + (w >> 1);
      g.save();
      NeighborMap.diamond(g, x, y, w);
      g.clip();
      g.fillStyle = DATA_MAP_COLOUR.ringShade;
      g.fillRect(x, y, mx - x, w);
      g.fillStyle = DATA_MAP_COLOUR.ringLit;
      g.fillRect(mx, y, x + w - mx, w);
      g.restore();
    }
    const [lx, ly, size] = DATA_MAP_AT.land;
    const picture = dataMapCanvas(dataMapNow, size, dataMapNow.map, dataMapNow.kind);
    if (!picture) {
      return;
    }
    g.save();
    NeighborMap.diamond(g, lx, ly, size);
    g.clip();
    g.drawImage(picture, lx, ly);
    const options = DATA_MAP_TEXT[dataMapNow.map].option;
    if (options && dataMapNow.coverage) {
      const N = state.city.N;
      g.strokeStyle = DATA_MAP_COLOUR.coverage;
      g.fillStyle = DATA_MAP_COLOUR.coverage;
      g.lineWidth = 1;
      for (const ring of stationRings(state.sim, dataMapNow.map)) {
        const [px, py] = mapPointOf(
          N,
          state.rot,
          size,
          ring.x + (ring.w - 1) / 2,
          ring.y + (ring.d - 1) / 2,
        );
        const cx = Math.round(lx + px);
        const cy = Math.round(ly + py);
        g.beginPath();
        g.arc(cx + 0.5, cy + 0.5, Math.max(1, ringRadius(N, size, ring.radius)), 0, 2 * Math.PI);
        g.stroke();
        g.fillRect(cx - 1, cy - 1, 3, 3);
      }
    }
    g.restore();
  }
}

// The compass's letters, turned with the view: laid out each time they are drawn, so a turn of
// the view while the window is up turns them too.
class DataMapCompass extends Control {
  constructor() {
    const c = DATA_MAP_AT.compass;
    super('compass', c.x, c.y, c.size, c.size);
    this.picture = new MapsPicture(c.x, c.y, c.picture);
  }
  draw(g, paint) {
    this.picture.draw(g, paint);
    const c = DATA_MAP_AT.compass;
    const box = [
      c.x + c.letterIn,
      c.y + c.letterIn,
      c.size - 2 * c.letterIn,
      c.size - 2 * c.letterIn,
    ];
    compassLetters(gameTurn(state.rot)).forEach((number, k) => {
      const [label] = neighborLabels(
        paint,
        paint.art.text(DATA_MAP_TABLE, number) || '',
        box,
        LETTER_PLACES[k],
        NEIGHBOR_COLOUR.letter,
        NEIGHBOR_LETTER_FONT,
      );
      if (label) {
        new Letter(label.x, label.y, label.text, label.font, label.colour).draw(g, paint);
      }
    });
  }
  get words() {
    return compassLetters(gameTurn(state.rot))
      .map((number) => dataMapWords(number))
      .join(' ');
  }
}

// The crime and flammability maps' option: the stations' reach shown or not, a circle with a dot
// in it when it is, and its words beside it.
class CoverageOption extends Control {
  constructor(text) {
    const [x, y, w, h] = DATA_MAP_AT.option;
    super('option', x, y, w, h);
    this.text = text;
    this.live = true;
  }
  draw(g, paint) {
    etch(g, DATA_MAP_AT.option);
    const [cx, cy, r] = DATA_MAP_AT.optionCircle;
    g.save();
    g.strokeStyle = DATA_MAP_COLOUR.circle;
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx + 0.5, cy + 0.5, r, 0, 2 * Math.PI);
    g.stroke();
    g.restore();
    if (dataMapNow.coverage) {
      g.fillStyle = DATA_MAP_COLOUR.circle;
      g.fillRect(cx - 1, cy - 1, 3, 3);
      g.fillRect(cx, cy - 2, 1, 5);
      g.fillRect(cx - 2, cy, 5, 1);
    }
    const [wx, wy] = DATA_MAP_AT.optionWords;
    const wide = DATA_MAP_AT.option[0] + DATA_MAP_AT.option[2] - wx - 2;
    paint.wrap('main9', this.text, wide).forEach((line, k) => {
      paint.text(g, 'main9', line, wx, wy + k * paint.line('main9'), DATA_MAP_COLOUR.words);
    });
  }
  release(x, y, inside) {
    if (inside) {
      dataMapNow.coverage = !dataMapNow.coverage;
      if (ui.desk) {
        ui.desk.touch();
      }
    }
  }
  get on() {
    return dataMapNow.coverage;
  }
  get words() {
    return this.text;
  }
}

// An etched box with nothing of its own to do: the pollution map's option box.
class EtchedBox extends Control {
  constructor(box) {
    super('box', ...box);
    this.box = box;
  }
  draw(g) {
    etch(g, this.box);
  }
}

// A key: its etched box, the map's colours from the top down and their words.  The zones map has
// two (SIMUI 0x10048473): its first three colours in a key at the top right (`top`), its last four
// in the usual one at the bottom right.
class DataMapKey extends Control {
  constructor(map, top = false) {
    super(top ? 'topKey' : 'key', ...(top ? DATA_MAP_AT.topKey : DATA_MAP_AT.key));
    this.map = map;
    this.top = top;
    const sizes = keySizes(map);
    const all = DATA_MAP_TEXT[map].key.map((number) => dataMapWords(number));
    this.texts = top ? all.slice(0, sizes[0]) : all.slice(sizes.length > 1 ? sizes[0] : 0);
  }
  draw(g, paint) {
    const at = DATA_MAP_AT;
    etchCut(g, this.top ? at.topKey : at.key, at.keyCut, this.top);
    const [kx, ky, kw, kh] = this.top ? at.topKeyColours : at.keyColours;
    const kind = MAP_PALETTE[this.map];
    const image = KEY_PICTURE[kind] ? paint.image(UI_FILE.maps, KEY_PICTURE[kind]) : null;
    if (image) {
      g.drawImage(image, kx, ky);
    } else {
      g.drawImage(keyColours(paint, this.map, kw, kh, this.top), kx, ky);
    }
    keyWordPlaces(this.texts.length, this.top ? at.topKeyWords : at.keyWords).forEach(([x, y], k) =>
      paint.text(g, 'main9', this.texts[k], x, y, DATA_MAP_COLOUR.words),
    );
  }
  get words() {
    return this.texts.join(' / ');
  }
}

// The colours of a key that has no picture of its own (the reds, power, water, zones): its part of
// the palette from the top down, cut by the mask (Maps 0x2d, white where it is cut; turned upside
// down for the zones map's top key, whose cut is at its foot).
const keyKept = new Map();

function keyColours(paint, map, w, h, top) {
  const kind = MAP_PALETTE[map];
  const name = kind + (top ? ':top' : '');
  if (keyKept.has(name)) {
    return keyKept.get(name);
  }
  const sizes = keySizes(map);
  const all = windowPalette(map, mapsPicture);
  const palette = top ? all.slice(0, sizes[0]) : all.slice(sizes.length > 1 ? sizes[0] : 0);
  const mask = paint.art.picture(UI_FILE.maps, KEY_MASK);
  const [canvas, g] = blankCanvas(w, h);
  const image = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const colour = palette[Math.min(palette.length - 1, Math.floor((y * palette.length) / h))];
    const my = top ? h - 1 - y : y;
    for (let x = 0; x < w; x++) {
      const m = mask && x < mask.w && my < mask.h ? mask.px[my * mask.w + x] : 0xff000000;
      const cut = (m & 0xff) > 128;
      const o = (y * w + x) * 4;
      image.data[o] = colour[0];
      image.data[o + 1] = colour[1];
      image.data[o + 2] = colour[2];
      image.data[o + 3] = cut ? 0 : 255;
    }
  }
  g.putImageData(image, 0, 0);
  keyKept.set(name, canvas);
  return canvas;
}

// The Use As Map plate: the title's blue with its lighter line, cut round the knob.
class UsePlate extends Control {
  constructor() {
    super('plate', 0, 0, 0, 0);
  }
  draw(g) {
    const points = DATA_MAP_AT.usePlate;
    g.beginPath();
    points.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = '#7b92ff';
    g.fill();
    g.save();
    g.translate(0.5, 0.5);
    g.strokeStyle = '#adb6ff';
    g.lineWidth = 1;
    g.stroke();
    g.restore();
  }
}

// Chooses a map (and turns the window back to its maps).
function chooseMap(map) {
  if (dataMapNow.map === map && dataMapNow.page === 'map') {
    return;
  }
  dataMapNow.map = map;
  dataMapNow.page = 'map';
  if (state.mapShown) {
    state.mapShown = { map, kind: dataMapNow.kind };
  }
  if (dataMapNow.win) {
    dataMapFill(dataMapNow.win);
  }
}

// Turns the window to its Charts or Graphs page.
function turnTo(page) {
  if (dataMapNow.page === page) {
    return;
  }
  dataMapNow.page = page;
  if (dataMapNow.win) {
    dataMapFill(dataMapNow.win);
  }
}

// Lays the window out for the chosen map or page.
function dataMapFill(win) {
  const desk = ui.desk;
  const at = DATA_MAP_AT;
  const map = dataMapNow.map;
  const text = DATA_MAP_TEXT[map];
  const page = dataMapNow.page;
  win.clear();
  const titles = { graphs: GRAPHS_TITLE, charts: CHARTS_TITLE, map: text.title };
  win.title = dataMapWords(titles[page]);
  // the ten map buttons, the chosen one down, then Charts and Graphs
  for (const one of DATA_MAPS) {
    const [x, y] = mapButtonAt(one);
    const button = new StripButton(
      x,
      y,
      { file: UI_FILE.maps, number: DATA_MAP_TEXT[one].picture, w: at.buttons.w, h: at.buttons.h },
      () => chooseMap(one),
    );
    button.down = page === 'map' && one === map;
    // the game sounds a map's button with the small click (SIMUI.DLL 0x10044cc7: event 49)
    button.sound = 'small';
    button.tip = dataMapWords(DATA_MAP_TEXT[one].title);
    win.add(button, 'map-' + one);
  }
  for (const name of ['charts', 'graphs']) {
    const spot = at[name];
    const button = new StripButton(
      spot.x,
      spot.y,
      { file: UI_FILE.maps, number: spot.picture, w: at.buttons.w, h: at.buttons.h },
      () => turnTo(name),
    );
    button.down = page === name;
    win.add(button, name);
  }
  if (page !== 'map') {
    (page === 'graphs' ? fillGraphs : fillCharts)(win, dataMapWords);
    if (desk) {
      desk.touch();
    }
    return;
  }
  win.add(new DataMapView(), 'view');
  win.add(new DataMapCompass(), 'compass');
  // the option: the stations' reach, or the pollution map's three kinds
  if (text.option) {
    win.add(new CoverageOption(dataMapWords(text.option)), 'coverage');
  } else if (map === 'pollution') {
    win.add(new EtchedBox(at.pollutionBox), 'optionBox');
    win.add(
      new Label(
        ...at.pollutionShow,
        dataMapWords(DATA_MAP_WORDS.show),
        'main9',
        DATA_MAP_COLOUR.words,
      ),
      'show',
    );
    const set = {
      value: dataMapNow.kind,
      change: (kind) => {
        dataMapNow.kind = kind;
        if (state.mapShown) {
          state.mapShown = { map: dataMapNow.map, kind };
        }
        desk.touch();
      },
    };
    const r = at.pollutionRadios;
    ['air', 'water', 'garbage'].forEach((kind, k) =>
      win.add(
        new Radio(r.x, r.y + r.step * k, dataMapWords(DATA_MAP_WORDS.kinds[k]), set, kind),
        'kind-' + kind,
      ),
    );
  }
  win.add(new DataMapKey(map), 'key');
  if (keySizes(map).length > 1) {
    win.add(new DataMapKey(map, true), 'topKey');
  }
  // Use As Map
  win.add(new UsePlate(), 'usePlate');
  const knob = at.useKnob;
  const use = win.add(
    new StripButton(
      knob.x,
      knob.y,
      { file: UI_FILE.gonzo, number: knob.picture, w: knob.w, h: knob.h },
      () => {
        state.mapShown = state.mapShown ? null : { map: dataMapNow.map, kind: dataMapNow.kind };
        use.down = !!state.mapShown;
        desk.touch();
      },
    ),
    'useAsMap',
  );
  use.down = !!state.mapShown;
  win.add(
    new Label(
      ...at.useWords,
      dataMapWords(DATA_MAP_WORDS.useAsMap),
      'main9',
      DATA_MAP_COLOUR.useWords,
    ),
    'useWords',
  );
  if (desk) {
    desk.touch();
  }
}

// Opens the window, or brings it to the front where it is open already.  Returns it, or null
// where there is no city.
export function openDataMap(map = null) {
  const desk = ui.desk;
  const sim = state.sim;
  if (!desk || !sim || !sim.ready || !state.city) {
    return null;
  }
  if (map && DATA_MAPS.includes(map)) {
    dataMapNow.map = map;
    dataMapNow.page = 'map';
  } else if (map === 'graphs' || map === 'charts') {
    dataMapNow.page = map;
  }
  const before = desk.find('datamap');
  if (before) {
    desk.open(before, before.x, before.y);
    dataMapFill(before);
    return before;
  }
  const win = new GameWindow({
    name: 'datamap',
    w: DATA_MAP_AT.w,
    h: DATA_MAP_AT.h,
    strip: DATA_MAP_AT.strip,
    close: () => {
      dataMapNow.at = [win.x, win.y];
      dataMapNow.win = null;
    },
  });
  dataMapNow.win = win;
  dataMapFill(win);
  const at = dataMapNow.at || dataMapOpensAt(desk.w, desk.h);
  return desk.open(win, at[0], at[1]);
}

// Has the toolbar's View Data button and its key open the window; the map follows the city each
// day while it is up.
export function wireDataMap() {
  onCommand(DATA_MAP_COMMAND, 0, () => openDataMap());
  const ranBefore = page.dayRan;
  let month = -1;
  page.dayRan = (...args) => {
    ranBefore(...args);
    if (dataMapNow.win && ui.desk) {
      ui.desk.touch();
    }
    // a data map over the city is made again each month (app/view.js keys it by the month)
    const sim = state.sim;
    const now = sim && sim.ready ? sim.date.y * 12 + sim.date.m : -1;
    if (now !== month) {
      month = now;
      if (state.cityLayer && !state.under && state.city) {
        setScene();
      }
    }
  };
}

// What the window shows, for the tests.
export const dataMapKept = () => ({
  open: !!dataMapNow.win,
  page: dataMapNow.page,
  map: dataMapNow.map,
  kind: dataMapNow.kind,
  coverage: dataMapNow.coverage,
  shown: state.mapShown,
});

// The compass's words, for the tests (the letters the window draws for the view's turn).
export const dataMapLetters = () => compassLetters(gameTurn(state.rot)).map((n) => dataMapWords(n));
