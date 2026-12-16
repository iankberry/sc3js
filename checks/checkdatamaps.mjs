// The data maps without a browser (app/data-maps.js, game/data/data-map-layout.js;
// docs/ui/DATA-MAPS-NOTES.md).
//  1. The cells of each of the ten maps on Berlin after a month: one per tile, each an index of
//     the map's palette or none; every map's rule as read in the game, tile by tile (crime and
//     flammability 32 x v / 256 and nothing at 0, density 32 x (160 - v) / 160 held at 160, aura
//     and land value on lots only, the three pollutions over 27,000 / 32,000 / 16,000, traffic on
//     roads and railways only, zones by the zone's code).
//  2. The window's palettes: rows of Maps 0x21 as the game builds them (aura 0, the reds 1, the
//     blues 2, power 5, water 6, zones 7 and 8, the land 4 or the landscape's light row), and the
//     game's own colours where its pictures are at hand.
//  3. The city view's wash: only the zones' tiles for every map but traffic, which colours the
//     roads and railways alone; a lot the map gives nothing has the grey (197, 197, 197) every
//     table ends in; the reds' least is that grey, the blues' most their darkest.
//  4. A point of the map and its tile agree both ways at every turn of the view.
//  5. The layouts: every control inside its window, the map buttons down the strip without
//     overlapping, the headings in their plates, the radio buttons and tick boxes in rows.
//  6. Every word of both windows is the game's own, by its number; each map's title ends in
//     the table's own " Data Map".
// usage: node checks/checkdatamaps.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CITY_LAYERS,
  DATA_GREY,
  DATA_MAPS,
  MAP_PALETTE,
  cityColour,
  cityWash,
  dataCells,
  stationRings,
} from '../src/app/data-maps.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { parseTextTable } from '../src/formats/text-table.js';
import {
  DATA_MAP_AT,
  DATA_MAP_TEXT,
  DATA_MAP_WORDS,
  LAYERS_AT,
  LAYERS_TEXT,
  LAYER_TICKS,
  mapButtonAt,
  mapPointOf,
  PALETTE_PICTURE,
  keySizes,
  landColours,
  landRowOf,
  mapTileAt,
  windowPalette,
} from '../src/game/data/data-map-layout.js';
import { wholeSection } from '../src/formats/settings.js';
import { UI_FILE, UiArt } from '../src/gameui/art.js';
import { kindOfZone } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);

