// Exercises the fire engines, the firemen and the emergency in the streets without a browser
// (docs/systems/FIRE-ENGINES-NOTES.md).
//  1. The game's tables.  The fire station names vehicle producer 10, whose one vehicle is the
//     Fire Engine, and people producer 30, whose one person is the fireman; nothing else names
//     either.  The street settings list three emergency vehicles, the same for both sizes of
//     machine, and they are the three vehicles the vehicle table marks: the fire engine, the
//     ambulance and the police car.  There is artwork for all three.
//  2. Ordinary times.  With the simulation running, Craterville's fire stations have their
//     engines out, as many as the rule says, each on a round that begins or ends on the road by
//     a station; they arrive.  Each station has a producer of its firemen, and they walk.  A
//     station without power sends no engine, and a viewer without a simulation sends them from
//     every station.
//  3. An emergency.  In Farmsville a fire is lit: at once everybody runs, at the game's pace and
//     with the game's choice of animation, and nobody stands; the cars drive on.  Fifteen seconds
//     on the cars, buses and trucks are gone and what comes out is emergency vehicles only, of
//     all three kinds, up to a fifth of the cars there were and no more than this project lets
//     gather at the fires (checkcrews.mjs); the trains still run.
//  4. When it is over the people walk again and go on with their scripts, and the ordinary cars
//     come back.
//  5. Nothing of this happens without a simulation, or while nothing burns.
// usage: node checks/checkengines.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { parseIni } from '../src/formats/settings.js';
import { Motion } from '../src/motion/motion.js';
import {
  ALERT_CARS,
  ALERT_KINDS,
  ALERT_WAIT,
  FIRE_ENGINES,
  FLEE_ANIMS,
  FLEE_SPEED,
  MOST_TRUCKS,
  RESCUE_A_FIRE,
  RESCUE_MOST,
  SPEED_UNIT,
  TRUCKS_A_RATE,
} from '../src/motion/rules.js';
import { FIRE_TICK } from '../src/disasters/fire.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const BLD = 0x57e;
const STATION = 13002;
const FIREMEN = 30;
const FIRE_ENGINE = 43;
const FIREMAN = 9;
const start = (word, opts = {}) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7, ...opts });
  sim.survey();
  return { city, editor, sim };
};
// Runs the streets and the fires for a number of seconds, as the page does.
const run = (motion, sim, seconds) => {
  let owed = 0;
  for (let i = Math.round(seconds * 10); i > 0; i--) {
    motion.tick(0.1);
    for (owed += 0.1; sim && owed >= FIRE_TICK; owed -= FIRE_TICK) {
      if (sim.fires.length && sim.fireTick().burnt) {
        sim.survey();
      }
    }
  }
};
// The road vehicles that are out and staying, by the game's type number.
const onTheRoads = (motion) => {
  const kinds = {};
  let count = 0;
  for (const car of motion.cars) {
    if (!car.rail && !car.last) {
      kinds[car.type] = (kinds[car.type] || 0) + 1;
      count++;
    }
  }
  return { kinds, count };
};

// ----- 1. the game's tables -----
{
  const engines = assets.carMakers.get(FIRE_ENGINES);
  const firemen = assets.peopleMakers.get(FIREMEN);
  must(
    engines && engines.list.length === 1 && engines.list[0][0] === FIRE_ENGINE,
    'producer 10 makes the fire engine only: ' + JSON.stringify(engines),
  );
  must(Math.abs(engines.rate - 0.5) < 1e-6, "the producer's rate: " + engines.rate);
  must(
    firemen && firemen.list.length === 1 && firemen.list[0][0] === FIREMAN,
    'producer 30 makes the fireman only: ' + JSON.stringify(firemen),
  );
  must(
    assets.vehicles.get(FIRE_ENGINE) === 11413 && assets.people.get(FIREMAN) === 12029,
    'their pictures',
  );
  const namers = { cars: [], people: [] };
  for (let id = 1; id < 20000; id++) {
    const occupant = assets.occupant(BLD, id);
    const cars = occupant && occupant.get(0x6c);
    const people = occupant && occupant.get(0x6b);
    if (cars && cars[0][2] === FIRE_ENGINES) {
      namers.cars.push(occupant.get(0x65)[0]);
    }
    if (people && people[0][2] === FIREMEN) {
      namers.people.push(occupant.get(0x65)[0]);
    }
  }
  must(
    namers.cars.length === 1 && namers.cars[0] === STATION && namers.people.join() === '13002',
    'only the fire station names them: ' + JSON.stringify(namers),
  );
  const marked = [...assets.vehicleInfo].filter(([, info]) => info.emergency).map(([type]) => type);
  must(
    marked.sort((a, b) => a - b).join() === '28,41,43',
    'the vehicles the vehicle table marks: ' + marked,
  );
  const ini = parseIni(assets.ini.get('sc3strtsimlayer.ini'));
  const lists = ['High', 'Low'].map((size) =>
    [...ini['EmergencyVehiclesFor' + size + 'MemoryMachines'].values()].map(Number).join(),
  );
  must(
    lists[0] === ALERT_KINDS.join() && lists[1] === lists[0],
    "the settings' emergency vehicles: " + lists,
  );
  const town = start('Farmsville');
  const motion = new Motion(town.city, assets, town.editor, town.sim, { seed: 5 });
  const rescuers = motion.rescuers();
  must(
    rescuers.map((r) => r[2]).join() === ALERT_KINDS.join() &&
      rescuers.map((r) => r[0]).join() === '11413,11407,11401',
    'artwork for all three: ' + JSON.stringify(rescuers),
  );
  console.log(
    'the tables: the fire station names producer 10 (the Fire Engine, rate 0.5) and people',
    'producer 30 (the fireman); emergency vehicles ' + lists[0],
  );
}

