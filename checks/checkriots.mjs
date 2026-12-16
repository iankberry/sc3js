// Exercises riots (disasters/riot.js) and the riots in the streets (motion/rioters.js) without a browser
// (docs/systems/RIOT-NOTES.md).
//  1. The settings: the riot's figures are the settings files' (SimTune.INI, SC3DisasterLayer.ini,
//     SC3Police.ini), as the notes quote them.
//  2. What sets riots off.  Unrest is half the share of workers without a job; the wait is 300
//     months at 8 and 48 at 100; one to three riots break out at once, more the lower the aura.
//     The saved cities all have more jobs than workers, so none riots by itself.
//  3. Where a riot starts: from a tile drawn at random, row by row over the square 40 tiles round
//     it, wrapping at its edges, at the first building that stands where the aura is below 50.
//  4. A riot.  It gathers for 80 ticks with the clock running, then rages with the clock held.  It
//     rages 240 ticks with no police and less the more there are, to 20 under the most; a police
//     unit sent beside it brings its end nearer.  When it is over the clock runs and the units go
//     home.  One that broke out by itself while the unrest has passed comes to nothing.
//  5. Police units.  None is sent while there is no riot; there is one for every police station
//     and one more, and with all of them out the one sent first moves.
//  6. Riots by themselves.  With disasters off none comes; with them on and the unrest high, they
//     come after the wait the unrest gives, no more than three at a time.
//  7. Riots and fires together.  The clock stays held while either goes on.
//  8. The streets and the picture.  A post is drawn for each police unit.  While a riot rages
//     crowds of the game's rioters go on the roads round it, in their four drawings, and keep to
//     the riot's square; when it is over they go.  The emergency vehicles gather at it.
//  9. What shows and sounds.  A riot from the Disasters menu runs with the clock stopped, one that
//     broke out by itself does not; the riot's loop is sound 63 from SC3DisasterLayer.ini; grey
//     puffs of smoke rise round a riot that rages and none round one that gathers.
// usage: node checks/checkriots.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import { ALERT_WAIT, CROWD_AREA, RIOT_CROWDS, RIOTERS, SQUAD_MARK } from '../src/motion/rules.js';
import { RIOT_PUFFS, RIOT_PUFF_REACH } from '../src/motion/paint.js';
import { Scene } from '../src/render/scene.js';
import { riotDisaster } from '../src/sound/ambience.js';
import { FIRE_TICK } from '../src/disasters/fire.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const start = (word, opts = {}) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7, ...opts });
  sim.survey();
  return { city, editor, sim };
};
// Ticks the riots (and any fires) until no riot is left, as the page does.  Returns the ticks
// gathering and raging, and the ticks the clock was held.
const riotOut = (sim, most = 5000) => {
  const sum = { ticks: 0, gathering: 0, raging: 0, held: 0, over: 0 };
  while (sim.riots.length) {
    must(sum.ticks++ < most, 'the riots did not end in ' + most + ' ticks');
    const riot = sim.riots[0];
    sum[riot.state]++;
    sim.riotTick();
    if (sim.fires.length) {
      sim.fireTick();
    }
    if (sim.clockHeld()) {
      sum.held++;
    }
  }
  return sum;
};

// ----- 1. the settings -----
{
  const { sim } = start('Farmsville');
  const set = sim.riotSettings;
  must(set.ok, 'the riot settings were not found');
  const want = {
    least: 8,
    aura: 50,
    reach: 40,
    gathering: 80,
    longest: 240,
    shortest: 20,
    warning: 0,
    cost: 5,
    most: 3,
    headline: 63,
  };
  for (const key in want) {
    must(set[key] === want[key], key + ' is ' + set[key] + ', not ' + want[key]);
  }
  must(set.wait[0] === 48 && set.wait[1] === 300, 'the wait is ' + set.wait);
  must(set.unit.radius === 4 && set.unit.effect === 200, 'the police unit: ' + set.unit);
  console.log('1. settings: ok');
}

