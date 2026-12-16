// Exercises garbage (sim/utilities/garbage.js, sim/utilities/garbage-pass.js,
// sim/utilities/landfill.js) without a browser.
//  1. The settings: what the kinds of building make, the burners, the recycling center, the
//     landfill's decay, the amount the game lets vanish, the ordinances' percentages and the
//     neighbours' rates are the settings files' own, as docs/systems/GARBAGE-NOTES.md quotes them.
//  2. The game's files.  Every city, scenario and starter town keeps its garbage where the notes
//     say.  What the game itself wrote down as each square's garbage is what the rule here gives
//     for it, in 98 of 100 squares of every city and 99 of 100 of all of them.  A heap stands on
// every landfill tile that holds
//     something and on no other tile; no tile holds more than 3,276.7 tons; no saved city has
//     garbage lying in its streets.  The tiles the game marks as landfill in use are the landfill
//     tiles within reach of a road.  Cities with a landfill and no recycling center hold 17 to 19
//     times what they bury in a month: about where a monthly loss of 4.9 in 100 settles.
//     Opening a city writes nothing into it.
//  3. Whole months in the game's cities, the garbage dealt with square by square in the
//     pollution pass.  Farmsville buries nearly all it makes, its landfill rots 4.9 in 100 a
//     month, and what it holds and what waits add up day by day.  Frankfurt recycles a little
//     under its rate and its incinerators burn the rest; London's landfill, with nothing coming
//     in, only rots.  Europolis burns in its Waste to Energy plants.  Saved and read again, the
//     garbage is the same.  The landfill fills from its starts in rings; an empty one starts in
//     its middle.
//  4. No room.  With its landfill full, what is made, got rid of and left adds up, and what lies
//     in the streets brings life expectancy down.  A deal with a neighbour takes it all away
//     within two months, at the game's rate and never for less than its smallest fee;
//     cancelling costs 25 months' worth.  An import comes a thirtieth a day and pays.
//  5. The ordinances.  None of the five garbage ordinances takes more than its percentage off.
//     The game works in whole units square by square, so a square of four small homes loses
//     nothing, and backyard composting, which is for the two lighter kinds of home, loses nothing
//     anywhere.  Landfill gas recovery cleans the landfill's air and no other.
//  6. The windows.  The Query window gives an incinerator's and a Waste to Energy plant's
//     capacity and usage in tons, the recycling centers' verdict, and the landfill's capacity and
//     how full it is.  The bulldozer and the zoning tool leave a heap alone.
//  7. The heaps' pictures.  The landfill's tiling rules are read (six sets and the start rule).
//     In the game's cities no rule fits any more on all but 2 of their heaps: the game left each
//     where its rules end.  Every picture and turn there is the new heap or one a rule writes.
//     A start rule turns a new block of 2 by 2 heaps.  Berlin's landfill, emptied and filled
//     again for six months, gets the game's pictures in about the game's shares and, as each
//     tile is looked at again at its visit, leaves no rule that fits.
// usage: node checks/checkgarbage.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { EXPORT_GARBAGE, IMPORT_GARBAGE } from '../src/city/neighbors.js';
import { FAR } from '../src/edit/tables.js';
import { Editor } from '../src/edit/editor.js';
import { queryAt } from '../src/query/query.js';
import { INCINERATOR, RECYCLER, WASTE_TO_ENERGY } from '../src/sim/utilities/garbage.js';
import { LANDFILL_ZONE, TILE_MOST, landfillRing } from '../src/sim/utilities/landfill.js';
import { readOrdinances } from '../src/sim/city-hall/ordinances.js';
import { Sim, expense, income } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const near = (a, b, by) => Math.abs(a - b) <= by;
const HEAP_FAM = 12850;
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const start = (f) => {
  const city = open(f);
  const editor = new Editor(city, assets);
  return { city, editor, sim: new Sim(city, editor, { invented: true, seed: 7 }) };
};
const pick = (word) => files.find((p) => path.basename(p).startsWith(word));
// Runs the clock to the first of the next month.
const month = (sim) => {
  for (let i = 0; i < 40; i++) {
    if (sim.step().month) {
      return;
    }
  }
  throw new Error('no month began in 40 days');
};
// Runs the clock through a whole month: the days to the first of a month make only part of one.
const whole = (sim) => {
  month(sim);
  month(sim);
};
const heapsOf = (city) => city.buildings.filter((b) => b.fam === HEAP_FAM);

