// Growth's small helpers.  What is built on zoned land, when it is finished, rebuilt or abandoned is
// the zone developers' (developer.js; docs/systems/ZONE-DEVELOPER-NOTES.md).

import { BUILDING, OCCUPIED } from './rules.js';

// Methods of Sim (see ./sim.js).
export const growing = {
  // One entry of a list of [thing, weight], by its weight.
  weighted(list) {
    let total = 0;
    for (const e of list) {
      total += e[1];
    }
    let r = this.rnd() * total;
    for (const e of list) {
      r -= e[1];
      if (r < 0) {
        return e[0];
      }
    }
    return list[list.length - 1][0];
  },

  // a building's state; a record read from the file is written afresh from now on (only plain
  // 28-byte records are touched).  A building that starts or stops counting for its zone
  // developer (begun or occupied against anything else) changes the demand met in this pass, as
  // the game's re-post of the building does (sim/growth/developer.js fillDemand).
  setState(building, state) {
    if (building.recordStart !== undefined) {
      if (building.recordEnd - building.recordStart !== 28) {
        return false;
      }
      delete building.recordStart;
      delete building.recordEnd;
    }
    const counted = (s) => (s === BUILDING || s === OCCUPIED ? 1 : 0);
    this.fillDemand(building, counted(state) - counted(building.st & 255));
    building.st = ((building.st & ~255) | state) >>> 0;
    return true;
  },
};
