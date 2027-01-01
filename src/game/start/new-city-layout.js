// The game's New City Options window and its Terrain Edit screen as data and rules, with no page in
// them, so the checks read them in Node: where every part goes (measured on longplay #1's film),
// which of the game's words and pictures each is, the choices the window offers, and how the Pick
// Features picture's edges and middle turn into the generator's switches as the view is turned.
// new-city-window.js and terrain-edit.js build the screens from these; docs/ui/NEW-CITY-NOTES.md
// says what was measured and what is estimated.
import { viewXY } from '../../render/rotation.js';
import {
  COAST_I0,
  COAST_IMAX,
  COAST_J0,
  COAST_JMAX,
  LAKE,
  MOUNTAIN,
  RIVER_ACROSS_I,
  RIVER_ACROSS_J,
} from '../../city/terrain-generator.js';

// The window's words: SC3StringsWindow, and the chooser's in SEStringsUI.
export const NEW_TABLE = 'sc3stringswindow';

export const NEW_TEXT = {
  title: 0x228,
  // the title of the same window as City Options
  cityOptions: 0x21c,
  // its titles after a starter town or a real city's terrain is picked (the window's modes 2 and
  // 3; an estimate: no code was seen naming these texts, which say what the modes are)
  starterOptions: 0x2d9,
  terrainOptions: 0x2da,
  cityName: 0x229,
  mayorName: 0x22a,
  difficulty: 0x22b,
  easy: 0x22c,
  medium: 0x22d,
  hard: 0x22e,
  startDate: 0x22f,
  years: [0x230, 0x231, 0x232],
  citySize: 0x233,
  sizes: [0x2ce, 0x234, 0x2d3, 0x235],
  disasters: 0x21d,
  autoBudget: 0x21e,
  newCity: 0x282,
  mayor: 0x281,
  loading: 0x2dc,
};

export const SCHEME_TABLE = 'sestringsui';

export const SCHEME_TEXT = {
  landscape: 0x28,
  trees: 0x29,
  buildings: 0x2a,
  userMade: 0x2b,
  select: 0x2f,
  // City Options only: the label over the city's description
  description: 0x2e,
};

// The window as measured (in its own pixels): 639 by 368, in the middle of the screen, with no
// strip down its left; its own plates instead (a strip on the left, one beside the choosers, one
// along the bottom for the tick).  Each label is [x, y]; each field [x, y, w, h]; each radio
// button and tick box [x, y] of its box.
export const NEW_AT = {
  w: 639,
  h: 368,
  foot: 34,
  plates: [
    [4, 39, 10, 287],
    [218, 39, 10, 287],
  ],
  cityName: [17, 38],
  cityField: [23, 54, 190, 20],
  mayorName: [17, 76],
  mayorField: [23, 92, 190, 20],
  difficulty: [17, 116],
  levels: [
    [23, 135],
    [23, 153],
    [23, 171],
  ],
  startDate: [17, 188],
  years: [
    [23, 207],
    [23, 225],
    [23, 243],
  ],
  citySize: [102, 188],
  sizes: [
    [108, 207],
    [108, 225],
    [108, 243],
    [108, 261],
  ],
  // beyond the game (app/extensions.js 'bigmaps'): a fifth size under the game's four, and under
  // it, beside the two tick boxes, the slider that picks how large (its x, y and width)
  huge: [108, 279],
  hugeSlider: [111, 294, 100],
  // City Options only: the box of the city's description, in place of the difficulty's choices
  // and 16 under its label, as a name's field is under its own (SIMUI 0x1005b287: 190 by 144)
  description: [23, 132, 190, 144],
  disasters: [17, 296],
  autoBudget: [17, 313],
  landscape: [233, 46],
  trees: [233, 108],
  buildings: [233, 191],
  userMade: [305, 293],
  selectPlate: [434, 282, 78, 34],
  select: [437, 284],
  ok: [589, 331],
  // the picture of the city to be: its ground's top left corner, and the point the ground, the
  // trees and the building are placed from (each picture's own anchor is put on its point)
  preview: { x: 444, y: 92, w: 191, h: 184 },
  place: [540, 184],
  treePoints: [
    [102, 2],
    [1, 22],
  ],
  building: [-5, 10],
  // the point of each picture put on its point.  The ground's and the buildings' are those
  // GAME_UI.DAT keeps beside them; the trees' are the third tree set's (96, 96), which fits the
  // film, for every set: the five sets keep different numbers there (72 to 26) though their
  // pictures stand on the same spot, so those numbers are not used (an estimate)
  anchors: { landscape: [96, 92], trees: [96, 96], building: [65, 49] },
};

