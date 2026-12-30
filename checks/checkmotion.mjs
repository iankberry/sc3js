// Exercises what moves over the city view, without a browser: cars, people, smoke and the no-power
// bolt (src/motion/).
//  1. The game's artwork and tables.  Every vehicle and person the game's producer tables can send
//     out has all of its drawings (144 to a vehicle, 16 to each step of every animation a person
//     has, walking or standing); the game's traffic blocks, lanes, pavements and scripts are
//     loaded; the bolt has its three colours at all five zooms; the ordinary smoke and the four
//     power-plant plumes have every picture, each a mask and its colours of one size; every
//     building that lists smoke lists stacks for all five zooms and four drawings, with an effect
//     this project knows.  Smoke keeps the pace measured on the longplay: a picture every quarter
//     of a second, a factory's smoke in bursts with rests between.
//  2. The game's cities.  In each, twenty seconds are run.  Every car and person stays on a tile
//     whose traffic block it is moving on.  On a straight road cars keep to the game's lane, 46 to
//     49 of 256 to the right of the middle, at the lane's own speed (64,000, which is 0.5556 of a
//     tile a second); people keep to the pavement, 15 or 16 of 256 from the tile's edge, at a pace
//     their script allows; cars in one lane do not sit on top of each other; the streets stay about
//     as full as they started.  Highways carry cars, at the highways' faster speeds.  Some people
//     are standing, playing an animation their script names, and people step from one tile's
//     pavement to the next's.  Every stack falls on its own building.  The list for drawing is made
//     for all five zooms and four turns: no cars further out than zoom 3/5, no people further out
//     than 4/5, as in the game.  Held against the road artwork: every car seen on level road in
//     those twenty seconds is over a road piece's picture, and so is all but a handful of the
//     people; nothing moves further in a thirtieth of a second than its pace allows.  Then every
//     way of every block on every level road tile, whether or not a car happened to take it: the
//     lane's middle and 0.08 of a tile to either side stay over road artwork, and where two tiles
//     join, the lane on one ends where the lane on the next begins (the game's own lanes sit up to
//     an eighth of a tile apart at a few rare joins, which are counted).  Every wide curve the game
//     laid carries the lanes its blocks give it: both on two tiles and one or none on the others.
//     Every lane and pavement of every sloped road tile, whichever way it faces, lies on the
//     ground (within a fifth of a step), so that nothing climbing to a bridge floats over the road.
//  3. Hiding.  A bolt put on the ground behind a tall building does not show through it, and one
//     put in front of it is drawn whole; a bolt on a building is drawn over that building.
//  4. A new town.  Zoned land with no power gets bolts on the lattice the longplay shows (one to
//     six tiles) and nowhere else; a power plant and a line takes every one away.  A factory built
//     without power has a bolt and no smoke; with power, smoke and no bolt.  A road nothing
//     has driven has no cars; with traffic on it it has 0.008 of that traffic in cars
//     (motion/producer.js), and when it is bulldozed they are gone.
//  5. Wide curves and diagonals laid in build mode.  A straight road turned diagonal gets the
//     game's 2 x 2 curve: the tile inside the bend has no lanes, and the two lanes run either side
//     of the yellow line painted on the other three (0.13 to 0.185 of a tile from it, never on it);
//     the same for a diagonal turned into the other diagonal.  A car and a person sent along the
//     road go round both curves to the diagonal's last piece, are turned round by the road's end as
//     the game's blocks have it, and come back along the other side to where they started, without
//     leaving the artwork or jumping, at the game's pace: a car 0.5556 of a tile a second, a person
//     0.1085 (12,500).  The person comes back round the outside of the curve, over the corner of
//     the tile the lanes miss.
//  6. Tunnels.  In Mount Herrang, whose tunnels the game bored, two minutes are run.  A car on a
//     tunnel mouth's tile is at the level the tunnel runs at, not on the ground that rises over
//     the arch; it shows whole at the open edge of the tile and not at all under the arch, and
//     nothing is listed for drawing further in than the arch; cars go in at the mouths and come
//     out of them, and one that has come out from under the hill does not stand at the mouth
//     behind those still under it.
// usage: node checks/checkmotion.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import { paintMovers } from '../src/motion/paint.js';
import {
  CAR_SPEED,
  IN_TUBE,
  MOUTH_ARCH,
  MOST_PEOPLE,
  SPEED_UNIT,
  STEP_TIME,
  WALK_SPEED,
} from '../src/motion/rules.js';
import { viewXY } from '../src/render/rotation.js';
import { Scene } from '../src/render/scene.js';
import { Surface } from '../src/render/surface.js';
import { OCCUPIED } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};

