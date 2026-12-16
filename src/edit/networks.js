// Build mode's roads, rail and power lines: which tiles a drag covers, which piece the game's
// tiling rules put on each tile, and laying or removing them.  docs/systems/TILING-NOTES.md
// describes the rules.
import {
  ALONG_X,
  ALONG_Y,
  AROUND,
  AVENUE,
  BRIDGES,
  BRIDGE_LEAST_LINE,
  CROSSING,
  DIRS,
  KINDS,
  NETS,
  NET_HI,
  POLE_X,
  POLE_Y,
  TUNNEL_PIECE,
  WIRE,
} from './tables.js';

// Why a piece does not fit the ground as it lies.  planNet() answers these by reshaping the ground
// (./grading.js), as the game does under a road, a rail line and a power line alike
// (docs/systems/LINE-SHAPING-NOTES.md).
const ROUGH = 'the ground is too uneven here';
const acrossSlope = (net) =>
  'on a slope a ' + net.label.toLowerCase() + ' can only run straight up or down it';

// Methods of Editor (see ./editor.js).
export const networkEditing = {
  // ----- networks -----
  // Tiles from (x0, y0) toward (x1, y1): a straight line along whichever axis the drag covers more
  // of or, when the drag is nearer 45 degrees than either axis and at least two tiles off both, a
  // staircase of single steps, which is how the game stores a diagonal (the simple rules then turn
  // the corners into diagonal pieces).  The staircase starts along the longer side of the drag and
  // ends on the pointer's tile when that lies on it, otherwise as near as it can.  alongX is null
  // for a staircase.  A network whose NETS entry has `turns` (the power line) never runs
  // diagonally: see turnTiles().
  lineTiles(x0, y0, x1, y1, kind = null) {
    if (kind && NETS[kind] && NETS[kind].turns) {
      return this.turnTiles(x0, y0, x1, y1);
    }
    const dx = x1 - x0;
    const dy = y1 - y0;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    const out = [[x0, y0]];
    const big = Math.max(ax, ay);
    const small = Math.min(ax, ay);
    const alongX = ax >= ay;
    if (small < 2 || small * 1000 < big * 414) {
      for (let i = 1; i <= big; i++) {
        out.push(alongX ? [x0 + i * sx, y0] : [x0, y0 + i * sy]);
      }
      return { tiles: out, alongX, diagonal: false };
    }
    const steps = big - small <= 1 ? ax + ay : 2 * Math.round((ax + ay) / 2);
    let x = x0;
    let y = y0;
    for (let i = 0; i < steps; i++) {
      if ((i % 2 === 0) === alongX) {
        x += sx;
      } else {
        y += sy;
      }
      out.push([x, y]);
    }
    return { tiles: out, alongX: null, diagonal: true };
  },

  // Tiles from (x0, y0) to (x1, y1) as the game's power-line tool takes them: along the longer side
  // of the drag (the side along y when the two are equal) to the pointer's row or column, then a
  // turn and on to the pointer's tile (SIMNTWRK.DLL 0x100054a0; NETS.power.turns).  A drag that
  // needs no turn is a straight line as lineTiles() gives it.  For one that turns, alongX is null
  // and `turn` is the index of the corner tile in `tiles`.
  turnTiles(x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const firstX = Math.abs(dx) > Math.abs(dy);
    const out = [[x0, y0]];
    let x = x0;
    let y = y0;
    for (const alongX of [firstX, !firstX]) {
      const [sx, sy] = alongX ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
      while (alongX ? x !== x1 : y !== y1) {
        x += sx;
        y += sy;
        out.push([x, y]);
      }
    }
    if (dx === 0 || dy === 0) {
      return { tiles: out, alongX: Math.abs(dx) >= Math.abs(dy), diagonal: false };
    }
    return {
      tiles: out,
      alongX: null,
      diagonal: false,
      turn: Math.abs(firstX ? dx : dy),
    };
  },

  // The piece for one tile given which networks are on it and on its neighbours.  has(kind, x, y,
  // d) says whether the neighbour (x, y) joins toward direction d in the state being planned.  axis
  // is the direction of the line being drawn through this tile ('x', 'y' or null).  Returns { id,
  // rot, z }, or a string saying why nothing fits.
  pieceFor(x, y, kinds, has, axis) {
    const h = this.corners(x, y);
    const lo = Math.min(...h);
    const hi = Math.max(...h);
    const rules = this.assets.rules;
    const mask = (k) => {
      let sides = 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS[d][0];
        const ny = y + DIRS[d][1];
        if (this.inside(nx, ny) ? has(k, nx, ny, (d + 2) & 3) : this.linkedOut(k, x, y, d)) {
          sides |= 1 << d;
        }
      }
      return sides;
    };
    if (kinds.length === 2) {
      if (hi !== lo) {
        return 'crossings need level ground';
      }
      const id = CROSSING[kinds.join(',')];
      const sidesA = mask(kinds[0]);
      const sidesB = mask(kinds[1]);
      const dir = (sides) =>
        sides & ALONG_X && sides & ALONG_Y
          ? 'both'
          : sides & ALONG_X
            ? 'x'
            : sides & ALONG_Y
              ? 'y'
              : null;
      let dirA = dir(sidesA);
      let dirB = dir(sidesB);
      if (dirA === 'both' || dirB === 'both') {
        return 'networks can only cross on a straight stretch';
      }
      if (!dirA && !dirB) {
        dirA = axis || 'x';
      }
      if (!dirA) {
        dirA = dirB === 'x' ? 'y' : 'x';
      }
      if (!dirB) {
        dirB = dirA === 'x' ? 'y' : 'x';
      }
      if (dirA === dirB) {
        return 'networks can only cross at right angles';
      }
      return { id, rot: dirA === 'x' ? 0 : 1, z: lo };
    }
    if (kinds.length !== 1) {
      return 'too many networks on one tile';
    }
    const net = NETS[kinds[0]];
    const sides = mask(kinds[0]);
    if (hi === lo) {
      const code = rules[net.rules].final.get(sides);
      return code === undefined
        ? 'no piece for this join'
        : { id: code >>> 8, rot: code & 3, z: lo };
    }
    // an even slope of 1 or 2 units: two neighbouring corners up, the other two down
    const rise = hi - lo;
    const up = h.map((v) => v === hi);
    const flat2 = h.every((v) => v === hi || v === lo) && up.filter(Boolean).length === 2;
    if (!flat2 || rise > 2) {
      return ROUGH;
    }
    let slopeAxis;
    let rot;
    if (up[0] && up[1]) {
      slopeAxis = 'y';
      rot = 0;
    } else if (up[2] && up[3]) {
      slopeAxis = 'y';
      rot = 2;
    } else if (up[0] && up[3]) {
      slopeAxis = 'x';
      rot = 0;
    } else if (up[1] && up[2]) {
      slopeAxis = 'x';
      rot = 2;
    } else {
      return ROUGH;
    }
    const want =
      axis ||
      (sides & ALONG_X && !(sides & ALONG_Y)
        ? 'x'
        : sides & ALONG_Y && !(sides & ALONG_X)
          ? 'y'
          : slopeAxis);
    if (want !== slopeAxis) {
      return acrossSlope(net);
    }
    return { id: net.slope[rise][slopeAxis === 'y' ? 0 : 1], rot, z: rot === 0 ? hi : lo };
  },

  // Works out what laying `kind` on `tiles` would do.  Returns { ok, bad: [[x, y, why]], set:
  // Map(tile index -> piece or null), cost, why }.  why is the first reason it cannot be done:
  // something in the way, or not enough money.  Where the ground is too rough for the line it is
  // reshaped, as the game reshapes it: `land` then lists the corners that change, as [index into
  // city.land, height].  Tiles that hold something already are left as they are, and so is
  // water.  A line that something else stops as well (a building, water) is refused for that.
  // `fixed` is for planBridge(): the pieces of a water crossing, already settled, as Map(tile index
  // -> piece); the ground under them stays as it is, and so do the corners in `held` (the banks
  // behind the bridge's ends, as [x, y] of a corner).
  planNet(kind, tiles, alongX, removing = false, melt = [], fixed = null, held = []) {
    const { N } = this;
    const plan = this.planNetOn(kind, tiles, alongX, removing, melt, fixed);
    // a line over water comes back from planBridge() with its rough ground seen to
    if (removing || plan.bridges) {
      return plan;
    }
    const across = acrossSlope(NETS[kind]);
    const fixable = (b) => b[2] === ROUGH || b[2] === across;
    if (!plan.bad.some(fixable)) {
      return plan;
    }
    const others = plan.bad.filter((b) => !fixable(b));
    if (others.length) {
      return { ...plan, bad: others, why: others[0][2] };
    }
    const corners = new Set(held.map(([cx, cy]) => cy * (N + 1) + cx));
    for (const k of fixed ? fixed.keys() : []) {
      const x = k % N;
      const y = (k - x) / N;
      for (const [cx, cy] of [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ]) {
        corners.add(cy * (N + 1) + cx);
      }
    }
    // (a tile whose four corners are all held, behind a bridge's ramp, is left as it is: the game
    // lays the two tiles behind each ramp with the bridge, SIMNTWRK.DLL 0x10002213)
    const skip = (x, y) =>
      (!!fixed && fixed.has(y * N + x)) ||
      !!this.pieceAt(x, y) ||
      !!this.buildingAt(x, y) ||
      this.wet(x, y) ||
      (!!fixed &&
        [
          [x, y],
          [x + 1, y],
          [x + 1, y + 1],
          [x, y + 1],
        ].every(([cx, cy]) => corners.has(cy * (N + 1) + cx)));
    // as the game reshapes the ground under a line (./grading.js planProfile), and the rest of a
    // line with a bridge or a tunnel in it the same way, a stretch at a time (planAround).  The
    // network's own pieces beside the line may move with the ground and are fitted again
    // (cornerHeld, refitOwn: SIMNTWRK.DLL 0x100077e7, 0x10008474).
    this.gradeOwn = kind;
    let grade;
    let refit = { land: new Map(), tiles: [], reshaped: [], bad: [] };
    try {
      grade =
        (fixed
          ? this.planAround(tiles, alongX, fixed, skip, true)
          : this.planProfile(tiles, alongX, skip, true)) ||
        this.planGrade(tiles, alongX, skip, corners);
      if (!grade.bad.length) {
        refit = this.refitOwn(kind, tiles, grade.land);
      }
    } finally {
      this.gradeOwn = null;
    }
    if (grade.bad.length) {
      return { ...plan, ok: false, bad: grade.bad, why: grade.bad[0][2] };
    }
    if (refit.bad.length) {
      return { ...plan, ok: false, bad: refit.bad, why: refit.bad[0][2] };
    }
    const graded = this.onGradedLand(refit.land, () =>
      this.planNetOn(kind, tiles, alongX, false, melt, fixed, refit.tiles),
    );
    graded.land = graded.bad.length ? [] : [...refit.land];
    // the tiles of this network beside the line that were reshaped as runs of their own
    graded.refit = graded.bad.length ? [] : refit.reshaped;
    return graded;
  },

  // planNet() on the ground as it lies.
  // `refit`: tiles off the line that hold a piece of this network on ground that moved (refitOwn):
  // their pieces are chosen again for the ground as it now lies.
  planNetOn(kind, tiles, alongX, removing, melt, fixed, refit = []) {
    const { N } = this;
    const bad = [];
    const extra = new Set();
    const gone = new Set();
    // water this network does not cross yet
    const open = (x, y) => {
      if (!this.inside(x, y) || !this.wet(x, y)) {
        return false;
      }
      const piece = this.pieceAt(x, y);
      return !(piece && this.kindsOf(piece.id).includes(kind));
    };
    // The game looks for a bridge only on a line of more than 3 tiles (its drag routine,
    // SIMNTWRK.DLL 0x10014d68).  On a shorter one nothing is asked: the tiles over water are left
    // out, since its commit lays nothing on water (0x100165d8), and the rest is laid.
    if (!removing && !fixed && BRIDGES[kind] && tiles.length <= BRIDGE_LEAST_LINE) {
      const dry = tiles.filter(([x, y]) => !open(x, y));
      if (dry.length && dry.length < tiles.length) {
        const plan = this.planNetOn(kind, dry, alongX, removing, melt, fixed, refit);
        return { ...plan, leftWet: tiles.length - dry.length };
      }
    }
    if (
      !removing &&
      !fixed &&
      BRIDGES[kind] &&
      alongX !== null &&
      tiles.length > BRIDGE_LEAST_LINE &&
      this.waterRuns(kind, tiles, alongX).runs.length
    ) {
      return this.planBridge(kind, tiles, alongX);
    }
    for (const [x, y] of tiles) {
      if (this.inside(x, y)) {
        (removing ? gone : extra).add(y * N + x);
      }
    }
    // A wide curve that a new road tile comes up against, or that loses a tile, is taken apart: its
    // tiles become ordinary road again and are chosen afresh below.  The tile the game added inside
    // the bend goes unless the new road uses it or ends beside it.
    const melted = new Set();
    const fills = [];
    if (this.curveRules.length) {
      const road = (x, y) => {
        const piece = this.pieceAt(x, y);
        return !!piece && this.kindsOf(piece.id).includes('road');
      };
      const touch = (x, y) => {
        const block = this.curveBlock(x, y);
        if (!block || melted.has(block.tiles[0][1] * N + block.tiles[0][0])) {
          return;
        }
        for (const [bx, by] of block.tiles) {
          melted.add(by * N + bx);
        }
        if (block.fill) {
          fills.push(block.fill);
        }
      };
      for (const [x, y] of melt) {
        touch(x, y);
      }
      for (const [x, y] of tiles) {
        if (!this.inside(x, y)) {
          continue;
        }
        if (removing) {
          touch(x, y);
        } else if (kind === 'road' && !road(x, y)) {
          for (const [dx, dy] of DIRS) {
            touch(x + dx, y + dy);
          }
        }
      }
      for (const [fx, fy] of fills) {
        const fromKey = fy * N + fx;
        if (
          !extra.has(fromKey) &&
          !DIRS.some(([dx, dy]) => extra.has((fy + dy) * N + fx + dx) && !road(fx + dx, fy + dy))
        ) {
          gone.add(fromKey);
        }
      }
    }
    const memo = new Map();
    const kindsAt = (x, y) => {
      // networks on a tile once the change is made
      const k = y * N + x;
      let known = memo.get(k);
      if (known) {
        return known;
      }
      const piece = gone.has(k) ? null : this.pieceAt(x, y);
      known = piece ? this.kindsOf(piece.id) : [];
      if (extra.has(k) && !known.includes(kind)) {
        known = KINDS.filter((q) => q === kind || known.includes(q));
      }
      memo.set(k, known);
      return known;
    };
    const along = alongX ? ALONG_X : ALONG_Y;
    const has = (k, x, y, d) => {
      const q = y * N + x;
      return gone.has(q)
        ? false
        : fixed && fixed.has(q)
          ? k === kind && this.fixedJoins(fixed.get(q), along, d)
          : (extra.has(q) && k === kind) || (melted.has(q) && k === 'road')
            ? true
            : this.joins(k, x, y, d) ||
              // the half of an avenue joins across its median while the other half is there (a rail
              // or power line crossing the avenue crosses each half on its own)
              (k === 'road' &&
                this.medianSide(x, y) === d &&
                kindsAt(x + DIRS[d][0], y + DIRS[d][1]).join() === 'road');
    };
    const set = new Map(fixed || []);
    // the tiles of the line whose piece is chosen here
    const chosen = new Set();
    // a staircase has no one direction
    const axis = tiles.length > 1 && alongX !== null ? (alongX ? 'x' : 'y') : null;
    for (const [x, y] of tiles) {
      if (removing) {
        if (this.inside(x, y) && this.pieceAt(x, y)) {
          set.set(y * N + x, null);
        }
        continue;
      }
      if (!this.inside(x, y)) {
        bad.push([x, y, 'off the map']);
        continue;
      }
      const old = this.pieceAt(x, y);
      if (this.buildingAt(x, y)) {
        bad.push([x, y, 'a building is in the way']);
        continue;
      }
      if (this.wet(x, y)) {
        if (!open(x, y)) {
          continue;
        }
        bad.push([
          x,
          y,
          BRIDGES[kind]
            ? 'a ' + BRIDGES[kind].noun + ' has to run straight, from dry land to dry land'
            : NETS[kind].label.toLowerCase() + 's cannot cross water yet',
        ]);
        continue;
      }
      // a piece this editor does not rebuild: leave it be
      if (old && !this.simple.has(old.id) && !melted.has(y * N + x)) {
        if (!this.kindsOf(old.id).includes(kind)) {
          // a line drawn straight across a highway's lane passes under it
          const over = this.laneOver(kind, x, y, axis);
          if (over) {
            set.set(y * N + x, over);
          } else {
            bad.push([x, y, 'cannot cross this piece']);
          }
        }
        continue;
      }
      const piece = this.pieceFor(x, y, kindsAt(x, y), has, axis);
      if (typeof piece === 'string') {
        bad.push([x, y, piece]);
        continue;
      }
      chosen.add(y * N + x);
      set.set(y * N + x, piece);
    }
    const now = (x, y) => {
      const k = y * N + x;
      if (!this.inside(x, y)) {
        return null;
      }
      if (set.has(k)) {
        return set.get(k);
      }
      if (gone.has(k)) {
        return null;
      }
      const piece = this.pieceAt(x, y);
      return piece && { id: piece.id, rot: piece.pos >>> 30, z: piece.z };
    };
    for (const [x, y] of refit) {
      const k = y * N + x;
      if (set.has(k)) {
        continue;
      }
      const piece = this.pieceFor(x, y, kindsAt(x, y), has, null);
      if (typeof piece === 'string') {
        bad.push([x, y, piece]);
        continue;
      }
      const old = this.pieceAt(x, y);
      if (!old || piece.id !== old.id || piece.rot !== old.pos >>> 30 || piece.z !== old.z) {
        set.set(k, piece);
      }
    }
    if (kind === 'power') {
      this.standPoles(tiles, chosen, set, now);
    }
    for (const k of melted) {
      // what is left of a wide curve
      if (gone.has(k)) {
        set.set(k, null);
        continue;
      }
      if (set.has(k)) {
        continue;
      }
      const x = k % N;
      const y = (k - x) / N;
      const piece = this.pieceFor(x, y, kindsAt(x, y), has, null);
      if (typeof piece !== 'string') {
        set.set(k, piece);
      }
    }
    // neighbours that now join differently: only plain pieces on level ground are re-chosen
    for (const [x, y] of tiles) {
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        const k = ny * N + nx;
        if (!this.inside(nx, ny) || set.has(k) || extra.has(k) || gone.has(k)) {
          continue;
        }
        const old = this.pieceAt(nx, ny);
        // bare wire on a slope takes a pylon when the line no longer slopes on beside it
        if (old && this.slopeWireIds.has(old.id)) {
          const pylon = this.wireToPylon(old, -dx, -dy, now);
          if (pylon) {
            set.set(k, pylon);
          }
        }
        if (!old || !this.simple.has(old.id) || this.slopeIds.has(old.id)) {
          continue;
        }
        const h = this.corners(nx, ny);
        if (Math.max(...h) !== Math.min(...h)) {
          continue;
        }
        let piece = this.pieceFor(nx, ny, kindsAt(nx, ny), has, null);
        // a pole stays a pole
        if (
          typeof piece !== 'string' &&
          piece.id === WIRE &&
          old.id === (piece.rot ? POLE_Y : POLE_X)
        ) {
          piece = { id: old.id, rot: 0, z: piece.z };
        }
        if (typeof piece !== 'string' && (piece.id !== old.id || piece.rot !== old.pos >>> 30)) {
          set.set(k, piece);
        }
      }
    }
    const lineKeys = new Set(tiles.map(([x, y]) => y * N + x));
    let seeds = [...extra, ...gone, ...melted];
    // diagonals first, then the wide curves they allow, then whatever those change
    for (let pass = 0; pass < 4 && seeds.length; pass++) {
      this.refine(set, seeds, has, now);
      seeds = this.curve(set, now, removing ? lineKeys : null, has);
    }
    const cost = removing ? null : this.netCost(kind, tiles);
    const broke = !bad.length && !this.afford(cost);
    return {
      ok: !bad.length && !broke,
      bad,
      set,
      cost,
      why: bad.length ? bad[0][2] : broke ? this.short(cost) : '',
    };
  },

  // Whether a piece of a water crossing or a tunnel, settled before the rest of the line (planNet's
  // `fixed`), joins toward direction d: a tunnel's mouth on its open side only (as joins() says),
  // anything else along the line.
  fixedJoins(piece, along, d) {
    const mouth = piece && TUNNEL_PIECE.get(piece.id);
    if (mouth) {
      return d === (mouth.axis === 'x' ? 0 : 1) + (piece.rot === 2 ? 0 : 2);
    }
    return !!(along & (1 << d));
  },

  // The piece the game's tables give a level tile of one network, as id << 8 | turn.  has(kind, x,
  // y, d) says whether a side neighbour joins; now(x, y) gives the piece on a tile as { id, rot }
  // or null.  The simple rules count a neighbour when it holds the same network at all.  `hit`, if
  // given, gets `rule`: whether one of the simple rules fitted (otherwise the final table spoke).
  ruleFor(kind, x, y, has, now, hit = null) {
    const rules = this.assets.rules[NETS[kind].rules];
    const loose = this.loose[kind];
    let bits = 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d][0];
      const ny = y + DIRS[d][1];
      if (this.inside(nx, ny) ? has(kind, nx, ny, (d + 2) & 3) : this.linkedOut(kind, x, y, d)) {
        bits |= 1 << d;
      }
    }
    if (!loose) {
      return rules.final.get(bits);
    }
    const side = bits;
    bits = 0;
    for (let d = 0; d < 8; d++) {
      const q = now(x + AROUND[d][0], y + AROUND[d][1]);
      if (q && this.kindsOf(q.id).includes(kind)) {
        bits |= 1 << d;
      }
    }
    // The game's simple rules count a neighbour that is there, the final table one that joins.
    // Where a neighbour is there but does not join (a crossing's side, say), the rules would
    // misread the tile.  On a half of an avenue (as planned, or as it stands) such a neighbour is
    // left out, but for the other half, across the median.
    const here = now(x, y);
    const was = this.pieceAt(x, y);
    const turn =
      here && here.id === AVENUE ? here.rot : was && was.id === AVENUE ? was.pos >>> 30 : -1;
    if (turn >= 0) {
      bits &= ~(15 & ~(side | (1 << ((turn + 1) & 3))));
    } else if ((bits & 15) !== side) {
      return rules.final.get(side);
    }
    const code = (d) => {
      const piece = now(x + AROUND[d][0], y + AROUND[d][1]);
      if (!piece) {
        return -1;
      }
      const c = (piece.id << 8) | piece.rot;
      return rules.convert && rules.convert.has(c) ? rules.convert.get(c) : c;
    };
    for (const rule of rules.simple.get(bits) || []) {
      if (rule.cond.every(([d, c]) => d < 8 && code(d) === c)) {
        // an avenue half runs on both ways along its median: not where one of them is bare (a few
        // rules about diagonals would put one there, beside a wide curve build mode took apart)
        if (rule.out >>> 8 === AVENUE && ~bits & ((rule.out & 1) === 0 ? ALONG_X : ALONG_Y)) {
          break;
        }
        if (hit) {
          hit.rule = true;
        }
        return loose.has(rule.out >>> 8) ? rule.out : rules.final.get(side);
      }
    }
    return rules.final.get(side);
  },

  // Diagonals.  The game's simple rules look at all eight neighbours of a tile and at which pieces
  // some of them already are, so a tile's piece can depend on tiles two away: the middle of a
  // staircase turns diagonal at once, its ends only when the middle has.  This goes over the tiles
  // around a change until nothing moves.  A tile takes the piece of the first rule that fits when
  // that piece is one build mode handles (see `loose`), otherwise what the final table gives for
  // its four sides, as before.
  refine(set, seeds, has, now) {
    const { N } = this;
    const queue = [];
    const queued = new Set();
    const tries = new Map();
    const push = (x, y) => {
      const k = y * N + x;
      if (this.inside(x, y) && !queued.has(k)) {
        queued.add(k);
        queue.push(k);
      }
    };
    for (const k of seeds) {
      const x = k % N;
      const y = (k - x) / N;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          push(x + dx, y + dy);
        }
      }
    }
    while (queue.length) {
      const k = queue.shift();
      const x = k % N;
      const y = (k - x) / N;
      queued.delete(k);
      const piece = now(x, y);
      if (!piece) {
        continue;
      }
      const kinds = this.kindsOf(piece.id);
      if (kinds.length !== 1) {
        continue;
      }
      const kind = kinds[0];
      const loose = this.loose[kind];
      if (!loose || !loose.has(piece.id) || this.wet(x, y)) {
        continue;
      }
      const h = this.corners(x, y);
      if (Math.max(...h) !== Math.min(...h)) {
        continue;
      }
      const tried = (tries.get(k) || 0) + 1;
      if (tried > 6) {
        continue;
      }
      tries.set(k, tried); // rules that keep undoing each other stop here
      const out = this.ruleFor(kind, x, y, has, now);
      if (out === undefined || (out >>> 8 === piece.id && (out & 3) === piece.rot)) {
        continue;
      }
      const spreads =
        NETS[kind].diag.includes(out >>> 8) ||
        NETS[kind].diag.includes(piece.id) ||
        out >>> 8 === AVENUE ||
        piece.id === AVENUE;
      // away from the change, only diagonals and avenues come and go
      if (!spreads && !set.has(k)) {
        continue;
      }
      set.set(k, { id: out >>> 8, rot: out & 3, z: h[0] });
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx || dy) {
            push(x + dx, y + dy);
          }
        }
      }
    }
  },

  // Carries out a plan from planNet(): writes its pieces into the city, taking any tree or zone off
  // their tiles. Returns whether anything changed.
  applyNet(plan) {
    const city = this.city;
    const N = this.N;
    const list = city.nets[0].slice();
    let changed = false;
    const drop = new Set();
    // a bridge reshapes its banks
    for (const [i, h] of plan.land || []) {
      city.land[i] = h;
    }
    for (const [k, piece] of plan.set) {
      const x = k % N;
      const y = (k - x) / N;
      const i = this.pieceIndex[k];
      const record = piece && {
        pos: (x | (y << 11) | (piece.z << 22) | (piece.rot << 30)) >>> 0,
        x,
        y,
        z: piece.z,
        id: piece.id,
        // a tunnel's mouth keeps the way to the other mouth here (./tunnels.js)
        hi: piece.hi || NET_HI,
      };
      if (i) {
        if (record) {
          list[i - 1] = record;
        } else {
          drop.add(i - 1);
        }
      } else if (record) {
        list.push(record);
      }
      // no tree shares a tile with a road in any bundled city,
      if (record && city.floraAt(x, y)) {
        city.setFlora(x, y, 0);
      }
      // and all but 13 of 268,367 network tiles are unzoned
      if (record && city.zoneAt(x, y)) {
        city.setZone(x, y, 0);
      }
      changed = true;
    }
    city.nets[0] = drop.size ? list.filter((_, i) => !drop.has(i)) : list;
    this.reindex();
    // pipes and subway under reshaped ground follow it (./underground.js)
    this.settleUnder(plan.land);
    return changed;
  },

  // Lays a network along the tiles.  Returns the plan; nothing changes unless plan.ok.
  layNet(kind, tiles, alongX) {
    const plan = this.planNet(kind, tiles, alongX);
    if (plan.ok && plan.set.size) {
      this.begin();
      this.applyNet(plan);
      this.pay(plan.cost);
    }
    return plan;
  },
};
