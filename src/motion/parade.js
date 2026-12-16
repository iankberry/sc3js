// A parade in the streets (disasters/parade.js has when and where): its floats, the people who
// come out to watch, and the street closed to the rest of the traffic while it marches.  The
// floats and the people are the game's (VAttrib_Holidays and PAttrib_Holidays, the general people's
// record of PPLPROD); docs/systems/PARADE-NOTES.md says what is the game's and what is not.
//
//  - A float comes out at the start of the street as its block sets out, heading along the street,
//    at the parade's own pace (STRTSIM.DLL op 200), and goes straight on through every tile; where
//    the street ends it stops and goes, as it does when its block's time is up.
//  - As a float drives onto a tile of the street nobody else is on, SpectatorDensity people come
//    out on that tile's pavements (the layer's +0x70, the people's manager 0x10009525); when the
//    last float has left the tile they go (the parade's listener +0x10).  They are the general
//    people's record's choice of the day (number 1, the dated one: the costumes of October and
//    December among them), drawn by its weights.
//  - The street is the parade's: no car is put on it, one driving up to it goes before it, and
//    one on it as the parade starts goes.
import { PARADE_PACE, PARADE_STEP } from '../disasters/parade.js';
import { GENERAL_PEOPLE } from './people.js';
import { MOST_PEOPLE } from './rules.js';

// The people's record the spectators are drawn from: the general one, which no building names.
const SPECTATOR_MAKER = GENERAL_PEOPLE;

// How closely a lane must follow the parade's heading to be the one a float takes (the cosine).
const STRAIGHT_ON = 0.7;

// Methods of Motion (see ./motion.js).
export const paradeMoving = {
  // The game's drawing of a float of the game's type number, { id, len }, or null where the files
  // have none (Santa's, 0x6d, names a picture no file of the game holds).
  floatKind(type) {
    if (!this.floatKinds.has(type)) {
      const info = this.assets.vehicleInfo.get(type);
      const table = info && this.assets.occupant(0x57e, info.id) && this.table(info.id);
      this.floatKinds.set(
        type,
        table && table.entries.length >= 144
          ? {
              id: info.id,
              len: this.lengthOf(info.id),
              frames: Math.floor(table.entries.length / 144),
            }
          : null,
      );
    }
    return this.floatKinds.get(type);
  },

  // The street the parade has, as y * N + x, or null.
  paradeStreet() {
    const sim = this.sim;
    return sim && sim.ready && sim.paradeClosed ? sim.paradeClosed() : null;
  },

  // Keeps the street up with the parade: each float that has set out and has no vehicle gets one,
  // each whose block is over goes, the people come and go along the street, and cars keep off it.
  // Called with every tick.
  followParade() {
    const sim = this.sim;
    const run = sim && sim.ready && sim.parade ? sim.parade.running : null;
    if (run !== this.paradeRun) {
      this.paradeRun = run;
      this.floatCars = new Map();
      this.watching = new Map();
      if (run) {
        // what was on the street goes
        for (const car of this.cars) {
          if (!car.float && run.closed.has(car.k)) {
            car.last = true;
          }
        }
      }
    }
    // floats of a parade that is over, or whose block's time is up, go
    for (const car of this.cars) {
      if (car.float && (!run || car.float.gone || car.paradeOf !== run)) {
        car.last = true;
      }
    }
    if (!run) {
      this.letWatchersGo(null);
      return;
    }
    for (const block of run.blocks) {
      if (!block.gone && !this.floatCars.has(block)) {
        this.floatCars.set(block, this.sendFloatCar(run, block));
      }
    }
    // how many floats are on each tile of the street now
    const on = new Map();
    for (const car of this.cars) {
      if (car.float && !car.last && run.closed.has(car.k)) {
        on.set(car.k, (on.get(car.k) || 0) + 1);
      }
    }
    for (const k of on.keys()) {
      if (!this.watching.has(k)) {
        this.watching.set(k, this.putWatchers(k, sim.paradeSettings.spectators));
      }
    }
    this.letWatchersGo(on);
  },

  // Puts a float's vehicle at the start of the street on the lane that runs along it.  The
  // vehicle, or null where the files have no drawing for it or no lane fits.
  sendFloatCar(run, block) {
    const kind = this.floatKind(block.type);
    const { route } = run;
    const k = route.y * this.N + route.x;
    const graph = this.carNet[k];
    if (!kind || !graph || !graph.all.length) {
      return null;
    }
    const [hx, hy] = PARADE_STEP[route.dir];
    const w = this.floatWay(graph.all, hx, hy);
    if (!w) {
      return null;
    }
    const car = {
      k,
      g: graph,
      w,
      s: 0,
      hop: null,
      nx: null,
      art: kind.id,
      type: block.type,
      len: kind.len,
      frames: kind.frames,
      life: Infinity,
      fade: 0,
      last: false,
      gone: 0,
      hx: w.sx,
      hy: w.sy,
      li: 0,
      n: block.n * 7919,
      float: block,
      paradeOf: run,
      heading: [hx, hy],
      pace: PARADE_PACE,
    };
    car.nx = this.carNext(car.k, car.g, car.w, car);
    this.cars.push(car);
    return car;
  },

  // The way among `ways` that runs straight along the heading (hx, hy), or one that sets off along
  // it, or null.
  floatWay(ways, hx, hy) {
    let near = null;
    for (const w of ways) {
      if (w.sx * hx + w.sy * hy < STRAIGHT_ON) {
        continue;
      }
      if (w.ex * hx + w.ey * hy >= STRAIGHT_ON) {
        return w;
      }
      near = near || w;
    }
    return near;
  },

  // Where a float goes from the end of its way: straight on, while the street goes on; null at
  // its end.
  floatNext(car, nextKey, opts) {
    const street = car.paradeOf && car.paradeOf.closed;
    if (!street || !street.has(nextKey)) {
      return null;
    }
    return this.floatWay(opts, car.heading[0], car.heading[1]);
  },

  // Whether a car may drive onto tile k: not onto the parade's street, but for the floats.
  offStreet(car, k) {
    const street = this.paradeStreet();
    return !street || !!car.float || !street.has(k) || street.has(car.k);
  },

  // SpectatorDensity people out on tile k's pavements, drawn from the general people's record's
  // choice of the day.  Returns them.
  putWatchers(k, count) {
    const maker = this.assets.peopleMakers.get(SPECTATOR_MAKER);
    const out = [];
    if (!maker || !maker.subs.length || !this.walkNet[k]) {
      return out;
    }
    const choice = this.makerChoice(maker);
    for (let i = 0; i < count && this.walkers.length < MOST_PEOPLE; i++) {
      const person = this.crowdPerson(choice);
      if (person && this.putWalker(k, person[0], person[1], true, null)) {
        const walker = this.walkers[this.walkers.length - 1];
        walker.spectator = k;
        out.push(walker);
      }
    }
    return out;
  },

  // The people on the tiles no float is on now (`on`: floats by tile; null: every tile) go.
  letWatchersGo(on) {
    if (!this.watching) {
      return;
    }
    for (const [k, walkers] of this.watching) {
      if (on && on.has(k)) {
        continue;
      }
      for (const walker of walkers) {
        walker.last = true;
      }
      this.watching.delete(k);
    }
  },
};