// ----- 1. the artwork -----
must(
  assets.vehicles.size &&
    assets.people.size &&
    assets.walks.size &&
    assets.carMakers.size &&
    assets.peopleMakers.size,
  "the game's tables of vehicles and people (Apps/Res/SSimData) were not found under " + root,
);
const first = open(files.find((f) => /Farmsville/i.test(f)) || files[0]);
const probe = new Motion(first, assets, new Editor(first, assets), null);
let vehicles = 0;
let persons = 0;
let pictures = 0;
for (const [n] of assets.carMakers) {
  const m = probe.maker(true, n);
  if (!m) {
    continue;
  }
  for (const [id] of m.list) {
    vehicles++;
    for (let zoom = 2; zoom <= 4; zoom++) {
      for (let k = 0; k < 48; k++) {
        must(
          probe.carSprite(id, zoom, k, k >= 32 ? k - 32 : -1),
          'vehicle ' + id + ' has no drawing ' + k + ' at zoom ' + zoom,
        );
        pictures++;
      }
    }
  }
}
let animations = 0;
for (const [n] of assets.peopleMakers) {
  const m = probe.maker(false, n);
  if (!m) {
    continue;
  }
  for (const [id, , type] of m.list) {
    persons++;
    // every animation the game lists for the person has all of its drawings, and so does every
    // animation its script calls for
    const all = assets.anims.get(id);
    must(all && all.size, 'person ' + id + ' has no animations');
    const steps = assets.scripts.get(assets.personScript.get(type));
    must(steps, 'person type ' + type + ' has no script');
    const called = new Set();
    const walkScript = (st, depth) => {
      for (const q of st) {
        if (q.op === 0) {
          called.add(q.a[2]);
        } else if (q.op === 1) {
          called.add(q.a[0]);
        } else if (q.op === 2 && depth < 6) {
          walkScript(assets.scripts.get(q.a[2]) || [], depth + 1);
        }
      }
    };
    walkScript(steps, 0);
    for (const anim of new Set([...all.keys(), ...called])) {
      animations++;
      const fr = probe.frames(id, anim);
      must(fr.length, 'person ' + id + ' has nothing to show for animation ' + anim);
      for (let zoom = 3; zoom <= 4; zoom++) {
        for (let h = 0; h < 8; h++) {
          for (let s = 0; s < fr.length; s++) {
            must(
              probe.walkerSprite(id, zoom, h, s, anim),
              'person ' +
                id +
                ' has no drawing for animation ' +
                anim +
                ', heading ' +
                h +
                ', step ' +
                s,
            );
            pictures++;
          }
        }
      }
    }
  }
}
must(
  assets.blocks.size > 800 &&
    assets.lanePaths.size > 900 &&
    assets.walkPaths.size > 150 &&
    assets.scripts.size >= 20 &&
    assets.personScript.size > 40 &&
    assets.vehicleInfo.size > 60,
  'the traffic blocks, lanes, pavement paths and scripts of the game were not all found under ' +
    root,
);
must(STEP_TIME === 0.3, 'a drawing of a walk is shown for 0.3 seconds');
must(
  vehicles > 50 && persons > 100,
  'too few vehicles or people in the producer tables: ' + vehicles + ', ' + persons,
);
for (let zoom = 0; zoom < 5; zoom++) {
  for (let c = 0; c < 3; c++) {
    const b = probe.bolt(zoom, c);
    must(
      b && b.w * 3 === assets.sprite((0xfffe1600 + zoom) >>> 0, 0).w && b.px.some((p) => p),
      'no bolt of colour ' + c + ' at zoom ' + zoom,
    );
  }
}
{
  const b = probe.bolt(3, 0);
  must(
    b.w === 16 && b.h === 54,
    'the bolt at zoom 4/5 should be 16 x 54, as on the longplay: ' + b.w + ' x ' + b.h,
  );
  const px = (n) => {
    const s = probe.bolt(4, n);
    let r = 0;
    let g = 0;
    let bl = 0;
    let k = 0;
    for (const p of s.px) {
      if (p) {
        r += p & 255;
        g += (p >>> 8) & 255;
        bl += (p >>> 16) & 255;
        k++;
      }
    }
    return [r / k, g / k, bl / k];
  };
  const y = px(0);
  const t = px(1);
  const bg = px(2);
  must(
    y[0] > 200 && y[1] > 200 && y[2] < y[0] - 40,
    'the first bolt should be yellow: ' + y.map(Math.round),
  );
  must(bg[2] > bg[0], 'the third bolt should be blue-grey: ' + bg.map(Math.round));
  must(t[0] > t[2] && t[0] < y[0], 'the second bolt should be tan: ' + t.map(Math.round));
}
let smokes = 0;
for (const id of [0xfc, 0x484e, 0x484f, 0x4850, 0x4854]) {
  const parts = probe.smokeParts(id);
  must(parts, 'no smoke ' + id.toString(16));
  for (let zoom = 0; zoom < 5; zoom++) {
    for (let part = 0; part < 3; part++) {
      for (let f = 0; f < parts[part]; f++) {
        const s = probe.smoke(id, zoom, part, f);
        must(
          s && s.alpha,
          'smoke ' + id.toString(16) + ' has no picture ' + part + '.' + f + ' at zoom ' + zoom,
        );
        smokes++;
      }
    }
  }
}
{
  const s = probe.smoke(0xfc, 4, 1, 3);
  let top = 0;
  for (const p of s.px) {
    top = Math.max(top, p >>> 24);
  }
  must(top === 255, "the thickest part of a plume should be solid (the mask's 31): " + top);
}
let smoking = 0;
// one building (Armpit Central) shows two of its four stacks in one drawing
for (const st of [assets.base, ...assets.sets.values()]) {
  for (const key of st.tkb.keys()) {
    const [typ, id] = key.split(':').map(Number);
    if (typ !== 0x57e) {
      continue;
    }
    const occupant = assets.occupant(typ, id);
    const k = occupant && occupant.get(0x67);
    const table = k && assets.spriteTable(k[0]);
    if (!table || !table.emitters.length) {
      continue;
    }
    smoking++;
    const per = new Map();
    for (const e of table.emitters) {
      must(
        probe.smokeParts(e.id),
        'building ' + id + ' lists an effect this project does not know: ' + e.id.toString(16),
      );
      per.set(e.zoom * 4 + e.turn, (per.get(e.zoom * 4 + e.turn) || 0) + 1);
    }
    must(
      per.size === 20 &&
        [0, 1, 2, 3].every((t) => [1, 2, 3, 4].every((z) => per.get(z * 4 + t) === per.get(t))),
      'building ' + id + ' should list stacks for all four drawings, the same number at every zoom',
    );
  }
}
must(smoking >= 10, 'too few buildings with smoke: ' + smoking);
// Smoke's pace, as measured on the longplay: every stack shows a picture for a quarter of a second,
// 0.233 to 0.275 s, a time of its own.  A plant's plume goes round its pictures in order.  A
// factory's smoke shows its starting set, whole rounds of the repeating set (most often one) and
// its stopping set, in order, then nothing for 1 to 11 seconds.
let pace;
{
  const steps = [];
  const runs = [];
  const rests = [];
  const DT = 0.01;
  for (let k = 0; k < 200; k++) {
    const id = k % 4 ? 0xfc : 0x4850;
    const plan = probe.smokePlan(id, k * 37 + 1, k * 11 + 5);
    const parts = plan.parts;
    steps.push(plan.step);
    must(
      plan.step >= 0.233 && plan.step <= 0.275 && plan.phase >= 0,
      "a stack's picture time off the longplay's: " + plan.step,
    );
    let last = probe.smokeAt(plan, 0);
    let since = 0;
    let run = 0;
    let whole = false;
    let changes = 0;
    for (let i = 1; i < 30000; i++) {
      const t = i * DT;
      const at = probe.smokeAt(plan, t);
      const same = at === last || (at && last && at[0] === last[0] && at[1] === last[1]);
      if (same) {
        continue;
      }
      if (last && changes) {
        must(
          Math.abs(t - since - plan.step) <= DT + 1e-9,
          'a picture shown for ' +
            (t - since).toFixed(3) +
            ' s by a stack whose time is ' +
            plan.step.toFixed(3),
        );
      }
      if (id !== 0xfc) {
        must(
          at && last && at[0] === 1 && at[1] === (last[1] + 1) % parts[1],
          'a plume out of order',
        );
      } else if (!last) {
        must(at[0] === 0 && at[1] === 0, 'smoke should start with its first starting picture');
        if (whole) {
          rests.push(t - since);
          must(
            t - since >= 1 - 2 * DT - plan.step && t - since <= 11 + 2 * DT + plan.step,
            'a rest of ' + (t - since).toFixed(2) + ' s',
          );
        }
        run = 1;
        whole = true;
      } else if (!at) {
        must(
          last[0] === 2 && last[1] === parts[2] - 1,
          'smoke should stop after its last stopping picture',
        );
        if (whole) {
          runs.push(run);
          must(
            (run - parts[0] - parts[2]) % parts[1] === 0 && run >= parts[0] + parts[2],
            'a burst of ' + run + ' pictures',
          );
        }
      } else {
        run++;
        must(
          at[0] === last[0]
            ? at[1] === (last[1] + 1) % parts[at[0]] && (at[0] === 1 || at[1] > 0)
            : at[1] === 0 &&
                last[1] === parts[last[0]] - 1 &&
                (at[0] === last[0] + 1 || (last[0] === 0 && at[0] === 2)),
          'smoke out of order: ' + last + ' then ' + at,
        );
      }
      last = at;
      since = t;
      changes++;
    }
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const loops = runs.map((r) => (r - 15) / 8).sort((a, b) => a - b);
  const step = mean(steps);
  const rest = mean(rests);
  must(
    step > 0.248 && step < 0.257,
    'the mean time a picture is shown should be a quarter of a second: ' + step.toFixed(4),
  );
  must(
    new Set(steps.map((v) => v.toFixed(3))).size > 20,
    'stacks should not all keep the same time',
  );
  must(
    loops.length > 1000 &&
      loops[loops.length >> 1] === 1 &&
      loops[0] === 0 &&
      loops[loops.length - 1] >= 4 &&
      loops[loops.length - 1] <= 7,
    'a burst should most often go round once, sometimes not at all and sometimes four times or more',
  );
  must(
    rest > 2.5 && rest < 4.5,
    'the mean rest should be three to four seconds: ' + rest.toFixed(2),
  );
  pace = {
    secondsAPicture: +step.toFixed(4),
    meanRounds: +mean(loops).toFixed(2),
    meanRest: +rest.toFixed(2),
  };
}

// ----- 2. the game's cities -----
const tot = {
  paces: [Infinity, -Infinity, Infinity, -Infinity],
  cities: 0,
  cars: 0,
  walkers: 0,
  stacks: 0,
  bolts: 0,
  close: 0,
  lanes: 0,
  deck: 0,
  onDeck: 0,
  onHighway: 0,
  highwayPace: 0,
  standing: 0,
  crossing: 0,
  wideCurves: 0,
  onCurve: 0,
  seen: 0,
  offArt: 0,
  longestStep: [0, 0],
  blocks: 0,
  ways: 0,
  waysOffArt: 0,
  joints: 0,
  hops: 0,
  wideHops: 0,
  looseEnds: 0,
  slopeWays: 0,
  slopeOff: 0,
};
const offSlope = new Set();
const bad = [];
const p = { x: 0, y: 0, dx: 0, dy: 0, lift: 0, rise: 0 };
const NUDGE = [
  [0, 0],
  [-0.02, -0.02],
  [0.02, -0.02],
  [0.02, 0.02],
  [-0.02, 0.02],
];
const off = [new Map(), new Map()];
const offWays = new Map();
const waysDone = new Set();
const acts = new Map();
const wide = new Set();
// the game's own junctions of a straight road with a diagonal, which build mode does not lay
const MEETS = new Set([0x2bcb, 0x2bcc, 0x2bcd, 0x2bce, 0x36ce, 0x36cf]);
// is this point of the map over a road piece's artwork (or within 0.02 of a tile of it: the
// pictures can stop a pixel short at a tile's edge)
const onArtOf = (editor) => (x, y) =>
  NUDGE.some(([i, j]) => {
    const ix = Math.floor(x + i);
    const iy = Math.floor(y + j);
    const pc = editor.pieceAt(ix, iy);
    return (
      !!pc &&
      editor.kindsOf(pc.id).includes('road') &&
      editor.artAt(pc.id, pc.pos >>> 30, x + i - ix, y + j - iy)
    );
  });
const CURVE = (id) => id >= 0x36b0 && id <= 0x36c1;
const STRAIGHT = 0x1d;
const ROAD_PACE = 64000 / SPEED_UNIT;
// the paces a person's script allows, by the game's type number: [slowest, fastest] over every walk
// in it and in the scripts it runs
const scriptPaces = new Map();
{
  const span = (steps, depth, out) => {
    for (const st of steps) {
      if (st.op === 0) {
        out[0] = Math.min(out[0], (st.a[3] - st.a[4]) / SPEED_UNIT);
        out[1] = Math.max(out[1], (st.a[3] + st.a[4]) / SPEED_UNIT);
      } else if (st.op === 2 && depth < 6 && assets.scripts.get(st.a[2])) {
        span(assets.scripts.get(st.a[2]), depth + 1, out);
      }
    }
    return out;
  };
  for (const [type, num] of assets.personScript) {
    const steps = assets.scripts.get(num);
    if (steps) {
      scriptPaces.set(type, span(steps, 0, [Infinity, -Infinity]));
    }
  }
}
for (const f of files) {
  const name = path.basename(f);
  try {
    const city = open(f);
    const editor = new Editor(city, assets);
    const sim = new Sim(city, editor, { invented: true, seed: 3 });
    // (far more cars than the game's 200, so that every kind of lane is driven)
    const mo = new Motion(city, assets, editor, sim, { seed: 5, mostCars: 6000 });
    const N = city.N;
    tot.cities++;
    // The cars are the producer's (producer.js): it stops at one more than there should be, as
    // the game's does.  The trains, the garbage trucks and the fire engines are sent out by
    // counts of their own (trains.js, trucks.js); the people by the buildings, 400 at the most
    // (people.js).
    const ownCount = mo.cars.filter((car) => car.prod).length;
    must(
      ownCount <= mo.wantCars + 1 && mo.walkers.length <= Math.min(MOST_PEOPLE, mo.peopleWanted()),
      'more cars or people than wanted',
    );
    const cars0 = mo.cars.length;
    const walkers0 = mo.walkers.length;
    if (!mo.roads) {
      must(!mo.cars.length && !mo.walkers.length, 'cars or people with no road');
    }
    const onArt = onArtOf(editor);
    const idAt = (k) => editor.pieceAt(k % N, (k - (k % N)) / N).id;
    const flat = (k) => {
      const x = k % N;
      const y = (k - x) / N;
      const h = editor.corners(x, y);
      return (
        h[0] === h[1] &&
        h[1] === h[2] &&
        h[2] === h[3] &&
        !editor.bridgePiece(editor.pieceAt(x, y).id)
      );
    };
    const look = () => {
      [mo.cars, mo.walkers].forEach((list, who) => {
        for (const a of list) {
          must(
            (who ? mo.walkNet : mo.netsFor(a.rail))[a.k] === a.g && a.g,
            'something is on a tile with no ' + (who ? 'pavement' : 'lane'),
          );
          must(a.w || a.hop || who, 'a car on no lane');
          const len = a.hop ? a.hop.len : a.w ? a.w.len : 0;
          must(
            a.s >= 0 && a.s <= len + 1e-9,
            'further along its way than the way is long: ' + a.s + ' of ' + len,
          );
          mo.where(a, p);
          const tx = a.k % N;
          const ty = (a.k - tx) / N;
          const fx = p.x - tx;
          const fy = p.y - ty;
          const slack = a.hop ? 0.2 : 0.001;
          must(
            Number.isFinite(p.x) &&
              Number.isFinite(p.y) &&
              Number.isFinite(p.lift) &&
              fx > -slack &&
              fx < 1 + slack &&
              fy > -slack &&
              fy < 1 + slack,
            'off its tile: ' + fx + ', ' + fy,
          );
          must(p.dx || p.dy, 'no heading');
          // a subway train runs under whatever is on the surface: the rest is about the road
          if (!who && a.rail === IN_TUBE) {
            continue;
          }
          const id = idAt(a.k);
          if (id === STRAIGHT && !a.hop && a.w) {
            // on a plain straight road: the game's lanes are 47 and 48 of 256 from the middle, on
            // the right; its pavements 15 of 256 from the edge
            const side = p.dx > 0 ? 0.5 - fy : p.dx < 0 ? fy - 0.5 : p.dy > 0 ? fx - 0.5 : 0.5 - fx;
            // the paths run at 15 and 240 of 0 to 255
            if (!who) {
              must(
                side > 46 / 256 && side < 49 / 256,
                'a car not in the right-hand lane of a straight road: ' + side,
              );
            } else {
              must(
                Math.abs(Math.min(p.dx ? fy : fx, 1 - (p.dx ? fy : fx)) - 15.5 / 256) < 0.6 / 256,
                'a walker off the pavement of a straight road',
              );
            }
          }
          if (!who && a.w && id === STRAIGHT) {
            must(
              Math.abs(a.w.v - ROAD_PACE) < 1e-9,
              "a straight road's lane should be 64,000: " + a.w.v * SPEED_UNIT,
            );
          }
          if (flat(a.k) && p.lift < 0.01) {
            tot.seen++;
            if (!onArt(p.x, p.y)) {
              tot.offArt++;
              off[who].set(id, (off[who].get(id) || 0) + 1);
            }
          }
          must(Number.isFinite(mo.level(a.k, p.x, p.y, p.lift)), 'no height');
          if (!who && mo.deck.has(a.k)) {
            tot.onDeck++;
          }
          if (!who && !mo.road[a.k] && p.lift > 1.5 && a.w) {
            tot.onHighway++;
            if (a.w.v > ROAD_PACE * 1.2) {
              tot.highwayPace++;
            }
          }
          if (who) {
            const span = scriptPaces.get(a.type);
            if (a.stand > 0) {
              tot.standing++;
              acts.set(a.type + ':' + a.anim, (acts.get(a.type + ':' + a.anim) || 0) + 1);
              must(
                a.anim !== 1 && mo.frames(a.art, a.anim).length > 0,
                'a person standing with no animation to play',
              );
            } else if (span && !a.last) {
              must(
                a.v >= Math.max(2000 / SPEED_UNIT, span[0]) - 1e-9 && a.v <= span[1] + 1e-9,
                'person ' +
                  a.type +
                  ' walks at ' +
                  (a.v * SPEED_UNIT).toFixed(0) +
                  ", outside its script's " +
                  span.map((v) => Math.round(v * SPEED_UNIT)),
              );
              if (assets.personScript.get(a.type) === 1) {
                if (a.v < tot.paces[2]) {
                  tot.paces[2] = a.v;
                }
                if (a.v > tot.paces[3]) {
                  tot.paces[3] = a.v;
                }
              }
            }
            if (a.hop && a.hop.side >= 0) {
              tot.crossing++;
            }
            must(a.pieces < mo.walkMost, 'a person walking on past the most pieces allowed');
          }
        }
      });
    };
    // nothing jumps: from one thirtieth of a second to the next a car or a person moves no further
    // than its pace allows (a car's lane changes pace where a road meets a highway, and a lane's
    // last point is 1/256 short of the next tile's first)
    const was = new Map();
    const step = () => {
      [mo.cars, mo.walkers].forEach((list, n) => {
        for (const a of list) {
          mo.where(a, p);
          const v = n ? (a.stand > 0 ? 0 : a.v) : a.w.v;
          const o = was.get(a);
          if (!n) {
            if (v < tot.paces[0]) {
              tot.paces[0] = v;
            }
            if (v > tot.paces[1]) {
              tot.paces[1] = v;
            }
          }
          if (o && !n && (a.through || 0) !== o[3]) {
            // it went into a tunnel and is at the other mouth
            o[0] = p.x;
            o[1] = p.y;
            o[2] = v;
            o[3] = a.through;
          } else if (o) {
            const d = Math.hypot(p.x - o[0], p.y - o[1]) - 1 / 256;
            const r = d / Math.max(v, o[2], 1e-3);
            if (r > tot.longestStep[n]) {
              tot.longestStep[n] = r;
            }
            o[0] = p.x;
            o[1] = p.y;
            o[2] = v;
          } else {
            was.set(a, [p.x, p.y, v, a.through || 0]);
          }
        }
      });
    };
    look();
    step();
    for (let i = 0; i < 600; i++) {
      mo.tick(1 / 30);
      step();
      if (i % 100 === 99) {
        look();
      }
    }
    // Every way of every block the city uses, whether or not a car happened to take it.  On a level
    // tile the lane and 0.08 of a tile to either side of it stay over road artwork; where a lane
    // leaves the tile for a tile that has lanes, the next tile's lane begins at that place: to
    // 1/256 of a tile nearly everywhere, 16/256 to one side at the highway ramps, and at a few of
    // the game's rarer pieces (its own junctions of a straight road with a diagonal, a bridge's
    // approach) up to 32/256.
    for (let k = 0; k < N * N; k++) {
      const g = mo.carNet[k];
      if (!g) {
        continue;
      }
      const x = k % N;
      const y = (k - x) / N;
      const pc = editor.pieceAt(x, y);
      const code = (pc.id << 8) | (pc.pos >>> 30);
      if (!waysDone.has(code) && flat(k) && mo.road[k]) {
        waysDone.add(code);
        tot.blocks++;
        const a = { k, g, w: null, s: 0, hop: null };
        for (const w of g.all) {
          tot.ways++;
          a.w = w;
          let ok = true;
          if (w.ls.every((v) => v < 0.01)) {
            for (let t = 0.02; t < 1 && ok; t += 0.04) {
              a.s = t * w.len;
              mo.where(a, p);
              const l = Math.hypot(p.dx, p.dy);
              const rx = (p.dy / l) * 0.08;
              const ry = (-p.dx / l) * 0.08;
              ok = onArt(p.x, p.y) && onArt(p.x + rx, p.y + ry) && onArt(p.x - rx, p.y - ry);
            }
          }
          if (!ok) {
            tot.waysOffArt++;
            offWays.set(pc.id, (offWays.get(pc.id) || 0) + 1);
          }
        }
      }
      for (const w of g.all) {
        const nx = mo.carNext(k, g, w);
        if (!nx) {
          if (g[w.to].outs) {
            tot.looseEnds++;
          }
          continue;
        }
        if (nx.k === k) {
          continue;
        }
        tot.joints++;
        if (nx.hop) {
          tot.hops++;
          must(
            nx.hop.len < 0.15,
            'the lane breaks between two tiles, by ' + nx.hop.len.toFixed(3) + ' at ' + x + ',' + y,
          );
          if (nx.hop.len > 0.07) {
            tot.wideHops++;
            wide.add(pc.id.toString(16) + '>' + idAt(nx.k).toString(16));
          }
        }
        must(
          mo.carNet[nx.k] === nx.g && nx.g.all.includes(nx.w),
          'a car sent to a lane that is not there',
        );
      }
    }
    // Every lane and pavement of every sloped road tile (a bridge, its ramps and a tunnel's mouth
    // aside) lies on the ground, whichever way the slope runs: a car or a person is drawn on the
    // road, never above it.  (The game keeps a sloped block's corner heights unturned; read so,
    // cars climbing to a bridge one way were drawn two steps up in the air.)
    for (const [nets, who] of [
      [mo.carNet, 0],
      [mo.walkNet, 1],
    ]) {
      for (let k = 0; k < N * N; k++) {
        const g = nets[k];
        if (!g || !mo.road[k] || flat(k) || mo.mouths.has(k)) {
          continue;
        }
        const x = k % N;
        const y = (k - x) / N;
        if (editor.bridgePiece(editor.pieceAt(x, y).id)) {
          continue;
        }
        const a = { k, g, w: null, s: 0, hop: null };
        for (const w of g.all) {
          tot.slopeWays++;
          a.w = w;
          let worst = 0;
          for (let t = 0; t <= 1; t += 0.125) {
            a.s = t * w.len;
            mo.where(a, p);
            const off = mo.level(k, p.x, p.y, p.lift) - mo.groundAt(p.x, p.y);
            worst = Math.max(worst, Math.abs(off));
          }
          if (worst > 0.2) {
            tot.slopeOff++;
            offSlope.add((who ? 'pavement ' : 'lane ') + editor.pieceAt(x, y).id.toString(16));
          }
        }
      }
    }
    // The game's wide curves.  Where a straight road turns diagonal the lanes cross three of the
    // curve's four tiles and the fourth, inside the bend, has none.  Where one diagonal turns into
    // the other, both lanes cross the two tiles the yellow line is on and the lane on the outside
    // of the bend swings out over the other two, one after the other.
    const blocks = new Set();
    for (const n of city.nets[0]) {
      if (!CURVE(n.id)) {
        continue;
      }
      const blk = editor.curveBlock(n.x, n.y);
      if (!blk) {
        continue;
      }
      const k0 = blk.tiles[0][1] * N + blk.tiles[0][0];
      if (blocks.has(k0)) {
        continue;
      }
      blocks.add(k0);
      tot.wideCurves++;
      const lanesOn = blk.tiles
        .map(([tx, ty]) => {
          const g = mo.carNet[ty * N + tx];
          return g ? g.all.length : 0;
        })
        .sort()
        .join('');
      must(
        lanesOn === (n.id < 0x36ba ? '1122' : '0222'),
        "a wide curve's four tiles should carry " +
          (n.id < 0x36ba ? '1, 1, 2 and 2' : '0, 2, 2 and 2') +
          ' lanes: ' +
          lanesOn +
          ' at ' +
          n.x +
          ',' +
          n.y,
      );
    }
    for (const a of mo.cars) {
      if (a.rail !== IN_TUBE && CURVE(idAt(a.k))) {
        tot.onCurve++;
      }
    }
    must(
      mo.cars.length >= cars0 * 0.6 && mo.walkers.length >= walkers0 * 0.6,
      'the streets emptied: ' +
        cars0 +
        ' cars to ' +
        mo.cars.length +
        ', ' +
        walkers0 +
        ' people to ' +
        mo.walkers.length,
    );
    // cars in one lane keep apart: two closer than half a car's length are on top of each other
    const lanes = new Map();
    for (const a of mo.cars) {
      // (a subway train's units are on lanes of their own under the road's)
      if (a.hop || a.rail === IN_TUBE) {
        continue;
      }
      const k = a.k * 64 + a.w.i;
      if (!lanes.has(k)) {
        lanes.set(k, []);
      }
      lanes.get(k).push(a.s);
    }
    for (const l of lanes.values()) {
      l.sort((a, b) => a - b);
      for (let i = 1; i < l.length; i++) {
        tot.lanes++;
        if (l[i] - l[i - 1] < 0.08) {
          tot.close++;
        }
      }
    }
    tot.cars += mo.cars.length;
    tot.walkers += mo.walkers.length;
    tot.stacks += mo.stacks.length;
    tot.bolts += mo.bolts.length;
    tot.deck += mo.deck.size;
    for (const b of mo.bolts) {
      must(!sim.powered[b.y * N + b.x], 'a bolt on land that has power');
    }
    for (const zoom of [0, 1, 2, 3, 4]) {
      for (const rot of zoom === 3 ? [0, 1, 2, 3] : [zoom & 3]) {
        const scene = new Scene(city, assets, zoom, rot, {});
        const list = mo.movers(scene, 0, 0, scene.width, scene.height);
        const fixed = mo.placed.get(scene);
        for (const m of list) {
          must(
            m.sprite &&
              m.sprite.w > 0 &&
              Number.isFinite(m.x) &&
              Number.isFinite(m.y) &&
              m.a >= 0 &&
              m.a <= 256,
            'a mover with no picture or place',
          );
        }
        // (planes and ships, checks/checkports.mjs, are counted apart; the bolts and the
        // radiation signs stand still)
        const moving =
          list.length -
          fixed.bolts.length -
          fixed.signs.length -
          list.filter((m) => m.skip && m.sprite.alpha).length -
          list.filter((m) => m.over).length;
        if (zoom < 2) {
          must(
            list.every((m) => m.skip || m.sprite.h <= 16 || fixed.bolts.length),
            'cars drawn further out than zoom 3/5',
          );
        }
        if (zoom < 2) {
          must(moving <= 0, 'cars or people drawn further out than zoom 3/5: ' + moving);
        }
        if (zoom === 2) {
          must(moving <= mo.cars.length, 'people drawn further out than zoom 4/5');
        }
        // every stack stands on its own building
        for (const s of fixed.smoke) {
          const b = s.b;
          const width = b.w || 1;
          const depth = b.d || 1;
          const c0 = viewXY(N, rot, b.x, b.y, false);
          const c1 = viewXY(N, rot, b.x + width - 1, b.y + depth - 1, false);
          const u0 = Math.min(c0[0], c1[0]);
          const v0 = Math.min(c0[1], c1[1]);
          const fw = rot & 1 ? depth : width;
          const fd = rot & 1 ? width : depth;
          must(
            s.u > u0 - 0.3 &&
              s.u < u0 + fw + 0.3 &&
              s.v > v0 - 0.3 &&
              s.v < v0 + fd + 0.3 &&
              s.lift >= 0,
            'a stack off its building: ' +
              b.id +
              ' at ' +
              (s.u - u0).toFixed(2) +
              ', ' +
              (s.v - v0).toFixed(2) +
              ' of ' +
              fw +
              ' x ' +
              fd,
          );
        }
        if (zoom === 3 && rot === 0) {
          for (const { b: building, table } of mo.stacks) {
            must(
              fixed.smoke.filter((s) => s.b === building).length ===
                table.emitters.filter((e) => e.zoom === 3 && e.turn === ((building.pos >>> 30) & 3))
                  .length,
              'a building with stacks missing',
            );
          }
        }
      }
    }
  } catch (e) {
    bad.push(name + ': ' + e.message);
  }
}
must(!bad.length, bad.length + ' cities failed: ' + bad.slice(0, 5).join(' | '));
must(
  tot.cars > 5000 && tot.walkers > 5000 && tot.stacks > 300,
  "too little going on in the game's cities: " + JSON.stringify(tot),
);
must(
  tot.close <= tot.lanes * 0.02,
  'cars on top of each other: ' + tot.close + ' of ' + tot.lanes + ' neighbours in a lane',
);
must(tot.deck > 100 && tot.onDeck > 0, 'no car was seen on a bridge');
must(
  tot.slopeWays > 100 && !tot.slopeOff,
  'lanes or pavements of sloped roads off the ground: ' +
    tot.slopeOff +
    ' of ' +
    tot.slopeWays +
    ' (' +
    [...offSlope].join(', ') +
    ')',
);
must(
  tot.onHighway > 50 && tot.highwayPace > tot.onHighway * 0.5,
  "cars should be seen on the highways, most of them on lanes faster than a road's: " +
    tot.onHighway +
    ', ' +
    tot.highwayPace,
);
const ids = (m) => [...m].map(([id, n]) => id.toString(16) + ' x' + n).join(', ');
// With the game's own lanes no car is off the road artwork anywhere, the highway ramps and the
// game's own junctions of a straight road with a diagonal included.  A few people are, stepping
// from one tile's pavement to the next where the two do not line up.
must(!off[0].size, 'cars were seen off the road artwork on ' + ids(off[0]));
must(
  tot.offArt < tot.seen * 0.0002,
  'too many people off the road artwork: ' +
    tot.offArt +
    ' of ' +
    tot.seen +
    ' (' +
    ids(off[1]) +
    ')',
);
// one piece's lane cuts a corner of the kerb: a road under repair
{
  let odd = 0;
  for (const [id, n] of offWays) {
    must(
      id === 0x235b || id === 0x7cf || id === 0x4654 || MEETS.has(id) || CURVE(id),
      'a lane across piece ' + id.toString(16) + ' leaves the road artwork (' + n + ' of its ways)',
    );
    odd += n;
  }
  must(odd <= tot.ways * 0.05, 'lanes that leave the road artwork: ' + odd + ' of ' + tot.ways);
}
must(
  tot.blocks > 100 && tot.ways > 300 && tot.joints > 100000,
  'too few blocks, lanes or joins looked at: ' + tot.blocks + ', ' + tot.ways + ', ' + tot.joints,
);
must(
  tot.hops < tot.joints * 0.01 && tot.wideHops < tot.joints * 0.002,
  "too many lanes that do not meet the next tile's exactly: " +
    tot.hops +
    ' (' +
    tot.wideHops +
    ' by more than 0.07 of a tile: ' +
    [...wide].join(' ') +
    ') of ' +
    tot.joints,
);
must(
  tot.looseEnds < tot.joints * 0.01,
  'too many lanes that leave their tile for a tile with no lane to take them: ' +
    tot.looseEnds +
    ' of ' +
    tot.joints,
);
must(
  tot.longestStep[0] < (1 / 30) * 1.5 && tot.longestStep[1] < (1 / 30) * 1.5,
  'something jumped: the longest step in a thirtieth of a second was ' +
    tot.longestStep
      .map((v) => (v * 30).toFixed(2))
      .join(' times what its pace allows for a car, ') +
    ' for a person',
);
// The paces.  A car has none of its own: it takes the lane's, 64,000 on a road (0.5556 of a tile a
// second, the longplay's 0.555), down to a third of that on a road needing repair and up to 110,000
// on a highway.  An ordinary walker's script gives 12,500 +- 5,000.
must(
  tot.paces[0] >= 0.3 &&
    tot.paces[0] <= ROAD_PACE &&
    tot.paces[1] > ROAD_PACE * 1.4 &&
    tot.paces[1] <= 110000 / SPEED_UNIT + 1e-9,
  "the lanes cars were on should run from a damaged road's pace to a highway's: " +
    tot.paces.slice(0, 2).map((v) => Math.round(v * SPEED_UNIT)),
);
must(
  Math.abs(ROAD_PACE - 0.555) < 0.002 && Math.abs(CAR_SPEED - ROAD_PACE) < 1e-12,
  "a road's lane speed should be the 0.555 of a tile a second measured on the longplay",
);
must(
  tot.paces[2] >= 7500 / SPEED_UNIT - 1e-9 &&
    tot.paces[3] <= 17500 / SPEED_UNIT + 1e-9 &&
    tot.paces[3] - tot.paces[2] > (0.9 * 10000) / SPEED_UNIT &&
    Math.abs(WALK_SPEED - 0.105) < 0.005,
  'ordinary walkers should keep paces of their own from 7,500 to 17,500, 0.105 of a tile a second in the middle as on the longplay: ' +
    tot.paces.slice(2).map((v) => Math.round(v * SPEED_UNIT)),
);
must(
  tot.standing > 500 && acts.size >= 5 && tot.crossing > 1000,
  'people should be seen standing to do what their scripts say, and stepping from tile to tile: ' +
    tot.standing +
    ' standing in ' +
    acts.size +
    ' ways, ' +
    tot.crossing +
    ' between tiles',
);
must(
  tot.wideCurves > 500 && tot.onCurve > 300,
  "too few wide curves in the game's cities, or no traffic on them: " +
    tot.wideCurves +
    ', ' +
    tot.onCurve,
);
tot.longestStep = tot.longestStep.map((v) => +(v * 30).toFixed(3));
tot.paces = tot.paces.map((v) => Math.round(v * SPEED_UNIT));
tot.standingActs = acts.size;

// ----- 3. hiding -----
let hid;
{
  const city = first;
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 3 });
  const mo = new Motion(city, assets, editor, sim, { seed: 5 });
  const scene = new Scene(city, assets, 3, 0, {});
  const items = scene.build();
  const bolt = mo.bolt(3, 0);
  const free = (x, y) =>
    editor.inside(x, y) && !editor.buildingAt(x, y) && !editor.pieceAt(x, y) && !city.floraAt(x, y);
  // a building at least three tiles a side and 150 pixels high, with open ground at its far corner
  // and at its near corner
  const item = items.find(
    (i) =>
      i.ref &&
      (i.ref.w || 1) >= 3 &&
      assets.sprite(i.picture) &&
      assets.sprite(i.picture).h > 150 &&
      [-1, -2].every((q) => free(i.ref.x + q, i.ref.y + q)) &&
      free(i.ref.x + i.ref.w, i.ref.y + i.ref.d) &&
      !city.floraAt(i.ref.x + i.ref.w + 1, i.ref.y + i.ref.d + 1),
  );
  must(item, 'no tall building with open ground round it in ' + 'the first city');
  const b = item.ref;
  const [cx, cy] = scene.tileToScreen(b.x + b.w / 2, b.y + b.d / 2);
  const surf = new Surface(700, 600, cx - 350, cy - 400);
  surf.own = new Int32Array(700 * 600);
  const vis = scene.render(surf);
  const tag = vis.findIndex((v) => v.item === item) + 1;
  must(tag > 0, 'the building was not drawn');
  const at = (x, y, skip) => {
    const [sx, sy, u, v] = scene.point(x, y, city.landAt(Math.floor(x), Math.floor(y)));
    return {
      sprite: bolt,
      x: Math.round(sx - bolt.ox),
      y: Math.round(sy - bolt.oy),
      gx: Math.round(sx),
      gy: Math.round(sy),
      u,
      v,
      a: 256,
      skip,
    };
  };
  const paint = (m) => {
    const px = surf.px.slice();
    const n = paintMovers(
      px,
      700,
      600,
      surf.ox,
      surf.oy,
      surf.own,
      700,
      600,
      surf.ox,
      surf.oy,
      vis,
      [m],
    );
    let changed = 0;
    let over = 0;
    for (let i = 0; i < px.length; i++) {
      if (px[i] !== surf.px[i]) {
        changed++;
        if (surf.own[i] === tag) {
          over++;
        }
      }
    }
    return { n, changed, over };
  };
  const solid = bolt.px.filter((q) => q).length;
  const behind = paint(at(b.x - 0.5, b.y - 0.5, null));
  const front = paint(at(b.x + b.w + 0.5, b.y + b.d + 0.5, null));
  const on = paint(at(b.x + b.w / 2, b.y + b.d / 2, b));
  const onOther = paint(at(b.x + b.w / 2, b.y + b.d / 2, null));
  must(
    behind.over === 0 && behind.changed < solid,
    'a bolt behind a building shows through it: ' + JSON.stringify(behind),
  );
  must(
    front.changed > solid * 0.9,
    'a bolt in front of a building is not drawn whole: ' + JSON.stringify(front) + ' of ' + solid,
  );
  must(
    on.over > solid * 0.5,
    'a bolt on a building should be drawn over it: ' + JSON.stringify(on),
  );
  must(
    onOther.over === 0,
    'something inside a building that is not its own should be hidden by it',
  );
  hid = {
    building: item.name,
    bolt: solid,
    behind: behind.changed,
    front: front.changed,
    on: on.over,
  };
}

