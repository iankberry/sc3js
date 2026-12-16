// The game's data maps: for each of the ten maps of View Data and each tile of the city, which
// colour of the map's table the tile has, or none.  Shared by the Data Map window, the small map
// when a data map is used as the map, and the city view's City Layer Views (game/), so the three
// always agree.  docs/ui/DATA-MAPS-NOTES.md says what was read in the game and what is an estimate.
//
// The game draws a map from layers (SIMUI 0x10044257 and the panels after it): each layer is asked
// for a colour cell by cell (SIMUTIL 0x1001cd0f), answers with an index into a palette of the
// panel's, or with nothing.  The rules below are those answers, read in each layer's code:
//   aura         SIMMISC 0x10004f40  32 x (127 - aura) / 256, where the layer's mask allows
//   crime        SIMSERV 0x10009abf  32 x crime / 256, nothing at 0
//   density      SIMRCI 0x10030b90   32 x (160 - density) / 160, density held at 160, nothing at 0
//   flammability SIMSERV 0x1000d739  32 x flammability / 256, nothing at 0
//   land value   SIMRCI 0x100200eb   32 x (255 - value) / 256, where the layer's mask allows
//   pollution    SIMECO 0x1000e3a3   31 x air / 27,000 (water / 32,000, garbage / 16,000), nothing
//                                    at 0
//   traffic      SimTransit 0x1000c831  on a road or a railway: 32 x traffic / 231
//   zones        SIMRCI 0x10036169   by the tile's zone, a colour of the table at 0x10058104
// Power and water have palettes of two colours; their layers were not read.  Zones has two
// palettes, three colours and four (0x830e2128, 0xa30e212c), and two keys (SIMUI 0x10048473).
import { kindOfZone } from '../sim/rules.js';
import { FIRE, POLICE } from '../sim/services/services.js';

// The ten maps in the order of the buttons down the Data Map window (the film).
export const DATA_MAPS = [
  'aura',
  'crime',
  'density',
  'power',
  'fire',
  'value',
  'pollution',
  'traffic',
  'water',
  'zones',
];

// The eight maps the city view can show (the View City Layers window's list, in its order).
export const CITY_LAYERS = [
  'aura',
  'crime',
  'density',
  'power',
  'fire',
  'value',
  'pollution',
  'traffic',
];

// The pollution map's three kinds (its radio buttons): the air, the water, garbage.
export const POLLUTION_KINDS = ['air', 'water', 'garbage'];

// The most of each kind of pollution the map shows (SIMECO 0x1002025c, 0x10020260, 0x10020264).
const POLLUTION_MOST = { air: 27000, water: 32000, garbage: 16000 };

// Which of the three palettes a map takes: the reds (0xa30e2116), the blues (0x630e211a) or the
// aura's (0xc30e2111); power and water have two colours of their own and zones seven in two keys.
export const MAP_PALETTE = {
  aura: 'aura',
  crime: 'red',
  density: 'blue',
  power: 'power',
  fire: 'red',
  value: 'blue',
  pollution: 'red',
  traffic: 'red',
  water: 'water',
  zones: 'zones',
};

// The zone kinds of the zones map, in the order of its two palettes and keys (SIMUI 0x10048473):
// residential, commercial, industrial (the first key, SC3StringsWindow 0x139 to 0x13b), then the
// government's, seaports, airports and the landfill (the second, 0x13c, 0x2d5 to 0x2d7).
export const ZONE_KINDS = ['r', 'c', 'i', 'g', 'seaport', 'airport', 'landfill'];

// The zones map's kind of each zone code.  The layer (SIMRCI 0x10036169) answers a zone from 1 to
// 22 with a colour of its table (0x10058104, Windows' blue-green-red order): greens for 1 to 4,
// blues for 5 to 8, yellows for 9 to 12, sky blue for 14 (the airport), sea green for 15 (the
// seaport), brown for 17 (the landfill), orange for 22 (the government's buildings), each the hue
// of one colour of the window's palettes; 13, 16 and 18 to 21 have white, which is none of them,
// and are left uncoloured (no bundled city has them).  Zone 0 has no colour.
const ZONE_KIND_OF = new Map([
  [1, 'r'],
  [2, 'r'],
  [3, 'r'],
  [4, 'r'],
  [5, 'c'],
  [6, 'c'],
  [7, 'c'],
  [8, 'c'],
  [9, 'i'],
  [10, 'i'],
  [11, 'i'],
  [12, 'i'],
  [14, 'airport'],
  [15, 'seaport'],
  [17, 'landfill'],
  [22, 'g'],
]);

// The zones map's colour index of a zone code, or -1.
export const zoneCell = (zone) =>
  ZONE_KIND_OF.has(zone) ? ZONE_KINDS.indexOf(ZONE_KIND_OF.get(zone)) : -1;