// ----- 1. the cells -----
const assets = loadAssets(root);
const cityFile = (word) => {
  const found = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) {
        walk(p);
      } else if (f.name.startsWith(word) && /\.sc3$/i.test(f.name)) {
        found.push(p);
      }
    }
  };
  walk(path.join(root, 'Cities'));
  return found[0];
};
const city = new City(new Uint8Array(fs.readFileSync(cityFile('Berlin'))));
assets.use(city.sets);
const editor = new Editor(city, assets);
const sim = new Sim(city, editor, { invented: true, seed: 3 });
for (let n = 0; n < 400 && !sim.step().month; n++) {
  // a month, so every layer has had its pass
}
const N = city.N;
const SIZE = { power: 2, water: 2, zones: 7 };
const cells = {};
for (const map of DATA_MAPS) {
  cells[map] = dataCells(sim, map);
  const most = SIZE[map] || 32;
  const all = cells[map];
  let bad = -1;
  for (let k = 0; all && k < all.length; k++) {
    if (all[k] < -1 || all[k] >= most) {
      bad = k;
      break;
    }
  }
  const coloured = all ? all.reduce((n, v) => n + (v >= 0 ? 1 : 0), 0) : 0;
  check(
    all && all.length === N * N && bad < 0 && coloured > 0,
    `${map}: a cell for every tile, each one of its ${most} colours or none, some coloured`,
    { length: all && all.length, bad, coloured },
  );
}
const lot = (x, y) => city.zoneAt(x, y) !== 0 || !!editor.buildingAt(x, y);
const every = (rule) => {
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const why = rule(x, y);
      if (why !== true) {
        return { x, y, why };
      }
    }
  }
  return true;
};
const ruleOf = {
  crime: (x, y) => {
    const v = sim.crimeAt(x, y);
    return v > 0 ? Math.min(31, (32 * v) >> 8) : -1;
  },
  fire: (x, y) => {
    const thing = sim.burnable(x, y);
    const v = thing ? Math.min(255, Math.round(sim.flammabilityOf(thing))) : 0;
    return v > 0 ? Math.min(31, (32 * v) >> 8) : -1;
  },
  density: (x, y) => {
    const v = Math.min(160, sim.density(x, y));
    return v > 0 ? Math.min(31, Math.trunc((32 * (160 - v)) / 160)) : -1;
  },
  aura: (x, y) =>
    lot(x, y) ? Math.max(0, Math.min(31, Math.trunc((32 * (127 - sim.auraAt(x, y))) / 256))) : -1,
  value: (x, y) =>
    lot(x, y)
      ? Math.max(
          0,
          Math.min(
            31,
            Math.trunc(
              (32 *
                (255 - Math.min(255, sim.landValue(kindOfZone(city.zoneAt(x, y)) || 'r', x, y)))) /
                256,
            ),
          ),
        )
      : -1,
  // the zone's code by SIMRCI's table: 1-4, 5-8, 9-12 the first key's three; 22 government,
  // 15 seaport, 14 airport, 17 landfill the second's four; no other code coloured
  zones: (x, y) => {
    const z = city.zoneAt(x, y);
    const at = [-1, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, -1, 5, 4, -1, 6, -1, -1, -1, -1, 3][z];
    return at === undefined ? -1 : at;
  },
};
for (const [map, rule] of Object.entries(ruleOf)) {
  const got = every((x, y) => {
    const want = rule(x, y);
    return cells[map][y * N + x] === want || [cells[map][y * N + x], want];
  });
  check(got === true, `${map}: every tile by the game's rule`, got);
}
for (const [kind, most, read] of [
  ['air', 27000, (x, y) => sim.airAt(x, y)],
  ['water', 32000, (x, y) => sim.foulAt(x, y)],
  ['garbage', 16000, (x, y) => sim.lyingAt(x, y)],
]) {
  const all = dataCells(sim, 'pollution', kind);
  const got = every((x, y) => {
    const v = Math.min(most, read(x, y));
    const want = v > 0 ? Math.min(31, Math.trunc((31 * v) / most)) : -1;
    return all[y * N + x] === want || [all[y * N + x], want, v];
  });
  check(got === true, `pollution, ${kind}: 31 x v / ${most}, nothing at 0`, got);
}
{
  const onTrack = new Set();
  for (const piece of city.nets[0] || []) {
    const kinds = editor.kindsOf(piece.id);
    // a power line crossing a road is the road's
    if (kinds.includes('road') || kinds.includes('rail') || !kinds.includes('power')) {
      onTrack.add(piece.y * N + piece.x);
    }
  }
  const all = cells.traffic;
  let off = 0;
  for (let k = 0; k < all.length; k++) {
    if (all[k] >= 0 !== onTrack.has(k)) {
      off++;
    }
  }
  check(
    off === 0 && onTrack.size > 0,
    'traffic: a colour on every road, railway and highway tile, nowhere else',
    {
      off,
      tracks: onTrack.size,
    },
  );
}
check(
  stationRings(sim, 'crime').length > 0 &&
    stationRings(sim, 'fire').length > 0 &&
    stationRings(sim, 'aura').length === 0 &&
    stationRings(sim, 'crime').every((ring) => ring.radius > 0),
  'the police and fire stations with their reach, for the coverage circles',
  [stationRings(sim, 'crime').length, stationRings(sim, 'fire').length],
);