// ----- 1. the settings -----
{
  const { sim } = start(pick('Farmsville'));
  const { trash, garbage, deals, holds, span } = sim.tuning;
  for (const [fam, makes] of [
    [3100, 4],
    [3700, 28],
    [4300, 60],
    [5100, 8],
    [5700, 28],
    [6300, 60],
    [8100, 8],
    [8300, 28],
    [8500, 60],
    [8700, 4],
    [9300, 8],
    [RECYCLER, 8],
  ]) {
    must(trash.get(fam) === makes, 'a tile of ' + fam + ' makes ' + trash.get(fam));
  }
  must(
    !trash.has(INCINERATOR) && !trash.has(WASTE_TO_ENERGY) && !trash.has(HEAP_FAM),
    'the burners and the landfill make no garbage',
  );
  must(
    garbage.grace === 5000 &&
      near(garbage.decay, 0.049, 1e-9) &&
      garbage.recycles === 45 &&
      garbage.serves === 50000,
    'garbage settings: ' + JSON.stringify(garbage),
  );
  must(
    holds.burns.get(INCINERATOR) === 1500 && holds.burns.get(WASTE_TO_ENERGY) === 1750,
    'what the burners take in a day',
  );
  must(
    span.get(INCINERATOR).life === 960 &&
      span.get(INCINERATOR).decline === 768 &&
      span.get(RECYCLER).life === 900 &&
      span.get(RECYCLER).decline === 810,
    'how long an incinerator and a recycling center last',
  );
  must(
    deals.rates[EXPORT_GARBAGE] === 5 &&
      deals.rates[IMPORT_GARBAGE] === 5 &&
      deals.vary === 5 &&
      deals.base[2] === 1000 &&
      deals.buyShare === 10 &&
      deals.sellShare === 25 &&
      deals.units[2] === 650 &&
      deals.least[2] === 20 &&
      deals.penalty === 25,
    "the neighbours' rates: " + JSON.stringify(deals),
  );
  const laws = readOrdinances(assets);
  must(
    laws.garbage.presort === 3 &&
      laws.garbage.tires === 3 &&
      laws.garbage.paper === 2 &&
      laws.garbage.compost === 2 &&
      laws.garbage.wasteTax === 5 &&
      laws.landfillAir.gas === 3 &&
      laws.air.gas === undefined,
    'the percentages of the garbage ordinances',
  );
}

// ----- 2. the game's files -----
let squaresSame = 0;
let squaresAll = 0;
let marked = 0;
let markedToo = 0;
let reached = 0;
let alone = 0;
const settled = [];
for (const file of files) {
  const name = path.basename(file);
  const city = open(file);
  must(city.garbageAt > 0 && city.ownGarbage === null, name + ': the garbage was not found');
  const before = city.raw.slice();
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 7 });
  must(
    before.every((byte, i) => byte === city.raw[i]),
    name + ': opening the city changed its file',
  );
  const N = city.N;
  const half = N >> 1;
  // the game's own figure for each square of four tiles: a 16-bit plane 4.5 N x N + 1029 bytes
  // after the tiles' numbers, a square at (half - 1 - x) * half + y
  const source = new Int32Array(half * half);
  for (const building of city.buildings) {
    const makes = sim.tuning.trash.get(building.fam);
    if (makes && (building.st & 255) === 1) {
      for (let j = 0; j < (building.d || 1); j++) {
        for (let i = 0; i < (building.w || 1); i++) {
          source[((building.y + j) >> 1) * half + ((building.x + i) >> 1)] += makes;
        }
      }
    }
  }
  const sourceAt = city.garbageAt + 4.5 * N * N + 1029;
  let same = 0;
  let made = 0;
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      const saved = city.view.getUint16(sourceAt + 2 * ((half - 1 - x) * half + y), true);
      made += saved;
      if (saved === source[y * half + x]) {
        same++;
      }
    }
  }
  // a starter town was saved before the game had gone over it
  const run = /\.st3$/i.test(name) ? 0 : 1;
  if (run && city.buildings.length > 100) {
    must(same >= 0.98 * half * half, name + ': only ' + same + ' squares make what the game says');
    squaresSame += same;
    squaresAll += half * half;
  }
  const heapAt = new Set(heapsOf(city).map((b) => b.y * N + b.x));
  let flagged = 0;
  let held = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const word = city.garbageWord(x, y);
      const state = sim.landfillState(x, y);
      must(word & 0x8000 || !word, name + ': garbage lies in the street at ' + x + ',' + y);
      if (word & 0x8000) {
        flagged++;
        held += word & TILE_MOST;
        if (state) {
          markedToo++;
        }
      }
      if (state && run && city.buildings.length > 100) {
        reached++;
      }
      // the game uses a landfill tile only as part of a block of 2 by 2
      if (city.zoneAt(x, y) === LANDFILL_ZONE && !sim.landfillBlock(x, y)) {
        alone++;
        must(
          !(word & 0x8000) && state === 0,
          name + ': a landfill tile outside a block of 2 by 2 is in use, ' + x + ',' + y,
        );
      }
      must(
        !heapAt.has(y * N + x) || (word & 0x8000 && word & TILE_MOST),
        name + ': a heap on a tile that holds nothing, ' + x + ',' + y,
      );
    }
  }
  marked += flagged;
  // what is left for the landfill of a city without recycling: all it makes, less what its
  // incinerators take
  const has = (fam) => city.buildings.some((b) => b.fam === fam);
  let burned = 0;
  for (const building of city.buildings) {
    burned += building.fam === INCINERATOR ? sim.burnerRoom(building) : 0;
  }
  if (flagged && held > 300000 && made > burned && !has(RECYCLER) && !has(WASTE_TO_ENERGY)) {
    settled.push([name, held / (made - burned)]);
  }
}
must(
  squaresAll > 100000 && squaresSame >= 0.99 * squaresAll,
  'squares that make what the game says: ' + squaresSame + ' of ' + squaresAll,
);
must(
  marked > 3000 && markedToo >= 0.99 * marked,
  'landfill tiles in use: ' + markedToo + ' of ' + marked,
);
must(
  near(reached, marked, 0.02 * marked),
  'landfill tiles by the rule here: ' + reached + ' against ' + marked,
);
must(alone >= 3, 'landfill tiles outside a block of 2 by 2: ' + alone);
const steady = settled.filter(([, months]) => months > 17 && months < 19);
must(steady.length >= 3, 'cities at 17 to 19 months of garbage: ' + JSON.stringify(settled));
console.log(
  files.length +
    ' files: ' +
    squaresSame +
    ' of ' +
    squaresAll +
    ' squares make what the game wrote down; ' +
    markedToo +
    ' of ' +
    marked +
    ' landfill tiles in use are in use here (' +
    reached +
    ' by the rule), ' +
    alone +
    ' outside a block of 2 by 2 and none of them in use; held over made: ' +
    settled.map(([name, months]) => name.replace(/\..*/, '') + ' ' + months.toFixed(1)).join(', '),
);

