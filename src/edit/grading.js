// Build mode reshaping rough ground under a line, as the game does when a road, a rail line, a
// power line or a pipe is laid.  docs/systems/PIPE-GRADING-NOTES.md has what was read off the
// game's cities and what is an estimate; docs/systems/POWER-LINES-NOTES.md and
// docs/systems/LINE-SHAPING-NOTES.md have the same counts for power lines and for roads and rail.
//
// A piece exists only for level ground and for an even slope of 1 or 2 that the line runs straight
// up or down.  So along a straight stretch the two corners of each cross-section (the edge between
// one tile of the line and the next) are brought to one height, and neighbouring cross-sections to
// within 2 of each other.

// The steepest slope a piece exists for, in height units a tile.
const MAX_RISE = 2;

// The furthest a corner of dry land is moved.  Under the pipes of the five cities that have a
// terrain file of the same name, all but 6 of 5,141 corners lie within 3 of where they started.
const MAX_MOVE = 3;

// How far apart two corners next to each other (the eight round a corner) may be left when the
// game moves the ground: SIMDIRT.DLL eases the ground round whatever it moves to within this
// (0x100076e0 with 0x10009920; docs/systems/LINE-SHAPING-NOTES.md).
const EASE = 4;

// The four tiles next to a tile along the grid.
const DIRS4 = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

// Why a line cannot be laid on ground that cannot be reshaped.
const TOO_STEEP = 'the ground is too steep here';
const HELD = 'the ground here cannot be reshaped: something is built on it';
const SHORE = 'the shore is too uneven here';

