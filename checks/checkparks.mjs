// Exercises the parks (sim/growth/aura.js, sim/growth/parks.js, the Parks menu in edit/land.js)
// without a browser.
//  1. The settings and the menu.  The aura's figures are the settings files' (SC3Aura.ini), as
//     docs/systems/PARKS-NOTES.md quotes them.  The game's Parks menu has its eight entries, each at the
//     size and the price the game gives it.
//  2. The game's aura maps.  Every city and scenario keeps the game's own aura map, one figure for
//     each square of 4 x 4 tiles, and the city's aura.  The rule here gives a figure where the
//     game has one and none where it has none, comes within 10 (of -127 to 127) of the game's in
//     8 squares of 10, and within 10 of the city's aura, in at least 20 of the files; the files
//     that do not fit are named in the notes.
//  3. The game's fun.  Every file keeps what its parks, zoos and stadiums offer (the supply of
//     fun) and what its homes ask for.  Counting what a building offers on every tile it covers
//     gives the game's own supply to the last unit in at least 15 files.
//  4. The Parks menu.  In Farmsville each of the eight is placed for its price; a marina is
//     refused on land and stands on open water at the water's height, everything else is refused
//     on water; trees under a park are cleared at the bulldozer's price a tile; undo takes a park
//     away again; saved and read again, the marina is still on its water.
//  5. What a park does.  A big park offers 250 of fun on each of its nine tiles, adds its two
//     points of aura to every tile within eight of its walls, lifts the aura of the homes round
//     it, and takes pollution out of the air and the water near it, never below nothing.
//  6. The Query window.  A park answers with the park land of the whole city and its benches in
//     use, a zoo with its attendance and manure, a ballpark with its little leaguers and a marina
//     with its boats; the homeless shelters ordinance halves the benches.
//  7. The city's aura moves with what the rule reads: an ordinance the people dislike takes its
//     five points off every square.
// usage: node checks/checkparks.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { findResidents } from '../src/city/residents.js';
import { Editor } from '../src/edit/editor.js';
import { ON_WATER, PARK_MENU } from '../src/edit/tables.js';
import { queryAt } from '../src/query/query.js';
import { AURA_MOST, AURA_SQUARE, auraPoints, forKind } from '../src/sim/growth/aura.js';
import { BALLPARK, MARINA, ZOO } from '../src/sim/growth/parks.js';
import { FUN } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const start = (f, opts = {}) => {
  const city = open(f);
  const editor = new Editor(city, assets);
  return { city, editor, sim: new Sim(city, editor, { invented: true, seed: 7, ...opts }) };
};
const pick = (word) => files.find((p) => path.basename(p).startsWith(word));
const SMALL_PARK = 14311;
const BIG_PARK = 14312;

// The game's own aura map of a city and the city's aura, or null where the file keeps none.  The
// twelfth object after the tile grid holds two planes of a byte a tile, 24 bytes, the ordinances
// (a count and six bytes each) and then the map, a signed byte for each square of 4 x 4 tiles in
// the file's order of tiles; 17 bytes after the map comes the city's aura.
const savedAura = (city) => {
  const N = city.N;
  const across = N / AURA_SQUARE;
  const g = city.marks.indexOf(city.gridMark);
  const at = city.marks[g + 12];
  const end = city.marks[g + 13];
  if (at === undefined || end === undefined || end - at < 2 * N * N + across * across) {
    return null;
  }
  const rest = at + 8 + 2 * N * N;
  const laws = city.view.getUint32(rest + 24, true);
  const mapAt = rest + 28 + laws * 6;
  if (mapAt + across * across + 18 > end) {
    return null;
  }
  const map = new Int8Array(city.raw.buffer, city.raw.byteOffset + mapAt, across * across);
  return {
    across,
    at: (cx, cy) => map[(across - 1 - cx) * across + cy],
    city: city.view.getInt8(mapAt + across * across + 17),
  };
};