// ----- 3. a month in the game's cities -----
{
  // Farmsville: a landfill and nothing else
  const { city, sim } = start(pick('Farmsville'));
  const before = sim.landfillNow();
  must(
    before.tiles === 60 && before.capacity === 60 * TILE_MOST,
    'Farmsville has 60 landfill tiles',
  );
  must(near(before.held / before.capacity, 0.2, 0.001), 'Farmsville is 20% full');
  // the days to the first of the month are a part of a month; the next month is a whole one
  month(sim);
  const first = sim.landfillNow();
  const waited = sim.tip.waiting;
  const ran = { ...sim.dump.run };
  month(sim);
  // what happened between the two looks: the month's sums less what was done before the first
  // look, plus what the new month's first day has done since
  const since = (key) => sim.trash[key] - ran[key] + sim.dump.run[key];
  const trash = sim.trash;
  must(near(trash.made, 31196, 2000), 'Farmsville makes ' + trash.made);
  must(
    trash.buried > 0.97 * trash.made && !trash.left && !trash.lying && !trash.vanished,
    'Farmsville buries all it makes: ' + JSON.stringify(trash),
  );
  // every tile rots once in the month, by a twentieth or so of what it held
  must(near(trash.rotted / first.held, 0.049, 0.01), 'the month rots ' + trash.rotted);
  const after = sim.landfillNow();
  must(
    after.held === first.held - since('rotted') + since('buried'),
    'the landfill holds what it held, less the decay, plus the month: ' + after.held,
  );
  must(
    sim.tip.waiting < 0.2 * trash.made &&
      waited + since('made') - since('buried') === sim.tip.waiting,
    'what waits to be buried: ' + waited + ' then ' + sim.tip.waiting,
  );
  let holding = 0;
  for (let y = 0; y < city.N; y++) {
    for (let x = 0; x < city.N; x++) {
      const holds = sim.heldAt(x, y);
      must(holds <= TILE_MOST, 'a tile holds too much');
      holding += holds ? 1 : 0;
    }
  }
  must(heapsOf(city).length === holding, 'a heap on every tile that holds something');
  // saved and read again
  const again = new City(city.toFile());
  assets.use(again.sets);
  const reread = new Sim(again, new Editor(again, assets), { invented: true, seed: 7 });
  must(
    reread.landfillNow().held === after.held && heapsOf(again).length === holding,
    'the landfill is not the same after saving',
  );
  console.log(
    'Farmsville: ' +
      trash.made +
      ' made and ' +
      trash.buried +
      ' buried in a month, ' +
      trash.rotted +
      ' rotted away, ' +
      holding +
      ' heaps; the same after saving',
  );
}
{
  // Frankfurt: recycling centers and incinerators
  const { city, sim } = start(pick('Frankfurt, Germany.sc3'));
  whole(sim);
  const trash = sim.trash;
  must(trash.rate > 0.25 && trash.rate < 0.45 && trash.centres === 7, 'Frankfurt recycles');
  // the game rounds each tile's share and takes half a unit off past a square's first tile, so a
  // little less than the rate is recycled
  must(
    trash.recycled <= trash.made * trash.rate && trash.recycled > trash.made * (trash.rate - 0.03),
    'the recycled share: ' + trash.recycled + ' of ' + trash.made + ' at ' + trash.rate,
  );
  must(
    near(trash.burned, trash.made - trash.recycled, 0.02 * trash.made) && !trash.buried,
    'Frankfurt burns what it does not recycle: ' + JSON.stringify(trash),
  );
  // the incinerators are filled in the city's order: full ones, one partly used, idle ones
  const burners = city.buildings.filter((b) => b.fam === INCINERATOR && sim.burnerRoom(b) > 0);
  let partly = 0;
  let idleSeen = false;
  for (const burner of burners) {
    const took = sim.burnt.get(burner);
    if (took === 0) {
      idleSeen = true;
    } else {
      must(!idleSeen, 'an incinerator burns after an idle one');
      partly += took < sim.burnerRoom(burner) ? 1 : 0;
    }
    must(took <= 45000, 'an incinerator took more than 4,500 tons');
  }
  must(burners.length === 9 && partly <= 1 && idleSeen, 'incinerators fill one after another');
  const q = queryAt(sim, burners[0].x, burners[0].y);
  const rows = new Map(q.rows.map((r) => [r.id, r.value]));
  must(/^4,500 /.test(rows.get(0x1ab)), "an incinerator's capacity: " + rows.get(0x1ab));
  must(
    rows.get(0x58) === rows.get(0x76) && !q.rows.some((r) => r.gap),
    'a full incinerator: usage ' + rows.get(0x58) + ', capacity ' + rows.get(0x76),
  );
  const centre = city.buildings.find((b) => b.fam === RECYCLER);
  const cq = queryAt(sim, centre.x, centre.y);
  const verdict = cq.rows.find((r) => r.id === 0x1ae);
  const jugs = cq.rows.find((r) => r.id === 0x1b1);
  must(
    verdict.value === assets.queryText.get(0x1b0) && verdict.tone === 'bad',
    'seven centers are not enough for Frankfurt',
  );
  must(parseInt(jugs.value.replace(/,/g, ''), 10) > 1000, 'milk containers: ' + jugs.value);
  console.log(
    'Frankfurt: recycles ' +
      Math.round(trash.rate * 100) +
      '%, burns ' +
      trash.burned +
      ' in ' +
      burners.filter((b) => sim.burnt.get(b) > 0).length +
      ' of 9 incinerators; ' +
      jugs.value,
  );
}
{
  // London: everything is recycled or burned, and the landfill only rots
  const { city, sim } = start(pick('London, England.sc3'));
  const before = sim.landfillNow();
  const heaps = heapsOf(city).length;
  // 30 days: the landfill's developer visits every tile once
  for (let day = 0; day < 30; day++) {
    sim.step();
  }
  const after = sim.landfillNow();
  must(
    sim.trash.buried === 0 && sim.dump.run.buried === 0 && sim.trash.rate === 0.45,
    'London buries nothing',
  );
  must(
    after.held < before.held * 0.96 && after.held > before.held * 0.93,
    'the landfill rots: ' + before.held + ' to ' + after.held,
  );
  must(heapsOf(city).length <= heaps, 'no new heap in London');
  const tile = heapsOf(city)[0];
  const q = queryAt(sim, tile.x, tile.y);
  const rows = new Map(q.rows.map((r) => [r.id, r.value]));
  must(
    rows.get(0x10c).replace(/\D/g, '') === String(Math.round(after.capacity / 10)) &&
      rows.get(0x10e).startsWith(Math.round((100 * after.held) / after.capacity) + '%'),
    'the landfill in the Query window: ' + rows.get(0x10c) + ', ' + rows.get(0x10e),
  );
  console.log(
    'London: the landfill rots from ' + before.held + ' to ' + after.held + '; ' + rows.get(0x10e),
  );
}
{
  // Europolis: Waste to Energy plants and no landfill
  const { city, sim } = start(pick('Europolis'));
  whole(sim);
  const trash = sim.trash;
  must(trash.toEnergy > 500000 && !trash.burned && !trash.buried, 'Europolis burns for power');
  must(trash.capacity.toEnergy <= 22 * 52500, 'a Waste to Energy plant takes 5,250 tons');
  const plant = city.buildings.find((b) => b.fam === WASTE_TO_ENERGY && sim.burnt.get(b) > 0);
  const q = queryAt(sim, plant.x, plant.y);
  must(/^5,250 /.test(q.rows.find((r) => r.id === 0x1ab).value), 'a plant holds 5,250 tons');
  console.log(
    'Europolis: ' + trash.toEnergy + ' burned for power, ' + trash.left + ' found no room',
  );
}

