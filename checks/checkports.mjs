// Exercises airports and seaports (sim/transport/ports.js, motion/craft.js) without a browser
// (docs/systems/PORTS-NOTES.md).
//  1. The game's tables.  The four port families give every part the rules ask for (runway start,
//     end and middle, landing strip, crossing, tarmac; tower, terminal, hangar, sheds; sea wall,
//     the two pier bases and piers; the two lists of dock buildings); the air traffic manager
//     allows 3 planes of 4 kinds, each with its 144 drawings, and 5 helicopters with four sets of
//     144; the four ship producers give ships with 144 drawings, the battleship from the two a
//     Military Base calls for, and the wakes have five sets of them.
//  2. The saved cities' ports, held against the rules.  Every runway is 5 to 10 tiles of the
//     start, middle and end pieces turned as the rule lays them, with crossings at both ends and
//     tarmac between on the next row and the landing strip, turned, on the row after.  Every
//     terminal has a landing strip beside it and a runway and a tower reaching it; every tower,
//     shed, walkway and parked plane a runway reaching it; every hangar a runway or a strip
//     beside it (all but the ones listed in the notes).  Every pier base has four piers out from
//     it, turned with it, and stands at the water's level; every sea wall faces away from the
//     seaport's land.  Every dock building in a seaport zone is served by a pier.  A ship can
//     reach every pier's last tile, bridges in the way or not.  The water each file keeps closed
//     to ships is its pier bases and marinas and no bridge; ships pass under the bridges here.
//  3. Growth.  In the three starter towns with empty port zones, 60 days grow an airport with a
//     runway, a tower and terminals by the strip, and seaports with piers out to open water and
//     dock buildings that piers serve; every piece stands occupied at once.  A port tile with no
//     water grows nothing.  The full ports of the saved cities stay as they are for 30 days.
//  4. Decline.  With its piers gone, a seaport's dock buildings are abandoned within 30 days.
//  5. Trips.  An airport's tiles and the Spaceport's are a place for a trip to the shops to end, a
//     seaport's one to go to work in industry; and trips start from them, as from shops and
//     industry (the game's cities keep a last trip for their tiles: gap piece 5b).
//  6. Planes and ships.  A runway has its first plane coming in within 10 seconds, never more
//     than 3, and they land, park and take off; a seaport sends one ship at a time by a way of at
//     least 10 tiles, and it comes in to lie off its berth.  Both are in the list for drawing from zoom
//     3/5 in, no runway hides them and a pier may; the sound engine is handed both with their sounds
//     (an aircraft's loop, the ship's), a plane in the air above its ground.
//  7. Helicopters and the battleship.  The number of helicopters by population follows the game's
//     rule; none fly before 1936; over ten minutes they come in at the edges, never more than
//     allowed, circle, wander and leave, and are in the list for drawing with their rotor turning.
//     Ships include the battleship only while a Military Base stands.
//  8. The game's ways over the sea and its ships (sim/transport/ports.js seaDistance, seaWay;
//     craft.js). The figure is 1 on the edge water and every other tile of water has a neighbour
//     with less; deep water is crossed at twice the pace; a way goes down the figures to 1.
//     Sacramento's seaports are one to each pier tile with no other in its row or column within 10
//     tiles, each berth 5 past its pier base and 1 to the side; a ship comes in to 6 tiles and its
//     length from the berth, lies there, turns about at the 7th tile, lies there and leaves by the
//     far end; one seaport in two has a ship ready to leave when it is made.  The wakes go by
//     length: none behind the tanker and the battleship, the small one behind the barge.  A pier
//     base and a marina put down here close their water in the city's own bits.
//  9. Under a bridge.  A ship on the water under a bridge of each kind the saved cities have over
//     open water (road, railroad, highway, and the power line over water) is hidden where the
//     bridge's picture covers it, and so is one behind it; one in front shows over it; something
//     that rides on the bridge (not on the water) shows over it too.
// 10. Round what stands in the water.  The pieces that stand in the water are those whose picture
//     reaches the water inside their tile in some turn.  Berlin's boats are never on a tile that is
//     not open to them, a pier among them, and some pass under a bridge; the game's own boats may
//     sail over a pier.  Liverpool's ships' ways cross no pier or pillar, where some of the game's
//     ways do.  A pier hides a boat behind it and not one in front of it.
// usage: node checks/checkports.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import {
  HELI_MAKER,
  HELI_YEAR,
  PLANES_MOST,
  SHIP_PATH,
  SHIP_MAKERS,
  STANDING_PIECES,
  WAKES,
} from '../src/motion/rules.js';
import { paintMovers } from '../src/motion/paint.js';
import { Scene } from '../src/render/scene.js';
import { Surface } from '../src/render/surface.js';
import { ABANDONED, OCCUPIED } from '../src/sim/rules.js';
import { MARINA } from '../src/sim/growth/parks.js';
import { AIRPORT, AIR_ZONE, SEAPORT, SEA_ZONE } from '../src/sim/transport/ports.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const open = (f, opts = {}) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7, ...opts });
  return { city, editor, sim };
};
const start = (word) => open(files.find((p) => path.basename(p).startsWith(word)));
const ports = (city) => city.buildings.filter((b) => b.fam === AIRPORT || b.fam === SEAPORT);
const report = {};

