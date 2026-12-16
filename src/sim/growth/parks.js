// SimCity 3000 Unlimited - parks and places to play: the figures the game's Query window gives for
// them.  Each is worked out when the window opens, from the people, the aura and what else the
// city has; nothing of it is kept from month to month.
//
// The rules are the game's own, read from its code (SIMMISC.DLL 0x1000d398 to 0x1000e8b4):
// docs/systems/PARKS-NOTES.md has them with their addresses.
import { RECYCLER } from '../utilities/garbage.js';

// The kinds of park the game counts as park land, with the tiles of each: a small park, a big
// park, a ballpark, a playground, a pond and a fountain.
const PARK_ACRES = new Map([
  [14311, 1],
  [14312, 9],
  [14313, 16],
  [14314, 4],
  [14315, 4],
  [14316, 1],
]);

export const BALLPARK = 14313;

export const MARINA = 14430;

export const ZOO = 14450;

// Kinds the figures count: recycling centers take the zoo's manure, a university and city
// colleges fill the marinas.
const UNIVERSITY = 13871;

const CITY_COLLEGE = 13873;

// The ages the game takes for the workforce, and those of a little league.
const OF_WORKING_AGE = [20, 65];

const LITTLE_LEAGUE = [6, 10];

// The most a bench, a ballpark and a marina can show.
const BENCH_MOST = 5;

const LEAGUE_MOST = 210;

const BERTHS = 400;

// Whether the game counts a kind of building as park land.
export const isPark = (fam) => PARK_ACRES.has(fam);

// Methods of Sim (see ./sim.js).
export const recreation = {
  // How many occupied buildings of a kind the city has.
  countOf(fam) {
    return this.stats.fams.get(fam) || 0;
  },

  // The aura where a building stands, from 1 (hated) to 255 (loved): the game's -127 to 127 of the
  // square under its first tile, moved up by 128.
  auraShare(building) {
    return this.auraAt(building.x, building.y) + 128;
  },

  // The park land of the whole city, in tiles: the game's "acres".
  parkAcres() {
    let acres = 0;
    for (const [fam, tiles] of PARK_ACRES) {
      acres += this.countOf(fam) * tiles;
    }
    return acres;
  },

  // The benches in use in a park: the people of working age with no job to go to sleep in the
  // parks, up to five to a tile, shared over all the park land of the city.  With a job for
  // everyone one bench is in use.  The homeless shelters ordinance halves the figure.
  benchesInUse(building) {
    const { stats } = this;
    if (!stats.pop) {
      return 0;
    }
    const workforce = Math.round(stats.pop * this.ageShare(...OF_WORKING_AGE));
    const acres = Math.max(1, this.parkAcres());
    const benches =
      stats.jobs >= workforce
        ? 1
        : Math.min(BENCH_MOST, (workforce - stats.jobs) / acres) *
          (building.w || 1) *
          (building.d || 1);
    return Math.trunc(benches * (this.enacted('shelters') ? 0.5 : 1));
  },

  // A zoo's two figures.  A tenth of the people visit the city's zoos, more of them the better
  // they like this part of town and the city as a whole; the manure it gives to the parks grows
  // with the aura round it, by a quarter for each recycling center and by half under the
  // industrial waste disposal tax.
  zooFigures(building) {
    const zoos = Math.max(1, this.countOf(ZOO));
    const liked = (this.auraAt(building.x, building.y) + this.cityAura() + 255) / 512;
    return {
      attendance: Math.trunc((this.stats.pop * 0.1 * liked) / zoos),
      manure: Math.trunc(
        (this.enacted('wasteTax') ? 1.5 : 1) *
          this.auraShare(building) *
          0.25 *
          (1 + 0.25 * this.countOf(RECYCLER)),
      ),
    };
  },

  // The little leaguers of a ballpark: a quarter of the city's six to ten year olds, fewer the
  // less this part of town is liked, shared among the ballparks; never more than 210.
  littleLeaguers(building) {
    const parks = Math.max(1, this.countOf(BALLPARK));
    const children = this.stats.pop * this.ageShare(...LITTLE_LEAGUE);
    return Math.min(
      LEAGUE_MOST,
      Math.trunc((children * (this.auraShare(building) / 255) * 0.25) / parks),
    );
  },

  // The boats berthed at a marina: one for every hundred people, fewer the less this part of town
  // is liked, half as many again for a university and a quarter more for each city college,
  // shared among the marinas; never more than 400.
  boatsBerthed(building) {
    const marinas = Math.max(1, this.countOf(MARINA));
    const boats =
      this.stats.pop *
      (this.auraShare(building) / 255) *
      (1 + 0.5 * this.countOf(UNIVERSITY)) *
      (1 + 0.25 * this.countOf(CITY_COLLEGE)) *
      0.01;
    return Math.min(BERTHS, Math.trunc(boats / marinas));
  },
};