// ----- 4. the order a landfill fills in -----
{
  // the rings around a start, as the game goes through them
  const ring = landfillRing(5, 5, 1)
    .map(([x, y]) => x + ',' + y)
    .join(' ');
  must(ring === '4,5 4,6 5,6 6,6 6,5 6,4 5,4 4,4', 'the first ring: ' + ring);
  const third = landfillRing(9, 9, 3);
  must(
    new Set(third.map(String)).size === 24 &&
      third.every(([x, y]) => Math.max(Math.abs(x - 9), Math.abs(y - 9)) === 3) &&
      String(third[0]) === '6,7',
    'the third ring',
  );
  // where the game's own landfills are taken to have started: in all three the tiles the game
  // filled last lie around that tile in the order of the rings
  const found = [];
  for (const [name, x, y] of [
    ['Farmsville', 21, 165],
    ['London, England.sc3', 203, 15],
    ['Seoul, Korea', 191, 13],
  ]) {
    const { city, sim } = start(pick(name));
    month(sim);
    must(
      sim.landfillStarts.includes(y * city.N + x),
      name + ' starts at ' + sim.landfillStarts.map((k) => [k % city.N, (k / city.N) | 0]),
    );
    found.push(name.replace(/[,.].*/, '') + ' ' + x + ',' + y);
  }
  // Farmsville: what waits is buried from the start and then round it, each tile to the brim
  const { city, sim } = start(pick('Farmsville'));
  const N = city.N;
  const expected = new Map();
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (sim.landfillState(x, y)) {
        expected.set(y * N + x, { holds: sim.heldAt(x, y), open: sim.landfillState(x, y) === 2 });
      }
    }
  }
  const waits = 100000;
  sim.tip.waiting = waits;
  sim.buryWaiting(165 * N + 21, true);
  let left = waits;
  let topped = 0;
  for (let r = 0; r < 12; r++) {
    for (const [x, y] of landfillRing(21, 165, r)) {
      const tile = expected.get(y * N + x);
      if (tile && tile.open && left > 0) {
        const take = Math.min(TILE_MOST - tile.holds, left);
        tile.holds += take;
        left -= take;
        topped += take ? 1 : 0;
      }
    }
  }
  must(left === 0 && sim.tip.waiting === 0, 'all that waited is buried');
  for (const [k, tile] of expected) {
    must(
      sim.heldAt(k % N, (k / N) | 0) === tile.holds,
      'Farmsville: tile ' +
        (k % N) +
        ',' +
        ((k / N) | 0) +
        ' holds ' +
        sim.heldAt(k % N, (k / N) | 0),
    );
  }
  console.log(
    'the landfills start at ' +
      found.join(', ') +
      '; 10,000 tons in Farmsville top up ' +
      topped +
      ' tiles in the order of the rings',
  );
}
{
  // an empty landfill: the first garbage goes to the middle of it, then round it
  const { city, editor } = start(pick('Farmsville'));
  const N = city.N;
  let x0 = N;
  let x1 = 0;
  let y0 = N;
  let y1 = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (city.zoneAt(x, y) === LANDFILL_ZONE) {
        city.setGarbageWord(x, y, 0);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
  }
  // the city opened again with its landfill emptied and its heaps taken away
  city.buildings = city.buildings.filter((b) => b.fam !== HEAP_FAM);
  editor.reindex();
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  const cx = x0 + ((x1 - x0) >> 1);
  const cy = y0 + ((y1 - y0) >> 1);
  month(sim);
  const first = sim.trash.buried + sim.dump.run.buried;
  // (a tile takes garbage once the landfill's developer has visited it and marked it in use,
  // so in the first days the garbage goes to the tiles nearest the middle that are marked)
  must(first > 0, 'the first garbage is buried');
  must(
    sim.landfillStarts.length === 1 && sim.landfillStarts[0] === cy * N + cx,
    'one start in the middle',
  );
  const holding = () => {
    let n = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        n += sim.heldAt(x, y) ? 1 : 0;
      }
    }
    return n;
  };
  must(heapsOf(city).length === holding(), 'a heap on every tile that holds garbage');
  whole(sim);
  const rest = sim.heldAt(cx - 1, cy);
  must(
    sim.heldAt(cx, cy) > TILE_MOST - 2000 && rest > 0,
    'the middle fills and the garbage goes on west of it, ' +
      cx +
      ',' +
      cy +
      ': ' +
      sim.heldAt(cx, cy) +
      ', ' +
      rest,
  );
  must(heapsOf(city).length === holding() && holding() >= 2, 'heaps on the tiles filled');
  // a strip one tile wide takes nothing; a second row beside it makes it a landfill
  const free = (x, y) =>
    city.zoneAt(x, y) === 0 &&
    !sim.editor.buildingIndex[y * N + x] &&
    !sim.editor.pieceIndex[y * N + x] &&
    sim.roadDist[y * N + x] !== 255;
  const lonely = (x, y) => {
    for (let j = y - 2; j <= y + 3; j++) {
      for (let i = x - 2; i <= x + 4; i++) {
        if (city.zoneAt(i, j) === LANDFILL_ZONE) {
          return false;
        }
      }
    }
    return true;
  };
  let spot = null;
  for (let y = 4; y < N - 6 && !spot; y++) {
    for (let x = 4; x < N - 6 && !spot; x++) {
      let ok = lonely(x, y);
      for (let j = 0; j < 2 && ok; j++) {
        for (let i = 0; i < 3 && ok; i++) {
          ok = free(x + i, y + j);
        }
      }
      spot = ok ? [x, y] : null;
    }
  }
  must(spot, 'no free land by a road in Farmsville');
  const [sx, sy] = spot;
  const before = sim.landfillNow().capacity;
  for (let i = 0; i < 3; i++) {
    city.setZone(sx + i, sy, LANDFILL_ZONE);
  }
  must(
    [0, 1, 2].every((i) => sim.landfillState(sx + i, sy) === 0) &&
      sim.landfillNow().capacity === before,
    'a strip of landfill one tile wide takes garbage',
  );
  for (let i = 0; i < 3; i++) {
    city.setZone(sx + i, sy + 1, LANDFILL_ZONE);
  }
  must(
    [0, 1, 2].every((i) => sim.landfillState(sx + i, sy) === 2) &&
      sim.landfillNow().capacity === before + 6 * TILE_MOST,
    'two rows of landfill take no garbage',
  );
  console.log(
    'an empty landfill: ' +
      first +
      ' to the middle, the next month ' +
      rest +
      ' to the tile west of it; a strip one tile wide takes nothing',
  );
}

