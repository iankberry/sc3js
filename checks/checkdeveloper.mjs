// The zone developers (sim/growth/developer.js) without a browser.
// docs/systems/ZONE-DEVELOPER-NOTES.md says what each part rests on.
//  1. The settings: the numbers of the game's developer rules (SC3Tune.ini [ZoneDeveloperRules])
//     and each developer's figures (NoServicePercentage, ConstructionTimeFactor and the rest).
//  2. A town of the game's (Farmsville) run for four passes, watched from inside: every tile is
//     looked at once a pass; a lot is begun only with demand above nothing, and on empty land
//     only while this pass has not yet met it; the demand met starts from nothing at each pass
//     and is always the supply of what was begun, filled again, abandoned or taken away since
//     (a valve's figure a tile, times the tiles); a lot one tile wide is finished at three in four
//     of the developer's looks, one two tiles wide at three in eight; and everything that stands
//     at the end is on its own zone, overlapping nothing.
//  3. The figure for demand met that the game's saved cities keep: read where each keeps it.
//  4. The last trip from each building, which the game keeps in the city file and reads before
//     it lets anyone back into an abandoned building: the saved cities' homes, shops and
//     factories carry one, and buildings abandoned by hand in Farmsville, saved and opened again,
//     are lived in again within three passes; with the trips forgotten they make a trip first,
//     abandoned as they are, and come back as well.
//  5. Why a tile is empty or abandoned, and Make Historical: London run for three passes keeps a
//     reason (1 to 18) for tiles its developers answered with one, each read in the Query window
//     as the game's texts (SEStringsUI 0x2c1 to 0x2d1), with "Lack of chocolate sprinkles" for a
//     building abandoned before the city was opened; the city's historical buildings (st bit
//     0x200) are never rebuilt or taken away, a lot does not take one in, the bulldozer leaves
//     them, and the tick is kept through saving, a long record of the file's included.  The
//     reasons a page keeps beside a saved city (whyKept) go back into the city opened again.
//     Beyond the game, a tile zoned again or tagged forgets its reason for good, and so does every
//     tile of a building begun.
//  6. The corner rule's fill (0x10027699): after the corner pieces, the rest of the block draws a
//     building of the family (any size) by the rule's fourth number, else a filler: 50 in 100 for
//     the rich medium homes (4100), 40 for the rich shops (5700, 6100).  A rich block of homes is
//     filled many times, in blocks of several shapes (the corner pieces and the fill each recorded,
//     nothing put up): buildings of two tiles a side are drawn in the fill and stand beside the
//     fillers, as in the game's cities, where they are most of these classes' buildings.
//  7. The row houses (0x1002a1af) and the corner rule's strips (0x10027bcc).  The row houses'
//     family is sorted by its layout flags: Pinky's Plaza (0x8c) in every corner, the row houses along the
//     bottom and right edges only, the two gardens in the middle.  An 8 x 8 block with road round
//     it gets its four corners, a row of two along each edge and sixteen gardens put up at once;
//     a block odd either way, under 6 or with too little demand is refused, a larger one cut to 8
//     from its first corner; with road along two sides only, the one corner they meet at.  The
//     corner rule's strip beside a corner piece is one filler, drawn once, on each of its tiles.
//  8. The farm (0x100015ab) and industry's picker (0x100188d3).  The farm's family sorted into a
//     farmhouse, outbuildings, yard pieces and fields; a 12 x 10 block with road along the top
//     gets a yard of 6 x 3 against it (the farmhouse, at most two outbuildings, yard pieces on the
//     rest) and fields on every other tile, all of one turn; the yard goes against the edge with
//     road; blocks under 8, with no road or road on three sides, beside a medium zone or with
//     foul air on an edge are refused; one of 25 x 22 is cut to 18 x 18 at the road.  Fields
//     change kind at about 0.15 of steps and are turned about half the time, as Farmsville's
//     are; the picker's groups and the second ask without farms.
//  9. The large lot (0x10011721) and three of a kind (0x10012661).  The large lot's family sorted
//     by its layout flags, the lists it lacks taken from the opposite ones and turned half round;
//     an 8 x 8 block cut to 6 x 6 from its first corner gets a centre building clear of the edges,
//     a corner piece in each corner with road in reach and none without, a piece on every edge
//     tile with at most one once-only piece an edge (about 0.59 of edges have one), and inside
//     pieces put up at once on the rest (the rare one about 5 in 100); blocks under 4 and demand
//     under a tenth are refused.  Three of a kind's three layouts, each forced by its draw, laid
//     where the road along the block's sides allows them, as the game lays them; the third
//     refused with road along all 2n + 1 tiles, as the game's cities show (none of their pairs has
//     it).
// (The pace of a new town, a power cut and buildings abandoned by hand are in checksim.mjs; water
// that comes and goes in checkwater.mjs.)
// usage: node checks/checkdeveloper.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { DEVELOPER_VALVE, FARM, ZONE_PASS_DAYS } from '../src/sim/growth/developer.js';
import { whyRow } from '../src/query/query.js';
import {
  ABANDONED,
  BUILDING,
  HISTORICAL,
  OCCUPIED,
  RCI,
  isHistorical,
  kindOfFam,
  kindOfZone,
} from '../src/sim/rules.js';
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
const state = (b) => b.st & 255;

// ----- 1. the settings -----
const farmsville = files.find((f) => path.basename(f).startsWith('Farmsville'));
must(farmsville, 'Farmsville was not found under ' + root);
const city = open(farmsville);
const editor = new Editor(city, assets);
const sim = new Sim(city, editor, { invented: true, seed: 3 });
must(sim.ready, "the game's settings (Apps/Sys/SYS.PAK) were not found under " + root);
{
  const nums = new Map();
  for (const rules of sim.tuning.rules.values()) {
    for (const rule of rules) {
      if (rule.nums) {
        nums.set(rule.clsid, rule.nums.join(','));
      }
    }
  }
  const want = {
    '0xa22653c0': '1,3,2,33',
    '0x222c9d00': '1,4,10,50',
    '0x822c9d13': '1,6,25,66',
    '0x422b55f2': '1,3,2,33',
    '0xc22c9d34': '1,6,25,60',
    '0x822c9d62': '1,6,25,80',
    '0xa2c1eda3': '8,18,450,450',
  };
  for (const [id, figures] of Object.entries(want)) {
    must(nums.get(id) === figures, 'rule ' + id + ': ' + nums.get(id) + ', not ' + figures);
  }
  const { r, c, i } = sim.tuning.developer;
  must(
    [r.noService, c.noService, i.noService].join() === '15,35,30' &&
      [r.build, c.build, i.build].join() === '75,75,75' &&
      [r.richer, r.denser, r.anarchy, c.anarchy, i.anarchy].join() === '30,30,300,100,100' &&
      [sim.tuning.reach.r, sim.tuning.reach.c, sim.tuning.reach.i].join() === '3,2,4',
    "the developers' figures: " + JSON.stringify(sim.tuning.developer),
  );
  console.log(
    'settings |',
    nums.size,
    'rules with numbers | no service',
    [r.noService, c.noService, i.noService].join('/'),
    '| construction',
    r.build,
    '| anarchy',
    [r.anarchy, c.anarchy, i.anarchy].join('/'),
  );
}

