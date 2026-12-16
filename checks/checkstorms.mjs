// Exercises tornadoes (disasters/tornado.js) and whirlpools (disasters/whirlpool.js) without a browser
// (docs/systems/TORNADO-WHIRLPOOL-NOTES.md).
//  1. The settings are the settings files' (SimTune.INI, SC3DisasterLayer.ini), as the notes quote
//     them, and the ticker's headlines are the game's.
//  2. A tornado from the Disasters menu touches down at the next tick and holds the clock; it heads
//     towards larger y, at 1 to 2 tiles a second, enters its 30 to 60 tiles (fewer where it leaves
//     the map) and rises; when it has gone the clock runs.
//  3. What it wrecks: about the chance of its strength of the tiles it enters that hold something;
//     a building is left "Destroyed" in its record, a network piece is gone.
//  4. One that comes by itself: four warnings in the news 60 ticks apart, then it touches down.
//     With disasters off none comes; with them on, one after the wait of 48 to 360 months.
//  5. A whirlpool comes on open water (9 by 9 tiles of it), drifts only where the water stays open,
//     swallows the marinas and seaport buildings within 7 tiles, lasts 80 to 125 ticks, holds the
//     clock while it is out.  Three warnings first when it comes by itself; none in a city with no
//     open water.  It wrecks the bridges near it, one tile of network over water at a time, each
//     within the game's 1200/256 tiles of it.
//  6. The monthly rule: none while one is out or within 24 months of the last; then 83 in 10,000.
//  7. Fires and storms together: the clock stays held while either goes on, up to the game's
//     longest hold.
//  8. The blasts (sound/blasts.js): coal, gas and oil plants one of the two big ones, nuclear,
//     microwave and fusion the nuclear one; other buildings small, medium or big by their storeys;
//     300 quieter off the screen; none under the ground.
//  9. The red headlines of emergencies.
// 10. Ships and boats in a whirlpool (motion/whirled.js): a boat on the water in the swirl's square
//     is caught, drawn in, goes round faster as it nears the middle, fades and is sucked under,
//     counted for its sound; one outside the square sails on; one still caught when the whirlpool
//     goes is taken off; a ship is caught the same way and its seaport may send another.
// usage: node checks/checkstorms.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import { MARINA } from '../src/sim/growth/parks.js';
import { SEAPORT } from '../src/sim/transport/ports.js';
import { DESTROYED } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { blastSound } from '../src/sound/blasts.js';
import { loadAssets } from './render-node.mjs';
import { checker, cityFiles } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i);
let fails = 0;
const check = checker('columns', () => fails++);
// a check made many times over: said once, failing or passing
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
const open = (f, opts = {}) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7, ...opts });
  sim.survey();
  return { city, editor, sim };
};
const start = (word, opts) =>
  open(
    files.find((p) => path.basename(p).startsWith(word)),
    opts,
  );
// one tick of the storms as the page runs it
const tick = (sim) => {
  const a = sim.tornadoTick();
  const b = sim.whirlTick();
  sim.stormClock();
  // the red headlines of what is in sight (disasters/alerts.js), as app/disasters.js takes them
  const alerts = sim.alertTick();
  return { news: [...a.news, ...b.news, ...alerts.posted], dropped: alerts.dropped, a, b };
};

// ----- 1. settings -----
{
  const { sim } = start('Farmsville');
  const t = sim.tornadoSettings;
  check(t.ok, 'the tornado figures are in SimTune.INI', t);
  check(
    JSON.stringify([t.wait, t.speed, t.wreck, t.tiles, t.warn, t.most]) ===
      JSON.stringify([[48, 360], [1, 2], [50, 70, 95], [30, 60], [0, 60, 60, 60, 60], 5]),
    'the tornado figures are as the notes quote them',
    t,
  );
  const w = sim.whirlSettings;
  check(
    w.ok &&
      JSON.stringify([w.most, w.gap, w.chance, w.size, w.reach, w.warn, w.appear, w.lasts]) ===
        JSON.stringify([1, 720, 83, [2.5, 8.5], 7, [0, 20, 40], 60, 100]) &&
      Math.abs(w.speed - 120 / 256) < 1e-9,
    'the whirlpool figures are as the notes quote them',
    w,
  );
  check(
    /^TORNADO!!!/.test(assets.tickerText.base.get(0x25e)) &&
      /^WEATHER ALERT!/.test(assets.tickerText.mbe.get(0x75)),
    "the ticker's headlines are the game's",
    [assets.tickerText.base.get(0x25e), assets.tickerText.mbe.get(0x75)],
  );
}