// ----- 2. what sets riots off -----
{
  const { sim } = start('Farmsville');
  const perJob = sim.tuning.world.perJob;
  const unrestOf = (pop, jobs) => {
    sim.stats = { ...sim.stats, pop, jobs };
    return sim.unrest();
  };
  const workers = Math.round(10000 / perJob);
  must(unrestOf(10000, workers) === 0, 'jobs for all, and unrest');
  must(unrestOf(10000, 0) === 100, 'no jobs at all is not 100');
  must(unrestOf(0, 0) === 0, 'nobody, and unrest');
  const jobs = Math.round(workers * 0.6);
  const want = Math.floor((50 * (workers - jobs)) / workers);
  must(unrestOf(10000, jobs) === want, 'unrest at 40 in 100 out of work: ' + sim.unrest());
  must(sim.riotWait(8) === 300 && sim.riotWait(100) === 48, 'the wait at 8 and 100');
  must(sim.riotWait(54) === 174, 'the wait at 54: ' + sim.riotWait(54));
  const atAura = (aura) => {
    sim.cityAura = () => aura;
    return sim.riotsAtOnce();
  };
  must(atAura(-128) === 3 && atAura(-43) === 2 && atAura(0) === 1 && atAura(127) === 1, 'at once');
  delete sim.cityAura;
  // the saved cities: none riots by itself
  let calm = 0;
  for (const word of ['Farmsville', 'Madrid', 'Berlin', 'London']) {
    if (start(word).sim.unrest() < 8) {
      calm++;
    }
  }
  must(calm === 4, 'a saved city riots by itself');
  console.log('2. unrest, the wait and how many at once: ok');
}

// ----- 3. where a riot starts -----
{
  let tried = 0;
  for (const word of ['Farmsville', 'Madrid', 'Berlin', 'Europolis']) {
    const { sim } = start(word);
    const N = sim.N;
    const set = sim.riotSettings;
    for (const draw of [0.1, 0.45, 0.8]) {
      sim.riots.length = 0;
      // the random tile is the draw, so the scan can be made again here
      sim.riotRnd = () => draw;
      const x0 = Math.floor(draw * N);
      const y0 = Math.floor(draw * N);
      const riot = sim.startRiot(false);
      const left = Math.max(0, x0 - set.reach);
      const top = Math.max(0, y0 - set.reach);
      const across = Math.min(N - 1, x0 + set.reach) - left + 1;
      const down = Math.min(N - 1, y0 + set.reach) - top + 1;
      let first = null;
      for (let j = 0; j < down && !first; j++) {
        const y = top + ((y0 - top + j) % down);
        for (let i = 0; i < across && !first; i++) {
          const x = left + ((x0 - left + i) % across);
          if (sim.auraAt(x, y) < set.aura && sim.riotable(x, y)) {
            first = sim.riotable(x, y);
          }
        }
      }
      must((riot && riot.building) === first, word + ': the riot is not at the first building');
      if (riot) {
        must(riot.state === 'gathering' && !riot.self, 'a new riot gathers');
        tried++;
      }
    }
  }
  must(tried >= 8, 'riots started in only ' + tried + ' of 12 tries');
  console.log('3. where a riot starts: ok, ' + tried + ' riots');
}

// ----- 4. a riot -----
{
  const { sim } = start('Farmsville');
  const riot = sim.startRiot(false);
  must(riot, 'no riot in Farmsville');
  must(!sim.clockHeld(), 'the clock is held while the crowd gathers');
  sim.policeAt = () => 0;
  const free = riotOut(sim);
  must(free.gathering === 80, 'gathered ' + free.gathering + ' ticks');
  must(free.raging >= 240 && free.raging < 248, 'raged ' + free.raging + ' ticks with no police');
  must(free.held >= free.raging - 1, 'the clock was held ' + free.held + ' ticks');
  must(!sim.clockHeld() && !sim.alarm, 'the clock is held after the riot');
  // the length under the police
  const under = (police) => {
    sim.policeAt = () => police;
    return sim.riotLength(riot);
  };
  must(under(0) === 240 && under(255) === 20 && under(128) === 129, 'the length under police');
  delete sim.policeAt;
  // a police unit beside a riot
  const one = sim.startRiot(false);
  const without = sim.riotLength(one);
  for (let i = 0; i < 80; i++) {
    sim.riotTick();
  }
  must(one.state === 'raging', 'the riot did not rage');
  must(sim.sendSquad(one.x + 1, one.y), 'no police unit was sent');
  const withUnit = sim.riotLength(one);
  must(withUnit < without, 'the unit changed nothing: ' + without + ', ' + withUnit);
  const sent = riotOut(sim);
  must(sent.raging <= withUnit + 8, 'raged ' + sent.raging + ' ticks, ' + withUnit + ' due');
  must(sim.squads.length === 0, 'the police units did not go home');
  // one that broke out by itself comes to nothing once the unrest has passed
  const self = sim.startRiot(true);
  must(self && self.self, 'no riot by itself');
  const passed = riotOut(sim);
  must(passed.raging === 0 && passed.gathering === 80, 'it raged with no unrest');
  console.log(
    '4. a riot: gathers 80 ticks, rages ' + free.raging + ' with no police and ' + sent.raging,
    'with a unit beside it',
  );
}

