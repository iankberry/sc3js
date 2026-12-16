// Firefighting in the streets: the crews at a fire, and the way the emergency vehicles take to it.
//
// All of this is this project's own.  The game shows a fire unit as a post and nothing else, its
// fire code shows flames only, and nothing in its street code sends a vehicle to a fire
// (docs/systems/FIRE-ENGINES-NOTES.md has the addresses).  What the game does have is the rule: a
// fire shrinks under the fire protection of its tile, which is the stations' cover and what a unit
// sent out adds within four tiles (disasters/fire.js).  A crew shows that rule at work and changes
// nothing in it:
//  - Every fire unit has a crew.  Its firemen are at the post at once, as the unit's protection
//    is; they walk to what burns within the unit's reach and play water on it.  An engine drives
//    from the nearest fire station to the road by the post and stops there.
//  - Every fire station at work answers a fire inside its cover: its engine drives to the road by
//    the nearest one and stops, the firemen get out and fight what burns within the same reach of
//    the engine, and when nothing burns there any more they drive on to the next.
//  - The emergency vehicles that have the streets fifteen seconds into an emergency
//    (emergency.js) drive to the fires and wait in the road there, where the game has them drive
//    about as cars do.
// The firemen are the game's (people producer 30, "Fireman Walking") and so is the engine; the
// water is drawn here, because the game's files have no picture of it.
import {
  CREW_APART,
  CREW_DRIVE,
  CREW_LOOK,
  CREW_MEN,
  CREW_PACE,
  CREW_ROAD,
  CREW_STAND,
  FADE,
  FIRE_ENGINES,
  FIREMEN,
  TRUCK_ROAD,
} from './rules.js';
import { FIRE_STATION } from '../sim/services/police.js';

// How far a point is from a thing's footprint, in tiles: 0 on it.
const apart = (x, y, thing) => {
  const dx = x < thing.x ? thing.x - x : Math.max(0, x - (thing.x + (thing.w || 1)));
  const dy = y < thing.y ? thing.y - y : Math.max(0, y - (thing.y + (thing.d || 1)));
  return Math.hypot(dx, dy);
};