// ----- 2 and 3. tornadoes from the menu, on every city -----
{
  let wrecked = 0;
  let holding = 0;
  let tries = 0;
  let ruins = 0;
  let records = 0;
  for (const f of files) {
    const { sim, city, editor } = open(f);
    for (let n = 0; n < 4; n++) {
      const t = sim.startTornado(false);
      quiet(t && !t.shown, 'a tornado from the menu starts at once', path.basename(f));
      const first = tick(sim);
      if (!t.shown || !sim.clockHeld() || !first.a.down) {
        quiet(false, 'it touches down at the next tick and holds the clock', t);
      }
      quiet(t.dy > 0 && Math.abs(Math.hypot(t.dx, t.dy) - 1) < 1e-9, 'it heads to larger y', t);
      quiet(
        t.speed >= 1 && t.speed <= 2 && t.tiles >= 30 && t.tiles < 60,
        '1 to 2 tiles a second, 30 to 60 tiles',
        t,
      );
      const seen = [];
      const before = new Map(city.buildings.map((b) => [b, b.st & 255]));
      let ticks = 0;
      const orig = sim.tornadoEnters.bind(sim);
      sim.tornadoEnters = (tt, x, y) => {
        const had = editor.buildingAt(x, y) || editor.pieceAt(x, y);
        const ruined = editor.buildingAt(x, y) && sim.ruined(editor.buildingAt(x, y));
        const what = orig(tt, x, y);
        if (had && !ruined) {
          tries++;
          if (what) {
            wrecked++;
          }
        }
        seen.push([x, y]);
        return what;
      };
      while (sim.tornadoes.length && ticks++ < 1000) {
        const { a } = tick(sim);
        quiet(a.blasts.length === a.wrecked, 'a blast is heard at each thing it wrecks', [
          a.blasts,
          a.wrecked,
        ]);
        if (sim.clockHeld()) {
          holding++;
        }
      }
      sim.tornadoEnters = orig;
      const out = seen.length && seen[seen.length - 1];
      quiet(
        seen.length === t.tiles ||
          (seen.length < t.tiles &&
            out &&
            (out[1] >= sim.N - 2 || out[0] <= 1 || out[0] >= sim.N - 2)),
        'it enters its tiles, or leaves the map',
        [seen.length, t.tiles, out],
      );
      quiet(!sim.clockHeld(), 'when it has gone the clock runs', path.basename(f));
      for (const [b, st] of before) {
        if ((b.st & 255) === DESTROYED && st !== DESTROYED) {
          ruins++;
          if (b.recordStart !== undefined) {
            records +=
              city.view.getUint32(
                b.recordStart +
                  24 +
                  (b.flags & 0x00200000 ? 4 + (b.name || '').length : 0) +
                  (b.flags & 0x00400000 ? 8 : 0),
                true,
              ) === b.st
                ? 1
                : 0;
          }
        }
      }
      if (fails > 20) {
        break;
      }
    }
  }
  sayQuiet();
  const share = wrecked / tries;
  check(
    share > 0.5 && share < 0.95,
    'about the chance of its strength of what it meets is wrecked',
    [wrecked, tries],
  );
  check(ruins > 20 && records === ruins, 'a building is left "Destroyed", in its record too', [
    ruins,
    records,
  ]);
  check(holding > 0, 'the clock is held while tornadoes are out', holding);
}

