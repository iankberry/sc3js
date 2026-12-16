// Build mode's two networks under the ground: water pipes and the subway.  Each is a list of its
// own in the save and joins by tables of its own, and the game sets the two up alike
// (SIMNTWRK.DLL 0x100101b6 and 0x1000f3c6), so one set of methods lays both: ./pipes.js and
// ./subway.js name them for each.  docs/systems/WATER-NOTES.md describes the pipes,
// docs/systems/SUBWAY-NOTES.md the subway.
import { ALONG_X, ALONG_Y, AROUND, DIRS, FAR, NET_HI } from './tables.js';

// Why a piece does not fit the ground as it lies.  planLine() answers these by reshaping the
// ground (./grading.js).
const UNEVEN = 'the ground is too uneven here';

// What the editor keeps about one network under the ground.  `list` is its list in the save,
// `spec` its entry in ./tables.js (label, price key, slope pieces), `nodes` the buildings that are
// pieces of it (kind number -> the piece each counts as), `rules` the game's tables for it, `seed`
// the piece a new tile counts as until its own is chosen (the crossing) and `noun` what messages
// call it.  `wide`, for the subway, is { straight: [along x, along y], narrow: { piece -> the
// straight piece it is drawn in place of } }: see widen().  A diagonal piece is one only the
// eight-neighbour rules hand out.
export function underLine(name, list, spec, nodes, rules, seed, noun, wide = null) {
  const ready = !!(rules && rules.final && rules.set && (!wide || rules.complex));
  const diag = new Set();
  if (ready && rules.simple) {
    const plain = new Set([...rules.final.values()].map((c) => c >>> 8));
    for (const group of rules.simple.values()) {
      for (const rule of group) {
        if (!plain.has(rule.out >>> 8)) {
          diag.add(rule.out >>> 8);
        }
      }
    }
  }
  return {
    name,
    list,
    label: spec.label,
    fam: spec.fam,
    slope: spec.slope,
    slopeIds: new Set([...spec.slope[1], ...spec.slope[2]]),
    nodes,
    rules,
    ready,
    diag,
    seed,
    noun,
    wide,
    across: 'on a slope a ' + noun + ' can only run straight up or down it',
    // index + 1 of the line's piece under each tile; Editor.reindex() fills it
    index: null,
  };
}