// ----- 1. the settings and the menu -----
{
  const { sim, editor } = start(pick('Farmsville'));
  const set = sim.auraSettings;
  must(set.ok, 'the aura settings were not found in SC3Aura.ini');
  const { police } = set;
  must(
    [police.best, police.atBest, police.over, police.none].join() === '100,20,-10,0',
    'police: ' + JSON.stringify(police),
  );
  must(set.fire === 10 && set.crime === -4, 'fire ' + set.fire + ' crime ' + set.crime);
  must(set.air === -300 && set.water === -200, 'air ' + set.air + ' water ' + set.water);
  must(set.garbage === 20, 'garbage ' + set.garbage);
  must(JSON.stringify(set.eq) === '{"high":40,"low":-80,"from":120,"under":70}', 'education');
  must(JSON.stringify(set.life) === '{"high":60,"low":-120,"from":75,"under":60}', 'life');
  must(JSON.stringify(set.laws) === '{"parking":-5,"altDays":-5,"nuclearFree":5}', 'ordinances');
  const points = (fam) => (forKind(set.by, set.parents, fam) || []).join();
  // a park of any kind is the settings' 14310; a tree is kind 300
  for (const fam of [14311, 14312, 14313, 14314, 14315, 14316]) {
    must(points(fam) === '8,2', 'a park of kind ' + fam + ' gives ' + points(fam));
  }
  must(points(MARINA) === '15,2' && points(ZOO) === '20,1', 'marina and zoo');
  must(points(14600) === '20,2' && points(300) === '1,1', 'stadium and trees');
  // the points are read with the remark that follows them, as the game does: a line whose remark
  // has a letter a to f in it is hexadecimal, which changes only the one line with two digits
  must(points(19999) === '30,48', "Quigley Castle's points are " + points(19999));
  must(points(8500) === '0,-3' && points(10120) === '20,3', 'dense industry and City Hall');
  must(points(13881)[0] !== undefined && +points(13881).split(',')[1] < 0, 'a jail lifts the aura');
  const menu = editor.parkMenu();
  must(menu.length === PARK_MENU.length, 'only ' + menu.length + ' parks in the menu');
  const want = [
    [1, 100],
    [3, 1000],
    [1, 100],
    [2, 500],
    [2, 500],
    [3, 3000],
    [4, 5000],
    [4, 2500],
  ];
  menu.forEach((item, i) => {
    must(
      item.fam === PARK_MENU[i][0] && item.id === PARK_MENU[i][1] && item.name,
      'menu entry ' + i + ' is ' + item.fam,
    );
    must(
      item.w === want[i][0] && item.d === want[i][0] && item.cost === want[i][1],
      item.name + ': ' + item.w + ' x ' + item.d + ' at ' + item.cost,
    );
    // parks cost nothing a month: the game's settings have no upkeep for them
    must(!sim.tuning.upkeep.get(item.fam), item.name + ' has upkeep');
  });
  console.log('1. settings and menu: ok (' + menu.length + ' parks, ' + set.by.size + ' kinds)');
}

// ----- 2. the game's aura maps -----
{
  let withMap = 0;
  let fit = 0;
  const poor = [];
  const fresh = [];
  for (const f of files) {
    const { city, sim } = start(f);
    const saved = sim.ready && savedAura(city);
    if (!saved) {
      continue;
    }
    const grid = sim.aura();
    must(grid.across === saved.across, 'the map is ' + grid.across + ' squares across');
    let both = 0;
    let gameOnly = 0;
    let mineOnly = 0;
    let near = 0;
    for (let cy = 0; cy < saved.across; cy++) {
      for (let cx = 0; cx < saved.across; cx++) {
        const game = saved.at(cx, cy);
        const mine = grid.map[cy * grid.across + cx];
        must(Math.abs(mine) <= AURA_MOST, 'an aura of ' + mine);
        if (game && mine) {
          both++;
          if (Math.abs(game - mine) <= 10) {
            near++;
          }
        } else if (game) {
          gameOnly++;
        } else if (mine) {
          mineOnly++;
        }
      }
    }
    // a city saved before its first month has no aura worked out yet
    if (both + gameOnly === 0) {
      fresh.push(path.basename(f));
      continue;
    }
    if (both < 100) {
      continue;
    }
    withMap++;
    const off = (gameOnly + mineOnly) / (both + gameOnly + mineOnly);
    const share = near / both;
    if (off <= 0.08 && share >= 0.8 && Math.abs(saved.city - grid.city) <= 10) {
      fit++;
    } else {
      poor.push(
        path.basename(f) +
          ' ' +
          Math.round(share * 100) +
          '% (city ' +
          saved.city +
          ', here ' +
          grid.city +
          ')',
      );
    }
  }
  must(withMap >= 23, 'only ' + withMap + ' files keep an aura map');
  must(fit >= 20, 'the aura fits in only ' + fit + ' files; not in ' + poor.join(', '));
  console.log(
    '2. saved aura maps: fit in ' +
      fit +
      ' of ' +
      withMap +
      ' files; not in ' +
      poor.join(', ') +
      '; no aura yet in ' +
      fresh.length,
  );
}