// ----- 5. no room, and the deals -----
{
  const { city, editor } = start(pick('Farmsville'));
  const N = city.N;
  // fill the landfill to the brim and take away the tiles that hold nothing
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (city.zoneAt(x, y) === LANDFILL_ZONE) {
        if (city.garbageWord(x, y) & TILE_MOST) {
          city.setGarbageWord(x, y, 0x8000 | TILE_MOST);
        } else {
          city.setGarbageWord(x, y, 0);
          city.setZone(x, y, 0);
        }
      }
    }
  }
  editor.changes++;
  // and the city opened again so
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  const home = city.buildings.find((b) => b.fam >= 3000 && b.fam < 5000 && (b.st & 255) === 1);
  must(
    [0, 1, 2, 3].some((n) => sim.canDeal(n, EXPORT_GARBAGE)),
    'Farmsville has a road connected to a neighbour',
  );
  month(sim);
  const lyingNow = () => {
    let sum = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        sum += sim.lyingAt(x, y);
      }
    }
    return sum;
  };
  const lying0 = lyingNow();
  const waiting0 = sim.tip.waiting;
  const ran = { ...sim.dump.run };
  month(sim);
  const since = (key) => sim.trash[key] - ran[key] + sim.dump.run[key];
  const trash = sim.trash;
  must(
    trash.vanished === 5000 && trash.left > 0 && trash.lying >= trash.left && trash.lyingTiles > 10,
    'garbage is left in the streets: ' + JSON.stringify(trash),
  );
  // what was made, and what lay or waited before, is buried, vanished, lies or waits
  must(
    since('made') + lying0 + waiting0 ===
      since('buried') + since('vanished') + lyingNow() + sim.tip.waiting,
    'all garbage is accounted for',
  );
  // the same city with nothing at the door
  const patientsNow = sim.people().patients;
  sim.trash = { ...trash, littered: 0 };
  sim.folk = null;
  const patientsClean = sim.people().patients;
  sim.trash = trash;
  sim.folk = null;
  // the hospitals count the air and the water only (SIMRCI 0x100247ed): garbage adds no patients
  must(
    trash.littered > 0 && patientsNow === patientsClean,
    'garbage at the door adds no patients: ' + patientsClean + ' to ' + patientsNow,
  );
  // land value where garbage lies
  let dirtyTile = null;
  for (let y = 0; y < N && !dirtyTile; y++) {
    for (let x = 0; x < N && !dirtyTile; x++) {
      if (sim.lyingAt(x, y) > 30) {
        dirtyTile = [x, y];
      }
    }
  }
  if (dirtyTile) {
    const parts = {};
    sim.landValue('r', dirtyTile[0], dirtyTile[1], parts);
    must(parts.garbage < -15, 'garbage costs land value: ' + JSON.stringify(parts));
  }
  must(!!home, 'Farmsville has homes');
  // a neighbour takes it: the offer may have come by itself with the month
  const offer = sim.offerOf(EXPORT_GARBAGE) || sim.propose(EXPORT_GARBAGE);
  must(
    offer && offer.rate >= 5 && offer.rate <= 10 && offer.size === 0 && !sim.dealOf(EXPORT_GARBAGE),
    'the export offer: ' + JSON.stringify(offer),
  );
  const quote = Math.floor(
    (Math.ceil((Math.max(1, Math.floor((sim.stats.pop * 10) / 100000)) * 650) / 1000) *
      1000 *
      offer.rate) /
      1000,
  );
  must(
    offer.least === Math.max(20, quote) &&
      offer.monthly === offer.least &&
      offer.penalty === 25 * quote,
    'the fee and the penalty: ' + JSON.stringify(offer) + ' against a quote of ' + quote,
  );
  must(sim.setDeal('export', true) && sim.dealOf(EXPORT_GARBAGE) === offer, 'the deal is made');
  const lying = trash.lying;
  month(sim);
  must(
    // (the squares have their turn by a list shuffled anew when it is done, so a month's days
    // need not reach every square: the next month's do)
    sim.trash.exported > 0 && sim.trash.lying < lying && !sim.trash.left && !sim.trash.vanished,
    'the neighbour takes what found no room: ' + lying + ' then ' + JSON.stringify(sim.trash),
  );
  const bill = Math.max(offer.least, Math.floor((sim.trash.exported * offer.rate) / 1000));
  must(sim.monthly.deals.cost === bill, 'the bill: ' + sim.monthly.deals.cost + ' against ' + bill);
  must(offer.size === sim.trash.exported && offer.months === 1, 'the deal notes what was sent');
  must(
    near(
      expense(sim.monthly) - expense({ ...sim.monthly, deals: { income: 0, cost: 0 } }),
      bill,
      1e-6,
    ),
    'the bill is on the books',
  );
  month(sim);
  must(!sim.trash.lying, 'after two months the streets are clean: ' + sim.trash.lying);
  const funds = city.funds;
  must(sim.setDeal('export', false) && !sim.dealOf(EXPORT_GARBAGE), 'the deal is cancelled');
  must(city.funds === funds - offer.penalty, 'cancelling costs the penalty');
  // an import
  const incoming = sim.propose(IMPORT_GARBAGE);
  must(!!incoming, 'a neighbour offers its garbage');
  const theirs = city.neighbors.list[incoming.neighbour].pop;
  must(
    incoming.size ===
      Math.ceil((Math.max(1, Math.floor((theirs * 25) / 100000)) * 650) / 1000) * 1000 &&
      incoming.monthly === Math.floor((incoming.size * incoming.rate) / 1000) &&
      incoming.penalty === 25 * incoming.monthly,
    'the import offer: ' + JSON.stringify(incoming),
  );
  sim.setDeal('import', true);
  month(sim);
  // a thirtieth of it a day
  const daily = Math.trunc(incoming.size / 30);
  must(
    sim.trash.imported % daily === 0 &&
      near(sim.trash.imported, incoming.size, 0.1 * incoming.size),
    'the import arrives: ' + sim.trash.imported + ' of ' + incoming.size,
  );
  must(
    sim.monthly.deals.income === incoming.monthly &&
      income(sim.monthly) > income({ ...sim.monthly, deals: { income: 0, cost: 0 } }),
    'the import pays',
  );
  console.log(
    'Farmsville with a full landfill: ' +
      trash.left +
      ' left on ' +
      trash.lyingTiles +
      ' tiles; export at $' +
      offer.rate +
      ' for 100 tons costs $' +
      bill +
      ' a month and $' +
      offer.penalty +
      ' to cancel; import of ' +
      incoming.size +
      ' pays $' +
      incoming.monthly,
  );
  // a town with no connection and no seaport has no neighbour to deal with
  const lonely = start(files.find((p) => /Capitol City/.test(p)));
  must(
    ![0, 1, 2, 3].some((n) => lonely.sim.canDeal(n, EXPORT_GARBAGE)) &&
      !lonely.sim.setDeal('export', true),
    'no neighbour, no deal',
  );
}