// ----- 4. tornadoes by themselves -----
{
  const { sim } = start('Farmsville', { disasters: false });
  for (let m = 0; m < 400; m++) {
    sim.tornadoMonth();
  }
  check(!sim.tornadoes.length, 'with disasters off no tornado comes', sim.tornadoes.length);
  sim.disasters = true;
  const wait = sim.tornadoWait;
  check(wait >= 48 && wait < 360, 'the wait is 48 to 360 months', wait);
  let month = 0;
  while (!sim.tornadoes.length && month < 400) {
    month++;
    sim.tornadoMonth();
  }
  check(month === wait, 'it comes after the wait', [month, wait]);
  const t = sim.tornadoes[0];
  const news = [];
  let ticks = 0;
  while (!t.shown && ticks < 400) {
    ticks++;
    const r = tick(sim);
    news.push(...r.news.map((n) => [ticks, n[1]]));
    quiet(t.shown || !sim.clockHeld(), 'the clock runs during the warnings', ticks);
  }
  sayQuiet();
  check(
    news.length === 5 &&
      news[0][0] === 1 &&
      news[1][0] === 62 &&
      news[2][0] === 123 &&
      news[3][0] === 184 &&
      news[4][0] === 245 &&
      news[0][1] >= 0x24e &&
      news[3][1] >= 0x25a &&
      news[3][1] < 0x25d &&
      news[4][1] >= 0x25d &&
      news[4][1] < 0x260,
    'four warnings 60 ticks apart, then it touches down with its headline',
    news,
  );
}

// ----- 5. whirlpools -----
{
  let cities = 0;
  let none = 0;
  let swallowed = 0;
  let bridges = 0;
  for (const f of files) {
    const { sim, city, editor } = open(f);
    const w = sim.startWhirlpool(false);
    if (!w) {
      none++;
      continue;
    }
    cities++;
    quiet(sim.openWater(w.x, w.y) && w.size >= 2.5 && w.size <= 8.5, 'it comes on open water', w);
    quiet(w.lasts >= 80 && w.lasts <= 125, 'it lasts 80 to 125 ticks', w.lasts);
    let ticks = 0;
    let held = 0;
    let moved = 0;
    const alerts = { up: [], down: [], upAt: -1 };
    while (sim.whirlpools.length && ticks++ < 400) {
      const before = city.buildings.filter((b) => SEAPORT === b.fam || MARINA === b.fam);
      const step = tick(sim);
      for (const [x, y] of step.b.bridges) {
        bridges++;
        quiet(
          Math.abs(x + 0.5 - w.x) <= 1200 / 256 + 1 && Math.abs(y + 0.5 - w.y) <= 1200 / 256 + 1,
          'a bridge it wrecks is near it',
          [x, y, w.x, w.y],
        );
        quiet(!editor.pieceAt(x, y), 'the bridge it wrecks is gone', [x, y]);
      }
      alerts.up.push(...step.news.filter((n) => n[2]));
      alerts.down.push(...step.dropped);
      if (alerts.upAt < 0 && alerts.up.length) {
        alerts.upAt = ticks;
      }
      if (sim.whirlpools.length) {
        quiet(sim.openWater(w.x, w.y), 'it stays on open water', [w.x, w.y]);
        if (w.x !== w.px || w.y !== w.py) {
          moved++;
        }
        const tx = Math.floor(w.x);
        const ty = Math.floor(w.y);
        const near = city.buildings.filter(
          (b) =>
            (SEAPORT === b.fam || MARINA === b.fam) &&
            b.x + (b.w || 1) - 1 >= tx - 7 &&
            b.x < tx + 7 &&
            b.y + (b.d || 1) - 1 >= ty - 7 &&
            b.y < ty + 7,
        );
        if (w.shown && near.length) {
          quiet(false, 'nothing it reaches is left standing', near.length);
        }
      }
      swallowed +=
        before.length - city.buildings.filter((b) => SEAPORT === b.fam || MARINA === b.fam).length;
      if (sim.clockHeld()) {
        held++;
      }
    }
    quiet(held >= w.lasts, 'it holds the clock while it is out', [held, w.lasts]);
    quiet(moved > w.lasts / 2, 'it drifts', moved);
    quiet(!sim.clockHeld() && !editor.undoStack.length, 'when it is gone the clock runs', null);
    const [up] = alerts.up;
    quiet(
      alerts.up.length === 1 &&
        alerts.upAt === 1 &&
        up[0] === 'mbe' &&
        up[1] >= 0x73 &&
        up[1] <= 0x75,
      'its red "WEATHER ALERT!" goes up once, as it opens',
      alerts,
    );
    quiet(
      alerts.down.length === 1 && alerts.down[0][1] === up[1] && !sim.alertList.size,
      'and comes down as it goes',
      alerts,
    );
  }
  sayQuiet();
  check(cities >= 10, 'a whirlpool comes in the cities with open water', [cities, none]);
  check(none >= 1, 'and none in a city without', none);
  check(swallowed > 10, 'it swallows marinas and seaport buildings', swallowed);
  check(bridges > 0, 'it wrecks bridges', bridges);
}