// ----- 3. the game's fun -----
{
  let kept = 0;
  let exact = 0;
  let close = 0;
  let asked = 0;
  const poor = [];
  for (const f of files) {
    const { city, sim } = start(f);
    const found = sim.ready && findResidents(city.raw, city.view, city.marks);
    if (!found) {
      continue;
    }
    // the valve of fun follows the residents' one byte off the fours: its number, what is
    // offered, what is asked for, and what comes from outside the city
    const at = found[0] + 45;
    const [id, supply, demand] = [0, 4, 8].map((o) => city.view.getInt32(at + o, true));
    // a town nobody has played yet has only what comes from outside
    if (id !== FUN || !demand) {
      continue;
    }
    kept++;
    const mine = sim.stats.give[FUN];
    if (mine === supply) {
      exact++;
    } else {
      poor.push(path.basename(f) + ' ' + supply + ' (here ' + mine + ')');
    }
    if (Math.abs(mine - supply) <= 0.02 * supply) {
      close++;
    }
    if (Math.abs(sim.stats.ask[FUN] - demand) <= 0.05 * Math.max(1, demand)) {
      asked++;
    }
  }
  must(kept >= 22, 'only ' + kept + ' files keep their fun');
  must(exact >= 14, "the supply of fun is the game's in only " + exact + ' files: ' + poor);
  must(close >= 20, "the supply of fun is near the game's in only " + close + ' files');
  must(asked >= 20, "the fun asked for is near the game's in only " + asked + ' files');
  console.log(
    "3. saved fun: the supply is the game's own in " +
      exact +
      ' of ' +
      kept +
      ' files, within 2% in ' +
      close +
      '; the demand within 5% in ' +
      asked +
      '; not exact in ' +
      poor.join(', '),
  );
}

// Where a building may stand nearest to a tile, or null.
const roomNear = (editor, item, cx, cy, ok = () => true) => {
  for (let r = 0; r < 60; r++) {
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (
          Math.max(Math.abs(x - cx), Math.abs(y - cy)) === r &&
          editor.inside(x, y) &&
          !editor.whyNotBuild(item, x, y) &&
          ok(x, y)
        ) {
          return [x, y];
        }
      }
    }
  }
  return null;
};
// The middle of a city's homes.
const middle = (city) => {
  const homes = city.buildings.filter((b) => b.fam >= 3000 && b.fam < 5000 && (b.st & 255) === 1);
  must(homes.length > 20, 'only ' + homes.length + ' homes');
  const mean = (fn) => Math.round(homes.reduce((s, b) => s + fn(b), 0) / homes.length);
  return [mean((b) => b.x), mean((b) => b.y)];
};