// ----- 5. police units -----
{
  const { sim } = start('Madrid');
  must(!sim.sendSquad(10, 10), 'a unit was sent with no riot');
  const stations = [...sim.services().stations.keys()].filter((b) => b.fam === 13130).length;
  must(stations > 0, 'Madrid has no police station');
  must(sim.squadsToSend() === stations + 1, 'units: ' + sim.squadsToSend());
  must(sim.startRiot(false), 'no riot in Madrid');
  for (let i = 0; i <= stations + 1; i++) {
    sim.sendSquad(i, 0);
  }
  must(sim.squads.length === stations + 1, sim.squads.length + ' units out');
  must(
    sim.squads[0][0] === 1 && sim.squads[stations][0] === stations + 1,
    'the first did not move',
  );
  console.log('5. police units: ok, ' + (stations + 1) + ' in Madrid');
}

// ----- 6. riots by themselves -----
{
  const off = start('Farmsville').sim;
  off.unrest = () => 100;
  for (let m = 0; m < 400; m++) {
    must(!off.riotMonth(), 'a riot with disasters off');
  }
  const { sim } = start('Farmsville', { disasters: true });
  sim.unrest = () => 54;
  sim.cityAura = () => -128;
  const months = [];
  let most = 0;
  let last = 0;
  for (let m = 1; m <= 3000 && months.length < 6; m++) {
    const started = sim.riotMonth();
    if (started) {
      months.push(m - last);
      last = m;
      most = Math.max(most, sim.riots.length);
      // over before the next
      riotOut(sim);
    }
  }
  must(months.length === 6, 'riots came ' + months.length + ' times in 3000 months');
  must(
    months.every((m) => m >= 174 * 0.8 - 1 && m <= 174 * 1.2 + 1),
    'the waits were ' + months.join(', ') + ' months, not 139 to 209',
  );
  must(most === 3, most + ' riots at once at the lowest aura');
  console.log('6. riots by themselves: waits of ' + months.join(', ') + ' months, 3 at once');
}

// ----- 7. riots and fires together -----
{
  const { sim } = start('Farmsville');
  const riot = sim.startRiot(false);
  sim.policeAt = () => 255;
  for (let i = 0; i < 81; i++) {
    sim.riotTick();
  }
  must(riot.state === 'raging' && sim.clockHeld(), 'the riot does not hold the clock');
  // a fire that outlasts the riot keeps the clock held
  const lots = sim.city.buildings.filter(
    (x) => x.fam >= 3000 && x.fam < 9000 && (x.st & 255) === 1 && sim.flammability(x) >= 60,
  );
  const b = lots.find((x) => x !== riot.building);
  const fire = sim.ignite(b.x, b.y, 2);
  must(fire, 'nothing caught');
  fire.wait = 1e9;
  for (let i = 0; i < 40 && sim.riots.length; i++) {
    sim.riotTick();
    sim.fireTick();
  }
  must(!sim.riots.length && sim.fires.length && sim.clockHeld(), 'the fire lets the clock go');
  // a riot that outlasts the fire keeps it held
  sim.fires.length = 0;
  sim.fireOf.clear();
  sim.alarm = null;
  delete sim.policeAt;
  sim.startRiot(false);
  for (let i = 0; i < 81; i++) {
    sim.riotTick();
  }
  const other = sim.ignite(b.x, b.y, 0);
  must(other, 'nothing caught the second time');
  sim.fires.length = 0;
  sim.fireOf.clear();
  sim.fireTick();
  must(sim.clockHeld(), 'the fire going out let the clock go while a riot rages');
  console.log('7. riots and fires together: ok');
}