// ----- 6. the monthly rule -----
{
  const { sim } = start('Farmsville', { disasters: true });
  sim.whirlDay = sim.day;
  sim.whirlRnd = () => 0;
  sim.whirlMonth();
  check(!sim.whirlpools.length, 'none within 24 months of the last', sim.whirlpools.length);
  sim.day += 24 * 30 + 1;
  const draws = [];
  let n = 0;
  sim.whirlRnd = () => draws[n++ % draws.length];
  draws.push(83 / 10000);
  sim.whirlMonth();
  check(!sim.whirlpools.length, 'a draw of 83 in 10,000 brings none', sim.whirlpools.length);
  draws[0] = 82.9 / 10000;
  n = 0;
  const came = sim.whirlMonth();
  check(!!came && sim.whirlpools.length === 1, 'one below it does', sim.whirlpools.length);
  sim.day += 24 * 30 * 4;
  n = 0;
  check(!sim.whirlMonth(), 'none while one is out', sim.whirlpools.length);
  const w = sim.whirlpools[0];
  sim.whirlRnd = Math.random;
  const news = [];
  let ticks = 0;
  while (!w.shown && ticks++ < 200) {
    news.push(...tick(sim).news.map((x) => [ticks, x[1]]));
  }
  check(
    JSON.stringify(news.slice(0, 3)) ===
      JSON.stringify([
        [1, 0x70],
        [21, 0x71],
        [41, 0x72],
      ]) &&
      news[3][0] === 61 &&
      news[3][1] >= 0x73 &&
      news[3][1] <= 0x75,
    'three warnings 20 ticks apart, then it opens with its headline',
    news,
  );
}

// ----- 7. fires and storms together -----
{
  const { sim } = start('Farmsville');
  sim.startFire();
  const t = sim.startTornado(false);
  let ticks = 0;
  while ((sim.fires.length || sim.tornadoes.length) && ticks++ < 3000) {
    sim.fireTick();
    tick(sim);
    // up to the game's longest hold
    if (
      ticks < sim.holdTicks() &&
      !sim.clockHeld() &&
      (sim.fires.length || sim.tornadoes.some((x) => x.shown))
    ) {
      check(false, 'the clock is held while either goes on', ticks);
      break;
    }
  }
  check(!sim.clockHeld() && t, 'with both over the clock runs', ticks);
}

// ----- 8. the blasts -----
{
  // every kind of building the game has, by name, with its storeys
  const byName = new Map();
  for (const st of assets.active) {
    for (const key of st.tkb.keys()) {
      const [type, id] = key.split(':').map(Number);
      const o = type === 0x57e && assets.occupant(type, id);
      const name = o && o.get(0x64);
      const size = o && o.get(0x66);
      if (name && size && !byName.has(String(name))) {
        byName.set(String(name), { id, storeys: size[1] });
      }
    }
  }
  const heard = (building, opts = {}) => {
    const got = new Set();
    let blast = null;
    for (let i = 0; i < 400; i++) {
      blast = blastSound({
        assets,
        building,
        ambience: 600,
        onScreen: true,
        surface: true,
        slot: i % 4,
        random: (n) => i % n,
        ...opts,
      });
      if (blast) {
        got.add(blast.number);
      }
    }
    return { numbers: [...got].sort((p, q) => p - q), blast };
  };
  const same = (got, want) => JSON.stringify(got) === JSON.stringify(want);
  for (const name of ['Coal Power Plant', 'Gas Power Plant', 'Oil Power Plant']) {
    const { numbers, blast } = heard(byName.get(name));
    check(
      same(numbers, [134, 135]) && blast.pan === 0,
      name + ': a big blast, in the middle',
      numbers,
    );
  }
  for (const name of ['Nuclear Power Plant', 'Microwave Power Plant', 'Fusion Power Plant']) {
    check(same(heard(byName.get(name)).numbers, [76]), name + ': the nuclear blast', name);
  }
  const bySize = [[], [], []];
  for (const [name, b] of byName) {
    if (!/Power Plant/.test(name)) {
      bySize[b.storeys >= 10 ? 2 : b.storeys >= 3 ? 1 : 0].push(b);
    }
  }
  const want = [
    [103, 104, 105, 106, 107, 108],
    [109, 110, 111, 112],
    [134, 135],
  ];
  for (let size = 0; size < 3; size++) {
    const b = bySize[size][0];
    check(
      b && same(heard(b).numbers, want[size]),
      ['up to 2 storeys: a small blast', '3 to 9: a medium one', '10 or more: a big one'][size],
      [b, b && heard(b).numbers],
    );
  }
  check(same(heard(null).numbers, want[0]), 'a road or other piece: a small blast', '');
  const off = heard(bySize[0][0], { onScreen: false }).blast;
  check(off && off.volume === 300, 'off the screen 300 quieter', off);
  check(!heard(bySize[0][0], { surface: false }).blast, 'none under the ground', '');
}