// ----- 1. the game's tables -----
{
  const { sim } = start('Riverfront');
  const p = sim.parts;
  must(p.ok, 'the port families lack a part');
  must(
    p.start === 11012 && p.end === 11011 && p.middle === 11010 && p.strip === 221,
    'the runway parts are not the game runway pieces',
  );
  must(p.cross === 222 && p.tarmac === 11014 && p.tower === 225, 'crossing, tarmac or tower');
  must(p.terminals.join() === '227' && p.hangar === 246, 'terminal or hangar');
  must(p.sheds.length === 5 && p.wall === 9279, 'sheds or sea wall');
  must(p.docksA.join() === '224,240,9042' && p.docksB.join() === '242,9043,9044', 'dock lists');
  const air = assets.airMakers.get(1);
  must(air && air.most === PLANES_MOST && air.list.length === 4, 'the air traffic manager');
  const pictures = (type, count = 144) => {
    const info = assets.vehicleInfo.get(type);
    const o = info && assets.occupant(0x57e, info.id);
    const table = o && assets.spriteTable(o.get(0x67)[0]);
    return !!table && table.entries.length === count;
  };
  must(
    air.list.every((t) => pictures(t)),
    'a plane lacks its drawings',
  );
  const heli = assets.airMakers.get(HELI_MAKER);
  must(heli && heli.most === 5 && heli.list.join() === '76', 'the helicopter record');
  must(pictures(76, 576), 'the helicopter lacks its four sets of drawings');
  must(
    SHIP_MAKERS.map((m) => assets.carMakers.get(m).list.some(([t]) => t === 69)).join() ===
      'false,false,true,true',
    'the battleship is not in the producers a Military Base calls for',
  );
  for (const maker of SHIP_MAKERS) {
    must(
      assets.carMakers.get(maker).list.every(([t]) => pictures(t)),
      'a ship of producer ' + maker + ' lacks its drawings',
    );
  }
  must(
    WAKES.every((t) => pictures(t, 720)),
    'a wake lacks its five sets of drawings',
  );
  console.log('1. the game tables: ok');
}

// ----- 2. the saved cities' ports -----
{
  const sums = {};
  const add = (key, ok) => {
    sums[key] = sums[key] || [0, 0];
    sums[key][0]++;
    if (ok) {
      sums[key][1]++;
    }
  };
  for (const f of files) {
    const { city, sim } = open(f);
    if (!ports(city).length) {
      continue;
    }
    sim.portList();
    sim.portMap();
    const p = sim.parts;
    const at = (x, y) => sim.portOn(x, y);
    const typeAt = (x, y) => (at(x, y) ? p.type.get(at(x, y).id) : 0);
    const beside = (b, test) => {
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        for (let j = 0; j < b.d; j++) {
          for (let i = 0; i < b.w; i++) {
            const o = at(b.x + i + dx, b.y + j + dy);
            if (o && o !== b && test(o)) {
              return true;
            }
          }
        }
      }
      return false;
    };
    for (const b of ports(city)) {
      const type = p.type.get(b.id);
      const turn = b.pos >>> 30;
      const bits = sim.portBits(b.x, b.y);
      if (
        b.fam === AIRPORT &&
        type === 1 &&
        typeAt(b.x - 1, b.y) !== 1 &&
        typeAt(b.x, b.y - 1) !== 1
      ) {
        const flat = typeAt(b.x + 1, b.y) === 1;
        const [ux, uy] = flat ? [1, 0] : [0, 1];
        let len = 0;
        while (typeAt(b.x + ux * len, b.y + uy * len) === 1) {
          len++;
        }
        let side = 0;
        for (const s of [1, -1]) {
          if (typeAt(b.x + uy * s, b.y + ux * s) === 3) {
            side = s;
          }
        }
        let ok = len >= 5 && len <= 10 && side !== 0;
        for (let i = 0; i < len && ok; i++) {
          const last = i === len - 1;
          const r = at(b.x + ux * i, b.y + uy * i);
          const want = i === 0 ? p.start : last ? (flat ? p.start : p.end) : p.middle;
          const wantTurn = !flat ? 0 : i === 0 ? 3 : last ? 1 : 3;
          const c = at(b.x + ux * i + uy * side, b.y + uy * i + ux * side);
          const s = at(b.x + ux * i + uy * side * 2, b.y + uy * i + ux * side * 2);
          ok =
            r.id === want &&
            r.pos >>> 30 === wantTurn &&
            !!c &&
            c.id === (i === 0 || last ? p.cross : p.tarmac) &&
            !!s &&
            s.id === p.strip &&
            s.pos >>> 30 === (flat ? 0 : 3);
        }
        add('runway', ok);
      }
      if (b.fam === AIRPORT && type === 5) {
        add('terminal', beside(b, (o) => p.type.get(o.id) === 2) && (bits & 3) === 3);
      }
      if (b.fam === AIRPORT && (type === 4 || p.sheds.includes(b.id))) {
        add(type === 4 ? 'tower' : 'shed', bits & 1);
      }
      if (b.fam === AIRPORT && type === 6) {
        add(
          'hangar',
          beside(b, (o) => [1, 2].includes(p.type.get(o.id))),
        );
      }
      if (b.fam === SEAPORT && type === 8) {
        let ok = false;
        for (const [dx, dy, id, r] of [
          [0, -1, p.base[0], 2],
          [1, 0, p.base[1], 0],
          [0, 1, p.base[0], 0],
          [-1, 0, p.base[1], 2],
        ]) {
          let n = 0;
          while (n < 4) {
            const o = at(b.x + dx * (n + 1), b.y + dy * (n + 1));
            if (!o || p.type.get(o.id) !== 9 || o.pos >>> 30 !== r) {
              break;
            }
            n++;
          }
          ok ||= n === 4 && b.id === id && turn === r && b.z === city.waterAt(b.x, b.y);
          // a ship can reach the pier's last tile, the fifth out from the land, as the rule
          // asks, bridges in its way or not (Frankfurt's six piers all lie behind bridges)
          if (n === 4) {
            const ex = b.x + dx * 4;
            const ey = b.y + dy * 4;
            add('pier end', !!sim.seaMap()[ey * city.N + ex]);
          }
        }
        add('pier', ok);
      }
      if (b.fam === SEAPORT && type === 7) {
        add(
          'sea wall',
          b.z === city.waterAt(b.x, b.y) &&
            [
              [0, 1, 2],
              [-1, 0, 1],
              [0, -1, 0],
              [1, 0, 3],
            ].some(([dx, dy, r]) => city.zoneAt(b.x + dx, b.y + dy) === SEA_ZONE && turn === r),
        );
      }
      if (b.fam === SEAPORT && city.zoneAt(b.x, b.y) === SEA_ZONE) {
        add('dock served', sim.pierServes(b.x, b.y));
      }
    }
  }
  // The game's own list of water closed to ships, kept in each file: it holds the pier bases and
  // the marinas' tiles and nothing else that stands (nine tiles of open water in one file, where
  // a marina stood), and no tile of a bridge or a power line over water.
  {
    let closed = 0;
    let stray = 0;
    let crossings = 0;
    let under = 0;
    for (const f of files) {
      const { city, editor, sim } = open(f);
      const p = sim.parts;
      for (let y = 0; y < city.N; y++) {
        for (let x = 0; x < city.N; x++) {
          const b = editor.buildingAt(x, y);
          const closes = !!b && (b.fam === MARINA || (b.fam === SEAPORT && p.type.get(b.id) === 8));
          const saved = city.blockedAt(x, y);
          must(!closes || saved, 'a pier base or marina the file leaves open: ' + f);
          must(!saved || closes || (!b && !editor.pieceAt(x, y)), 'a closed tile: ' + f);
          closed += saved ? 1 : 0;
          stray += saved && !closes ? 1 : 0;
          if (editor.pieceAt(x, y) && editor.wet(x, y)) {
            crossings++;
            must(!saved, 'a crossing over water closed to ships: ' + f);
            // and this build's own map lets a ship under it
            under += sim.seaMap()[y * city.N + x] ? 1 : 0;
          }
        }
      }
    }
    must(closed > 800 && stray <= 9 && crossings > 3000, 'the closed water of the saved cities');
    must(under > 1900, "the sea map stops at the saved cities' bridges");
    report.closed = { closed, stray, crossings, under };
  }
  // Seoul keeps a second landing strip with no runway beside it (a runway taken off): its six
  // terminals and 26 sheds are out of every runway's reach; Sacramento's second hangar stands
  // where the game's own hangar (11016, of no port family) is beside it
  const allowed = { terminal: 12, shed: 52, hangar: 1 };
  for (const [key, [all, ok]] of Object.entries(sums)) {
    must(
      all - ok <= (allowed[key] || 0),
      all - ok + ' of ' + all + ' ' + key + 's break the rules',
    );
  }
  report.saved = Object.fromEntries(Object.entries(sums).map(([k, [a, o]]) => [k, o + '/' + a]));
  console.log('2. the saved ports:', JSON.stringify(report.saved));
}

