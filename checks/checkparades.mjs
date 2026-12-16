// Exercises parades (disasters/parade.js, motion/parade.js, city/parade-record.js) without a browser
// (docs/systems/PARADE-NOTES.md).
//  1. The settings: SC3DisasterLayer.ini's [ParadeEvent*] as the game reads them (the blocks' waits
//     hexadecimal where a remark with a letter a to f follows), the country's config by the
//     language, and the parade's name.
//  2. The saved record: every city of the Unlimited edition keeps one, Craterville a petition
//     asked, Seoul a parade in November 1957; every street a file keeps is one the route rule
//     gives (its tiles go straight on, the tile beyond does not), and its start is one in all but
//     Seoul, whose aura there has fallen since.
//  3. The route finder: a street of at least RoadTilesRequired tiles a float goes straight
//     through, starting beside medium-density shops.
//  4. The scheduler: the petitioner comes in the first six days of the months before the holiday
//     when the city passes the tests, and not otherwise; a yes in time agrees, and the parade sets
//     out within a week of the day, for its cost; unanswered, or answered no, the asking runs out;
//     after a parade the next waits MinMonthsBetweenEvents less PetitionerTiming months.
//  5. The procession: the first float at once, each next after its block's wait, 8 to 10 in all
//     (the head block, the middle ones, the tail), each gone after 90 seconds or at the street's
//     end; at the end the street opens and the headline comes down.
//  6. The streets: the floats drive the street straight on, nothing else is on it, three people
//     come out to watch on each tile a float is on, and all go at the end.
//  7. Go To Disaster goes to a parade, which is no emergency (no units, no held clock).
//  8. Saving: the scheduler written and read back; a parade under way marches again on opening.
// usage: node checks/checkparades.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { keepAside } from '../src/app/save-aside.js';
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import {
  PARADE_AGREED,
  PARADE_ASKED,
  PARADE_HELD,
  PARADE_PACE,
  PARADE_READY,
  PARADE_STEP,
  paradeName,
  readParadeSettings,
} from '../src/disasters/parade.js';
import { FIRE_TICK } from '../src/disasters/fire.js';
import { Editor } from '../src/edit/editor.js';
import { putNames } from '../src/game/advisers/adviser-layout.js';
import { Motion } from '../src/motion/motion.js';
import { PARADE_PETITION, PETITION_HELD, petitionKey } from '../src/sim/advisers/petitioners.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(root, /\.(sc3|st3|snr)$/i);
const open = (bytes, seed = 5) => {
  const city = new City(bytes);
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed });
  sim.survey();
  return { city, editor, sim };
};
const start = (word, seed) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  return open(new Uint8Array(fs.readFileSync(f)), seed);
};
const near = (a, b) => Math.abs(a - b) < 1e-6;

// ----- 1. the settings -----
{
  const set = readParadeSettings(assets);
  must(set.ok, 'the parade settings were not found');
  const want = {
    most: 1,
    roadTiles: 6,
    duration: 4500,
    cost: 100,
    pop: 10000,
    commercial: 30,
    aura: 30,
    spectators: 3,
    timing: 3,
    gap: 120,
    chance: 100,
  };
  for (const key in want) {
    must(set[key] === want[key], key + ' is ' + set[key] + ', not ' + want[key]);
  }
  // "450 ;horses" is read as 0x450 (an e in the remark), "450 ;pig" as 450, "500 ;parade" as 0x500
  const waits = [...set.blocks.values()].map((b) => b.wait);
  must(set.blocks.size === 9, 'there are ' + set.blocks.size + ' blocks, not 9');
  must(near(waits[0], 0x450 * 0.02), 'the horses wait ' + waits[0]);
  must(near(waits[4], 0x500 * 0.02), 'the marching band waits ' + waits[4]);
  must(near(waits[6], 450 * 0.02), 'the pig waits ' + waits[6]);
  must(set.blocks.get(1).type === 0x64 && set.blocks.get(9).type === 0x6d, 'block vehicles');
  const c = set.config;
  must(set.country === 'us', 'the English game is for ' + set.country);
  must(
    c.month === 11 && c.day === 25 && c.ask === 11 && c.sound === 247,
    'the US config: ' + JSON.stringify(c),
  );
  must(c.least === 8 && c.most === 10 && c.head.join() === '1', 'the US floats');
  must(c.middle.join() === '2,3,4,5,6,7,8' && c.tail.join() === '9', 'the US blocks');
  const gb = readParadeSettings(assets, 'gb').config;
  must(gb.month === 5 && gb.day === 1 && gb.ask === 4, 'May Day is asked for from April');
  must(!readParadeSettings(assets, 'it').ok, 'Italy has a parade');
  must(paradeName(assets) === 'Thanksgiving Day', 'the parade is ' + paradeName(assets));
  const words = putNames('%PARADENAME% Parade Proposed', {
    city: 'X',
    mayor: '',
    neighbour: '',
    parade: paradeName(assets),
  });
  must(words === 'Thanksgiving Day Parade Proposed', 'the petition reads ' + words);
  // the floats' and the costumes' tables are read (VAttrib_Holidays, PAttrib_Holidays)
  must(assets.vehicleInfo.get(0x64) && assets.vehicleInfo.get(0x64).id === 11538, 'no horses');
  must(assets.people.get(57), 'no December figure');
  console.log(
    '1. settings: tunables, 9 blocks (waits 22.08 s, 25.6 s, the pig 9 s), the US config, ' +
      'none for Italy, "Thanksgiving Day"',
  );
}

