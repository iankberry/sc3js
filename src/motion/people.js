// The people on the pavements, as the game's street code (STRTSIM.DLL) sends them out:
// docs/systems/STREET-LIFE-NOTES.md has every address.  The game's people do not follow its trips.
// Every building that names a people producer (property 0x6b, PPLPROD.IXF) and stands in the part
// of the city that is looked at (and two tiles round it) has one (0x10012257).  The producer picks
// one of its record's choices and, by the choice's rate, how many people it keeps out: the rate's
// whole part, and one more with the chance of what is left (0x1000937a).  It puts them on the
// road tiles within the choice's reach of the building, spread evenly over them; whenever one of
// its people ends its script, another comes at once, on the last of those tiles (0x10008fae,
// 0x10008fcf).  There are never more than MOST_PEOPLE at once, and none further out than zoom
// index 3 (0x10032584).  The hobos are one such producer's: number 50, named by the litter's
// piles and heaps.  One more producer is the street layer's own: the general record's, in the
// middle of the part looked at, with Halloween's costumes in October and Santa in December.
import { gameCountry } from '../assets/country.js';
import { scriptLists } from '../render/moving-parts.js';
import { MOST_PEOPLE } from './rules.js';

// The general people's record, which no building names: the street layer keeps a producer of it of
// its own in the middle of the people's part of the city (layer+0xfc, made at 0x10012112 at
// (layer+0xc0, layer+0xc4), moved there through its slot 0x14, 0x10008dc6, whenever that part moves:
// 0x10015164).
export const GENERAL_PEOPLE = 1;

const GENERAL_KEY = 'general';

