// Where things go in the game's Data Map window and its View City Layers window, the words they
// show and the colours a data map is drawn in there and on the small map.  Pure: nothing here
// draws.  The window is data-map-window.js and city-layers-window.js; what each map shows of the
// city is app/data-maps.js.  docs/ui/DATA-MAPS-NOTES.md says where each measure comes from and
// which are estimates.
import { DATA_MAPS, MAP_PALETTE } from '../../app/data-maps.js';
import { viewXY } from '../../render/rotation.js';
import { regionShade } from '../city-hall/region-map.js';

// The table the two windows' words are in.
export const DATA_MAP_TABLE = 'sc3stringswindow';

// What the toolbar's View Data button sends (MenuItem.INI: button 0x10008004 sends 0x411164f1,
// SIMUI 0x10011fe4 makes the window), as does hotkey command 22 (SIMSPR 0x10049c04).
export const DATA_MAP_COMMAND = 0x411164f1;

// Each map's title (" Data Map" is in the words), its button's picture in the Maps file (four
// states side by side, 26 x 26), and the words of its key from the top down (the SIMUI panels'
// inits): SC3StringsWindow numbers.
export const DATA_MAP_TEXT = {
  aura: { title: 0x111, picture: 0x1, key: [0x127, 0x129] },
  crime: { title: 0x112, picture: 0x4, key: [0x23e, 0x124], option: 0x2a1 },
  density: { title: 0x115, picture: 0x10, key: [0x242, 0x243] },
  power: { title: 0x113, picture: 0x11, key: [0x12a, 0x23f] },
  fire: { title: 0x114, picture: 0x7, key: [0x240, 0x241], option: 0x2a5 },
  value: { title: 0x116, picture: 0xc, key: [0x244, 0x245] },
  pollution: { title: 0x118, picture: 0xf, key: [0x246, 0x247] },
  traffic: { title: 0x11a, picture: 0x15, key: [0x248, 0x249] },
  water: { title: 0x11b, picture: 0x17, key: [0x136, 0x24a] },
  zones: {
    title: 0x11c,
    picture: 0x19,
    key: [0x139, 0x13a, 0x13b, 0x13c, 0x2d5, 0x2d6, 0x2d7],
  },
};

// The rest of the Data Map window's words: Use As Map, the pollution map's "Show:" and its three
// kinds (air, water, garbage).
export const DATA_MAP_WORDS = {
  useAsMap: 0x2d4,
  show: 0x2d8,
  kinds: [0x2a2, 0x2a3, 0x2a4],
};

// The Data Map window, measured on Longplay #1 part 11 (window at (40, 34) of 1920 x 1080):
// 424 x 440, its strip down the left side 4 to 37 wide; the ten map buttons down the strip at
// x 8, 28 apart from y 38, then Charts and Graphs; the compass (Maps 0xd, 60 x 60) at (63, 60);
// the map, a square on its point filling 380 x 380 at (39, 45) inside two rings, dark on its left
// sides and light on its right; the option box and the key box etched at the right; the Use As Map
// plate at the bottom left with its knob (gonzo picture 2, 26 x 25) and words.
export const DATA_MAP_AT = {
  w: 424,
  h: 440,
  strip: 37,
  buttons: { x: 8, y: 38, step: 28, w: 26, h: 26 },
  charts: { x: 8, y: 374, picture: 0x3 },
  graphs: { x: 8, y: 402, picture: 0xb },
  compass: { x: 63, y: 60, size: 60, picture: 0xd, letterIn: 3 },
  // the rings' box, the land's box a ring in
  ring: [39, 45, 382],
  land: [41, 47, 378],
  // the coverage option: the box, its circle (centre and radius) and the words' first line
  option: [287, 48, 128, 43],
  optionCircle: [305, 68, 8],
  optionWords: [324, 57],
  // the pollution map's option: a taller box with "Show:" and three radio buttons (an estimate:
  // no film shows it)
  pollutionBox: [287, 48, 128, 76],
  pollutionShow: [295, 53],
  pollutionRadios: { x: 297, y: 70, step: 16 },
  // the key: the box, the colours (32 x 66, cut by Maps 0x2d) and the words at their top and
  // bottom; the box's own corner is cut beside the colours' (the game's screenshots)
  key: [287, 358, 128, 76],
  keyColours: [292, 363, 32, 66],
  keyWords: [332, 363, 332, 420],
  keyCut: 17,
  // the zones map's first key (residential, commercial, industrial) at the top right, where the
  // other maps have their option, its corner cut at the bottom left (the game's screenshots):
  // the box, its colours (32 x 50, three of 16 2/3) and the words from the top to the foot
  topKey: [287, 53, 128, 60],
  topKeyColours: [292, 58, 32, 50],
  topKeyWords: [332, 58, 332, 99],
  // Use As Map: the plate's corners, the knob and the words
  usePlate: [
    [58, 340],
    [88, 340],
    [88, 369],
    [154, 369],
    [154, 404],
    [58, 404],
  ],
  useKnob: { x: 62, y: 345, w: 26, h: 25, picture: 2 },
  useWords: [71, 382],
};