// ----- 9. the red headlines of emergencies (disasters/alerts.js) -----
{
  // a whirlpool and a tornado: each its own headline, each down as its storm goes
  const city = files.find((f) => {
    const { sim } = open(f);
    return !!sim.startWhirlpool(false);
  });
  const { sim } = open(city);
  const w = sim.startWhirlpool(false);
  const t = sim.startTornado(false);
  const up = new Map();
  const down = [];
  let ticks = 0;
  while ((sim.whirlpools.length || sim.tornadoes.length) && ticks++ < 1000) {
    const step = tick(sim);
    for (const n of step.news.filter((x) => x[2])) {
      up.set(n[2], n);
    }
    for (const n of step.dropped) {
      down.push([n[2], sim.whirlpools.includes(w), sim.tornadoes.includes(t)]);
    }
  }
  const pool = up.get(0x64fb51e0);
  const twister = up.get(0x036ba84e);
  check(
    up.size === 2 &&
      pool[0] === 'mbe' &&
      pool[1] >= 0x73 &&
      pool[1] <= 0x75 &&
      twister[0] === 'base' &&
      twister[1] >= 0x25d &&
      twister[1] <= 0x25f,
    'a whirlpool and a tornado: "WEATHER ALERT!" and "TORNADO!!!" both go up',
    [...up.values()],
  );
  check(
    down.length === 2 &&
      down.every(([key, poolOut, twisterOut]) =>
        key === 0x64fb51e0 ? !poolOut : key === 0x036ba84e ? !twisterOut : false,
      ),
    'each comes down as its own storm goes, the other still out or not',
    down,
  );

  // space junk shares the whirlpool's key in the game: one headline for both, down when both are
  // gone (the fires its pieces set have their own)
  const two = open(city).sim;
  const w2 = two.startWhirlpool(false);
  two.startJunk(false, 0.5);
  const seen = [];
  ticks = 0;
  while ((two.whirlpools.length || two.junks.length) && ticks++ < 2000) {
    two.junkTick();
    two.fireTick();
    const step = tick(two);
    for (const n of step.news.filter((x) => x[2] === 0x64fb51e0)) {
      seen.push(['up', n[1], two.whirlpools.includes(w2), two.junks.length > 0]);
    }
    for (const n of step.dropped.filter((x) => x[2] === 0x64fb51e0)) {
      seen.push(['down', n[1], two.whirlpools.includes(w2), two.junks.length > 0]);
    }
  }
  const junkUp = seen.filter((x) => x[0] === 'up');
  const junkDown = seen.filter((x) => x[0] === 'down');
  check(
    junkUp.length === 1 &&
      junkDown.length === junkUp.length &&
      junkDown.every((x) => !(x[2] && x[3])) &&
      junkUp.every((x) => (x[1] >= 0x73 && x[1] <= 0x75) || x[1] === 0x8d || x[1] === 0x8e),
    'a whirlpool and space junk share one headline; it comes down when neither is out',
    seen,
  );

  // a fire: "FIRE!!!" goes up with it (a building's four or the brush's two) and comes down as the
  // last fire goes out
  const { sim: burning } = start('Farmsville');
  const fire = burning.startFire();
  const lit = burning.alertTick();
  const [table, number] = lit.posted[0] || [];
  check(
    fire &&
      lit.posted.length === 1 &&
      table === 'base' &&
      (fire.building ? number >= 0x27c && number <= 0x27f : number >= 0x280 && number <= 0x281),
    'a fire puts up "FIRE!!!" of its kind',
    [fire && !!fire.building, lit],
  );
  ticks = 0;
  let out = null;
  while (burning.fires.length && ticks++ < 3000) {
    burning.fireTick();
    const step = burning.alertTick();
    quiet(!step.posted.length, 'no second "FIRE!!!" while it burns', step.posted);
    if (step.dropped.length) {
      out = [step.dropped, burning.fires.length];
    }
  }
  sayQuiet();
  check(
    out && out[1] === 0 && out[0].length === 1 && out[0][0][1] === number,
    'and takes it down as the last fire goes out',
    out,
  );
}