// Methods of Editor (see ./editor.js).
export const gradeEditing = {
  // ----- reshaping the ground -----
  // Whether a corner of the land must stay as it is: something stands on, or a pipe or a piece of
  // subway lies under, one of the four tiles that meet at it.  While a network is being laid
  // (`this.gradeOwn`, set by planNet), that network's own plain pieces do not hold the ground: the
  // game lets them move and fits them again (SIMNTWRK.DLL 0x100077e7 passes an occupant that is a
  // piece of the network being laid, 0x1001a7f7; 0x10008474 fits them again; refitOwn() below).
  cornerHeld(cx, cy) {
    for (const [dx, dy] of [
      [0, 0],
      [-1, 0],
      [0, -1],
      [-1, -1],
    ]) {
      const x = cx + dx;
      const y = cy + dy;
      const piece = this.pieceAt(x, y);
      if (
        this.buildingAt(x, y) ||
        (piece && !this.ownPiece(piece)) ||
        this.pipeAt(x, y) ||
        this.subwayAt(x, y)
      ) {
        return true;
      }
    }
    return false;
  },

  // Whether a piece belongs to the network being laid (`this.gradeOwn`) and is one this editor
  // chooses afresh (a plain piece, not a bridge, tunnel or highway's).
  ownPiece(piece) {
    return (
      !!this.gradeOwn &&
      this.simple.has(piece.id) &&
      !this.bridgePiece(piece.id) &&
      this.kindsOf(piece.id).includes(this.gradeOwn)
    );
  },

  // The game's second look after it reshapes the ground under a run of a network (SIMNTWRK.DLL
  // 0x10008474): every tile whose ground moved and that holds a piece of the same network (outside
  // the line being laid) and no longer fits a piece as it lies (neither level nor an even slope of
  // 1 or 2, 0x10016d00) is reshaped in turn as a run of one tile by the same planner, and so on for
  // what that moves, for at most 100 rounds; any of them refused refuses the line.  `land` is the
  // line's reshaping (Map: index into city.land -> height).  Returns { land, tiles, reshaped, bad
  // }: all the corners that move, the tiles of the network whose ground moved (their pieces are
  // chosen again, planNetOn's `refit`), those of them reshaped as runs of their own, and the
  // refusal if there is one.
  refitOwn(kind, tiles, land) {
    const { N, city } = this;
    const across = N + 1;
    const line = new Set(tiles.map(([x, y]) => y * N + x));
    const all = new Map(land);
    const touched = new Map();
    const queued = new Set();
    const queue = [];
    const reshaped = [];
    const even = (h) => {
      const rise = Math.max(...h) - Math.min(...h);
      return (
        rise === 0 ||
        (rise <= MAX_RISE && ((h[0] === h[1] && h[2] === h[3]) || (h[0] === h[3] && h[1] === h[2])))
      );
    };
    const scan = (indices) => {
      for (const i of indices) {
        const cy = i % across;
        const cx = N - (i - cy) / across;
        for (const [x, y] of [
          [cx, cy],
          [cx - 1, cy],
          [cx, cy - 1],
          [cx - 1, cy - 1],
        ]) {
          const k = y * N + x;
          if (!this.inside(x, y) || line.has(k) || touched.has(k)) {
            continue;
          }
          const piece = this.pieceAt(x, y);
          if (!piece || !this.kindsOf(piece.id).includes(kind) || !this.ownPiece(piece)) {
            continue;
          }
          touched.set(k, [x, y]);
          if (!queued.has(k) && !this.onGradedLand(all, () => even(this.corners(x, y)))) {
            queued.add(k);
            queue.push([x, y]);
          }
        }
      }
    };
    scan(all.keys());
    for (let round = 0; queue.length; round++) {
      const [x, y] = queue.shift();
      // (mine: a tile beside the line takes the height of the level edge it shares with a tile of
      // the line, so that what the line was given is not moved again; the game reshapes the tile
      // on its own and fits the line's pieces afterwards, which was not read through)
      const beside = DIRS4.map(([dx, dy]) => [x + dx, y + dy]).find(([nx, ny]) =>
        line.has(ny * N + nx),
      );
      const grade =
        round < 100
          ? this.onGradedLand(all, () =>
              beside
                ? this.planSteps(
                    [beside, [x, y]],
                    (tx, ty) => tx === beside[0] && ty === beside[1],
                    true,
                  )
                : this.planProfile([[x, y]], null, () => false, true),
            )
          : null;
      if (!grade || grade.bad.length) {
        return {
          land: all,
          tiles: [],
          reshaped,
          bad: tiles.map(([tx, ty]) => [tx, ty, grade ? grade.bad[0][2] : HELD]),
        };
      }
      reshaped.push([x, y]);
      // (planProfile measures from the ground it was handed, which already carries `all`)
      for (const [i, h] of grade.land) {
        all.set(i, h);
      }
      scan(grade.land.keys());
    }
    // (mine: a tile of the line whose ground a tile beside it moved again must end up level, so
    // that a diagonal stays on level ground and a slope piece is not bent; the game fits the
    // line's pieces again afterwards, which was not read through)
    for (const [x, y] of tiles) {
      const keys = [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ].map(([cx, cy]) => city.landIndex(cx, cy));
      const now = keys.map((i) => (all.has(i) ? all.get(i) : city.land[i]));
      const was = keys.map((i) => (land.has(i) ? land.get(i) : city.land[i]));
      if (now.some((h, j) => h !== was[j]) && now.some((h) => h !== now[0])) {
        return { land: all, tiles: [], reshaped, bad: tiles.map(([tx, ty]) => [tx, ty, HELD]) };
      }
    }
    // with tiles reshaped beside the line, the ground round the line and all of them is eased once
    // more from where it started, as planProfile() does where a line's runs meet
    if (reshaped.length) {
      const moved = new Map();
      const core = new Set();
      for (const [x, y] of [...tiles, ...reshaped]) {
        for (const [cx, cy] of [
          [x, y],
          [x + 1, y],
          [x + 1, y + 1],
          [x, y + 1],
        ]) {
          const k = cy * across + cx;
          const i = city.landIndex(cx, cy);
          core.add(k);
          moved.set(k, all.has(i) ? all.get(i) : city.land[i]);
        }
      }
      const eased = this.easeCorners(moved, core);
      const why = this.movedWhy(moved, [...eased], false);
      if (why) {
        return { land: all, tiles: [], reshaped, bad: tiles.map(([tx, ty]) => [tx, ty, why]) };
      }
      all.clear();
      for (const [k, h] of moved) {
        const cx = k % across;
        all.set(city.landIndex(cx, (k - cx) / across), h);
      }
    }
    for (const [i, h] of [...all]) {
      if (city.land[i] === h) {
        all.delete(i);
      }
    }
    return { land: all, tiles: [...touched.values()], reshaped, bad: [] };
  },

  // The index of the one tile where a line of single steps turns (an L, as turnTiles() lays a power
  // line), or -1 if it does not turn exactly once.
  turnOf(tiles) {
    let turn = -1;
    for (let i = 1; i + 1 < tiles.length; i++) {
      const [a, b, c] = [tiles[i - 1], tiles[i], tiles[i + 1]];
      const steps = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
      if (
        Math.abs(steps[0]) + Math.abs(steps[1]) !== 1 ||
        Math.abs(steps[2]) + Math.abs(steps[3]) !== 1
      ) {
        return -1;
      }
      if (steps[0] !== steps[2] || steps[1] !== steps[3]) {
        if (turn >= 0 || (steps[0] === -steps[2] && steps[1] === -steps[3])) {
          return -1;
        }
        turn = i;
      }
    }
    return turn;
  },

  // Works out how the ground under `tiles` (a line in the order it was drawn; alongX as lineTiles
  // gives it) has to change for a piece to fit on every one of them.  skip(x, y) names tiles of the
  // line that are left alone; `fixed`, if given, is a set of corners (y * (N + 1) + x) that must
  // stay where they are, as what is built on must; level(x, y), if given, names tiles that must end
  // up level wherever they lie (a highway's, where its piece exists for level ground only).  A tile
  // on a straight stretch (a whole straight line, or either side of a line's one turn) may end up
  // level or an even slope along the line; the tile at a turn, every tile of a staircase and a
  // single tile end up level.  Each
  // cross-section takes the height of the corner on its tile's own row or column (the lower x or
  // y), which is the corner the game kept on 47 of the 69 cross-sections where the two differed,
  // and the heights are then held to MAX_RISE a tile going from the start of the line.  Dry land
  // is never sunk to the water, but shallow water may be filled in: Berlin's pipes run over
  // corners the game raised from 1 under the water to 2 above it.
  // Returns { land: Map(index into city.land -> height), bad: [[x, y, why]] }.
  planGrade(tiles, alongX, skip, fixed = null, level = null) {
    const { N, city } = this;
    const across = N + 1;
    const key = (cx, cy) => cy * across + cx;
    // corners that must end at one height are joined into a group, named by its first corner
    const parent = new Map();
    const order = [];
    const find = (k) => {
      if (!parent.has(k)) {
        parent.set(k, k);
        order.push(k);
      }
      let root = k;
      while (parent.get(root) !== root) {
        root = parent.get(root);
      }
      while (parent.get(k) !== root) {
        const next = parent.get(k);
        parent.set(k, root);
        k = next;
      }
      return root;
    };
    // the group that came first on the line keeps the name, and with it the height it would like
    const rank = new Map();
    const join = (a, b) => {
      const ra = find(a);
      const rb = find(b);
      if (ra === rb) {
        return;
      }
      if (rank.get(ra) <= rank.get(rb)) {
        parent.set(rb, ra);
      } else {
        parent.set(ra, rb);
      }
    };
    const seen = (k) => {
      if (!rank.has(k)) {
        rank.set(k, rank.size);
        find(k);
      }
    };
    const straight = alongX !== null && alongX !== undefined && tiles.length > 1;
    // whether a straight line runs toward higher x or y
    const last = tiles[tiles.length - 1];
    const forward = alongX ? last[0] >= tiles[0][0] : last[1] >= tiles[0][1];
    // a line with one turn (a power line, NETS.power.turns) is two straight stretches: each is
    // shaped as a straight line is, and the corner tile ends up level
    const turn = straight ? -1 : this.turnOf(tiles);
    const legAt = (i) => {
      if (straight) {
        return { alongX, forward };
      }
      if (turn < 0 || i === turn) {
        return null;
      }
      const [a, b] = i < turn ? [tiles[0], tiles[1]] : [tiles[turn], tiles[turn + 1]];
      return b[0] !== a[0]
        ? { alongX: true, forward: b[0] > a[0] }
        : { alongX: false, forward: b[1] > a[1] };
    };
    // [corner, corner, tile x, tile y]: the two ends of a tile that may slope
    const slopes = [];
    const shaped = [];
    for (let i = 0; i < tiles.length; i++) {
      const [x, y] = tiles[i];
      if (!this.inside(x, y) || skip(x, y)) {
        continue;
      }
      shaped.push([x, y]);
      const corners = [key(x, y), key(x + 1, y), key(x + 1, y + 1), key(x, y + 1)];
      const leg = legAt(i);
      if (!leg || (level && level(x, y))) {
        corners.forEach(seen);
        corners.forEach((k) => join(corners[0], k));
        continue;
      }
      // the cross-section the line reaches first, then the one it leaves by; the corner on the
      // tile's own row or column first in each
      const low = leg.alongX ? [corners[0], corners[3]] : [corners[0], corners[1]];
      const high = leg.alongX ? [corners[1], corners[2]] : [corners[3], corners[2]];
      const [near, far] = leg.forward ? [low, high] : [high, low];
      for (const section of [near, far]) {
        section.forEach(seen);
        join(section[0], section[1]);
      }
      slopes.push([near[0], far[0], x, y]);
    }
    // each group's limits: what is built holds a corner where it is; dry land moves no further than
    // MAX_MOVE and stays dry; the bed under water may sink any distance, or rise by MAX_MOVE even
    // if that brings it out of the water
    const groups = new Map();
    const bad = [];
    const tileOf = new Map();
    for (const [x, y] of shaped) {
      for (const k of [key(x, y), key(x + 1, y), key(x + 1, y + 1), key(x, y + 1)]) {
        if (!tileOf.has(find(k))) {
          tileOf.set(find(k), [x, y]);
        }
      }
    }
    for (const k of order) {
      const root = find(k);
      const cx = k % across;
      const cy = (k - cx) / across;
      const h = city.landAt(cx, cy);
      const w = city.waterAt(cx, cy);
      let group = groups.get(root);
      if (!group) {
        const rx = root % across;
        group = { lo: 0, hi: 255, want: city.landAt(rx, (root - rx) / across), cause: 0 };
        groups.set(root, group);
      }
      let lo = h > w ? Math.max(h - MAX_MOVE, w + 1) : h === w ? h : 0;
      let hi = h >= w ? h + MAX_MOVE : Math.max(w - 1, h + MAX_MOVE);
      let cause = h > w ? 0 : 1;
      if (this.cornerHeld(cx, cy) || (fixed && fixed.has(k))) {
        [lo, hi, cause] = [h, h, 2];
      }
      group.cause = Math.max(group.cause, cause);
      group.lo = Math.max(group.lo, lo);
      group.hi = Math.min(group.hi, hi);
    }
    // a group with no height it can be at: what is built there is to blame before the shore, and
    // the shore before the slope
    for (const [root, group] of groups) {
      if (group.lo > group.hi) {
        const [x, y] = tileOf.get(root);
        bad.push([x, y, [TOO_STEEP, SHORE, HELD][group.cause]]);
      }
    }
    if (bad.length) {
      return { land: new Map(), bad };
    }
    // narrow each group's limits by its neighbours' along the line, there and back, until nothing
    // moves (twice is enough for a line)
    const edges = slopes.map(([a, b, x, y]) => [groups.get(find(a)), groups.get(find(b)), x, y]);
    for (let pass = 0, moved = true; moved && pass < 8; pass++) {
      moved = false;
      for (const list of [edges, edges.slice().reverse()]) {
        for (const [a, b] of list) {
          for (const [p, q] of [
            [a, b],
            [b, a],
          ]) {
            if (q.lo < p.lo - MAX_RISE) {
              q.lo = p.lo - MAX_RISE;
              moved = true;
            }
            if (q.hi > p.hi + MAX_RISE) {
              q.hi = p.hi + MAX_RISE;
              moved = true;
            }
          }
        }
      }
    }
    for (const [root, group] of groups) {
      if (group.lo > group.hi) {
        const [x, y] = tileOf.get(root);
        bad.push([x, y, TOO_STEEP]);
      }
    }
    if (bad.length) {
      return { land: new Map(), bad };
    }
    // the heights, from the start of the line: as near what each group would like as its limits and
    // the group before it allow
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    for (const [a, b] of edges) {
      if (a.h === undefined && b.h === undefined) {
        a.h = clamp(a.want, a.lo, a.hi);
      }
      const [set, open] = a.h === undefined ? [b, a] : [a, b];
      if (open.h === undefined) {
        open.h = clamp(
          open.want,
          Math.max(open.lo, set.h - MAX_RISE),
          Math.min(open.hi, set.h + MAX_RISE),
        );
      }
    }
    for (const group of groups.values()) {
      if (group.h === undefined) {
        group.h = clamp(group.want, group.lo, group.hi);
      }
    }
    for (const [a, b, x, y] of edges) {
      if (Math.abs(a.h - b.h) > MAX_RISE) {
        bad.push([x, y, TOO_STEEP]);
      }
    }
    const land = new Map();
    if (!bad.length) {
      for (const k of order) {
        const cx = k % across;
        const cy = (k - cx) / across;
        const h = groups.get(find(k)).h;
        if (h !== city.landAt(cx, cy)) {
          land.set(city.landIndex(cx, cy), h);
        }
      }
    }
    return { land, bad };
  },

  // ----- the game's own reshaping of a straight line -----
  // How the game reshapes the ground under a straight drag of road, rail, power line, pipe or
  // subway, read from its code (docs/systems/LINE-SHAPING-NOTES.md).  SIMNTWRK.DLL hands each
  // straight run that has a tile no piece fits (one neither level nor an even slope of 1 or 2) to
  // SIMDIRT.DLL's CanPrepareForRoad (0x1000add0, planner 0x10007dc0), the same for every network
  // but the highway:
  // - The run's two ends are pinned.  A level end tile keeps its height and is left alone; any
  //   other end takes the mean of its four corners, rounded down, at its open edge.
  // - From the end with the lower x or y, each cross-section takes the height of one of its two
  //   corners (the lower y on a line along x, the higher x on a line along y), held within 2 of the
  //   cross-section before it and near enough the far end's height to reach it at 2 a tile.  The
  //   other corner of the cross-section is brought to the same height.
  // - Nothing limits how far the ground moves: the only refusal is when the two ends are too far
  //   apart in height for the run's length.  Water is not looked at.
  // - The ground round the run is then eased to within 4 a step (easeCorners()).
  // Then SIMNTWRK refuses the run (0x100077e7) if a corner that moves (on the run or eased beside
  // it) touches anything on the ground but trees, or a pipe or a tube of another network (here:
  // cornerHeld()).  The drag tool paints a refused run and everything after it in the drag red
  // (0x1000938b, 0x1000488d).
  // tiles is the line in the order it was drawn and alongX as lineTiles() gives it (null with one
  // turn: a power line); skip(x, y) names tiles that already have something on them.  A run goes
  // from one such tile to the next (or to the end of its leg) and includes them as its ends, so a
  // level piece it joins is not touched.  A diagonal or a single tile goes to planSteps().  Returns
  // what planGrade() returns, or null for a line off the map.  With `dry`
  // (a line on the ground) no corner at or under the water moves and none above it goes down to
  // it: mine, since a line on the ground would otherwise end up in the water, and the game's
  // roads, rail and power lines have no ground under water moved (LINE-SHAPING-NOTES.md).
  // The corners eased beside the line are not held to the water: the game's easing does not look
  // at it, and beside its bridge banks it moves ground under the water (159 of 169 such corners in
  // the six cities with their terrain are where it puts them; planBridge).
  planProfile(tiles, alongX, skip, dry = false) {
    const { city } = this;
    if (!tiles.length || !tiles.every(([x, y]) => this.inside(x, y))) {
      return null;
    }
    if (
      tiles.length === 1 ||
      ((alongX === null || alongX === undefined) && this.turnOf(tiles) < 0)
    ) {
      return this.planSteps(tiles, skip, dry);
    }
    // the straight legs: the whole line, or a power line's two either side of its one turn (the
    // game cuts its path into straight runs where the direction changes, 0x1000938b), as
    // [from, to, alongX] with indices into tiles, ends included
    let legs;
    if (alongX !== null && alongX !== undefined) {
      legs = [[0, tiles.length - 1, alongX]];
    } else {
      const turn = this.turnOf(tiles);
      if (turn < 0) {
        return null;
      }
      legs = [
        [0, turn, tiles[1][1] === tiles[0][1]],
        [turn, tiles.length - 1, tiles[turn + 1][1] === tiles[turn][1]],
      ];
    }
    // each leg's runs, cut at tiles that already have something on them, as [from, to, alongX]
    const runs = [];
    for (const [start, stop, legX] of legs) {
      let from = start;
      for (let i = start + 1; i <= stop; i++) {
        if (skip(...tiles[i]) || i === stop) {
          runs.push([from, i, legX]);
          from = i;
        }
      }
    }
    // corner (cy * (N + 1) + cx) -> its new height
    const across = this.N + 1;
    const moved = new Map();
    const height = (cx, cy) => {
      const k = cy * across + cx;
      return moved.has(k) ? moved.get(k) : city.landAt(cx, cy);
    };
    // the corners runs so far have set
    const shaped = new Set();
    for (const [a, b, alongX] of runs) {
      // whether a piece fits the tile as it lies: level, or an even slope of 1 or 2 up or down the
      // run (the game's test, 0x10016d00, also lets a slope across the line through; mine: such a
      // tile is reshaped, since no piece runs across a slope)
      const fits = (h) => {
        const rise = Math.max(...h) - Math.min(...h);
        const even = alongX ? h[0] === h[3] && h[1] === h[2] : h[0] === h[1] && h[3] === h[2];
        return rise === 0 || (rise <= MAX_RISE && even);
      };
      const run = tiles.slice(a, b + 1);
      if (run.every(([x, y]) => skip(x, y) || fits(this.corners(x, y)))) {
        continue;
      }
      // walk from the end with the lower x or y
      const along = alongX ? 0 : 1;
      const asc = run[0][along] <= run[run.length - 1][along] ? run : run.slice().reverse();
      const [x0, y0] = asc[0];
      const own = (i) => (alongX ? [x0 + i, y0] : [x0 + 1, y0 + i]);
      const other = (i) => (alongX ? [x0 + i, y0 + 1] : [x0, y0 + i]);
      // an end's pin; edge is the cross-section between it and the rest of the run.  An end that
      // already has something on it counts as level at that edge's height when the edge is level,
      // so what is there is left as it is (mine: the game's own pieces may move, and are fitted
      // again, 0x10008474)
      const pin = ([x, y], edge) => {
        const h = this.corners(x, y);
        const a = city.landAt(...own(edge));
        if (skip(x, y) && a === city.landAt(...other(edge))) {
          return { h: a, level: true };
        }
        return h.every((v) => v === h[0])
          ? { h: h[0], level: true }
          : { h: Math.floor((h[0] + h[1] + h[2] + h[3]) / 4), level: false };
      };
      const core = new Set();
      const start = pin(asc[0], 1);
      const end = pin(asc[asc.length - 1], asc.length - 1);
      // cross-section i is the edge on the low side of asc[i] (i = asc.length: the far edge)
      const first = start.level ? 1 : 0;
      const last = end.level ? asc.length - 1 : asc.length;
      let prev = 0;
      let why = '';
      for (let i = first; i <= last; i++) {
        const left = last - i;
        const lo = Math.max(i === first ? start.h : prev - MAX_RISE, end.h - MAX_RISE * left, 0);
        const hi = Math.min(i === first ? start.h : prev + MAX_RISE, end.h + MAX_RISE * left, 255);
        if (lo > hi) {
          why = TOO_STEEP;
          break;
        }
        const h = Math.min(Math.max(height(...own(i)), lo), hi);
        for (const [cx, cy] of [own(i), other(i)]) {
          moved.set(cy * across + cx, h);
          core.add(cy * across + cx);
        }
        prev = h;
      }
      // then the ground round the run is eased (as CanPrepareForRoad does, 0x100076e0), and the
      // run is refused if any corner that moves, on the run or beside it, is held
      // (mine: what earlier runs set is left as it is; the game may move it and fits its own
      // pieces again, 0x10008474)
      core.forEach((k) => shaped.add(k));
      const eased = this.easeCorners(moved, shaped);
      why = why || this.movedWhy(moved, [...core], dry) || this.movedWhy(moved, [...eased], false);
      if (why) {
        // the refused run and all after it in the drag, as the game paints them
        return { land: new Map(), bad: tiles.slice(a).map(([x, y]) => [x, y, why]) };
      }
    }
    // where runs meet (a power line's turn) a later run may have set again a corner an earlier one
    // eased round, so the ground round all of them is eased once more from where it started
    if (runs.length > 1 && shaped.size) {
      for (const k of [...moved.keys()]) {
        if (!shaped.has(k)) {
          moved.delete(k);
        }
      }
      const eased = this.easeCorners(moved, shaped);
      const why = this.movedWhy(moved, [...shaped], dry) || this.movedWhy(moved, [...eased], false);
      if (why) {
        return { land: new Map(), bad: tiles.map(([x, y]) => [x, y, why]) };
      }
    }
    const land = new Map();
    for (const [k, h] of moved) {
      const cx = k % across;
      const cy = (k - cx) / across;
      if (h !== city.landAt(cx, cy)) {
        land.set(city.landIndex(cx, cy), h);
      }
    }
    return { land, bad: [] };
  },

  // A diagonal line (a staircase of single steps) or a single tile.  The game levels a tile no
  // piece fits on its own: GetOptimalLevel (SIMDIRT.DLL 0x1000ac50) takes the mean of the corners
  // round it, rounded to the nearest, and CanLevelTerrain (0x1000a750) levels it there and eases
  // the ground round it (SIMNTWRK.DLL's path builder at 0x100050c9, and 0x100086c8 for two steps
  // of a line at a time when it is built).  A single tile is levelled so when it is neither level
  // nor an even slope of 1 or 2.  A diagonal piece lies only on level ground (16,841 of 16,841 in
  // the game's cities), so here each stretch of a staircase between tiles that already have
  // something on them is levelled as one at the mean of all its corners (mine: the game levels two
  // steps at a time, and how its steps come out level together was not read).  A stretch that
  // meets such a tile along a level edge takes that edge's height, so what is there is not
  // touched.  Returns what planGrade() returns.
  planSteps(tiles, skip, dry = false) {
    const { city } = this;
    const across = this.N + 1;
    const moved = new Map();
    const fits = (h) => {
      const rise = Math.max(...h) - Math.min(...h);
      return (
        rise === 0 ||
        (rise <= MAX_RISE && ((h[0] === h[1] && h[2] === h[3]) || (h[0] === h[3] && h[1] === h[2])))
      );
    };
    const keysOf = ([x, y]) => [
      [x, y],
      [x + 1, y],
      [x + 1, y + 1],
      [x, y + 1],
    ];
    // the stretches between tiles that have something on them, each with the tiles either side
    const stretches = [];
    let open = null;
    for (let i = 0; i < tiles.length; i++) {
      if (skip(...tiles[i])) {
        if (open) {
          open.after = tiles[i];
          stretches.push(open);
          open = null;
        }
        continue;
      }
      if (!open) {
        open = { tiles: [], before: i > 0 ? tiles[i - 1] : null, after: null, from: i };
      }
      open.tiles.push(tiles[i]);
    }
    if (open) {
      stretches.push(open);
    }
    const shaped = new Set();
    for (const stretch of stretches) {
      const shapes = stretch.tiles.map((t) => this.corners(...t));
      const needs =
        tiles.length === 1 ? !fits(shapes[0]) : shapes.some((h) => h.some((v) => v !== h[0]));
      if (!needs) {
        continue;
      }
      const core = new Set();
      for (const t of stretch.tiles) {
        for (const [cx, cy] of keysOf(t)) {
          core.add(cy * across + cx);
        }
      }
      // a level edge shared with a tile that has something on it sets the height
      let height = null;
      for (const next of [stretch.before, stretch.after]) {
        if (!next) {
          continue;
        }
        const shared = keysOf(next).filter(([cx, cy]) => core.has(cy * across + cx));
        if (shared.length === 2 && city.landAt(...shared[0]) === city.landAt(...shared[1])) {
          height = height === null ? city.landAt(...shared[0]) : height;
        }
      }
      if (height === null) {
        let sum = 0;
        for (const k of core) {
          const cx = k % across;
          sum += city.landAt(cx, (k - cx) / across);
        }
        height = Math.floor((sum + (core.size >> 1)) / core.size);
      }
      for (const k of core) {
        moved.set(k, height);
        shaped.add(k);
      }
      const eased = this.easeCorners(moved, shaped);
      const why = this.movedWhy(moved, [...core], dry) || this.movedWhy(moved, [...eased], false);
      if (why) {
        return { land: new Map(), bad: tiles.slice(stretch.from).map(([x, y]) => [x, y, why]) };
      }
    }
    const land = new Map();
    for (const [k, h] of moved) {
      const cx = k % across;
      const cy = (k - cx) / across;
      if (h !== city.landAt(cx, cy)) {
        land.set(city.landIndex(cx, cy), h);
      }
    }
    return { land, bad: [] };
  },

  // The rest of a line with a bridge or a tunnel in it.  The game takes the bridge's tiles out of
  // the drag (SIMNTWRK.DLL 0x10014a23: the pieces the bridge routine laid are dropped from the path
  // at 0x10014dba) and the tunnel's mouth (0x1001b47e after the tunnel routine), and what is left
  // goes through the run splitter (0x1000938b) and the planner as any line.  So here each
  // stretch of `tiles` whose tiles follow one another goes to planProfile(), one after another on
  // the ground the ones before leave.  A tile of `fixed` (tile key -> piece: the bridge's or the
  // tunnel's) next to either end of a stretch along the line is taken in as that end, so the run
  // is pinned to the edge it shares with it (mine: the game plans the run on its own, with its end
  // tile's own pin, and fits its pieces again afterwards).  skip and dry are planProfile()'s.
  // Returns what planGrade() returns, or null where planProfile() gives nothing.
  planAround(tiles, alongX, fixed, skip, dry = true) {
    const { N } = this;
    const stretches = [];
    for (const tile of tiles) {
      const last = stretches[stretches.length - 1];
      const prev = last && last[last.length - 1];
      if (prev && Math.abs(prev[0] - tile[0]) + Math.abs(prev[1] - tile[1]) === 1) {
        last.push(tile);
      } else {
        stretches.push([tile]);
      }
    }
    const land = new Map();
    for (const stretch of stretches) {
      // the way the stretch runs: along x, along y, or null where it turns
      let along = alongX;
      if (stretch.length > 1) {
        along = stretch.every(([, y]) => y === stretch[0][1])
          ? true
          : stretch.every(([x]) => x === stretch[0][0])
            ? false
            : null;
      }
      const run = stretch.slice();
      if (along !== null && along !== undefined) {
        const [ux, uy] = along ? [1, 0] : [0, 1];
        const has = ([x, y]) => this.inside(x, y) && fixed.has(y * N + x);
        const lo = run.reduce((a, b) => (b[0] * ux + b[1] * uy < a[0] * ux + a[1] * uy ? b : a));
        const hi = run.reduce((a, b) => (b[0] * ux + b[1] * uy > a[0] * ux + a[1] * uy ? b : a));
        const before = [lo[0] - ux, lo[1] - uy];
        const after = [hi[0] + ux, hi[1] + uy];
        const first = run[0] === lo;
        if (has(before)) {
          first ? run.unshift(before) : run.push(before);
        }
        if (has(after)) {
          first ? run.push(after) : run.unshift(after);
        }
      }
      const grade = this.onGradedLand(land, () => this.planProfile(run, along, skip, dry));
      if (!grade) {
        return null;
      }
      if (grade.bad.length) {
        const bad = grade.bad.filter(([x, y]) => !fixed.has(y * N + x));
        return { land: new Map(), bad: bad.length ? bad : grade.bad };
      }
      for (const [i, h] of grade.land) {
        land.set(i, h);
      }
    }
    return { land, bad: [] };
  },

  // The game's easing of the ground round what an operation has moved (SIMDIRT.DLL 0x100076e0 and
  // 0x10009920, run by CanPrepareForRoad, CanPrepareForHighway and CanLevelTerrain after their
  // plan): ring by ring outward from the corners the plan set, each corner of the next ring is
  // brought to within EASE of the corners next to it in the ring inside it, and the rings stop
  // where nothing changes.  Here: ring d is the corners next to ring d - 1 not yet reached, each
  // held to within EASE of its neighbours among the plan's corners (`core`, keys cy * (N + 1) + cx)
  // and the corners eased in the rings inside it; a ring holds only the corners that changed, so
  // the rings stop where the ground needs no easing, and nothing inside is touched again.  moved
  // (key -> height) gains the corners eased; returns their keys.  (The game also stops once a ring
  // holds 1,020 corners, which a line does not reach.)  Corners in `keep` are never moved (the
  // ground under another bridge, see planBridge).  `tally`, if given, gains [up, down] for each
  // ring: the height units its corners went up and down by, which is what the game charges the
  // Landscape tools for the easing (edit/terrain.js).
  easeCorners(moved, core, keep = null, tally = null) {
    const { N, city } = this;
    const across = N + 1;
    const height = (k) => {
      const cx = k % across;
      return moved.has(k) ? moved.get(k) : city.landAt(cx, (k - cx) / across);
    };
    const round = (k, fn) => {
      const cx = k % across;
      const cy = (k - cx) / across;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if ((dx || dy) && nx >= 0 && ny >= 0 && nx <= N && ny <= N) {
            fn(ny * across + nx);
          }
        }
      }
    };
    // the corners that hold the next ring: the plan's and those eased so far
    const holds = new Set(core);
    const reached = new Set(core);
    for (const k of keep || []) {
      reached.add(k);
    }
    const eased = new Set();
    let ring = [...core];
    while (ring.length && eased.size < 200000) {
      const next = [];
      for (const k of ring) {
        round(k, (n) => {
          if (!reached.has(n)) {
            reached.add(n);
            next.push(n);
          }
        });
      }
      const changed = [];
      for (const n of next) {
        let lo = 0;
        let hi = 255;
        round(n, (m) => {
          if (holds.has(m)) {
            lo = Math.max(lo, height(m) - EASE);
            hi = Math.min(hi, height(m) + EASE);
          }
        });
        const now = height(n);
        const to = lo > hi ? now : Math.min(Math.max(now, lo), hi);
        if (to !== now) {
          changed.push([n, to]);
        }
      }
      ring = [];
      if (tally && changed.length) {
        let up = 0;
        let down = 0;
        for (const [n, to] of changed) {
          const by = to - height(n);
          up += Math.max(by, 0);
          down += Math.max(-by, 0);
        }
        tally.push([up, down]);
      }
      for (const [n, to] of changed) {
        moved.set(n, to);
        eased.add(n);
        holds.add(n);
        ring.push(n);
      }
    }
    return eased;
  },

  // A plan's land (index into city.land -> height) with the ground round it eased as the game
  // eases it (easeCorners), for a planner that does not do it itself (the highway's, planGrade()).
  // The corners of `tiles` ([x, y], the tiles the plan shaped) stay as the plan has them.  Returns
  // { land, why }: why is '' or the reason the ground cannot be moved so (movedWhy; the water does
  // not stop the easing, see planProfile).
  easeLand(land, tiles) {
    const { N, city } = this;
    const across = N + 1;
    const moved = new Map();
    for (const [i, h] of land) {
      const cy = i % across;
      const cx = N - (i - cy) / across;
      moved.set(cy * across + cx, h);
    }
    const core = new Set(moved.keys());
    for (const [x, y] of tiles) {
      for (const [cx, cy] of [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ]) {
        core.add(cy * across + cx);
      }
    }
    const eased = this.easeCorners(moved, core);
    const why = this.movedWhy(moved, [...eased], false);
    const out = new Map(land);
    for (const k of eased) {
      const cx = k % across;
      out.set(city.landIndex(cx, (k - cx) / across), moved.get(k));
    }
    return { land: out, why };
  },

  // Why the ground cannot be moved as `moved` (corner key -> height) has it at the corners `keys`:
  // a corner that moves under or beside something built (the game's test, SIMNTWRK.DLL
  // 0x100077e7: anything on the ground but trees, or a pipe or a tube), or with `dry` (a line on
  // the ground) one at or under the water that moves or one above it that goes down to it (mine,
  // see planProfile).  '' if nothing stops it.
  movedWhy(moved, keys, dry) {
    const { city } = this;
    const across = this.N + 1;
    let why = '';
    for (const k of keys) {
      const cx = k % across;
      const cy = (k - cx) / across;
      const h = moved.get(k);
      const was = city.landAt(cx, cy);
      if (h === was) {
        continue;
      }
      if (this.cornerHeld(cx, cy)) {
        return HELD;
      }
      const water = city.waterAt(cx, cy);
      if (dry && (was <= water || h <= water)) {
        why = SHORE;
      }
    }
    return why;
  },

  // Runs fn() with the land as a plan from planGrade() would leave it, then puts the land back.
  // Returns what fn returns.
  onGradedLand(land, fn) {
    const city = this.city;
    const before = [...land.keys()].map((i) => [i, city.land[i]]);
    try {
      for (const [i, h] of land) {
        city.land[i] = h;
      }
      return fn();
    } finally {
      for (const [i, h] of before) {
        city.land[i] = h;
      }
    }
  },
};