// ----- 3. growth -----
{
  const grown = {};
  for (const word of ['Riverfront', 'Checkerboard', 'Railroad']) {
    const { city, sim } = start(word);
    must(!ports(city).length, word + ' has a port already');
    for (let d = 0; d < 60; d++) {
      sim.step();
    }
    const made = ports(city);
    must(
      made.every((b) => (b.st & 255) === OCCUPIED),
      'a port piece is not occupied',
    );
    const count = (test) => made.filter(test).length;
    const p = sim.parts;
    if (word === 'Riverfront') {
      must(count((b) => b.id === p.start) >= 1, 'no runway grew at ' + word);
      must(count((b) => b.id === p.middle) >= 3, 'the runway is short at ' + word);
      must(count((b) => b.id === p.tower) === 1, 'no tower at ' + word);
      must(count((b) => p.terminals.includes(b.id)) >= 2, 'no terminals at ' + word);
    } else {
      const piers = made.filter((b) => p.pier.includes(b.id));
      must(piers.length >= 4, 'no pier grew at ' + word);
      must(
        piers.every((b) => b.z === city.waterAt(b.x, b.y)),
        'a pier is not at the water level',
      );
      const docks = made.filter((b) => city.zoneAt(b.x, b.y) === SEA_ZONE);
      must(docks.length >= 4, 'no dock buildings at ' + word);
      must(
        docks.every((b) => sim.pierServes(b.x, b.y)),
        'a dock building no pier serves at ' + word,
      );
    }
    grown[word] = made.length;
  }
  // no water, no port
  {
    const { city, sim } = start('Riverfront');
    sim.watered.fill(0);
    sim.portList();
    sim.portMap();
    for (const k of sim.portTiles) {
      const x = k % city.N;
      sim.portCell(x, (k - x) / city.N, AIR_ZONE);
    }
    must(!ports(city).length, 'an airport grew without water');
  }
  // the saved ports are full
  for (const word of ['Liverpool', 'Madrid']) {
    const { city, sim } = start(word);
    const before = ports(city).length;
    for (let d = 0; d < 30; d++) {
      sim.step();
    }
    must(ports(city).length === before, word + ' port changed');
    must(
      ports(city).every((b) => (b.st & 255) === OCCUPIED),
      'a port building of ' + word + ' was abandoned',
    );
  }
  report.grown = grown;
  console.log('3. growth:', JSON.stringify(grown));
}