// The three choosers of the right side (85535958, CitySchemeUI): each choice's picture, four
// states side by side (disabled, plain, chosen, under the pointer), the add-on set it picks (its
// id as the game's city files keep it; 0 for the game's own) and the picture of it in the
// preview (a group of GAME_UI.DAT).  In the order of the game's list of schemes.
export const SCHEME_FILE = 0x85535958;

export const SCHEMES = {
  landscape: {
    x: 248,
    y: 63,
    step: 43,
    w: 43,
    h: 29,
    pictures: [0x1003, 0x1002, 0x1001, 0x1004, 0x1005],
    sets: [0, 0xc55a6d62, 0xc55a6d84, 0x655b8076, 0xe55b8055],
    preview: [0x3fc40000, 0x3fc30000, 0x3fc20000, 0x3fc10000, 0x3fc00000],
  },
  trees: {
    x: 248,
    y: 121,
    step: 39,
    w: 39,
    h: 45,
    pictures: [0x2003, 0x2002, 0x2001, 0x2005, 0x2004],
    sets: [0, 0xc55a6d62, 0xc55a6d84, 0x79ef435a, 0x39edf62b],
    preview: [0x3fbe0000, 0x3fbc0000, 0x3fbb0000, 0x3fc70000, 0x3fc60000],
  },
  buildings: {
    x: 249,
    y: 205,
    step: 49,
    w: 47,
    h: 44,
    pictures: [0x3001, 0x3002, 0x3003],
    sets: [0, 0xe523f3fb, 0x6523f3d5],
    preview: [0x3fbf0000, 0x3fbd0000, 0x3fba0000],
  },
};

// What the window shows when it opens: the game's own names, "New City" and the mayor "Defacto"
// (SIMUI 0x1005bcb8); easy, 1900, the largest map, disasters and the automatic budget on, the
// game's own sets (an estimate: the film shows the player's own choices).
export const NEW_DEFAULTS = {
  difficulty: 1,
  year: 1900,
  size: 256,
  disasters: true,
  autoBudget: true,
  landscape: 0,
  trees: 0,
  buildings: 0,
};

// The longest name the window takes (the card keeps a city's name in at most 0x7f letters).
export const NAME_MOST = 0x7f;

// The words of the fifth size's radio button, beyond the game: our own, with the tiles along a
// side the slider has picked.
export const hugeWords = (size) => 'Huge (' + size + ')';

// The words of a difficulty's radio button: the game's "%s" filled with the money.
export const levelWords = (text, money) => String(text || '').replace('%s', money);

// The hex ids the city file keeps for the chosen sets ({ building, flora, landscape }), null for
// the game's own.
export function chosenSets(choice) {
  const id = (scheme, index) => {
    const set = SCHEMES[scheme].sets[index] || 0;
    return set ? set.toString(16) : null;
  };
  return {
    building: id('buildings', choice.buildings),
    flora: id('trees', choice.trees),
    landscape: id('landscape', choice.landscape),
  };
}

// ----- Terrain Edit -----

// The panel's pictures (22DEC90F, TerrEdit) and where each goes on the panel, measured on film:
// the panel itself (172 by 480, at the right edge of the screen, in the middle of its height),
// the Pick Features picture (one for each of its middles) with its four coasts and their
// outlines under the pointer, the zoom and turn buttons, the compass, the three sliders, the two
// long buttons and the six tools.
export const TERRAIN_FILE = 0x22dec90f;

