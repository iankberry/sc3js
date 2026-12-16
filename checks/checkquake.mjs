// Earthquakes (disasters/earthquake.js) by the game's rules (SIMDSTR.DLL, docs/systems/EARTHQUAKE-NOTES.md):
//  1. The figures are SimTune.INI's, and the ticker's and the advisors' headlines the game's.
//  2. The fault: from the game's x of 0 to its far side, its ends at least 4 tiles apart the other
//     way, the epicentre on it; the path a point a step, each moved by a walk of at most a tile.
//  3. Size and class: 2.5 to 8.5; small up to 4, moderate up to 6, large above; the retrofit
//     ordinance takes one from the damage's class.
//  4. One from the menu shakes at the next tick and holds the clock for 1, 3 or 5 seconds of
//     ticks; then it strikes, and the clock is let go when nothing burns.  On every city.
//  5. The damage: only a building whose first tile is in the band is wrecked or set alight; a
//     wrecked one is "Destroyed" in the city's own record.
//  6. The ground: only a moderate or large one whose fault runs across the map buckles it, and no
//     corner of the ground under anything left standing moves; empty zoned tiles no longer flat
//     lose their zone.
//  7. By itself: four warnings at ticks 1, 60, 120 and 180 from the game's three groups and the
//     shaking, a foreshock with the second, an omen for the sound with each of the first three
//     (1, 2, 3); the monthly chance by the game's figures.
// usage: node checks/checkquake.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { mulberry } from '../src/sim/random.js';
import { DESTROYED } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker, cityFiles } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i);
let fails = 0;
const check = checker('columns', () => fails++);
const said = new Map();
const quiet = (ok, what, got) => {
  if (!ok) {
    fails++;
    console.log('FAIL', what, JSON.stringify(got));
  }
  said.set(what, (said.get(what) || 0) + 1);
};
const sayQuiet = () => {
  for (const [what, n] of said) {
    console.log('ok  ', what, '(' + n + ' times)');
  }
  said.clear();
};
const open = (f, seed = 7) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed });
  sim.survey();
  sim.quakeRnd = mulberry(seed * 7919);
  return { city, editor, sim };
};
const start = (word) => open(files.find((p) => path.basename(p).startsWith(word)));
// a tick as the page runs it
const tick = (sim) => {
  const r = sim.quakeTick();
  sim.stormClock();
  // the red headline as it shakes (disasters/alerts.js), as app/disasters.js takes it
  r.news.push(...sim.alertTick().posted);
  return r;
};

// ----- 1. settings -----
{
  const { sim } = start('Farmsville');
  const q = sim.quakeSettings;
  check(
    q.ok &&
      JSON.stringify([q.most, q.gap, q.chance, q.size, q.strong, q.weak, q.band, q.warn]) ===
        JSON.stringify([
          1,
          2880,
          40,
          [25, 85],
          [0, 5000, 6000, 7000],
          [0, 3000, 3000, 3000],
          [0, 2, 4, 6],
          [0, 60, 120, 180],
        ]) &&
      JSON.stringify([q.shake, q.fore, q.raise, q.lower]) ===
        JSON.stringify([
          [null, [1000, 1], [3000, 2], [5000, 4]],
          [null, [100, 0], [500, 1], [1000, 1]],
          [0, 1, 1, 2],
          [0, 0, 0, 0],
        ]),
    'the earthquake figures are as the notes quote them',
    q,
  );
  check(
    /^EARTHQUAKE!!!/.test(assets.tickerText.base.get(0x24b)) &&
      /Psychics Predict Earthquake/.test(assets.tickerText.base.get(0x247)) &&
      /Van-Wobbler/.test(assets.tickerText.advisor.get(0xc1)),
    "the ticker's and the advisors' headlines are the game's",
    [assets.tickerText.base.get(0x24b), assets.tickerText.advisor.get(0xc1)],
  );
}