// ----- 2. Farmsville, watched -----
{
  const N = city.N;
  const supply = (b) => {
    const effects = sim.tuning.valves.get(b.fam) || {};
    const s = state(b);
    const counted = s === BUILDING || s === OCCUPIED ? (b.w || 1) * (b.d || 1) : 0;
    const out = {};
    for (const kind of RCI) {
      const e = effects[DEVELOPER_VALVE[kind]];
      out[kind] = e ? e[0] * counted : 0;
    }
    return out;
  };
  // the supply each building gave at the start of the pass, to hold the demand met against
  let atStart = null;
  const startPass = () => {
    // (those taken away earlier the same day are still in the list until the day's end)
    atStart = new Map(city.buildings.filter((b) => !b.gone).map((b) => [b, supply(b)]));
  };
  const met = () => {
    const sum = { r: 0, c: 0, i: 0 };
    const now = new Set(city.buildings);
    for (const b of city.buildings) {
      const s = supply(b);
      const was = atStart.get(b);
      for (const kind of RCI) {
        sum[kind] += s[kind] - (was ? was[kind] : 0);
      }
    }
    for (const [b, was] of atStart) {
      if (!now.has(b)) {
        for (const kind of RCI) {
          sum[kind] -= was[kind];
        }
      }
    }
    return sum;
  };
  let passes = 0;
  const shuffle = sim.shuffleWalk;
  sim.shuffleWalk = function () {
    shuffle.call(this);
    passes++;
    must(
      RCI.every((kind) => this.filled[kind] === 0),
      'the demand met should start from nothing',
    );
    startPass();
  };
  const looked = new Uint16Array(N * N);
  const finish = { 1: [0, 0], 2: [0, 0] };
  // a landfill tile is visited by the landfill's own developer in the same walk (garbage-pass.js)
  const visit = sim.landfillVisit;
  sim.landfillVisit = function (x, y) {
    looked[y * N + x]++;
    return visit.call(this, x, y);
  };
  const look = sim.zoneTile;
  sim.zoneTile = function (x, y, out) {
    looked[y * N + x]++;
    const k = y * N + x;
    const b = this.buildingOn(k);
    const kind = kindOfZone(city.zoneAt(x, y));
    const dev = this.developerOf(city.zoneAt(x, y));
    const watch =
      b &&
      b.x === x &&
      b.y === y &&
      state(b) === BUILDING &&
      dev &&
      dev.records.get(b.fam) &&
      this.powered[k] &&
      this.roadDist[k] <= this.developerReach(kind) &&
      finish[b.w];
    look.call(this, x, y, out);
    if (watch) {
      finish[b.w][0]++;
      finish[b.w][1] += state(b) === OCCUPIED ? 1 : 0;
    }
  };
  let lots = 0;
  let onEmpty = 0;
  const develop = sim.developLot;
  sim.developLot = function (dev, x, y, cls, old, net, out) {
    const value = this.valves[dev.kind].value;
    must(value > 0, 'a lot begun with no demand: ' + [dev.kind, value]);
    if (!old && !this.buildingOn(y * N + x)) {
      must(
        value - this.filled[dev.kind] > 0,
        'a lot begun on empty land when this pass had met the demand: ' +
          [dev.kind, value, this.filled[dev.kind]],
      );
      onEmpty++;
    }
    lots++;
    return develop.call(this, dev, x, y, cls, old, net, out);
  };
  const tally = { started: 0, built: 0, moved: 0, rebuilt: 0 };
  const days = 4 * ZONE_PASS_DAYS;
  for (let n = 0; n < days; n++) {
    const r = sim.step();
    for (const key in tally) {
      tally[key] += r[key] || 0;
    }
    if (atStart) {
      const sum = met();
      must(
        RCI.every((kind) => sum[kind] === sim.filled[kind]),
        'the demand met should be the supply begun, filled again and lost this pass: ' +
          JSON.stringify(sum) +
          ' against ' +
          JSON.stringify(sim.filled),
      );
    }
  }
  // every tile once a pass: W x H / 30 tiles a day (whole tiles), so four passes take four times
  // 30 days and a few tiles more, and the last few tiles of the fourth are not reached
  const short = 4 * N * N - days * Math.floor((N * N) / ZONE_PASS_DAYS);
  const fewer = looked.filter((v) => v === 3).length;
  must(
    passes === 4 && looked.every((v) => v === 3 || v === 4) && fewer === short,
    'every tile should be looked at once a pass: ' + [passes, fewer, short],
  );
  const share = (w) => finish[w][1] / finish[w][0];
  must(
    finish[1][0] > 200 && Math.abs(share(1) - 0.75) < 0.07,
    'a lot one tile wide should be finished at three in four looks: ' + finish[1],
  );
  must(
    finish[2][0] < 30 || Math.abs(share(2) - 0.375) < 0.15,
    'a lot two tiles wide should be finished at three in eight looks: ' + finish[2],
  );
  must(lots > 20 && tally.started > 50, 'Farmsville should build: ' + JSON.stringify(tally));
  // all on its own zone, nothing overlapping
  const at = new Map();
  for (const b of city.buildings) {
    const kind = kindOfFam(b.fam);
    for (let j = 0; j < (b.d || 1); j++) {
      for (let i = 0; i < (b.w || 1); i++) {
        const k = (b.y + j) * N + b.x + i;
        must(!at.has(k), 'two buildings on the tile ' + (b.x + i) + ',' + (b.y + j));
        at.set(k, b);
        if (kind && !atStart.has(b)) {
          must(
            kindOfZone(city.zoneAt(b.x + i, b.y + j)) === kind,
            'a ' + kind + ' building off its zone at ' + (b.x + i) + ',' + (b.y + j),
          );
        }
      }
    }
  }
  console.log(
    'Farmsville, four passes |',
    lots,
    'lots begun (' + onEmpty + ' on empty land) |',
    JSON.stringify(tally),
    '| finished at a look: one tile wide',
    finish[1][1] + ' of ' + finish[1][0],
    '(' + share(1).toFixed(2) + '), two',
    finish[2][1] + ' of ' + finish[2][0],
  );
}

// ----- 3. the figure the saved cities keep -----
{
  let kept = 0;
  const shown = [];
  for (const f of files) {
    const filled = open(f).filledDemand();
    const ids = Object.keys(filled).map(Number);
    if (!ids.length) {
      continue;
    }
    must(
      ids.every((id) => [3000, 5000, 8000].includes(id)),
      path.basename(f) + ' keeps demand met for other valves: ' + ids,
    );
    kept++;
    if (shown.length < 4) {
      shown.push(path.basename(f).slice(0, 18) + ' ' + ids.map((id) => filled[id]).join('/'));
    }
  }
  must(kept >= 20, 'saved cities that keep the demand met: ' + kept);
  console.log(
    'saved cities that keep demand met',
    kept,
    'of',
    files.length,
    '|',
    shown.join(' | '),
  );
}