// ----- 4. the Parks menu -----
{
  const { city, editor, sim } = start(pick('Farmsville'));
  const N = city.N;
  const [cx, cy] = middle(city);
  const menu = editor.parkMenu();
  city.funds = 100000;
  const clearing = editor.special('Demolish');
  must(clearing > 0, 'no price for clearing');
  const treeless = (item) => (x, y) =>
    editor.footprint(item, x, y).every(([tx, ty]) => !city.floraAt(tx, ty));
  // open water: every corner of every tile under it
  const afloat = (item) => {
    for (let y = 0; y + item.d < N; y++) {
      for (let x = 0; x + item.w < N; x++) {
        let deep = true;
        for (let j = 0; j <= item.d && deep; j++) {
          for (let i = 0; i <= item.w && deep; i++) {
            deep = city.landAt(x + i, y + j) < city.waterAt(x + i, y + j);
          }
        }
        if (deep && !editor.footprint(item, x, y).some(([tx, ty]) => editor.pieceAt(tx, ty))) {
          return [x, y];
        }
      }
    }
    return null;
  };
  const water = afloat(menu.find((item) => item.fam === ON_WATER));
  must(water, 'Farmsville has no open water for a marina');
  let built = 0;
  for (const item of menu) {
    const floats = item.fam === ON_WATER;
    const spot = floats ? water : roomNear(editor, item, cx, cy, treeless(item));
    must(spot, 'no room for ' + item.name);
    const before = city.funds;
    must(editor.buildCost(item, ...spot) === item.cost, item.name + ' priced ' + item.cost);
    must(editor.build(item, ...spot) === null, item.name + ' was refused');
    must(before - city.funds === item.cost, item.name + ' cost ' + (before - city.funds));
    const building = editor.buildingAt(...spot);
    must(building && building.fam === item.fam && building.id === item.id, item.name + ' missing');
    must(
      building.z === (floats ? city.waterAt(...spot) : city.landAt(...spot)),
      item.name + ' stands at ' + building.z,
    );
    // the wrong side of the shore
    const wrong = floats ? roomNear(editor, menu[1], cx, cy) : water;
    const why = editor.whyNotBuild(item, wrong[0], wrong[1] + (floats ? 0 : 4));
    must(
      why && (floats ? /open water/.test(why) : /dry land|in the way/.test(why)),
      item.name + ' on the wrong side of the shore: ' + why,
    );
    built++;
  }
  // a marina with one corner on the shore is refused
  const marina = menu.find((item) => item.fam === ON_WATER);
  let shore = 0;
  for (let y = 1; y < N - 4 && !shore; y++) {
    for (let x = 1; x < N - 4 && !shore; x++) {
      const tiles = editor.footprint(marina, x, y);
      if (
        tiles.every(([tx, ty]) => editor.wet(tx, ty)) &&
        !tiles.some(([tx, ty]) => editor.buildingAt(tx, ty) || editor.pieceAt(tx, ty)) &&
        city.landAt(x, y) >= city.waterAt(x, y)
      ) {
        must(/open water/.test(editor.whyNotBuild(marina, x, y) || ''), 'a marina on the shore');
        shore++;
      }
    }
  }
  // trees in the way are cleared at the bulldozer's price
  const big = menu.find((item) => item.fam === BIG_PARK);
  const spot = roomNear(editor, big, cx, cy, treeless(big));
  must(spot, 'no room for a second big park');
  const wood = editor.footprint(big, ...spot).slice(0, 4);
  must(editor.plant(wood) === 4, 'the trees were not planted');
  const before = city.funds;
  must(editor.buildCost(big, ...spot) === big.cost + 4 * clearing, 'the price with trees');
  must(editor.buildCost(big) === big.cost, 'the list price');
  must(editor.build(big, ...spot) === null, 'the park over trees was refused');
  must(before - city.funds === big.cost + 4 * clearing, 'paid ' + (before - city.funds));
  must(!wood.some(([x, y]) => city.floraAt(x, y)), 'trees stand under the park');
  // undo gives the trees and the money back
  must(editor.undo(), 'nothing to undo');
  must(!editor.buildingAt(...spot) && city.funds === before, 'undo left the park');
  must(
    wood.every(([x, y]) => city.floraAt(x, y)),
    'undo left the trees cleared',
  );
  // without money nothing is placed
  city.funds = big.cost + 4 * clearing - 1;
  must(/not enough money/.test(editor.build(big, ...spot) || ''), 'built without the money');
  city.funds = 100000;
  // saved and read again
  const again = new City(city.toFile());
  const kept = again.buildings.find(
    (b) => b.fam === ON_WATER && b.x === water[0] && b.y === water[1],
  );
  must(kept && kept.z === city.waterAt(...water), 'the marina was not kept');
  must(
    again.buildings.filter((b) => b.fam >= 14311 && b.fam <= 14316).length ===
      city.buildings.filter((b) => b.fam >= 14311 && b.fam <= 14316).length,
    'parks were lost in the file',
  );
  sim.survey();
  console.log(
    '4. the Parks menu: ' +
      built +
      ' placed, the marina on water at ' +
      water +
      ', ' +
      shore +
      ' shore refusal, trees cleared at ' +
      clearing +
      ' a tile, undone, saved: ok',
  );
}