// ----- 10. ships and boats in a whirlpool -----
{
  let found = null;
  for (const f of files) {
    const opened = open(f);
    const w = opened.sim.startWhirlpool(false);
    if (w) {
      tick(opened.sim);
      if (w.shown) {
        found = opened;
        break;
      }
    }
  }
  const { city, editor, sim } = found;
  const w = sim.whirlpools[0];
  w.lasts = 100000;
  const motion = new Motion(city, assets, editor, sim, { seed: 3 });
  const boatInfo = assets.vehicleInfo.get(73);
  const boat = (x, y) => ({
    x,
    y,
    h: 0,
    pace: 0.2,
    left: 10,
    fade: 1,
    last: false,
    art: boatInfo.id,
    wake: null,
    sounds: boatInfo.sounds,
    n: 0,
  });
  const inside = boat(w.x + 6, w.y + 3);
  const outside = boat(w.x + 12, w.y);
  motion.boats = [inside, outside];
  motion.boatDue = 1e9;
  motion.harbours = [];
  let seconds = 0;
  let closest = Infinity;
  const spins = [];
  const was = { x: outside.x, y: outside.y };
  while (motion.boats.includes(inside) && seconds < 120) {
    motion.time += 0.05;
    seconds += 0.05;
    motion.followBoats(0.05);
    motion.followWhirled(0.05);
    if (inside.caught) {
      const r = Math.hypot(inside.x - w.x, inside.y - w.y);
      quiet(r <= closest + 1e-6, 'a caught boat only comes nearer', [r, closest]);
      closest = Math.min(closest, r);
      spins.push([r, inside.caught.a]);
    }
  }
  check(!motion.boats.includes(inside) && motion.sunk === 1, 'the boat is sucked under', [
    seconds,
    motion.sunk,
  ]);
  check(seconds > 10 && seconds < 60, 'in the time the game takes', seconds);
  // round faster near the middle than further out
  const turn = (from, to) => {
    const near = spins.filter(([r]) => r >= from && r < to);
    return near.length > 1 ? Math.abs(near[near.length - 1][1] - near[0][1]) / near.length : 0;
  };
  check(turn(0.35, 1) > turn(2, 3.1), 'it goes round faster near the middle', [
    turn(0.35, 1),
    turn(2, 3.1),
  ]);
  check(
    motion.boats.includes(outside) &&
      !outside.caught &&
      (outside.x !== was.x || outside.y !== was.y),
    'a boat outside the square sails on',
    outside,
  );
  // one still caught when the whirlpool goes is taken off, without the sound
  const late = boat(w.x + 2, w.y);
  motion.boats.push(late);
  motion.followWhirled(0.05);
  check(!!late.caught, 'a boat near the middle is caught', late.caught);
  sim.whirlpools.length = 0;
  motion.followWhirled(0.05);
  check(
    !motion.boats.includes(late) && motion.sunk === 1,
    'it goes with the whirlpool',
    motion.sunk,
  );
  sayQuiet();
  console.log('10. a boat in a whirlpool: sucked under after', seconds.toFixed(1), 'seconds');
}

console.log(fails ? fails + ' failed' : 'storms: all ok');
process.exit(fails ? 1 : 0);