// The colours of the window's own lines and words, read on film.
export const DATA_MAP_COLOUR = {
  // the etched boxes: dark along the top and left, light along the bottom and right
  etchDark: '#828ad0',
  etchLight: '#f7f4ff',
  // the words of the option and key boxes
  words: '#797db5',
  // Use As Map's words
  useWords: '#213389',
  // the map's rings
  ringShade: '#8686c8',
  ringLit: '#f0f2ff',
  // the coverage circles and the option's circle
  coverage: '#00ffff',
  circle: '#000000',
};

// The Maps picture that is each palette's key, cut already: the blues (0xa) and the aura's (0x9);
// the reds have none and are cut by the mask, Maps 0x2d (white where it is cut).
export const KEY_PICTURE = { blue: 0xa, aura: 0x9 };

export const KEY_MASK = 0x2d;

// The window's palettes are rows of one Maps picture, 0x21 (32 x 32), as the game builds each one
// by its hash (SIMUI 0x10046c07: the row and how many colours it takes):
//   aura 0xc30e2111 row 0 (32), the reds 0xa30e2116 row 1 (32), the blues 0x630e211a row 2 (32),
//   the land 0x830fa4d9 row 4 (12; the city's landscape picks another, below), power 0xe30e2122
//   row 5 (2), water 0xa30e2125 row 6 (2), the zones 0x830e2128 row 7 (3) and 0xa30e212c row 8 (4).
// So the power map is yellow where powered and a dark blue where not, water a deep blue and a grey,
// the zones the first key's green, blue and gold and the second key's orange, sea green, sky blue
// and brown.
export const PALETTE_PICTURE = 0x21;

const PALETTE_ROWS = {
  aura: [[0, 32]],
  red: [[1, 32]],
  blue: [[2, 32]],
  power: [[5, 2]],
  water: [[6, 2]],
  zones: [
    [7, 3],
    [8, 4],
  ],
};

// The land's row of the picture when the city's landscape names none (SIMUI 0x10046cdf).
const LAND_ROW = 4;

// A colour of a picture's pixel as [r, g, b].
const rgbOf = (p) => [p & 0xff, (p >>> 8) & 0xff, (p >>> 16) & 0xff];

// The palette of a map in the window, as 32 (or 2, or 7) [r, g, b].  `picture(number)` gives a
// Maps picture ({ w, h, px }) or null; without it every colour is a grey.
export function windowPalette(map, picture) {
  const image = picture(PALETTE_PICTURE);
  const out = [];
  for (const [row, count] of PALETTE_ROWS[MAP_PALETTE[map]]) {
    for (let k = 0; k < count; k++) {
      out.push(image ? rgbOf(image.px[row * image.w + k]) : [128, 128, 128]);
    }
  }
  return out;
}