// ----- 2. the saved record -----
{
  let kept = 0;
  let streets = 0;
  let starts = 0;
  for (const f of files) {
    const name = path.basename(f);
    const city = new City(new Uint8Array(fs.readFileSync(f)));
    const saved = city.paradeSaved;
    if (/\.st3$/i.test(name)) {
      must(!saved, name + ' has a parade record');
      continue;
    }
    must(saved, name + ' has no parade record');
    kept++;
    if (name.startsWith('Craterville')) {
      must(saved.state === 17, "Craterville's petition is not asked: " + saved.state);
      const r = saved.route;
      must(r && r.x === 80 && r.y === 146 && r.dir === 0x18 && r.y1 === 156, 'its street');
    }
    if (name.startsWith('Seoul, Korea')) {
      must(saved.last === 1957 * 12 + 11, "Seoul's last parade " + saved.last);
    }
    if (name.startsWith('Berlin')) {
      must(!saved.route, 'Berlin has a street');
    }
    const r = saved.route;
    if (!r) {
      continue;
    }
    streets++;
    const { sim } = open(new Uint8Array(fs.readFileSync(f)));
    const axis = r.dir === 0 || r.dir === 0x10 ? 0 : 1;
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) {
        must(sim.paradeAlong(x, y, axis), name + ': no float goes straight through ' + [x, y]);
      }
    }
    const [sx, sy] = PARADE_STEP[r.dir];
    const length = Math.max(r.x1 - r.x0, r.y1 - r.y0);
    must(length + 1 >= 6, name + ': a street of ' + (length + 1));
    must(
      !sim.paradeAlong(r.x + sx * (length + 1), r.y + sy * (length + 1), axis),
      name + ': the street goes on beyond its end',
    );
    if (sim.paradeStartAt(r.x, r.y)) {
      starts++;
    } else {
      // both Seoul files keep the same city, its saved start now under MinAura in the aura the
      // game kept (sim/growth/aura.js auraDay)
      must(name.startsWith('Seoul'), name + ': the start is not one');
    }
  }
  must(kept === 28 && streets === 8 && starts === 6, [kept, streets, starts].join());
  console.log(
    '2. saved: ' +
      kept +
      ' records; ' +
      streets +
      ' streets kept, each the rule; ' +
      starts +
      " starts (Seoul's aura has fallen)",
  );
}

// ----- 3. the route finder -----
{
  const { sim, city } = start('Farmsville');
  const r = sim.paradeRoute();
  must(r, 'Farmsville has no street');
  const along = sim.paradeStartAt(r.x, r.y);
  must(along, 'the start is no start');
  let shops = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      shops += city.zoneAt(r.x + dx, r.y + dy) === 6 ? 1 : 0;
    }
  }
  must(shops >= 3, 'the start has ' + shops + ' shops by it');
  must(Math.max(r.x1 - r.x0, r.y1 - r.y0) + 1 >= 6, 'too short a street');
  const { sim: none } = start('Roadless');
  must(!none.paradeRoute(), 'Roadless Paradise has a street');
  console.log('3. route: Farmsville ' + JSON.stringify(r) + '; none in Roadless Paradise');
}

