// Checks the street life the game's own street code (STRTSIM.DLL) makes, without a browser
// (docs/systems/STREET-LIFE-NOTES.md):
//  1. The tables.  TRNPROD.IXF's railway list has four trains, each a locomotive and four groups
//     of cars, and the subway's 60 to 120 seconds, its locomotive and one kind of car in the third
//     group; PPLPROD.IXF's hobos (50) are two kinds at a rate of 0.3 within 2 tiles, and the
//     general record (1) is in spans of the year.
//  2. Trains.  In Craterville and Madrid a producer stands on every end of the railway and every
//     end of a window of the subway, and nowhere else.  Over three minutes every producer waits
//     between the least and the most of its list; every train is made up as the list says; its
//     cars take the ways its locomotive took; trains go at the ends; further out than cars are
//     drawn there are none.
//  3. Nothing gives way: a vehicle held up behind one that stands goes after 40 seconds, not
//     before.
//  4. Boats.  Farmsville's open water is found by the game's rule; boats come out only where a
//     marina is within 30 tiles, never more than 20, of the salt-water list on salt water, and
//     stay on open water; with no marina, none.
//  5. People.  In Berlin every producer belongs to a building that names one; nobody is of no
//     producer, or of a kind its choice does not list; none has more out than it wants; never more
//     than 400; filling as many as a producer has road tiles puts one on each; the hobos'
//     producer keeps 0 or 1 out, 1 three times in ten; the hobos walk by the litter; further out
//     than people are drawn there are none.
//  6. The general people (the street layer's own producer of record 1): Halloween's costumes in
//     October only, Santa in December only, three people within 8 tiles of the middle of the part
//     looked at, following it as it moves; in Great Britain the record's own section, all year.
// usage: node checks/checkstreetlife.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import { GENERAL_PEOPLE } from '../src/motion/people.js';
import {
  BOATS_MOST,
  BOAT_GRID,
  BOAT_MAKERS,
  BOAT_MARINA,
  IN_TUBE,
  MOST_PEOPLE,
  ON_RAILS,
  RAIL_END,
  STUCK_GONE,
  SUBWAY_END,
} from '../src/motion/rules.js';
import { Scene } from '../src/render/scene.js';
import { loadAssets } from './render-node.mjs';
import { must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const start = (name, opts = {}) => {
  const city = new City(new Uint8Array(fs.readFileSync(path.join(root, 'Cities', name))));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const motion = new Motion(city, assets, editor, null, { seed: 5, ...opts });
  return { city, editor, motion, N: city.N };
};
const out = {};

// ----- 1. the tables -----
{
  const rail = assets.trainMakers.get(1);
  const tube = assets.trainMakers.get(2);
  must(
    rail.every.join() === '30,90' &&
      rail.trains.length === 4 &&
      rail.trains.every((t) => t.engine === 59 && t.groups.length === 4) &&
      JSON.stringify(rail.trains[0].groups) === '[[60],[63,64],[67,90],[87]]',
    "the railway's trains: " + JSON.stringify(rail),
  );
  must(
    tube.every.join() === '60,120' &&
      tube.trains.length === 1 &&
      tube.trains[0].engine === 89 &&
      JSON.stringify(tube.trains[0].groups) === '[[],[92],[92],[]]',
    "the subway's trains: " + JSON.stringify(tube),
  );
  const hobos = assets.peopleMakers.get(50);
  must(
    !hobos.dated &&
      hobos.subs.length === 1 &&
      Math.abs(hobos.subs[0].rate - 0.3) < 1e-6 &&
      hobos.subs[0].reach === 2 &&
      hobos.subs[0].list.map((e) => e[0]).join() === '36,37',
    "the hobos' producer: " + JSON.stringify(hobos),
  );
  const general = assets.peopleMakers.get(1);
  must(
    general.dated &&
      general.subs.map((s) => s.span.join('.')).join() ===
        '1.1.9.30,10.1.10.31,11.1.11.30,12.1.12.31',
    'the general producer, by the year: ' + JSON.stringify(general.subs.map((s) => s.span)),
  );
  out.tables = { trains: rail.trains.length, hobos: '0.3 in 2' };
}

// ----- 2. trains -----
out.trains = {};
for (const name of ['Craterville.sc3', 'Madrid, Spain.sc3']) {
  const { city, editor, motion, N } = start(name);
  // where the producers should be
  const want = new Set();
  for (const t of city.nets[0]) {
    const piece = editor.pieceAt(t.x, t.y);
    if (piece && motion.netKind(piece.id) === RAIL_END) {
      want.add(ON_RAILS * N * N + t.y * N + t.x);
    }
  }
  for (const t of city.nets[2]) {
    if (motion.netKind(t.id) === SUBWAY_END) {
      want.add(IN_TUBE * N * N + t.y * N + t.x);
    }
  }
  const ends = motion.trainEnds;
  must(
    ends.length === want.size && ends.every((e) => want.has(e.key)) && ends.length > 10,
    name + ': the producers: ' + ends.length + ' for ' + want.size,
  );
  must(
    ends.every((e) => e.delay >= 0 && e.delay <= motion.trainEvery(e.rail)[1]),
    name + ': a first wait longer than the most',
  );
  // three minutes
  const delays = [];
  const seen = new WeakMap();
  const made = new Set();
  let followed = 0;
  let gone = 0;
  for (let i = 0; i < 30 * 180; i++) {
    const before = new Map(ends.map((e) => [e, e.wait]));
    motion.tick(1 / 30);
    for (const e of ends) {
      if (e.wait < before.get(e)) {
        delays.push([e.rail, e.delay]);
      }
    }
    for (const car of motion.cars) {
      if (!car.train) {
        continue;
      }
      const train = car.train;
      if (!seen.has(train)) {
        seen.set(train, new Set());
        made.add(train);
      }
      const key = motion.laneKey(car.k, car.w, car.rail);
      if (car.engine) {
        seen.get(train).add(key);
      } else if (!car.hop && seen.get(train).size) {
        must(
          seen.get(train).has(key),
          name + ': a car of a train is on a way its locomotive did not take',
        );
        followed++;
      }
      if (car.last && car.fade <= 0.05) {
        gone++;
      }
      must(motion.netsFor(car.rail)[car.k] === car.g, name + ': a unit off its lanes');
    }
  }
  must(delays.length > 20, name + ': too few trains sent: ' + delays.length);
  must(
    delays.every(([rail, d]) => {
      const [least, most] = motion.trainEvery(rail);
      return d >= least && d <= most;
    }),
    name + ': a wait outside the least and the most',
  );
  // make-up: the locomotive, one of the first group, one to four of the third, one to five of the
  // second, one of the fourth (the subway's: one to four of the third)
  for (const train of made) {
    const units = train.units;
    const most = train.rail === IN_TUBE ? 5 : 12;
    const least = train.rail === IN_TUBE ? 2 : 3;
    must(
      units.length >= least && units.length <= most,
      name + ': a train of ' + units.length + ' units',
    );
  }
  must(followed > 100 && gone > 0, name + ': trains did not run their ways and go: ' + gone);
  // further out than cars are drawn there is no train
  const far = new Scene(city, assets, 1, 0, {});
  motion.lookAt(far, 0, 0, 800, 600);
  must(!motion.cars.some((car) => car.train) && !motion.trains.length, name + ': trains far out');
  out.trains[name] = {
    ends: ends.length,
    sent: delays.length,
    trains: made.size,
    unitsFollowed: followed,
  };
}

// ----- 3. nothing gives way -----
{
  const { motion } = start('Farmsville.sc3', { mostCars: 0 });
  motion.cars = motion.cars.filter((car) => !car.prod);
  motion.wantCars = 0;
  const k = motion.carNet.findIndex((g, i) => g && motion.road[i]);
  const g = motion.carNet[k];
  const w = g.all.reduce((a, b) => (b.len > a.len ? b : a));
  const put = (s) => {
    const car = motion.putOn([k], 0, { k, g, w }, 1, s);
    car.route = null;
    car.life = 1000;
    car.fade = 1;
    car.nx = motion.carNext(k, g, w, car);
    motion.cars.push(car);
    return car;
  };
  const front = put(w.len * 0.9);
  front.parked = true;
  const behind = put(w.len * 0.9 - 0.12);
  const before = motion.stuck;
  for (let i = 0; i < (STUCK_GONE - 1) * 10; i++) {
    motion.tick(0.1);
  }
  must(!behind.last && behind.held > STUCK_GONE - 2, 'held up: taken off too soon');
  for (let i = 0; i < 30; i++) {
    motion.tick(0.1);
  }
  must(
    (behind.last || !motion.cars.includes(behind)) && motion.stuck === before + 1,
    'a vehicle held up 40 seconds is not taken off',
  );
  out.stuck = STUCK_GONE;
}

// ----- 4. boats -----
{
  const { city, motion, N } = start('Farmsville.sc3');
  const spots = motion.boatSpots;
  must(spots.length > 0 && motion.marinas.length > 0, 'Farmsville: no open water or no marina');
  for (const k of spots) {
    const x = k % N;
    const y = (k - x) / N;
    must(
      x % BOAT_GRID === BOAT_GRID / 2 && y % BOAT_GRID === BOAT_GRID / 2 && motion.boatWater(x, y),
      'a point of open water off the lattice or on land',
    );
  }
  const salt = new Set(
    assets.carMakers.get(BOAT_MAKERS[0]).list.map((e) => assets.vehicles.get(e[0])),
  );
  const fresh = new Set(
    assets.carMakers.get(BOAT_MAKERS[1]).list.map((e) => assets.vehicles.get(e[0])),
  );
  let most = 0;
  let corners = 0;
  const boats = new Set();
  for (let i = 0; i < 30 * 120; i++) {
    motion.tick(1 / 30);
    most = Math.max(most, motion.boats.length);
    for (const boat of motion.boats) {
      if (!boats.has(boat)) {
        boats.add(boat);
        const x = Math.floor(boat.x);
        const y = Math.floor(boat.y);
        must(
          motion.marinas.some(
            ([mx, my]) => (mx - x) ** 2 + (my - y) ** 2 <= BOAT_MARINA * BOAT_MARINA,
          ),
          'a boat out with no marina near',
        );
        const isSalt = city.pollutionWord(x >> 1, y >> 1) & 0x40000000;
        must((isSalt ? salt : fresh).has(boat.art), 'a boat of the wrong water');
      }
      // (it looks ahead one and two tiles along its heading as it comes on to a tile, as the
      // game's does, so going across the corner of a tile it may cut that corner: the tile it is
      // on is water, or the tile it last looked from)
      if (!boat.last) {
        const a = (boat.h * 2 * Math.PI) / 32;
        const bx = Math.floor(boat.x - Math.cos(a) * 0.71);
        const by = Math.floor(boat.y - Math.sin(a) * 0.71);
        must(
          motion.boatWater(Math.floor(boat.x), Math.floor(boat.y)) || motion.boatWater(bx, by),
          'a boat off open water at ' + boat.x.toFixed(2) + ',' + boat.y.toFixed(2),
        );
        if (!motion.boatWater(Math.floor(boat.x), Math.floor(boat.y))) {
          corners++;
        }
      }
    }
  }
  must(boats.size >= 3 && most <= BOATS_MOST, 'Farmsville boats: ' + boats.size + ', ' + most);
  // with no marina, no new boat
  const { motion: none } = start('Farmsville.sc3');
  none.marinas = [];
  for (let i = 0; i < 30 * 20; i++) {
    none.boatSurvey = () => {};
    none.tick(1 / 30);
  }
  must(!none.boats.length, 'a boat with no marina');
  out.boats = { spots: spots.length, sailed: boats.size, most, cornersCut: corners };
}

// ----- 5. people -----
{
  const { city, motion, N } = start('Berlin, Germany.sc3');
  for (let i = 0; i < 30 * 30; i++) {
    motion.tick(1 / 30);
  }
  const crowds = [...motion.crowds.values()];
  must(crowds.length > 1000, 'Berlin: too few producers of people: ' + crowds.length);
  for (const crowd of crowds) {
    if (crowd.key === 'general') {
      continue;
    }
    const occupant = assets.occupant(crowd.building.typ, crowd.building.id);
    must(occupant && occupant.get(0x6b), 'a producer for a building that names none');
    must(crowd.out <= crowd.want, 'a producer with more out than it wants');
  }
  must(motion.crowds.has('general'), 'Berlin: no general producer');
  must(motion.walkers.length <= MOST_PEOPLE && motion.walkers.length > 300, 'Berlin: people');
  for (const walker of motion.walkers) {
    const crowd = walker.home;
    must(crowd && motion.crowds.get(crowd.key) === crowd, 'a person of no producer');
    must(
      crowd.choice.list.some(([type]) => type === walker.type),
      'a person its producer does not list',
    );
  }
  // spread over the road tiles: as many as there are tiles, one on each
  motion.walkers.length = 0;
  const wide = crowds.find((c) => c.roads.length >= 5);
  motion.fillCrowd(wide, wide.roads.length);
  must(
    motion.walkers.length === wide.roads.length &&
      new Set(motion.walkers.map((w) => w.k)).size === wide.roads.length,
    'a fill of as many as the road tiles is not one a tile',
  );
  // the hobos: 0 or 1 out, 1 three times in ten
  const hobos = assets.peopleMakers.get(50);
  const pile = city.buildings.find((b) => {
    const pm = assets.occupant(b.typ, b.id).get(0x6b);
    return pm && pm[0][2] === 50;
  });
  must(pile, 'Berlin: no building names the hobos');
  let ones = 0;
  const rect = { x0: 0, y0: 0, x1: N - 1, y1: N - 1 };
  for (let i = 0; i < 4000; i++) {
    const crowd = motion.newCrowd(pile, hobos, rect, 'x');
    must(crowd.want === 0 || crowd.want === 1, 'hobos: ' + crowd.want);
    ones += crowd.want;
  }
  must(Math.abs(ones / 4000 - 0.3) < 0.03, 'hobos out three times in ten: ' + ones / 4000);
  // further out than people are drawn there are none
  const far = new Scene(city, assets, 2, 0, {});
  motion.lookAt(far, 0, 0, 800, 600);
  must(!motion.walkers.length && !motion.crowds.size, 'people further out than drawn');
  out.people = { producers: crowds.length, hobosOut: +(ones / 4000).toFixed(2) };
}

// ----- 6. the general people -----
{
  const { motion, N } = start('Berlin, Germany.sc3');
  const general = assets.peopleMakers.get(GENERAL_PEOPLE);
  const seen = {};
  // (no simulation here: a date is all the producer asks of it)
  for (const [m, d] of [
    [1, 1],
    [9, 30],
    [10, 1],
    [10, 31],
    [11, 1],
    [12, 24],
  ]) {
    motion.sim = { date: { m, d }, ready: false };
    const choice = motion.makerChoice(general);
    seen[m + '/' + d] = choice.list.map(([t]) => t);
    must(choice.rate === 3 && choice.reach === 8, 'the general choice: ' + JSON.stringify(choice));
  }
  const has = (day, type) => seen[day].includes(type);
  must(
    !has('9/30', 52) && has('10/1', 52) && has('10/31', 56) && !has('11/1', 52),
    "Halloween's costumes are out in October only: " + JSON.stringify(seen),
  );
  must(
    has('12/24', 57) && !has('11/1', 57) && !has('1/1', 57),
    'Santa is out in December only: ' + JSON.stringify(seen),
  );
  // the producer stands in the middle of the part looked at, its road tiles within 8 of it there
  motion.sim = { date: { m: 12, d: 24 }, ready: false };
  motion.peopleSurvey();
  let crowd = motion.crowds.get('general');
  const rect = motion.peopleRect();
  must(
    crowd &&
      crowd.building.x === (rect.x0 + rect.x1) >> 1 &&
      crowd.building.y === (rect.y0 + rect.y1) >> 1 &&
      crowd.want === 3 &&
      crowd.roads.every(
        (k) =>
          Math.abs((k % N) - crowd.building.x) <= 8 &&
          Math.abs(Math.floor(k / N) - crowd.building.y) <= 8,
      ),
    'the general producer in the middle: ' + JSON.stringify(crowd && crowd.building),
  );
  // moved with the part looked at, it keeps its people and takes the tiles round the new middle
  const before = motion.walkers.filter((w) => w.home === crowd).length;
  const scene = new Scene(motion.city, assets, 4, 0, {});
  motion.lookAt(scene, 0, 0, scene.width / 4, scene.height / 4);
  crowd = motion.crowds.get('general');
  const now = motion.peopleRect();
  must(
    crowd.building.x === (now.x0 + now.x1) >> 1 &&
      crowd.building.y === (now.y0 + now.y1) >> 1 &&
      crowd.roads.every((k) => k % N >= now.x0 && k % N <= now.x1),
    'the general producer follows the part looked at',
  );
  const after = motion.walkers.filter((w) => w.home === crowd);
  must(
    after.length === Math.min(crowd.want, 4 * crowd.roads.length) &&
      after.every((w) => crowd.choice.list.some(([t]) => t === w.type)),
    'the general producer has its three out: ' + [after.length, crowd.roads.length],
  );
  // Great Britain's section comes first in the record: there it is the only one taken, a choice
  // all year with no costume and no Santa
  assets.uiLang = 'english-uk';
  const gb = motion.makerChoice(general);
  assets.uiLang = '';
  must(
    gb.span.join() === '1,1,12,30' && !gb.list.some(([t]) => t === 57 || t === 52),
    "Great Britain's general people: " + JSON.stringify(gb),
  );
  motion.sim = null;
  out.general = {
    seen,
    before,
    after: after.length,
    roads: crowd.roads.length,
    gb: gb.list.map(([t]) => t),
  };
}

console.log(JSON.stringify(out));
console.log('ok: trains, boats and people as the game sends them out');
