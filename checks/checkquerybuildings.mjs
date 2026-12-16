// Exercises the Query window's rows of its own for particular kinds of building (query/own-rows.js,
// sim/city-hall/building-figures.js), "Date Built", "Salt Water", a connection's "Connected To",
// the police's donuts and the fire station's Dalmatian without a browser
// (docs/ui/QUERY-ROWS-NOTES.md).
//  1. The classes: every building the game's table gives one of the classes (property 0x73) has
//     one the window knows, and the classes cover the 25 kinds that have rows of their own, the
//     parks' four and the castle.
//  2. The game's cities: every building of a class has, under its Elevation, Powered and Watered,
//     the rows of its class in the game's order (a deal's Monthly Income first, Date Built last),
//     with a value on each; Date Built on the rewards and the deals, the record's day as
//     month/day/year, and on no other building; the stadium's record adds up to 25; a landmark's
//     origin is the Landmark window's city.
//  3. The figures against the rules worked out here again from the city: Mayor's House, City Hall,
//     prison, castle, country club, lighthouse, stadium, casino, courthouse, airport and seaport,
//     police station and fire station.
//  4. An airport's traffic words: Light, Medium, Heavy and Congested (in red) as the commerce its
//     valve supplies passes 0.8, 1.1 and 1.5 times 4,000 for each airport building.
//  5. Date Built on a reward placed here: the day it was placed, saved with the city and read back.
//  6. Salt water: the sea of a city that has salt reads "Salt Water", its lakes "Fresh Water", and
//     with the salt cheat's "Salt off" all of it "Fresh Water".
//  7. Every connected tile of the saved cities names the neighbour on its edge, and nothing else
//     does.
// usage: node checks/checkquerybuildings.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dateOf, dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { LINK_KINDS } from '../src/city/neighbors.js';
import { Editor } from '../src/edit/editor.js';
import { dateBuilt, queryClassKey } from '../src/query/own-rows.js';
import { queryAt } from '../src/query/query.js';
import { DATED_KINDS, QUERY_CLASS, buildingOrigin } from '../src/sim/city-hall/building-figures.js';
import { matchCheat } from '../src/sim/city-hall/cheats.js';
import { OCCUPIED } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3)$/i).sort();
must(assets.queryText.size > 300, "the game's Query texts were not found under " + root);
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 3 });
  must(sim.ready, "the game's settings were not found");
  return { city, editor, sim };
};
const pick = (word) => files.find((p) => path.basename(p).startsWith(word));
const num = (r) => +r.value.replace(/[,$]/g, '').match(/-?\d+/)[0];
const find = (q, id) => q.rows.find((r) => r.id === id);
const BASICS = [0x02, 0x04, 0x07];
const DATE = 0xf6;
// the rows of each class, in the game's order, under the three every building has
const ROWS = {
  mayor: [0xf8],
  cityHall: [0xfa],
  statue: [0xfc],
  spaceport: [0x134],
  airport: [0xfe, 0x103],
  seaport: [0x105, 0x10a],
  stadium: [0x110, 0x112],
  stockExchange: [],
  mall: [0x118, 0x11a],
  casino: [0x118, 0x11e],
  courthouse: [0x122, 0x124],
  medical: [0x126],
  science: [0x14a],
  arts: [0x156],
  military: [0x120],
  defense: [0x13f],
  geyser: [0x128, 0x12a],
  lighthouse: [0x12c],
  countryClub: [0x12e, 0x130],
  themePark: [0x15f],
  landmark: [0x132],
  toxic: [0x118, 0x169],
  prison: [0x118, 0x11c],
  university: [0x174],
  castle: [0x1b9, 0x1ba, 0x1bb, 0x1bc, 0x1bd, 0x1be],
};
const PARKS = new Set(['park', 'zoo', 'ballpark', 'marina']);

// ----- 1. the classes -----
{
  const known = new Set(Object.values(QUERY_CLASS));
  must(known.size === 29, 'classes: ' + known.size);
  must(
    Object.keys(ROWS).length + PARKS.size === known.size,
    'every class has its rows here or with the parks',
  );
  console.log('1. classes: ' + known.size + ', of which 25 with rows of their own and the castle');
}

