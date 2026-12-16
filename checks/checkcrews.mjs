// Exercises the fire crews in the streets without a browser (docs/systems/FIRE-ENGINES-NOTES.md).
//  1. The way to a place.  A way found over the lanes goes from tile to neighbouring tile, on
//     roads only, and ends where it was asked to.
//  2. The crews change nothing in the rules.  The same fires, lit in the same city with the same
//     seed, burn the same with the streets running and with no streets at all.
//  3. A fire unit, outside all cover.  Its two firemen are at the post at once, walk to what
//     burns within the unit's reach and play water on it from beside its wall; an engine drives
//     to the road by the post and stops.  A unit sent where nothing burns within its reach has
//     its firemen stand by the post.  When the fire is out the firemen are gone and the engine
//     drives off.
//  4. A fire station.  A fire inside a station's cover is answered with nobody sending anything:
//     no engine drives its round any more, one drives from the station to the road by the fire
//     and stops, and the firemen get out and play water on it.  When another fire burns further
//     off and the first is out, they drive on to it.
//  5. The emergency vehicles.  Fifteen seconds into the emergency every one of them is bound for
//     a road with a fire by it, no more than six for each such road and forty in all; they stop
//     there, and a crew's engine is not held up by them.  When the fires are out they go.
//  6. The picture.  At zoom 4/5 and 5/5 the firemen are drawn and the water with its spray; from
//     further out the water only.
// usage: node checks/checkcrews.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import {
  ALERT_WAIT,
  CREW_MEN,
  CREW_ROAD,
  CREW_STAND,
  RESCUE_A_FIRE,
  RESCUE_MOST,
  WATER_DROPS,
} from '../src/motion/rules.js';
import { Scene } from '../src/render/scene.js';
import { FIRE_TICK } from '../src/disasters/fire.js';
import { OCCUPIED } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const FIRE_ENGINE = 43;
const FIREMAN = 12029;
const start = (word, opts = {}) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7, ...opts });
  sim.survey();
  return { city, editor, sim };
};
// Runs the streets for a number of seconds, and the fires with them unless they are held.
const run = (motion, sim, seconds, held) => {
  let owed = 0;
  for (let i = Math.round(seconds * 10); i > 0; i--) {
    if (motion) {
      motion.tick(0.1);
    }
    for (owed += 0.1; owed >= FIRE_TICK; owed -= FIRE_TICK) {
      if (!held && sim.fires.length && sim.fireTick().burnt) {
        sim.survey();
      }
    }
  }
};
// Lights a building so that it burns on and on, for as long as the check needs it.
const light = (sim, building) => {
  const fire = sim.ignite(building.x, building.y, 2);
  must(fire, 'nothing caught at ' + building.x + ', ' + building.y);
  fire.wait = 1e9;
  return fire;
};
// Puts every fire out, as the last step of the fires would.
const putOut = (sim) => {
  sim.fires.length = 0;
  sim.fireOf.clear();
  sim.crews.length = 0;
  sim.alarm = null;
};
// How far a point is from a thing's footprint, in tiles.
const apart = (x, y, thing) => {
  const dx = x < thing.x ? thing.x - x : Math.max(0, x - (thing.x + (thing.w || 1)));
  const dy = y < thing.y ? thing.y - y : Math.max(0, y - (thing.y + (thing.d || 1)));
  return Math.hypot(dx, dy);
};
// The buildings of a city that burn readily and have a road beside them.
const lots = (city, sim, motion) =>
  city.buildings.filter(
    (building) =>
      (building.st & 255) === OCCUPIED &&
      sim.flammability(building) >= 60 &&
      motion.roadNear(building, motion.carNet, 2) >= 0,
  );
// The fire stations' cover at a building.
const coverAt = (city, sim, building) => sim.services().fire[building.y * city.N + building.x];

