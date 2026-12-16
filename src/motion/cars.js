// Cars: how one follows the lanes, what it does at a crossing and at a road's end.  Which cars come
// out, where, and what takes them off again is in producer.js.
import {
  CAR_GAP,
  CAR_LENGTH,
  FADE,
  IN_TUBE,
  JOIN_CARS,
  ROUTE_SLACK,
  RUSH,
  SIDE,
  STUCK_GONE,
} from './rules.js';

// Methods of Motion (see ./motion.js).
export const carMoving = {
  // The game's list of vehicles or people for a producer, as [building-table id, weight so far, the
  // game's type number], with only those there is artwork for.
  maker(cars, number) {
    const key = (cars ? 'c' : 'p') + number;
    let made = this.makers.get(key);
    if (made !== undefined) {
      return made;
    }
    const assets = this.assets;
    const src = (cars ? assets.carMakers : assets.peopleMakers).get(number);
    const types = cars ? assets.vehicles : assets.people;
    made = null;
    if (src) {
      const list = [];
      let sum = 0;
      for (const [type, weight] of src.list) {
        const id = types.get(type);
        const occupant = id && assets.occupant(0x57e, id);
        const key2 = occupant && occupant.get(0x67);
        const table = key2 && assets.spriteTable(key2[0]);
        if (!table || !weight || (cars ? table.entries.length < 144 : table.entries.length < 16)) {
          continue;
        }
        sum += weight;
        list.push([id, sum, type]);
      }
      if (list.length) {
        made = { list, total: sum };
      }
    }
    this.makers.set(key, made);
    return made;
  },

  // One entry of a producer's list, by its weight: a building's own producer half the time, the
  // game's general one (number 1 in both tables) otherwise.  This project's, and only the
  // people's: the cars have the game's own rule (producer.js, vehicleFor).
  pick(cars, number) {
    const made =
      (number && this.rnd() < 0.5 && this.maker(cars, number)) ||
      this.maker(cars, 1) ||
      this.maker(cars, number);
    if (!made) {
      return null;
    }
    const roll = this.rnd() * made.total;
    for (const e of made.list) {
      if (roll < e[1]) {
        return e;
      }
    }
    return made.list[made.list.length - 1];
  },

  // One of the places cars or people start from (carFrom or peopleFrom), by its weight.
  source(from) {
    if (!from.total) {
      return null;
    }
    const roll = this.rnd() * from.total;
    let lo = 0;
    let hi = from.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (from[mid].upTo > roll) {
        hi = mid;
      } else {
        lo = mid + 1;
      }
    }
    return from[lo];
  },

  // a whole number from n - v to n + v, as the game's scripts pick one
  between(n, v) {
    return n + Math.floor(this.rnd() * (2 * v + 1)) - v;
  },

  // ----- cars -----
  // ----- driving -----
  // A car is on one way of one tile (its k, g, w and s: see the records in motion.js) and knows
  // where it goes next (nx).  Where a ramp's lanes do not quite meet the road's it crosses the gap
  // in a straight line (hop).  A bus is a car; so is every unit of a train, on the railway's lanes
  // or the subway's (`rail`: trains.js).  One sent somewhere (trips.js: a garbage truck, a fire
  // engine, an emergency vehicle) has the tiles of its way as its `route`.

  // The lanes of every tile that a vehicle drives on: the subway's (`rail` 2), the railway's (any
  // other `rail`) or the roads'.
  netsFor(rail) {
    return rail === IN_TUBE ? this.subNet : rail ? this.railNet : this.carNet;
  },

  // A number for tile k among the tiles of what a vehicle runs on: the roads', the railway's and
  // the subway's tiles are counted apart.
  tileKey(k, rail) {
    return (rail === IN_TUBE ? 2 : rail ? 1 : 0) * this.N * this.N + k;
  },

  // A number for one way of one tile, to keep the vehicles on it together.
  laneKey(k, w, rail) {
    return this.tileKey(k, rail) * 64 + w.i;
  },

  // the length of a vehicle in tiles (VATTRIB), by its building-table id
  lengthOf(id) {
    if (!this.lengths) {
      this.lengths = new Map();
      for (const v of this.assets.vehicleInfo.values()) {
        if (v.length > 0 && !this.lengths.has(v.id)) {
          this.lengths.set(v.id, v.length / 256);
        }
      }
    }
    return this.lengths.get(id) || CAR_LENGTH;
  },

  // Where a car at the end of way w of tile k goes: {k, g, w, hop} or null where the road gives it
  // nowhere to go.  At the point a way ends on, the block lets it off the tile by one side; the
  // lane carries on from the point of the next tile's block at the same place.  Where that point
  // offers more than one way (a crossing), one of the producer's cars takes any of them as the
  // game's do (producer.js, wayByTraffic); a vehicle on a trip takes the way that leads to the next
  // tile of its route; any other takes straight on three times in five: this project's choice.
  carNext(k, graph, w, car) {
    const N = this.N;
    const rail = (car && car.rail) || false;
    const node = graph[w.to];
    let nextKey = k;
    let nextGraph = graph;
    let opts = node.ways;
    let hop = null;
    if (!opts.length) {
      const out = this.carOut(k, node, rail);
      if (!out) {
        return null;
      }
      nextKey = out[0];
      nextGraph = out[1];
      const tx = k % N;
      const ty = (k - tx) / N;
      const nx = nextKey % N;
      const ny = (nextKey - nx) / N;
      const e = nextGraph[out[2]];
      const x0 = tx + node.x;
      const y0 = ty + node.z;
      const x1 = nx + e.x;
      const y1 = ny + e.z;
      const len = Math.hypot(x1 - x0, y1 - y0);
      opts = e.ways;
      if (len > 0.01) {
        hop = {
          k: nextKey,
          g: nextGraph,
          x0,
          y0,
          x1,
          y1,
          len,
          l0: w.ls[w.rev ? 0 : w.ls.length - 1],
          l1: e.lift,
        };
      }
    }
    // a float of a parade goes straight on along its street, and nothing else drives onto the
    // street (parade.js)
    if (car && car.float) {
      const way = this.floatNext(car, nextKey, opts);
      return way ? { k: nextKey, g: nextGraph, w: way, hop } : null;
    }
    if (car && !rail && nextKey !== k && !this.offStreet(car, nextKey)) {
      return null;
    }
    if (car && car.prod) {
      const way = this.wayByTraffic(opts, nextKey);
      return way ? { k: nextKey, g: nextGraph, w: way, hop } : null;
    }
    // a unit of a train (trains.js): any way, the locomotive's for the cars behind it
    if (car && car.train) {
      const way = this.trainWay(car, k, w, opts);
      return way ? { k: nextKey, g: nextGraph, w: way, hop } : null;
    }
    // a way that leads off the tile to nothing (the side of a crossing that faces a ramp coming
    // down) is taken only when there is no other
    // A car on a trip takes the way that brings it nearest the next tiles of its route: on to the
    // very next where the lanes go there.  (A trip goes from tile to tile whatever the pieces on
    // them; the lanes of a diagonal road or a ramp may reach the same place by the tile beside.)
    const route = car && car.route;
    let n = 0;
    let pick = null;
    let blind = null;
    if (route && opts.length === 1) {
      return { k: nextKey, g: nextGraph, w: opts[0], hop };
    }
    if (route) {
      let from = car.ri;
      for (let j = car.ri; j <= car.ri + ROUTE_SLACK && j < route.length; j++) {
        if (route[j] === nextKey) {
          from = j;
          break;
        }
      }
      let best = Infinity;
      for (const option of opts) {
        let score = Infinity;
        for (const exit of this.exitsOf(nextKey, nextGraph, option, rail)) {
          const ex = exit % N;
          const ey = (exit - ex) / N;
          for (let j = from + 1; j <= from + ROUTE_SLACK && j < route.length; j++) {
            const tx = route[j] % N;
            const ty = (route[j] - tx) / N;
            score = Math.min(score, (Math.abs(ex - tx) + Math.abs(ey - ty)) * 4 + j - from - 1);
          }
        }
        if (score < best) {
          best = score;
          n = 0;
        }
        if (score === best && score < Infinity && this.rnd() * ++n < 1) {
          pick = option;
        }
      }
      if (pick) {
        return { k: nextKey, g: nextGraph, w: pick, hop };
      }
      n = 0;
    }
    for (const option of opts) {
      if (!this.leadsOn(nextKey, nextGraph, option, rail)) {
        blind = blind || option;
        continue;
      }
      const wt = option.ex * w.ex + option.ey * w.ey > 0.7 ? 3 : 1;
      n += wt;
      if (this.rnd() * n < wt) {
        pick = option;
      }
    }
    return { k: nextKey, g: nextGraph, w: pick || blind, hop };
  },

  // The tiles that way w of tile k can bring a vehicle to: the one it leaves its tile for, or,
  // where it ends on a point with more ways on (a crossing), the ones those lead to, up to three
  // ways on.
  exitsOf(k, graph, w, rail, depth = 0) {
    const key = this.laneKey(k, w, rail);
    let exits = depth ? undefined : this.exits.get(key);
    if (exits !== undefined) {
      return exits;
    }
    exits = [];
    const node = graph[w.to];
    if (node.ways.length) {
      if (depth < 3) {
        for (const next of node.ways) {
          for (const exit of this.exitsOf(k, graph, next, rail, depth + 1)) {
            if (!exits.includes(exit)) {
              exits.push(exit);
            }
          }
        }
      }
    } else {
      const out = this.carOut(k, node, rail);
      if (out) {
        exits.push(out[0]);
      }
    }
    if (!depth) {
      this.exits.set(key, exits);
    }
    return exits;
  },

  // Does way w of tile k lead to the tile `target` beside it?
  headsFor(k, graph, w, target, rail) {
    return this.exitsOf(k, graph, w, rail).includes(target);
  },

  // the point of the next tile's block that a car (or, with `rail`, a train) leaving tile k by
  // `node` arrives on: [tile, its lanes, the point's number], or null.  One of the subway's blocks
  // (the "Zipperizer" turned twice, 0x3ea7) names the wrong side for the end of one lane, a point
  // on the tile's edge: a subway train whose named side leads nowhere leaves by the edge it is on.
  carOut(k, node, rail) {
    const N = this.N;
    const nets = this.netsFor(rail);
    const tube = rail === IN_TUBE;
    const tx = k % N;
    const ty = (k - tx) / N;
    const edge = node.x < 0.02 ? 0 : node.z < 0.02 ? 1 : node.x > 0.98 ? 2 : node.z > 0.98 ? 3 : -1;
    for (let d = 0; d < (tube && edge >= 0 ? 5 : 4); d++) {
      const side = d < 4 ? d : edge;
      if (d < 4 && !((node.outs >> d) & 1)) {
        continue;
      }
      const nx = tx + SIDE[side][0];
      const ny = ty + SIDE[side][1];
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) {
        continue;
      }
      const nextKey = ny * N + nx;
      const nextGraph = nets[nextKey];
      if (!nextGraph) {
        continue;
      }
      const at = this.entry(
        nextGraph,
        node.x - SIDE[side][0],
        node.z - SIDE[side][1],
        JOIN_CARS,
        true,
      );
      if (at >= 0) {
        return [nextKey, nextGraph, at];
      }
    }
    return null;
  },

  // does way w of tile k end where a car (or a train) can carry on?
  leadsOn(k, g, w, rail) {
    const node = g[w.to];
    if (node.ways.length) {
      return true;
    }
    const key = this.tileKey(k, rail) * 64 + w.to;
    let known = this.opens.get(key);
    if (known === undefined) {
      this.opens.set(key, (known = !!this.carOut(k, node, rail)));
    }
    return known;
  },

  // Puts a car on the roads: one of the producer's, on a tile picked by its traffic (producer.js).
  // While the emergency vehicles have the streets it is one of them, and drives to a fire where a
  // lane leads to one (emergency.js).  False when none was put.
  spawnCar(fadeIn) {
    if (this.rescueOn) {
      const sent = this.spawnRescuer(fadeIn);
      if (sent !== null) {
        return sent;
      }
    }
    this.alive = this.carsOut();
    return this.putOne(fadeIn);
  },

  // Puts a new vehicle among the others on its way, if there is room for it there just now.
  joinLane(car) {
    const key = this.laneKey(car.k, car.w, car.rail);
    let lane = this.lanes.get(key);
    if (!lane) {
      this.lanes.set(key, (lane = []));
    }
    for (const c of lane) {
      if (Math.abs(c.s - car.s) < CAR_GAP + (c.len + car.len) / 2) {
        return false;
      }
    }
    car.nx = this.carNext(car.k, car.g, car.w, car);
    lane.push(car);
    lane.sort((p, q) => q.s - p.s);
    this.cars.push(car);
    return true;
  },

  // Takes a vehicle on a trip that has come to a tunnel's mouth to the mouth the trip comes out
  // of, where it appears again once it has been under the hill for as long as the tunnel's tiles
  // take at the pace of the lane it came in by.  False where its trip does not go through a
  // tunnel here.
  throughTunnel(car) {
    const route = car.route;
    const N = this.N;
    if (!route || car.hop || route[car.ri] !== car.k || car.ri + 2 >= route.length) {
      return false;
    }
    const far = route[car.ri + 1];
    const apart = Math.abs((far % N) - (car.k % N)) + Math.abs(((far / N) | 0) - ((car.k / N) | 0));
    const start = apart > 1 ? this.wayOnto(route, car.ri + 1, car.rail) : null;
    if (!start) {
      return false;
    }
    car.under = apart / Math.max(car.w.v, 0.1);
    car.through++;
    car.k = start.k;
    car.g = start.g;
    car.w = start.w;
    car.s = 0;
    car.ri++;
    car.hx = start.w.sx;
    car.hy = start.w.sy;
    car.fade = 0;
    car.nx = this.carNext(car.k, car.g, car.w, car);
    return true;
  },

  // Moves every car on by a number of seconds: along its lane, keeping behind the car ahead, and on
  // to the next tile at the end of it. A car with nowhere to go stops and is taken off.
  moveCars(seconds) {
    const lanes = (this.lanes = new Map());
    const list = this.cars;
    for (const car of list) {
      if (car.hop) {
        continue;
      }
      const key = this.laneKey(car.k, car.w, car.rail);
      let lane = lanes.get(key);
      if (!lane) {
        lanes.set(key, (lane = []));
      }
      lane.push(car);
    }
    for (const lane of lanes.values()) {
      if (lane.length > 1) {
        lane.sort((p, q) => q.s - p.s);
      }
      for (let i = 0; i < lane.length; i++) {
        lane[i].li = i;
      }
    }
    let kept = 0;
    const trucks = {};
    for (let i = 0; i < list.length; i++) {
      const car = list[i];
      // a crowd of rioters goes at its own pace (rioters.js)
      let speed = car.pace || car.w.v;
      // a vehicle that has come to the fire it was bound for stops part of the way along the
      // road there (crews.js)
      if (car.parking && !car.parked && !car.hop) {
        const spot = car.w.len * (0.3 + (car.n % 40) / 100);
        if (car.s + speed * seconds >= spot) {
          car.s = Math.max(car.s, Math.min(spot, car.w.len));
          car.parked = true;
        }
      }
      if (car.parked) {
        speed = 0;
      } else if (car.halt) {
        speed *= RUSH;
      }
      // in a tunnel: it stands unseen at the mouth it will come out of
      const under = car.under > 0;
      if (under) {
        car.under -= seconds;
        speed = 0;
        // out from under the hill it is whole at once: the arch it comes out of hides it
        if (car.under <= 0) {
          car.fade = 1;
        }
      }
      if (!car.hop) {
        // keep behind the car ahead in the same lane, on this tile or the next
        let other = null;
        let room = Infinity;
        if (car.li > 0) {
          other = lanes.get(this.laneKey(car.k, car.w, car.rail))[car.li - 1];
          room = other.s - car.s;
        } else if (car.nx && car.nx.w) {
          const nl = lanes.get(this.laneKey(car.nx.k, car.nx.w, car.rail));
          if (nl && nl[nl.length - 1] !== car) {
            other = nl[nl.length - 1];
            room = car.w.len - car.s + other.s + (car.nx.hop ? car.nx.hop.len : 0);
          }
        }
        // What is bound for a fire and what is not are not in each other's way, and nothing is
        // in the way of a fire crew's engine.
        if (other && (car.crew || !other.halt !== !car.halt)) {
          other = null;
        }
        // nor is anything that is not of the parade in a float's (parade.js)
        if (other && car.float && !other.float) {
          other = null;
        }
        // Nor is what is still under the hill: it stands at the mouth it will come out of only
        // for want of a place to be, and would hold up everything that came out before it.
        if (other && other.under > 0) {
          other = null;
        }
        if (other) {
          const gap = CAR_GAP + (car.len + other.len) / 2;
          if (room < 2 * gap && other.parked && car.rescue && !car.parked) {
            // an emergency vehicle that comes up behind one that stands at the fire stands there
            // too: it would never reach its own place (crews.js)
            car.parked = true;
            speed = 0;
          } else if (room < gap) {
            speed = 0;
          } else if (room < 2 * gap) {
            speed *= (room - gap) / gap;
          }
        }
        // How long it has stood held up by what is ahead: a car's horn listens to it, and after
        // STUCK_GONE seconds the game takes it off (STRTSIM.DLL 0x1001d553).  This project's
        // crews and crowds stay.
        car.held = other && speed === 0 && !car.parked ? (car.held || 0) + seconds : 0;
        if (car.held >= STUCK_GONE && !car.last && !car.halt && !car.crowd && !car.float) {
          car.last = true;
          this.stuck++;
        }
      }
      if (car.last) {
        car.fade -= seconds / FADE;
        if (car.fade <= 0) {
          continue;
        }
      } else if (car.fade < 1 && !under) {
        car.fade = Math.min(1, car.fade + seconds / FADE);
      }
      car.s += speed * seconds;
      car.gone += speed * seconds;
      for (let turn = 0; turn < 4; turn++) {
        const len = car.hop ? car.hop.len : car.w.len;
        if (car.s < len) {
          break;
        }
        const over = car.s - len;
        const nx = car.nx;
        // nowhere to go: it stops here and goes, unless its trip goes on from a tile that is not
        // beside this one: then this is a tunnel's mouth, and it comes out of the other
        if (!nx) {
          if (car.rail !== IN_TUBE && this.throughTunnel(car)) {
            continue;
          }
          car.s = len;
          car.last = true;
          break;
        }
        // One of the producer's cars at the end of a stretch of road: it goes at once where the
        // road leads out of the part of the city that is looked at, and may go where the road is
        // a quiet one (producer.js).  The game takes it off there and then; here one that goes
        // for the quiet fades as it drives on.
        if (car.prod && !car.last && !car.hop) {
          if (nx.k !== car.k && !this.inRect(nx.k)) {
            car.s = len;
            car.fade = 0;
            car.last = true;
            break;
          }
          if (this.quietGoes(car)) {
            car.last = true;
          }
        }
        if (nx.hop && !car.hop) {
          car.hop = nx.hop;
          car.hx = car.w.ex;
          car.hy = car.w.ey;
          car.s = over;
          continue;
        }
        car.k = nx.k;
        car.g = nx.g;
        car.w = nx.w;
        car.ways = (car.ways || 0) + 1;
        car.hop = null;
        car.s = over;
        car.hx = car.w.sx;
        car.hy = car.w.sy;
        const route = car.route;
        if (route) {
          // where it now is on its trip: on the next tile of it, or one a little further on (the
          // lanes may cut a corner the trip went round).  The last tile is where it is going.  A
          // tile that is not on the trip is driven over for a few tiles, to find the way again;
          // after that a train goes and a car drives on a little as one on no trip.
          let found = -1;
          for (let j = car.ri; j <= car.ri + ROUTE_SLACK && j < route.length; j++) {
            if (route[j] === car.k) {
              found = j;
              break;
            }
          }
          if (found >= 0) {
            car.ri = found;
            car.lost = 0;
          } else {
            car.lost++;
          }
          if (car.ri >= route.length - 1 - (car.short || 0)) {
            if (car.halt) {
              car.parking = true;
            } else {
              car.last = true;
            }
            this.fared.arrived++;
          } else if (car.lost > ROUTE_SLACK && !car.parking) {
            car.route = null;
            car.life = car.rail ? 0 : 2 + Math.floor(this.rnd() * 6);
            this.fared.strayed++;
          }
        }
        if (!car.route && !car.prod && !car.train && --car.life <= 0) {
          car.last = true;
        }
        car.nx = this.carNext(car.k, car.g, car.w, car);
      }
      const fleet = car.truck || car.service;
      if (fleet) {
        trucks[fleet] = (trucks[fleet] || 0) + 1;
      }
      list[kept++] = car;
    }
    list.length = kept;
    this.truckCount = trucks;
  },
};