// ----- 8. the streets and the picture -----
{
  const { city, editor, sim } = start('Farmsville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const run = (seconds) => {
    let owed = 0;
    for (let i = Math.round(seconds * 10); i > 0; i--) {
      motion.tick(0.1);
      for (owed += 0.1; owed >= FIRE_TICK; owed -= FIRE_TICK) {
        if (sim.riots.length) {
          sim.riotTick();
        }
      }
    }
  };
  run(5);
  sim.policeAt = () => 0;
  const riot = sim.startRiot(false);
  // a post for each police unit
  const scene = new Scene(city, assets, 3, 1, {});
  const before = motion.movers(scene, 0, 0, scene.width, scene.height).length;
  sim.sendSquad(riot.x + 2, riot.y);
  const list = motion.movers(scene, 0, 0, scene.width, scene.height);
  must(list.length === before + 1, list.length - before + ' added for one unit');
  must(
    list.some((m) => m.sprite === motion.crewMark(3, SQUAD_MARK)) && motion.crewMark(3, SQUAD_MARK),
    'no police post',
  );
  const crowds = () => motion.cars.filter((car) => car.crowd && !car.last);
  run(45);
  must(riot.state === 'raging', 'the riot is not raging');
  must(crowds().length === RIOT_CROWDS, crowds().length + ' crowds at the riot');
  const kind = assets.vehicleInfo.get(RIOTERS);
  must(
    crowds().every((car) => car.art === kind.id && car.crowd === riot),
    'a crowd is not the game rioters',
  );
  // four drawings, each a picture of its own
  const art = new Set();
  for (let frame = 0; frame < 4; frame++) {
    art.add(motion.carSprite(kind.id, 3, 0, -1, frame));
  }
  must(art.size === 4 && !art.has(null) && !art.has(undefined), 'the crowd has not four drawings');
  run(20);
  const N = city.N;
  must(
    crowds().every((car) => {
      const x = car.k % N;
      return Math.abs(x - riot.x) <= CROWD_AREA && Math.abs((car.k - x) / N - riot.y) <= CROWD_AREA;
    }),
    'a crowd left the riot square',
  );
  must(
    motion.rescueOn && motion.scenes.length === 1,
    'the emergency vehicles have no riot to go to',
  );
  // police all round: it ends, and the crowds go
  sim.policeAt = () => 255;
  run(60);
  must(!sim.riots.length, 'the riot did not end');
  run(5);
  must(crowds().length === 0, 'crowds are still out');
  must(ALERT_WAIT < 40, 'the streets are the emergency services only after the crowd gathers');
  console.log('8. streets and picture: ok, ' + RIOT_CROWDS + ' crowds at a riot');
}

// ----- 9. what shows and sounds -----
{
  const { city, editor, sim } = start('Farmsville');
  const line = riotDisaster(assets);
  must(line.most === 3 && line.sound === 63, 'the riot line is ' + JSON.stringify(line));
  must(!sim.stormsRunning(), 'something runs with no riot');
  sim.policeAt = () => 0;
  const riot = sim.startRiot(false);
  must(riot && sim.stormsRunning(), 'a riot from the menu does not run with the clock stopped');
  riot.self = true;
  must(!sim.stormsRunning(), 'a riot by itself runs with the clock stopped');
  riot.self = false;
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const scene = new Scene(city, assets, 3, 1, {});
  const smoke = new Set();
  for (let part = 0; part < 3; part++) {
    for (let frame = 0; frame < 32; frame++) {
      smoke.add(motion.smoke(0xfc, 3, part, frame));
    }
  }
  smoke.delete(null);
  const puffs = () =>
    motion.movers(scene, 0, 0, scene.width, scene.height).filter((m) => smoke.has(m.sprite)).length;
  // the city's own chimneys smoke too: what the riot adds is counted against them, time by time
  const times = [];
  for (let t = 0; t < 60; t += 0.5) {
    motion.time = t;
    times.push([t, puffs()]);
  }
  must(!riot.puffs, 'puffs over a riot that only gathers');
  for (let i = 0; i < 81; i++) {
    sim.riotTick();
  }
  must(riot.state === 'raging', 'the riot is not raging');
  let shown = 0;
  for (const [t, chimneys] of times) {
    motion.time = t;
    shown = Math.max(shown, puffs() - chimneys);
  }
  must(riot.puffs && riot.puffs.length === RIOT_PUFFS, 'no puffs planned over the riot');
  must(
    riot.puffs.every(
      (puff) =>
        Math.abs(puff.x - riot.x - 0.5) <= RIOT_PUFF_REACH &&
        Math.abs(puff.y - riot.y - 0.5) <= RIOT_PUFF_REACH,
    ),
    'a puff is too far from the riot',
  );
  must(shown > 0, 'no puff drawn over the raging riot');
  console.log('9. what shows and sounds: ok, ' + shown + ' puffs in sight, sound ' + line.sound);
}
console.log('checkriots: all ok');