// ----- 2. the window's palettes -----
{
  // a palette picture whose pixel (x, y) is (y, x, 0): each colour says its row and column
  const fake = (number) => {
    if (number !== PALETTE_PICTURE) {
      return null;
    }
    const px = new Uint32Array(32 * 32);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        px[y * 32 + x] = (0xff000000 | (x << 8) | y) >>> 0;
      }
    }
    return { w: 32, h: 32, px };
  };
  const rowOf = (palette, row, count) =>
    palette.length === count && palette.every((c, k) => c.join() === [row, k, 0].join());
  check(
    rowOf(windowPalette('aura', fake), 0, 32) &&
      ['crime', 'fire', 'pollution', 'traffic'].every((m) =>
        rowOf(windowPalette(m, fake), 1, 32),
      ) &&
      ['density', 'value'].every((m) => rowOf(windowPalette(m, fake), 2, 32)) &&
      rowOf(windowPalette('power', fake), 5, 2) &&
      rowOf(windowPalette('water', fake), 6, 2),
    'the palettes are rows of Maps 0x21 as the game builds them: aura 0, the reds 1, the blues 2, power 5, water 6',
  );
  const zones = windowPalette('zones', fake);
  check(
    zones.length === 7 &&
      rowOf(zones.slice(0, 3), 7, 3) &&
      rowOf(zones.slice(3), 8, 4) &&
      keySizes('zones').join() === '3,4' &&
      keySizes('crime').join() === '32' &&
      DATA_MAP_TEXT.zones.key.length === 7,
    'zones: three colours of row 7 and four of row 8, in two keys of three and four words',
    zones,
  );
  check(
    rowOf(landColours(fake), 4, 12) && rowOf(landColours(fake, 24), 24, 12),
    'the land: twelve colours of row 4, or of the landscape’s row',
  );
  const ini = assets.ini.get('sc3cityscheme.ini');
  const rows = [null, 'c55a6d62', 'c55a6d84', '655b8076', 'e55b8055'].map((id) =>
    landRowOf(ini, id, wholeSection),
  );
  check(
    rows.join() === '4,20,18,22,24' && landRowOf(null, null, wholeSection) === 4,
    'the land’s row by the landscape: the light one of its two in sc3cityscheme.ini',
    rows,
  );
  // the real picture, where the game's pictures are at hand
  const art = new UiArt();
  const shared = path.join(root, 'Apps/Res/UI/Shared');
  if (fs.existsSync(shared)) {
    for (const name of fs.readdirSync(shared)) {
      const file = 'game/Apps/Res/UI/Shared/' + name;
      if (UiArt.wants(file) && !fs.statSync(path.join(shared, name)).isDirectory()) {
        art.addFile(file, new Uint8Array(fs.readFileSync(path.join(shared, name))));
      }
    }
    const picture = (number) => art.picture(UI_FILE.maps, number);
    const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
    const got = ['power', 'water', 'zones'].map((m) =>
      windowPalette(m, picture).map(hex).join(' '),
    );
    check(
      got.join(' | ') ===
        '#d6ba31 #212042 | #0800c6 #c6c7c6 | ' +
          '#397521 #5a5dad #c69e21 #ef5d00 #63a284 #6ba6b5 #846952',
      'the game’s picture: power yellow and dark blue, water deep blue and grey, the zones’ seven',
      got,
    );
  }
  check(
    DATA_MAPS.every((m) => MAP_PALETTE[m]) && CITY_LAYERS.every((m) => DATA_MAPS.includes(m)),
    'every map has its palette; the city view’s eight are among the ten',
  );
}

// ----- 3. the city view's wash -----
{
  const pack = (r, g, b) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
  const grey = pack(...DATA_GREY);
  for (const map of CITY_LAYERS) {
    const wash = cityWash(sim, assets, map, pack);
    const all = cells[map];
    let off = 0;
    let greyOff = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const k = y * N + x;
        const want = map === 'traffic' ? all[k] >= 0 : city.zoneAt(x, y) !== 0;
        if (!!wash[k] !== want) {
          off++;
        }
        if (map !== 'traffic' && want && all[k] < 0 && wash[k] !== grey) {
          greyOff++;
        }
      }
    }
    check(
      off === 0 && greyOff === 0,
      `${map}: the city view colours ${map === 'traffic' ? 'the roads and railways' : 'the zones’ tiles, grey where the map gives nothing'}`,
      { off, greyOff },
    );
  }
  const least = cityColour(assets, 'crime', 0);
  const most = cityColour(assets, 'density', 0);
  const lightest = cityColour(assets, 'density', 31);
  check(
    least &&
      least.join() === DATA_GREY.join() &&
      most &&
      lightest &&
      most[2] > most[0] &&
      most[0] + most[1] < lightest[0] + lightest[1],
    'DATA2PAL’s least is the grey; DATA1PAL’s most is its darkest blue',
    { least, most, lightest },
  );
}

// ----- 4. points and tiles -----
{
  let bad = null;
  for (let rot = 0; rot < 4 && !bad; rot++) {
    for (let k = 0; k < 400 && !bad; k++) {
      const x = (k * 37) % N;
      const y = (k * 91 + 5) % N;
      const [px, py] = mapPointOf(N, rot, 378, x, y);
      const back = mapTileAt(N, rot, 378, px, py);
      if (!back || back[0] !== x || back[1] !== y) {
        bad = { rot, x, y, back };
      }
    }
  }
  check(!bad, 'a tile’s point on the map is that tile again, at every turn of the view', bad);
}

