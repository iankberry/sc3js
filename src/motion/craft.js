// Planes over the airports, ships at the seaports and helicopters over the city
// (docs/systems/PORTS-NOTES.md).  What the game gives: its air traffic manager (AIRTRMGR.IXF)
// keeps at most 3 planes to a runway, of the DC-3, the prop plane, the military jet and the
// bomber; a runway is used when it is at least 5 tiles long with 9 tiles of map beyond its far
// end; when a city opens some of its planes stand parked (from 1 to a third of the runway's
// length), the first comes in after 10 seconds and the next every 20 to 40.  Each group of piers
// sends one ship at a time, every 2 to 6 minutes, by the sea map's way from a berth past the
// pier's end (sim/transport/ports.js seaWay): a tanker, with a garbage barge while the city ships
// its garbage out and the battleship while a Military Base stands (VCLPROD.IXF 1020 to 1023); the
// ship comes in, lies off the berth, turns about and sails out (rules.js says how, from the game's
// code). Helicopters (AIRTRMGR.IXF record 2) wander over the city by the game's own rules
// (motion/rules.js).  How a plane comes in, lands, taxis, parks and takes off is not in what has
// been read of the game's code: those ways, heights and paces are this project's (the estimates
// are listed in the notes).
import {
  CRAFT_ALT,
  CRAFT_CLIMB,
  CRAFT_FIRST,
  CRAFT_GAP,
  CRAFT_TAXI,
  HELI_ALT,
  HELI_CLIMB,
  HELI_FIRST_IN,
  HELI_FRAMES,
  HELI_IN,
  HELI_LEAVE,
  HELI_MAKER,
  HELI_NEAR,
  HELI_POP,
  HELI_POP_STEP,
  HELI_ROUND,
  HELI_STEP,
  HELI_TRY,
  HELI_TURNS,
  HELI_YEAR,
  MILITARY_BASE,
  PLANES_MOST,
  PLANE_MAKER,
  RUNWAY_ROOM,
  SHIP_AGAIN,
  SHIP_DIRS,
  SHIP_EVERY,
  SHIP_FIRST,
  SHIP_GROUP,
  SHIP_MAKERS,
  SHIP_OUT,
  SHIP_PATH,
  SHIP_PIER_WALK,
  SHIP_READY,
  SHIP_SIDE,
  SHIP_STAY,
  SHIP_STOP,
  SHIP_TURN,
  SHIP_WAY,
  SPEED_UNIT,
  WAKE_FRAMES,
  WAKE_STEP,
  wakeOf,
} from './rules.js';
import { EXPORT_GARBAGE } from '../city/neighbors.js';
import { AIRPORT, SEAPORT, portParts } from '../sim/transport/ports.js';

const CRAFT_FADE = 1;

// A route: points { x, y, h, v } (tiles, height in steps of land, pace in tiles a second on the
// way to that point), with the distance to each.
const route = (points) => {
  const at = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    at.push(at[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, (b.h - a.h) * 0.25));
  }
  return { points, at, len: at[at.length - 1] };
};