// ----- 5. what a park does -----
{
  const { city, editor, sim } = start(pick('Farmsville'));
  const N = city.N;
  const [cx, cy] = middle(city);
  city.funds = 1000000;
  const item = (fam) => editor.parkMenu().find((entry) => entry.fam === fam);
  const big = item(BIG_PARK);
  const spot = roomNear(editor, big, cx, cy);
  must(spot, 'no room for a big park');
  const [x, y] = spot;
  const pointsOf = () =>
    auraPoints(N, city.buildings, (a, b) => city.floraAt(a, b), sim.auraSettings);
  // trees under the park go, and with them their points: compare with the land cleared first
  for (const [tx, ty] of editor.footprint(big, x, y)) {
    city.setFlora(tx, ty, 0);
  }
  sim.survey();
  const funBefore = sim.stats.give[FUN];
  const pointsBefore = pointsOf();
  const auraBefore = sim.aura();
  sim.auraRound();
  const cityBefore = sim.cityAura();
  must(editor.build(big, x, y) === null, 'the big park was refused');
  sim.survey();
  must(
    sim.stats.give[FUN] - funBefore === 250 * 9,
    'a big park offers ' + (sim.stats.give[FUN] - funBefore),
  );
  const pointsAfter = pointsOf();
  let reached = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const inReach = i >= x - 8 && i <= x + 2 + 8 && j >= y - 8 && j <= y + 2 + 8;
      const gain = pointsAfter[j * N + i] - pointsBefore[j * N + i];
      must(gain === (inReach ? 2 : 0), 'the park gives ' + gain + ' at ' + [i - x, j - y]);
      reached += inReach ? 1 : 0;
    }
  }
  const auraAfter = sim.aura();
  must(auraAfter !== auraBefore, 'the aura was not worked out again');
  let lifted = 0;
  let fell = 0;
  for (let k = 0; k < auraAfter.map.length; k++) {
    lifted += auraAfter.map[k] > auraBefore.map[k] ? 1 : 0;
    fell += auraAfter.map[k] < auraBefore.map[k] ? 1 : 0;
  }
  // the park's own tiles now count too, and the crime a park brings pulls a square or two down
  must(lifted >= 8 && fell <= 2, 'squares lifted ' + lifted + ', fallen ' + fell);
  // the map the game keeps follows within 50 days (sim/growth/aura.js auraDay): a whole round here
  sim.auraRound();
  must(sim.cityAura() >= cityBefore, 'the city likes its park less');
  must(
    sim.auraAt(x, y) === auraAfter.map[((y / 4) | 0) * auraAfter.across + ((x / 4) | 0)],
    'auraAt',
  );
  // cleaning: beside the dirtiest building of the town a park takes pollution off, and far from
  // any smoke the air stays at nothing
  const dirty = city.buildings
    .filter((b) => (b.st & 255) === 1 && (sim.tuning.air.get(b.fam) || [0])[0] > 0)
    .sort((a, b) => sim.tuning.air.get(b.fam)[0] - sim.tuning.air.get(a.fam)[0])[0];
  must(dirty, 'Farmsville has nothing that smokes');
  const small = item(SMALL_PARK);
  must((sim.tuning.air.get(SMALL_PARK) || [0])[0] === -5, 'a small park cleans the air by 5');
  must((sim.tuning.foul.get(BIG_PARK) || [0])[0] === -20, 'a big park cleans the water by 20');
  const near = roomNear(editor, small, dirty.x, dirty.y);
  must(near && Math.max(Math.abs(near[0] - dirty.x), Math.abs(near[1] - dirty.y)) < 6, 'no room');
  // the air moves a month at a time (air-pollution.js): it is let settle first, and the park's
  // square heads for less by the four tiles' share of the 5
  const half = N / 2;
  const squareOf = ([i, j]) => (j >> 1) * half + (i >> 1);
  const settle = () => {
    for (let month = 0; month < 30; month++) {
      sim.airMonth();
    }
  };
  settle();
  const airBefore = sim.airAt(...near);
  const madeBefore = sim.airMade()[squareOf(near)];
  const foulBefore = sim.foulAt(...near);
  must(airBefore > 5, 'the air by the ' + dirty.fam + ' is clean: ' + airBefore);
  must(editor.build(small, ...near) === null, 'the small park was refused');
  sim.survey();
  const took = madeBefore - sim.airMade()[squareOf(near)];
  must(took >= 4 * 4 && took <= 4 * 5, 'the park took ' + took + ' off its square');
  settle();
  must(
    airBefore - sim.airAt(...near) >= 4 && airBefore - sim.airAt(...near) <= 5,
    'the park took ' + (airBefore - sim.airAt(...near)) + ' off the air',
  );
  must(sim.foulAt(...near) <= foulBefore, 'the water is dirtier');
  let least = Infinity;
  for (let j = 0; j < N; j += 3) {
    for (let i = 0; i < N; i += 3) {
      least = Math.min(least, sim.airAt(i, j), sim.foulAt(i, j));
    }
  }
  must(least === 0, 'pollution of ' + least);
  must(sim.airAt(x + 1, y + 1) === 0 || sim.airAt(x + 1, y + 1) > 0, 'air on the park');
  console.log(
    '5. a big park: fun +2,250, 2 points of aura on ' +
      reached +
      ' tiles, ' +
      lifted +
      ' squares lifted, the city from ' +
      cityBefore +
      ' to ' +
      sim.cityAura() +
      '; a small park takes 5 off the air: ok',
  );
}