// ----- 4. decline -----
{
  const { city, editor, sim } = start('Top of the World');
  city.buildings = city.buildings.filter((b) => !sim.parts.piers.has(b.id) || b.fam !== SEAPORT);
  editor.reindex();
  editor.changes++;
  for (let d = 0; d < 31; d++) {
    sim.step();
  }
  const docks = ports(city).filter((b) => city.zoneAt(b.x, b.y) === SEA_ZONE);
  must(docks.length > 0, 'the dock buildings were taken off');
  must(
    docks.every((b) => (b.st & 255) === ABANDONED),
    'a dock building with no pier is still at work',
  );
  report.declined = docks.length;
  console.log('4. decline: ' + docks.length + ' dock buildings abandoned without piers');
}

// ----- 5. trips -----
{
  const { city, sim } = start('Sacramento');
  const net = sim.network();
  const N = city.N;
  const ends = (fam, bit) =>
    ports(city)
      .filter((b) => b.fam === fam)
      .every((b) => net.serves[b.y * N + b.x] & bit);
  must(ends(AIRPORT, 2), 'an airport tile is no end for a trip to the shops');
  must(ends(SEAPORT, 4), 'a seaport tile is no end for a trip to work in industry');
  const from = (fam, kind) =>
    ports(city)
      .filter((b) => b.fam === fam && (b.st & 255) === OCCUPIED)
      .every((b) => net.sources.some(([s, k]) => s === b && k === kind));
  must(from(AIRPORT, 'c'), "an airport tile makes no trip as a shop's");
  must(from(SEAPORT, 'i'), "a seaport tile makes no trip as industry's");
  // the Spaceport too (Moscow has one)
  const moscow = start('Moscow');
  const space = moscow.city.buildings.find((b) => b.fam === 12350);
  const mnet = moscow.sim.network();
  must(space && mnet.serves[space.y * moscow.city.N + space.x] & 2, 'the Spaceport is no trip end');
  must(
    mnet.sources.some(([b, k]) => b === space && k === 'c'),
    'no trip starts at the Spaceport',
  );
  console.log('5. trips: ok');
}

// ----- 6. planes and ships -----
{
  const { city, editor, sim } = start('Sacramento');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  let most = 0;
  let landed = 0;
  let left = 0;
  let berthed = 0;
  let shipsMost = 0;
  const states = new Map();
  const heardSounds = new Set();
  let inAir = false;
  // ten minutes of planes and ships (the cars and people are left out, to be quick)
  for (let i = 0; i < 6000; i++) {
    motion.time += 0.1;
    motion.followCraft(0.1);
    for (const r of motion.runways) {
      most = Math.max(most, r.planes.length);
      for (const plane of r.planes) {
        const was = states.get(plane);
        if (was === 'landing' && plane.state === 'parked') {
          landed++;
        }
        states.set(plane, plane.state);
      }
    }
    for (const g of motion.harbours) {
      shipsMost = Math.max(shipsMost, g.ship ? 1 : 0);
      if (g.ship && g.ship.state === 'berthed' && !g.ship.counted) {
        g.ship.counted = true;
        berthed++;
        must(g.ship.way.length >= SHIP_PATH, 'a ship came by a way under 10 tiles');
      }
    }
    // what the sound engine is handed (sound/vehicles.js): each plane and ship with its sound
    if (i % 10 === 0) {
      for (const c of motion.craftHeard()) {
        heardSounds.add(c.sounds[0]);
        if (c.key.state === 'parked') {
          must(c.h === c.ground, 'a parked plane in the air for its sound');
        } else if (c.key.state === 'landing' || c.key.state === 'leaving') {
          inAir = inAir || c.h > c.ground;
        }
      }
    }
    if (i === 105) {
      must(
        motion.runways.every((r) => r.planes.some((p) => p.state === 'landing')),
        'no plane came in within 10 seconds',
      );
    }
  }
  for (const [plane, state] of states) {
    if (state === 'leaving' && !motion.runways.some((r) => r.planes.includes(plane))) {
      left++;
    }
  }
  must(motion.runways.length === 1 && motion.harbours.length === 3, 'Sacramento runways or piers');
  must(most <= PLANES_MOST, most + ' planes at one runway');
  must(landed >= 1 && left >= 1, 'no plane landed or took off');
  must(berthed >= 1, 'no ship reached its pier');
  must(shipsMost <= 1, 'two ships at one seaport');
  must(
    heardSounds.has(153) && [131, 132, 133].some((n) => heardSounds.has(n)) && inAir,
    'the planes and ships the sound engine hears: ' + [...heardSounds].join(),
  );
  // drawn from zoom 3/5 in, hidden by no runway or pier
  const craft = motion.craftList().length;
  for (const zoom of [1, 2, 3, 4]) {
    const scene = new Scene(city, assets, zoom, 0, {});
    const list = motion.movers(scene, -1e6, -1e6, 1e6, 1e6).filter((m) => m.over);
    must(
      zoom >= 2 ? list.length >= 1 && list.length <= craft : !list.length,
      list.length + ' planes and ships drawn at zoom ' + zoom,
    );
    must(
      list.every((m) => m.over.has(sim.parts.strip) && !m.over.has(sim.parts.pier[0])),
      'a runway would hide a plane or ship, or a pier would not',
    );
  }
  report.craft = { landed, left, berthed, most };
  console.log('6. planes and ships:', JSON.stringify(report.craft));
}