// How many colours each of a map's keys takes, from the top key down (the zones map has two).
export const keySizes = (map) => PALETTE_ROWS[MAP_PALETTE[map]].map(([, count]) => count);

// The land's row for the city's landscape: the second of the two rows its line of
// sc3cityscheme.ini's [LandScapes] names (the fields after the preview picture: 3 and 4 for the
// game's own landscape, 19 and 20, 17 and 18, 21 and 22, 23 and 24 for the other four), the light
// one the window takes (SIMUI 0x10046cf0 asks for it in place of row 4).  `lines` are the
// settings file's lines, `landscape` the city's landscape set (hex, or null for the game's own).
export function landRowOf(lines, landscape, section) {
  const id = landscape ? '0x' + landscape.toLowerCase() : '0';
  for (const [key, value] of section(lines || [], 'LandScapes')) {
    if (key.toLowerCase() === id) {
      const row = +value.split(',')[7];
      return Number.isInteger(row) && row > 0 && row < 32 ? row : LAND_ROW;
    }
  }
  return LAND_ROW;
}

// The window's land under the map's colours: the twelve colours of a row of the palette picture,
// the water first and then the land by height (as region-map.js's regionShade).
export function landColours(picture, row = LAND_ROW) {
  const image = picture(PALETTE_PICTURE);
  const out = [];
  for (let k = 0; k < 12; k++) {
    out.push(image ? rgbOf(image.px[row * image.w + k]) : [128, 128, 128]);
  }
  return out;
}

// The tile of the city under a point of a map `size` across (a square on its point, the view's
// first corner at the top, as the small map), or null.  `rot` is the view's turn.
export function mapTileAt(N, rot, size, mx, my) {
  const reach = N - 1;
  const across = ((mx / (size - 1)) * 2 - 1) * reach;
  const down = (my / (size - 1)) * 2 * reach;
  const u = Math.round((down - across) / 2);
  const w = Math.round((down + across) / 2);
  if (u < 0 || w < 0 || u >= N || w >= N) {
    return null;
  }
  return viewXY(N, (4 - rot) & 3, u, w, false);
}

// Where a tile's middle is on a map `size` across, in its pixels.
export function mapPointOf(N, rot, size, tx, ty) {
  const [u, w] = viewXY(N, rot, tx, ty, false);
  const reach = N - 1;
  const half = (size - 1) / 2;
  return [half + ((w - u) / reach) * half, ((u + w) / (2 * reach)) * (size - 1)];
}

// The pixels of a data map `size` across: RGBA, the land in `land` colours where no cell has a
// colour, the cell's colour of `palette` where it has.  `ground` is { N, landAt, waterAt };
// `cells` is app/data-maps.js's dataCells (or null for the land alone).
export function dataMapPixels(ground, cells, palette, land, rot, size) {
  const N = ground.N;
  const out = new Uint8ClampedArray(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const tile = mapTileAt(N, rot, size, px, py);
      if (!tile) {
        continue;
      }
      const [x, y] = tile;
      const cell = cells ? cells[y * N + x] : -1;
      let colour;
      if (cell >= 0 && palette[cell]) {
        colour = palette[cell];
      } else {
        const v = Math.max(0, Math.min(255, ground.landAt(x, y) - ground.waterAt(x, y)));
        colour = land[ground.landAt(x, y) < ground.waterAt(x, y) ? 0 : regionShade(v)];
      }
      const o = (py * size + px) * 4;
      out[o] = colour[0];
      out[o + 1] = colour[1];
      out[o + 2] = colour[2];
      out[o + 3] = 255;
    }
  }
  return out;
}

// A coverage circle's radius on a map `size` across: a tile's side is the map's width over N
// times the root of two.
export const ringRadius = (N, size, tiles) => (tiles * size) / (N * Math.SQRT2);

