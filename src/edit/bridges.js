// Build mode's bridges: a road or rail line drawn across water becomes one of the game's bridges,
// and a power line crosses it on tall pylons.  docs/systems/BRIDGES-NOTES.md says how the game
// stores them and which pieces go where; docs/systems/POWER-LINES-NOTES.md has the same for a power
// line. docs/systems/BRIDGE-QUESTION-NOTES.md has the game's own routine (SIMNTWRK.DLL 0x1000122a):
// its price, how it shapes the banks, and when it gives the bridge up.
import { BANK_REACH, BRIDGES, BRIDGE_PRICE, DISCONTINUED, STEEPEST } from './tables.js';

// Methods of Editor (see ./editor.js).
export const bridgeEditing = {
  // ----- bridges -----
  // The pieces for a bridge of `kind` over w tiles of water, from the low end to the high end: {
  // name, ramp, pieces: [{ id, rot }] }, or null when w is too short for any bridge.
  bridgeRun(kind, alongX, w) {
    const bridge = BRIDGES[kind].kinds.filter((q) => w >= q.from).pop();
    if (!bridge) {
      return null;
    }
    const axis = alongX ? 0 : 1;
    const one = (v) => (Array.isArray(v) ? { id: v[0], rot: v[1] } : { id: v, rot: 0 });
    if (bridge.alt) {
      const pieceAt = bridge.alt[axis](w);
      return {
        name: bridge.name,
        ramp: bridge.ramp[axis],
        pieces: Array.from({ length: w }, (_, i) => one(pieceAt(i))),
      };
    }
    const unit = bridge.unit[axis];
    const repeats = bridge.once ? 1 : Math.floor(w / unit.length);
    const before = Math.floor((w - repeats * unit.length) / 2);
    const after = w - repeats * unit.length - before;
    const pieces = [];
    for (let i = 0; i < before; i++) {
      pieces.push(one(bridge.fill[axis][0]));
    }
    for (let i = 0; i < repeats; i++) {
      for (const v of unit) {
        pieces.push(one(v));
      }
    }
    for (let i = 0; i < after; i++) {
      pieces.push(one(bridge.fill[axis][1]));
    }
    return { name: bridge.name, ramp: bridge.ramp[axis], pieces };
  },

  // The water a straight line of `kind` would cross, as runs [first, last] of places on the line
  // (sorted low to high).  A run is a stretch of wet tiles, or two tiles that meet at a ditch whose
  // corners are both at the water's level, and takes in one shore tile more at each end when that
  // tile has a corner at the water's level; runs with nothing but such shore tiles between them are
  // one.  Water the network already crosses does not count.  Where the bundled terrains can be
  // compared with the cities built on them, this is where the game's bridges begin and end at 102
  // of 113 ends (docs/systems/BRIDGES-NOTES.md).
  waterRuns(kind, tiles, alongX) {
    const city = this.city;
    const [ux, uy] = alongX ? [1, 0] : [0, 1];
    const line = tiles.slice().sort((p, q) => (p[0] - q[0]) * ux + (p[1] - q[1]) * uy);
    const mine = (x, y) => {
      const p = this.pieceAt(x, y);
      return !!p && this.kindsOf(p.id).includes(kind);
    };
    const open = (x, y) => this.inside(x, y) && this.wet(x, y) && !mine(x, y);
    // this network's own plain piece, running the bridge's way
    const along = (x, y) => {
      const piece = this.pieceAt(x, y);
      return (
        mine(x, y) &&
        this.simple.has(piece.id) &&
        this.kindsOf(piece.id).length === 1 &&
        !(alongX ? [1, 3] : [0, 2]).some((d) => this.joins(kind, x, y, d))
      );
    };
    const shore = (x, y) =>
      this.inside(x, y) &&
      !this.buildingAt(x, y) &&
      (!this.pieceAt(x, y) || along(x, y)) &&
      this.touchesWater(x, y);
    const ditch = (k) => {
      const [x, y] = line[k];
      const [nx, ny] = line[k + 1] || [];
      // a ditch the network already crosses stays as it is
      if (
        nx !== x + ux ||
        ny !== y + uy ||
        this.wet(x, y) ||
        this.wet(nx, ny) ||
        !shore(x, y) ||
        !shore(nx, ny) ||
        (mine(x, y) && mine(nx, ny))
      ) {
        return false;
      }
      return (
        alongX
          ? [
              [nx, ny],
              [nx, ny + 1],
            ]
          : [
              [nx, ny],
              [nx + 1, ny],
            ]
      ).every(([cx, cy]) => city.landAt(cx, cy) <= city.waterAt(cx, cy));
    };
    const runs = [];
    for (let i = 0; i < line.length; i++) {
      const wet = open(line[i][0], line[i][1]);
      if (!wet && !ditch(i)) {
        continue;
      }
      let j = wet ? i : i + 1;
      while (j + 1 < line.length && (open(line[j + 1][0], line[j + 1][1]) || ditch(j))) {
        j++;
      }
      runs.push([i, j]);
      i = j;
    }
    for (let r = runs.length - 1; r > 0; r--) {
      let between = true;
      for (let k = runs[r - 1][1] + 1; k < runs[r][0]; k++) {
        if (!shore(line[k][0], line[k][1])) {
          between = false;
        }
      }
      if (between) {
        runs[r - 1][1] = runs[r][1];
        runs.splice(r, 1);
      }
    }
    for (const r of runs) {
      if (r[0] >= 2 && shore(line[r[0] - 1][0], line[r[0] - 1][1])) {
        r[0]--;
      }
      if (r[1] + 2 < line.length && shore(line[r[1] + 1][0], line[r[1] + 1][1])) {
        r[1]++;
      }
    }
    return { line, runs, mine, shore };
  },

  // A straight line of `kind` that meets water.  Each stretch of water on the line gets a bridge,
  // and the bank at each end is reshaped the way the game's routine does it.  Counting corner lines
  // across the bridge from the water's edge of the end tile (0) back over the land: line 0 goes to
  // 3 above the water and line 1 to 5 (for a power line both go to 1); lines 3 and 4 go to the
  // height line 3 had, averaged, and held within 4 of line 1; line 2 between them is moved only as
  // far as it takes to leave no step over 2, which is the steepest a piece exists for.  The bank
  // ends there.  The game gives the bridge up where a corner it has to move has
  // anything beside it but trees and the line's own pieces: here that is a building, a pipe, a
  // subway, another network or a piece of this one off the line.  The rest of the line is planned
  // as usual on the new ground.  Returns what planNet returns, with `land` (the corners that
  // change, as [index into city.land, height]), `bridges` (their names and lengths) and
  // `bridgeCost` (what the bridges alone cost, which is the figure the engineers name).
  // `preset`: pieces settled before the bridges, as Map(tile index -> piece) (a tunnel's mouths at
  // the end of the line, ./tunnels.js), which the bridges keep clear of.
  planBridge(kind, tiles, alongX, preset = null) {
    const { N, city } = this;
    const bad = [];
    const fixed = new Map(preset || []);
    const land = new Map();
    const bridges = [];
    const { noun, bank } = BRIDGES[kind];
    const bridgeKeys = new Set();
    // the ends whose banks are to be shaped, as [-1 for a low end or 1, the ramp's tile, the level]
    const banks = [];
    const lineKeys = new Set(tiles.map(([x, y]) => y * N + x));
    const [ux, uy] = alongX ? [1, 0] : [0, 1];
    const { line, runs, mine, shore } = this.waterRuns(kind, tiles, alongX);
    const height = (x, y) =>
      land.has(city.landIndex(x, y)) ? land.get(city.landIndex(x, y)) : city.landAt(x, y);
    const put = (x, y, h) => {
      if (h !== city.landAt(x, y)) {
        land.set(city.landIndex(x, y), h);
      } else {
        land.delete(city.landIndex(x, y));
      }
    };
    for (const [i, j] of runs) {
      const run = line.slice(i, j + 1);
      const w = run.length;
      const fail = (why) => {
        for (const [x, y] of run) {
          bad.push([x, y, why]);
        }
      };
      const lo = line[i - 1];
      const hi = line[j + 1];
      if (!lo || !hi) {
        fail('a ' + noun + ' has to start and end on dry land');
        continue;
      }
      const plan = this.bridgeRun(kind, alongX, w);
      if (!plan) {
        fail(
          'too short for a ' +
            noun +
            ': it needs at least ' +
            BRIDGES[kind].kinds[0].from +
            ' tiles of water',
        );
        continue;
      }
      const level = this.bridgeLevel(run, alongX);
      if (level === null) {
        fail('there is no water to cross here');
        continue;
      }
      // a shoal that would stand above the deck is cut down to it
      for (const [x, y] of run.slice(1)) {
        for (const [cx, cy] of alongX
          ? [
              [x, y],
              [x, y + 1],
            ]
          : [
              [x, y],
              [x + 1, y],
            ]) {
          if (city.landAt(cx, cy) > level) {
            put(cx, cy, level);
          }
        }
      }
      let stop = false;
      for (const [x, y] of run) {
        if (this.buildingAt(x, y)) {
          bad.push([x, y, 'a building is in the way']);
          stop = true;
        } else if (this.pieceAt(x, y) && !shore(x, y)) {
          bad.push([x, y, 'cannot cross this piece']);
          stop = true;
        }
      }
      for (const [x, y] of [lo, hi]) {
        // the ramp tiles: dry, empty or the end of this network's own line
        const piece = this.pieceAt(x, y);
        // a power line may turn at its shore piece, as Berlin's does
        const side =
          !BRIDGES[kind].turns &&
          [
            [x + uy, y + ux],
            [x - uy, y - ux],
          ].some(([sx, sy]) => mine(sx, sy));
        const why = this.buildingAt(x, y)
          ? 'a building is in the way'
          : this.wet(x, y)
            ? 'a ' + noun + ' has to start and end on dry land'
            : piece &&
                !(this.simple.has(piece.id) && this.kindsOf(piece.id).length === 1 && mine(x, y))
              ? 'cannot cross this piece'
              : side
                ? 'a ' + noun + ' cannot start at a junction'
                : null;
        if (why) {
          bad.push([x, y, why]);
          stop = true;
        }
      }
      // Two stretches of water with a tile or two of land between them: both would need that land
      // for their ends.  One tile cannot hold two end pieces, and two tiles can only where both
      // stretches of water are at one level.
      const ends = [lo, hi].map(([x, y]) => fixed.get(y * N + x));
      if (
        ends.some(Boolean) ||
        [-1, 1].some((end) => {
          const [nx, ny] = end < 0 ? lo : hi;
          const beyond = fixed.get((ny + end * uy) * N + nx + end * ux);
          return !!beyond && beyond.z !== level + bank.z[alongX ? 0 : 1];
        })
      ) {
        fail('there is not room on the land here for the ends of two ' + noun + 's');
        continue;
      }
      if (stop) {
        continue;
      }
      // the ramp tiles.  A corner line runs across the bridge: two corners, one each side of the
      // tile.
      for (const [end, tile] of [
        [-1, lo],
        [1, hi],
      ]) {
        const toWater = end < 0 ? 1 : 0;
        for (const [x, y] of this.cornerLine(tile, alongX, toWater)) {
          put(x, y, level + bank.water);
        }
        for (const [x, y] of this.cornerLine(tile, alongX, 1 - toWater)) {
          put(x, y, level + bank.land);
        }
        banks.push([end, tile, level]);
      }
      // what the saved cities hold for a ramp: 5 above the water for one running along x, 7 along
      // y; for a power line's shore piece 1
      const z = level + bank.z[alongX ? 0 : 1];
      fixed.set(lo[1] * N + lo[0], { id: plan.ramp, rot: 2, z });
      fixed.set(hi[1] * N + hi[0], { id: plan.ramp, rot: 0, z });
      run.forEach(([x, y], n) => {
        fixed.set(y * N + x, { id: plan.pieces[n].id, rot: plan.pieces[n].rot, z: level });
        bridgeKeys.add(y * N + x);
      });
      bridges.push({ name: plan.name, tiles: w });
    }
    // The banks behind the ramps, once every bridge on the line is in place: the ground under one
    // bridge is not moved to suit the bank of another.
    const settled = new Set();
    // a bridge of this network that stands on the line already keeps its ground as well
    const standing = line
      .filter(([x, y]) => mine(x, y) && !!this.bridgePiece(this.pieceAt(x, y).id))
      .map(([x, y]) => y * N + x);
    for (const k of [...fixed.keys(), ...standing]) {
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
    // height of a corner as the game reads it: the water's level where the ground is under it
    const surface = (x, y) => Math.max(height(x, y), city.waterAt(x, y));
    // the corners of the banks: the rest of the line is fitted to them, not they to it, so that a
    // bridge laid again on its own banks moves nothing
    const held = [];
    // the corners the game's grading routine plans behind each ramp (lines 1 to 5: the four tiles
    // behind the ramp's edge), which the ground round them is eased to
    const across = N + 1;
    const core = new Set();
    for (const [end, tile, level] of banks) {
      // corner line `n` back from the water's edge of the end tile, or null where it would leave
      // the map or touch another bridge
      const back = (n) => {
        const pair = this.cornerLine(tile, alongX, end < 0 ? 1 - n : n);
        return pair.some(
          ([x, y]) => x < 0 || y < 0 || x > N || y > N || settled.has(city.landIndex(x, y)),
        )
          ? null
          : pair;
      };
      const top = level + bank.land;
      const far = back(3);
      const between = back(2);
      if (!far || !between) {
        continue;
      }
      const mean = Math.trunc((surface(...far[0]) + surface(...far[1])) / 2);
      const h = Math.max(top - BANK_REACH, Math.min(top + BANK_REACH, mean));
      for (const pair of [far, back(4)]) {
        for (const [x, y] of pair || []) {
          put(x, y, h);
          held.push([x, y]);
        }
      }
      // the line between: left alone where it is level across and within reach of both sides
      const natural = between.map(([x, y]) => surface(x, y));
      const lowest = Math.max(top, h) - STEEPEST;
      const highest = Math.min(top, h) + STEEPEST;
      const middle = Math.max(lowest, Math.min(highest, Math.max(...natural)));
      for (const [x, y] of between) {
        put(x, y, middle);
        held.push([x, y]);
      }
      for (const pair of [
        this.cornerLine(tile, alongX, end < 0 ? 0 : 1),
        between,
        far,
        back(4),
        back(5),
      ]) {
        for (const [x, y] of pair || []) {
          core.add(y * across + x);
        }
      }
    }
    // The game shapes lines 2 to 4 through its grading routine (slot 0x150, 0x100077e7, with the
    // far line and the ramp's pinned), which eases the ground round them as for any line
    // (./grading.js easeCorners).  In the six cities that have their terrain, 155 of the 163
    // corners beside the banks that the easing moves are where it puts them, under the water too,
    // so here the water does not stop it; it fits best eased from lines 1 to 5 (mine, from those
    // cities: which tiles the game's four points stand for was not settled).  The ground under
    // another bridge is not moved.
    this.easeBanks(land, core, settled);
    // Nothing may stand beside a corner that moves, other than this line's own pieces.  The game
    // tests the four tiles round each corner on the ground and under it (its corner setter,
    // 0x10009613) and gives the whole bridge up on the first that fails.
    const changed = new Set();
    for (const i of land.keys()) {
      const cornersAcross = N + 1;
      const cy = i % cornersAcross;
      const cx = N - (i - cy) / cornersAcross;
      for (const [dx, dy] of [
        [0, 0],
        [-1, 0],
        [0, -1],
        [-1, -1],
      ]) {
        if (this.inside(cx + dx, cy + dy)) {
          changed.add((cy + dy) * N + cx + dx);
        }
      }
    }
    const onAxis = (x, y) => (alongX ? y === line[0][1] : x === line[0][0]);
    for (const k of changed) {
      const x = k % N;
      const y = (k - x) / N;
      const piece = this.pieceAt(x, y);
      const own =
        !!piece &&
        onAxis(x, y) &&
        mine(x, y) &&
        this.kindsOf(piece.id).length === 1 &&
        this.simple.has(piece.id);
      if (
        this.buildingAt(x, y) ||
        this.pipeAt(x, y) ||
        this.subwayAt(x, y) ||
        (piece && !fixed.has(k) && !own)
      ) {
        bad.push([x, y, DISCONTINUED]);
      }
    }
    // The game lays two tiles of plain line behind each ramp with the bridge, whether or not the
    // drag reached them (SIMNTWRK.DLL 0x10002172 to 0x10002289: a plain piece, or the slope's, on
    // the tiles two and one back from the ramp, both taken off the drag).  Here they are laid
    // with the rest of the line, free as the game's are; a tile that holds a building, water or
    // another network's piece is left as it is, and so is the one beyond it (ours: the game
    // puts its piece down there regardless).
    const behind = new Set();
    for (const [end, tile] of banks) {
      for (const n of [1, 2]) {
        const [x, y] = [tile[0] + end * n * ux, tile[1] + end * n * uy];
        const k = y * N + x;
        if (!this.inside(x, y) || fixed.has(k)) {
          break;
        }
        if (lineKeys.has(k)) {
          continue;
        }
        if (this.buildingAt(x, y) || this.wet(x, y) || (this.pieceAt(x, y) && !mine(x, y))) {
          break;
        }
        behind.add(k);
      }
    }
    // the rest of the line, and what already lies behind a ramp, on the new ground
    const rest = line.filter(([x, y]) => !fixed.has(y * N + x));
    for (const k of behind) {
      rest.push([k % N, (k - (k % N)) / N]);
    }
    for (const k of changed) {
      const x = k % N;
      const y = (k - x) / N;
      if (!fixed.has(k) && !lineKeys.has(k) && !behind.has(k) && onAxis(x, y) && mine(x, y)) {
        rest.push([x, y]);
      }
    }
    rest.sort((p, q) => (p[0] - q[0]) * ux + (p[1] - q[1]) * uy);
    const before = [...land.keys()].map((i) => [i, city.land[i]]);
    let inner;
    try {
      for (const [i, h] of land) {
        city.land[i] = h;
      }
      inner = this.planNet(kind, rest, alongX, false, [], fixed, held);
    } finally {
      for (const [i, h] of before) {
        city.land[i] = h;
      }
    }
    for (const b of inner.bad) {
      bad.push(b);
    }
    // rough ground elsewhere on the line that the inner plan reshaped (a power line's)
    for (const [i, h] of inner.land || []) {
      if (h !== city.land[i]) {
        land.set(i, h);
      } else {
        land.delete(i);
      }
    }
    // The price: the game's for a tile of bridge, for each tile between the ends.  That is all
    // the game charges for a bridge: the end pieces and the two tiles of line behind each are laid
    // with it and not charged again.
    let cost = null;
    let bridgeCost = null;
    if (this.priced) {
      const free = [];
      for (const [end, tile] of banks) {
        for (const n of [1, 2]) {
          const [x, y] = [tile[0] + end * n * ux, tile[1] + end * n * uy];
          const k = y * N + x;
          if ((lineKeys.has(k) || behind.has(k)) && !fixed.has(k)) {
            free.push([x, y]);
          }
        }
      }
      bridgeCost = bridgeKeys.size * this.placing(BRIDGE_PRICE);
      cost = (inner.cost || 0) - this.netCost(kind, free) + bridgeCost;
    }
    const broke = !bad.length && !this.afford(cost);
    return {
      ok: !bad.length && !broke,
      bad,
      set: inner.set,
      land: [...land],
      bridges,
      cost,
      bridgeCost,
      why: bad.length ? bad[0][2] : broke ? this.short(cost) : '',
    };
  },

  // The ground round a bridge's banks eased from `core` (corner keys cy * (N + 1) + cx) as the
  // game's grading routine eases it: land (index into city.land -> height, the banks as shaped)
  // gains the corners eased.  Corners in `settled` (indices into city.land: the ground under the
  // bridges) are not moved.
  easeBanks(land, core, settled) {
    const { N, city } = this;
    const across = N + 1;
    const key = (i) => {
      const cy = i % across;
      return cy * across + N - (i - cy) / across;
    };
    const moved = new Map();
    for (const [i, h] of land) {
      moved.set(key(i), h);
    }
    const keep = new Set([...settled].map(key).filter((k) => !core.has(k)));
    for (const k of this.easeCorners(moved, core, keep)) {
      const cx = k % across;
      const i = city.landIndex(cx, (k - cx) / across);
      if (moved.get(k) !== city.land[i]) {
        land.set(i, moved.get(k));
      } else {
        land.delete(i);
      }
    }
  },

  // The two corners of the line across a bridge that lies `steps` corner lines from a tile's low
  // edge: 0 is that edge, 1 the tile's high edge.
  cornerLine([tx, ty], alongX, steps) {
    return alongX
      ? [
          [tx + steps, ty],
          [tx + steps, ty + 1],
        ]
      : [
          [tx, ty + steps],
          [tx + 1, ty + steps],
        ];
  },

  // The height of a bridge's deck: the lowest water at the corners between its first and last tile.
  // The water map can hold a lake a step above the sea beside it, and in the bundled cities the
  // deck is at the lower of the two (343 of 344 bridges).
  bridgeLevel(run, alongX) {
    const city = this.city;
    const wetAt = (x, y) => city.landAt(x, y) <= city.waterAt(x, y);
    let level = null;
    for (const [x, y] of run.slice(1)) {
      for (const [cx, cy] of alongX
        ? [
            [x, y],
            [x, y + 1],
          ]
        : [
            [x, y],
            [x + 1, y],
          ]) {
        if (wetAt(cx, cy) && (level === null || city.waterAt(cx, cy) < level)) {
          level = city.waterAt(cx, cy);
        }
      }
    }
    return level;
  },

  // every tile of the bridge a tile belongs to, ramps included (null if it holds no bridge piece)
  bridgeAt(x, y) {
    const piece = this.pieceAt(x, y);
    const bridge = piece && this.bridgePiece(piece.id, piece.pos >>> 30);
    if (!bridge) {
      return null;
    }
    const [ux, uy] = bridge.axis === 'x' ? [1, 0] : [0, 1];
    const out = [[x, y]];
    for (const way of bridge.ramp ? [] : [-1, 1]) {
      for (let steps = 1; ; steps++) {
        const next = this.pieceAt(x + way * steps * ux, y + way * steps * uy);
        const nextBridge = next && this.bridgePiece(next.id, next.pos >>> 30);
        if (!nextBridge || nextBridge.axis !== bridge.axis || nextBridge.kind !== bridge.kind) {
          break;
        }
        out.push([x + way * steps * ux, y + way * steps * uy]);
        if (nextBridge.ramp) {
          break;
        }
      }
    }
    // a ramp belongs to the bridge on its water side
    if (bridge.ramp) {
      const way = piece.pos >>> 30 === 2 ? 1 : -1;
      const first = this.bridgeAt(x + way * ux, y + way * uy);
      if (first) {
        return first;
      }
    }
    return out;
  },

  // the tiles with every bridge they touch made whole: a bridge comes down in one piece
  wholeBridges(tiles) {
    const N = this.N;
    const seen = new Set(tiles.map(([x, y]) => y * N + x));
    const out = tiles.slice();
    for (const [x, y] of tiles) {
      for (const [bx, by] of this.bridgeAt(x, y) || []) {
        if (!seen.has(by * N + bx)) {
          seen.add(by * N + bx);
          out.push([bx, by]);
        }
      }
    }
    return out;
  },
};
