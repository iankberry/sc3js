// Build mode's highway bridges: a highway drawn straight across water crosses it on a bridge, a
// lane at a time, as the game's HWAY_GRND_Bridges.txt lays one.  docs/systems/HIGHWAY-NOTES.md has the
// pieces and the banks as the bundled cities hold them.
import {
  HIGHWAY,
  HIGHWAY_BANK,
  HIGHWAY_BRIDGE,
  HIGHWAY_BRIDGE_IDS,
  HIGHWAY_BRIDGE_LEAST,
} from './highway-tables.js';
import { BANK_REACH, DISCONTINUED, STEEPEST } from './tables.js';

const HIGHWAY_BRIDGE_ENDS = 'a highway bridge has to start and end on dry land';

// the pieces of a highway bridge that run along x; the others run along y
const BRIDGE_ALONG_X = new Set(
  HIGHWAY_BRIDGE.x.flatMap((lane) => Object.values(lane).map(([id]) => id)),
);

// the pieces on the banks
const BRIDGE_ENDS = new Set(
  [...HIGHWAY_BRIDGE.x, ...HIGHWAY_BRIDGE.y].flatMap((lane) => [lane.start[0], lane.end[0]]),
);

// Methods of Editor (see ./editor.js).
export const highwayBridgeEditing = {
  // ----- highway bridges -----
  // The water a straight highway line would cross.  Returns { places, runs }: `places` are the
  // steps of the line from low to high, each [the tile of the lane on the lower side, the other
  // lane's], and `runs` the stretches of water as [first, last] places.  A place is water when
  // either of its tiles is wet and holds no highway; a stretch takes in one more place at each end
  // when that place has a corner at the water's level, as a road's bridge does, and stretches with
  // nothing but such shore between them are one.
  highwayWater(line) {
    const half = line.tiles.length / 2;
    const [ux, uy] = line.alongX ? [1, 0] : [0, 1];
    const order = (p, q) => (p[0] - q[0]) * ux + (p[1] - q[1]) * uy;
    const lanes = [line.tiles.slice(0, half).sort(order), line.tiles.slice(half).sort(order)];
    const cross = ([x, y]) => (line.alongX ? y : x);
    if (half && cross(lanes[0][0]) > cross(lanes[1][0])) {
      lanes.reverse();
    }
    const places = lanes[0].map((tile, i) => [tile, lanes[1][i]]);
    const open = ([x, y]) => this.inside(x, y) && this.wet(x, y) && !this.highwayAt(x, y);
    const shore = (place) =>
      place.every(
        ([x, y]) =>
          this.inside(x, y) &&
          !this.buildingAt(x, y) &&
          (!this.pieceAt(x, y) || !!this.plainLane(x, y)),
      ) && place.some(([x, y]) => this.touchesWater(x, y));
    const runs = [];
    for (let i = 0; i < places.length; i++) {
      if (!places[i].some(open)) {
        continue;
      }
      let j = i;
      while (j + 1 < places.length && places[j + 1].some(open)) {
        j++;
      }
      runs.push([i, j]);
      i = j;
    }
    for (let r = runs.length - 1; r > 0; r--) {
      let between = true;
      for (let k = runs[r - 1][1] + 1; k < runs[r][0]; k++) {
        between = between && shore(places[k]);
      }
      if (between) {
        runs[r - 1][1] = runs[r][1];
        runs.splice(r, 1);
      }
    }
    for (const run of runs) {
      if (run[0] >= 2 && shore(places[run[0] - 1])) {
        run[0]--;
      }
      if (run[1] + 2 < places.length && shore(places[run[1] + 1])) {
        run[1]++;
      }
    }
    return { places, runs };
  },

  // The pieces of one lane of a bridge over w tiles of water, from the low end: a pier on every
  // third tile, the tiles left over shared out before and after (half before, rounded down).
  highwayDeck(lane, w) {
    const units = Math.floor(w / 3);
    const before = Math.floor((w - units * 3) / 2);
    const out = [];
    for (let i = 0; i < w; i++) {
      const n = i - before;
      out.push(n >= 0 && n < units * 3 && n % 3 === 1 ? lane.pier : lane.deck);
    }
    return out;
  },

  // A straight highway line that meets water.  Each stretch of water gets a bridge in both lanes:
  // a piece on the bank at each end, on ground made level two above the water, and the deck between
  // them at the water's level.  The ground behind each bank is shaped as the game shapes it, four
  // rows of corners back, with the ground round it eased, and the rest of the line is planned as
  // usual on the new ground, fitted to those rows.  A tile of deck costs the price list's entry for a highway bridge; the banks cost what
  // a tile of highway does.  Returns what planHighway returns, with `bridges`.
  planHighwayBridge(line) {
    const { N, city } = this;
    const bad = [];
    const fixed = new Map();
    const land = new Map();
    const bridges = [];
    const banks = [];
    let decks = 0;
    const axis = line.alongX ? 'x' : 'y';
    const [ux, uy] = line.alongX ? [1, 0] : [0, 1];
    const { places, runs } = this.highwayWater(line);
    const height = (x, y) =>
      land.has(city.landIndex(x, y)) ? land.get(city.landIndex(x, y)) : city.landAt(x, y);
    const put = (x, y, h) => {
      if (h !== city.landAt(x, y)) {
        land.set(city.landIndex(x, y), h);
      } else {
        land.delete(city.landIndex(x, y));
      }
    };
    // the three corners across both lanes, `steps` corner lines on from a place's low edge
    const cornerRow = (place, steps) => {
      const [x, y] = place[0];
      return [0, 1, 2].map((i) => [x + steps * ux + i * uy, y + steps * uy + i * ux]);
    };
    for (const [i, j] of runs) {
      const run = places.slice(i, j + 1);
      const fail = (why) => {
        for (const place of run) {
          bad.push([place[0][0], place[0][1], why]);
        }
      };
      const lo = places[i - 1];
      const hi = places[j + 1];
      if (!lo || !hi) {
        fail(HIGHWAY_BRIDGE_ENDS);
        continue;
      }
      if (run.length < HIGHWAY_BRIDGE_LEAST) {
        fail('too short for a highway bridge: it needs at least two tiles of water');
        continue;
      }
      // the deck's height: the lowest water at the corners between the first and last place
      let level = null;
      for (const place of run.slice(1)) {
        for (const [cx, cy] of cornerRow(place, 0)) {
          const water = city.waterAt(cx, cy);
          if (city.landAt(cx, cy) <= water && (level === null || water < level)) {
            level = water;
          }
        }
      }
      if (level === null) {
        fail('there is no water to cross here');
        continue;
      }
      let stop = false;
      for (const place of [...run, lo, hi]) {
        const end = place === lo || place === hi;
        for (const [x, y] of place) {
          const why = this.buildingAt(x, y)
            ? 'a building is in the way'
            : end && this.wet(x, y)
              ? HIGHWAY_BRIDGE_ENDS
              : fixed.has(y * N + x)
                ? 'there is not room on the land here for the ends of two highway bridges'
                : this.pieceAt(x, y) && !this.plainLane(x, y)
                  ? 'a highway bridge cannot cross this piece'
                  : null;
          if (why) {
            bad.push([x, y, why]);
            stop = true;
          }
        }
      }
      if (stop) {
        continue;
      }
      // a shoal that would stand above the deck is cut down to it
      for (const place of run.slice(1)) {
        for (const [cx, cy] of cornerRow(place, 0)) {
          if (city.landAt(cx, cy) > level) {
            put(cx, cy, level);
          }
        }
      }
      for (const [end, place] of [
        [-1, lo],
        [1, hi],
      ]) {
        for (const steps of [0, 1]) {
          for (const [cx, cy] of cornerRow(place, steps)) {
            put(cx, cy, level + HIGHWAY_BANK);
          }
        }
        banks.push([end, place, level]);
      }
      [0, 1].forEach((side) => {
        const lane = HIGHWAY_BRIDGE[axis][side];
        const deck = this.highwayDeck(lane, run.length);
        const piece = ([id, rot], z) => ({ id, rot, z });
        fixed.set(lo[side][1] * N + lo[side][0], piece(lane.start, level + HIGHWAY_BANK));
        fixed.set(hi[side][1] * N + hi[side][0], piece(lane.end, level + HIGHWAY_BANK));
        run.forEach((place, n) => {
          fixed.set(place[side][1] * N + place[side][0], piece(deck[n], level));
        });
      });
      decks += run.length;
      bridges.push({ name: 'highway bridge', tiles: run.length });
    }
    // the banks behind the ends, once every bridge on the line is in place
    const settled = new Set();
    for (const k of fixed.keys()) {
      const x = k % N;
      const y = (k - x) / N;
      for (const [cx, cy] of [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ]) {
        settled.add(city.landIndex(cx, cy));
      }
    }
    // As the game's highway bridge routine shapes them (SIMNTWRK.DLL 0x10002693), counting rows
    // of corners back from the water's edge of the end (a row is the three corners across both
    // lanes): rows 0 and 1 at the bank's height (above), rows 3 and 4 at h, the mean of row 3's
    // three corners rounded toward zero and kept within 4 of the bank (0x10002d12), and row 2
    // left to the game's grading routine for highways (slot 0x154, with rows 4 and 1 pinned),
    // which here takes it where the road's bank puts its line 2.  That routine eases the ground
    // round rows 1 to 5 as for any line.  In the six cities that have their terrain, rows 3 and 4
    // stand at h at 39 of 46 ends (the rest on ground changed since) and row 2 where the rule puts
    // it at 43.
    const surface = (x, y) => Math.max(height(x, y), city.waterAt(x, y));
    const held = [];
    const across = N + 1;
    const core = new Set();
    for (const [end, place, level] of banks) {
      const back = (k) => {
        const row = cornerRow(place, end < 0 ? 1 - k : k);
        return row.some(
          ([x, y]) => x < 0 || y < 0 || x > N || y > N || settled.has(city.landIndex(x, y)),
        )
          ? null
          : row;
      };
      const top = level + HIGHWAY_BANK;
      const far = back(3);
      const between = back(2);
      if (!far || !between) {
        continue;
      }
      const mean = Math.trunc(far.reduce((sum, [x, y]) => sum + surface(x, y), 0) / far.length);
      const h = Math.max(top - BANK_REACH, Math.min(top + BANK_REACH, mean));
      for (const row of [far, back(4)]) {
        for (const [x, y] of row || []) {
          put(x, y, h);
          held.push([x, y]);
        }
      }
      const natural = between.map(([x, y]) => surface(x, y));
      const lowest = Math.max(top, h) - STEEPEST;
      const highest = Math.min(top, h) + STEEPEST;
      const middle = Math.max(lowest, Math.min(highest, Math.max(...natural)));
      for (const [x, y] of between) {
        put(x, y, middle);
        held.push([x, y]);
      }
      for (const row of [cornerRow(place, end < 0 ? 0 : 1), between, far, back(4), back(5)]) {
        for (const [x, y] of row || []) {
          core.add(y * across + x);
        }
      }
    }
    this.easeBanks(land, core, settled);
    // nothing may stand on ground that changes, other than this line's own plain lanes
    const lineKeys = new Set(line.tiles.map(([x, y]) => y * N + x));
    const seen = new Set();
    for (const i of land.keys()) {
      const cy = i % across;
      const cx = N - (i - cy) / across;
      for (const [dx, dy] of [
        [0, 0],
        [-1, 0],
        [0, -1],
        [-1, -1],
      ]) {
        const x = cx + dx;
        const y = cy + dy;
        const k = y * N + x;
        if (!this.inside(x, y) || seen.has(k)) {
          continue;
        }
        seen.add(k);
        // (a pipe or a subway under the bridge's own tiles counts too)
        // the game gives the bridge up there, in these words
        if (
          this.buildingAt(x, y) ||
          this.pipeAt(x, y) ||
          this.subwayAt(x, y) ||
          (!fixed.has(k) && this.pieceAt(x, y) && !(lineKeys.has(k) && this.plainLane(x, y)))
        ) {
          bad.push([x, y, DISCONTINUED]);
        }
      }
    }
    if (bad.length) {
      return { ok: false, bad, set: new Map(), land: [], bridges, cost: null, why: bad[0][2] };
    }
    const rest = {
      tiles: line.tiles.filter(([x, y]) => !fixed.has(y * N + x)),
      alongX: line.alongX,
      diagonal: false,
    };
    const inner = this.onGradedLand(land, () => this.planHighway(rest, fixed, held));
    for (const [i, h] of inner.land || []) {
      if (h !== city.land[i]) {
        land.set(i, h);
      } else {
        land.delete(i);
      }
    }
    // The price: the game's for a tile of highway bridge, for each tile of the bridge's length,
    // the two lanes together (SIMNTWRK.DLL 0x10002a90).  It is the figure the engineers name.
    let cost = null;
    let bridgeCost = null;
    if (this.priced) {
      const ends = [...fixed.keys()].filter(
        (k) => BRIDGE_ENDS.has(fixed.get(k).id) && !this.highwayAt(k % N, (k - (k % N)) / N),
      );
      bridgeCost = decks * this.placing(HIGHWAY.bridge);
      cost = (inner.cost || 0) + bridgeCost + ends.length * this.placing(HIGHWAY.fam);
    }
    const broke = !inner.bad.length && !this.afford(cost);
    return {
      ok: !inner.bad.length && !broke,
      bad: inner.bad,
      set: inner.set,
      land: [...land],
      bridges,
      cost,
      bridgeCost,
      why: inner.bad.length ? inner.bad[0][2] : broke ? this.short(cost) : '',
    };
  },

  // Every tile of the highway bridge a tile belongs to, both lanes and the pieces on the banks
  // (null if it holds no piece of one).
  highwayBridgeAt(x, y) {
    const piece = this.pieceAt(x, y);
    if (!piece || !HIGHWAY_BRIDGE_IDS.has(piece.id)) {
      return null;
    }
    const alongX = BRIDGE_ALONG_X.has(piece.id);
    const [ux, uy] = alongX ? [1, 0] : [0, 1];
    const part = (tx, ty) => {
      const other = this.pieceAt(tx, ty);
      return other && HIGHWAY_BRIDGE_IDS.has(other.id) && BRIDGE_ALONG_X.has(other.id) === alongX
        ? other
        : null;
    };
    const out = [];
    const lane = (lx, ly) => {
      out.push([lx, ly]);
      const start = part(lx, ly);
      for (const way of [-1, 1]) {
        let last = start;
        for (let steps = 1; ; steps++) {
          const next = part(lx + way * steps * ux, ly + way * steps * uy);
          // a bank's piece ends the bridge; two of them side by side are two bridges
          if (!next || (BRIDGE_ENDS.has(last.id) && (steps > 1 || BRIDGE_ENDS.has(next.id)))) {
            break;
          }
          out.push([lx + way * steps * ux, ly + way * steps * uy]);
          last = next;
        }
      }
    };
    lane(x, y);
    for (const s of [-1, 1]) {
      const other = part(x + s * uy, y + s * ux);
      if (other && BRIDGE_ENDS.has(other.id) === BRIDGE_ENDS.has(piece.id)) {
        lane(x + s * uy, y + s * ux);
        break;
      }
    }
    return out;
  },
};