// ----- 4. the scheduler -----
const setDate = (sim, y, m, d) => {
  sim.day = dayOf(y, m, d);
  sim.city.day = sim.day;
};
{
  const { sim, city } = start('London', 9);
  must(sim.paradeWanted(), 'London does not want a parade');
  const p = sim.parade;
  // too early in the year, and too late in the month
  setDate(sim, 1991, 6, 1);
  must(!sim.paradeDay() && p.state === PARADE_READY, 'asked in June');
  setDate(sim, 1991, 8, 7);
  must(!sim.paradeDay() && p.state === PARADE_READY, 'asked on the 7th');
  setDate(sim, 1991, 8, 2);
  const asked = sim.paradeDay();
  must(asked && asked.asked && p.state === PARADE_ASKED, 'not asked in August');
  const one = sim.queued(PARADE_PETITION);
  must(one && one.keep === PETITION_HELD && one.life === 3, 'the petition is not held for 3');
  must(
    sim.petitions.some((q) => q.fam === petitionKey(PARADE_PETITION)),
    'nobody is at the door',
  );
  // unanswered: back to ready after six more calls
  for (let i = 0; i < 6; i++) {
    sim.paradeDay();
  }
  must(p.state === PARADE_READY, 'still asking: ' + p.state);
  // a yes in time
  setDate(sim, 1991, 9, 1);
  sim.unqueue(sim.queued(PARADE_PETITION));
  sim.paradeDay();
  must(p.state === PARADE_ASKED, 'not asked in September');
  sim.paradeDay();
  must(sim.answerPetition(petitionKey(PARADE_PETITION), true), 'the yes was not taken');
  must(p.state === PARADE_AGREED, 'not agreed: ' + p.state);
  // too early, then within the week
  setDate(sim, 1991, 11, 17);
  must(!sim.paradeDay() && !sim.paradeOn(), 'set out 8 days early');
  setDate(sim, 1991, 11, 19);
  const funds = city.funds;
  const out = sim.paradeDay();
  must(out && out.started && sim.paradeOn(), 'did not set out 6 days early');
  must(city.funds === funds - 100, 'it cost ' + (funds - city.funds));
  must(p.state === PARADE_HELD && p.last === 1991 * 12 + 11, 'held from ' + p.last);
  must(
    out.news.length === 1 && [0x3e9, 0x3ea].includes(out.news[0][1]),
    'the headline ' + JSON.stringify(out.news),
  );
  while (sim.paradeOn()) {
    sim.paradeTick(FIRE_TICK);
  }
  // the next waits 117 months
  setDate(sim, 2001, 7, 1);
  sim.paradeDay();
  must(p.state === PARADE_HELD, 'ready again after 116 months');
  setDate(sim, 2001, 8, 1);
  sim.paradeDay();
  must(p.state === PARADE_READY, 'not ready after 117 months: ' + p.state);
  // a no: the asking runs out
  setDate(sim, 2001, 8, 2);
  sim.unqueue(sim.queued(PARADE_PETITION));
  sim.paradeDay();
  sim.answerPetition(petitionKey(PARADE_PETITION), false);
  must(p.state === PARADE_ASKED + 0, 'a no changed the state: ' + p.state);
  // a city too small is never asked
  const small = start('Mount Herrang');
  setDate(small.sim, 2008, 8, 1);
  must(!small.sim.paradeDay(), 'Mount Herrang (23,300 people, no shops wanted) was asked');
  console.log(
    '4. scheduler: London asked on 2 August, held 3 weeks; unanswered back to ready; a yes sets ' +
      'out on 19 November for 100; ready again after 117 months; a no changes nothing',
  );
}

