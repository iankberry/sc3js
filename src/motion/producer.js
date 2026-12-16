// The cars on the roads, as the game's street code (STRTSIM.DLL) puts them there and takes them
// off: docs/systems/STREET-CARS-NOTES.md has every address.  The game's cars are not its trips.
// They are only in the part of the city that is looked at (and two tiles round it), as many as
// 0.008 of the traffic of the roads and highways there added up, 200 at the most.  A new one comes
// out on a tile picked by its traffic, one of the vehicles of the buildings of its district, and
// drives on with nowhere to go; on a road quieter than the view's average it is taken off again,
// more likely with every stretch of quiet road it drives.  So the roads show the traffic the
// simulation counts (sim/transport/traffic.js), which is all the two have to do with each other.
import {
  ALERT_CARS,
  CARS_A_DENSITY,
  CARS_JOIN,
  CAR_DISTRICT,
  CAR_QUIET,
  GENERAL_CARS,
  PRODUCER_TICK,
  TARGET_EVERY,
  VIEW_MARGIN,
} from './rules.js';

// Methods of Motion (see ./motion.js).
export const carProducing = {
  // ----- the traffic the cars go by -----
  // The traffic as the game last showed it, a byte a tile at y * N + x: [roads, highways].  The
  // simulation's (sim/transport/traffic.js), or with no simulation what the city's file holds.
  shownTraffic() {
    const sim = this.sim;
    if (sim && sim.jam) {
      return sim.jam.shown;
    }
    if (this.savedTraffic === undefined) {
      const N = this.N;
      const saved = this.city.trafficPlanes();
      this.savedTraffic = saved
        ? [0, 1].map((p) => {
            const to = new Uint8Array(N * N);
            for (let y = 0; y < N; y++) {
              for (let x = 0; x < N; x++) {
                to[y * N + x] = saved.shown[p][(N - 1 - x) * N + y];
              }
            }
            return to;
          })
        : null;
    }
    return this.savedTraffic;
  },

  // The traffic on a tile cars drive on, 0 to 255: a road's own, a highway's own, the greater
  // where a tile is both (the traffic layer's answer for "roads and highways", SimTransit.dll
  // 0x10006d17).  0 on any other tile.
  density(k) {
    const shown = this.shownTraffic();
    if (!shown || !this.carNet[k]) {
      return 0;
    }
    return Math.max(this.road[k] ? shown[0][k] : 0, shown[1][k]);
  },

  // a whole number from 0 to n - 1, 0 for n = 0: the game's own draw (0x10021878)
  dice(n) {
    return n > 0 ? Math.floor(this.rnd() * n) : 0;
  },

  // ----- the part of the city the cars are in -----
  // Tells what a page shows: the picture of `scene` from (x0, y0) to (x1, y1).  The cars are kept
  // to the tiles in it.  Where cars are not drawn (further out than the game draws them, or under
  // the ground) there are none.
  lookAt(scene, x0, y0, x1, y1) {
    // the sky shows at the furthest zooms (sky.js)
    this.skyLook(scene);
    const from = this.drawnFrom || { cars: 2, people: 3 };
    // the trains are out at the cars' zooms, above the ground and under it (trains.js); the people
    // at their own, above it (people.js)
    this.trainsShown(scene.zoom >= from.cars);
    this.peopleShown(scene.zoom >= from.people && !scene.options.underground);
    if (scene.zoom < from.cars || scene.options.underground) {
      this.setView(null);
      return;
    }
    // the tiles under the picture's four corners, taken at the lowest and at the highest ground
    // the scene has, so that a hill's roads are not left out (the game's own box is its view's;
    // how it deals with heights was not read)
    const N = this.N;
    const box = { x0: N, y0: N, x1: -1, y1: -1 };
    for (const h of [scene.base, scene.top === undefined ? scene.base : scene.top]) {
      for (const [sx, sy] of [
        [x0, y0],
        [x1, y0],
        [x0, y1],
        [x1, y1],
      ]) {
        const across = ((sx - scene.originX) * 2) / scene.tileWidth;
        const down =
          ((sy - scene.originY + (h - scene.base) * scene.heightStep) * 2) / scene.tileHeight;
        const u = (down - across) / 2;
        const v = (down + across) / 2;
        const rot = scene.rot & 3;
        const x = rot === 0 ? u : rot === 1 ? N - v : rot === 2 ? N - u : v;
        const y = rot === 0 ? v : rot === 1 ? u : rot === 2 ? N - v : N - u;
        box.x0 = Math.min(box.x0, Math.floor(x));
        box.y0 = Math.min(box.y0, Math.floor(y));
        box.x1 = Math.max(box.x1, Math.floor(x));
        box.y1 = Math.max(box.y1, Math.floor(y));
      }
    }
    this.setView(box);
  },

  // Sets the tiles that are looked at: { x0, y0, x1, y1 }, or null where no cars show; with
  // nothing given, the whole map (a Motion nobody looks at has its cars anywhere).  The cars' own
  // rectangle is that and VIEW_MARGIN tiles round it (0x10013e66).  When it moves, the cars left
  // outside go and the new rectangle is filled, once for every side it has grown on: the game
  // fills the whole of it each time, not the new strip (0x10015415).
  setView(box) {
    const N = this.N;
    let rect = null;
    if (box === undefined) {
      rect = { x0: 0, y0: 0, x1: N - 1, y1: N - 1 };
    } else if (box && box.x1 >= 0 && box.y1 >= 0 && box.x0 < N && box.y0 < N) {
      rect = {
        x0: Math.max(0, box.x0 - VIEW_MARGIN),
        y0: Math.max(0, box.y0 - VIEW_MARGIN),
        x1: Math.min(N - 1, box.x1 + VIEW_MARGIN),
        y1: Math.min(N - 1, box.y1 + VIEW_MARGIN),
      };
    }
    const old = this.simRect;
    if (
      old !== undefined &&
      (old === null || rect === null
        ? old === rect
        : old.x0 === rect.x0 && old.y0 === rect.y0 && old.x1 === rect.x1 && old.y1 === rect.y1)
    ) {
      return;
    }
    this.simRect = rect;
    if (!rect) {
      this.cars = this.cars.filter((car) => !car.prod);
      this.wantCars = 0;
      this.meanDensity = 0;
      this.peopleSurvey();
      return;
    }
    this.cars = this.cars.filter((car) => !car.prod || this.inRect(car.k));
    let fills = 1;
    if (old && old.x0 <= rect.x1 && rect.x0 <= old.x1 && old.y0 <= rect.y1 && rect.y0 <= old.y1) {
      fills =
        (rect.x0 < old.x0 ? 1 : 0) +
        (rect.y0 < old.y0 ? 1 : 0) +
        (rect.x1 > old.x1 ? 1 : 0) +
        (rect.y1 > old.y1 ? 1 : 0);
    }
    this.carTarget();
    // (while the emergency vehicles have the streets they are sent out by a count of this
    // project's own, a dozen at the most: emergency.js)
    for (let i = this.rescueOn ? 0 : fills; i > 0; i--) {
      this.fillRect();
    }
    // the people's producers are those of the buildings in it (people.js)
    this.peopleSurvey();
  },

  // whether a tile is in the cars' rectangle
  inRect(k) {
    const rect = this.simRect;
    if (!rect) {
      return false;
    }
    const x = k % this.N;
    const y = (k - x) / this.N;
    return x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1;
  },

  // ----- how many -----
  // Sets how many cars the rectangle should have, wantCars: CARS_A_DENSITY of the traffic of its
  // road and highway tiles added up, mostCars (CARS_MOST) at the most; and meanDensity, that sum over the
  // number of those tiles, which is what a quiet road is held against (0x1001f556).
  carTarget() {
    const rect = this.simRect;
    const N = this.N;
    const carNet = this.carNet;
    let sum = 0;
    let cells = 0;
    if (rect && this.shownTraffic()) {
      for (let y = rect.y0; y <= rect.y1; y++) {
        for (let x = rect.x0; x <= rect.x1; x++) {
          const k = y * N + x;
          if (carNet[k]) {
            sum += this.density(k);
            cells++;
          }
        }
      }
    }
    this.wantCars = Math.min(this.mostCars, Math.floor(sum * CARS_A_DENSITY));
    this.meanDensity = cells ? Math.floor(sum / cells) : 0;
    this.targetAt = this.time;
  },

  // How many cars there should be just now: a fifth as many while the emergency vehicles have the
  // streets (0x1001f556).
  carGoal() {
    return this.rescueOn ? Math.floor(this.wantCars * ALERT_CARS) : this.wantCars;
  },

  // how many of the producer's cars are out (one that is going is out no longer)
  carsOut() {
    let out = 0;
    for (const car of this.cars) {
      if (car.prod && !car.last) {
        out++;
      }
    }
    return out;
  },

  // ----- which vehicle -----
  // The vehicles of a district, CAR_DISTRICT tiles square: the game's general list (VCLPROD's
  // producer 1) and the lists of the district's buildings poured together, each by its producer's
  // rate (0x1001eda7, 0x1001ebac, 0x1001eaa1).  { list: [building-table id, weight so far, the
  // game's type number], total }, or null where none has artwork.
  districtMix(k) {
    const N = this.N;
    const x = k % N;
    const across = Math.ceil(N / CAR_DISTRICT);
    const district = Math.floor((k - x) / N / CAR_DISTRICT) * across + Math.floor(x / CAR_DISTRICT);
    let mix = this.mixes.get(district);
    if (mix !== undefined) {
      return mix;
    }
    const weights = new Map();
    const add = (number, times) => {
      const made = times && this.maker(true, number);
      const src = made && this.assets.carMakers.get(number);
      if (!src) {
        return;
      }
      let before = 0;
      for (const [id, upTo, type] of made.list) {
        const entry = weights.get(id) || [id, 0, type];
        entry[1] += (upTo - before) * src.rate * times;
        before = upTo;
        weights.set(id, entry);
      }
    };
    add(GENERAL_CARS, 1);
    for (const [number, times] of this.districtMakers.get(district) || []) {
      add(number, times);
    }
    let sum = 0;
    const list = [];
    for (const [id, weight, type] of weights.values()) {
      sum += weight;
      list.push([id, sum, type]);
    }
    mix = list.length ? { list, total: sum } : null;
    this.mixes.set(district, mix);
    return mix;
  },

  // Counts the vehicle producers of every building by district, for districtMix().  Called by
  // survey().  The game adds a building's list when the building comes to the city, whatever state
  // it is in (0x10013b14).
  countMakers() {
    const { city, assets, N } = this;
    const across = Math.ceil(N / CAR_DISTRICT);
    const makers = (this.districtMakers = new Map());
    this.mixes = new Map();
    for (const building of city.buildings) {
      const occupant = assets.occupant(building.typ, building.id);
      const named = occupant && occupant.get(0x6c);
      const number = named ? named[0][2] : 0;
      if (!number) {
        continue;
      }
      const district =
        Math.floor(building.y / CAR_DISTRICT) * across + Math.floor(building.x / CAR_DISTRICT);
      let counts = makers.get(district);
      if (!counts) {
        makers.set(district, (counts = new Map()));
      }
      counts.set(number, (counts.get(number) || 0) + 1);
    }
  },

  // The vehicle for a car that comes out on tile k: one of its district's by weight, or while the
  // emergency vehicles have the streets one of those (0x1001ed36).  null where there is none.
  vehicleFor(k) {
    if (this.rescueOn) {
      return this.rescuer() || null;
    }
    const mix = this.districtMix(k);
    if (!mix) {
      return null;
    }
    const roll = this.rnd() * mix.total;
    for (const entry of mix.list) {
      if (roll < entry[1]) {
        return entry;
      }
    }
    return mix.list[mix.list.length - 1];
  },

  // ----- putting cars out -----
  // Puts up to `count` cars on tile k, each on one of its ways, for as long as there are not more
  // than there should be and fewer than mostCars (0x1001f112).  Returns how many it put.  A car
  // that finds no room on its way is not put.  (Where along the way a car starts is this
  // project's: anywhere.)
  putOnTile(k, count, fadeIn) {
    const graph = this.carNet[k];
    // none on a parade's street (parade.js)
    const street = this.paradeStreet();
    if (street && street.has(k)) {
      return 0;
    }
    const goal = this.carGoal();
    let put = 0;
    for (let i = 0; i < count; i++) {
      if (this.alive > goal || this.alive >= this.mostCars) {
        break;
      }
      const choice = this.vehicleFor(k);
      if (!choice) {
        break;
      }
      const w = graph.all[this.dice(graph.all.length)];
      const car = {
        k,
        g: graph,
        w,
        s: this.rnd() * w.len,
        hop: null,
        nx: null,
        art: choice[0],
        type: choice[2],
        len: this.lengthOf(choice[0]),
        life: 0,
        fade: fadeIn ? 0 : 1,
        last: false,
        gone: 0,
        hx: w.sx,
        hy: w.sy,
        li: 0,
        n: Math.floor(this.rnd() * 65536),
        prod: true,
        quiet: 0,
      };
      if (this.joinLane(car)) {
        this.alive++;
        put++;
      }
    }
    return put;
  },

  // Puts one car out somewhere in the rectangle: from a tile picked by chance it goes over the
  // tiles one after another, and the first road or highway tile whose traffic is at least a
  // number drawn below the rectangle's average gets it (0x1001ef25).  So a tile as busy as the
  // average always takes a car and a quieter one as often as it is busy.  False when none did.
  putOne(fadeIn) {
    const rect = this.simRect;
    if (!rect) {
      return false;
    }
    const N = this.N;
    const carNet = this.carNet;
    const startX = rect.x0 + this.dice(rect.x1 - rect.x0);
    const startY = rect.y0 + this.dice(rect.y1 - rect.y0);
    const mean = Math.max(1, this.meanDensity);
    let x = startX;
    let y = startY;
    do {
      const k = y * N + x;
      if (carNet[k] && this.dice(mean) <= this.density(k) && this.putOnTile(k, 1, fadeIn) > 0) {
        return true;
      }
      if (++x > rect.x1) {
        x = rect.x0;
        if (++y > rect.y1) {
          y = rect.y0;
        }
      }
    } while (x !== startX || y !== startY);
    return false;
  },

  // Fills the rectangle: every road and highway tile gets CARS_A_DENSITY of its traffic in cars,
  // the part of a car left over as a chance of one more, row after row until there are as many as
  // there should be (0x1001f040).
  fillRect() {
    const rect = this.simRect;
    if (!rect) {
      return;
    }
    const N = this.N;
    const carNet = this.carNet;
    const goal = this.carGoal();
    this.alive = this.carsOut();
    for (let y = rect.y0; y <= rect.y1 && this.alive <= goal; y++) {
      for (let x = rect.x0; x <= rect.x1; x++) {
        const k = y * N + x;
        if (!carNet[k]) {
          continue;
        }
        const share = this.density(k) * CARS_A_DENSITY;
        let count = Math.floor(share);
        if (share - count > this.rnd()) {
          count++;
        }
        if (count) {
          this.putOnTile(k, count, false);
        }
      }
    }
  },

  // The producer's turn, with every tick: while fewer cars are out than there should be, a tenth
  // of what is short comes out, one at the least (0x1001f44a).  The game takes its turn with
  // every frame of its street animation and counts the traffic again on a timer that was not
  // read: here PRODUCER_TICK seconds apart, and every TARGET_EVERY seconds.
  produce(seconds) {
    this.produceClock = (this.produceClock || 0) + seconds;
    while (this.produceClock >= PRODUCER_TICK) {
      this.produceClock -= PRODUCER_TICK;
      if (!this.simRect) {
        continue;
      }
      if (this.targetAt === undefined || this.time - this.targetAt >= TARGET_EVERY) {
        this.carTarget();
      }
      const goal = this.carGoal();
      this.alive = this.carsOut();
      if (this.alive < goal) {
        for (let n = Math.max(1, Math.floor((goal - this.alive) * CARS_JOIN)); n > 0; n--) {
          this.putOne(true);
        }
      }
    }
  },

  // ----- taking them off, and where they turn -----
  // Whether a car that has come to the end of a way goes: on a tile with less traffic than the
  // rectangle's average it has driven one more quiet stretch, and goes if a number drawn below
  // CAR_QUIET is less than how many it has driven in a row; on any other tile the count starts
  // again (0x1001eec4).
  quietGoes(car) {
    if (this.density(car.k) >= this.meanDensity) {
      car.quiet = 0;
      return false;
    }
    car.quiet++;
    return this.dice(CAR_QUIET) < car.quiet;
  },

  // Which of the ways on from a point a car takes: each by the traffic of the tile it is on
  // (0x1001c290).  The game adds the weights up one after another and takes the first whose sum
  // is not below a number drawn under the total, so with little traffic the first ways listed are
  // taken more often than the last; with none, any.
  wayByTraffic(ways, k) {
    const count = ways.length;
    if (count < 2) {
      return ways[0] || null;
    }
    const d = this.density(k);
    if (!d) {
      return ways[this.dice(count)];
    }
    const roll = this.dice(count * d);
    let i = 0;
    while (i < count - 1 && roll > (i + 1) * d) {
      i++;
    }
    return ways[i];
  },
};
