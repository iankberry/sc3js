// Boats on the water, as the game's street code (STRTSIM.DLL) sends them out: sail boats, tug boats
// and tuna boats on salt water, the Brady Wagon on fresh, out where there is open water near a
// marina, sailing wherever the water lets them (docs/systems/STREET-LIFE-NOTES.md; the constants
// are in rules.js).  They are drawn with the planes and ships (craft.js, craftList).
import { MARINA } from '../sim/growth/parks.js';
import {
  BOATS_MOST,
  BOAT_EVERY,
  BOAT_GRID,
  BOAT_HEADINGS,
  BOAT_LEG,
  BOAT_MAKERS,
  BOAT_MARINA,
  BOAT_OPEN,
  BOAT_ROOM,
  BOAT_SLOW,
  BOAT_TURN,
  SPEED_UNIT,
  STANDING_PIECES,
  wakeOf,
} from './rules.js';

// salt water, in the pollution layer's number for a square of 2 x 2 tiles
const SALT = 0x40000000;

// how long a boat takes to come or go, in seconds (ours)
const BOAT_FADE = 1;

// Methods of Motion (see ./motion.js).
export const boatMoving = {
  // Whether a boat may be on tile (x, y): in the map, all four of its corners under water, and not
  // one of the city's blocked cells, the pier bases and the marinas (the game asks its land layer
  // for water, type 4, and IsCellBlocked: the DirtBag's vt+0x58 and vt+0x160, SIMDIRT.DLL
  // 0x10006830 and 0x1000e4c0; how the land layer decides a tile is water is this project's
  // reading).  The game stops there, so its boats sail through bridge towers, pylons and piers;
  // with `steerRound` (motion.js) a tile with a building on it, or a piece that stands in the water
  // (rules.js STANDING_PIECES), is closed too, and a boat passes under the rest of a bridge.
  boatWater(x, y) {
    const N = this.N;
    if (x < 0 || y < 0 || x >= N || y >= N) {
      return false;
    }
    const city = this.city;
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      if (city.landAt(x + dx, y + dy) >= city.waterAt(x + dx, y + dy)) {
        return false;
      }
    }
    if (city.blockedAt(x, y)) {
      return false;
    }
    return !this.steerRound || this.craftClear(x, y);
  },

  // Whether nothing stands in the water on tile (x, y) for a ship or a boat to go round: no
  // building and no piece of STANDING_PIECES.
  craftClear(x, y) {
    const editor = this.editor;
    if (editor.buildingAt(x, y)) {
      return false;
    }
    const piece = editor.pieceAt(x, y);
    return !piece || !STANDING_PIECES.has(piece.id);
  },

  // Finds where boats may set out: the points of the lattice that are open water (0x10005862), and
  // the marinas.  A point that was in the list keeps its place.  Called by survey().
  boatSurvey() {
    const N = this.N;
    const open = [];
    const run = (x, y, dx, dy, most) => {
      let n = 0;
      for (let i = 1; i <= most && this.boatWater(x + dx * i, y + dy * i); i++) {
        n++;
      }
      return n;
    };
    for (let y = BOAT_GRID >> 1; y < N; y += BOAT_GRID) {
      for (let x = BOAT_GRID >> 1; x < N; x += BOAT_GRID) {
        if (!this.boatWater(x, y)) {
          continue;
        }
        const across = run(x, y, -1, 0, 8) + run(x, y, 1, 0, 7);
        const down = run(x, y, 0, -1, 8) + run(x, y, 0, 1, 7);
        if (across >= BOAT_OPEN && down >= BOAT_OPEN && across + down >= BOAT_ROOM) {
          open.push(y * N + x);
        }
      }
    }
    const kept = (this.boatSpots || []).filter((k) => open.includes(k));
    this.boatSpots = kept.concat(open.filter((k) => !kept.includes(k)));
    this.marinas = this.city.buildings
      .filter((b) => b.fam === MARINA)
      .map((b) => [b.x + (b.w || 1) / 2, b.y + (b.d || 1) / 2]);
  },

  // Whether a boat at (x, y) heading `h` (of BOAT_HEADINGS) has open water one and two tiles ahead
  // (0x10005291: the game asks of the two points alone).  With `steerRound` every tile the way
  // there crosses must be open, so that a boat going across the grid cuts no corner of a pier or a
  // pillar.
  boatAhead(x, y, h) {
    const a = (h * 2 * Math.PI) / BOAT_HEADINGS;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    if (this.steerRound) {
      return this.boatClearLine(x, y, x + 2 * dx, y + 2 * dy);
    }
    return (
      this.boatWater(Math.floor(x + dx), Math.floor(y + dy)) &&
      this.boatWater(Math.floor(x + 2 * dx), Math.floor(y + 2 * dy))
    );
  },

  // Whether every tile the straight line from (x0, y0) to (x1, y1) passes through, after the one it
  // starts on, is open water for a boat.
  boatClearLine(x0, y0, x1, y1) {
    let tx = Math.floor(x0);
    let ty = Math.floor(y0);
    const ex = Math.floor(x1);
    const ey = Math.floor(y1);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const sx = dx > 0 ? 1 : -1;
    const sy = dy > 0 ? 1 : -1;
    // how far along the line (0 to 1) the next edge across x and across y are, and the step
    // between edges
    const stepX = dx ? Math.abs(1 / dx) : Infinity;
    const stepY = dy ? Math.abs(1 / dy) : Infinity;
    let nextX = dx ? (dx > 0 ? tx + 1 - x0 : x0 - tx) * stepX : Infinity;
    let nextY = dy ? (dy > 0 ? ty + 1 - y0 : y0 - ty) * stepY : Infinity;
    for (let i = 0; i < 8 && (tx !== ex || ty !== ey); i++) {
      if (nextX < nextY) {
        tx += sx;
        nextX += stepX;
      } else if (nextY < nextX) {
        ty += sy;
        nextY += stepY;
      } else {
        // through a corner: both tiles beside it must be open too
        if (!this.boatWater(tx + sx, ty) || !this.boatWater(tx, ty + sy)) {
          return false;
        }
        tx += sx;
        ty += sy;
        nextX += stepX;
        nextY += stepY;
      }
      if (!this.boatWater(tx, ty)) {
        return false;
      }
    }
    return true;
  },

  // A new stretch for a boat: its length in tiles and its pace, in tiles a second.
  boatLeg(boat) {
    boat.left = BOAT_LEG[0] + this.rnd() * (BOAT_LEG[1] - BOAT_LEG[0]);
    boat.pace = boat.speed * (BOAT_SLOW + (1 - BOAT_SLOW) * this.rnd());
  },

  // Turns a boat by up to BOAT_TURN headings either way, trying them from one drawn at random
  // upwards and then from the far side (0x100051ca).  False where none is open.
  boatTurn(boat) {
    const from = this.dice(2 * BOAT_TURN + 1) - BOAT_TURN;
    for (let t = from; t <= BOAT_TURN; t++) {
      if (this.boatAhead(boat.x, boat.y, boat.h + t)) {
        boat.h += t;
        return true;
      }
    }
    for (let t = -BOAT_TURN; t < from; t++) {
      if (this.boatAhead(boat.x, boat.y, boat.h + t)) {
        boat.h += t;
        return true;
      }
    }
    return false;
  },

  // Sends a boat out at lattice point k, or returns false.
  launchBoat(k) {
    const N = this.N;
    const x = k % N;
    const y = (k - x) / N;
    const salt = this.city.pollutionWord(x >> 1, y >> 1) & SALT;
    const maker = this.assets.carMakers.get(BOAT_MAKERS[salt ? 0 : 1]);
    if (!maker || !maker.list.length) {
      return false;
    }
    let total = 0;
    for (const [, w] of maker.list) {
      total += w;
    }
    let roll = this.rnd() * total;
    let type = maker.list[maker.list.length - 1][0];
    for (const [t, w] of maker.list) {
      roll -= w;
      if (roll < 0) {
        type = t;
        break;
      }
    }
    const info = this.assets.vehicleInfo.get(type);
    if (!info) {
      return false;
    }
    const boat = {
      x: x + 0.5,
      y: y + 0.5,
      h: 0,
      art: info.id,
      sounds: info.sounds,
      wake: wakeOf(info.length || 0)
        ? (this.assets.vehicleInfo.get(wakeOf(info.length || 0)) || {}).id
        : null,
      speed: info.speed / SPEED_UNIT,
      pace: 0,
      left: 0,
      fade: 0,
      last: false,
      n: Math.floor(this.rnd() * 1000),
    };
    // a heading drawn at random, turned on until the water ahead is open (0x10005161)
    const first = this.dice(BOAT_HEADINGS);
    let found = false;
    for (let i = 0; i < BOAT_HEADINGS && !found; i++) {
      if (this.boatAhead(boat.x, boat.y, first + i)) {
        boat.h = first + i;
        found = true;
      }
    }
    if (!found) {
      return false;
    }
    this.boatLeg(boat);
    this.boats.push(boat);
    return true;
  },

  // Every BOAT_EVERY seconds, a new boat while there are fewer than BOATS_MOST; and every boat
  // sails on.
  followBoats(seconds) {
    const N = this.N;
    this.boatDue -= seconds;
    if (this.boatDue <= 0) {
      this.boatDue = BOAT_EVERY[0] + this.rnd() * (BOAT_EVERY[1] - BOAT_EVERY[0]);
      const alive = this.boats.filter((b) => !b.last).length;
      const spots = this.boatSpots || [];
      for (let i = 0; alive < BOATS_MOST && i < spots.length; i++) {
        const k = spots[i];
        const x = k % N;
        const y = (k - x) / N;
        const near = this.marinas.some(
          ([mx, my]) => (mx - x) * (mx - x) + (my - y) * (my - y) <= BOAT_MARINA * BOAT_MARINA,
        );
        const cell = (px, py) => Math.floor(px / BOAT_GRID) * 1000 + Math.floor(py / BOAT_GRID);
        const taken = this.boats.some((b) => cell(b.x, b.y) === cell(x, y));
        if (!near || taken) {
          continue;
        }
        spots.splice(i, 1);
        spots.push(k);
        this.launchBoat(k);
        break;
      }
    }
    let kept = 0;
    for (const boat of this.boats) {
      // one a whirlpool has caught goes its way (whirled.js)
      if (boat.caught) {
        this.boats[kept++] = boat;
        continue;
      }
      if (boat.last) {
        boat.fade -= seconds / BOAT_FADE;
        if (boat.fade <= 0) {
          continue;
        }
        this.boats[kept++] = boat;
        continue;
      }
      boat.fade = Math.min(1, boat.fade + seconds / BOAT_FADE);
      const a = (boat.h * 2 * Math.PI) / BOAT_HEADINGS;
      const step = boat.pace * seconds;
      const tx = Math.floor(boat.x);
      const ty = Math.floor(boat.y);
      boat.x += Math.cos(a) * step;
      boat.y += Math.sin(a) * step;
      boat.left -= step;
      // on a new tile it looks ahead; at the end of a stretch it turns and sets out on another
      const ahead =
        Math.floor(boat.x) === tx && Math.floor(boat.y) === ty
          ? true
          : this.boatAhead(boat.x, boat.y, boat.h);
      if (!ahead || boat.left <= 0) {
        if (this.boatTurn(boat)) {
          if (boat.left <= 0) {
            this.boatLeg(boat);
          }
        } else {
          boat.last = true;
        }
      }
      this.boats[kept++] = boat;
    }
    this.boats.length = kept;
  },
};