// Methods of Motion (see ./motion.js).
export const peopleProducing = {
  // Whether the people are out (the view is close enough, or nobody looks); off, they all go.
  peopleShown(on) {
    if (on === this.peopleOn) {
      return;
    }
    this.peopleOn = on;
    this.peopleSurvey();
  },

  // The part of the city the people are in: the cars' (producer.js), or null where none are out.
  peopleRect() {
    if (!this.peopleOn) {
      return null;
    }
    const N = this.N;
    return this.simRect === undefined ? { x0: 0, y0: 0, x1: N - 1, y1: N - 1 } : this.simRect;
  },

  // Finds the producers of people again: one for every building in the people's part of the city
  // that names one.  A producer that was there keeps its people and its count; a new one puts its
  // people out (filled: false while the streets first fill, so they start part of the way through
  // their day).  The people of a producer that has gone go too.  Called by survey() and whenever
  // the part looked at changes.
  peopleSurvey() {
    const { city, assets } = this;
    const rect = this.peopleRect();
    const old = this.crowds;
    const crowds = (this.crowds = new Map());
    if (rect) {
      for (const building of city.buildings) {
        if (
          building.x < rect.x0 ||
          building.y < rect.y0 ||
          building.x > rect.x1 ||
          building.y > rect.y1
        ) {
          continue;
        }
        const occupant = assets.occupant(building.typ, building.id);
        const pm = occupant && occupant.get(0x6b);
        const maker = pm && assets.peopleMakers.get(pm[0][2]);
        if (!maker || !maker.subs.length) {
          continue;
        }
        const key = building.y * this.N + building.x + ':' + building.id;
        const was = old.get(key);
        crowds.set(key, was || this.newCrowd(building, maker, rect, key));
      }
      this.generalCrowd(old, crowds, rect);
    }
    // the people whose producer has gone go with it, at once (they are out of sight); the rest
    // are counted again
    for (const crowd of crowds.values()) {
      crowd.out = 0;
    }
    this.walkers = this.walkers.filter((walker) => {
      // the people watching a parade are the parade's (parade.js)
      if (walker.spectator !== undefined) {
        return true;
      }
      const crowd = walker.home && crowds.get(walker.home.key);
      if (crowd && crowd === walker.home) {
        crowd.out++;
        return true;
      }
      return false;
    });
    for (const crowd of crowds.values()) {
      if (!old.has(crowd.key)) {
        this.fillCrowd(crowd, crowd.want - crowd.out, false);
      } else if (crowd.moved) {
        // the general producer moved with the part looked at: those it has keep walking, and it
        // fills up to what it wants on its new tiles (0x10008dc6 fills only the strips it gained)
        crowd.moved = false;
        this.fillCrowd(crowd, crowd.want - crowd.out);
      }
    }
  },

  // The street layer's own producer of the general record, kept in `crowds` under GENERAL_KEY: in
  // the middle of `rect` (the game's (x0 + x1) >> 1), its choice the one today is in.  One that was
  // there keeps its people; where the middle moved it takes the road tiles round the new one, and
  // where today has gone past its choice's end it takes the choice and the count again (0x100094cf).
  generalCrowd(old, crowds, rect) {
    const maker = this.assets.peopleMakers.get(GENERAL_PEOPLE);
    if (!maker || !maker.subs.length) {
      return;
    }
    const middle = { x: (rect.x0 + rect.x1) >> 1, y: (rect.y0 + rect.y1) >> 1, general: true };
    const crowd = old.get(GENERAL_KEY);
    if (!crowd) {
      crowds.set(GENERAL_KEY, this.newCrowd(middle, maker, rect, GENERAL_KEY));
      return;
    }
    const choice = this.makerChoice(maker);
    if (choice !== crowd.choice) {
      const fresh = this.newCrowd(middle, maker, rect, GENERAL_KEY);
      crowd.choice = fresh.choice;
      crowd.want = fresh.want;
    }
    if (
      middle.x !== crowd.building.x ||
      middle.y !== crowd.building.y ||
      !sameRect(rect, crowd.rect)
    ) {
      crowd.building = middle;
      crowd.roads = this.crowdRoads(middle, crowd.choice.reach, rect);
      crowd.rect = rect;
      crowd.moved = true;
    }
    crowds.set(GENERAL_KEY, crowd);
  },

  // Once a day: where today has gone past the general producer's choice, it takes the choice and
  // its count again (0x100094cf, every tick in the game).  Those it has keep walking; the new
  // choice's people come as they go.
  followGeneral() {
    const crowd = this.crowds && this.crowds.get(GENERAL_KEY);
    const day = this.sim && this.sim.ready ? this.sim.day : -1;
    if (!crowd || day === this.generalDay) {
      return;
    }
    this.generalDay = day;
    const maker = this.assets.peopleMakers.get(GENERAL_PEOPLE);
    if (maker && this.makerChoice(maker) !== crowd.choice) {
      const fresh = this.newCrowd(crowd.building, maker, crowd.rect, GENERAL_KEY);
      crowd.choice = fresh.choice;
      crowd.want = fresh.want;
      crowd.roads = fresh.roads;
    }
  },

  // A record's choices as the game takes them for its country: of its sections in the record's
  // order, the one named for the country and "def" where none before it was taken, the last of
  // those taken (STRTSIM.DLL 0x1000972e reads them; the record answers from the last, 0x10009649).
  // Only the general record has a section besides "def": Great Britain's, ahead of it.
  makerChoices(maker) {
    if (!maker.sections || maker.sections.length < 2) {
      return maker.subs;
    }
    const country = gameCountry(this.assets);
    const taken = scriptLists({ scripts: maker.sections.map(([when]) => ({ when })) }, country);
    const last = taken[taken.length - 1];
    const found = maker.sections.find(([tag]) => tag === last);
    return found ? found[1] : maker.subs;
  },

  // The choice a producer of `maker` takes now (0x1000937a): in a record of spans of the year, the
  // one today is in, else the last; otherwise the first whose weight, added to those before it,
  // less one, is at least a number drawn below 1000, else the last.
  makerChoice(maker) {
    const subs = this.makerChoices(maker);
    if (maker.dated) {
      const date = this.sim && this.sim.date;
      const today = date ? date.m * 100 + date.d : 101;
      return (
        subs.find(
          (s) => s.span[0] * 100 + s.span[1] <= today && today <= s.span[2] * 100 + s.span[3],
        ) || subs[subs.length - 1]
      );
    }
    const roll = this.dice(1000);
    let sum = -1;
    for (const sub of subs) {
      sum += sub.weight;
      if (sum >= roll) {
        return sub;
      }
    }
    return subs[subs.length - 1];
  },

  // A new producer for `building`: { key, building, choice, want, roads, out }, its choice by
  // makerChoice().
  newCrowd(building, maker, rect, key) {
    const choice = this.makerChoice(maker);
    const whole = Math.floor(choice.rate);
    const want = whole + (choice.rate - whole > this.rnd() ? 1 : 0);
    const roads = this.crowdRoads(building, choice.reach, rect);
    return { key, building, choice, want, roads, out: 0, rect };
  },

  // The road tiles within `reach` of a producer's tile, in `rect`, row by row (the game's flag
  // 0x8000: here a tile with pavements).
  crowdRoads(building, reach, rect) {
    const N = this.N;
    const roads = [];
    for (
      let y = Math.max(rect.y0, building.y - reach);
      y <= Math.min(rect.y1, building.y + reach);
      y++
    ) {
      for (
        let x = Math.max(rect.x0, building.x - reach);
        x <= Math.min(rect.x1, building.x + reach);
        x++
      ) {
        if (this.walkNet[y * N + x]) {
          roads.push(y * N + x);
        }
      }
    }
    return roads;
  },

  // One of a choice's people, drawn as the game draws: a number below 1000 against the weights
  // added up.  [building-table id, the game's type number], or null where there is no artwork.
  crowdPerson(choice) {
    const roll = this.dice(1000);
    let sum = 0;
    let type = choice.list.length ? choice.list[choice.list.length - 1][0] : 0;
    for (const [t, weight] of choice.list) {
      sum += weight;
      if (roll < sum) {
        type = t;
        break;
      }
    }
    const id = this.assets.people.get(type);
    const occupant = id && this.assets.occupant(0x57e, id);
    const key = occupant && occupant.get(0x67);
    const table = key && this.assets.spriteTable(key[0]);
    return table && table.entries.length >= 16 ? [id, type] : null;
  },

  // Puts `count` of a producer's people out, spread evenly over its road tiles (one on the last
  // of them), no more than four a tile.  fadeIn: false while the streets first fill.
  fillCrowd(crowd, count, fadeIn = true) {
    const roads = crowd.roads;
    const short = Math.min(count, 4 * roads.length);
    for (let i = 0; i < short && this.walkers.length < MOST_PEOPLE; i++) {
      const person = this.crowdPerson(crowd.choice);
      const k = roads[Math.floor(((i + 1) * roads.length) / short) - 1];
      if (person && this.putWalker(k, person[0], person[1], fadeIn, crowd)) {
        crowd.out++;
      }
    }
  },

  // One of a producer's people has gone: another comes at once.
  personGone(walker) {
    const crowd = walker.home;
    walker.home = null;
    if (crowd && this.crowds.get(crowd.key) === crowd) {
      crowd.out--;
      this.fillCrowd(crowd, 1);
    }
  },

  // How many people there should be out now: what the producers want, up to MOST_PEOPLE.
  peopleWanted() {
    let sum = 0;
    for (const crowd of this.crowds.values()) {
      sum += crowd.roads.length ? Math.min(crowd.want, 4 * crowd.roads.length) : 0;
    }
    return Math.min(MOST_PEOPLE, sum);
  },
};

const sameRect = (a, b) =>
  !!a && !!b && a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;