// ----- 5 and 6. the procession and the streets -----
{
  const { sim, city, editor } = start('London', 9);
  const motion = new Motion(city, assets, editor, sim, { seed: 3 });
  for (let i = 0; i < 40; i++) {
    motion.tick(0.25);
  }
  sim.parade.state = PARADE_AGREED;
  setDate(sim, 1991, 11, 25);
  const out = sim.paradeDay();
  must(out && out.started, 'London did not set out');
  const run = sim.parade.running;
  const { route } = run;
  const street = run.closed;
  const N = city.N;
  must(street.size === run.reach + 1, 'the street has ' + street.size + ' tiles');
  let seconds = 0;
  let floatsSeen = 0;
  let onStreet = 0;
  let watchersMost = 0;
  let watchersOff = 0;
  const firstGone = [];
  const [hx, hy] = PARADE_STEP[route.dir];
  while (sim.paradeOn()) {
    must(seconds < 1000, 'the parade did not end');
    sim.paradeTick(FIRE_TICK);
    motion.tick(FIRE_TICK / 2);
    motion.tick(FIRE_TICK / 2);
    seconds += FIRE_TICK;
    for (const car of motion.cars) {
      if (car.float && !car.last) {
        floatsSeen = Math.max(floatsSeen, car.float.n + 1);
        must(street.has(car.k), 'a float off the street at ' + car.k);
        if (!car.hop && car.w) {
          must(car.w.ex * hx + car.w.ey * hy > 0.5, 'a float turned off the street');
        }
      } else if (!car.last && !car.rail && street.has(car.k)) {
        onStreet++;
      }
    }
    const watchers = motion.walkers.filter((w) => w.spectator !== undefined && !w.last);
    watchersMost = Math.max(watchersMost, watchers.length);
    for (const w of watchers) {
      if (!street.has(w.spectator)) {
        watchersOff++;
      }
    }
    if (run.blocks[0].gone && !firstGone.length) {
      firstGone.push(seconds);
    }
  }
  const blocks = run.blocks;
  must(blocks.length >= 8 && blocks.length <= 10, blocks.length + ' floats');
  const waits = blocks.slice(1).map((b, i) => b.born - blocks[i].born);
  for (let i = 0; i < waits.length; i++) {
    must(
      Math.abs(waits[i] - blocks[i].wait) <= FIRE_TICK + 1e-9,
      'float ' + (i + 1) + ' waited ' + waits[i] + ' for ' + blocks[i].wait,
    );
  }
  must(blocks[0].type === 0x64 && blocks[blocks.length - 1].type === 0x6d, 'head and tail');
  const life = Math.min(90, run.reach / PARADE_PACE);
  must(Math.abs(firstGone[0] - life) <= FIRE_TICK, 'the first float went at ' + firstGone[0]);
  must(onStreet === 0, onStreet + ' times a car was on the street');
  must(watchersMost >= 3, 'at most ' + watchersMost + ' watching');
  must(watchersOff === 0, watchersOff + ' watchers came out off the street');
  // the floats that have drawings (all but the tail's Santa) were out
  must(floatsSeen >= blocks.length - 1, floatsSeen + ' floats drawn of ' + blocks.length);
  for (let i = 0; i < 8; i++) {
    motion.tick(0.25);
  }
  must(!motion.cars.some((car) => car.float), 'a float stayed');
  must(!motion.walkers.some((w) => w.spectator !== undefined), 'a spectator stayed');
  must(!sim.paradeClosed(), 'the street stayed closed');
  console.log(
    '5. procession: ' +
      blocks.length +
      ' floats over ' +
      seconds +
      ' s, each after its wait, the first gone at ' +
      firstGone[0] +
      ' s (street of ' +
      street.size +
      ' tiles); the street opened at the end',
  );
  console.log(
    '6. streets: floats straight along the street, no car on it, up to ' +
      watchersMost +
      ' people watching, all gone at the end; route ' +
      [route.x, route.y, route.dir].join() +
      ' in ' +
      N,
  );
}

// ----- 7. Go To Disaster -----
{
  const { sim } = start('London', 9);
  must(!sim.goToOn(), 'Go To is on with nothing under way');
  sim.parade.state = PARADE_AGREED;
  setDate(sim, 1991, 11, 25);
  sim.paradeDay();
  must(sim.goToOn() && !sim.emergencyOn(), 'Go To or the emergency');
  const points = sim.emergencies();
  must(points.length === 1 && points[0].key === 0xc4c90997, 'the parade is not gone to');
  const alerts = sim.alertTick();
  must(!alerts.posted.length, 'the list put up a headline for the parade');
  must(!sim.clockHeld(), 'the parade holds the clock');
  console.log('7. Go To Disaster goes to the parade; no emergency, no held clock');
}

// ----- 8. saving -----
{
  const one = start('London', 9);
  one.sim.parade.state = PARADE_AGREED;
  setDate(one.sim, 1991, 11, 25);
  one.sim.paradeDay();
  const route = one.sim.parade.route;
  keepAside(one.city, one.sim);
  const again = open(one.city.toFile());
  const saved = again.city.paradeSaved;
  must(saved.state === PARADE_HELD && saved.running, 'saved ' + JSON.stringify(saved));
  must(JSON.stringify(saved.route) === JSON.stringify(route), 'the street was not saved');
  must(saved.last === 1991 * 12 + 11, 'the month was not saved');
  must(again.sim.paradeOn(), 'the parade did not march again on opening');
  console.log('8. saving: the scheduler and the street written and read back; it marches again');
}