// ----- 2 and 3. the game's cities -----
let asked = 0;
let dated = 0;
let checked = 0;
const kinds = new Set();
for (const f of files) {
  const name = path.basename(f);
  const { city, sim } = open(f);
  const aura = Math.max(-127, Math.min(127, Math.trunc(sim.cityAura())));
  const lawsOn = [...sim.laws.values()].filter((law) => law.on).length;
  const counted = (fam) => sim.stats.fams.get(fam) || 0;
  for (const building of city.buildings) {
    const key = queryClassKey(assets, building.id);
    if (!key || PARKS.has(key) || (building.st & 255) !== OCCUPIED) {
      continue;
    }
    const q = queryAt(sim, building.x, building.y);
    const where = name + ' ' + key + ' ' + q.name + ' at ' + building.x + ',' + building.y;
    must(q.building === building, where + ': the window is not the building');
    asked++;
    kinds.add(key);
    const ids = q.rows.map((r) => r.id).filter((id) => id !== 0x1ad);
    const own = ROWS[key].filter(
      (id) => !(key === 'landmark' && id === 0x132 && !buildingOrigin(assets, building.id)),
    );
    const want = [...BASICS, ...own, ...(building.year !== undefined ? [DATE] : [])];
    must(
      ids.join() === want.join(),
      where +
        ': rows ' +
        ids.map((id) => id.toString(16)) +
        ' not ' +
        want.map((id) => id.toString(16)),
    );
    for (const r of q.rows) {
      must(r.value !== '' && !/text [0-9a-f]+\)/.test(r.label + r.value), where + ': row ' + r.id);
    }
    // Date Built: the record's day, on the rewards and the deals only
    if (building.year !== undefined) {
      dated++;
      must(DATED_KINDS.has(building.fam), where + ': a date on a kind not dated');
      const { y, m, d } = dateOf(dayOf(building.year, 1, 1) + building.yday - 1);
      must(find(q, DATE).value === m + '/' + d + '/' + y, where + ': date ' + find(q, DATE).value);
    } else {
      must(!DATED_KINDS.has(building.fam), where + ': a reward or deal with no date');
    }
    // the figures, worked out again
    const is = (id, v) => {
      const r = find(q, id);
      must(
        r && num(r) === v,
        where + ': row ' + id.toString(16) + ' ' + (r && r.value) + ' not ' + v,
      );
      checked++;
    };
    const pop = sim.stats.pop;
    if (key === 'mayor') {
      is(0xf8, Math.trunc((255 - aura) / 20));
    } else if (key === 'cityHall') {
      is(0xfa, lawsOn);
    } else if (key === 'prison') {
      is(0x11c, Math.trunc((city.nationalPop || 0) / 1000));
    } else if (key === 'castle') {
      is(0x1b9, counted(14140));
      is(0x1bc, Math.trunc((city.funds || 0) / 50000));
      is(0x1be, counted(14450));
    } else if (key === 'countryClub') {
      is(0x12e, sim.workforce().eq + (counted(13873) + 1) * 379);
      is(0x130, Math.trunc(city.N / 5));
    } else if (key === 'lighthouse') {
      is(0x12c, counted(12840) * counted(14430) + Math.trunc(counted(12330) / 4));
    } else if (key === 'stadium') {
      const [wins, losses] = find(q, 0x110).value.split(' - ').map(Number);
      must(wins + losses === 25 && wins >= 0, where + ': record ' + find(q, 0x110).value);
      const v = sim.landValue(null, building.x, building.y);
      must(wins === Math.trunc((v + 128 + aura) / 20), where + ': wins');
      is(0x112, wins * 2000);
    } else if (key === 'casino') {
      is(
        0x11e,
        Math.trunc(
          pop * sim.ageShare(16, 22) * (256 - Math.round(sim.ageMean('eq', 16, 22))) * 5e-5,
        ),
      );
    } else if (key === 'courthouse') {
      is(0x122, Math.trunc(pop * sim.workforce().eq * 5e-5));
    } else if (key === 'landmark' && own.length) {
      must(/[A-Za-z]/.test(find(q, 0x132).value), where + ': origin');
    } else if (key === 'airport' || key === 'seaport') {
      const supply = sim.valves[key === 'airport' ? 'c' : 'i'].supply;
      const ratio = supply / (counted(key === 'airport' ? 12310 : 12330) * 4000);
      const word = ratio < 0.8 ? 0 : ratio < 1.1 ? 1 : ratio < 1.5 ? 2 : 3;
      const r = find(q, key === 'airport' ? 0xfe : 0x105);
      const base = key === 'airport' ? 0xff : 0x106;
      must(r.value === assets.queryText.get(base + word), where + ': traffic ' + r.value);
      must((r.tone === 'bad') === (word === 3), where + ': red only when congested');
    }
  }
  // the police's donuts and the fire station's Dalmatian, the last row of each
  for (const building of city.buildings) {
    if ((building.st & 255) !== OCCUPIED || (building.fam !== 13130 && building.fam !== 13002)) {
      continue;
    }
    const q = queryAt(sim, building.x, building.y);
    const last = q.rows[q.rows.length - 1];
    if (building.fam === 13002) {
      must(last.id === 0xa5, name + ': the Dalmatian is not the last row');
      must(
        num(last) === Math.trunc((sim.landValue(null, building.x, building.y) * 2) / 3),
        name + ': spots',
      );
    } else {
      must(last.id === 0x91, name + ': the donuts are not the last row');
      const c = sim.valueCentre();
      const dx = Math.abs(c.x - building.x);
      const dy = Math.abs(c.y - building.y);
      const away = Math.max(dx, dy) + Math.trunc(Math.min(dx, dy) / 2);
      const crimes = sim.policeFigures(building).crimes;
      const want =
        crimes <= 0
          ? away * 10
          : Math.trunc((crimes < 100 ? 11 - crimes * 0.1 : 100 / crimes) * away);
      must(num(last) === want, name + ': donuts ' + last.value + ' not ' + want);
    }
    checked++;
  }
}
must(kinds.size >= 22, 'kinds asked about: ' + [...kinds].sort().join(' '));
console.log(
  '2, 3. ' +
    asked +
    ' buildings of ' +
    kinds.size +
    ' classes in ' +
    files.length +
    ' cities, ' +
    dated +
    ' dated; ' +
    checked +
    ' figures worked out again: ok',
);