// ----- 1. the way to a place -----
{
  const { city, editor, sim } = start('Farmsville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const N = city.N;
  const roads = [];
  for (let k = 0; k < N * N; k++) {
    if (motion.carNet[k]) {
      roads.push(k);
    }
  }
  let found = 0;
  let longest = 0;
  for (let i = 0; i < 60; i++) {
    const to = roads[(i * 7919) % roads.length];
    const from = roads[(i * 104729 + 13) % roads.length];
    const field = motion.fieldTo([to]);
    const tiles = motion.routeBy(field, from);
    if (!tiles) {
      continue;
    }
    found++;
    longest = Math.max(longest, tiles.length);
    must(tiles[0] === from && tiles[tiles.length - 1] === to, 'a way from ' + from + ' to ' + to);
    for (let j = 1; j < tiles.length; j++) {
      const step =
        Math.abs((tiles[j] % N) - (tiles[j - 1] % N)) +
        Math.abs(Math.floor(tiles[j] / N) - Math.floor(tiles[j - 1] / N));
      must(step === 1 && motion.carNet[tiles[j]], 'a way that leaves the road at ' + tiles[j]);
    }
  }
  must(found >= 40, 'ways found for ' + found + ' of 60 pairs of road tiles');
  // a way to the nearest of several places ends on one of them
  const places = [roads[10], roads[roads.length >> 1], roads[roads.length - 10]];
  const field = motion.fieldTo(places);
  const tiles = motion.routeBy(field, roads[roads.length >> 2]);
  must(tiles && places.includes(tiles[tiles.length - 1]), 'a way to the nearest of three places');
  console.log(
    'the way to a place: ' + found + ' of 60 pairs of road tiles joined, the longest way',
    longest + ' tiles',
  );
}

// ----- 2. nothing changes in the rules -----
{
  const burn = (streets) => {
    const { city, editor, sim } = start('Farmsville');
    const motion = streets ? new Motion(city, assets, editor, sim, { seed: 5 }) : null;
    const first = city.buildings.find((building) => sim.flammability(building) >= 60);
    sim.ignite(first.x, first.y, 2);
    const log = [];
    for (let i = 0; i < 12; i++) {
      if (i === 2 && sim.fires.length) {
        sim.dispatch(sim.fires[0].x + 1, sim.fires[0].y);
      }
      run(motion, sim, 10);
      log.push(sim.fires.length + ':' + sim.burntDown.buildings + ':' + sim.burntDown.trees);
    }
    return log.join(' ');
  };
  const bare = burn(false);
  const withStreets = burn(true);
  must(bare === withStreets, 'the fire burns otherwise with crews: ' + bare + ' | ' + withStreets);
  console.log('the same fire with and without the streets: ' + bare);
}

// ----- 3. a fire unit, outside all cover -----
{
  const { city, editor, sim } = start('Farmsville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const reach = sim.fireSettings.unit.radius;
  const open = lots(city, sim, motion).filter((building) => coverAt(city, sim, building) === 0);
  must(open.length > 20, 'buildings outside all cover: ' + open.length);
  const building = open[Math.floor(open.length / 2)];
  const fire = light(sim, building);
  run(motion, sim, 2, true);
  must(motion.crewsOut.length === 0, 'a crew with no unit sent and no station near');
  const post = [building.x + (building.w || 1) + 1, building.y];
  must(sim.dispatch(post[0], post[1]), 'no unit went');
  run(motion, sim, 0.2, true);
  const crew = motion.crewsOut[0];
  must(
    motion.crewsOut.length === 1 && crew.unit === sim.crews[0] && crew.there,
    'a crew for the unit, at once',
  );
  must(
    crew.men.length === CREW_MEN && crew.men.every((man) => man.art === FIREMAN),
    'its firemen: ' + crew.men.length,
  );
  must(
    crew.men.every((man) => Math.hypot(man.x - post[0] - 0.5, man.y - post[1] - 0.5) < 0.5),
    'they start at the post',
  );
  run(motion, sim, 8, true);
  must(
    crew.men.every((man) => man.to === fire && man.spray && !man.walks),
    'they play water on the fire',
  );
  for (const man of crew.men) {
    const off = apart(man.x, man.y, fire);
    must(off > CREW_STAND - 0.3 && off < CREW_STAND + 0.6, 'a fireman ' + off + ' off the wall');
  }
  run(motion, sim, 25, true);
  const engine = crew.engine;
  must(engine && engine.parked && engine.type === FIRE_ENGINE, 'the engine has not come');
  const at = motion.where(engine, {});
  must(
    Math.hypot(at.x - post[0], at.y - post[1]) <= CREW_ROAD + 2,
    'the engine stands ' + Math.hypot(at.x - post[0], at.y - post[1]) + ' tiles from the post',
  );
  must(
    sim.protection(fire.x, fire.y) === sim.fireSettings.unit.effect,
    'the protection is the unit',
  );
  // a second unit, where nothing burns within its reach
  must(sim.unitsToSend() === 2, 'Farmsville has two units');
  sim.dispatch(post[0] + reach + 6, post[1]);
  run(motion, sim, 6, true);
  const idle = motion.crewsOut.find((one) => one.unit === sim.crews[1]);
  must(
    idle && idle.men.length === CREW_MEN && idle.men.every((man) => !man.to && !man.spray),
    'a unit out of reach fights nothing',
  );
  must(
    idle.men.every((man) => Math.hypot(man.x - idle.x, man.y - idle.y) < 1),
    'its firemen stand by the post',
  );
  // out
  putOut(sim);
  run(motion, sim, 2, true);
  must(motion.crewsOut.length === 0, 'crews after the fire: ' + motion.crewsOut.length);
  must(!engine.halt && !engine.parked, 'the engine still stands');
  run(motion, sim, 40, true);
  must(!motion.cars.includes(engine), 'the engine did not drive off');
  console.log(
    'a fire unit: ' + CREW_MEN + ' firemen at the post at once and at the fire in 8 seconds,',
    'the engine by the post; out of reach they stand; gone when the fire is out',
  );
}

// ----- 4. a fire station -----
{
  const { city, editor, sim } = start('Farmsville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  run(motion, sim, 5, true);
  must(
    motion.cars.some((car) => car.service && !car.last),
    'no engine on its round in ordinary times',
  );
  const covered = lots(city, sim, motion).filter((building) => coverAt(city, sim, building) > 100);
  must(covered.length > 10, 'buildings well inside the cover: ' + covered.length);
  const station = motion.fireHomes()[0].station;
  const near = covered[0];
  const fire = light(sim, near);
  run(motion, sim, 1, true);
  const crew = motion.crewsOut[0];
  must(motion.crewsOut.length === 1 && crew.station === station, 'the station answers');
  must(crew.fire === fire && !crew.there && crew.men.length === 0, 'nobody is out before it');
  must(
    !motion.cars.some((car) => car.service && !car.last),
    'an engine drives its round while something burns',
  );
  must(crew.engine && !crew.engine.parked && crew.engine.route, 'an engine is on its way');
  let took = 1;
  while (!crew.there && took < 40) {
    run(motion, sim, 1, true);
    took++;
  }
  must(crew.there && crew.engine.parked, 'the engine did not arrive in 40 seconds');
  const at = motion.where(crew.engine, {});
  must(apart(at.x, at.y, fire) <= CREW_ROAD + 1.5, 'it stopped far from the fire');
  must(crew.men.length === CREW_MEN, 'the firemen got out: ' + crew.men.length);
  run(motion, sim, 12, true);
  must(
    crew.men.every((man) => man.to === fire && man.spray),
    'they play water on it',
  );
  // another fire further off; the first goes out
  const next = covered.find(
    (building) => apart(building.x, building.y, near) > 10 && building !== near,
  );
  must(next, 'no second building inside the cover');
  const second = light(sim, next);
  run(motion, sim, 2, true);
  must(crew.fire === fire && crew.there, 'the crew left a fire that burns');
  sim.fires.splice(sim.fires.indexOf(fire), 1);
  sim.fireOf.delete(fire.key);
  run(motion, sim, 2, true);
  must(crew.fire === second && !crew.there, 'the crew does not drive on');
  must(!crew.engine.parked, 'the engine does not drive on');
  let more = 0;
  while (!crew.there && more < 60) {
    run(motion, sim, 1, true);
    more++;
  }
  must(crew.there && crew.men.length >= CREW_MEN, 'they did not reach the second fire');
  run(motion, sim, 12, true);
  must(
    crew.men.every((man) => man.to === second && man.spray),
    'they do not fight the second fire',
  );
  putOut(sim);
  run(motion, sim, 30, true);
  must(motion.crewsOut.length === 0, 'the crew stays out');
  must(
    motion.cars.some((car) => car.service && !car.last),
    'no engine on its round again',
  );
  console.log(
    'a fire station: its engine reached a fire in its cover in ' + took + ' seconds, the',
    'firemen fought it, and drove on to the next in ' + more,
  );
}

// ----- 5. the emergency vehicles -----
{
  const { city, editor, sim } = start('Farmsville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  run(motion, sim, 5, true);
  const all = lots(city, sim, motion);
  const first = light(sim, all[Math.floor(all.length / 3)]);
  run(motion, sim, ALERT_WAIT + 1, true);
  must(motion.rescueOn && motion.scenes.length === 1, 'one road with a fire by it');
  const bound = () => motion.cars.filter((car) => car.rescue && !car.last);
  run(motion, sim, 10, true);
  must(bound().length === RESCUE_A_FIRE, bound().length + ' emergency vehicles for one fire');
  must(
    bound().every((car) => car.halt && car.route[car.route.length - 1] === motion.scenes[0]),
    'every one is bound for the fire',
  );
  run(motion, sim, 30, true);
  // they stand by the fire, one behind another
  const scene = motion.scenes[0];
  const N = city.N;
  const place = (car) => {
    const at = motion.where(car, {});
    return [at.x, at.y];
  };
  const was = bound().map(place);
  run(motion, sim, 3, true);
  const waiting = bound().filter((car, i) => {
    const [x, y] = place(car);
    const off = Math.hypot(x - (scene % N) - 0.5, y - Math.floor(scene / N) - 0.5);
    return off < 8 && Math.hypot(x - was[i][0], y - was[i][1]) < 0.01;
  });
  must(
    waiting.length >= RESCUE_A_FIRE - 1 && waiting.some((car) => car.parked),
    waiting.length + ' of ' + RESCUE_A_FIRE + ' wait by the fire',
  );
  // many fires: a dozen at the most
  let lit = 1;
  for (let i = 0; i < all.length && lit < 30; i += 9) {
    if (sim.ignite(all[i].x, all[i].y, 2)) {
      sim.fires[sim.fires.length - 1].wait = 1e9;
      lit++;
    }
  }
  run(motion, sim, 20, true);
  must(motion.scenes.length > 7, 'roads with fires: ' + motion.scenes.length);
  const most = Math.min(RESCUE_MOST, RESCUE_A_FIRE * motion.scenes.length);
  must(
    bound().length <= most && bound().length >= most - 3,
    bound().length + ' emergency vehicles for ' + lit + ' fires, ' + most + ' at the most',
  );
  must(sim.fireOf.get(first.key) === first, 'the first fire went out');
  const roads = motion.scenes.length;
  putOut(sim);
  run(motion, sim, 1, true);
  must(
    bound().every((car) => !car.halt && !car.parked),
    'they wait on',
  );
  run(motion, sim, 40, true);
  must(bound().length === 0, bound().length + ' emergency vehicles are still out');
  console.log(
    'the emergency vehicles: ' + RESCUE_A_FIRE + ' gathered at one fire, ' + most + ' at ' + lit,
    'fires on ' + roads + ' roads; gone when the fires were out',
  );
}

// ----- 6. the picture -----
{
  const { city, editor, sim } = start('Farmsville');
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const open = lots(city, sim, motion).filter((building) => coverAt(city, sim, building) === 0);
  const building = open[Math.floor(open.length / 2)];
  const fire = light(sim, building);
  sim.dispatch(building.x + (building.w || 1) + 1, building.y);
  run(motion, sim, 10, true);
  const counts = [];
  for (const zoom of [4, 3, 2, 1]) {
    const scene = new Scene(city, assets, zoom, 0);
    const [sx, sy] = scene.tileToScreen(fire.x, fire.y);
    const list = motion.movers(scene, sx - 600, sy - 600, sx + 600, sy + 600);
    const drop = motion.drop(zoom);
    const drops = list.filter((mover) => mover.sprite === drop).length;
    const table = motion.table(FIREMAN);
    const men = list.filter((mover) => table.art.includes(mover.sprite)).length;
    const bursts = list.filter((mover) =>
      (motion.art.get('y' + zoom) || []).includes(mover.sprite),
    ).length;
    counts.push(zoom + 1 + '/5: ' + men + ' firemen, ' + drops + ' drops, ' + bursts + ' bursts');
    must(drops === CREW_MEN * WATER_DROPS, 'drops at zoom ' + zoom + ': ' + drops);
    must(bursts === CREW_MEN, 'bursts of spray at zoom ' + zoom + ': ' + bursts);
    must(men === (zoom >= 3 ? CREW_MEN : 0), 'firemen at zoom ' + zoom + ': ' + men);
  }
  console.log('the picture: ' + counts.join('; '));
}
console.log('fire crews: all checks passed');