// ----- 7. helicopters and the battleship -----
{
  const { city, editor, sim } = start('Sacramento');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const table = [
    [2999, 0],
    [3000, 1],
    [19999, 1],
    [20000, 2],
    [49999, 2],
    [50000, 3],
    [80000, 4],
    [110000, 5],
    [2000000, 5],
  ];
  for (const [pop, n] of table) {
    must(motion.helicoptersMost(pop) === n, pop + ' people: ' + motion.helicoptersMost(pop));
  }
  const pop = sim.stats.pop;
  const most = motion.helicoptersMost(pop);
  must(most >= 1, 'Sacramento has too few people for a helicopter: ' + pop);
  // none before 1936
  const today = sim.date;
  Object.defineProperty(sim, 'date', { value: { ...today, y: HELI_YEAR - 1 }, configurable: true });
  for (let i = 0; i < 300; i++) {
    motion.time += 0.1;
    motion.followHelicopters(0.1);
  }
  must(!motion.helis.length, 'a helicopter before 1936');
  delete sim.date;
  must(sim.date.y >= HELI_YEAR, 'Sacramento is before 1936');
  const N = city.N;
  let high = 0;
  let circled = 0;
  let left = 0;
  let came = 0;
  const seen = new Set();
  const frames = new Set();
  for (let i = 0; i < 6000; i++) {
    motion.time += 0.1;
    const before = new Set(motion.helis);
    motion.followHelicopters(0.1);
    for (const h of motion.helis) {
      if (!seen.has(h)) {
        seen.add(h);
        came++;
        must(Math.min(h.x, h.y, N - h.x, N - h.y) < 0.2, 'a helicopter came in away from the edge');
      }
      if (h.round) {
        circled++;
      }
      must(
        h.x >= -0.5 && h.y >= -0.5 && h.x <= N + 0.5 && h.y <= N + 0.5,
        'a helicopter off the map',
      );
    }
    for (const h of before) {
      if (!motion.helis.includes(h)) {
        left++;
      }
    }
    high = Math.max(high, motion.helis.length);
    for (const c of motion.craftList()) {
      if (c.art === assets.vehicleInfo.get(76).id) {
        frames.add(c.frame);
      }
    }
  }
  must(high >= 1 && high <= most, high + ' helicopters at once, of ' + most + ' allowed');
  must(came >= 2 && left >= 1 && circled > 0, 'helicopters did not come, circle and go');
  must(frames.size === 4, 'the rotor showed ' + frames.size + ' drawings');
  // the battleship: Sacramento has a Military Base
  const battleship = assets.vehicleInfo.get(69).id;
  const ships = () => {
    const arts = new Set();
    motion.craftSurvey();
    for (let i = 0; i < 200; i++) {
      for (const g of motion.harbours) {
        g.ship = null;
        g.due = 0;
      }
      motion.followShips(0.1);
      for (const g of motion.harbours) {
        if (g.ship) {
          arts.add(g.ship.art);
        }
      }
    }
    return arts;
  };
  must(
    city.buildings.some((b) => b.fam === 11002),
    'Sacramento has no Military Base',
  );
  const got = ships();
  must(got.has(battleship), 'no battleship with a Military Base');
  for (const b of city.buildings.filter((b) => b.fam === 11002)) {
    b.fam = -1;
  }
  must(!ships().has(battleship), 'a battleship with no Military Base');
  report.helicopters = { pop, most, high, came, left };
  console.log('7. helicopters and the battleship:', JSON.stringify(report.helicopters));
}