// ----- 4. a new town -----
let town;
{
  const f =
    files.find((q) => /\.sct$/i.test(q) && /Bonn/.test(q)) || files.find((q) => /\.sct$/i.test(q));
  must(f, 'no terrain file under ' + root);
  const city = open(f);
  const editor = new Editor(city, assets);
  const N = editor.N;
  editor.free = true;
  must(editor.ready, 'tiling tables missing under ' + root);
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    new Set(editor.corners(x, y)).size === 1;
  let X = -1;
  let Y = -1;
  const K = 30;
  find: for (let y = 2; y < N - K - 2; y += 3) {
    for (let x = 2; x < N - K - 2; x += 3) {
      let ok = true;
      for (let j = -1; j <= K && ok; j++) {
        for (let i = -1; i <= K && ok; i++) {
          ok = free(x + i, y + j);
        }
      }
      if (ok) {
        X = x;
        Y = y;
        break find;
      }
    }
  }
  must(X >= 0, 'no level ground for a town');
  const lay = (k, x0, y0, x1, y1) => {
    const l = editor.lineTiles(x0, y0, x1, y1);
    must(editor.layNet(k, l.tiles, l.alongX).ok, k + ' refused');
  };
  city.day = dayOf(1900, 1, 2);
  const sim = new Sim(city, editor, { invented: true, seed: 2 });
  must(sim.ready, "the game's settings were not found");
  lay('road', X, Y + 3, X + 20, Y + 3);
  editor.zone(editor.rectTiles(X, Y + 4, X + 17, Y + 15), 9);
  sim.survey();
  const mo = new Motion(city, assets, editor, sim, { seed: 1 });
  let lattice = 0;
  for (let y = Y + 4; y <= Y + 15; y++) {
    for (let x = X; x <= X + 17; x++) {
      if ((x + 4 * y) % 6 === 0) {
        lattice++;
      }
    }
  }
  must(
    mo.bolts.length === lattice &&
      lattice >= 30 &&
      mo.bolts.every((b) => (b.x + 4 * b.y) % 6 === 0 && b.y > Y + 3),
    'dark zoned land should have a bolt on every lattice tile: ' +
      mo.bolts.length +
      ' for ' +
      lattice,
  );
  must(!mo.cars.length && !mo.stacks.length, 'cars or smoke in an empty town');
  const dark = mo.bolts.length;
  const factory = editor.catalogue().find((i) => i.id === 133);
  must(
    factory && editor.build(factory, X + 2, Y + 3 - factory.d) === null,
    'the factory was refused',
  );
  sim.survey();
  mo.survey();
  const fb = city.buildings.find((b) => b.id === 133);
  must((fb.st & 255) === OCCUPIED, 'a placed building should be in use');
  must(
    mo.bolts.some((b) => b.b === fb || (Math.abs(b.x - fb.x) <= 2 && Math.abs(b.y - fb.y) <= 2)) &&
      !mo.stacks.length,
    'a factory without power should have a bolt on it or within two tiles, and no smoke',
  );
  editor.zone(editor.rectTiles(X, Y + 4, X + 17, Y + 15), 0);
  sim.survey();
  mo.survey();
  must(
    mo.bolts.length === 1 && mo.bolts[0].b === fb,
    'a dark building on its own should have a bolt of its own: ' + mo.bolts.length,
  );
  editor.undo();
  sim.survey();
  mo.survey();
  must(
    editor.build(
      editor.catalogue().find((i) => i.fam === 12111),
      X + 22,
      Y + 5,
    ) === null,
    'coal plant refused',
  );
  lay('power', X + 21, Y + 7, X + 20, Y + 7);
  sim.survey();
  mo.survey();
  must(!mo.bolts.length, 'with power there should be no bolts: ' + mo.bolts.length);
  must(
    mo.stacks.some((s) => s.b === fb) && mo.stacks.length === 2,
    'the factory and the plant should smoke: ' + mo.stacks.length,
  );
  // The cars go by the traffic the simulation counts on a road (producer.js): none on a road
  // nothing has yet driven, and 0.008 of the traffic of the road's tiles added up once there is
  // some.
  for (let i = 0; i < 60; i++) {
    mo.tick(1 / 30);
  }
  must(!mo.cars.length && mo.wantCars === 0, 'cars on a road with no traffic');
  for (let x = X; x <= X + 20; x++) {
    sim.jam.shown[0][(Y + 3) * city.N + x] = 120;
  }
  for (let i = 0; i < 300; i++) {
    mo.tick(1 / 30);
  }
  must(
    mo.wantCars === Math.floor(21 * 120 * 0.008) && Math.abs(mo.cars.length - mo.wantCars) <= 1,
    'a road with traffic should have its cars: ' + mo.cars.length + ' for ' + mo.wantCars,
  );
  must(
    mo.cars.length > 0 && mo.cars.every((a) => mo.carNet[a.k] === a.g && mo.road[a.k]),
    'the cars left the road',
  );
  const scene = new Scene(city, assets, 4, 0, {});
  const list = mo.movers(scene, 0, 0, scene.width, scene.height);
  must(list.filter((m) => m.sprite.alpha).length >= 1, 'no smoke is drawn');
  const cars = mo.cars.length;
  editor.bulldoze(editor.rectTiles(X, Y + 3, X + 20, Y + 3));
  sim.survey();
  mo.survey();
  must(!mo.cars.length && !mo.walkers.length && !mo.roads, 'cars on a road that was bulldozed');
  town = { darkZoneBolts: dark, carsOnOneRoad: cars };
}