export const TERRAIN_AT = {
  w: 172,
  h: 480,
  panel: 2,
  title: [8, 8],
  pickFeatures: 37,
  adjust: 137,
  features: { x: 29, y: 54, w: 124, h: 62, hit: 0x12 },
  // the middle's pictures in the order a click goes through them (an estimate: the film shows the
  // lake and one river), and the switches of each
  middles: [
    { picture: 1, features: 0 },
    { picture: 4, features: LAKE },
    { picture: 6, features: RIVER_ACROSS_J },
    { picture: 7, features: RIVER_ACROSS_I },
    { picture: 0x11, features: MOUNTAIN },
  ],
  middleOutline: { picture: 8, x: 47, y: 63 },
  // the four edges of the picture: where its coast and its outline go, and its colour on the
  // picture that says which part is where (0x12)
  edges: [
    { side: 'topLeft', coast: 0xf, outline: 0xb, x: 29, y: 54, colour: [255, 0, 0] },
    { side: 'topRight', coast: 0xd, outline: 0x9, x: 91, y: 54, colour: [255, 255, 0] },
    { side: 'bottomRight', coast: 0xe, outline: 0xa, x: 91, y: 85, colour: [0, 255, 0] },
    { side: 'bottomLeft', coast: 0x10, outline: 0xc, x: 29, y: 85, colour: [0, 255, 255] },
  ],
  // small buttons of four states 20 wide: [picture, x, y, w, h, tip].  The tip is a number of
  // SC3StringsGUI: the panel's builder (SIMUI.DLL 0x1005fd80) gives each of its ten small buttons
  // one (0x100604e6, table 0x225872fe): "Zoom In", "Zoom Out", and for the turns "Rotate
  // Clockwise" (0x92) on the left one and "Rotate Counter Clockwise" (0x93) on the right one.
  zoomIn: [0x13, 22, 96, 20, 24, 0xa],
  zoomOut: [0x14, 143, 96, 20, 23, 0xb],
  turnLeft: [0x15, 41, 107, 20, 23, 0x92],
  turnRight: [0x16, 124, 107, 20, 23, 0x93],
  // the compass by the view's turn (0x1d to 0x20: north, south, east, west; which turn shows
  // which is an estimate)
  compass: { x: 20, y: 48, pictures: [0x1d, 0x20, 0x1e, 0x1f] },
  sliders: { xs: [56, 89, 122], top: 179, bottom: 241, w: 20 },
  regenerate: { picture: 3, x: 16, y: 274, w: 154, h: 55, text: 0x254 },
  accept: { picture: 5, x: 16, y: 422, w: 154, h: 55, text: 0x2cd },
  // the six tools, 41 by 40: [picture, x, y, the tool's command, its tip in SC3StringsGUI:
  // "Lower Terrain", "Raise Terrain", "Level Terrain", "Plant Trees", "Create Surface Water",
  // "Demolish" (the builder, as above)]
  tools: [
    [0x17, 28, 342, 0xc25ad94f, 0x18],
    [0x18, 71, 342, 0x825ad7f6, 0x19],
    [0x19, 114, 342, 0x825ad954, 0x1a],
    [0x1b, 28, 382, 0x4253ec3f, 0x16],
    [0x1a, 71, 382, 0x02e763c1, 0x17],
    [0x1c, 114, 382, 0xe3166801, 0x1b],
  ],
};

// The Terrain Edit screen's words.
export const TERRAIN_TEXT = { title: 0x2ca, pickFeatures: 0x2cb, adjust: 0x2cc };

// The generator's coast switch along each edge of the map, by the map's own edges: x = 0, y = 0,
// x = N and y = N (a corner (i, j) of the generator is the map's x = N - i, y = j).
const MAP_EDGE_COAST = { x0: COAST_IMAX, y0: COAST_J0, xN: COAST_I0, yN: COAST_JMAX };

// Which edge of the map is on a side of the screen with the view turned `rot` (0 to 3).
function mapEdgeOn(side, rot, N = 256) {
  const middle = N >> 1;
  const edges = { x0: [0, middle], y0: [middle, 0], xN: [N - 1, middle], yN: [middle, N - 1] };
  for (const [edge, [x, y]] of Object.entries(edges)) {
    const [u, v] = viewXY(N, rot, x, y, false);
    // on the screen the view's u = 0 is the top right side, v = 0 the top left, the last u the
    // bottom left and the last v the bottom right
    const on =
      v === 0 ? 'topLeft' : u === 0 ? 'topRight' : v === N - 1 ? 'bottomRight' : 'bottomLeft';
    if (on === side) {
      return edge;
    }
  }
  return null;
}

// The generator's coast switch for a side of the Pick Features picture with the view turned.
export const coastOn = (side, rot) => MAP_EDGE_COAST[mapEdgeOn(side, rot)];

// The generator's switches for the picture as it stands: { coasts: { side: true }, middle } with
// the view turned `rot`.  `start` is the switches of the first terrain, used while the middle has
// not been clicked (the game's first terrain has a lake and a river: SIMUI 0x1005eb40).
export function featuresOf(pick, rot, start = null) {
  let features = pick.middle === null && start !== null ? start : 0;
  if (pick.middle !== null) {
    features = TERRAIN_AT.middles[pick.middle].features;
    // a river across the screen keeps its way across the screen as the view is turned
    if (rot & 1 && features & (RIVER_ACROSS_I | RIVER_ACROSS_J)) {
      features ^= RIVER_ACROSS_I | RIVER_ACROSS_J;
    }
  }
  for (const edge of TERRAIN_AT.edges) {
    if (pick.coasts[edge.side]) {
      features |= coastOn(edge.side, rot);
    }
  }
  return features;
}

// A slider's knob's top for a value of 0 to 255 (the top is the most: an estimate), and back.
export function knobTop(value) {
  const { top, bottom } = TERRAIN_AT.sliders;
  return Math.round(bottom - (Math.max(0, Math.min(255, value)) / 255) * (bottom - top));
}

export function knobValue(top) {
  const s = TERRAIN_AT.sliders;
  return Math.round(
    ((s.bottom - Math.max(s.top, Math.min(s.bottom, top))) / (s.bottom - s.top)) * 255,
  );
}
