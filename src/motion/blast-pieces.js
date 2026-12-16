// The pieces a blast throws (SIMSPR.DLL's piece class, constructor 0x10025424, set going by its
// slot 0x10025734 and moved by 0x10025dad; docs/systems/RADIATION-NOTES.md, "The pieces").  A power
// plant's explosion throws them 0.2 s in (0x100266e2), a nuclear plant's mushroom cloud 0.4 s in
// (0x10029865).  Each piece flies, falls, bounces on the ground and lies there 20 seconds before it
// goes; one that comes down in water goes in a splash.  Nothing in the game reads where they land:
// they are pictures only.
//
// Units are the game's: a tile is 256 across, a step of land 256 high, time in milliseconds.

import {
  BLAST_PIECE_COUNT,
  BLAST_PIECE_FRAME_MS,
  BLAST_PIECE_KINDS,
  MELTDOWN_PIECE_COUNT,
  MELTDOWN_PIECE_KINDS,
  PIECE_BOUNCE,
  PIECE_GRAVITY,
  PIECE_REST_MS,
  PIECE_RISE,
  PIECE_ROOF_FALL,
  PIECE_SHADOWS,
  PIECE_STILL,
} from './rules.js';

// A number from `lo` up to `hi` (the game's float draw, 0x10051033), and a whole one from `lo` up
// to but not `hi` (0x10050f80).
const pieceDraw = (rnd, lo, hi) => lo + rnd() * (hi - lo);
const pieceWhole = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo));

// A piece at (x, y, z) in the game's units with its velocity, its kind (the strip it is drawn
// from) and the pace its eight drawings turn at.
const piece = (rnd, x, y, z, vx, vz, vy, kind) => ({
  x,
  y,
  z,
  vx,
  vy,
  vz,
  kind,
  frame: 0,
  gap: pieceDraw(rnd, BLAST_PIECE_FRAME_MS[0], BLAST_PIECE_FRAME_MS[1]),
  turned: 0,
  onRoof: false,
  shadow: true,
  rest: -1,
  gone: false,
  splash: -1,
});

// The pieces an explosion throws, at its tile (x, y) and the ground's height `ground` (steps):
// `BLAST_PIECE_COUNT` of them, each 10 to 25 units in from the tile's corner each way and three
// steps up, of a kind drawn from eight, flying off at up to 0.4 units a millisecond each way and
// 0.4 to 0.6 up (0x1002691c, 0x10025734: the explosion of kind 0 that SIMUTIL asks for).
export function explosionPieces(rnd, x, y, ground) {
  const out = [];
  for (let n = 0; n < BLAST_PIECE_COUNT; n++) {
    const kind = Math.floor(rnd() * BLAST_PIECE_KINDS);
    const px = x * 256 + pieceWhole(rnd, 10, 25);
    const py = y * 256 + pieceWhole(rnd, 10, 25);
    const vx = pieceDraw(rnd, -0.4, 0.4);
    const vy = pieceDraw(rnd, -0.4, 0.4);
    const vz = pieceDraw(rnd, 0.4, 0.6);
    out.push(piece(rnd, px, py, ground * 256 + 0x300, vx, vz, vy, kind));
  }
  return out;
}

// The pieces a mushroom cloud throws (0x1002986c): `MELTDOWN_PIECE_COUNT` of them, each on a ring
// 115 to 135 units round the plant's corner, flying outwards at 1.5 to 1.9 units a millisecond
// with a little up or down in it (a draw from -10 to 40 against the ring's), of a kind drawn
// from four.  They start 1,000 to 2,000 units under the cloud's foot, so on the ground.
export function meltdownPieces(rnd, x, y, ground) {
  const out = [];
  for (let n = 0; n < MELTDOWN_PIECE_COUNT; n++) {
    const r = pieceWhole(rnd, 115, 135);
    const angle = pieceDraw(rnd, 0, Math.PI * 2);
    const ox = r * Math.cos(angle);
    const oy = r * Math.sin(angle);
    const below = pieceWhole(rnd, -2000, -1000);
    const up = pieceDraw(rnd, -10, 40);
    const speed = pieceDraw(rnd, 1.5, 1.9) / Math.hypot(ox, up, oy);
    const kind = Math.floor(rnd() * MELTDOWN_PIECE_KINDS);
    const p = piece(rnd, x * 256 + ox, y * 256 + oy, ground * 256 + below, 0, 0, 0, kind);
    p.vx = ox * speed;
    p.vz = up * speed;
    p.vy = oy * speed;
    out.push(p);
  }
  return out;
}

// Moves the pieces on by `ms` milliseconds (0x10025dad).  `land(x, y)` gives the ground's height
// in steps at a point in tiles and whether water covers it; `roof(x, y)`, if given, the top of what
// stands on the tile there in the game's units (null for nothing).  A piece off the map goes.  Each
// turn of its drawing waits its own gap; once it lies still its drawing stops.  The first time a
// piece is below the top of what stands under it, it stops moving along the ground and falls on
// through it at a fifth of its speed; that step it does not meet the ground.  On the ground a piece
// keeps a quarter of its speed along it and bounces back up at four tenths of its fall, its
// drawings turning half as slowly again; once all three speeds add to under 0.02 it lies still,
// and 20 seconds later it goes.  Coming down in water, it goes in a splash.
export function movePieces(pieces, ms, N, land, roof = null) {
  for (const p of pieces) {
    if (p.gone) {
      continue;
    }
    if (p.rest >= 0) {
      p.rest += ms;
      if (p.rest > PIECE_REST_MS) {
        p.gone = true;
      }
      continue;
    }
    p.turned += ms;
    if (p.turned > p.gap) {
      p.turned = 0;
      p.frame = (p.frame + 1) % 8;
    }
    p.x += p.vx * ms;
    p.y += p.vy * ms;
    p.vz -= PIECE_GRAVITY * ms;
    p.z += p.vz * PIECE_RISE * ms;
    if (p.x < 0 || p.y < 0 || p.x >= N * 256 || p.y >= N * 256) {
      p.gone = true;
      continue;
    }
    if (!p.onRoof && roof) {
      const top = roof(p.x / 256, p.y / 256);
      if (top !== null) {
        if (top > p.z) {
          p.onRoof = true;
          p.vx = 0;
          p.vy = 0;
          p.vz *= PIECE_ROOF_FALL;
        }
        continue;
      }
    }
    const { height, wet } = land(p.x / 256, p.y / 256);
    if (p.z > height * 256) {
      continue;
    }
    if (wet) {
      p.gone = true;
      p.splash = 0;
      continue;
    }
    p.z = height * 256;
    p.vx *= PIECE_BOUNCE[0];
    p.vy *= PIECE_BOUNCE[0];
    p.vz *= PIECE_BOUNCE[1];
    // (the drawings turn slower by half again, 0x100260fb)
    p.gap *= 1.5;
    if (Math.abs(p.vx) + Math.abs(p.vz) + Math.abs(p.vy) < PIECE_STILL) {
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.rest = 0;
    }
  }
}

// How far a frame's time is cut into steps for movePieces, so a piece does not pass through the
// ground in one long frame.
export const PIECE_STEP_MS = 10;

// Which of a blast's new pieces have a shadow, `about` other pieces being about (0x10025996): each
// counts those and the pieces set going before it and itself.
export function giveShadows(pieces, about) {
  pieces.forEach((p, k) => {
    p.shadow = about + k + 1 < PIECE_SHADOWS;
  });
  return pieces;
}