// ----- 5. wide curves and diagonals laid in build mode -----
let curves;
{
  const f =
    files.find((q) => /\.sct$/i.test(q) && /Bonn/.test(q)) || files.find((q) => /\.sct$/i.test(q));
  const c = open(f);
  const editor = new Editor(c, assets);
  const N = editor.N;
  editor.free = true;
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    new Set(editor.corners(x, y)).size === 1;
  let X = -1;
  let Y = -1;
  const K = 30;
  find: for (let y = 2; y < N - K - 2; y += 3) {
    for (let x = 2; x < N - K - 2; x += 3) {
      let ok = true;
      for (let j = -1; j <= K && ok; j++) {
        for (let i = -1; i <= K && ok; i++) {
          ok = free(x + i, y + j);
        }
      }
      if (ok) {
        X = x;
        Y = y;
        break find;
      }
    }
  }
  must(X >= 0, 'no level ground for the curves');
  const lay = (x0, y0, x1, y1) => {
    const l = editor.lineTiles(X + x0, Y + y0, X + x1, Y + y1);
    must(editor.layNet('road', l.tiles, l.alongX).ok, 'road refused');
  };
  // a straight road, a wide curve, a diagonal, a second wide curve into the other diagonal, and
  // that diagonal's end
  lay(0, 1, 3, 1);
  lay(3, 1, 9, 7);
  lay(9, 7, 14, 2);
  const piece = (x, y) => {
    const q = editor.pieceAt(X + x, Y + y);
    return q ? q.id.toString(16) + '/' + (q.pos >>> 30) : '-';
  };
  const mo = new Motion(c, assets, editor, null);
  const onArt = onArtOf(editor);
  const at = (x, y) => (Y + y) * N + X + x;
  const has = (x, y) => !!mo.carNet[at(x, y)];
  must(
    [
      [3, 1],
      [4, 1],
      [3, 2],
      [4, 2],
    ]
      .map(([x, y]) => piece(x, y))
      .join(' ') === '36bb/1 36ba/1 36bc/1 36bd/1',
    'a straight road turned diagonal should get a wide curve',
  );
  must(
    has(3, 1) && has(4, 1) && has(4, 2) && !has(3, 2),
    'the wide curve should be one road through three tiles: ' +
      [
        [3, 1],
        [4, 1],
        [4, 2],
        [3, 2],
      ]
        .map(([x, y]) => has(x, y))
        .join(' '),
  );
  const vee = [];
  for (let y = 5; y <= 9; y++) {
    for (let x = 7; x <= 11; x++) {
      if (/^36b[0-3]/.test(piece(x, y))) {
        vee.push([x, y]);
      }
    }
  }
  must(
    vee.length === 4,
    'a diagonal turned into the other diagonal should get a wide curve: ' + vee.length + ' pieces',
  );
  must(
    vee.every(
      ([x, y]) =>
        mo.carNet[at(x, y)] &&
        mo.carNet[at(x, y)].all.length === (/^36b[03]/.test(piece(x, y)) ? 1 : 2),
    ),
    'the curve between two diagonals should have both lanes on two tiles and the outer lane alone on the other two',
  );
  // The yellow line in the artwork against the game's lanes: the two lanes run either side of the
  // painted line, never on it: 0.185 of a tile from it on a straight road (47 or 48 of 256) and
  // 0.13 on a diagonal, where the same lanes are crossed aslant.
  const yellow = (x, y) => {
    const pc = editor.pieceAt(X + x, Y + y);
    const ent = assets.spriteTable(assets.occupant(0xa317745f, pc.id).get(0x67)[0]).entries[
      16 + (pc.pos >>> 30)
    ];
    const sprite = assets.sprite(ent.sprite);
    const out = [];
    for (let j = 0; j < sprite.h; j++) {
      for (let i = 0; i < sprite.w; i++) {
        const v = sprite.px[j * sprite.w + i];
        const r = v & 255;
        const g = (v >>> 8) & 255;
        const b = (v >>> 16) & 255;
        if (!(v >>> 24) || !(r > 150 && g > 110 && b < 100 && r - b > 80)) {
          continue;
        }
        const d = (i - sprite.ox - 64) / 64;
        const s = (j - sprite.oy) / 32;
        out.push([X + x + (s + 1 - d) / 2, Y + y + (s + 1 + d) / 2]);
      }
    }
    return out;
  };
  const fit = (tiles) => {
    const pts = tiles.flatMap(([x, y]) => yellow(x, y));
    const segs = [];
    must(pts.length > 100, 'no yellow line found on a wide curve');
    for (const [x, y] of tiles) {
      for (const w of mo.carNet[at(x, y)].all) {
        for (let i = 0; i + 1 < w.p.xs.length; i++) {
          segs.push([
            X + x + w.p.xs[i],
            Y + y + w.p.zs[i],
            X + x + w.p.xs[i + 1],
            Y + y + w.p.zs[i + 1],
          ]);
        }
      }
    }
    let sum = 0;
    let lo = 9;
    let hi = 0;
    for (const [px, py] of pts) {
      let best = 9;
      for (const [ax, ay, bx, by] of segs) {
        const ex = bx - ax;
        const ey = by - ay;
        const t = Math.max(
          0,
          Math.min(1, ((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1)),
        );
        best = Math.min(best, Math.hypot(px - ax - ex * t, py - ay - ey * t));
      }
      sum += best;
      lo = Math.min(lo, best);
      hi = Math.max(hi, best);
    }
    return [sum / pts.length, lo, hi];
  };
  const bendFit = fit([
    [3, 1],
    [4, 1],
    [4, 2],
  ]);
  const veeFit = fit(vee);
  for (const [what, v] of [
    ['straight-to-diagonal', bendFit],
    ['diagonal-to-diagonal', veeFit],
  ]) {
    must(
      v[0] > 0.1 && v[0] < 0.2 && v[1] > 0.06 && v[2] < 0.25,
      'the lanes through the ' +
        what +
        ' curve should run 0.13 to 0.185 of a tile either side of the painted line: mean, nearest, furthest ' +
        v.map((q) => q.toFixed(3)),
    );
  }
  // A car and a person sent along the road from its first tile.  The game's road ends turn both
  // round, so each goes to the far end of the diagonal, round it and back to where it started, over
  // the road artwork all the way, without a jump, at the game's pace.
  let trips = 0;
  const paces = [];
  const walks = [];
  const far = at(14, 2);
  const home = at(0, 1);
  const q0 = { x: 0, y: 0, dx: 0, dy: 0, lift: 0, rise: 0 };
  must(
    /^(7cf|4654)/.test(piece(14, 2)) && has(14, 2) && /^2bd9/.test(piece(0, 1)) && has(0, 1),
    'the road should end on ending pieces with lanes of their own: ' +
      piece(0, 1) +
      ' and ' +
      piece(14, 2),
  );
  mo.wantCars = 0;
  mo.crowds = new Map();
  mo.walkMost = Infinity;
  for (const cars of [true, false]) {
    let a;
    mo.cars.length = 0;
    mo.walkers.length = 0;
    if (cars) {
      const k = at(1, 1);
      const g = mo.carNet[k];
      const w = g.all.find((v) => v.sx > 0.9);
      a = {
        k,
        g,
        w,
        s: 0,
        hop: null,
        nx: mo.carNext(k, g, w),
        art: 0,
        type: 0,
        len: 0.16,
        life: 1e9,
        fade: 1,
        last: false,
        gone: 0,
        hx: 1,
        hy: 0,
        li: 0,
        n: 0,
      };
      mo.cars.push(a);
    } else {
      const k = at(1, 1);
      const g = mo.walkNet[k];
      const node = g.findIndex((n) => n.ways.some((w) => w.sx > 0.9));
      a = {
        k,
        g,
        at: node,
        lx: g[node].x,
        lz: g[node].z,
        w: null,
        s: 0,
        hop: null,
        from: null,
        inSide: 0,
        v: 0,
        anim: 1,
        left: 0,
        stand: 0,
        standFor: 0,
        stack: [{ steps: [{ op: 0, a: [100000, 0, 1, 12500, 0] }], i: 0, reps: 1 }],
        art: 0,
        type: 0,
        pieces: 0,
        fade: 1,
        last: false,
        gone: 0,
        hx: 1,
        hy: 0,
        n: 0,
      };
      mo.act(a);
      must(mo.leave(a), 'the person has nowhere to walk');
      mo.walkers.push(a);
    }
    const speed = cars ? 64000 / SPEED_UNIT : 12500 / SPEED_UNIT;
    const list = cars ? mo.cars : mo.walkers;
    const tiles = [a.k];
    let px = NaN;
    let py = NaN;
    let turned = 0;
    let heading = NaN;
    let longest = 0;
    let gone = 0;
    let steps = 0;
    let reached = false;
    let back = false;
    for (let i = 0; i < 30 * 1200 && list.length && !back; i++) {
      mo.tick(1 / 30);
      if (!list.length) {
        break;
      }
      mo.where(a, q0);
      if (a.k !== tiles[tiles.length - 1]) {
        tiles.push(a.k);
      }
      if (a.k === far) {
        reached = true;
      }
      if (reached && a.k === home) {
        back = true;
      }
      const l = Math.hypot(q0.dx, q0.dy);
      const side = cars ? 0.08 : 0.02;
      const rx = (q0.dy / l) * side;
      const ry = (-q0.dx / l) * side;
      must(
        onArt(q0.x, q0.y) && onArt(q0.x + rx, q0.y + ry) && onArt(q0.x - rx, q0.y - ry),
        (cars ? 'a car' : 'a person') +
          ' left the road artwork at ' +
          (q0.x - X).toFixed(2) +
          ', ' +
          (q0.y - Y).toFixed(2) +
          ' on ' +
          piece(Math.floor(q0.x) - X, Math.floor(q0.y) - Y),
      );
      if (px === px) {
        const d = Math.hypot(q0.x - px, q0.y - py);
        longest = Math.max(longest, d);
        gone += d;
        steps++;
      }
      px = q0.x;
      py = q0.y;
      const h = Math.atan2(q0.dy, q0.dx);
      if (cars && heading === heading && !reached) {
        let d = h - heading;
        d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
        turned += Math.abs(d);
      }
      heading = h;
    }
    must(
      reached && back && !a.last,
      (cars ? 'a car' : 'a person') +
        ' did not get to the far end of the road and back: ' +
        tiles.length +
        ' tiles',
    );
    must(
      longest < (speed / 30) * 1.2 + 1 / 256,
      (cars ? 'a car' : 'a person') + ' jumped ' + longest.toFixed(4) + ' of a tile in one step',
    );
    const went = gone / (steps / 30);
    paces.push(+went.toFixed(4));
    must(
      Math.abs(went - speed) < 0.02 * speed,
      (cars ? 'a car' : 'a person') +
        ' should go ' +
        speed.toFixed(4) +
        ' of a tile a second along the whole road, went ' +
        went.toFixed(4),
    );
    const out = tiles.slice(0, tiles.indexOf(far) + 1);
    const rel = (k) => (k % N) - X + ',' + (Math.floor(k / N) - Y);
    walks.push(tiles.map(rel).join(' '));
    if (cars) {
      must(
        out.length === 23 &&
          !tiles.includes(at(3, 2)) &&
          out.includes(at(4, 1)) &&
          out.includes(at(4, 2)),
        'the way round the curves should be 23 tiles from the second to the last and miss the tile inside the bend: ' +
          out.length,
      );
    } else {
      must(
        new Set(tiles).size >= 24 && tiles.includes(at(9, 7)) && tiles.includes(at(10, 7)),
        'a person should come back along the other side of the road, round the outside of the curve between the diagonals',
      );
    }
    if (cars) {
      must(
        Math.abs(turned - (3 * Math.PI) / 4) < 0.2,
        'a car should turn 45 degrees at the first curve and 90 at the second on its way out, turned ' +
          ((turned * 180) / Math.PI).toFixed(1),
      );
    }
    trips++;
  }
  curves = {
    bendFit: bendFit.map((v) => +v.toFixed(4)),
    veeFit: veeFit.map((v) => +v.toFixed(4)),
    trips,
    paces,
  };
}

// ----- 6. tunnels -----
let tunnels;
{
  const f = files.find((file) => /Mount Herrang\.sc3$/i.test(file));
  must(f, 'no Mount Herrang under ' + root);
  const city = open(f);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 3 });
  // (the boats on Mount Herrang's lakes draw from the same dice as the cars: a change to how they
  // sail moves the minute a car first comes out of a mouth; see the wait below)
  const mo = new Motion(city, assets, editor, sim, { seed: 6 });
  const N = city.N;
  const mouths = [...mo.mouths.keys()].filter((k) => mo.carNet[k]);
  must(mouths.length >= 4, 'Mount Herrang should have road tunnels: ' + mouths.length);
  const spot = { x: 0, y: 0, dx: 0, dy: 0, lift: 0, rise: 0 };
  // how far into a mouth's tile a point is, from the open edge
  const depthOf = (k, x, y) => {
    const [dx, dy] = mo.mouths.get(k).into;
    const along = dx ? x - (k % N) : y - Math.floor(k / N);
    return dx + dy > 0 ? along : 1 - along;
  };
  for (const k of mouths) {
    const x = k % N;
    const y = Math.floor(k / N);
    const [dx, dy] = mo.mouths.get(k).into;
    must(
      mo.shown(k, x + 0.5 - 0.49 * dx, y + 0.5 - 0.49 * dy) === 1 &&
        mo.shown(k, x + 0.5, y + 0.5) === 0 &&
        mo.shown(k, x + 0.5 + 0.49 * dx, y + 0.5 + 0.49 * dy) === 0 &&
        mo.shown(k - dx - dy * N, x - dx + 0.5, y - dy + 0.5) === 1,
      'a car should show at the open edge of the mouth at ' + x + ',' + y + ' and not under it',
    );
    must(
      Math.max(...editor.corners(x, y)) - mo.mouths.get(k).z === 4 &&
        mo.heightAt(x + 0.5 + 0.4 * dx, y + 0.5 + 0.4 * dy) === mo.mouths.get(k).z,
      'the roadway of the mouth at ' + x + ',' + y + ' should run level under ground 4 higher',
    );
  }
  const scene = new Scene(city, assets, 4, 0, {});
  const wait = new Map();
  const went = new Map(mouths.map((k) => [k, [0, 0]]));
  let onMouth = 0;
  let unseen = 0;
  let listed = 0;
  let longest = 0;
  // Two minutes, and on to eight while no car has yet come out of a mouth it was seen going into:
  // a car comes out only when the producer puts one on a mouth's own tile, once in two to seven
  // minutes here, and which minute depends on every draw before it.
  let seconds = 0;
  const bothWays = () => mouths.some((k) => went.get(k)[0] && went.get(k)[1]);
  for (let i = 0; i < 30 * 480 && (i < 30 * 120 || !bothWays()); i++) {
    seconds = i / 30;
    mo.tick(1 / 30);
    for (const car of mo.cars) {
      if (!mo.mouths.has(car.k) || car.rail || car.hop) {
        wait.delete(car);
        continue;
      }
      mo.where(car, spot);
      onMouth++;
      must(
        Math.abs(mo.level(car.k, spot.x, spot.y, spot.lift) - mo.mouths.get(car.k).z) < 0.01,
        'a car on the mouth at ' + (car.k % N) + ',' + Math.floor(car.k / N) + ' left its level',
      );
      if (mo.shown(car.k, spot.x, spot.y) === 0) {
        unseen++;
      }
      // It is on this mouth heading into the hill (0) or out of it (1).  One of the producer's
      // cars goes at the end of the lane under the arch and another comes out on a mouth's tile
      // as on any tile (producer.js); a bus on a trip goes through, and once out from under the
      // hill it moves.
      let at = wait.get(car);
      if (!at || at.k !== car.k) {
        at = { k: car.k, stood: 0 };
        wait.set(car, at);
        const [dx, dy] = mo.mouths.get(car.k).into;
        went.get(car.k)[spot.dx * dx + spot.dy * dy > 0 ? 0 : 1]++;
      }
      at.stood = car.under > 0 || car.s >= 0.01 || car.last ? 0 : at.stood + 1 / 30;
      longest = Math.max(longest, at.stood);
    }
    if (i % 30 === 0) {
      for (const mover of mo.movers(scene, 0, 0, scene.width, scene.height)) {
        const k = Math.floor(mover.v) * N + Math.floor(mover.u);
        // (a helicopter flying over the hill is in the air over the mouth, not in it)
        if (mo.mouths.has(k) && !mover.aloft) {
          listed++;
          must(
            depthOf(k, mover.u, mover.v) < MOUTH_ARCH,
            'something is drawn under the arch of the mouth at ' +
              (k % N) +
              ',' +
              Math.floor(k / N),
          );
        }
      }
    }
  }
  // (two of the four mouths have no traffic in the game's own file, and so hardly a car that
  // comes out on them)
  const busy = mouths.filter((k) => went.get(k)[0] && went.get(k)[1]).length;
  const used = mouths.filter((k) => went.get(k)[0] || went.get(k)[1]).length;
  must(onMouth > 500 && unseen > 100 && listed > 5, 'too few cars at the mouths to tell');
  must(
    busy >= 1 && used >= 3,
    'cars should go in and come out at the mouths: ' + busy + ' both ways, ' + used + ' used',
  );
  must(
    longest < 3,
    'a car out from under the hill stood at the mouth for ' + longest.toFixed(1) + ' s',
  );
  tunnels = {
    mouths: mouths.length,
    busy,
    seconds: Math.ceil(seconds),
    onMouth,
    unseen,
    listed,
    longest: +longest.toFixed(2),
  };
}
console.log(
  JSON.stringify({
    vehicles,
    persons,
    animations,
    drawings: pictures,
    smokePictures: smokes,
    buildingsWithSmoke: smoking,
    smokePace: pace,
    ...tot,
    hiding: hid,
    town,
    curves,
    tunnels,
  }),
);