const PALETTE_SIZE = 32;

const inside = (i) => (i < 0 ? 0 : i > PALETTE_SIZE - 1 ? PALETTE_SIZE - 1 : i);

// A tile that the game's masked layers colour (aura, land value): one that is zoned or built on.
// The mask the layers ask was not read; this is an estimate that matches the film's city view,
// where only lots carry a colour.
function lot(city, editor, x, y) {
  return city.zoneAt(x, y) !== 0 || !!(editor && editor.buildingAt(x, y));
}

// The roads and railways of the city, as a set of tile keys, for the traffic map.
function tracks(city, editor) {
  const out = new Map();
  if (!editor) {
    return out;
  }
  for (const piece of city.nets[0] || []) {
    const kinds = editor.kindsOf(piece.id);
    if (kinds.includes('road') || kinds.includes('rail')) {
      out.set(piece.y * city.N + piece.x, 0);
    } else if (!kinds.includes('power')) {
      // the highway's own plane of traffic
      out.set(piece.y * city.N + piece.x, 1);
    }
  }
  return out;
}

// Whether a tile needs power or water to be counted on the power and water maps: a zone, a
// building, or (for power) a power line.
function needs(city, editor, x, y) {
  return lot(city, editor, x, y);
}

// The map's cells: an Int8Array over the city's tiles (y * N + x) with the palette index of each
// tile, or -1 where the map has nothing.  `option` is the pollution map's kind.  Null where the
// simulation is not running.
export function dataCells(sim, map, option = 'air') {
  if (!sim || !sim.ready) {
    return null;
  }
  const city = sim.city;
  const editor = sim.editor;
  const N = city.N;
  const out = new Int8Array(N * N).fill(-1);
  const each = (cell) => {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const v = cell(x, y);
        if (v >= 0) {
          out[y * N + x] = v;
        }
      }
    }
  };
  switch (map) {
    case 'aura':
      each((x, y) =>
        lot(city, editor, x, y)
          ? inside(Math.trunc((PALETTE_SIZE * (127 - sim.auraAt(x, y))) / 256))
          : -1,
      );
      break;
    case 'crime':
      each((x, y) => {
        const v = sim.crimeAt(x, y);
        return v > 0 ? inside((PALETTE_SIZE * v) >> 8) : -1;
      });
      break;
    case 'density': {
      each((x, y) => {
        const v = Math.min(160, sim.density(x, y));
        return v > 0 ? inside(Math.trunc((PALETTE_SIZE * (160 - v)) / 160)) : -1;
      });
      break;
    }
    case 'fire':
      each((x, y) => {
        const thing = sim.burnable(x, y);
        const v = thing ? Math.min(255, Math.round(sim.flammabilityOf(thing))) : 0;
        return v > 0 ? inside((PALETTE_SIZE * v) >> 8) : -1;
      });
      break;
    case 'value':
      each((x, y) => {
        if (!lot(city, editor, x, y)) {
          return -1;
        }
        const v = Math.min(255, sim.landValue(kindOfZone(city.zoneAt(x, y)) || 'r', x, y));
        return inside(Math.trunc((PALETTE_SIZE * (255 - v)) / 256));
      });
      break;
    case 'pollution': {
      const most = POLLUTION_MOST[option] || POLLUTION_MOST.air;
      const read =
        option === 'water'
          ? (x, y) => sim.foulAt(x, y)
          : option === 'garbage'
            ? (x, y) => sim.lyingAt(x, y)
            : (x, y) => sim.airAt(x, y);
      each((x, y) => {
        const v = Math.min(most, read(x, y));
        return v > 0 ? inside(Math.trunc(((PALETTE_SIZE - 1) * v) / most)) : -1;
      });
      break;
    }
    case 'traffic': {
      const lines = tracks(city, editor);
      for (const [k, plane] of lines) {
        const v = sim.trafficAt(k % N, (k / N) | 0, plane);
        out[k] = inside(Math.trunc((PALETTE_SIZE * v) / 231));
      }
      break;
    }
    case 'power': {
      // 0 powered, 1 not
      const powered = sim.powered;
      each((x, y) =>
        needs(city, editor, x, y) && city.zoneAt(x, y) !== 17 ? (powered[y * N + x] ? 0 : 1) : -1,
      );
      if (editor) {
        for (const piece of city.nets[0] || []) {
          if (editor.kindsOf(piece.id).includes('power')) {
            out[piece.y * N + piece.x] = powered[piece.y * N + piece.x] ? 0 : 1;
          }
        }
      }
      break;
    }
    case 'water': {
      // 0 watered, 1 not
      const watered = sim.watered;
      each((x, y) =>
        needs(city, editor, x, y) && city.zoneAt(x, y) !== 17
          ? watered[y * N + x] === 1
            ? 0
            : 1
          : -1,
      );
      break;
    }
    case 'zones':
      // by the zone's code: ZONE_KINDS's index
      each((x, y) => zoneCell(city.zoneAt(x, y)));
      break;
    default:
      return null;
  }
  return out;
}

