// Ships and boats caught by a whirlpool (docs/systems/TORNADO-WHIRLPOOL-NOTES.md, "Ships and
// boats").  The game's swirl (SIMSPR.DLL) catches every ship and boat on the water in a square
// round it (0x1003702c, 0x10036f8c, 0x1003717a), stops it and spins it in (0x10037395): from far
// out it is drawn straight towards the middle; nearer, it goes round as it closes in, the faster
// the nearer; in the middle it fades and is sucked under (message 0x6491d945, sound 251,
// "WhirlpoolSucksUpBoat").  Those still caught when the whirlpool is gone are taken off
// (0x100372bd).  The constants are in rules.js.
import {
  BOAT_HEADINGS,
  WHIRL_CATCH,
  WHIRL_FADE,
  WHIRL_FAR,
  WHIRL_FLOOR_RATE,
  WHIRL_IN,
  WHIRL_IN_FAR,
  WHIRL_MIDDLE,
  WHIRL_SLOW,
  WHIRL_SLOWEST,
  WHIRL_SPIN,
  WHIRL_UNIT,
} from './rules.js';

// Methods of Motion (see ./motion.js).
export const whirledMoving = {
  // The whirlpools that are out (sim/whirlpool.js), and whether each catches craft now (the swirl
  // is in sight and not closing).
  whirlsOut() {
    const pools = (this.sim && this.sim.whirlpools) || [];
    return pools.filter((w) => w.shown);
  },

  // Catches a craft at (x, y) in the first open whirlpool whose square takes it in: its distance
  // (in 256ths of a tile) and angle from the middle, and how much of it is left to see (255).
  whirlCatch(x, y, pools) {
    for (const pool of pools) {
      if (pool.stage !== 'open') {
        continue;
      }
      const dx = x - pool.x;
      const dy = y - pool.y;
      if (Math.abs(dx) * WHIRL_UNIT < WHIRL_CATCH && Math.abs(dy) * WHIRL_UNIT < WHIRL_CATCH) {
        return { pool, r: Math.hypot(dx, dy) * WHIRL_UNIT, a: Math.atan2(dy, dx), left: 255 };
      }
    }
    return null;
  },

  // One step of a caught craft (0x10037395); true once it is sucked under.
  whirlSpin(caught, seconds) {
    const ms = seconds * 1000;
    const us = seconds * 1e6;
    if (caught.r >= WHIRL_MIDDLE) {
      if (caught.r < WHIRL_FAR) {
        caught.r -= Math.max(WHIRL_IN * ms, WHIRL_FLOOR_RATE * seconds);
        const share = Math.max(
          WHIRL_SLOWEST,
          Math.min(1, 1 - (caught.r - WHIRL_MIDDLE) / (WHIRL_FAR - WHIRL_MIDDLE)),
        );
        caught.a += ((WHIRL_SPIN - WHIRL_SLOW) * share + WHIRL_SLOW) * us;
      } else {
        caught.r -= WHIRL_IN_FAR * ms;
      }
      caught.r = Math.max(0, caught.r);
      return false;
    }
    caught.left -= WHIRL_FADE * ms;
    caught.a += WHIRL_SPIN * us;
    return caught.left <= 0;
  },

  // Where a caught craft is: x, y in tiles, the way it faces (round the middle), and its share of
  // being seen.
  whirledAt(caught, out) {
    const r = caught.r / WHIRL_UNIT;
    out.x = caught.pool.x + Math.cos(caught.a) * r;
    out.y = caught.pool.y + Math.sin(caught.a) * r;
    out.dx = -Math.sin(caught.a);
    out.dy = Math.cos(caught.a);
    out.seen = Math.max(0, caught.left) / 255;
    return out;
  },

  // Catches the ships and boats near an open whirlpool, spins in those caught, and takes off those
  // sucked under or left when their whirlpool has gone.  `this.sunk` counts those sucked under,
  // for their sound (app/disasters.js).
  followWhirled(seconds) {
    const pools = this.whirlsOut();
    const spot = { x: 0, y: 0, h: 0, dx: 0, dy: 0, seen: 1 };
    const gone = (caught) => !caught || !pools.includes(caught.pool);
    for (const g of this.harbours || []) {
      const ship = g.ship;
      if (!ship) {
        continue;
      }
      if (ship.caught) {
        if (gone(ship.caught)) {
          g.ship = null;
        } else if (this.whirlSpin(ship.caught, seconds)) {
          g.ship = null;
          this.sunk++;
        }
        continue;
      }
      if (pools.length) {
        this.craftAt(ship, spot);
        ship.caught = this.whirlCatch(spot.x, spot.y, pools);
      }
    }
    if (!this.boats || !this.boats.length) {
      return;
    }
    let kept = 0;
    for (const boat of this.boats) {
      if (boat.caught) {
        if (gone(boat.caught)) {
          continue;
        }
        if (this.whirlSpin(boat.caught, seconds)) {
          this.sunk++;
          continue;
        }
        this.whirledAt(boat.caught, spot);
        boat.x = spot.x;
        boat.y = spot.y;
        const turn = Math.round((Math.atan2(spot.dy, spot.dx) / (2 * Math.PI)) * BOAT_HEADINGS);
        boat.h = ((turn % BOAT_HEADINGS) + BOAT_HEADINGS) % BOAT_HEADINGS;
      } else if (pools.length && !boat.last) {
        boat.caught = this.whirlCatch(boat.x, boat.y, pools);
      }
      this.boats[kept++] = boat;
    }
    this.boats.length = kept;
  },
};