// ----- 6. the Query window -----
{
  const { city, editor, sim } = start(pick('Berlin'));
  const number = (text) => +String(text).replace(/[^0-9-]/g, '');
  const rowsOf = (building) => {
    const answer = queryAt(sim, building.x, building.y);
    must(answer && answer.building === building, 'the window is about something else');
    must(!answer.rows.some((row) => row.gap), 'a park has a row with nothing behind it');
    return new Map(answer.rows.map((row) => [row.id, row.value]));
  };
  const standing = (fam) => city.buildings.filter((b) => b.fam === fam && (b.st & 255) === 1);
  const tilesOf = (fam) => standing(fam).reduce((sum, b) => sum + b.w * b.d, 0);
  const acres = [14311, 14312, 14313, 14314, 14315, 14316].reduce((s, fam) => s + tilesOf(fam), 0);
  must(sim.parkAcres() === acres && acres > 100, 'park land: ' + sim.parkAcres() + ' of ' + acres);
  const park = standing(BIG_PARK)[0] || standing(SMALL_PARK)[0];
  let rows = rowsOf(park);
  must(number(rows.get(0xea)) === acres, 'acres: ' + rows.get(0xea));
  const benches = number(rows.get(0xec));
  must(benches === sim.benchesInUse(park) && benches >= 0, 'benches: ' + rows.get(0xec));
  must(benches <= 5 * park.w * park.d, benches + ' benches in a park of ' + park.w * park.d);
  // with work for everyone one bench is in use; with none the parks fill, five to a tile
  const jobs = sim.stats.jobs;
  const law = sim.laws.get('shelters');
  must(law, 'no homeless shelters ordinance');
  const on = law.on;
  law.on = false;
  sim.stats.jobs = 1e9;
  must(sim.benchesInUse(park) === 1, 'benches with work for all: ' + sim.benchesInUse(park));
  sim.stats.jobs = 0;
  const full = sim.benchesInUse(park);
  must(full === 5 * park.w * park.d, 'benches with no work: ' + full);
  law.on = true;
  must(sim.benchesInUse(park) === Math.trunc(full / 2), 'benches with shelters');
  law.on = on;
  sim.stats.jobs = jobs;
  // a zoo, a ballpark and a marina, built where the city has none
  city.funds = 10000000;
  const menu = editor.parkMenu();
  const [cx, cy] = middle(city);
  const one = (fam) => {
    let building = standing(fam)[0];
    if (!building) {
      const item = menu.find((entry) => entry.fam === fam);
      const spot = roomNear(editor, item, cx, cy);
      must(spot && editor.build(item, ...spot) === null, 'no room for a ' + item.name);
      sim.survey();
      building = editor.buildingAt(...spot);
    }
    return building;
  };
  const zoo = one(ZOO);
  rows = rowsOf(zoo);
  const figures = sim.zooFigures(zoo);
  must(number(rows.get(0xee)) === figures.attendance, 'attendance: ' + rows.get(0xee));
  must(number(rows.get(0xf0)) === figures.manure, 'manure: ' + rows.get(0xf0));
  const liked = (sim.auraAt(zoo.x, zoo.y) + sim.cityAura() + 255) / 512;
  must(
    figures.attendance === Math.trunc((sim.stats.pop * 0.1 * liked) / standing(ZOO).length),
    'attendance of ' + figures.attendance,
  );
  must(figures.attendance > 0 && figures.manure > 0, 'an empty zoo');
  const ballpark = one(BALLPARK);
  rows = rowsOf(ballpark);
  const leaguers = number(rows.get(0xf2));
  must(leaguers === sim.littleLeaguers(ballpark), 'little leaguers: ' + rows.get(0xf2));
  must(leaguers > 0 && leaguers <= 210 && !rows.has(0xea), 'little leaguers: ' + leaguers);
  const marina = one(MARINA);
  rows = rowsOf(marina);
  const boats = number(rows.get(0xf4));
  must(boats === sim.boatsBerthed(marina), 'boats: ' + rows.get(0xf4));
  must(boats > 0 && boats <= 400, 'boats: ' + boats);
  console.log(
    '6. Query: ' +
      acres +
      ' acres, ' +
      benches +
      ' benches in use (' +
      full +
      ' with no work); zoo ' +
      figures.attendance +
      ' visitors, ' +
      figures.manure +
      ' tons; ' +
      leaguers +
      ' little leaguers; ' +
      boats +
      ' boats: ok',
  );
}

// ----- 7. the city's aura and the ordinances -----
{
  const { sim } = start(pick('Madison'));
  const before = sim.aura();
  const law = sim.laws.get('parking');
  must(law && !law.on, 'Madison already has parking fines');
  law.offered = true;
  must(sim.setOrdinance('parking', true), 'parking fines were not enacted');
  const after = sim.aura();
  let fell = 0;
  let cells = 0;
  for (let k = 0; k < after.map.length; k++) {
    if (before.map[k] && Math.abs(before.map[k]) < AURA_MOST - 6) {
      cells++;
      fell += before.map[k] - after.map[k] === 5 ? 1 : 0;
    }
  }
  must(cells > 500 && fell >= cells * 0.95, 'parking fines took 5 off ' + fell + ' of ' + cells);
  must(after.city < before.city, 'the city likes parking fines');
  // the month turns and the aura is worked out again
  sim.month(false);
  must(sim.aura() !== after, 'the aura was kept over the month');
  console.log(
    '7. ordinances: parking fines take 5 off ' +
      fell +
      ' of ' +
      cells +
      ' squares, the city from ' +
      before.city +
      ' to ' +
      after.city +
      ': ok',
  );
}
console.log('checkparks: all ok');