// The police or fire stations of the city with what each reaches: [{ x, y, w, d, radius }], the
// circles of the crime and flammability maps' Coverage.  The game draws a station as a dot in a
// circle (the manual, p. 66).
export function stationRings(sim, map) {
  const fam = map === 'crime' ? POLICE : map === 'fire' ? FIRE : 0;
  if (!fam || !sim || !sim.ready || !sim.serviceSettings.ok) {
    return [];
  }
  const out = [];
  for (const [building, figures] of sim.services().stations) {
    if (building.fam === fam) {
      out.push({
        x: building.x,
        y: building.y,
        w: building.w || 1,
        d: building.d || 1,
        radius: figures.radius,
      });
    }
  }
  return out;
}

// ----- the city view's colours (City Layer Views) -----
// The city view takes a data map's colours from the game's own tables, DATA1PAL (the blues),
// DATA2PAL (the reds) and DATA3PAL (the aura's) in Apps/Res/Dirt/PALETTE: the film's crime view
// (Longplay #3 part 30, 2:28 on) shows exactly DATA2PAL's eleven colours, its grey (197, 197, 197)
// on lots with the least.  Each file is 32 rows; the row a palette index takes is the index for
// the blues (whose darkest row, the first, stands for the most: SIMRCI gives the most density and
// land value index 0) and the index counted from the bottom for the reds and the aura's.
const CITY_FILE = { red: 'data2pal', blue: 'data1pal', aura: 'data3pal' };

// The grey every table ends in: a lot the map gives no colour keeps it (the film), and an
// unpowered or unwatered lot has it (the manual, p. 42: "White is not powered").
export const DATA_GREY = [197, 197, 197];

// The colour of a palette index in the city view, as [r, g, b], or null.
export function cityColour(assets, map, index) {
  const kind = MAP_PALETTE[map];
  if (index < 0) {
    return null;
  }
  if (kind === 'power' || kind === 'water') {
    // powered or watered: the brightest of the blues (an estimate: these two layers were not read)
    return index === 0 ? rowOf(assets, 'blue', 14) || [44, 128, 255] : DATA_GREY;
  }
  const file = CITY_FILE[kind];
  if (!file) {
    return null;
  }
  return rowOf(assets, kind, kind === 'blue' ? index : PALETTE_SIZE - 1 - index);
}

// A row of one of the three tables, at its middle column, or null where the file is missing.
function rowOf(assets, kind, row) {
  const bitmap = assets && assets.palettes && assets.palettes[CITY_FILE[kind]];
  if (!bitmap || !bitmap.h) {
    return null;
  }
  const y = inside(Math.round((row * (bitmap.h - 1)) / (PALETTE_SIZE - 1)));
  const at = (y * bitmap.w + (bitmap.w >> 1)) * 3;
  return [bitmap.rgb[at], bitmap.rgb[at + 1], bitmap.rgb[at + 2]];
}

// The city view's wash for a layer: a packed colour for each map tile (y * N + x), 0 where the
// tile keeps its own ground.  The game colours the lots (the zones, the film) and, for traffic,
// the roads and railways; a lot the layer gives nothing keeps the tables' grey.  `pack` turns
// [r, g, b] into the scene's pixel.
export function cityWash(sim, assets, map, pack, option = 'air') {
  const cells = dataCells(sim, map, option);
  if (!cells) {
    return null;
  }
  const city = sim.city;
  const N = city.N;
  const out = new Uint32Array(N * N);
  const table = [];
  for (let i = 0; i < PALETTE_SIZE; i++) {
    const c = cityColour(assets, map, i);
    table.push(c ? pack(c[0], c[1], c[2]) : 0);
  }
  const grey = pack(...DATA_GREY);
  if (map === 'traffic') {
    for (let k = 0; k < N * N; k++) {
      if (cells[k] >= 0) {
        out[k] = table[cells[k]] || grey;
      }
    }
    return out;
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (city.zoneAt(x, y)) {
        const k = y * N + x;
        out[k] = cells[k] >= 0 ? table[cells[k]] || grey : grey;
      }
    }
  }
  return out;
}

// Whether a building is one of the zones' own (the View City Layers window's Zoned Buildings,
// "residential, commercial, industrial, airport, seaport" in the manual, p. 41): one that stands
// on a zone other than a landfill.
export function zonedBuilding(city, building) {
  const z = city.zoneAt(building.x, building.y);
  return z > 0 && z !== 17;
}