// ----- 4. an airport's traffic -----
{
  const { city, sim } = open(pick('Berlin'));
  const airport = city.buildings.find(
    (b) => queryClassKey(assets, b.id) === 'airport' && (b.st & 255) === OCCUPIED,
  );
  must(airport, 'Berlin has an airport');
  const each = (sim.stats.fams.get(12310) || 0) * 4000;
  const words = [];
  for (const ratio of [0.5, 0.79, 0.8, 1.09, 1.1, 1.49, 1.5, 3]) {
    sim.valves.c.supply = Math.ceil(ratio * each);
    const r = find(queryAt(sim, airport.x, airport.y), 0xfe);
    words.push(r.value + (r.tone === 'bad' ? '!' : ''));
  }
  const [light, medium, heavy, congested] = [0xff, 0x100, 0x101, 0x102].map((id) =>
    assets.queryText.get(id),
  );
  must(
    words.join() ===
      [light, light, medium, medium, heavy, heavy, congested + '!', congested + '!'].join(),
    'airport traffic: ' + words.join(', '),
  );
  console.log('4. airport traffic: ' + words.join(', ') + ': ok');
}

// ----- 5. Date Built on a reward placed here -----
{
  const { city, editor, sim } = open(pick('Berlin'));
  const fam = 14550;
  const item = editor.catalogue().find((it) => it.fam === fam);
  for (const b of city.buildings.filter((one) => one.fam === fam)) {
    editor.bulldoze([[b.x, b.y]]);
  }
  sim.rewards.get(fam).unlocked = true;
  sim.rewardsSeen();
  let spot = null;
  const c = city.N >> 1;
  for (let r = 0; r < city.N && !spot; r++) {
    for (let y = c - r; y <= c + r && !spot; y++) {
      for (let x = c - r; x <= c + r && !spot; x++) {
        if (editor.inside(x, y) && !editor.whyNotBuild(item, x, y)) {
          spot = [x, y];
        }
      }
    }
  }
  must(spot, 'no room for a lighthouse');
  must(editor.build(item, ...spot) === null, 'the lighthouse was not built');
  sim.survey();
  const built = city.buildings.find((b) => b.fam === fam && b.x === spot[0] && b.y === spot[1]);
  must(built && built.year !== undefined, 'the new lighthouse has no date');
  const { y, m, d } = dateOf(sim.day);
  must(dateBuilt(built) === m + '/' + d + '/' + y, 'its date is not today: ' + dateBuilt(built));
  must(find(queryAt(sim, ...spot), DATE).value === dateBuilt(built), 'the window has no date');
  const again = new City(city.toFile());
  const read = again.buildings.find((b) => b.fam === fam && b.x === spot[0] && b.y === spot[1]);
  must(read && dateBuilt(read) === dateBuilt(built), 'the date was not saved');
  console.log('5. a lighthouse placed here is dated ' + dateBuilt(built) + ', saved and read: ok');
}