// ----- 4. the last trip, saved and read again -----
{
  // the saved cities: buildings that come back with a trip, and how many of those failed
  let cities = 0;
  let withTrip = 0;
  let failed = 0;
  let all = 0;
  for (const f of files) {
    const city = open(f);
    const built = city.buildings.filter(
      (b) => kindOfFam(b.fam) && state(b) === OCCUPIED && !assets.isFiller(b.id),
    );
    const tripped = built.filter((b) => b.trip !== undefined);
    // a trip that arrived is never marked where none was tried
    for (let x = 0; x < city.N && city.trafficAt >= 0; x++) {
      for (let y = 0; y < city.N; y++) {
        const { arrived, tried, mask } = city.tripBit(x, y);
        must(
          !(city.raw[arrived] & mask) || city.raw[tried] & mask,
          path.basename(f) + ' marks a trip arrived where none was tried at ' + [x, y],
        );
      }
    }
    if (tripped.length) {
      cities++;
    }
    all += built.length;
    withTrip += tripped.length;
    failed += tripped.filter((b) => !b.trip).length;
  }
  must(
    cities >= 10 && withTrip > all / 3 && failed < withTrip / 5,
    'saved trips: ' + [cities, withTrip, all, failed],
  );
  // Farmsville: two dozen buildings of the kind it wants most abandoned by hand, the city saved
  // and opened again
  const first = files.find((f) => /farmsville/i.test(f));
  const city = open(first);
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 5 });
  const kind = RCI.reduce((a, b) => (sim.valves[b].value > sim.valves[a].value ? b : a));
  const picked = city.buildings
    .filter(
      (b) => kindOfFam(b.fam) === kind && state(b) === OCCUPIED && !assets.isFiller(b.id) && b.trip,
    )
    .slice(0, 24);
  must(picked.length === 24, 'two dozen buildings to empty, got ' + picked.length);
  for (const building of picked) {
    must(sim.setState(building, ABANDONED), 'emptying a building');
  }
  // one of them failed its last trip since
  picked[0].trip = false;
  const bytes = city.toFile();
  const reopen = (forget) => {
    const again = new City(bytes);
    assets.use(again.sets);
    const where = new Set(picked.map((b) => b.x + ',' + b.y));
    const lots = again.buildings.filter((b) => where.has(b.x + ',' + b.y));
    must(
      lots.length === 24 && lots.every((b) => state(b) === ABANDONED),
      'the emptied buildings should be abandoned when opened again',
    );
    const changed = lots.find((b) => b.x === picked[0].x && b.y === picked[0].y);
    must(
      changed.trip === false && lots.filter((b) => b.trip === true).length === 23,
      'the last trips should be saved: ' + lots.map((b) => b.trip),
    );
    if (forget) {
      for (const building of lots) {
        delete building.trip;
      }
    }
    const later = new Sim(again, new Editor(again, assets), { invented: true, seed: 5 });
    for (let n = 0; n < 91; n++) {
      later.step();
    }
    const standing = lots.filter((b) => again.buildings.includes(b));
    const left = standing.filter((b) => state(b) === ABANDONED);
    return {
      left: left.length,
      tried: standing.filter((b) => b.trip !== undefined).length,
      standing: standing.length,
      demand: later.valves[kind].value,
    };
  };
  const kept = reopen(false);
  const forgot = reopen(true);
  must(
    kept.left <= 2 && forgot.left <= 6 && forgot.tried * 2 >= forgot.standing,
    'three passes after opening again, abandoned with the trips kept / forgotten, and of those ' +
      'standing with the trips forgotten the ones that have made a trip since: ' +
      [kept.left, forgot.left, forgot.tried, forgot.standing, kind, kept.demand],
  );
  console.log(
    'saved trips |',
    withTrip,
    'of',
    all,
    'homes, shops and factories in',
    cities,
    'cities come back with one,',
    failed,
    'failed | Farmsville, 24',
    kind,
    'emptied, saved and opened again: three passes on',
    kept.left,
    'still empty (',
    forgot.left,
    'with the trips forgotten, when an abandoned building makes a trip to learn whether it can get',
    'anywhere)',
  );
}
// ----- 5. reasons, and historical buildings -----
{
  const london = files.find((f) => path.basename(f).startsWith('London'));
  must(london, 'London was not found under ' + root);
  const city = open(london);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 5 });
  const N = city.N;
  must(assets.uiText.get(0x2c1) === 'Reason for Abandonment:', 'SEStringsUI was not read');
  const abandoned = city.buildings.find((b) => state(b) === ABANDONED && kindOfFam(b.fam));
  const first = whyRow(sim, abandoned.x, abandoned.y);
  must(
    first && first.value === 'Lack of chocolate sprinkles',
    'an abandoned building of the file has no reason kept: ' + JSON.stringify(first),
  );
  const historical = city.buildings.filter((b) => isHistorical(b));
  const was = new Map(historical.map((b) => [b, [b.fam, b.id, b.x, b.y]]));
  for (let n = 0; n < 3 * ZONE_PASS_DAYS; n++) {
    sim.step();
  }
  const counts = new Map();
  for (let k = 0; k < N * N; k++) {
    const why = sim.whyAt(k % N, (k - (k % N)) / N);
    if (why) {
      must(why >= 1 && why <= 18 && why !== 8, 'a reason out of range: ' + why);
      counts.set(why, (counts.get(why) || 0) + 1);
    }
  }
  must(counts.size >= 4, 'reasons kept: ' + JSON.stringify([...counts]));
  const texts = new Set();
  for (let k = 0; k < N * N; k++) {
    const row = whyRow(sim, k % N, (k - (k % N)) / N);
    if (row) {
      must(!/^\(text/.test(row.label + row.value), 'a reason without its text');
      texts.add(row.label + ' ' + row.value);
    }
  }
  // beyond the game: a reason belongs to the tile's zone and tag as they were when it was written;
  // a tile zoned again or tagged forgets it, at once and for good (zoning it back does not bring
  // it back), and a building begun on a tile forgets the reason its land stood empty for
  const emptyWhy = (test) => {
    for (let k = 0; k < N * N; k++) {
      const x = k % N;
      const y = (k - x) / N;
      if (!editor.buildingIndex[k] && sim.whyAt(x, y) && test(city.zoneAt(x, y))) {
        return [x, y];
      }
    }
    return null;
  };
  const [zx, zy] = emptyWhy(() => true);
  const zoneWas = city.zoneAt(zx, zy);
  editor.begin();
  city.setZone(zx, zy, zoneWas === 1 ? 2 : 1);
  must(sim.whyAt(zx, zy) === 0, 'a tile zoned again kept its old reason');
  sim.step();
  editor.begin();
  city.setZone(zx, zy, zoneWas);
  must(sim.whyAt(zx, zy) === 0, 'a tile zoned back got its old reason back');
  const tagged = emptyWhy((zone) => zone >= 9 && zone <= 11);
  must(tagged, 'no empty industry tile with a reason in London');
  editor.begin();
  city.setZoneTag(tagged[0], tagged[1], 1);
  must(sim.whyAt(tagged[0], tagged[1]) === 0, 'an industry tile tagged clean kept its reason');
  must(sim.whyKept()[tagged[1] * N + tagged[0]] === 0, 'a stale reason kept with the city');
  for (let k = 0; k < N * N; k++) {
    if (city.zoneAt(k % N, (k - (k % N)) / N)) {
      sim.setWhy(k, 13);
    }
  }
  const begun = [];
  const place = sim.placeBuilding;
  sim.placeBuilding = function (lot, item, x, y) {
    const done = place.call(this, lot, item, x, y);
    if (done) {
      begun.push([x, y, item.w]);
    }
    return done;
  };
  for (let n = 0; n < ZONE_PASS_DAYS && !begun.length; n++) {
    sim.step();
    for (const [x, y, w] of begun) {
      for (let j = 0; j < w; j++) {
        for (let i = 0; i < w; i++) {
          must(sim.whyAt(x + i, y + j) === 0, 'a building begun on a tile kept its reason');
        }
      }
    }
  }
  delete sim.placeBuilding;
  must(begun.length > 0, 'nothing begun in a pass');
  const kept = historical.filter((b) => city.buildings.includes(b) && !b.gone);
  const same = kept.filter((b) => was.get(b).join() === [b.fam, b.id, b.x, b.y].join());
  must(
    kept.length === historical.length && same.length === historical.length,
    'historical buildings kept as they were: ' + [same.length, kept.length, historical.length],
  );
  // the bulldozer leaves one; ticked off, it takes it
  const one = kept.find((b) => b.recordStart === undefined || b.recordEnd - b.recordStart === 28);
  must(editor.goingUnder([[one.x, one.y]]).buildings.size === 0, 'bulldozer over a historical one');
  // the tick kept through saving, on a long record and a plain one
  const long = city.buildings.find(
    (b) => b.recordStart !== undefined && b.recordEnd - b.recordStart > 28 && !isHistorical(b),
  );
  const plain = city.buildings.find(
    (b) => b.recordStart === undefined && kindOfFam(b.fam) && !isHistorical(b),
  );
  long.st |= HISTORICAL;
  plain.st |= HISTORICAL;
  one.st &= ~HISTORICAL;
  const again = new City(city.toFile());
  const find = (b) => again.buildings.find((o) => o.x === b.x && o.y === b.y && o.fam === b.fam);
  must(
    isHistorical(find(long)) && isHistorical(find(plain)) && !isHistorical(find(one)),
    'Make Historical kept through saving',
  );
  must(editor.goingUnder([[one.x, one.y]]).buildings.size === 1, 'bulldozer over one unticked');
  // the reasons kept beyond the file (the page's library) go back into a city opened again, and
  // nothing else does
  const keptWhy = sim.whyKept();
  const fresh = new Sim(again, new Editor(again, assets), { invented: true, seed: 5 });
  must(fresh.whyKept() === null, 'a city opened again holds reasons before any were given back');
  must(
    !fresh.whyRestored(keptWhy.slice(1)) && !fresh.whyRestored(keptWhy.map(() => 99)),
    'reasons of another size, or that are no reasons, were taken',
  );
  must(fresh.whyRestored(keptWhy), 'the kept reasons were not taken back');
  for (let k = 0; k < N * N; k++) {
    must(fresh.whyAt(k % N, (k - (k % N)) / N) === keptWhy[k], 'a reason changed in keeping');
  }
  console.log(
    'reasons | London, three passes:',
    [...counts]
      .sort((a, b) => a[0] - b[0])
      .map(([why, n]) => why + ':' + n)
      .join(' '),
    '|',
    texts.size,
    'different rows in the Query window |',
    historical.length,
    'historical buildings kept as they were; the tick saved and read again |',
    begun.length,
    'buildings begun forgot their reasons; zoned again and tagged tiles forgot theirs',
  );
}

