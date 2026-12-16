// Trains, as the game's street code (STRTSIM.DLL) sends them out: docs/systems/STREET-LIFE-NOTES.md
// has every address.  The game's trains do not follow its trips and do not stop at stations.  A
// train producer stands on every end of the railway (the "Train House", kind RAIL_END) and on
// every end of a window of the subway's tube (the piece where the tube closes, kind SUBWAY_END).
// Every 30 to 90 seconds (the subway's 60 to 120) it sends a train out on to the tile beside it,
// made up as TRNPROD.IXF says; the train takes any way at a fork, its cars following the
// locomotive, and goes where the track ends: at another end, or its own.  There are trains only
// while the view is close enough for cars (zoom index 2, 0x10032598 and 0x10032658); further out
// the game takes away every producer and every train (0x10015381, 0x100152f0).
import { NET_TYP } from '../edit/tables.js';
import {
  CAR_GAP,
  IN_TUBE,
  ON_RAILS,
  RAIL_END,
  RAIL_TRAINS,
  SIDE,
  SUBWAY_CARS,
  SUBWAY_END,
  SUBWAY_TRAINS,
  SUBWAY_WINDOW,
  TRAIN_CARS,
  TRAIN_EVERY,
} from './rules.js';

// Methods of Motion (see ./motion.js).
export const trainMoving = {
  // The kind of a piece of the networks (property 0x65 of its entry), 0 for none.
  netKind(id) {
    const occupant = this.assets.occupant(NET_TYP, id);
    const fam = occupant && occupant.get(0x65);
    return fam ? fam[0] : 0;
  },

  // ----- the producers -----
  // Finds the ends of the railway and of the subway's windows, each a producer
  // { key, k, rail, wait, delay, side }: the tile, the railway's (ON_RAILS) or the subway's
  // (IN_TUBE), the seconds since it last tried and how long until it next does, and the side of
  // its tile that its trains leave by (undefined until it first looks: STRTSIM.DLL 0x100179ab,
  // 0x100170fc).  A producer that was there before keeps its clock.  Called by survey().
  trainSurvey() {
    const { city, editor, N } = this;
    const old = new Map((this.trainEnds || []).map((p) => [p.key, p]));
    const ends = (this.trainEnds = []);
    const tube = (this.tubeKinds = new Map());
    const add = (k, rail, piece) => {
      const key = rail * N * N + k;
      const was = old.get(key);
      ends.push(
        was && was.piece === piece
          ? was
          : { key, k, rail, piece, wait: 0, delay: this.firstWait(rail), side: undefined },
      );
    };
    if (editor.ready) {
      for (const tile of city.nets[0]) {
        const piece = editor.pieceAt(tile.x, tile.y);
        if (piece && this.netKind(piece.id) === RAIL_END) {
          add(tile.y * N + tile.x, ON_RAILS, piece.id);
        }
      }
    }
    if (editor.subwayReady) {
      for (const tile of city.nets[2]) {
        const kind = this.netKind(tile.id);
        tube.set(tile.y * N + tile.x, kind);
        if (kind === SUBWAY_END) {
          add(tile.y * N + tile.x, IN_TUBE, tile.id);
        }
      }
    }
    // a train still coming out on to a tile that has changed goes no further
    this.trains = this.trains.filter((train) => {
      const start = train.start;
      return this.netsFor(train.rail)[start.k] === start.g;
    });
  },

  // The game's list for the railway's or the subway's trains (TRNPROD.IXF), or null.
  trainMaker(rail) {
    return this.assets.trainMakers.get(rail === IN_TUBE ? SUBWAY_TRAINS : RAIL_TRAINS) || null;
  },

  // The least and the most seconds between two trains.
  trainEvery(rail) {
    const maker = this.trainMaker(rail);
    return maker ? maker.every : TRAIN_EVERY;
  },

  // How long a new producer waits for its first train: up to the most between two (0x100175c9).
  firstWait(rail) {
    return this.rnd() * this.trainEvery(rail)[1];
  },

  // How long it waits after one: from the least to the most (0x10017a36).
  nextWait(rail) {
    const [least, most] = this.trainEvery(rail);
    return least + this.rnd() * (most - least);
  },

  // Turns the trains on or off: off, every train and every producer's clock goes, as the game
  // takes them all away when the view is too far out (0x10015381).
  trainsShown(on) {
    if (on === this.trainsOn) {
      return;
    }
    this.trainsOn = on;
    if (!on) {
      this.cars = this.cars.filter((car) => !car.train);
      this.trains = [];
      for (const p of this.trainEnds) {
        p.wait = 0;
        p.delay = this.firstWait(p.rail);
        p.side = undefined;
      }
    }
  },

  // The side of producer p's tile its trains leave by: the first side, in the game's order (x - 1,
  // y - 1, x + 1, y + 1: the port's SIDE), with track on it (the railway's: a tile with the
  // railway's lanes, the game's flag 0x20000; the subway's: a window of the tube, kind
  // SUBWAY_WINDOW).  -1 where there is none.
  trainSide(p) {
    const N = this.N;
    const x = p.k % N;
    const y = (p.k - x) / N;
    for (let d = 0; d < 4; d++) {
      const nx = x + SIDE[d][0];
      const ny = y + SIDE[d][1];
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) {
        continue;
      }
      const k = ny * N + nx;
      if (p.rail === IN_TUBE ? this.tubeKinds.get(k) === SUBWAY_WINDOW : this.railNet[k]) {
        return d;
      }
    }
    return -1;
  },

  // The way on the tile beside producer p, on side d, that a train comes out by: one that starts
  // at the edge facing the producer and heads away from it.  { k, g, w } or null.
  trainStart(p, d) {
    const N = this.N;
    const [dx, dy] = SIDE[d];
    const x = (p.k % N) + dx;
    const y = (p.k - (p.k % N)) / N + dy;
    const k = y * N + x;
    const g = this.netsFor(p.rail)[k];
    if (!g) {
      return null;
    }
    let best = null;
    let near = 0.2;
    for (const w of g.all) {
      if (w.sx * dx + w.sy * dy < 0.3) {
        continue;
      }
      const off = dx ? (dx > 0 ? w.x0 : 1 - w.x0) : dy > 0 ? w.z0 : 1 - w.z0;
      if (off < near) {
        near = off;
        best = w;
      }
    }
    return best ? { k, g, w: best } : null;
  },

  // The units of a new train, as the game's list says: one of its trains, the locomotive, then so
  // many cars of each group (TRAIN_CARS, SUBWAY_CARS), each drawn from its group.  Only those
  // there is artwork for.
  makeUp(maker, rail) {
    const train = maker.trains[this.dice(maker.trains.length)];
    const units = [train.engine];
    for (const [group, least, most] of rail === IN_TUBE ? SUBWAY_CARS : TRAIN_CARS) {
      const kinds = train.groups[group] || [];
      if (!kinds.length) {
        continue;
      }
      for (let n = least + this.dice(most - least + 1); n > 0; n--) {
        units.push(kinds[this.dice(kinds.length)]);
      }
    }
    return units.filter((type) => this.assets.vehicles.get(type));
  },

  // ----- with every tick -----
  // Each producer's clock runs on; when it comes to its time it sends a train out and waits again.
  // The units of a train come on to the track one behind the other.
  followTrains(seconds) {
    if (!this.trainsOn) {
      return;
    }
    let kept = 0;
    for (const train of this.trains) {
      const lead = train.lead;
      const type = train.units[train.next];
      const length = this.lengthOf(this.assets.vehicles.get(type));
      const room = lead ? (lead.len + length) / 2 + CAR_GAP : 0;
      if (!lead || lead.last || lead.gone >= room) {
        if (lead && lead.last) {
          // the locomotive or the car in front was taken off before the rest came out
          continue;
        }
        const unit = this.putOn([train.start.k], 0, train.start, type, lead ? lead.gone - room : 0);
        unit.route = null;
        unit.rail = train.rail;
        unit.train = train;
        unit.engine = train.next === 0;
        unit.fade = 0;
        unit.nx = this.carNext(unit.k, unit.g, unit.w, unit);
        this.cars.push(unit);
        train.lead = unit;
        train.next++;
      }
      if (train.next < train.units.length) {
        this.trains[kept++] = train;
      }
    }
    this.trains.length = kept;
    for (const p of this.trainEnds) {
      p.wait += seconds;
      if (p.wait < p.delay) {
        continue;
      }
      p.wait = 0;
      p.delay = this.nextWait(p.rail);
      if (p.side === undefined || p.side < 0) {
        p.side = this.trainSide(p);
      }
      const maker = this.trainMaker(p.rail);
      const start = p.side >= 0 && maker ? this.trainStart(p, p.side) : null;
      const units = start ? this.makeUp(maker, p.rail) : [];
      if (units.length) {
        this.trains.push({ start, units, next: 0, lead: null, rail: p.rail, ways: new Map() });
      }
    }
  },

  // Where a unit of a train goes at the end of way w of tile k: one of `opts`, the ways on from
  // there, with even odds for each (the script of a locomotive, 2001, says only "drive on").  The
  // cars behind it follow it (script 2002): each takes the way the locomotive took from the same
  // way.  Returns the way, or null.
  trainWay(car, k, w, opts) {
    const train = car.train;
    const key = this.laneKey(k, w, car.rail);
    if (!car.engine) {
      const taken = train.ways.get(key);
      if (taken && opts.includes(taken)) {
        return taken;
      }
    }
    const way = opts.length ? opts[this.dice(opts.length)] : null;
    if (way && (car.engine || !train.ways.has(key))) {
      train.ways.set(key, way);
    }
    return way;
  },

  // How many trains are out on the railway (`rail` 1) or in the subway (2): their locomotives.
  trainCount(rail) {
    let count = 0;
    for (const car of this.cars) {
      if (car.engine && car.train && car.rail === rail && !car.last) {
        count++;
      }
    }
    return count;
  },
};