// ----- 6. the ordinances -----
{
  const { city, sim } = start(pick('Farmsville'));
  for (const law of sim.laws.values()) {
    law.offered = true;
    law.on = false;
  }
  sim.survey();
  const made = () => {
    sim.garbageMonth(false);
    return sim.trash.made;
  };
  const plain = made();
  const out = [];
  for (const [key, most] of [
    ['presort', 3],
    ['tires', 3],
    ['compost', 2],
    ['paper', 2],
    ['wasteTax', 5],
  ]) {
    must(sim.setOrdinance(key, true), key + ' could not be passed');
    const less = (100 * (plain - made())) / plain;
    must(less >= 0 && less <= most, key + ' takes ' + less.toFixed(2) + '% off');
    must(less > 0 || key === 'compost' || key === 'paper', key + ' takes nothing off');
    out.push(key + ' ' + less.toFixed(2) + '%');
    sim.setOrdinance(key, false);
  }
  must(made() === plain, 'repealed, the garbage is as before');
  // landfill gas recovery: the air of the squares with landfill in them and nothing else
  // (air-pollution.js), 3% of it at a square all of landfill
  const half = city.N / 2;
  const landfillIn = (k) => {
    let tiles = 0;
    for (let t = 0; t < 4; t++) {
      const x = (k % half) * 2 + (t & 1);
      const y = Math.floor(k / half) * 2 + (t >> 1);
      tiles += city.zoneAt(x, y) === LANDFILL_ZONE ? 1 : 0;
    }
    return tiles;
  };
  const airBefore = sim.airMade();
  sim.setOrdinance('gas', true);
  const airWith = sim.airMade();
  let cleaner = 0;
  for (let k = 0; k < airBefore.length; k++) {
    if (landfillIn(k) && airBefore[k] > 0) {
      must(
        airWith[k] <= airBefore[k] && airWith[k] >= Math.floor(airBefore[k] * 0.97) - 4,
        'a landfill square loses ' + (airBefore[k] - airWith[k]) + ' of ' + airBefore[k],
      );
      cleaner += airWith[k] < airBefore[k] ? 1 : 0;
    } else {
      must(airWith[k] === airBefore[k], 'gas recovery cleans only the landfill');
    }
  }
  sim.setOrdinance('gas', false);
  must(cleaner > 0, 'no landfill square is cleaner');
  console.log(
    'ordinances: ' + out.join(', ') + '; gas recovery cleans ' + cleaner + ' squares of landfill',
  );
}

