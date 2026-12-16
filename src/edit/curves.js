// Build mode's wide road curves: the 2 x 2 blocks the game lays where a straight road turns
// diagonal.
import { ALONG_X, ALONG_Y, AVENUE, CURVES, CURVE_FILL, CURVE_SETS, DIRS, FAR } from './tables.js';

// Methods of Editor (see ./editor.js).
export const curveEditing = {
  // Wide curves and the ends of avenues.  Tries the game's complex rules (those in curveRules) on
  // every tile within two of a change.  A rule fits when each tile it names holds the piece it names
  // (0 = no road, 5 = bare ground a road could go on, 1 = a road tile none of the simple rules fits:
  // in the game such a tile is still empty when the complex rules run, its piece comes from the
  // final table afterwards; `has` is for asking the simple rules).  It then writes one to four tiles
  // at once, one of which may be new (never one of `cleared`, the tiles being bulldozed).  Returns
  // the tiles written.
  curve(set, now, cleared, has) {
    const { N } = this;
    const R = this.assets.rules.ROAD;
    const convert = R.complexConvert;
    const loose = this.loose.road;
    const wrote = [];
    if (!this.curveRules.length) {
      return wrote;
    }
    const level = (x, y) => {
      const h = this.corners(x, y);
      return Math.max(...h) === Math.min(...h) && !this.wet(x, y);
    };
    // the sides a piece of the final table joins, by the table (a T or an avenue a rule writes must
    // not point an arm at bare ground)
    const arms = new Map();
    for (const [sides, code] of R.final) {
      arms.set(code, sides);
    }
    // a road tile no simple rule fits (see above)
    const waiting = (x, y, piece) => {
      if (!has || !loose.has(piece.id) || !level(x, y)) {
        return true;
      }
      const hit = {};
      this.ruleFor('road', x, y, has, now, hit);
      return !hit.rule;
    };
    // what the conditions see on the tiles round the one being tried, looked at once for all the
    // rules tried there (nothing changes until one of them fits): by FAR's slot, the tile itself
    // after them
    let seen = [];
    const look = (d, x, y) => {
      const slot = d === 255 ? FAR.length : d;
      let at = seen[slot];
      if (!at) {
        const offset = d === 255 ? [0, 0] : FAR[d];
        const qx = x + offset[0];
        const qy = y + offset[1];
        const piece = now(qx, qy);
        let code = piece ? (piece.id << 8) | piece.rot : 0;
        if (piece && convert && convert.has(code)) {
          code = convert.get(code);
        }
        at = seen[slot] = {
          qx,
          qy,
          piece,
          road: !!piece && this.kindsOf(piece.id).includes('road'),
          code,
          waits: undefined,
          bare: undefined,
        };
      }
      return at;
    };
    const fits = (rule, x, y) => {
      for (const [d, c] of rule.cond) {
        if (d !== 255 && !FAR[d]) {
          return false;
        }
        const at = look(d, x, y);
        const { qx, qy, piece, road } = at;
        if (c === 0) {
          if (road) {
            return false;
          }
        } else if (c === 1) {
          if (!road) {
            return false;
          }
          if (at.waits === undefined) {
            at.waits = waiting(qx, qy, piece);
          }
          if (!at.waits) {
            return false;
          }
        } else if (c === 5) {
          if (at.bare === undefined) {
            at.bare = !(
              piece ||
              !this.inside(qx, qy) ||
              this.buildingAt(qx, qy) ||
              !level(qx, qy) ||
              (cleared && cleared.has(qy * N + qx))
            );
          }
          if (!at.bare) {
            return false;
          }
        } else if (!piece || at.code !== c) {
          return false;
        }
      }
      let news = 0;
      for (const [d, c] of rule.out) {
        // only over bare ground or road pieces build mode handles, and only if it changes something
        const offset = d === 255 ? [0, 0] : FAR[d];
        if (!offset) {
          return false;
        }
        const qx = x + offset[0];
        const qy = y + offset[1];
        const piece = now(qx, qy);
        if (!this.inside(qx, qy) || !level(qx, qy)) {
          return false;
        }
        if (piece) {
          const kinds = this.kindsOf(piece.id);
          if (
            kinds.length !== 1 ||
            kinds[0] !== 'road' ||
            !(loose.has(piece.id) || CURVES.has(piece.id))
          ) {
            return false;
          }
          if (piece.id !== c >>> 8 || piece.rot !== (c & 3)) {
            news++;
          }
          // an avenue half runs on both ways along its median, a final-table piece joins where
          // the table says
          const sides = c >>> 8 === AVENUE ? ((c & 1) === 0 ? ALONG_X : ALONG_Y) : arms.get(c);
          if (
            sides !== undefined &&
            DIRS.some(([dx, dy], k) => {
              const beside = now(qx + dx, qy + dy);
              return sides & (1 << k) && !(beside && this.kindsOf(beside.id).includes('road'));
            })
          ) {
            return false;
          }
        } else {
          if (this.buildingAt(qx, qy)) {
            return false;
          }
          news++;
        }
      }
      return news > 0;
    };
    const near = new Set();
    for (const k of set.keys()) {
      const x = k % N;
      const y = (k - x) / N;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (this.inside(x + dx, y + dy)) {
            near.add((y + dy) * N + x + dx);
          }
        }
      }
    }
    // the rules a tile may take, by the piece on it: a rule that asks for one piece on its own
    // tile fits no tile holding another (kept while the rules are the same)
    if (!this.curvesBy || this.curvesBy.rules !== this.curveRules) {
      this.curvesBy = { rules: this.curveRules, lists: new Map() };
    }
    const lists = this.curvesBy.lists;
    const rulesFor = (piece) => {
      let code = (piece.id << 8) | piece.rot;
      if (convert && convert.has(code)) {
        code = convert.get(code);
      }
      let list = lists.get(code);
      if (!list) {
        list = this.curveRules.filter((rule) =>
          rule.cond.every(([d, c]) => d !== 255 || c === 0 || c === 1 || c === 5 || c === code),
        );
        lists.set(code, list);
      }
      return list;
    };
    for (const k of near) {
      const x = k % N;
      const y = (k - x) / N;
      const piece = now(x, y);
      if (!piece) {
        continue;
      }
      seen = [];
      for (const rule of rulesFor(piece)) {
        if (fits(rule, x, y)) {
          for (const [d, c] of rule.out) {
            const o = d === 255 ? [0, 0] : FAR[d];
            const q = (y + o[1]) * N + x + o[0];
            set.set(q, { id: c >>> 8, rot: c & 3, z: this.corners(x + o[0], y + o[1])[0] });
            wrote.push(q);
          }
          break;
        }
      }
    }
    return wrote;
  },

  // The wide curve a tile belongs to: { tiles: the four tiles, fill: the one the game added inside
  // the bend, if this kind has one }.
  curveBlock(x, y) {
    const piece = this.pieceAt(x, y);
    if (!piece || !CURVES.has(piece.id)) {
      return null;
    }
    const ids = CURVE_SETS.find((pieces) => pieces.includes(piece.id));
    const rot = piece.pos >>> 30;
    for (const [ox, oy] of [
      [x - 1, y - 1],
      [x, y - 1],
      [x - 1, y],
      [x, y],
    ]) {
      const tiles = [
        [ox, oy],
        [ox + 1, oy],
        [ox, oy + 1],
        [ox + 1, oy + 1],
      ];
      const pieces = tiles.map(([tx, ty]) => this.pieceAt(tx, ty));
      if (
        pieces.every((v) => v && ids.includes(v.id) && v.pos >>> 30 === rot) &&
        new Set(pieces.map((v) => v.id)).size === 4
      ) {
        const f = pieces.findIndex((v) => CURVE_FILL.has(v.id));
        return { tiles, fill: f < 0 ? null : tiles[f] };
      }
    }
    return null;
  },
};