// ----- 2. ordinary times -----
{
  const { city, editor, sim } = start('Craterville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const stations = city.buildings.filter((b) => b.fam === STATION);
  const fleet = motion.fireFleets[0];
  must(fleet, 'the fire stations are a fleet');
  const working = stations.filter((b) => sim.services().stations.has(b));
  must(
    working.length === stations.length && fleet.sites.length === working.length,
    'one place for each station at work: ' + fleet.sites.length + ' of ' + stations.length,
  );
  const wanted = Math.min(
    MOST_TRUCKS,
    Math.max(1, Math.round(0.5 * working.length * TRUCKS_A_RATE)),
  );
  must(fleet.want === wanted, 'how many engines: ' + fleet.want + ', wanted ' + wanted);
  const homes = new Set(fleet.sites.map((site) => site.at));
  const seen = new Set();
  let most = 0;
  let firemen = 0;
  const before = motion.fared.arrived;
  for (let second = 0; second < 60; second++) {
    run(motion, null, 1);
    let out = 0;
    for (const car of motion.cars) {
      if (car.service === FIRE_ENGINES) {
        out++;
        if (!seen.has(car)) {
          seen.add(car);
          must(car.type === FIRE_ENGINE && car.art === 11413, 'an engine is a fire engine');
          const route = car.route;
          must(
            route && (homes.has(route[0]) || homes.has(route[route.length - 1])),
            'a round begins or ends by a station',
          );
        }
      }
    }
    most = Math.max(most, out);
    firemen += motion.walkers.filter((walker) => walker.type === FIREMAN).length;
  }
  must(most === fleet.want, 'as many engines out as wanted: ' + most + ' of ' + fleet.want);
  must(seen.size > fleet.want, 'engines come home and others go out: ' + seen.size);
  must(motion.fared.arrived > before, 'vehicles arrive');
  // every station has a producer of people, its firemen (motion/people.js); filled alone, a
  // fireman walks out of each
  const crews = [...motion.crowds.values()].filter((crowd) =>
    crowd.choice.list.some(([type]) => type === FIREMAN),
  );
  must(crews.length === stations.length, "the stations' producers: " + crews.length);
  motion.walkers.length = 0;
  for (const crowd of motion.crowds.values()) {
    crowd.out = 0;
  }
  for (const crowd of crews) {
    motion.fillCrowd(crowd, crowd.want);
  }
  const walking = motion.walkers.filter((walker) => walker.type === FIREMAN).length;
  must(walking > 0, 'a fireman walks out of a station');
  // without power a station sends nothing
  sim.lit = () => false;
  sim.svc = null;
  motion.readTrucks();
  must(motion.fireFleets.length === 0, 'no engines from a dark station');
  const bare = new Motion(city, assets, editor, null, { seed: 5 });
  const bareFleet = bare.fireFleets[0];
  must(
    bareFleet && bareFleet.sites.length === stations.length,
    'without a simulation every station sends engines',
  );
  console.log(
    'Craterville: ' + stations.length + ' fire stations keep ' + fleet.want + ' engines out;',
    seen.size + ' drove in a minute; firemen counted ' + firemen + ' times; ' + walking,
    'walk out of the stations filled alone',
  );
}

// ----- 3 and 4. an emergency, and after it -----
{
  const { city, editor, sim } = start('Farmsville', { disasters: true });
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  run(motion, sim, 10);
  must(motion.alert < 0 && !motion.rescueOn, 'no emergency while nothing burns');
  const usual = onTheRoads(motion);
  must(
    !ALERT_KINDS.some((kind) => usual.kinds[kind] > 3) && usual.count > 100,
    'ordinary traffic before: ' + JSON.stringify(usual),
  );
  must(
    motion.walkers.length > 50 && motion.walkers.every((walker) => !walker.flee),
    'people walk before',
  );
  const trains = () => motion.cars.filter((car) => car.rail).length;
  // fires on buildings all over town, so that the emergency lasts
  let lit = 0;
  for (let i = 0; i < city.buildings.length && lit < 40; i += 7) {
    const building = city.buildings[i];
    if (sim.ignite(building.x, building.y, 0)) {
      lit++;
    }
  }
  must(lit >= 20 && sim.alarm, 'fires lit: ' + lit);
  run(motion, sim, 1);
  const fast = [
    (FLEE_SPEED[0] - FLEE_SPEED[1]) / SPEED_UNIT,
    (FLEE_SPEED[0] + FLEE_SPEED[1]) / SPEED_UNIT,
  ];
  const runner = (walker) => {
    const all = assets.anims.get(walker.art);
    const has = (anim) => all && all.has(anim) && all.get(anim).length > 0;
    const anim = FLEE_ANIMS.find(has) || (all && all.keys().next().value) || 1;
    return (
      walker.last ||
      (walker.flee &&
        walker.v >= fast[0] - 1e-9 &&
        walker.v <= fast[1] + 1e-9 &&
        walker.anim === anim &&
        !(walker.stand > 0))
    );
  };
  must(motion.alert >= 0 && !motion.rescueOn, 'the emergency has begun');
  must(motion.walkers.every(runner), 'everybody runs');
  const anims = new Set(motion.walkers.map((walker) => walker.anim));
  must(anims.has(11) && anims.size > 1, 'with the animations the game picks: ' + [...anims]);
  const still = onTheRoads(motion);
  must(
    still.count > usual.count * 0.8 && !ALERT_KINDS.some((kind) => still.kinds[kind] > 3),
    'the cars drive on at first: ' + JSON.stringify(still),
  );
  run(motion, sim, ALERT_WAIT - 2);
  must(!motion.rescueOn, 'not yet at ' + motion.alert.toFixed(1) + ' seconds');
  const railBefore = trains();
  run(motion, sim, 1.5);
  must(sim.alarm && motion.rescueOn, 'the emergency vehicles have the streets');
  const only = (list) => Object.keys(list.kinds).every((kind) => ALERT_KINDS.includes(+kind));
  must(only(onTheRoads(motion)), 'every vehicle that stays is an emergency vehicle');
  must(trains() >= railBefore - 2, 'the trains run on');
  run(motion, sim, 30);
  const rescue = onTheRoads(motion);
  const fifth = Math.ceil(motion.wantCars * ALERT_CARS);
  must(sim.alarm && only(rescue), 'emergency vehicles only: ' + JSON.stringify(rescue));
  // each kind is as likely as another, and they are a dozen at the most: all three are there
  must(
    ALERT_KINDS.every((kind) => rescue.kinds[kind] >= 1),
    'all three kinds: ' + JSON.stringify(rescue.kinds),
  );
  // a fifth of the cars in the game; here no more than a dozen, and two for each road with a
  // fire by it (crews.js).  A fire crew's own engine is counted apart.
  const most = Math.min(fifth, RESCUE_MOST, RESCUE_A_FIRE * (motion.scenes.length || Infinity));
  const crewEngines = motion.cars.filter((car) => car.crew && !car.last).length;
  must(
    rescue.count - crewEngines <= most + 2 && rescue.count - crewEngines >= most * 0.7,
    'emergency vehicles: ' + rescue.count + ', at the most ' + most + ' of ' + motion.wantCars,
  );
  must(!motion.cars.some((car) => (car.truck || car.service) && !car.last), 'no trucks among them');
  must(motion.walkers.every(runner), 'everybody still runs');
  // the fires are put out
  sim.fires.length = 0;
  sim.fireOf.clear();
  sim.crews.length = 0;
  sim.alarm = null;
  run(motion, sim, 1);
  must(motion.alert < 0 && !motion.rescueOn, 'the emergency is over');
  must(
    motion.walkers.every((walker) => !walker.flee && walker.v < fast[0]),
    'everybody walks again',
  );
  run(motion, sim, 40);
  const after = onTheRoads(motion);
  const ordinary =
    after.count - ALERT_KINDS.reduce((sum, kind) => sum + (after.kinds[kind] || 0), 0);
  // (the producer stops at one more than there should be; the buses and the trucks are counted
  // apart)
  const produced = motion.cars.filter((car) => car.prod && !car.last).length;
  must(
    ordinary > usual.count * 0.5 && produced <= motion.wantCars + 1,
    'the ordinary cars are back: ' + ordinary + ' of ' + after.count,
  );
  must(
    motion.walkers.some((walker) => walker.stand > 0) &&
      motion.walkers.some((walker) => walker.anim !== 1),
    'people stand and do things again',
  );
  console.log(
    'Farmsville on fire: everybody ran; after ' + ALERT_WAIT + ' seconds ' + rescue.count,
    'emergency vehicles ' + JSON.stringify(rescue.kinds) + ' for ' + usual.count + ' cars; then',
    ordinary + ' ordinary cars were back',
  );
}

// ----- 5. without a simulation -----
{
  const { city, editor } = start('Farmsville');
  const motion = new Motion(city, assets, editor, null, { seed: 5 });
  run(motion, null, 20);
  must(motion.alert < 0 && !motion.rescueOn, 'no emergency without a simulation');
  must(!motion.walkers.some((walker) => walker.flee), 'nobody runs');
  console.log('without a simulation: no emergency');
}
console.log('fire engines, firemen and the emergency: all checks passed');