// ----- 7. the bulldozer and the zoning tool -----
{
  const { city, editor } = start(pick('Farmsville'));
  editor.free = true;
  const heap = heapsOf(city)[0];
  const count = city.buildings.length;
  must(editor.bulldoze([[heap.x, heap.y]]) === 0, 'the bulldozer took a heap');
  must(city.buildings.length === count, 'a heap is gone');
  must(editor.zone([[heap.x, heap.y]], 1) === 0, 'a landfill tile with a heap was zoned over');
  must(city.zoneAt(heap.x, heap.y) === LANDFILL_ZONE, 'the landfill zone is gone');
  console.log('the bulldozer and the zoning tool leave a heap alone');
}

// ----- 8. the heaps' pictures -----
{
  const { sets, start: first } = assets.landfillRules;
  must(
    sets.map((set) => set.length).join(',') === '72,300,300,300,300,107' && first.length === 1,
    "the landfill's tiling rules are read: " + sets.map((set) => set.length) + ' and ' + first,
  );
  const codeOf = (heap) => (heap.id << 8) | (heap.pos >>> 30);
  const written = new Set([0x271600]);
  for (const rule of [...sets.flat(), ...first]) {
    for (const [, code] of rule.out) {
      written.add(code);
    }
  }
  // which rule fits at a heap, looking only
  const fitting = (sim, heap) => {
    const N = sim.N;
    const near = new Map([[255, codeOf(heap)]]);
    FAR.forEach(([dx, dy], dir) => {
      const x = heap.x + dx;
      const y = heap.y + dy;
      const other = x >= 0 && y >= 0 && x < N && y < N ? sim.heapAt(y * N + x) : null;
      if (other) {
        near.set(dir, codeOf(other));
      }
    });
    const fits = (rule) => rule.cond.every(([dir, code]) => near.get(dir) === code);
    return sets.some((set) => set.some(fits)) || first.some(fits);
  };
  let heaps = 0;
  let still = 0;
  let strange = 0;
  for (const f of files.filter((p) => p.toLowerCase().endsWith('.sc3'))) {
    const { city, sim } = start(f);
    for (const heap of heapsOf(city)) {
      heaps++;
      still += fitting(sim, heap) ? 1 : 0;
      strange += written.has(codeOf(heap)) ? 0 : 1;
    }
  }
  must(heaps > 1000 && still <= 2, 'a rule still fits on ' + still + ' of ' + heaps + ' heaps');
  must(!strange, strange + ' heaps have a picture no rule writes');
  console.log(
    "the game's cities: a rule still fits on " +
      still +
      ' of ' +
      heaps +
      ' heaps, and every picture is one the rules write',
  );
  // a new block of 2 by 2 heaps: the start rule turns it
  {
    const { city, sim } = start(pick('Farmsville'));
    const N = city.N;
    let spot = null;
    for (let y = 2; y < N - 2 && !spot; y++) {
      for (let x = 2; x < N - 2 && !spot; x++) {
        const clear = [0, 1, 2].every((j) =>
          [0, 1, 2].every((i) => {
            const k = (y + j - 1) * N + x + i - 1;
            return !sim.editor.buildingIndex[k] && !sim.editor.pieceIndex[k];
          }),
        );
        if (clear) {
          spot = [x, y];
        }
      }
    }
    const [x, y] = spot;
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      must(sim.heapUp(x + i, y + j), 'a new heap goes up');
    }
    sim.heapTiles([(y + 1) * N + x + 1]);
    const got = [
      [1, 1],
      [0, 1],
      [1, 0],
      [0, 0],
    ].map(([i, j]) => codeOf(sim.heapAt((y + j) * N + x + i)).toString(16));
    must(
      got.join(' ') === '271700 271701 271703 271702',
      'the start rule turns a block of new heaps: ' + got.join(' '),
    );
    console.log('the start rule turns a block of 2 by 2 new heaps: ' + got.join(' '));
  }
  // Berlin's landfill emptied and filled again
  {
    const { city, editor } = start(pick('Berlin'));
    const N = city.N;
    const game = new Map();
    for (const heap of heapsOf(city)) {
      game.set(heap.id, (game.get(heap.id) || 0) + 1);
    }
    const gameCount = heapsOf(city).length;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (city.zoneAt(x, y) === LANDFILL_ZONE) {
          city.setGarbageWord(x, y, 0);
        }
      }
    }
    city.buildings = city.buildings.filter((b) => b.fam !== HEAP_FAM);
    editor.reindex();
    const sim = new Sim(city, editor, { invented: true, seed: 7 });
    for (let i = 0; i < 6; i++) {
      month(sim);
    }
    const ours = new Map();
    const turns = new Set();
    let left = 0;
    for (const heap of heapsOf(city)) {
      ours.set(heap.id, (ours.get(heap.id) || 0) + 1);
      if (heap.id === 10055) {
        turns.add(heap.pos >>> 30);
      }
      left += fitting(sim, heap) ? 1 : 0;
    }
    const n = heapsOf(city).length;
    const share = (map, total, id) => (map.get(id) || 0) / total;
    must(n > 40, 'heaps after six months: ' + n);
    must(left === 0, 'a rule still fits on ' + left + ' heaps');
    must(
      Math.abs(share(ours, n, 10056) - share(game, gameCount, 10056)) < 0.15 &&
        Math.abs(share(ours, n, 10055) - share(game, gameCount, 10055)) < 0.15 &&
        turns.size === 4 &&
        share(ours, n, 10006) < 0.05,
      'the pictures of a landfill filled again: ' + [...ours].map((e) => e.join(':')).join(' '),
    );
    console.log(
      'Berlin filled again for six months: ' +
        n +
        ' heaps, 10056 on ' +
        Math.round(100 * share(ours, n, 10056)) +
        ' in 100 (the game ' +
        Math.round(100 * share(game, gameCount, 10056)) +
        '), 10055 on ' +
        Math.round(100 * share(ours, n, 10055)) +
        ' (the game ' +
        Math.round(100 * share(game, gameCount, 10055)) +
        ') in all four turns, no rule left to fit',
    );
  }
}
console.log('checkgarbage: all passed');
