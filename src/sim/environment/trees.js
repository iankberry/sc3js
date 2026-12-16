// SimCity 3000 Unlimited - trees and pollution.  The game counts every tile of trees as a source
// that takes pollution away: SC3Pollution.ini gives kind 300 an amount below nothing for the air
// and for the water, each with a reach in tiles.
//
// A saved city keeps, for every square of 2 x 2 tiles, the sum of what its sources add to the
// water and to the air.  Far from any building those sums are the trees' alone, and the rule here
// gives every one of them to the unit (docs/systems/TREES-NOTES.md has the fit).
import { FLORA, POLLUTION_SQUARE } from '../growth/aura.js';

// How far apart the game counts two tiles: the longer way plus half the shorter, in whole tiles.
export const tilesApart = (dx, dy) => {
  const across = Math.abs(dx);
  const along = Math.abs(dy);
  return Math.max(across, along) + (Math.min(across, along) >> 1);
};

// What one source adds to the tiles round it, as [dx, dy, amount] for every tile it reaches, from
// its kind's [amount, reach].  The amount falls in a straight line to nothing at the reach and is
// rounded to a whole number.  (For the trees' figures this gives what the game's own rule for any
// source gives, which was read in its code later: pollutionSums in water-pollution.js.)
export function spreadOf([amount, reach]) {
  const spread = [];
  for (let dy = 1 - reach; dy < reach; dy++) {
    for (let dx = 1 - reach; dx < reach; dx++) {
      const share = Math.round((amount * (reach - tilesApart(dx, dy))) / reach);
      if (tilesApart(dx, dy) < reach && share) {
        spread.push([dx, dy, share]);
      }
    }
  }
  return spread;
}

// What a city's trees take off each square of the pollution map.  A tile of trees counts once
// however many trees stand on it.  The game adds up the four tiles of a square and later takes a
// quarter, so a square's figure is the mean of its tiles.  `figure` is the trees' [amount, reach]
// for the air or for the water; without one there is nothing to take off and the answer is null.
// Returns { across, squares }, a square's figure at sy * across + sx.
export function treeCleaning(N, floraAt, figure) {
  if (!figure) {
    return null;
  }
  const across = Math.ceil(N / POLLUTION_SQUARE);
  const squares = new Float32Array(across * across);
  const spread = spreadOf(figure);
  const tilesInSquare = POLLUTION_SQUARE * POLLUTION_SQUARE;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!floraAt(x, y)) {
        continue;
      }
      for (const [dx, dy, share] of spread) {
        const tx = x + dx;
        const ty = y + dy;
        if (tx >= 0 && ty >= 0 && tx < N && ty < N) {
          const square = ((ty / POLLUTION_SQUARE) | 0) * across + ((tx / POLLUTION_SQUARE) | 0);
          squares[square] += share / tilesInSquare;
        }
      }
    }
  }
  return { across, squares };
}

// The trees' figures in the game's pollution table: { air, water }, each [amount, reach] or
// undefined.
export const treeFigures = (tuning) => ({
  air: tuning.air.get(FLORA),
  water: tuning.foul.get(FLORA),
});
