// Riots in the streets: the game's crowds of rioters (vehicle type 84, "Rioters") on the roads
// round a riot while it rages (disasters/riot.js).  The crowd and its drawings are the game's; where it
// goes is this project's: it starts on a road near the riot, wanders as a car on no trip does at
// its own pace, and goes when it is further from the riot than the game lets a riot reach, or
// when the riot is over.  docs/systems/RIOT-NOTES.md says what is the game's and what is not.
import { CROWD_AREA, CROWD_LOOK, CROWD_ROAD, RIOT_CROWDS, RIOTERS, SPEED_UNIT } from './rules.js';

// Methods of Motion (see ./motion.js).
export const riotMoving = {
  // The crowd's picture table, its length and its pace in tiles a second, or null where the
  // game's files have no crowd.
  crowdKind() {
    if (this.crowd === undefined) {
      const info = this.assets.vehicleInfo.get(RIOTERS);
      const table = info && this.assets.occupant(0x57e, info.id) && this.table(info.id);
      this.crowd =
        table && table.entries.length >= 144
          ? { id: info.id, len: this.lengthOf(info.id), pace: info.speed / SPEED_UNIT }
          : null;
    }
    return this.crowd;
  },

  // Keeps the crowds up with the riots: RIOT_CROWDS on the roads round every riot that rages, and
  // those whose riot is over, or who have wandered out of its reach, sent off.  Called with every
  // tick; it looks every CROWD_LOOK seconds.
  followRiots(seconds) {
    this.crowdLook -= seconds;
    if (this.crowdLook > 0) {
      return;
    }
    this.crowdLook = CROWD_LOOK;
    const sim = this.sim;
    const raging =
      sim && sim.ready && sim.riots ? sim.riots.filter((r) => r.state === 'raging') : [];
    const N = this.N;
    const count = new Map();
    for (const car of this.cars) {
      if (!car.crowd || car.last) {
        continue;
      }
      const riot = car.crowd;
      const x = car.k % N;
      const y = (car.k - x) / N;
      if (
        !raging.includes(riot) ||
        Math.abs(x - riot.x) > CROWD_AREA ||
        Math.abs(y - riot.y) > CROWD_AREA
      ) {
        car.last = true;
        continue;
      }
      // it never runs out of road to wander while its riot rages
      car.life = Math.max(car.life, 4);
      count.set(riot, (count.get(riot) || 0) + 1);
    }
    const kind = raging.length ? this.crowdKind() : null;
    if (!kind) {
      return;
    }
    for (const riot of raging) {
      // one at a time, so that a crowd comes out of the riot rather than all at once
      if ((count.get(riot) || 0) < RIOT_CROWDS) {
        this.spawnCrowd(riot, kind);
      }
    }
  },

  // Puts a crowd on a road near a riot, fading in.  False where there is no road there or no
  // room on it.
  spawnCrowd(riot, kind) {
    const k = this.roadNear(riot, this.carNet, CROWD_ROAD);
    const graph = k >= 0 ? this.carNet[k] : null;
    if (!graph || !graph.all.length) {
      return false;
    }
    const w = graph.all[Math.floor(this.rnd() * graph.all.length)];
    return this.joinLane({
      k,
      g: graph,
      w,
      s: this.rnd() * w.len,
      hop: null,
      nx: null,
      art: kind.id,
      type: RIOTERS,
      len: kind.len,
      life: 8,
      fade: 0,
      last: false,
      gone: 0,
      hx: w.sx,
      hy: w.sy,
      li: 0,
      n: Math.floor(this.rnd() * 65536),
      crowd: riot,
      pace: kind.pace,
    });
  },
};