// ----- 2 and 3. the fault, the path, the size -----
{
  const { sim } = start('Farmsville');
  const N = sim.N;
  const kinds = [0, 0, 0, 0];
  for (let n = 0; n < 400; n++) {
    const q = sim.startQuake(false);
    const { p1, p2, epicentre } = q.fault;
    quiet(p1[0] === 0, 'the fault starts at the game x of 0', q.fault);
    quiet(
      p2[1] === 0 || p2[1] === (N << 8) - 1 || p2[0] === (N << 8) - 1,
      'it ends at the far side or is cut back at the edge',
      q.fault,
    );
    quiet(
      Math.abs(p2[1] - p1[1]) >= 4 << 8 || p2[1] === 0 || p2[1] === (N << 8) - 1,
      'its ends are 4 tiles apart the other way, unless cut back at the edge',
      q.fault,
    );
    quiet(
      epicentre[1] >= Math.min(p1[1], p2[1]) && epicentre[1] <= Math.max(p1[1], p2[1]),
      'the epicentre lies between its ends',
      q.fault,
    );
    quiet(q.size >= 2.5 && q.size <= 8.5, 'its size is from 2.5 to 8.5', q.size);
    quiet(
      q.kind === (q.size <= 4 ? 1 : q.size <= 6 ? 2 : 3) && q.harm === q.kind,
      'its class by size',
      q,
    );
    kinds[q.kind]++;
    const p = sim.quakePath(q);
    quiet(p.line >= 1 && p.line <= 0x501, 'the path has at most the game’s 1,281 points', p.line);
    let ok = true;
    for (let i = 1; i < p.line; i++) {
      const [x, z] = p.points[i];
      const [px, pz] = p.points[i - 1];
      if (x < 0 || x >= N || z < 0 || z >= N || Math.abs(z - pz) > 1 || Math.abs(x - px) > 2) {
        ok = false;
      }
    }
    quiet(ok, 'each point a step on from the last, wandering a tile at most', p.points.slice(0, 5));
    quiet(
      p.points.length === p.line ||
        (q.harm >= 2 && p.points.length <= p.line * (1 + 2 * (q.harm - 1))),
      'a moderate or large one widens its path by 1 or 2 each side',
      [p.line, p.points.length],
    );
    sim.quakes.length = 0;
  }
  sayQuiet();
  check(
    kinds[1] > 40 && kinds[2] > 100 && kinds[3] > 120,
    'small, moderate and large in the shares of their sizes (1.5, 2 and 2.5 of 6)',
    kinds,
  );
  sim.enacted = (key) => key === 'quake';
  const q = sim.startQuake(false);
  check(q.prepared && q.harm === q.kind - 1, 'the retrofit ordinance takes a class off', q);
}

// ----- 4 and 5. from the menu on every city: shaking, the clock, the damage -----
{
  let wrecked = 0;
  let lit = 0;
  let quakes = 0;
  for (const f of files) {
    const { sim, city, editor } = open(f);
    const q = sim.startQuake(false);
    quakes++;
    const firsts = new Set(
      city.buildings.filter((b) => !sim.ruined(b)).map((b) => b.x + (b.w || 1) - 1 + ',' + b.y),
    );
    const standing = new Map(city.buildings.map((b) => [b, b.st & 255]));
    const first = tick(sim);
    quiet(
      q.shown && first.shaking === q && sim.clockHeld() && first.news[0][1] >= 0x24b,
      'it shakes at the next tick, holds the clock and has its headline',
      [q.stage, first.news],
    );
    const ticks = { 1: 2, 2: 6, 3: 10 }[q.kind];
    quiet(q.shake && q.shake.until === 1 + ticks, 'it shakes for 1, 3 or 5 seconds', q.shake);
    let t = 1;
    let over = null;
    while (sim.quakes.length && t < 40) {
      const r = tick(sim);
      over = r.over || over;
      t++;
      if (r.over) {
        quiet(t === 1 + ticks, 'it strikes when the shaking ends', [t, ticks]);
      }
    }
    quiet(!sim.quakes.length && over === q, 'it ends after it strikes', q.stage);
    quiet(sim.clockHeld() === sim.fires.length > 0, 'the clock is let go unless something burns', [
      sim.clockHeld(),
      sim.fires.length,
    ]);
    let destroyed = 0;
    let moved = 0;
    for (const [b, was] of standing) {
      if ((b.st & 255) !== was) {
        destroyed++;
        if ((b.st & 255) === DESTROYED) {
          // the record the file gave it says so too
          let at = b.recordStart + 24;
          if (b.flags & 0x00200000) {
            at += 4 + (b.name || '').length;
          }
          if (b.flags & 0x00400000) {
            at += 8;
          }
          if ((city.view.getUint32(at, true) & 255) !== DESTROYED) {
            moved++;
          }
        }
      }
    }
    quiet(moved === 0, "a wrecked building is 'Destroyed' in its own record", moved);
    quiet(q.kind === 3 || destroyed === q.wrecked, 'what it counts is what it wrecked', [
      destroyed,
      q.wrecked,
    ]);
    for (const fire of sim.fires) {
      if (fire.building) {
        quiet(
          firsts.has(fire.building.x + (fire.building.w || 1) - 1 + ',' + fire.building.y),
          'only a building whose first tile is in the band catches',
          fire.building,
        );
      }
    }
    wrecked += q.wrecked;
    lit += q.lit;
    void editor;
  }
  sayQuiet();
  check(
    wrecked > 0 && lit > 0,
    `${quakes} earthquakes from the menu, one on each city, wrecked ${wrecked} buildings and set ${lit} fires`,
    [wrecked, lit],
  );
}