// ----- 8. the game's ways over the sea, and its ships -----
{
  const { city, editor, sim } = start('Sacramento');
  const N = city.N;
  const dist = sim.seaDistance();
  const sea = sim.seaMap();
  let edge = 0;
  let lonely = 0;
  let deepSteps = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      const d = dist[k];
      must((d !== 0xffff) === !!sea[k], 'the sea map and the figures disagree');
      if (d === 0xffff || d === 1) {
        edge += d === 1 ? 1 : 0;
        must(d !== 1 || x === 0 || y === 0 || x === N - 1 || y === N - 1, 'a 1 off the edge');
        continue;
      }
      const less = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => {
        const nx = x + dx;
        const ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < N && ny < N && dist[ny * N + nx] < d;
      });
      lonely += less ? 0 : 1;
      deepSteps += (d - 2) % 4 >= 2 ? 1 : 0;
    }
  }
  must(edge > 0 && lonely === 0, 'figures with no way down: ' + lonely);
  must(deepSteps > 0, 'no deep water in the figures');
  const motion = new Motion(city, assets, editor, sim, { seed: 9 });
  motion.craftSurvey();
  const pierAt = (x, y) =>
    city.buildings.some(
      (b) => b.fam === SEAPORT && b.x === x && b.y === y && sim.parts.type.get(b.id) === 9,
    );
  for (const g of motion.harbours) {
    must(pierAt(g.x, g.y), 'a seaport not on a pier tile');
    must(g.berth && sea[g.berth[1] * N + g.berth[0]], 'a berth off the sea: ' + g.berth);
    const way = motion.shipWay(g);
    must(way && way.length >= 10 && way.length <= 256, 'no way from a berth');
    must(way[0] === g.berth[1] * N + g.berth[0], 'the way does not start at the berth');
    // the way round what stands in the water where there is one (section 10), else the game's
    const closed = motion.craftClosed;
    const round = closed && sim.seaWay(g.berth[0], g.berth[1], 256, closed);
    const figures = round && round.length >= 10 ? sim.seaDistance(closed) : dist;
    for (let i = 1; i < way.length; i++) {
      must(figures[way[i]] < figures[way[i - 1]], 'a way that does not go down');
    }
    must(
      figures[way[way.length - 1]] === 1 || way.length === 256,
      'a way that ends short of the edge',
    );
  }
  const others = motion.harbours.filter((g, i) =>
    motion.harbours.some(
      (h, j) =>
        j < i &&
        (h.x === g.x || h.y === g.y) &&
        Math.abs(h.x - g.x) <= 10 &&
        Math.abs(h.y - g.y) <= 10,
    ),
  );
  must(others.length === 0, 'two seaports in one row of piers');
  // a ship's life: in to its stop, lie there, turn about, lie there, out
  const g = motion.harbours[0];
  g.ship = null;
  g.opened = true;
  g.due = motion.time;
  const seen = [];
  for (let i = 0; i < 20000 && (seen.length < 4 || g.ship); i++) {
    motion.time += 0.1;
    motion.followShips(0.1);
    const ship = g.ship;
    if (ship && seen[seen.length - 1] !== ship.state) {
      seen.push(ship.state);
      const spot = motion.craftAt(ship, { x: 0, y: 0, h: 0, dx: 0, dy: 0 });
      const at = (i) => [(ship.way[i] % N) + 0.5, Math.floor(ship.way[i] / N) + 0.5];
      if (ship.state === 'berthed') {
        const stop = 6 + (ship.length >> 8);
        const [x, y] = at(stop);
        must(Math.hypot(spot.x - x, spot.y - y) < 1, 'a ship stopped short of its place');
      }
      if (ship.state === 'turned') {
        const [x, y] = at(6);
        must(Math.hypot(spot.x - x, spot.y - y) < 1, 'a ship turned about elsewhere');
        const [nx, ny] = at(8);
        must(spot.dx * (nx - x) + spot.dy * (ny - y) > 0, 'a ship turned about facing in');
      }
    }
  }
  must(seen.join() === 'in,berthed,turned,out' && !g.ship, 'a ship went ' + seen.join());
  // ready to leave as the seaports are made: one in two
  let ready = 0;
  let tries = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const m = new Motion(city, assets, editor, sim, { seed });
    m.craftSurvey();
    m.followShips(0.1);
    for (const h of m.harbours) {
      tries++;
      ready += h.ship && h.ship.state === 'turned' ? 1 : 0;
    }
  }
  must(ready > tries * 0.3 && ready < tries * 0.7, ready + ' of ' + tries + ' ships ready');
  // the wakes by length
  const wakeArt = (type) => {
    const info = assets.vehicleInfo.get(type);
    const n = info.length < 180 ? 0 : info.length < 680 ? WAKES[1] : WAKES[0];
    return n ? assets.vehicleInfo.get(n).id : null;
  };
  must(wakeArt(71) === null && wakeArt(69) === null && wakeArt(70) !== null, "the ships' wakes");
  const sent = new Map();
  for (let i = 0; i < 200; i++) {
    g.ship = null;
    g.due = 0;
    motion.followShips(0.1);
    if (g.ship) {
      sent.set(g.ship.type, g.ship.wake);
    }
  }
  for (const [type, wake] of sent) {
    must(wake === wakeArt(type), 'ship ' + type + ' has the wrong wake');
  }
  // a pier base and a marina close their water in the city's bits
  const before = city.blocked.slice();
  const marina = editor.catalogue().find((item) => item.fam === MARINA);
  let put = null;
  for (let y = 4; y < N - 4 && !put; y++) {
    for (let x = 4; x < N - 4 && !put; x++) {
      if (sea[y * N + x] && !editor.whyNotBuild(marina, x, y)) {
        put = [x, y];
      }
    }
  }
  must(put, 'nowhere to put a marina');
  editor.free = true;
  must(editor.build(marina, put[0], put[1]) === null, 'the marina was not built');
  must(city.blockedAt(put[0], put[1]), 'a new marina leaves its water open');
  sim.survey();
  must(!sim.seaMap()[put[1] * N + put[0]], 'ships may sail over a new marina');
  editor.undo();
  must(
    city.blocked.every((v, i) => v === before[i]),
    "undo leaves the marina's bits",
  );
  report.sea = { edge, deepSteps, harbours: motion.harbours.length, ready: ready + '/' + tries };
  console.log('8. the ways over the sea and the ships:', JSON.stringify(report.sea));
}
// ----- 9. under a bridge -----
{
  const NET = 0xa317745f;
  const SPANS = [16003, 16004, 16007, 17003, 17204, 17106];
  const familyOf = (piece) => {
    const occupant = assets.occupant(NET, piece.id);
    return occupant && occupant.get(0x65) ? occupant.get(0x65)[0] : 0;
  };
  // A ship's pixels that fall on a bridge's picture, and how many of those show, with the ship
  // `offset` tiles across the bridge from `piece`: on the water (afloat) or riding (not).
  const trial = (city, piece, across) => {
    const editor = new Editor(city, assets);
    const motion = new Motion(city, assets, editor, null, { seed: 5 });
    motion.craftSurvey();
    const scene = new Scene(city, assets, 4, 0, {});
    scene.build();
    const h = city.waterAt(piece.x, piece.y);
    const [cx, cy] = scene.point(piece.x + 0.5, piece.y + 0.5, h);
    const W = 700;
    const H = 400;
    const surf = new Surface(W, H, Math.round(cx - W / 2), Math.round(cy - H * 0.6));
    surf.own = new Int32Array(W * H);
    const visible = scene.render(surf);
    const art = motion.shipMade().art;
    const paint = (offset, afloat) => {
      const x = piece.x + 0.5 + across[0] * offset;
      const y = piece.y + 0.5 + across[1] * offset;
      motion.craftList = () => [
        { x, y, h, dx: across[0], dy: across[1], ground: h, art, fade: 1, afloat },
      ];
      const list = motion.movers(scene, surf.ox, surf.oy, surf.ox + W, surf.oy + H);
      const px = surf.px.slice();
      paintMovers(px, W, H, surf.ox, surf.oy, surf.own, W, H, surf.ox, surf.oy, visible, list);
      // the ship: the one craft in the list (the only mover the runways and piers do not hide)
      const m = list.find((mover) => mover.over === motion.flatPieces);
      let over = 0;
      let shown = 0;
      for (let r = 0; r < m.sprite.h; r++) {
        for (let c = 0; c < m.sprite.w; c++) {
          const sx = m.x + c - surf.ox;
          const sy = m.y + r - surf.oy;
          const tag = sx >= 0 && sy >= 0 && sx < W && sy < H ? surf.own[sy * W + sx] : 0;
          if (m.sprite.px[r * m.sprite.w + c] >>> 24 && tag > 0 && visible[tag - 1].item.span) {
            over++;
            shown += px[sy * W + sx] !== surf.px[sy * W + sx] ? 1 : 0;
          }
        }
      }
      return { over, shown };
    };
    // a ship's place is its bow: its picture trails back from there about two and a half tiles
    return {
      under: paint(0, true),
      behind: paint(-2, true),
      half: paint(1.5, true),
      front: paint(3.5, true),
      riding: paint(0, false),
    };
  };
  // for each kind, the first piece in the saved cities with its neighbours along the bridge of its
  // kind and open water two tiles each way across it where a ship by it falls on its picture (a
  // power line's wires are high: a ship under them need not reach them, or a tower may stand in
  // front)
  const found = new Map();
  for (const file of files) {
    if (found.size === SPANS.length) {
      break;
    }
    const city = new City(new Uint8Array(fs.readFileSync(file)));
    assets.use(city.sets);
    const kinds = new Map(city.nets[0].map((piece) => [piece.y * city.N + piece.x, piece]));
    const kindAt = (x, y) => {
      const piece = kinds.get(y * city.N + x);
      return piece ? familyOf(piece) : 0;
    };
    // open water on all four corners of a tile
    const open = (x, y) =>
      x >= 0 &&
      y >= 0 &&
      x < city.N &&
      y < city.N &&
      [0, 1].every((i) =>
        [0, 1].every((j) => city.waterAt(x + i, y + j) > city.landAt(x + i, y + j)),
      );
    const tried = new Map();
    for (const piece of city.nets[0]) {
      const family = familyOf(piece);
      if (!SPANS.includes(family) || found.has(family) || (tried.get(family) || 0) >= 6) {
        continue;
      }
      const alongX =
        kindAt(piece.x - 1, piece.y) === family && kindAt(piece.x + 1, piece.y) === family;
      const alongY =
        kindAt(piece.x, piece.y - 1) === family && kindAt(piece.x, piece.y + 1) === family;
      const across = alongX ? [0, 1] : [1, 0];
      if (
        !(alongX || alongY) ||
        ![-2, -1, 0, 1, 2].every((o) => open(piece.x + across[0] * o, piece.y + across[1] * o))
      ) {
        continue;
      }
      tried.set(family, (tried.get(family) || 0) + 1);
      const seen = trial(city, piece, across);
      if (seen.under.over + seen.behind.over > 0) {
        found.set(family, { file, piece, seen });
      }
    }
  }
  must(found.size >= 4, 'too few kinds of bridge over open water in the saved cities');
  const counts = {};
  for (const [family, { file, piece, seen }] of found) {
    const { under, behind, half, front, riding } = seen;
    const where = ' (' + family + ', ' + path.basename(file) + ' ' + [piece.x, piece.y] + ')';
    must(under.shown === 0, 'a ship shows over the bridge it is under' + where);
    must(behind.shown === 0, 'a ship shows over the bridge in front of it' + where);
    must(
      front.over === 0 || front.shown > 0,
      'a ship in front of a bridge is hidden by it' + where,
    );
    // (a soft edge blended over a pixel of the same colour leaves it as it was)
    must(riding.shown > riding.over * 0.99, 'a bridge hides what rides on it' + where);
    counts[family] = [
      path.basename(file),
      under.over,
      behind.over,
      half.over + '/' + half.shown,
      front.over,
      riding.shown,
    ];
  }
  report.spans = counts;
  console.log('9. under a bridge:', JSON.stringify(counts));
}
// ----- 10. round what stands in the water -----
{
  const NET = 0xa317745f;
  const FAMILIES = new Set([16002, 16003, 16004, 16007, 17003, 17204, 17106]);
  const { city, editor, sim } = start('Berlin');
  // (a) the pieces that stand in the water are the ones whose picture reaches the water inside
  // their own tile, in any of their four turns
  const scene = new Scene(city, assets, 4, 0, {});
  scene.build();
  const ref = city.nets[0].find((n) => n.id === 0x58);
  const { tileWidth: tw, tileHeight: th } = scene;
  const standing = new Set();
  let looked = 0;
  for (let id = 0; id < 0x10000; id++) {
    const occupant = assets.occupant(NET, id);
    if (!occupant || !occupant.get(0x65) || !FAMILIES.has(occupant.get(0x65)[0])) {
      continue;
    }
    looked++;
    for (let turn = 0; turn < 4 && !standing.has(id); turn++) {
      const item = scene.item(NET, id, ref.x, ref.y, 1, 1, turn, 0, ref.z);
      const sprite = item && assets.sprite(item.picture);
      if (!sprite) {
        continue;
      }
      const r = scene.rect(item, sprite);
      let inside = 0;
      for (let y = 0; y < sprite.h; y++) {
        for (let x = 0; x < sprite.w; x++) {
          const X = r.x + x - item.cx;
          const Y = r.y + y - item.cy;
          if (
            sprite.px[y * sprite.w + x] >>> 24 &&
            Math.abs(X) / (tw / 2) + Math.abs(Y) / (th / 2) <= 1
          ) {
            inside++;
          }
        }
      }
      if (inside > 100) {
        standing.add(id);
      }
    }
  }
  const hex = (set) =>
    [...set]
      .sort((a, b) => a - b)
      .map((id) => id.toString(16))
      .join();
  must(
    hex(standing) === hex(STANDING_PIECES),
    'the pieces standing in the water are ' + hex(standing) + ', not ' + hex(STANDING_PIECES),
  );
  // (b) boats keep off what stands in the water and pass under the rest of a bridge; the game's
  // own boats stop only at the pier bases and the marinas
  const motion = new Motion(city, assets, editor, sim, { seed: 3 });
  const pier = city.buildings.find(
    (b) =>
      b.fam === SEAPORT &&
      sim.parts.pier.includes(b.id) &&
      motion.boatWater(b.x - 1, b.y) &&
      motion.boatWater(b.x + 1, b.y),
  );
  must(pier, 'no pier out in open water in Berlin');
  must(!motion.boatWater(pier.x, pier.y), 'a boat may sail over a pier');
  const game = new Motion(city, assets, editor, sim, { seed: 3, steerRound: false });
  must(game.boatWater(pier.x, pier.y), "the game's boats are kept off a pier");
  let frames = 0;
  let closed = 0;
  let under = 0;
  for (let i = 0; i < 3000; i++) {
    motion.tick(0.1);
    for (const boat of motion.boats) {
      const x = Math.floor(boat.x);
      const y = Math.floor(boat.y);
      frames++;
      closed += motion.boatWater(x, y) ? 0 : 1;
      under += editor.pieceAt(x, y) ? 1 : 0;
    }
  }
  must(frames > 1000, 'too few boats out in Berlin: ' + frames);
  must(closed === 0, 'a boat on a closed tile ' + closed + ' times');
  must(under > 0, 'no boat passed under a bridge or a power line');
  // (c) a ship's way goes round the piers and the pillars where the game's goes over them
  const liverpool = start('Liverpool');
  const sailing = new Motion(liverpool.city, assets, liverpool.editor, liverpool.sim, { seed: 3 });
  sailing.craftSurvey();
  let round = 0;
  let ways = 0;
  for (const g of sailing.harbours) {
    const way = sailing.shipWay(g);
    if (!way) {
      continue;
    }
    ways++;
    const theirs = liverpool.sim.seaWay(g.berth[0], g.berth[1], 256);
    must(
      way.every((k) => !sailing.craftClosed[k]),
      'a way over what stands in the water at ' + g.berth,
    );
    round += theirs.some((k) => sailing.craftClosed[k]) ? 1 : 0;
  }
  must(round > 0, "no game's way in Liverpool crosses a pier");
  // (d) a pier hides a boat behind it and not one in front of it
  const surf = (() => {
    const [cx, cy] = scene.point(pier.x + 0.5, pier.y + 0.5, city.waterAt(pier.x, pier.y));
    const W = 500;
    const H = 340;
    const out = new Surface(W, H, Math.round(cx - W / 2), Math.round(cy - H / 2));
    out.own = new Int32Array(W * H);
    out.visible = scene.render(out);
    return out;
  })();
  const art = assets.vehicleInfo.get(99).id;
  const hidden = (x, y, dx, dy) => {
    const h = city.waterAt(pier.x, pier.y);
    motion.craftList = () => [{ x, y, h, dx, dy, ground: h, art, fade: 1, afloat: true }];
    const { w, h: H, ox, oy, own, visible } = surf;
    const list = motion.movers(scene, ox, oy, ox + w, oy + H);
    const m = list.find((q) => q.afloat);
    const px = surf.px.slice();
    paintMovers(px, w, H, ox, oy, own, w, H, ox, oy, visible, [m]);
    let over = 0;
    let gone = 0;
    for (let r = 0; r < m.sprite.h; r++) {
      for (let c = 0; c < m.sprite.w; c++) {
        const sx = m.x + c - ox;
        const sy = m.y + r - oy;
        const tag = sx >= 0 && sy >= 0 && sx < w && sy < H ? own[sy * w + sx] : 0;
        if (m.sprite.px[r * m.sprite.w + c] >>> 24 === 255 && tag > 0) {
          const item = visible[tag - 1].item;
          if (item.ref && item.ref.fam === SEAPORT) {
            over++;
            gone += px[sy * w + sx] === surf.px[sy * w + sx] ? 1 : 0;
          }
        }
      }
    }
    return { over, gone };
  };
  // along the pier (it runs along y, with water on both sides), on the far side of it and on the
  // near side
  const behind = hidden(pier.x - 0.45, pier.y + 0.5, 0, 1);
  const before = hidden(pier.x + 1.45, pier.y + 2.5, 0, 1);
  must(behind.over > 0 && behind.gone > behind.over * 0.5, 'a pier does not hide a boat behind it');
  // (a pixel of the boat the same colour as the pier's under it counts as gone)
  must(before.over > 0 && before.gone < before.over * 0.01, 'a pier hides a boat in front of it');
  report.round = {
    standing: standing.size + '/' + looked,
    frames,
    under,
    ways,
    round,
    behind,
    before,
  };
  console.log('10. round what stands in the water:', JSON.stringify(report.round));
}
console.log(JSON.stringify(report));