// Methods of Motion (see ./motion.js).
export const crewMoving = {
  // ----- the way to a place -----
  // The ways a vehicle at the end of way `way` of tile k can take next, each as [tile, the
  // tile's lanes, way]: the ways on from the point it ends on, or those of the point of the next
  // tile that it arrives on (as carNext() offers them).
  waysOn(k, graph, way) {
    const node = graph[way.to];
    if (node.ways.length) {
      return node.ways.map((next) => [k, graph, next]);
    }
    const out = this.carOut(k, node, false);
    return out ? out[1][out[2]].ways.map((next) => [out[0], out[1], next]) : [];
  },

  // For every way of the roads (by its laneKey() number), the ways that lead on to it.  Made when
  // first asked for and kept until the roads change (survey()).
  laneLinks() {
    if (!this.links) {
      const links = (this.links = new Map());
      const carNet = this.carNet;
      for (let k = 0; k < carNet.length; k++) {
        const graph = carNet[k];
        if (!graph) {
          continue;
        }
        for (const way of graph.all) {
          const id = this.laneKey(k, way, false);
          for (const [toKey, , toWay] of this.waysOn(k, graph, way)) {
            const to = this.laneKey(toKey, toWay, false);
            const list = links.get(to);
            if (list) {
              list.push(id);
            } else {
              links.set(to, [id]);
            }
          }
        }
      }
    }
    return this.links;
  },

  // The way to the nearest of some road tiles from everywhere a vehicle can come from: { next,
  // far }, which give for a way's number the way to take after it (-1 on the tiles themselves)
  // and how many ways off it is.  Found backwards from the tiles, lane by lane, so a vehicle that
  // follows it only drives where the lanes go.
  fieldTo(tiles) {
    const key = tiles.join();
    let field = this.fields.get(key);
    if (field) {
      return field;
    }
    const links = this.laneLinks();
    const next = new Map();
    const far = new Map();
    let ring = [];
    for (const k of tiles) {
      const graph = this.carNet[k];
      for (const way of graph ? graph.all : []) {
        const id = this.laneKey(k, way, false);
        next.set(id, -1);
        far.set(id, 0);
        ring.push(id);
      }
    }
    for (let step = 1; ring.length; step++) {
      const further = [];
      for (const id of ring) {
        for (const from of links.get(id) || []) {
          if (!next.has(from)) {
            next.set(from, id);
            far.set(from, step);
            further.push(from);
          }
        }
      }
      ring = further;
    }
    field = { next, far };
    if (this.fields.size >= 16) {
      this.fields.clear();
    }
    this.fields.set(key, field);
    return field;
  },

  // The tiles a vehicle drives over to a field's place, one after another: from the way with the
  // number `from`, or from the way of tile k that is nearest.  Null where no lane leads there.
  routeBy(field, k, from = -1) {
    let id = from;
    if (id < 0) {
      const graph = this.carNet[k];
      let best = Infinity;
      for (const way of graph ? graph.all : []) {
        const at = this.laneKey(k, way, false);
        const far = field.far.get(at);
        if (far !== undefined && far < best) {
          best = far;
          id = at;
        }
      }
    }
    if (id < 0 || !field.next.has(id)) {
      return null;
    }
    const tiles = [];
    for (; id >= 0; id = field.next.get(id)) {
      const tile = Math.floor(id / 64);
      if (tiles[tiles.length - 1] !== tile) {
        tiles.push(tile);
      }
    }
    return tiles;
  },

  // Sends a vehicle that is on the road to a field's place from where it is, to stop there.
  // False where no lane leads there from its way.
  sendOn(car, field) {
    const tiles = this.routeBy(field, car.k, this.laneKey(car.k, car.w, false));
    if (!tiles) {
      return false;
    }
    car.route = tiles;
    car.ri = 0;
    car.lost = 0;
    car.halt = true;
    car.parked = false;
    car.parking = tiles.length < 2;
    if (!car.hop) {
      car.nx = this.carNext(car.k, car.g, car.w, car);
    }
    return true;
  },

  // Lets a vehicle that was bound for a fire go: it drives on a few tiles as a car on no trip
  // does and is gone.
  dismiss(car) {
    car.halt = false;
    car.parked = false;
    car.parking = false;
    car.crew = null;
    car.route = null;
    car.life = 3 + Math.floor(this.rnd() * 5);
    if (!car.hop) {
      car.nx = this.carNext(car.k, car.g, car.w, car);
    }
  },

  // ----- where the fires are, for the streets -----
  // The road tile by something that burns or by a post (-1 where there is none within CREW_ROAD
  // tiles), kept for as long as the roads stay as they are.
  sceneOf(thing) {
    const key = thing.y * this.N + thing.x;
    let scene = this.sceneAt.get(key);
    if (scene === undefined) {
      scene = this.roadNear(thing, this.carNet, CREW_ROAD);
      this.sceneAt.set(key, scene);
    }
    return scene;
  },

  // Looks at where the emergency vehicles are to gather: the roads by the fires and by the riots
  // that rage, while those vehicles have the streets.  When that changes, the ones on the road are
  // sent on to the nearest of the new places, and let go when there is none.
  readScenes(fires) {
    const tiles = new Set();
    const riots = (this.sim && this.sim.riots) || [];
    if (this.rescueOn) {
      for (const fire of [...fires, ...riots.filter((riot) => riot.state === 'raging')]) {
        const scene = this.sceneOf(fire);
        if (scene >= 0) {
          tiles.add(scene);
        }
      }
    }
    const scenes = [...tiles].sort((a, b) => a - b);
    if (scenes.join() === this.scenes.join()) {
      return;
    }
    this.scenes = scenes;
    this.sceneField = scenes.length ? this.fieldTo(scenes) : null;
    for (const car of this.cars) {
      if (!car.rescue || car.last || !car.halt) {
        continue;
      }
      const stays = (car.parked || car.parking) && tiles.has(car.k);
      if (!stays && !(this.sceneField && this.sendOn(car, this.sceneField))) {
        this.dismiss(car);
      }
    }
  },

  // ----- the crews -----
  // The fire stations at work, each with the road tile its engine comes out on: [{ station,
  // radius, home }].
  fireHomes() {
    const sim = this.sim;
    const out = [];
    if (!sim.serviceSettings.ok) {
      return out;
    }
    for (const [station, figures] of sim.services().stations) {
      if (station.fam !== FIRE_STATION || !(figures.max > 0)) {
        continue;
      }
      let home = this.homes.get(station);
      if (home === undefined) {
        home = this.roadNear(station, this.carNet, TRUCK_ROAD);
        this.homes.set(station, home);
      }
      out.push({ station, radius: figures.radius, home });
    }
    return out;
  },

  // What burns within a crew's reach.  A unit's reach is the game's: the fires whose protection
  // it adds to (disasters/fire.js, protection).  A station's crew fights what burns as near its
  // engine and inside the station's cover, and the fire it was sent to.
  inReach(crew, fires, radius) {
    if (crew.unit) {
      const [ux, uy] = crew.unit;
      return fires.filter((fire) => Math.hypot(ux - fire.x, uy - fire.y) <= radius);
    }
    return fires.filter(
      (fire) =>
        fire === crew.fire ||
        (apart(crew.x, crew.y, fire) <= radius &&
          apart(fire.x, fire.y, crew.station) <= crew.cover),
    );
  },

  // Looks at the fires and the units again: a crew for every unit sent out and for every station
  // with a fire in its cover, an engine on its way for each, and the crews whose work is done
  // sent home.  Called every CREW_LOOK seconds, and at once when a unit is sent.
  readCrews() {
    const sim = this.sim;
    const on = !!(sim && sim.ready && sim.fires);
    const fires = on ? sim.fires : [];
    const units = on ? sim.crews : [];
    this.unitsSeen = units.length ? units[units.length - 1] : null;
    this.readScenes(fires);
    if (!fires.length && !this.crewsOut.length) {
      return;
    }
    const radius = on ? sim.fireSettings.unit.radius : 0;
    const homes = on && fires.length ? this.fireHomes() : [];
    const was = this.crewsOut.filter((crew) => !crew.over);
    const kept = [];
    for (const unit of units) {
      let crew = was.find((one) => one.unit === unit);
      if (!crew) {
        // the engine comes from the nearest station; a volunteer unit's is there with it
        let home = -1;
        let best = Infinity;
        for (const place of homes) {
          const far = apart(unit[0], unit[1], place.station);
          if (place.home >= 0 && far < best) {
            best = far;
            home = place.home;
          }
        }
        crew = this.newCrew({ unit, x: unit[0] + 0.5, y: unit[1] + 0.5, home, there: true });
        crew.scene = this.sceneOf({ x: unit[0], y: unit[1] });
        this.turnOut(crew);
      }
      kept.push(crew);
    }
    for (const place of homes) {
      const covered = fires.filter((fire) => apart(fire.x, fire.y, place.station) <= place.radius);
      if (!covered.length || place.home < 0) {
        continue;
      }
      let crew = was.find((one) => one.station === place.station);
      if (!crew) {
        const x = place.station.x + (place.station.w || 1) / 2;
        const y = place.station.y + (place.station.d || 1) / 2;
        crew = this.newCrew({ station: place.station, x, y, home: place.home });
      }
      crew.cover = place.radius;
      const busy = crew.there
        ? this.inReach(crew, fires, radius).length > 0
        : crew.fire && sim.fireOf.get(crew.fire.key) === crew.fire;
      if (!busy) {
        this.nextFire(crew, covered, kept);
      }
      kept.push(crew);
    }
    for (const crew of was) {
      if (!kept.includes(crew)) {
        this.endCrew(crew);
      }
    }
    for (const crew of kept) {
      this.driveCrew(crew);
      crew.near = crew.there ? this.inReach(crew, fires, radius) : [];
    }
  },

  // A crew with nobody out yet.
  newCrew(fields) {
    const crew = {
      unit: null,
      station: null,
      // how far the station's cover reaches, in tiles
      cover: 0,
      // where it works: the post, or where its engine stopped
      x: 0,
      y: 0,
      // the road tile its engine comes from (-1: none) and the one it is to stop on
      home: -1,
      scene: -1,
      // a station's crew: the fire it is sent to
      fire: null,
      engine: null,
      // whether its firemen are out, and they
      there: false,
      men: [],
      // what burns within its reach
      near: [],
      // how often an engine failed to get through, and when to try again
      tries: 0,
      retry: 0,
      over: false,
      ...fields,
    };
    this.crewsOut.push(crew);
    return crew;
  },

  // Gives a station's crew the next fire to drive to: the nearest inside the cover that has a
  // road by it and no other crew, or the nearest with a road.  Its firemen get in.
  nextFire(crew, covered, others) {
    const taken = new Set(others.map((other) => other.fire));
    let pick = null;
    let best = Infinity;
    for (const fire of covered) {
      if (this.sceneOf(fire) < 0) {
        continue;
      }
      const far = apart(crew.x, crew.y, fire) + (taken.has(fire) ? 1000 : 0);
      if (far < best) {
        best = far;
        pick = fire;
      }
    }
    crew.fire = pick;
    crew.scene = pick ? this.sceneOf(pick) : -1;
    if (crew.there) {
      crew.there = false;
      for (const man of crew.men) {
        man.last = true;
      }
    }
  },

  // The firemen get out where their crew is.
  turnOut(crew) {
    crew.there = true;
    const kind = this.maker(false, FIREMEN);
    if (!kind) {
      return;
    }
    for (let i = 0; i < CREW_MEN; i++) {
      crew.men.push({
        art: kind.list[0][0],
        x: crew.x,
        y: crew.y,
        hx: 0,
        hy: 1,
        // the fire he fights, and whether he stands at it with the water on
        to: null,
        spray: false,
        walks: false,
        // his place in the row, about the middle of it
        side: i - (CREW_MEN - 1) / 2,
        fade: 0,
        last: false,
        n: Math.floor(this.rnd() * 65536),
      });
    }
  },

  // A crew's work is done: the firemen go, and the engine drives off.
  endCrew(crew) {
    crew.over = true;
    crew.there = false;
    for (const man of crew.men) {
      man.last = true;
    }
    if (crew.engine) {
      this.dismiss(crew.engine);
      crew.engine = null;
    }
  },

  // Sees to a crew's engine: sends one out from the station where there is none, sends it on
  // when the crew has another fire to go to, and has the firemen get out where it has stopped.
  // An engine that cannot get through (no lane from the station, or it lost its way twice)
  // appears on the road by the fire.
  driveCrew(crew) {
    let engine = crew.engine;
    if (engine && (engine.last || !engine.halt || !this.cars.includes(engine))) {
      engine = crew.engine = null;
    } else if (engine && !engine.route) {
      // it lost its way
      engine.last = true;
      engine = crew.engine = null;
      crew.tries++;
    }
    if (!engine) {
      if (crew.scene < 0 || this.time < crew.retry) {
        return;
      }
      crew.retry = this.time + CREW_LOOK;
      const from = crew.tries < 2 ? crew.home : -1;
      let tiles =
        from >= 0 && from !== crew.scene ? this.routeBy(this.fieldTo([crew.scene]), from) : null;
      // from a station far away it is on the road already, CREW_DRIVE tiles out
      if (tiles && tiles.length > CREW_DRIVE) {
        tiles = tiles.slice(-CREW_DRIVE);
      }
      engine = tiles && tiles.length > 1 ? this.engineOn(tiles) : this.engineAt(crew.scene);
      if (!engine) {
        crew.tries++;
        return;
      }
      engine.crew = crew;
      engine.goal = crew.scene;
      crew.engine = engine;
    } else if (engine.goal !== crew.scene) {
      if (crew.scene < 0 || !this.sendOn(engine, this.fieldTo([crew.scene]))) {
        this.dismiss(engine);
        crew.engine = null;
        return;
      }
      engine.goal = crew.scene;
    }
    if (engine.parked && !crew.there && !crew.unit) {
      const at = this.where(engine, {});
      crew.x = at.x;
      crew.y = at.y;
      this.turnOut(crew);
    }
  },

  // A fire engine put on the first tile of a way to a fire, to stop at the end of it; null where
  // no lane leads on from there.  Nothing is in a crew's engine's way (cars.js), so it needs no
  // room.
  engineOn(tiles) {
    const made = this.maker(true, FIRE_ENGINES);
    const start = made && this.wayOnto(tiles, 0, false);
    if (!start) {
      return null;
    }
    const choice = made.list[0];
    const engine = this.putOn(tiles, 0, start, choice[2], this.rnd() * start.w.len * 0.5);
    engine.art = choice[0];
    engine.len = this.lengthOf(choice[0]);
    engine.fade = 0;
    engine.halt = true;
    engine.nx = this.carNext(engine.k, engine.g, engine.w, engine);
    this.cars.push(engine);
    return engine;
  },

  // A fire engine that appears standing on a road tile.
  engineAt(k) {
    const made = this.maker(true, FIRE_ENGINES);
    const graph = this.carNet[k];
    if (!made || !graph) {
      return null;
    }
    const choice = made.list[0];
    const way = graph.all[Math.floor(this.rnd() * graph.all.length)];
    const engine = this.putOn([k], 0, { k, g: graph, w: way }, choice[2], way.len * 0.5);
    engine.art = choice[0];
    engine.len = this.lengthOf(choice[0]);
    engine.fade = 0;
    engine.halt = true;
    engine.parked = true;
    engine.nx = this.carNext(engine.k, engine.g, engine.w, engine);
    this.cars.push(engine);
    return engine;
  },

  // ----- every tick -----
  // Keeps the crews up with the fires and moves the firemen: each to the fire of his crew's reach
  // that has the fewest of them, to stand off its wall on the crew's side and play water on it;
  // back to the post or the engine when nothing burns there.
  followCrews(seconds) {
    const sim = this.sim;
    const units = sim && sim.ready && sim.crews ? sim.crews : [];
    const newest = units.length ? units[units.length - 1] : null;
    this.crewLook -= seconds;
    if (this.crewLook <= 0 || newest !== this.unitsSeen) {
      this.crewLook = CREW_LOOK;
      this.readCrews();
    }
    let kept = 0;
    for (const crew of this.crewsOut) {
      let left = 0;
      for (const man of crew.men) {
        if (man.last) {
          man.fade -= seconds / FADE;
          man.spray = false;
          if (man.fade <= 0) {
            continue;
          }
        } else {
          man.fade = Math.min(1, man.fade + seconds / FADE);
          this.moveMan(crew, man, seconds);
        }
        crew.men[left++] = man;
      }
      crew.men.length = left;
      if (!crew.over || left) {
        this.crewsOut[kept++] = crew;
      }
    }
    this.crewsOut.length = kept;
  },

  // One fireman, for a number of seconds.
  moveMan(crew, man, seconds) {
    const sim = this.sim;
    if (man.to && (sim.fireOf.get(man.to.key) !== man.to || !crew.near.includes(man.to))) {
      man.to = null;
    }
    if (!man.to) {
      let fewest = Infinity;
      for (const fire of crew.near) {
        if (sim.fireOf.get(fire.key) !== fire) {
          continue;
        }
        const count = crew.men.filter((other) => other.to === fire).length;
        if (count < fewest) {
          fewest = count;
          man.to = fire;
        }
      }
    }
    // where he is to stand
    let gx = crew.x + man.side * CREW_APART;
    let gy = crew.y + 0.3;
    let cx = 0;
    let cy = 0;
    const fire = man.to;
    if (fire) {
      cx = fire.x + fire.w / 2;
      cy = fire.y + fire.d / 2;
      let dx = crew.x - cx;
      let dy = crew.y - cy;
      const far = Math.hypot(dx, dy);
      if (far < 0.01) {
        dx = 0;
        dy = 1;
      } else {
        dx /= far;
        dy /= far;
      }
      // from the middle of what burns out through its wall
      const wall = Math.min(
        Math.abs(dx) > 0.001 ? fire.w / 2 / Math.abs(dx) : Infinity,
        Math.abs(dy) > 0.001 ? fire.d / 2 / Math.abs(dy) : Infinity,
      );
      gx = cx + dx * (wall + CREW_STAND) - dy * man.side * CREW_APART;
      gy = cy + dy * (wall + CREW_STAND) + dx * man.side * CREW_APART;
    }
    const left = Math.hypot(gx - man.x, gy - man.y);
    if (left > 0.04) {
      const step = Math.min(left, CREW_PACE * seconds);
      man.hx = (gx - man.x) / left;
      man.hy = (gy - man.y) / left;
      man.x += man.hx * step;
      man.y += man.hy * step;
      man.walks = true;
      man.spray = false;
      return;
    }
    man.walks = false;
    man.spray = !!fire;
    if (fire) {
      const far = Math.hypot(cx - man.x, cy - man.y) || 1;
      man.hx = (cx - man.x) / far;
      man.hy = (cy - man.y) / far;
    }
  },
};