// 6. the corner rule's fill
{
  const city = open(path.join(root, 'Cities', 'Berlin, Germany.sc3'));
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 11 });
  const N = sim.N;
  // every tile beside a road, so each corner has road along both sides
  sim.roadDist = new Uint8Array(N * N);
  const placed = [];
  sim.placeBuilding = (lot, item) => {
    placed.push(item);
    return true;
  };
  const filled = [];
  const fill = sim.fillBlock;
  sim.fillBlock = function (lot, family, pct) {
    filled.push(pct);
    const from = placed.length;
    fill.call(this, lot, family, pct);
    this.fillDraws.push(placed.slice(from));
  };
  sim.fillDraws = [];
  const rich = [
    [2, 4100, 50],
    [6, 5700, 40],
    [6, 6100, 40],
  ];
  const shares = [];
  for (const [zone, cls, pct] of rich) {
    const dev = sim.developerOf(zone);
    const rule = dev.rules.find((r) => r.kind === 'corners' && sim.ruleFamily(r, cls));
    must(rule && rule.nums[3] === pct, 'corner rule for ' + cls + ': ' + (rule && rule.nums));
    filled.length = 0;
    sim.fillDraws.length = 0;
    const out = { built: 0, moved: 0, begun: 0 };
    for (let n = 0; n < 300; n++) {
      // blocks of every shape up to the rule's largest side: a 3x3 corner piece leaves a 4x4
      // block only strips a tile wide, so two-tile buildings come from the narrower blocks
      const [w, d] = [
        [4, 4],
        [4, 2],
        [2, 4],
        [2, 2],
        [3, 4],
      ][n % 5];
      const rect = { x0: 100, y0: 100, x1: 99 + w, y1: 99 + d };
      must(sim.applyRule(dev, rule, rect, cls, 2000, out, 0), 'corner rule refused a rich block');
    }
    must(
      filled.every((p) => p === pct),
      cls + ' block filled by ' + [...new Set(filled)],
    );
    const draws = sim.fillDraws.flat();
    const homes = draws.filter((item) => !assets.isFiller(item.id));
    const twos = homes.filter((item) => item.w === 2);
    must(homes.length > 0 && twos.length > 0, cls + ': no building drawn in the fill');
    shares.push(
      cls +
        ' ' +
        homes.length +
        ' buildings (' +
        twos.length +
        ' 2x2) and ' +
        (draws.length - homes.length) +
        ' fillers in the fill',
    );
  }
  delete sim.placeBuilding;
  delete sim.fillBlock;
  // the game's own cities: what share of these classes' tiles are fillers
  const game = rich.map(([, cls]) => {
    let b = 0;
    let f = 0;
    for (const file of files) {
      if (!/\.sc3$/i.test(file) || /Scenarios|StarterTowns/.test(file)) {
        continue;
      }
      const c = open(file);
      for (const x of c.buildings) {
        if (x.fam === cls) {
          assets.isFiller(x.id) ? (f += (x.w || 1) * (x.d || 1)) : (b += (x.w || 1) * (x.d || 1));
        }
      }
    }
    return cls + ' ' + Math.round((100 * f) / (b + f || 1)) + '%';
  });
  console.log(
    "corner rule's fill | 300 rich blocks each:",
    shares.join('; '),
    "| fillers' share of the tiles in the game's cities:",
    game.join(', '),
  );
}
// 7. the row houses and the corner rule's strips
{
  const city = open(path.join(root, 'Cities', 'Berlin, Germany.sc3'));
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 13 });
  const N = sim.N;
  const placed = [];
  sim.placeBuilding = (lot, item, x, y, state = BUILDING) => {
    placed.push({ item, x, y, state });
    return true;
  };
  const dev = [1, 2, 3]
    .map((z) => sim.developerOf(z))
    .find((d) => d && d.rules.some((r) => r.kind === 'rows'));
  const rule = dev && dev.rules.find((r) => r.kind === 'rows');
  must(rule && sim.ruleFamily(rule, 3900), 'no row houses rule for 3900');
  const out = { built: 0, moved: 0, begun: 0, started: 0, rebuilt: 0 };
  // Pinky's Plaza (the American set's name), the row houses 0x8f, 0xbf0 (bottom), 0xbbf, 0xbf1
  // (right), by id: Berlin's buildings carry the European set's names
  const PLAZA = 0x8c;
  const name = (e) => sim.editor.catalogue().find((c) => c.id === e.item.id).name;
  const at = (x, y) => placed.find((e) => e.x === x && e.y === y);
  const all = new Uint8Array(N * N);
  // an 8 x 8 block with road all round
  sim.roadDist = all;
  const block = (w, d) => ({ x0: 100, y0: 100, x1: 99 + w, y1: 99 + d });
  must(
    sim.applyRule(dev, rule, block(8, 8), 3900, 2000, out, 0),
    'row houses refused an 8 x 8 block',
  );
  const corners = [at(100, 100), at(106, 106), at(100, 106), at(106, 100)];
  const bottom = [at(102, 106), at(104, 106)];
  const right = [at(106, 102), at(106, 104)];
  const top = [at(102, 100), at(104, 100)];
  const left = [at(100, 102), at(100, 104)];
  const middle = placed.filter((e) => e.x >= 102 && e.x <= 105 && e.y >= 102 && e.y <= 105);
  must(
    placed.length === 28 &&
      corners.every((e) => e && e.item.id === PLAZA) &&
      [...top, ...left].every((e) => e && e.item.id === PLAZA) &&
      bottom.every((e) => e && [PLAZA, 0x8f, 0xbf0].includes(e.item.id)) &&
      right.every((e) => e && [PLAZA, 0xbbf, 0xbf1].includes(e.item.id)) &&
      middle.length === 16 &&
      middle.every((e) => e.item.w === 1 && assets.isFiller(e.item.id) && e.state === OCCUPIED) &&
      placed.filter((e) => e.item.w === 2).every((e) => e.state === BUILDING),
    'an 8 x 8 block of row houses: ' +
      placed.map((e) => `${name(e)}@${e.x},${e.y}/${e.state}`).join('; '),
  );
  const shapes = [];
  for (const [w, d, net, ok] of [
    [7, 8, 2000, false],
    [8, 5, 2000, false],
    [4, 4, 2000, false],
    [8, 8, 39, false],
    [8, 8, 40, true],
    [10, 12, 2000, true],
  ]) {
    placed.length = 0;
    const took = sim.applyRule(dev, rule, block(w, d), 3900, net, out, 0);
    const far = placed.reduce((m, e) => Math.max(m, e.x + e.item.w - 1, e.y + e.item.w - 1), 0);
    must(
      took === ok && (!ok || far === 107),
      `row houses on ${w} x ${d} with ${net}: ${took}, to ${far}`,
    );
    shapes.push(`${w}x${d}/${net} ${took ? 'taken' : 'refused'}`);
  }
  // road along the top and the left only: the top left corner alone
  const two = new Uint8Array(N * N).fill(255);
  for (let k = 0; k < N; k++) {
    for (let j = 98; j <= 100; j++) {
      two[j * N + k] = 1;
      two[k * N + j] = 1;
    }
  }
  sim.roadDist = two;
  placed.length = 0;
  must(
    sim.applyRule(dev, rule, block(8, 8), 3900, 2000, out, 0) &&
      placed.length === 1 &&
      placed[0].x === 100 &&
      placed[0].y === 100,
    'row houses with road on two sides: ' + placed.map((e) => `${e.x},${e.y}`).join('; '),
  );
  // the corner rule's strips
  sim.roadDist = all;
  const corner = dev.rules.find((r) => r.kind === 'corners' && sim.ruleFamily(r, 4100));
  const fill = sim.fillBlock;
  let strips = 0;
  let mixed = 0;
  sim.fillBlock = function () {};
  for (let n = 0; n < 200; n++) {
    placed.length = 0;
    sim.applyRule(dev, corner, { x0: 100, y0: 100, x1: 109, y1: 109 }, 4100, 2000, out, 0);
    let run = null;
    for (const e of placed) {
      if (!assets.isFiller(e.item.id)) {
        run = new Set();
        continue;
      }
      run.add(e.item.id);
      if (run.size > 1) {
        mixed++;
      }
    }
    strips += placed.filter((e) => assets.isFiller(e.item.id)).length > 0 ? 1 : 0;
  }
  sim.fillBlock = fill;
  must(strips > 0 && mixed === 0, `corner strips: ${strips} blocks with strips, ${mixed} mixed`);
  delete sim.placeBuilding;
  console.log(
    'row houses | 8x8: 4 corners, 8 along the edges, 16 gardens |',
    shapes.join(', '),
    '| two roads: one corner | corner strips: one filler each in',
    strips,
    'of 200 blocks',
  );
}
// 8. the farm and industry's picker
{
  const city = open(farmsville);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 17 });
  const N = sim.N;
  const dev = sim.developerOf(9);
  const rule = dev && dev.rules.find((r) => r.kind === 'farm');
  const family = rule && sim.ruleFamily(rule, FARM);
  must(family && sim.farmPlaces(family), 'no farm rule or family for 9300');
  const places = sim.farmPlaces(family);
  must(
    places.house.every((i) => i.w === 3) &&
      places.sheds.every((i) => i.w === 2) &&
      places.yard.every((i) => i.w === 1 && !assets.isFiller(i.id)) &&
      places.fields.every((i) => i.w === 1 && assets.isFiller(i.id)) &&
      [places.house, places.sheds, places.yard, places.fields].map((l) => l.length).join() ===
        '1,2,4,2',
    'the farm family sorted: ' +
      Object.entries(places)
        .map(([k, l]) => k + ' ' + l.map((i) => i.id.toString(16)).join('/'))
        .join(', '),
  );
  const placed = [];
  sim.placeBuilding = (lot, item, x, y, state = BUILDING, turn = 0) => {
    placed.push({ item, x, y, state, turn });
    return true;
  };
  const out = { built: 0, moved: 0, begun: 0, started: 0, rebuilt: 0 };
  const zoneAt = city.zoneAt;
  const air = sim.airAt;
  const foul = sim.foulAt;
  let ringZone = 9;
  city.zoneAt = (x, y) => (x >= 100 && y >= 100 && x < 130 && y < 130 ? 9 : ringZone);
  sim.airAt = () => 0;
  sim.foulAt = () => 0;
  // road near the cells of the named edges of a block (x0, y0, x1, y1)
  const roadsOn = (b, ...edges) => {
    const d = new Uint8Array(N * N).fill(255);
    for (const e of edges) {
      for (let x = b.x0; x <= b.x1; x++) {
        for (let y = b.y0; y <= b.y1; y++) {
          const on =
            (e === 'top' && y === b.y0) ||
            (e === 'bottom' && y === b.y1) ||
            (e === 'left' && x === b.x0) ||
            (e === 'right' && x === b.x1);
          if (on) {
            d[y * N + x] = 1;
          }
        }
      }
    }
    sim.roadDist = d;
  };
  const block = (w, d) => ({ x0: 100, y0: 100, x1: 99 + w, y1: 99 + d });
  const farm = (b) => {
    placed.length = 0;
    return sim.applyRule(dev, rule, b, FARM, 2000, out, 0);
  };
  // a 12 x 10 block with road along its top: the yard 6 x 3 against the top, the rest fields
  const b = block(12, 10);
  roadsOn(b, 'top');
  must(farm(b), 'a farm refused a 12 x 10 block with road along the top');
  const cover = new Map();
  for (const e of placed) {
    for (let i = 0; i < e.item.w; i++) {
      for (let j = 0; j < e.item.w; j++) {
        const k = (e.x + i) * 1000 + e.y + j;
        cover.set(k, (cover.get(k) || 0) + 1);
      }
    }
  }
  const yard = placed.filter((e) => !assets.isFiller(e.item.id));
  const fields = placed.filter((e) => assets.isFiller(e.item.id));
  const yx = Math.min(...yard.map((e) => e.x));
  const yardTiles = yard.reduce((n, e) => n + e.item.w * e.item.w, 0);
  must(
    cover.size === 120 &&
      [...cover.values()].every((n) => n === 1) &&
      yard.filter((e) => e.item.w === 3).length === 1 &&
      yard.filter((e) => e.item.w === 2).length <= 2 &&
      yardTiles === 18 &&
      yard.every((e) => e.y + e.item.w - 1 <= 102 && e.x >= yx && e.x + e.item.w - 1 < yx + 6) &&
      yard.every((e) => e.state === BUILDING && e.turn === 0) &&
      fields.length === 102 &&
      fields.every((e) => e.state === OCCUPIED && e.turn === fields[0].turn),
    'a 12 x 10 farm: ' + placed.map((e) => `${e.item.id.toString(16)}@${e.x},${e.y}`).join(' '),
  );
  // the yard against the edge with the most road near: the left one here
  roadsOn(b, 'left');
  must(
    farm(b) &&
      placed
        .filter((e) => !assets.isFiller(e.item.id))
        .every((e) => e.x + e.item.w - 1 <= 103 && e.y + e.item.w - 1 <= 109),
    'a farm with road on the left: the yard not against the left',
  );
  // refusals
  const refused = [];
  const tryOne = (label, b2, ...edges) => {
    roadsOn(b2, ...edges);
    const took = farm(b2);
    refused.push(`${label} ${took ? 'taken' : 'refused'}`);
    return took;
  };
  must(!tryOne('7x10', block(7, 10), 'top'), 'a farm took a block 7 wide');
  must(!tryOne('no road', block(12, 10)), 'a farm took a block with no road near');
  must(
    !tryOne('three roads', block(12, 10), 'top', 'left', 'right'),
    'a farm took a block with road on three sides',
  );
  must(tryOne('two roads', block(12, 10), 'top', 'right'), 'a farm refused road on two sides');
  ringZone = 10;
  must(!tryOne('medium zone round', block(12, 10), 'top'), 'a farm beside a medium zone');
  ringZone = 22;
  must(tryOne('zone 22 round', block(12, 10), 'top'), 'a farm refused beside zone 22');
  ringZone = 9;
  sim.airAt = (x, y) => (x === 105 && y === 109 ? 451 : 0);
  must(!tryOne('foul air on an edge', block(12, 10), 'top'), 'a farm took an edge in foul air');
  sim.airAt = (x, y) => (x === 105 && y === 105 ? 451 : 0);
  must(tryOne('foul air inside', block(12, 10), 'top'), 'a farm refused foul air inside');
  sim.airAt = () => 0;
  // a block too large is cut to 18, keeping the end with road near
  const big = block(25, 22);
  roadsOn(big, 'right', 'bottom');
  must(farm(big), 'a farm refused a 25 x 22 block');
  const xs = placed.map((e) => e.x);
  const ys = placed.map((e) => e.y);
  must(
    Math.min(...xs) === 107 &&
      Math.max(...xs) === 124 &&
      Math.min(...ys) === 104 &&
      Math.max(...ys) === 121,
    `a 25 x 22 farm cut to ${Math.min(...xs)}..${Math.max(...xs)} x ${Math.min(...ys)}..${Math.max(...ys)}`,
  );
  refused.push('25x22 cut to 18x18 at the road');
  // the fields: one kind until a 3 in 10 draw (half of which draw the same kind), turned half
  // the time
  let changes = 0;
  let steps = 0;
  let turned = 0;
  const farms = 300;
  for (let n = 0; n < farms; n++) {
    roadsOn(b, 'top');
    farm(b);
    const f = placed.filter((e) => assets.isFiller(e.item.id));
    turned += f[0].turn;
    for (let i = 1; i < f.length; i++) {
      const prev = f[i - 1];
      const next = f[i];
      // only steps between neighbours in the walk
      const along = f[0].turn
        ? next.x === prev.x + 1 && next.y === prev.y
        : next.y === prev.y + 1 && next.x === prev.x;
      if (along) {
        steps++;
        changes += next.item.id !== prev.item.id ? 1 : 0;
      }
    }
  }
  const changeShare = changes / steps;
  must(
    changeShare > 0.12 && changeShare < 0.18 && turned / farms > 0.42 && turned / farms < 0.6,
    `fields: ${changeShare.toFixed(3)} of steps change kind, ${turned} of ${farms} turned`,
  );
  // the game's farms: fields turned either way, buildings never
  let fieldsTurned = 0;
  let fieldsAll = 0;
  let housesTurned = 0;
  for (const building of city.buildings) {
    if (building.fam === FARM) {
      if (assets.isFiller(building.id)) {
        fieldsAll++;
        fieldsTurned += building.pos >>> 30 ? 1 : 0;
      } else {
        housesTurned += building.pos >>> 30 ? 1 : 0;
      }
    }
  }
  must(
    housesTurned === 0 && fieldsTurned / fieldsAll > 0.4 && fieldsTurned / fieldsAll < 0.6,
    `Farmsville's farms: ${fieldsTurned} of ${fieldsAll} fields turned, ${housesTurned} buildings`,
  );
  delete sim.placeBuilding;
  city.zoneAt = zoneAt;
  sim.airAt = air;
  sim.foulAt = foul;
  // the picker: a farm drawn where no farm class fits gives nothing, unless asked again
  const farmAir = sim.farmAirOk;
  sim.farmAirOk = () => true;
  const chances = sim.industryChances;
  sim.industryChances = () => ({ farm: 90, clean: 30, dirty: 70 });
  const roll = sim.roll;
  sim.roll = () => 0;
  const at50 = sim.pickIndustry(dev, 50, true, 10, 10);
  const at100 = sim.pickIndustry(dev, 100, true, 10, 10);
  const at100again = sim.pickIndustry(dev, 100, true, 10, 10, false, true);
  const noFarm = sim.pickIndustry(dev, 50, true, 10, 10, true);
  sim.roll = (n) => n - 1;
  const dirty = sim.pickIndustry(dev, 50, true, 10, 10);
  const dearDirty = sim.pickIndustry(dev, 150, true, 10, 10);
  const dearAgain = sim.pickIndustry(dev, 150, true, 10, 10, false, true);
  sim.roll = roll;
  sim.farmAirOk = farmAir;
  sim.industryChances = chances;
  const group = (cls) => (cls ? dev.records.get(cls).group : '-');
  const picks = [at50, at100, at100again, noFarm, dirty, dearDirty, dearAgain].map(group).join('');
  must(picks === 'A-CCD--', 'the industrial picker: ' + picks);
  console.log(
    'farm | 12x10, road on top: farmhouse, ' +
      (yard.length - 1) +
      ' outbuildings and yard pieces on 18 yard tiles, 102 fields |',
    refused.join(', '),
    `| fields change kind at ${changeShare.toFixed(3)} of steps, ${turned} of ${farms} turned |`,
    `Farmsville ${fieldsTurned} of ${fieldsAll} fields turned | picker ${picks}`,
  );
}
// 9. the large lot and three of a kind
{
  const city = open(path.join(root, 'Cities', 'Berlin, Germany.sc3'));
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 19 });
  const N = sim.N;
  const ruleOf = (kind) => {
    for (const z of [1, 2, 3]) {
      const dev = sim.developerOf(z);
      const rule = dev && dev.rules.find((r) => r.kind === kind);
      if (rule) {
        return [dev, rule];
      }
    }
    return [];
  };
  const [dev, large] = ruleOf('large');
  const family = large && sim.ruleFamily(large, 3500);
  must(family && sim.largePlaces(family), 'no large lot rule or family for 3500');
  // the family sorted by its layout flags; the lists it lacks taken from the opposite, turned
  const places = sim.largePlaces(family);
  const ids = (name) =>
    places[name].items
      .map((i) => i.id.toString(16))
      .sort()
      .join('/') + (places[name].turn ? ' turned' : '');
  const want = {
    topLeft: 'bed turned',
    bottomRight: 'bed',
    bottomLeft: 'bfe turned',
    topRight: 'bfe',
    left: 'bee turned',
    right: 'bee',
    leftOnce: 'bfc/bfd turned',
    rightOnce: 'bfc/bfd',
    top: 'bc9 turned',
    bottom: 'bc9',
    topOnce: 'bef/bf8 turned',
    bottomOnce: 'bef/bf8',
    centre: '78/7a/bb8/bdf/be0/c05',
    inside: 'bdd',
    insideRare: 'bdb/bdc',
  };
  for (const [name, list] of Object.entries(want)) {
    must(ids(name) === list, `the large lot's ${name}: ${ids(name)}, not ${list}`);
  }
  const placed = [];
  sim.placeBuilding = (lot, item, x, y, state = BUILDING, turn = 0) => {
    placed.push({ item, x, y, state, turn });
    return true;
  };
  const out = { built: 0, moved: 0, begun: 0, started: 0, rebuilt: 0 };
  const block = (w, d) => ({ x0: 100, y0: 100, x1: 99 + w, y1: 99 + d });
  sim.roadDist = new Uint8Array(N * N);
  // an 8 x 8 block cut to 6 x 6 from its first corner: the centre clear of the edges, a corner
  // piece in each corner, one piece on each edge tile (at most one once-only piece an edge), an
  // inside piece finished at once on every other inside tile
  let onceEdges = 0;
  let rare = 0;
  let inside = 0;
  const lots = 300;
  for (let n = 0; n < lots; n++) {
    placed.length = 0;
    must(sim.applyRule(dev, large, block(8, 8), 3500, 2000, out, 0), 'a large lot refused 8 x 8');
    const centre = placed[0];
    const size = centre.item.w;
    const at = (x, y) => placed.filter((e) => e.x === x && e.y === y);
    const corners = [at(100, 100), at(105, 105), at(100, 105), at(105, 100)];
    const edge = placed.slice(5, 21);
    const inner = placed.slice(21);
    must(
      placed.every((e) => e.x <= 105 && e.y <= 105) &&
        centre.x >= 101 &&
        centre.y >= 101 &&
        centre.x + size <= 105 &&
        centre.y + size <= 105 &&
        corners.every((c) => c.length === 1 && c[0].item.w === 1) &&
        corners[0][0].turn === 2 &&
        corners[1][0].turn === 0 &&
        edge.every(
          (e) => (e.x === 100 || e.x === 105 || e.y === 100 || e.y === 105) && e.state === BUILDING,
        ) &&
        edge.every((e) => e.turn === (e.x === 100 || e.y === 100 ? 2 : 0)) &&
        inner.length === 16 - size * size &&
        inner.every((e) => e.state === OCCUPIED && e.turn === 0),
      'a large lot: ' +
        placed.map((e) => `${e.item.id.toString(16)}@${e.x},${e.y}/${e.turn}`).join(' '),
    );
    for (const name of ['left', 'top', 'bottom', 'right']) {
      const once = new Set(places[name + 'Once'].items);
      const on = edge
        .filter((e) => once.has(e.item))
        .filter((e) =>
          name === 'left'
            ? e.x === 100
            : name === 'right'
              ? e.x === 105
              : name === 'top'
                ? e.y === 100
                : e.y === 105,
        );
      must(on.length <= 1, `a large lot: ${on.length} once-only pieces on the ${name} edge`);
      onceEdges += on.length;
    }
    rare += inner.filter((e) => places.insideRare.items.includes(e.item)).length;
    inside += inner.length;
  }
  // a once-only piece comes up on an edge of 4 tiles at 1 - 0.8^4 (0.59); the rare inside piece
  // at 5 in 100
  must(
    onceEdges / (4 * lots) > 0.53 &&
      onceEdges / (4 * lots) < 0.65 &&
      rare / inside > 0.03 &&
      rare / inside < 0.07,
    `a large lot: once-only pieces on ${onceEdges} of ${4 * lots} edges, ${rare} of ${inside} inside rare`,
  );
  // no road in reach of a corner: no corner piece there; refusals
  sim.roadDist = new Uint8Array(N * N).fill(255);
  placed.length = 0;
  sim.applyRule(dev, large, block(6, 6), 3500, 2000, out, 0);
  must(
    placed.filter((e) => [100, 105].includes(e.x) && [100, 105].includes(e.y)).length === 0 &&
      placed.length === 1 + 16 + 16 - placed[0].item.w ** 2,
    'a large lot out of reach of road still laid its corners',
  );
  sim.roadDist = new Uint8Array(N * N);
  const tried = [];
  for (const [w, d, net, ok] of [
    [3, 6, 2000, false],
    [6, 3, 2000, false],
    [4, 4, 2000, true],
    [6, 6, 199, false],
    [6, 6, 200, true],
  ]) {
    placed.length = 0;
    const took = sim.applyRule(dev, large, block(w, d), 3500, net, out, 0);
    must(took === ok, `a large lot on ${w} x ${d} with ${net}: ${took}`);
    tried.push(`${w}x${d}/${net} ${took ? 'taken' : 'refused'}`);
  }
  // three of a kind, by the class with one building in its family (Goodplace Arms, 2 x 2), each
  // layout forced by the draw and tried from the top or top left
  const [devThree, three] = ruleOf('three');
  const goodplace = three && sim.ruleFamily(three, 3900);
  must(goodplace && sim.threePlaces(goodplace), 'no three of a kind rule or family for 3900');
  must(
    sim.threePlaces(goodplace).bld.length === 1 && sim.threePlaces(goodplace).fill.length === 5,
    "three of a kind's family for 3900: " +
      JSON.stringify(sim.threePlaces(goodplace).fill.map((i) => i.id)),
  );
  const roll = sim.roll;
  let draw = 0;
  sim.roll = (n) => (n === 100 ? draw : n === 4 ? 0 : roll.call(sim, n));
  // road along the outside of the named sides of a block, from one tile to another of each
  const roads = (lines) => {
    const d = new Uint8Array(N * N).fill(255);
    for (const [x0, y0, x1, y1] of lines) {
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          d[y * N + x] = 0;
        }
      }
    }
    sim.roadDist = d;
  };
  const laid = () =>
    placed
      .map((e) => (e.item.w === 2 ? `B${e.x},${e.y}${e.turn ? 't' : ''}` : `${e.x},${e.y}`))
      .sort()
      .join(' ');
  const layout = (d, b, lines, net = 2000) => {
    draw = d;
    roads(lines);
    placed.length = 0;
    return sim.applyRule(devThree, three, b, 3900, net, out, 0) ? laid() : 'refused';
  };
  const cases = [
    // an L at the top left corner, road along the top and left
    [
      0,
      block(6, 6),
      [
        [99, 99, 106, 99],
        [99, 99, 99, 106],
      ],
      'B100,100 B100,102 B102,100 102,102 102,103 103,102 103,103',
    ],
    // the top left and top right corners without road on the left and the right: the bottom
    // right, the next with road along both its sides
    [
      10,
      block(6, 6),
      [
        [99, 106, 106, 106],
        [106, 99, 106, 106],
      ],
      'B102,104 B104,102 B104,104 102,102 102,103 103,102 103,103',
    ],
    // the row of three along the top: the middle one against the road, turned
    [
      40,
      block(6, 3),
      [[100, 99, 105, 99]],
      '100,100 101,100 102,102 103,102 104,100 105,100 B100,101 B102,100t B104,101',
    ],
    // along the bottom: the two beside it against the road
    [
      40,
      block(6, 4),
      [[100, 104, 105, 104]],
      '100,101 101,101 102,103 103,103 104,101 105,101 B100,102 B102,101t B104,102',
    ],
    // two with a line of fillers between: 4 of the 5 tiles along the top with road
    [80, block(5, 2), [[100, 99, 103, 99]], '102,100 102,101 B100,100 B103,100t'],
    // all 5: refused, as is a block too small, and too little demand
    [80, block(5, 2), [[100, 99, 104, 99]], 'refused'],
    [
      0,
      block(4, 3),
      [
        [99, 99, 106, 99],
        [99, 99, 99, 106],
      ],
      'refused',
    ],
  ];
  for (const [d, b, lines, expect] of cases) {
    const got = layout(d, b, lines);
    must(
      got === expect.split(' ').sort().join(' '),
      `three of a kind, draw ${d}: ${got}, not ${expect}`,
    );
  }
  must(
    layout(
      0,
      block(6, 6),
      [
        [99, 99, 106, 99],
        [99, 99, 99, 106],
      ],
      19,
    ) === 'refused' &&
      layout(
        0,
        block(6, 6),
        [
          [99, 99, 106, 99],
          [99, 99, 99, 106],
        ],
        20,
      ) !== 'refused',
    'three of a kind asks for demand of a hundredth of the top',
  );
  must(
    layout(40, block(6, 3), [[100, 99, 105, 99]]) && placed.every((e) => e.state === BUILDING),
    'three of a kind: everything under construction',
  );
  sim.roll = roll;
  delete sim.placeBuilding;
  // the layouts in the game's cities: copies of one building in the third layout's pair (the
  // second turned, a tile between) have road along 2n of the 2n + 1 tiles of a side, never all
  let pairs = 0;
  let twoN = 0;
  let full = 0;
  for (const f of files) {
    if (!/\.sc3$/i.test(f)) {
      continue;
    }
    const c = open(f);
    const s = new Sim(c, new Editor(c, assets), { invented: true, seed: 1 });
    s.survey();
    const M = s.N;
    const line = (x0, y0, x1, y1) => {
      let k = 0;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          k += x >= 0 && y >= 0 && x < M && y < M && s.roadDist[y * M + x] === 0 ? 1 : 0;
        }
      }
      return k;
    };
    const at = new Map(c.buildings.map((b) => [b.x + ',' + b.y, b]));
    for (const b of c.buildings) {
      if (b.w < 2 || b.pos >>> 30 || ![3700, 3900, 4300, 4500].includes(b.fam)) {
        continue;
      }
      const n = b.w;
      for (const [dx, dy, sides] of [
        [
          n + 1,
          0,
          [line(b.x, b.y - 1, b.x + 2 * n, b.y - 1), line(b.x, b.y + n, b.x + 2 * n, b.y + n)],
        ],
        [
          0,
          n + 1,
          [line(b.x - 1, b.y, b.x - 1, b.y + 2 * n), line(b.x + n, b.y, b.x + n, b.y + 2 * n)],
        ],
      ]) {
        const o = at.get(b.x + dx + ',' + (b.y + dy));
        if (o && o.id === b.id && o.pos >>> 30 === 2) {
          pairs++;
          twoN += sides.includes(2 * n) ? 1 : 0;
          full += sides.includes(2 * n + 1) ? 1 : 0;
        }
      }
    }
  }
  must(
    pairs > 10 && twoN * 2 > pairs && full === 0,
    `the game's pairs: ${twoN} of ${pairs} with 2n, ${full} with all`,
  );
  console.log(
    'large lot | 300 lots of 8 x 8 cut to 6 x 6:',
    `once-only pieces on ${onceEdges} of ${4 * lots} edges, ${rare} of ${inside} inside tiles rare |`,
    tried.join(', '),
    `| three of a kind: ${cases.length} layouts as the game lays them | the game's pairs: ${twoN} of ${pairs} with road along 2n of 2n + 1, none along all`,
  );
}
console.log('checkdeveloper: all passed');