// ----- 6. the ground -----
{
  let buckled = 0;
  let flat = 0;
  for (const f of files.slice(0, 12)) {
    for (let n = 0; n < 3; n++) {
      const { sim, city, editor } = open(f, 11 + n);
      const q = sim.startQuake(false);
      // what stands at the start, and its corners
      const held = new Set();
      const N = sim.N;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          if (editor.buildingAt(x, y) || editor.pieceAt(x, y)) {
            for (const [dx, dy] of [
              [0, 0],
              [1, 0],
              [0, 1],
              [1, 1],
            ]) {
              held.add(city.landIndex(x + dx, y + dy));
            }
          }
        }
      }
      const before = city.land.slice();
      while (sim.quakes.length) {
        tick(sim);
      }
      let changed = 0;
      let underKept = true;
      for (let i = 0; i < before.length; i++) {
        if (before[i] !== city.land[i]) {
          changed++;
          if (q.kind === 2 && held.has(i)) {
            underKept = false;
          }
        }
      }
      if (q.kind < 2 || !q.across) {
        quiet(changed === 0, 'a small one, or one along the map, leaves the ground', [
          q.kind,
          changed,
        ]);
        flat++;
      } else {
        quiet(
          changed > 0 && underKept,
          'a moderate or large one across the map buckles the ground, not under what stands',
          [q.kind, changed],
        );
        buckled++;
      }
      // no empty zoned tile is left off the flat
      let sloped = 0;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          if (!city.zoneAt(x, y) || editor.buildingAt(x, y) || editor.pieceAt(x, y)) {
            continue;
          }
          const h = city.landAt(x, y);
          if (
            city.landAt(x + 1, y) !== h ||
            city.landAt(x, y + 1) !== h ||
            city.landAt(x + 1, y + 1) !== h
          ) {
            sloped++;
          }
        }
      }
      quiet(sloped === 0, 'no empty zoned tile is left on sloping ground', sloped);
    }
  }
  sayQuiet();
  check(buckled > 0, `${buckled} earthquakes buckled the ground, ${flat} left it`, [buckled, flat]);
}

// ----- 7. one that comes by itself -----
{
  const { sim } = start('Farmsville');
  const q = sim.startQuake(true);
  const seen = [];
  const omens = [];
  let fore = null;
  for (let t = 1; t <= 182 && !q.shown; t++) {
    const r = tick(sim);
    if (r.news.length) {
      seen.push([t, r.news[0][1]]);
    }
    for (const omen of r.omens) {
      omens.push([t, omen]);
    }
    if (q.shake && !fore) {
      fore = [t, q.shake.ms];
    }
    quiet(!sim.clockHeld() || q.shown, 'the clock runs through the warnings', t);
  }
  sayQuiet();
  const ranges = [
    [0x23f, 0x242],
    [0x243, 0x246],
    [0x247, 0x24a],
    [0x24b, 0x24d],
  ];
  check(
    seen.length === 4 &&
      JSON.stringify(seen.map((s) => s[0])) === JSON.stringify([1, 60, 120, 180]) &&
      seen.every((s, i) => s[1] >= ranges[i][0] && s[1] <= ranges[i][1]),
    'warnings at ticks 1, 60 and 120 from the three groups, and the shaking at 180',
    seen,
  );
  check(
    fore && fore[0] === 60 && fore[1] === sim.quakeSettings.fore[q.kind][0],
    'a foreshock comes with the second warning',
    fore,
  );
  check(
    JSON.stringify(omens) ===
      JSON.stringify([
        [1, 1],
        [60, 2],
        [120, 3],
      ]),
    'an omen with each of the first three warnings, numbered as the game sends them',
    omens,
  );
  // one from the menu sends none
  const menu = start('Farmsville').sim;
  menu.startQuake(false);
  let menuOmens = 0;
  for (let t = 1; t <= 30; t++) {
    menuOmens += tick(menu).omens.length;
  }
  check(menuOmens === 0, 'one from the menu sends no omen', menuOmens);
  // the month: by the game's figures, after its gap
  const s2 = start('Farmsville').sim;
  s2.disasters = true;
  s2.quakeDay = s2.day - 3000;
  let came = 0;
  for (let n = 0; n < 20000; n++) {
    if (s2.quakeMonth()) {
      came++;
      s2.quakes.length = 0;
      s2.quakeDay = s2.day - 3000;
    }
  }
  check(came > 50 && came < 110, 'a chance of 40 in 10,000 a month after the gap', came);
  s2.quakeDay = s2.day;
  check(!s2.quakeMonth(), 'none within 96 months of the last', s2.quakes.length);
}

console.log(fails ? fails + ' failed' : 'quake: all ok');
process.exit(fails ? 1 : 0);