// Methods of Motion (see ./motion.js).
export const craftMoving = {
  // ----- where they can go -----
  // The runways and the piers as they stand now, and what is kept for them.
  craftSurvey() {
    const { city, N } = this;
    const stamp = city.buildings.length * 7 + this.editor.changes;
    if (stamp === this.craftStamp) {
      return;
    }
    this.craftStamp = stamp;
    const parts = (this.portPieces = this.portPieces || portParts(this.assets));
    // what lies flat on the ground of a port: the runways
    this.flatPieces = parts.flat;
    // the water a ship goes round (boats.js craftClear), where it steers round what stands there
    this.craftClosed = null;
    if (this.steerRound) {
      const closed = (this.craftClosed = new Uint8Array(N * N));
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          closed[y * N + x] = this.craftClear(x, y) ? 0 : 1;
        }
      }
    }
    if (!parts.ok) {
      this.runways = [];
      this.harbours = [];
      return;
    }
    const kind = new Map();
    for (const b of city.buildings) {
      if (b.fam === AIRPORT || b.fam === SEAPORT) {
        kind.set(b.y * N + b.x, { type: parts.type.get(b.id) || 0, b });
      }
    }
    const typeAt = (x, y) =>
      x < 0 || y < 0 || x >= N || y >= N ? 0 : (kind.get(y * N + x) || { type: 0 }).type;
    // runways: lines of runway pieces, with the landing strip two rows to one side
    const old = new Map((this.runways || []).map((r) => [r.key, r]));
    const runways = [];
    const seen = new Set();
    for (const [k, { type, b }] of kind) {
      if (type !== 1 || seen.has(k)) {
        continue;
      }
      const x = k % N;
      const y = (k - x) / N;
      if (typeAt(x - 1, y) === 1 || typeAt(x, y - 1) === 1) {
        continue;
      }
      const ux = typeAt(x + 1, y) === 1 ? 1 : 0;
      const uy = ux ? 0 : 1;
      let len = 1;
      while (typeAt(x + ux * len, y + uy * len) === 1) {
        seen.add((y + uy * len) * N + x + ux * len);
        len++;
      }
      // the far end needs room beyond it on the map
      const fx = x + ux * (len - 1 + RUNWAY_ROOM);
      const fy = y + uy * (len - 1 + RUNWAY_ROOM);
      if (len < 5 || fx > N - 1 || fy > N - 1) {
        continue;
      }
      // the side the strip is on
      let side = 0;
      for (const s of [1, -1]) {
        if (typeAt(x + uy * s * 2, y + ux * s * 2) === 2 || typeAt(x + uy * s, y + ux * s) === 3) {
          side = s;
        }
      }
      const key = k + ':' + len;
      const was = old.get(key);
      runways.push(
        was || {
          key,
          x: x + 0.5,
          y: y + 0.5,
          ux,
          uy,
          len,
          side: side || 1,
          strip: side ? 2 : 0,
          z: b.z,
          planes: [],
          due: this.time + CRAFT_FIRST,
          opened: false,
        },
      );
    }
    this.runways = runways;
    // piers: a seaport to each pier tile with no other in its row or column within 10 tiles, in
    // the order the buildings stand in the city's list (0x1000fba1)
    const kept = this.harbours || [];
    const harbours = [];
    for (const [k, { type }] of kind) {
      if (type !== 9) {
        continue;
      }
      const x = k % N;
      const y = (k - x) / N;
      if (
        harbours.some(
          (h) =>
            (h.x === x || h.y === y) &&
            Math.abs(h.x - x) <= SHIP_GROUP &&
            Math.abs(h.y - y) <= SHIP_GROUP,
        )
      ) {
        continue;
      }
      const was = kept.find((h) => h.x === x && h.y === y);
      if (was) {
        // the way is found again from the sea map as it is now
        was.way = undefined;
        harbours.push(was);
        continue;
      }
      harbours.push({
        x,
        y,
        berth: this.berthOf(x, y, typeAt),
        way: undefined,
        ship: null,
        due: this.time + SHIP_FIRST[0] + this.rnd() * (SHIP_FIRST[1] - SHIP_FIRST[0]),
        opened: false,
      });
    }
    this.harbours = harbours;
  },

  // The berth of the seaport at pier tile (x, y) (0x1000fece): [x, y], or null where no pier base
  // is found.
  berthOf(x, y, typeAt) {
    for (let i = 0; i < SHIP_DIRS.length; i++) {
      const [dx, dy] = SHIP_DIRS[i];
      let tx = x;
      let ty = y;
      for (let n = 0; n < SHIP_PIER_WALK; n++) {
        tx += dx;
        ty += dy;
        const type = typeAt(tx, ty);
        if (type === 8) {
          return [tx + SHIP_OUT[i], ty + SHIP_SIDE[i]];
        }
        if (type !== 9) {
          break;
        }
      }
    }
    return null;
  },

  // ----- planes -----
  // the point i tiles along a runway's row r (0 the runway, 2 the strip)
  runwayPoint(r, i, row) {
    return {
      x: r.x + r.ux * i + r.uy * r.side * row,
      y: r.y + r.uy * i + r.ux * r.side * row,
    };
  },

  // the places planes are parked at: every third tile of the strip
  parkSpots(r) {
    const spots = [];
    for (let i = 1; i < r.len - 1 && spots.length < PLANES_MOST; i += 3) {
      spots.push(i);
    }
    return spots;
  },

  newPlane(r, state, spot) {
    const maker = this.assets.airMakers && this.assets.airMakers.get(PLANE_MAKER);
    const list = (maker && maker.list) || [];
    if (!list.length) {
      return null;
    }
    const type = list[Math.floor(this.rnd() * list.length)];
    const info = this.assets.vehicleInfo.get(type);
    if (!info) {
      return null;
    }
    const plane = {
      art: info.id,
      sounds: info.sounds,
      speed: Math.max(0.5, info.speed / SPEED_UNIT),
      spot,
      state,
      fade: 1,
      n: Math.floor(this.rnd() * 1000),
    };
    r.planes.push(plane);
    return plane;
  },

  // a plane comes in over the near end, lands, rolls to the far end, and taxis back along the
  // strip to its place
  landing(r, plane) {
    const z = r.z;
    const v = plane.speed;
    const near = this.runwayPoint(r, -CRAFT_CLIMB, 0);
    const touch = this.runwayPoint(r, 0, 0);
    const end = this.runwayPoint(r, r.len - 1, 0);
    const turn = this.runwayPoint(r, r.len - 1, r.strip);
    const park = this.runwayPoint(r, plane.spot, r.strip);
    plane.route = route([
      { ...near, h: z + CRAFT_ALT, v },
      { ...touch, h: z, v },
      { ...end, h: z, v: (v + CRAFT_TAXI) / 2 },
      { ...turn, h: z, v: CRAFT_TAXI },
      { ...park, h: z, v: CRAFT_TAXI },
    ]);
    plane.s = 0;
    plane.state = 'landing';
    plane.fade = 0;
    plane.fadeIn = true;
    plane.fadeOut = false;
  },

  // a parked plane taxis along the strip to the near end, takes off along the runway and climbs
  // away beyond the far end
  takeOff(r, plane) {
    const z = r.z;
    const v = plane.speed;
    const park = this.runwayPoint(r, plane.spot, r.strip);
    const back = this.runwayPoint(r, 0, r.strip);
    const start = this.runwayPoint(r, 0, 0);
    const lift = this.runwayPoint(r, r.len - 1, 0);
    const away = this.runwayPoint(r, r.len - 1 + CRAFT_CLIMB, 0);
    const gone = this.runwayPoint(r, r.len - 1 + CRAFT_CLIMB * 3, 0);
    plane.route = route([
      { ...park, h: z, v: CRAFT_TAXI },
      { ...back, h: z, v: CRAFT_TAXI },
      { ...start, h: z, v: CRAFT_TAXI },
      { ...lift, h: z, v: (v + CRAFT_TAXI) / 2 },
      { ...away, h: z + CRAFT_ALT, v },
      { ...gone, h: z + CRAFT_ALT * 1.5, v },
    ]);
    plane.s = 0;
    plane.state = 'leaving';
    plane.fadeIn = false;
    plane.fadeOut = true;
  },

  followPlanes(seconds) {
    for (const r of this.runways) {
      const spots = this.parkSpots(r);
      if (!r.opened) {
        // the planes standing when the city opens
        r.opened = true;
        // (one place is kept for the first to come in)
        const most = Math.max(1, Math.min(spots.length - 1, Math.floor(r.len / 3)));
        const count = 1 + Math.floor(this.rnd() * most);
        for (let i = 0; i < count && i < spots.length; i++) {
          const plane = this.newPlane(r, 'parked', spots[i]);
          if (plane) {
            plane.rest = 0;
          }
        }
      }
      if (this.time >= r.due) {
        r.due = this.time + CRAFT_GAP[0] + this.rnd() * (CRAFT_GAP[1] - CRAFT_GAP[0]);
        const parked = r.planes.filter((p) => p.state === 'parked');
        const free = spots.filter((i) => !r.planes.some((p) => p.spot === i));
        // the first comes in; after that one taken off as often as one comes in
        const first = !r.called;
        r.called = true;
        if (
          parked.length &&
          (r.planes.length >= PLANES_MOST || !free.length || (!first && this.rnd() < 0.5))
        ) {
          this.takeOff(r, parked[Math.floor(this.rnd() * parked.length)]);
        } else if (r.planes.length < PLANES_MOST && free.length) {
          const plane = this.newPlane(r, 'landing', free[Math.floor(this.rnd() * free.length)]);
          if (plane) {
            this.landing(r, plane);
          }
        }
      }
      for (const plane of r.planes) {
        if (plane.state === 'parked') {
          continue;
        }
        this.along(plane, seconds);
        if (plane.s >= plane.route.len) {
          plane.state = plane.state === 'landing' ? 'parked' : 'gone';
        }
      }
      r.planes = r.planes.filter((p) => p.state !== 'gone');
    }
  },

  // moves a plane or ship along its route, at each part's pace, fading in at the start and out at
  // the end
  along(craft, seconds) {
    const { points, at, len } = craft.route;
    let i = 1;
    while (i < at.length - 1 && at[i] <= craft.s) {
      i++;
    }
    const a = points[i - 1];
    const b = points[i];
    const share = at[i] > at[i - 1] ? (craft.s - at[i - 1]) / (at[i] - at[i - 1]) : 1;
    const pace = a.v + (b.v - a.v) * Math.max(0, Math.min(1, share));
    craft.s = Math.min(len, craft.s + Math.max(0.05, pace || b.v) * seconds);
    const fromStart = craft.s / Math.max(0.01, (pace || 1) * CRAFT_FADE);
    const toEnd = (len - craft.s) / Math.max(0.01, (pace || 1) * CRAFT_FADE);
    craft.fade = Math.min(1, craft.fadeIn ? fromStart : 1, craft.fadeOut ? toEnd : 1);
  },

  // ----- ships -----
  // A seaport's way to the sea (0x1000fece): its berth's way to the map's edge by the sea map,
  // its first SHIP_WAY tiles, or null where there is none or it is under SHIP_PATH tiles.  Where
  // ships steer round what stands in the water (motion.js steerRound), the way is found again
  // with those tiles closed, and the game's taken only where that finds none: whether a seaport
  // has ships at all is still the game's way's to say.
  shipWay(g) {
    if (g.way !== undefined) {
      return g.way;
    }
    const sim = this.sim;
    const fits = (way) => (way && way.length >= SHIP_PATH ? way : null);
    const way =
      g.berth && sim && sim.seaWay ? fits(sim.seaWay(g.berth[0], g.berth[1], SHIP_WAY)) : null;
    const round =
      way && this.craftClosed
        ? fits(sim.seaWay(g.berth[0], g.berth[1], SHIP_WAY, this.craftClosed))
        : null;
    g.way = round || way;
    return g.way;
  },

  // The points a ship passes from index `from` to index `to` of a way (either way round), each
  // put where the game's window of four tiles of the way puts it: the middle of the tile, eased
  // towards the next three.
  shipPoints(way, from, to, pace) {
    const { N, city } = this;
    const at = (i) => {
      const k = way[Math.max(0, Math.min(way.length - 1, i))];
      const x = k % N;
      return [x, (k - x) / N];
    };
    const points = [];
    const step = to >= from ? 1 : -1;
    for (let i = from; step > 0 ? i <= to : i >= to; i += step) {
      let sx = 0;
      let sy = 0;
      for (let j = 0; j < 4; j++) {
        const [x, y] = at(i + (j - 1) * step);
        sx += x;
        sy += y;
      }
      const [tx, ty] = at(i);
      points.push({ x: sx / 4 + 0.5, y: sy / 4 + 0.5, h: city.waterAt(tx, ty), v: pace });
    }
    if (points.length < 2) {
      points.push({ ...points[0] });
    }
    return points;
  },

  // The ship a seaport sends (0x1000fcf0): its type by the producer the two bits pick, or null.
  shipMade() {
    const sim = this.sim;
    // the game's two bits: garbage shipped out, and a Military Base standing
    const barge = !!(sim && sim.dealOf && sim.dealOf(EXPORT_GARBAGE));
    const navy = this.city.buildings.some((b) => b.fam === MILITARY_BASE);
    const maker = this.assets.carMakers.get(SHIP_MAKERS[(barge ? 1 : 0) | (navy ? 2 : 0)]);
    if (!maker || !maker.list.length) {
      return null;
    }
    let total = 0;
    for (const [, w] of maker.list) {
      total += w;
    }
    let pick = this.rnd() * total;
    let type = maker.list[0][0];
    for (const [t, w] of maker.list) {
      pick -= w;
      if (pick < 0) {
        type = t;
        break;
      }
    }
    const info = this.assets.vehicleInfo.get(type);
    if (!info) {
      return null;
    }
    const full = info.speed / SPEED_UNIT;
    const wake = wakeOf(info.length || 0);
    return {
      type,
      art: info.id,
      sounds: info.sounds,
      wake: wake ? (this.assets.vehicleInfo.get(wake) || {}).id : null,
      length: info.length || 0,
      pace: full * (0.5 + 0.5 * this.rnd()),
      n: Math.floor(this.rnd() * 1000),
    };
  },

  // Turns a ship about at the 7th tile of its way and lays the way out ahead of it (0x1000f237).
  shipTurn(ship) {
    const way = ship.way;
    ship.route = route(this.shipPoints(way, SHIP_TURN, way.length - 1, ship.pace));
    ship.s = 0;
    ship.state = 'turned';
    ship.stay = SHIP_STAY[0] + this.rnd() * (SHIP_STAY[1] - SHIP_STAY[0]);
    ship.fadeIn = false;
    ship.fadeOut = true;
    ship.fade = 1;
  },

  followShips(seconds) {
    for (const g of this.harbours) {
      // when it is made, one time in two a ship lies ready to leave (0x100100c5)
      if (!g.opened) {
        g.opened = true;
        const way = this.shipWay(g);
        if (way && Math.floor(this.rnd() * SHIP_READY) !== 0) {
          const ship = this.shipMade();
          if (ship) {
            ship.way = way;
            this.shipTurn(ship);
            g.ship = ship;
          }
        }
      }
      const ship = g.ship;
      if (ship && !ship.caught) {
        if (ship.stay > 0) {
          ship.stay -= seconds;
          if (ship.stay <= 0) {
            if (ship.state === 'berthed') {
              this.shipTurn(ship);
            } else {
              ship.state = 'out';
              ship.stay = 0;
            }
          }
        } else {
          this.along(ship, seconds);
          if (ship.s >= ship.route.len) {
            if (ship.state === 'out') {
              g.ship = null;
            } else {
              ship.state = 'berthed';
              ship.stay = SHIP_STAY[0] + this.rnd() * (SHIP_STAY[1] - SHIP_STAY[0]);
            }
          }
        }
      }
      if (this.time < g.due) {
        continue;
      }
      // the seaport's clock (0x10010211): a way looked for where there is none; a ship sent if
      // its own is gone
      const way = this.shipWay(g);
      if (!way) {
        g.due = this.time + SHIP_AGAIN;
        continue;
      }
      g.due = this.time + SHIP_EVERY[0] + this.rnd() * (SHIP_EVERY[1] - SHIP_EVERY[0]);
      if (g.ship) {
        continue;
      }
      const made = this.shipMade();
      if (!made) {
        continue;
      }
      // in from the far end of the way to 6 tiles and its length from the berth (0x1000f436)
      const stop = Math.min(way.length - 1, SHIP_STOP + (made.length >> 8));
      g.ship = {
        ...made,
        way,
        route: route(this.shipPoints(way, way.length - 1, stop, made.pace)),
        s: 0,
        fade: 0,
        fadeIn: true,
        fadeOut: false,
        stay: 0,
        state: 'in',
      };
    }
  },

  // ----- helicopters -----
  // How many helicopters may fly over a city of `pop` people (STRTSIM.DLL 0x100150fc).
  helicoptersMost(pop) {
    const maker = this.assets.airMakers && this.assets.airMakers.get(HELI_MAKER);
    if (!maker || !maker.list.length) {
      return 0;
    }
    let n = (pop >= HELI_POP[0] ? 1 : 0) + (pop >= HELI_POP[1] ? 1 : 0);
    if (pop > HELI_POP[1]) {
      n += Math.floor((pop - HELI_POP[1]) / HELI_POP_STEP);
    }
    return Math.min(n, maker.most);
  },

  // a point at random at least `inset` tiles inside the map
  heliPoint(inset) {
    const span = Math.max(0, this.N - 2 * inset);
    return { x: inset + this.rnd() * span, y: inset + this.rnd() * span };
  },

  // a point just inside one of the map's edges: 0 the low x side, 1 the low y side, 2 the high x
  // side, 3 the high y side (0x1000705f)
  heliEdge(edge) {
    const { N } = this;
    const along = 0.5 + this.rnd() * (N - 1);
    const near = 0.02;
    return edge === 0
      ? { x: near, y: along }
      : edge === 1
        ? { x: along, y: near }
        : edge === 2
          ? { x: N - near, y: along }
          : { x: along, y: N - near };
  },

  newHelicopter() {
    const type = this.assets.airMakers.get(HELI_MAKER).list[0];
    const info = this.assets.vehicleInfo.get(type);
    if (!info) {
      return;
    }
    const at = this.heliEdge(Math.floor(this.rnd() * 4));
    const heli = {
      art: info.id,
      sounds: info.sounds,
      speed: Math.max(0.5, info.speed / SPEED_UNIT),
      x: at.x,
      y: at.y,
      h: this.heliGround(at.x, at.y) + HELI_ALT,
      dx: 0,
      dy: 0,
      to: this.heliPoint(HELI_FIRST_IN),
      round: null,
      leaving: false,
      fade: 0,
      n: Math.floor(this.rnd() * 1000),
    };
    this.helis.push(heli);
  },

  // the land or water under a point, in steps of land
  heliGround(x, y) {
    const { N, city } = this;
    const tx = Math.max(0, Math.min(N - 1, Math.floor(x)));
    const ty = Math.max(0, Math.min(N - 1, Math.floor(y)));
    return Math.max(city.landAt(tx, ty), city.waterAt(tx, ty));
  },

  // What a helicopter does when it gets where it was going (0x100073a4).
  heliArrived(heli) {
    const { N } = this;
    if (heli.leaving) {
      heli.gone = true;
      return;
    }
    if (Math.floor(this.rnd() * HELI_LEAVE) === 0) {
      // off to the edge it is heading for (0x10007283)
      heli.leaving = true;
      const ax = Math.abs(heli.dx) >= Math.abs(heli.dy);
      const edge = ax ? (heli.dx < 0 ? 0 : 2) : heli.dy < 0 ? 1 : 3;
      const out = this.heliEdge(edge);
      // it goes straight on, keeping to the edge's line
      heli.to = ax ? { x: out.x, y: heli.y } : { x: heli.x, y: out.y };
      return;
    }
    if (heli.x < 0 || heli.y < 0 || heli.x >= N || heli.y >= N) {
      heli.gone = true;
      return;
    }
    if (this.rnd() < 0.5) {
      heli.to = this.heliPoint(HELI_IN);
      return;
    }
    // round a point 2 to 8 tiles off towards the middle of the map (0x10007174)
    const off = () => HELI_ROUND[0] + this.rnd() * (HELI_ROUND[1] - HELI_ROUND[0]);
    const cx = heli.x + (heli.x > N / 2 ? -off() : off());
    const cy = heli.y + (heli.y > N / 2 ? -off() : off());
    const r = Math.max(0.5, Math.hypot(heli.x - cx, heli.y - cy));
    const turns = HELI_TURNS[0] + this.rnd() * (HELI_TURNS[1] - HELI_TURNS[0]);
    heli.round = {
      cx,
      cy,
      r,
      a: Math.atan2(heli.y - cy, heli.x - cx),
      left: turns * 2 * Math.PI,
      way: this.rnd() < 0.5 ? 1 : -1,
    };
  },

  followHelicopters(seconds) {
    const sim = this.sim;
    if (this.time >= this.heliDue) {
      this.heliDue = this.time + HELI_TRY[0] + this.rnd() * (HELI_TRY[1] - HELI_TRY[0]);
      const pop = sim && sim.stats ? sim.stats.pop : 0;
      const year = sim && sim.date ? sim.date.y : 0;
      if (year >= HELI_YEAR && this.helis.length < this.helicoptersMost(pop)) {
        this.newHelicopter();
      }
    }
    for (const heli of this.helis) {
      const step = heli.speed * seconds;
      const wx = heli.x;
      const wy = heli.y;
      if (heli.round) {
        const o = heli.round;
        const da = Math.min(o.left, step / o.r);
        o.a += da * o.way;
        o.left -= da;
        heli.x = o.cx + Math.cos(o.a) * o.r;
        heli.y = o.cy + Math.sin(o.a) * o.r;
        if (o.left <= 0) {
          heli.round = null;
          this.heliArrived(heli);
        }
      } else {
        const ex = heli.to.x - heli.x;
        const ey = heli.to.y - heli.y;
        const d = Math.hypot(ex, ey);
        if (d <= Math.max(step, HELI_NEAR)) {
          heli.x = heli.to.x;
          heli.y = heli.to.y;
          this.heliArrived(heli);
        } else {
          heli.x += (ex / d) * step;
          heli.y += (ey / d) * step;
        }
      }
      if (heli.x !== wx || heli.y !== wy) {
        heli.dx = heli.x - wx;
        heli.dy = heli.y - wy;
      }
      // it keeps its height over the ground, climbing or coming down at its own pace
      const want = this.heliGround(heli.x, heli.y) + HELI_ALT;
      const climb = HELI_CLIMB * seconds;
      heli.h += Math.max(-climb, Math.min(climb, want - heli.h));
      // it fades in as it comes over the edge and out as it leaves
      const edge = Math.min(heli.x, heli.y, this.N - heli.x, this.N - heli.y) / heli.speed;
      heli.fade = Math.max(0, Math.min(1, edge / CRAFT_FADE));
    }
    this.helis = this.helis.filter((h) => !h.gone);
  },

  // Planes, ships and helicopters move on.
  followCraft(seconds) {
    this.craftSurvey();
    this.followPlanes(seconds);
    this.followShips(seconds);
    this.followHelicopters(seconds);
    this.followBoats(seconds);
    this.followWhirled(seconds);
  },

  // ----- where they are -----
  // Sets out.x, out.y, out.h (height in steps of land), out.dx, out.dy for a plane or ship.
  craftAt(craft, out) {
    if (craft.caught) {
      this.whirledAt(craft.caught, out);
      const x = Math.max(0, Math.min(this.N - 1, Math.floor(out.x)));
      const y = Math.max(0, Math.min(this.N - 1, Math.floor(out.y)));
      out.h = this.city.waterAt(x, y);
      return out;
    }
    if (craft.state === 'parked') {
      const r = craft.runway;
      out.x = r.x + r.ux * craft.spot + r.uy * r.side * r.strip;
      out.y = r.y + r.uy * craft.spot + r.ux * r.side * r.strip;
      out.h = r.z;
      out.dx = -r.ux;
      out.dy = -r.uy;
      return out;
    }
    const { points, at } = craft.route;
    let i = 1;
    while (i < at.length - 1 && at[i] <= craft.s) {
      i++;
    }
    const a = points[i - 1];
    const b = points[i];
    const share = at[i] > at[i - 1] ? Math.min(1, (craft.s - at[i - 1]) / (at[i] - at[i - 1])) : 1;
    out.x = a.x + (b.x - a.x) * share;
    out.y = a.y + (b.y - a.y) * share;
    out.h = a.h + (b.h - a.h) * share;
    out.dx = b.x - a.x;
    out.dy = b.y - a.y;
    return out;
  },

  // Each plane, ship, boat and helicopter that carries a sound (its record's three numbers, as
  // VATTRIB gives them: an aircraft's loop, the ship's), for the sound engine (app/audio.js,
  // sound/vehicles.js): { key, sounds, x, y, h, ground }, heights in steps of land.  An aircraft
  // tells the game's sound engine how high it is (STRTSIM.DLL 0x10018750, event 6), which hears
  // it only well clear of the ground.
  craftHeard() {
    const list = [];
    const spot = { x: 0, y: 0, h: 0, dx: 0, dy: 0 };
    const heard = (craft) => craft.sounds && craft.sounds.some(Boolean);
    for (const r of this.runways || []) {
      for (const plane of r.planes) {
        if (heard(plane)) {
          plane.runway = r;
          this.craftAt(plane, spot);
          list.push({
            key: plane,
            sounds: plane.sounds,
            x: spot.x,
            y: spot.y,
            h: spot.h,
            ground: r.z,
          });
        }
      }
    }
    for (const g of this.harbours || []) {
      if (g.ship && heard(g.ship)) {
        this.craftAt(g.ship, spot);
        list.push({
          key: g.ship,
          sounds: g.ship.sounds,
          x: spot.x,
          y: spot.y,
          h: spot.h,
          ground: spot.h,
        });
      }
    }
    for (const boat of this.boats || []) {
      if (heard(boat)) {
        const x = Math.max(0, Math.min(this.N - 1, Math.floor(boat.x)));
        const y = Math.max(0, Math.min(this.N - 1, Math.floor(boat.y)));
        const h = this.city.waterAt(x, y);
        list.push({ key: boat, sounds: boat.sounds, x: boat.x, y: boat.y, h, ground: h });
      }
    }
    for (const heli of this.helis || []) {
      if (heard(heli)) {
        const ground = Math.min(heli.h, this.heliGround(heli.x, heli.y));
        list.push({ key: heli, sounds: heli.sounds, x: heli.x, y: heli.y, h: heli.h, ground });
      }
    }
    return list;
  },

  // Everything to draw: { x, y, h, dx, dy, ground, art, frame, fade, afloat } for each plane, ship,
  // boat and helicopter, with the wake behind a ship or boat under way; afloat for what is on the
  // water.
  craftList() {
    const list = [];
    const spot = { x: 0, y: 0, h: 0, dx: 0, dy: 0 };
    for (const r of this.runways || []) {
      for (const plane of r.planes) {
        plane.runway = r;
        this.craftAt(plane, spot);
        list.push({ ...spot, ground: r.z, art: plane.art, fade: plane.fade });
      }
    }
    for (const g of this.harbours || []) {
      const ship = g.ship;
      if (!ship) {
        continue;
      }
      this.craftAt(ship, spot);
      const fade = ship.caught ? ship.fade * spot.seen : ship.fade;
      const moving = ship.stay <= 0 && !ship.caught;
      if (moving && ship.wake) {
        const n = Math.hypot(spot.dx, spot.dy) || 1;
        list.push({
          ...spot,
          x: spot.x - (spot.dx / n) * 0.6,
          y: spot.y - (spot.dy / n) * 0.6,
          ground: spot.h,
          art: ship.wake,
          frame: Math.floor(this.time / WAKE_STEP + ship.n) % WAKE_FRAMES,
          fade: ship.fade,
          afloat: true,
        });
      }
      list.push({ ...spot, ground: spot.h, art: ship.art, fade, afloat: true });
    }
    // the boats (boats.js), with a wake behind
    for (const boat of this.boats || []) {
      const a = (boat.h * 2 * Math.PI) / 32;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const x = Math.max(0, Math.min(this.N - 1, Math.floor(boat.x)));
      const y = Math.max(0, Math.min(this.N - 1, Math.floor(boat.y)));
      const h = this.city.waterAt(x, y);
      const fade = boat.caught ? boat.fade * (Math.max(0, boat.caught.left) / 255) : boat.fade;
      if (boat.wake && !boat.caught) {
        list.push({
          x: boat.x - dx * 0.6,
          y: boat.y - dy * 0.6,
          h,
          dx,
          dy,
          ground: h,
          art: boat.wake,
          frame: Math.floor(this.time / WAKE_STEP + boat.n) % WAKE_FRAMES,
          fade: boat.fade,
          afloat: true,
        });
      }
      list.push({ x: boat.x, y: boat.y, h, dx, dy, ground: h, art: boat.art, fade, afloat: true });
    }
    for (const heli of this.helis || []) {
      list.push({
        x: heli.x,
        y: heli.y,
        h: heli.h,
        dx: heli.dx,
        dy: heli.dy,
        ground: Math.min(heli.h, this.heliGround(heli.x, heli.y)),
        art: heli.art,
        frame: Math.floor(this.time / HELI_STEP + heli.n) % HELI_FRAMES,
        fade: heli.fade,
      });
    }
    return list;
  },
};