// ----- 6. salt water -----
{
  const salt = assets.queryText.get(0xc3);
  const fresh = assets.queryText.get(0xc2);
  let cities = 0;
  for (const f of files) {
    const { city, editor, sim } = open(f);
    let s = 0;
    let w = 0;
    for (let y = 0; y < city.N; y += 3) {
      for (let x = 0; x < city.N; x += 3) {
        if (!editor.wet(x, y) || editor.pieceAt(x, y) || editor.buildingAt(x, y)) {
          continue;
        }
        const q = queryAt(sim, x, y);
        if (q.what !== 'water') {
          continue;
        }
        w++;
        const isSalt = (city.pollutionWord(x >> 1, y >> 1) & 0x40000000) !== 0;
        must(q.name === (isSalt ? salt : fresh), path.basename(f) + ': water at ' + x + ',' + y);
        s += isSalt ? 1 : 0;
      }
    }
    if (s && s < w) {
      cities++;
    }
  }
  must(cities > 0, 'no city has both salt and fresh water');
  const { city, editor, sim } = open(pick('Berlin'));
  sim.useCheat(matchCheat('Salt off').cheat, 'Salt off');
  for (let y = 0; y < city.N; y += 3) {
    for (let x = 0; x < city.N; x += 3) {
      if (editor.wet(x, y) && !editor.pieceAt(x, y) && !editor.buildingAt(x, y)) {
        const q = queryAt(sim, x, y);
        must(q.what !== 'water' || q.name === fresh, 'salt left after Salt off at ' + x + ',' + y);
      }
    }
  }
  console.log('6. salt and fresh water in ' + cities + ' cities; none after Salt off: ok');
}

// ----- 7. Connected To -----
{
  let tiles = 0;
  let others = 0;
  for (const f of files) {
    const { city, editor, sim } = open(f);
    const all = city.neighbors;
    if (!all) {
      continue;
    }
    const N = city.N;
    const linked = new Set();
    for (const kind of LINK_KINDS) {
      for (const tile of all.links[kind]) {
        linked.add(tile >>> 0);
      }
    }
    for (const tile of linked) {
      const x = tile >>> 16;
      const y = tile & 0xffff;
      for (const under of [false, true]) {
        const q = queryAt(sim, x, y, { underground: under });
        if (!q || q.what !== 'piece') {
          continue;
        }
        const r = find(q, 0x54);
        if (!r) {
          continue;
        }
        const side = x === 0 ? 0 : y === N - 1 ? 3 : x === N - 1 ? 2 : 1;
        must(r.value === all.list[side].name, path.basename(f) + ': connected to ' + r.value);
        tiles++;
      }
    }
    // an edge piece not connected names nobody
    for (let i = 0; i < N; i++) {
      for (const [x, y] of [
        [0, i],
        [i, 0],
      ]) {
        if (linked.has(((x << 16) | y) >>> 0) || !editor.pieceAt(x, y)) {
          continue;
        }
        const q = queryAt(sim, x, y);
        must(!q || !find(q, 0x54), path.basename(f) + ': a piece not connected names someone');
        others++;
      }
    }
  }
  must(tiles > 20, 'connected tiles asked about: ' + tiles);
  console.log(
    '7. ' + tiles + ' connected pieces name their neighbour, ' + others + ' others none: ok',
  );
}
console.log('checkquerybuildings: all ok');