// Methods of Editor (see ./editor.js).  `line` is one of this.lines.
export const undergroundEditing = {
  // ----- lookups -----
  // The line's piece under a tile, or null.
  lineAt(line, x, y) {
    const i = this.inside(x, y) ? line.index[y * this.N + x] : 0;
    return i ? this.city.nets[line.list][i - 1] : null;
  },

  // The building on a tile that is a piece of the line (a pump for the pipes, a station for the
  // subway), or null.
  lineNode(line, x, y) {
    const building = this.buildingAt(x, y);
    return building && line.nodes[building.fam] ? building : null;
  },

  // ----- which piece -----
  // The piece the game's tables give the line on a level tile, as id << 8 | turn.  now(x, y) gives
  // what is on a tile of the network as { id, rot } (one of its buildings counts, under its own
  // id) or null.  The eight-neighbour rules come first: they turn the corners of a staircase into
  // diagonal pieces.  Their conditions name the piece a neighbour must be, read through the game's
  // Convert table (a slope piece counts as the straight one, a building as a crossing).  Otherwise
  // the four sides pick from the final table.
  lineRule(line, x, y, now) {
    const rules = line.rules;
    let bits = 0;
    for (let d = 0; d < 8; d++) {
      if (
        now(x + AROUND[d][0], y + AROUND[d][1]) ||
        (d < 4 && this.linkedOut(line.name, x, y, d))
      ) {
        bits |= 1 << d;
      }
    }
    const code = (d) => {
      const piece = now(x + AROUND[d][0], y + AROUND[d][1]);
      if (!piece) {
        return -1;
      }
      const c = (piece.id << 8) | piece.rot;
      return rules.convert && rules.convert.has(c) ? rules.convert.get(c) : c;
    };
    for (const rule of (rules.simple && rules.simple.get(bits)) || []) {
      if (rule.cond.every(([d, c]) => d < 8 && code(d) === c)) {
        if (rules.set.has(rule.out >>> 8)) {
          return rule.out;
        }
        break;
      }
    }
    return rules.final.get(bits & 15);
  },

  // The line's piece for one tile: by the tables on level ground, the slope piece on an even slope
  // of 1 or 2 that the line runs straight up or down.  axis is the direction of the stretch being
  // laid ('x', 'y' or null).  Returns { id, rot, z } or why nothing fits.
  linePiece(line, x, y, now, axis) {
    const h = this.corners(x, y);
    const lo = Math.min(...h);
    const hi = Math.max(...h);
    if (hi === lo) {
      const code = this.lineRule(line, x, y, now);
      return code === undefined
        ? 'no piece for this join'
        : { id: code >>> 8, rot: code & 3, z: h[0] };
    }
    const rise = hi - lo;
    const up = h.map((v) => v === hi);
    const even = h.every((v) => v === hi || v === lo) && up.filter(Boolean).length === 2;
    if (!even || rise > 2) {
      return UNEVEN;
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
      return UNEVEN;
    }
    let bits = 0;
    for (let d = 0; d < 4; d++) {
      if (now(x + DIRS[d][0], y + DIRS[d][1]) || this.linkedOut(line.name, x, y, d)) {
        bits |= 1 << d;
      }
    }
    const want =
      axis ||
      (bits & ALONG_X && !(bits & ALONG_Y)
        ? 'x'
        : bits & ALONG_Y && !(bits & ALONG_X)
          ? 'y'
          : slopeAxis);
    if (want !== slopeAxis) {
      return line.across;
    }
    return { id: line.slope[rise][slopeAxis === 'y' ? 0 : 1], rot, z: h[0] };
  },

  // ----- planning -----
  // Works out what laying the line on `tiles` would do, or (removing) what taking it off them
  // would.  Returns { ok, bad, set: Map(tile index -> piece or null), land, cost, why }, as planNet
  // does.  A tile that already has the line, or holds one of its buildings, costs nothing and is
  // left as it is; the pieces beside a change are chosen again so that they join it.  The line
  // passes under buildings, roads and water.  Where the ground is too rough for a piece it is
  // reshaped, as the game reshapes it: `land` lists the corners that change, as [index into
  // city.land, height].
  planLine(line, tiles, alongX, removing = false) {
    const early = !removing && line === this.lines.subway && this.notYet('subway');
    if (early) {
      const bad = tiles.map(([x, y]) => [x, y, early]);
      return { ok: false, bad, set: new Map(), land: [], cost: null, laid: 0, why: early };
    }
    const plan = this.planLineOn(line, tiles, alongX, removing);
    plan.land = [];
    if (removing || !plan.bad.some((b) => b[2] === UNEVEN || b[2] === line.across)) {
      return plan;
    }
    // a straight line as the game reshapes it (./grading.js planProfile), anything else as before
    const skip = (x, y) => this.lineAt(line, x, y) || this.lineNode(line, x, y);
    const grade = this.planProfile(tiles, alongX, skip) || this.planGrade(tiles, alongX, skip);
    if (grade.bad.length) {
      return { ...plan, ok: false, bad: grade.bad, why: grade.bad[0][2] };
    }
    const graded = this.onGradedLand(grade.land, () => this.planLineOn(line, tiles, alongX, false));
    graded.land = graded.bad.length ? [] : [...grade.land];
    return graded;
  },

  // planLine() on the ground as it lies.
  planLineOn(line, tiles, alongX, removing) {
    const { N } = this;
    const bad = [];
    const extra = new Set();
    const gone = new Set();
    const set = new Map();
    const seeds = [];
    for (const [x, y] of tiles) {
      if (!this.inside(x, y)) {
        if (!removing) {
          bad.push([x, y, 'off the map']);
        }
        continue;
      }
      const k = y * N + x;
      seeds.push(k);
      if (removing) {
        if (this.lineAt(line, x, y)) {
          gone.add(k);
          set.set(k, null);
        }
      } else if (!this.lineAt(line, x, y) && !this.lineNode(line, x, y)) {
        extra.add(k);
      }
    }
    const narrow = line.wide ? line.wide.narrow : null;
    const now = (x, y) => {
      if (!this.inside(x, y)) {
        return null;
      }
      const k = y * N + x;
      const building = this.lineNode(line, x, y);
      if (building) {
        return { id: line.nodes[building.fam], rot: 0, node: true };
      }
      if (set.has(k)) {
        return set.get(k);
      }
      const piece = this.lineAt(line, x, y);
      if (!piece) {
        return extra.has(k) ? { id: line.seed, rot: 0 } : null;
      }
      // a wide stretch is joined as the straight pieces it is made from; widen() draws it again
      return narrow && narrow[piece.id]
        ? { id: narrow[piece.id], rot: 0, z: piece.z }
        : { id: piece.id, rot: piece.pos >>> 30, z: piece.z };
    };
    const axis =
      tiles.length > 1 && alongX !== null && alongX !== undefined ? (alongX ? 'x' : 'y') : null;
    for (const k of extra) {
      const x = k % N;
      const y = (k - x) / N;
      const piece = this.linePiece(line, x, y, now, axis);
      if (typeof piece === 'string') {
        bad.push([x, y, piece]);
      } else {
        set.set(k, piece);
      }
    }
    // The tiles around the change, until nothing moves: each takes the piece the tables give it
    // now.  Away from the change only diagonal pieces come and go, so a network the game laid is
    // otherwise left as the file has it.
    const queue = [];
    const queued = new Set();
    const tries = new Map();
    const near = new Set();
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
      for (const [dx, dy] of DIRS) {
        if (this.inside(x + dx, y + dy)) {
          near.add((y + dy) * N + x + dx);
        }
      }
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          push(x + dx, y + dy);
        }
      }
    }
    while (queue.length && !bad.length) {
      const k = queue.shift();
      const x = k % N;
      const y = (k - x) / N;
      queued.delete(k);
      const piece = now(x, y);
      if (!piece || piece.node || line.slopeIds.has(piece.id)) {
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
      tries.set(k, tried);
      const out = this.lineRule(line, x, y, now);
      if (out === undefined || (out >>> 8 === piece.id && (out & 3) === piece.rot)) {
        continue;
      }
      if (!extra.has(k) && !near.has(k) && !line.diag.has(out >>> 8) && !line.diag.has(piece.id)) {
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
    if (line.wide && !bad.length) {
      this.widen(line, set, now, seeds);
    }
    const cost = removing || !this.priced ? null : extra.size * this.placing(line.fam);
    const broke = !bad.length && !this.afford(cost);
    return {
      ok: !bad.length && !broke,
      bad,
      set,
      cost,
      laid: extra.size,
      why: bad.length ? bad[0][2] : broke ? this.short(cost) : '',
    };
  },

  // Draws the long straight runs of a line two tracks wide, as the game's complex rules do for the
  // subway.  A rule names the piece the tile itself must be and pieces beside it, up to two tiles
  // off along the run (0 = none of this network; a station counts as a crossing, by the game's
  // Complex_Convert table), and gives the piece the tile becomes.  Applied until nothing changes
  // they leave a run of five or more straight pieces as: straight, the piece that opens the wide
  // stretch, wide pieces, the piece that closes it, straight.  All 19,680 straight and wide pieces
  // of the bundled cities are what this gives.  Every run within two tiles of a change is drawn
  // afresh from its straight pieces, which is what now() gives for it, and what comes out goes
  // into `set` where it differs from the file.
  // Mine: the stand-in 1 is read as any piece of the network and, of the rules that fit, the last
  // counts.  Reading 1 as nothing and taking the first rule gives the same pieces in every city.
  widen(line, set, now, seeds) {
    const { N } = this;
    const { straight } = line.wide;
    const rules = line.rules;
    const convert = rules.complexConvert;
    const run = new Map();
    const wide = new Map();
    const at = (x, y) => (this.inside(x, y) && wide.get(y * N + x)) || now(x, y);
    const straightOn = (x, y, a) => {
      const piece = now(x, y);
      return !!piece && !piece.node && piece.id === straight[a];
    };
    // the runs to draw again: whole, from every straight piece within two tiles of a change
    for (const k of new Set([...set.keys(), ...seeds])) {
      const x = k % N;
      const y = (k - x) / N;
      for (let a = 0; a < 2; a++) {
        for (let i = -2; i <= 2; i++) {
          for (const [qx, qy] of [
            [x + i, y],
            [x, y + i],
          ]) {
            if (!straightOn(qx, qy, a) || run.has(qy * N + qx)) {
              continue;
            }
            const dx = a === 0 ? 1 : 0;
            const dy = 1 - dx;
            for (const way of [-1, 1]) {
              for (let tx = qx, ty = qy; straightOn(tx, ty, a); tx += way * dx, ty += way * dy) {
                run.set(ty * N + tx, a);
              }
            }
          }
        }
      }
    }
    const fits = (rule, x, y) =>
      rule.cond.every(([d, c]) => {
        const offset = d === 255 ? [0, 0] : FAR[d];
        const piece = offset ? at(x + offset[0], y + offset[1]) : null;
        if (c === 0 || c === 1) {
          return !!piece === (c === 1);
        }
        if (!piece) {
          return false;
        }
        const code = (piece.id << 8) | piece.rot;
        return (convert && convert.has(code) ? convert.get(code) : code) === c;
      });
    let moved = run.size > 0;
    for (let round = 0; moved && round < 2 * N; round++) {
      moved = false;
      for (const [k, a] of run) {
        const x = k % N;
        const y = (k - x) / N;
        const piece = at(x, y);
        if (piece.id !== straight[a]) {
          continue;
        }
        let out = -1;
        for (const rule of rules.complex) {
          if (rule.out.length === 1 && rule.out[0][0] === 255 && fits(rule, x, y)) {
            out = rule.out[0][1];
          }
        }
        if (out >= 0 && out >>> 8 !== piece.id) {
          wide.set(k, { id: out >>> 8, rot: out & 3, z: piece.z });
          moved = true;
        }
      }
    }
    for (const k of run.keys()) {
      const x = k % N;
      const y = (k - x) / N;
      const piece = at(x, y);
      const kept = this.lineAt(line, x, y);
      if (kept && kept.id === piece.id && kept.pos >>> 30 === piece.rot && kept.z === piece.z) {
        set.delete(k);
      } else {
        set.set(k, { id: piece.id, rot: piece.rot, z: piece.z });
      }
    }
  },

  // ----- laying and taking up -----
  // Carries out a plan from planLine(): writes its pieces into the city.  Returns whether anything
  // changed.
  applyLine(line, plan) {
    const city = this.city;
    const N = this.N;
    const list = city.nets[line.list].slice();
    const drop = new Set();
    let changed = false;
    // rough ground is reshaped under a new stretch
    for (const [i, h] of plan.land || []) {
      city.land[i] = h;
    }
    for (const [k, piece] of plan.set) {
      const x = k % N;
      const y = (k - x) / N;
      const i = line.index[k];
      const record = piece && {
        pos: (x | (y << 11) | (piece.z << 22) | (piece.rot << 30)) >>> 0,
        x,
        y,
        z: piece.z,
        id: piece.id,
        hi: NET_HI,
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
      changed = true;
    }
    city.nets[line.list] = drop.size ? list.filter((_, i) => !drop.has(i)) : list;
    this.reindex();
    // the reshaped ground may lie under pieces of this line or the other
    this.settleUnder(plan.land);
    return changed;
  },

  // Lays the line along the tiles and pays for it.  Returns the plan; nothing changes unless
  // plan.ok.
  layLine(line, tiles, alongX) {
    const plan = this.planLine(line, tiles, alongX);
    if (plan.ok && plan.set.size) {
      this.begin();
      this.applyLine(line, plan);
      this.pay(plan.cost);
    }
    return plan;
  },

  // ----- when the ground moves under them -----
  // The pieces of both lines on the tiles round the corners in `land` (pairs of [index into
  // city.land, height], as the plans hold them) fitted again to the ground as it now lies.  Every
  // pipe and piece of subway in the game's cities (123,194 and 30,175) is at the height of its
  // tile's first corner, but nothing that moves the ground looks under it: the Landscape tools ask
  // only what is on the surface (docs/systems/TERRAIN-TOOLS-NOTES.md), and a line's own reshaping
  // may move the corners of its own pieces.  Without this a pipe stays at the height the ground had
  // when it was laid, and a stretch laid down a dip and then levelled over is drawn in pieces sunk
  // in the ground.  Returns whether anything changed.
  settleUnder(land) {
    const { N } = this;
    const across = N + 1;
    const tiles = new Map();
    for (const [i] of land || []) {
      const cx = N - Math.floor(i / across);
      const cy = i % across;
      for (const [x, y] of [
        [cx - 1, cy - 1],
        [cx, cy - 1],
        [cx - 1, cy],
        [cx, cy],
      ]) {
        if (this.inside(x, y)) {
          tiles.set(y * N + x, [x, y]);
        }
      }
    }
    let changed = false;
    for (const line of Object.values(this.lines)) {
      changed = this.refitLine(line, [...tiles.values()]) || changed;
    }
    return changed;
  },

  // The line's pieces on these tiles fitted to the ground as it now lies: on level ground the
  // piece its tables give, on an even slope it runs straight up or down the slope piece, each at
  // the height of its tile's first corner.  Where no piece fits (rough ground, or a slope the
  // line crosses) the piece is kept, at the height where it meets the line beside it
  // (meetingHeight).  Mine: which piece the game would give there,
  // and whether it would keep the pipe at all, is not known (its retiler drops a piece it has no
  // slope for, sc3kre re/analysis/TILER_SIM.md, but nothing that moves the ground calls it).
  // Returns whether anything changed.
  refitLine(line, tiles) {
    if (!line.ready) {
      return false;
    }
    const { N } = this;
    const narrow = line.wide ? line.wide.narrow : null;
    const set = new Map();
    const now = (x, y) => {
      if (!this.inside(x, y)) {
        return null;
      }
      const k = y * N + x;
      const building = this.lineNode(line, x, y);
      if (building) {
        return { id: line.nodes[building.fam], rot: 0, node: true };
      }
      if (set.has(k)) {
        return set.get(k);
      }
      const piece = this.lineAt(line, x, y);
      if (!piece) {
        return null;
      }
      return narrow && narrow[piece.id]
        ? { id: narrow[piece.id], rot: 0, z: piece.z }
        : { id: piece.id, rot: piece.pos >>> 30, z: piece.z };
    };
    const mine = tiles.filter(([x, y]) => this.lineAt(line, x, y));
    const fitted = new Set();
    // twice round, so that a piece is joined to what its neighbours have just become
    for (let round = 0; round < 2; round++) {
      for (const [x, y] of mine) {
        const k = y * N + x;
        const piece = this.linePiece(line, x, y, now, null);
        if (typeof piece === 'string') {
          const was = now(x, y);
          set.set(k, {
            id: was.id,
            rot: was.rot,
            z: this.meetingHeight(line, x, y, was, now, fitted),
          });
        } else {
          set.set(k, piece);
          fitted.add(k);
        }
      }
    }
    if (line.wide && set.size) {
      this.widen(line, set, now, [...set.keys()]);
    }
    for (const [k, piece] of set) {
      const kept = this.lineAt(line, k % N, (k - (k % N)) / N);
      if (
        kept &&
        piece &&
        kept.id === piece.id &&
        kept.pos >>> 30 === piece.rot &&
        kept.z === piece.z
      ) {
        set.delete(k);
      }
    }
    return set.size ? this.applyLine(line, { set, land: [] }) : false;
  },

  // The height for a piece kept where no piece fits the ground: the height at which it meets a
  // level piece of the line beside it that has just been fitted to the ground (a key in
  // `fitted`), so that the line is drawn whole.  A slope piece meets one at either end (its high
  // end first); a level piece meets any beside it.  With none the piece keeps the height it had.
  meetingHeight(line, x, y, piece, now, fitted) {
    const level = (qx, qy) => {
      const q = this.inside(qx, qy) && fitted.has(qy * this.N + qx) ? now(qx, qy) : null;
      return q && !q.node && !line.slopeIds.has(q.id) ? q.z : null;
    };
    for (const rise of [1, 2]) {
      const along = line.slope[rise].indexOf(piece.id);
      if (along < 0) {
        continue;
      }
      // [running along y, running along x]; turn 0 is high toward the lower y (x), turn 2 toward
      // the higher, and the height kept is the first corner's
      const d = piece.rot === 0 ? -1 : 1;
      const [hx, hy] = along === 0 ? [x, y + d] : [x + d, y];
      const [lx, ly] = along === 0 ? [x, y - d] : [x - d, y];
      let high = level(hx, hy);
      if (high === null && level(lx, ly) !== null) {
        high = level(lx, ly) + rise;
      }
      return high === null ? piece.z : piece.rot === 0 ? high : high - rise;
    }
    for (const [dx, dy] of DIRS) {
      const z = level(x + dx, y + dy);
      if (z !== null) {
        return z;
      }
    }
    return piece.z;
  },

  // Pieces of the lines left off their ground, fitted to it: a piece not at the height of its
  // tile's first corner, or a slope piece on level ground, neither of which any city the game
  // saved has.  The port left such pieces behind before settleUnder() (a stretch levelled over
  // with the Landscape tools).  Returns whether anything changed.
  settleStale() {
    let changed = false;
    for (const line of Object.values(this.lines)) {
      const off = (p) => {
        const h = this.corners(p.x, p.y);
        return p.z !== h[0] || (line.slopeIds.has(p.id) && Math.min(...h) === Math.max(...h));
      };
      const stale = (this.city.nets[line.list] || [])
        .filter((p) => this.inside(p.x, p.y) && off(p))
        .map((p) => [p.x, p.y]);
      if (stale.length) {
        changed = this.refitLine(line, stale) || changed;
      }
    }
    return changed;
  },

  // The pieces beside these tiles join afresh, and any piece of the line on them goes: for when
  // one of the line's buildings is put up or taken down.
  rejoinLine(line, tiles) {
    if (line.ready) {
      this.applyLine(line, this.planLine(line, tiles, null, true));
    }
  },

  // How many of the tiles have the line under them.
  lineCount(line, tiles) {
    return tiles.filter(([x, y]) => this.lineAt(line, x, y)).length;
  },

  // The line's own buildings that stand on any of these tiles (a pump, a tower or a plant for the
  // pipes, a station for the subway), as a set of their indexes in the city's list.
  lineNodesOn(line, tiles) {
    const found = new Set();
    for (const [x, y] of tiles) {
      const i = this.inside(x, y) ? this.buildingIndex[y * this.N + x] : 0;
      if (i && line.nodes[this.city.buildings[i - 1].fam]) {
        found.add(i - 1);
      }
    }
    return found;
  },

  // The tiles these buildings stand on.
  nodeTiles(indexes) {
    const tiles = [];
    for (const i of indexes) {
      const b = this.city.buildings[i];
      tiles.push(...this.footprint({ w: b.w || 1, d: b.d || 1 }, b.x, b.y));
    }
    return tiles;
  },

  // What the bulldozer takes under the ground: on each line it is given (`only`, or both), the
  // tiles of the line and the line's own buildings standing on the tiles.  The game's bulldozer
  // works on the occupants of the view it is in (SIMGEOM.DLL 0x100091e2: the subway's view hands
  // it the second underground occupant manager, the pipes' view the first), and those hold the
  // stations and the water buildings as well as the tubes and pipes, as its Query shows.
  // Returns [{ line, tiles: count of tiles of line, nodes: set of building indexes }].
  underGoing(tiles, only = null) {
    return Object.values(this.lines)
      .filter((line) => !only || line === only)
      .map((line) => ({
        line,
        tiles: this.lineCount(line, tiles),
        nodes: this.lineNodesOn(line, tiles),
      }));
  },

  // Taking up what lies under the ground costs the demolition price for each tile of pipe and each
  // tile of subway, and for each tile a station or a water building stands on (as the bulldozer's
  // price on the surface), of the one network `only` names or of both; null when nothing is being
  // charged.
  underBulldozeCost(tiles, only = null) {
    if (!this.priced) {
      return null;
    }
    let count = 0;
    for (const going of this.underGoing(tiles, only)) {
      count += going.tiles + this.nodeTiles(going.nodes).length;
    }
    return count * this.special('Demolish');
  },

  // Takes up the pipes and the subway under these tiles, with the stations and water buildings on
  // them, or those of the one network `only` names, and pays for it.  Returns how many tiles of
  // each line went and how many buildings, as { pipes, subway, buildings } (all 0 if there was
  // nothing or the city cannot pay).  The game shows the two in views of their own, so its
  // bulldozer is given the one in view (app/tool-preview.js).
  bulldozeUnder(tiles, only = null) {
    const goings = this.underGoing(tiles, only);
    const count = { pipes: 0, subway: 0, buildings: 0 };
    const gone = new Set();
    for (const going of goings) {
      count[going.line.name === 'pipe' ? 'pipes' : 'subway'] = going.tiles;
      count.buildings += going.nodes.size;
      going.nodes.forEach((i) => gone.add(i));
    }
    const cost = this.underBulldozeCost(tiles, only);
    if (!(count.pipes + count.subway + count.buildings) || !this.afford(cost)) {
      return { pipes: 0, subway: 0, buildings: 0 };
    }
    this.begin();
    this.pay(cost);
    // where a building stood, the pieces of its line beside it end there
    const spots = new Map(goings.map((going) => [going.line, this.nodeTiles(going.nodes)]));
    if (gone.size) {
      this.takeBuildings(gone);
      this.reindex();
    }
    for (const going of goings) {
      const freed = spots.get(going.line);
      if (going.tiles || (freed.length && going.line.ready)) {
        this.applyLine(going.line, this.planLine(going.line, [...tiles, ...freed], null, true));
      }
    }
    this.unlinkGone();
    return count;
  },
};
