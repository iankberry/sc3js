// Build mode's power lines: where the poles stand, the two pieces a line has on a slope (a pylon
// and bare wire), and reshaping rough ground under a new line as the game does.
// docs/systems/POWER-LINES-NOTES.md has what was read off the game's cities.
import {
  NETS,
  POLE_X,
  POLE_Y,
  SLOPE_WIRE,
  WIRE,
  WIRES_AFTER_A_SLOPE,
  WIRES_BETWEEN_POLES,
  WIRES_ON_A_SLOPE,
} from './tables.js';

// Methods of Editor (see ./editor.js).
export const powerEditing = {
  // ----- power lines -----
  // What a power-line piece on a slope is, for a piece as a plan holds it ({ id, rot }): { axis:
  // 'x' or 'y', rise: 1 or 2, pylon: whether a pylon stands on it }.  null for any other piece.
  powerSlope(piece) {
    if (!piece) {
      return null;
    }
    for (const rise of [1, 2]) {
      if (piece.id === SLOPE_WIRE[rise]) {
        return { axis: piece.rot & 1 ? 'y' : 'x', rise, pylon: false };
      }
      const i = NETS.power.slope[rise].indexOf(piece.id);
      if (i >= 0) {
        return { axis: i ? 'x' : 'y', rise, pylon: true };
      }
    }
    return null;
  },

  // The pylon that stands on the same slope as a power-line piece, the same way round.  The pylon
  // has two turns (high side toward x-1 or y-1, and the other way) where the wire has four.
  slopePylon(piece, slope) {
    return {
      id: NETS.power.slope[slope.rise][slope.axis === 'y' ? 0 : 1],
      rot: piece.rot & 2,
      z: piece.z,
    };
  },

  // The bare wire for the same slope as a power-line piece, the same way round.
  slopeWire(piece, slope) {
    return {
      id: SLOPE_WIRE[slope.rise],
      rot: (piece.rot & 2) | (slope.axis === 'y' ? 1 : 0),
      z: piece.z,
    };
  },

  // Stands the poles of a power line that has just been planned.  `tiles` is the line in the order
  // it was drawn, `chosen` the indexes of the tiles whose piece the plan chose afresh, `set` the
  // plan's pieces (changed here) and now(x, y) the piece a tile will hold.
  // On level ground a line is bare wire with a pole after every three tiles of it: the count goes
  // back along the line as drawn, and a pole already there stays.
  // On a slope a pylon stands wherever the line's next tile, either way, is not a slope too: at
  // the top and the foot of every slope (329 of 329 such tiles in the bundled cities).  Between two
  // sloping tiles the line is bare wire, with a pylon after four tiles of it (no bundled city has
  // five in a row).  After a pylon on a slope the next pole comes two tiles of wire on.
  standPoles(tiles, chosen, set, now) {
    const { N } = this;
    let last = null;
    for (const [x, y] of tiles) {
      // the tile before this one on the line, unless the line jumps here (over a water crossing)
      const back = last && Math.abs(x - last[0]) + Math.abs(y - last[1]) === 1 ? last : null;
      last = [x, y];
      const k = y * N + x;
      const piece = set.get(k);
      if (!chosen.has(k) || !piece) {
        continue;
      }
      const dx = back ? x - back[0] : 0;
      const dy = back ? y - back[1] : 0;
      const record = this.pieceAt(x, y);
      const old = record && { id: record.id, rot: record.pos >>> 30 };
      const slope = this.powerSlope(piece);
      if (slope) {
        const [sx, sy] = slope.axis === 'x' ? [1, 0] : [0, 1];
        const sloping = (side) => {
          const next = this.powerSlope(now(x + side * sx, y + side * sy));
          return !!next && next.axis === slope.axis;
        };
        const was = this.powerSlope(old);
        let pylon = !sloping(-1) || !sloping(1) || (!!was && was.pylon);
        // wire that is there already stays wire; new wire counts back along the line
        if (!pylon && !was) {
          let run = 0;
          if (back && (dx !== 0) === (slope.axis === 'x')) {
            while (run < WIRES_ON_A_SLOPE) {
              const behind = this.powerSlope(now(x - dx * (run + 1), y - dy * (run + 1)));
              if (!behind || behind.pylon || behind.axis !== slope.axis) {
                break;
              }
              run++;
            }
          }
          pylon = run >= WIRES_ON_A_SLOPE;
        }
        set.set(k, pylon ? this.slopePylon(piece, slope) : this.slopeWire(piece, slope));
      } else if (piece.id === WIRE) {
        const pole = piece.rot ? POLE_Y : POLE_X;
        let run = 0;
        let stop = null;
        if (back && (dx !== 0) === !piece.rot) {
          while (run < WIRES_BETWEEN_POLES) {
            const behind = now(x - dx * (run + 1), y - dy * (run + 1));
            if (!behind || behind.id !== WIRE) {
              stop = behind;
              break;
            }
            run++;
          }
        }
        const pylon = this.powerSlope(stop);
        const afterSlope = !!pylon && pylon.pylon && run >= WIRES_AFTER_A_SLOPE;
        if ((old && old.id === pole) || run >= WIRES_BETWEEN_POLES || afterSlope) {
          set.set(k, { id: pole, rot: 0, z: piece.z });
        }
      }
    }
  },

  // Bare wire on a slope hangs between the slope pieces on either side of it.  When the tile on
  // one side changes (dx, dy away) and no longer holds a slope piece of the same line, the wire's
  // tile takes a pylon.  `record` is the wire as the city holds it, now(x, y) the piece a tile will
  // hold.  Returns the pylon, or null if the wire can stay.
  wireToPylon(record, dx, dy, now) {
    const wire = { id: record.id, rot: record.pos >>> 30, z: record.z };
    const slope = this.powerSlope(wire);
    if (!slope || slope.pylon || (dx !== 0) !== (slope.axis === 'x')) {
      return null;
    }
    const beside = this.powerSlope(now(record.x + dx, record.y + dy));
    return beside && beside.axis === slope.axis ? null : this.slopePylon(wire, slope);
  },
};