// ----- 5. the layouts -----
{
  const A = DATA_MAP_AT;
  const inside = ([x, y, w, h], W, H) => x >= 0 && y >= 0 && x + w <= W && y + h <= H;
  const boxes = DATA_MAPS.map((m) => [...mapButtonAt(m), A.buttons.w, A.buttons.h]);
  const extra = ['charts', 'graphs'].map((n) => [A[n].x, A[n].y, A.buttons.w, A.buttons.h]);
  const strip = [...boxes, ...extra];
  check(
    strip.every((b) => inside(b, A.w, A.h) && b[0] >= 4 && b[0] + b[2] <= A.strip) &&
      strip.every((b, i) => i === 0 || b[1] >= strip[i - 1][1] + b[3]),
    'the ten map buttons, Charts and Graphs down the strip, one under the other',
  );
  check(
    [
      [A.ring[0], A.ring[1], A.ring[2], A.ring[2]],
      A.option,
      A.pollutionBox,
      A.key,
      A.topKey,
      [A.compass.x, A.compass.y, A.compass.size, A.compass.size],
    ].every((b) => inside(b, A.w, A.h)) &&
      A.topKey[1] + A.topKey[3] < A.key[1] &&
      A.land[0] === A.ring[0] + 2 &&
      A.land[2] === A.ring[2] - 4 &&
      A.usePlate.every(([x, y]) => x > A.strip && y < A.h),
    'the map, the option, the keys, the compass and Use As Map inside the window',
  );
  const L = LAYERS_AT;
  const heads = Object.values(L.heads);
  check(
    heads.every(
      (h) =>
        inside(h.plate, L.w, L.h) &&
        h.box[0] > h.plate[0] &&
        h.box[1] > h.plate[1] &&
        h.box[0] + h.box[2] < h.plate[0] + h.plate[2] &&
        h.box[1] + h.box[3] < h.plate[1] + h.plate[3],
    ),
    'View City Layers: each heading in its plate, the plates inside the window',
  );
  const rows = (r, n) => Array.from({ length: n }, (_, k) => [r.x, r.y + r.step * k, 13, 13]);
  const ticks = rows(L.ticks, LAYER_TICKS.length);
  const unders = rows(L.underRadios, 2);
  const layers = rows(L.layerRadios, CITY_LAYERS.length);
  check(
    [...ticks, ...unders, ...layers].every((b) => inside(b, L.w, L.h - L.foot)) &&
      ticks[ticks.length - 1][1] < L.heads.under.plate[1] &&
      unders[0][1] > L.heads.under.plate[1] + L.heads.under.plate[3] &&
      layers[0][1] > L.heads.layers.plate[1] + L.heads.layers.plate[3] &&
      L.tickAt[0] + 36 <= L.w &&
      L.grid.x + L.grid.w <= L.w,
    'View City Layers: tick boxes and radio buttons in rows under their headings, above the foot',
  );
}

// ----- 6. words -----
{
  const dir = path.join(root, 'Apps/Res/Text/ENGLISH');
  const file = fs.readdirSync(dir).find((f) => /^sc3stringswindow\.ixf$/i.test(f));
  const table = parseTextTable(new Uint8Array(fs.readFileSync(path.join(dir, file))));
  const numbers = [
    ...Object.values(DATA_MAP_TEXT).flatMap((t) => [
      t.title,
      ...t.key,
      ...(t.option ? [t.option] : []),
    ]),
    DATA_MAP_WORDS.useAsMap,
    DATA_MAP_WORDS.show,
    ...DATA_MAP_WORDS.kinds,
    LAYERS_TEXT.title,
    LAYERS_TEXT.apply,
    LAYERS_TEXT.defaults,
    ...LAYERS_TEXT.ticks,
    ...LAYERS_TEXT.under,
    ...LAYERS_TEXT.layers,
    ...Object.values(LAYERS_AT.heads).map((h) => h.words),
  ];
  const missing = numbers.filter((n) => !table.get(n));
  check(
    missing.length === 0,
    `all ${numbers.length} words of both windows are in SC3StringsWindow`,
    missing,
  );
  // the map titles all end the same way: in the table's words for the Neighbors Map's title's
  // last word's neighbour, so it is compared title to title, never quoted
  const titles = Object.values(DATA_MAP_TEXT).map((t) => table.get(t.title));
  const ending = titles[0].slice(titles[0].lastIndexOf(' ', titles[0].lastIndexOf(' ') - 1));
  check(
    titles.every((t) => t.endsWith(ending)) && new Set(titles).size === titles.length,
    'the ten titles are different and end in the same two words',
  );
}

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