// Where a map's button is.
export const mapButtonAt = (map) => {
  const b = DATA_MAP_AT.buttons;
  return [b.x, b.y + b.step * DATA_MAPS.indexOf(map)];
};

// The key's words: where each goes down the colours, the first at their top and the last at
// their foot (the film, and the game's screenshots for three and four), the rest evenly between.
// `at` is [x, top, x, last] (DATA_MAP_AT.keyWords or topKeyWords).
export function keyWordPlaces(count, at = DATA_MAP_AT.keyWords) {
  const [x, top, , bottom] = at;
  const out = [];
  for (let k = 0; k < count; k++) {
    out.push([x, count < 2 ? top : Math.round(top + ((bottom - top) * k) / (count - 1))]);
  }
  return out;
}

// Where the Data Map window opens: the film's place at 1920 x 1080, (40, 34), and the same on any
// other screen (an estimate).
export const dataMapOpensAt = () => [40, 34];

// ----- View City Layers -----
// The window, measured on Longplay #1 part 25 (window at (32, 32) of 1920 x 1080): 296 x 336
// (SIMUI 0x100411cc: the rectangle 32, 32 to 328, 368), no strip; the three headings (0x2904
// Above Ground, 0x2905 Underground, 0x2906 City Layer Views) are buttons of which one is down,
// each on a plate of its own; the six tick boxes of what stands above the ground (0x3e8 on, in
// SYSTEM9), the two radio buttons of the underground (0x7d0, 0x7d1) and the eight of the layers
// (0xbb8 on); the plate along the bottom with Apply (0x2af9) and Default View (0x2af8), the grid
// button (0x2afb) and the tick (0x2afa).
export const LAYERS_AT = {
  w: 296,
  h: 336,
  foot: 76,
  tickAt: [246, 295],
  heads: {
    above: { plate: [4, 39, 141, 34], box: [10, 47, 127, 17], words: 0x26a },
    under: { plate: [4, 185, 141, 34], box: [10, 193, 127, 17], words: 0x280 },
    layers: { plate: [150, 39, 141, 34], box: [156, 47, 127, 17], words: 0x26b },
  },
  ticks: { x: 12, y: 75, step: 18 },
  underRadios: { x: 12, y: 222, step: 16 },
  layerRadios: { x: 157, y: 76, step: 16 },
  apply: [10, 260],
  defaults: [10, 292],
  pillWide: 106,
  grid: { x: 249, y: 260, w: 36, h: 35, picture: 0x45cbc2f3 },
};

// The words of View City Layers.
export const LAYERS_TEXT = {
  title: 0x269,
  apply: 0x26d,
  defaults: 0x26c,
  // transportation, power lines, flora, zoned buildings, other buildings, zones
  ticks: [0x26e, 0x26f, 0x270, 0x271, 0x272, 0x273],
  // subways, water pipes
  under: [0x274, 0x275],
  // aura, crime, density, electric power, flammability, land value, pollution, traffic
  layers: [0x276, 0x277, 0x278, 0x279, 0x27a, 0x27b, 0x27c, 0x27d],
};

// The six tick boxes' switches, in their order.
export const LAYER_TICKS = ['transport', 'power', 'flora', 'zoned', 'other', 'zones'];

// The heading buttons' look, read on film: a dark line round a face, two light lines above and to
// the left of it, a shadow below and to the right; the button that is down is a pixel lower and
// has a white face and a lighter shadow.
export const HEAD_COLOUR = {
  line: '#35376b',
  light: '#dae4ff',
  face: '#d7daff',
  faceDown: '#f9fcfc',
  shadow: ['#949bc1', '#666d92', '#162145', '#2c375b', '#515a9f', '#6f78bd'],
  shadowDown: ['#d7d7f4', '#a9a9c6', '#acb6f2', '#9ea8e4'],
};
