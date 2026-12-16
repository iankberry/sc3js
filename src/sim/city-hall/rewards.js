// SimCity 3000 Unlimited - rewards, business deals and landmarks: which of the special buildings
// the city may put up, and when.
//
// Rewards.  The game's City Planner adviser keeps a list of them (Advisor-CityPlanner.ini,
// [REWARD_BUILDINGS]: kind = name ;population;year;petition;own rule) and goes over it once a week
// (its callback is on the clock's weekly list: SIMADV.DLL 0x1000d1d5 registers it with 4, the
// tick 0x10009453 runs the test 0x1000a324).  A reward not built whose test passes is unlocked
// at once if it is one of seven (0x1000a7fa: the Mayor's House, City Hall, the Courthouse, the
// Statue, the Performing Arts Center, the University and the Stock Exchange), and the rest are
// asked for by a petitioner, who unlocks it when the mayor says yes (0x1002096a -> 0x1000abb2).
// An unlocked reward stays unlocked when it is bulldozed, so it can be built again.
//
// Business deals.  The Budget adviser counts the months the treasury is below TREASURY_LOW
// (Advisor-Budget.ini; one up for every month below, one down for every month above, not below
// nothing: 0x1000548d) and once it reaches MONTHS_TILL_BUSINESS_DEAL picks one of the four deals
// at random.  It is offered when its year has come, it is not already at work and, for the
// casino, gambling is legal.  Saying yes unlocks it for one building; once it is built it is
// locked again.  A deal at work pays its monthly sum (0x10006277) while its building works.
//
// Landmarks are free and every one can be built once in a city (the game's landmark window greys
// a landmark that is already placed).
//
// docs/systems/REWARDS-NOTES.md has the rules with their addresses and what is an estimate.
import { parseIni } from '../../formats/settings.js';
import { BURNT } from '../../disasters/fire.js';
import { DESTROYED } from '../rules.js';
import { PETITION_HELD, TOXIC_KIND, TOXIC_PROTEST } from '../advisers/petitioners.js';
import { gameCountry } from '../../assets/country.js';

// The seven rewards the City Planner unlocks without asking (SIMADV.DLL 0x1000a7fa..0x1000a830).
const UNLOCKED_AT_ONCE = new Set([1002, 10110, 10120, 13005, 13871, 14150, 14170]);

// Kinds the rewards' own rules name.
const STOCK_EXCHANGE_KIND = 1002;
export const MILITARY_BASE_KIND = 11002;
const DEFENSE_CONTRACTOR_KIND = 11001;
export const SPACEPORT_KIND = 12350;
const UNIVERSITY_KIND = 13871;
const MEDICAL_CENTER_KIND = 13872;
const SCIENCE_CENTER_KIND = 13874;
const NATIONAL_PARK_KIND = 14003;
const THEME_PARK_KIND = 14325;
const LIGHTHOUSE_KIND = 14550;
const HAUNTED_HOUSE_KIND = 20001;
// The countries where no Haunted House is offered (SIMADV.DLL 0x1000a6bd, in the test 0x1000a324, asks the country before
// the month): Italy, Japan, Korea, the Netherlands and Taiwan.
const NO_HALLOWEEN = new Set(['it', 'jp', 'kr', 'nl', 'tw']);
const SKATING_RINK_KIND = 20002;
export const CASINO_KIND = 19003;

// What the game counts as parks and as airport buildings for the rules (its building layer's
// count by kind, SC3BuildingLayer.ini [BUILDING_TRACKING_GROUPS]): every kind under Park and
// under Airport in the game's tree.
const PARK_KIND = 14310;
const AIRPORT_KIND = 12310;

// Landmarks: every kind from 18000 to 18999 (CitySim.ini, all under 18000 Landmarks).
export const isLandmark = (fam) => fam >= 18000 && fam < 19000;

// ----- estimates (not in the game's files or code) -----
// How long after the mayor says no to a reward's petition it is asked for again, in days.  The
// game puts a refused petition back on its queue at the next weekly test that passes; how soon
// its petitioners come to the door again was not read.
export const ASK_AGAIN_DAYS = 365;

// The Budget adviser offers a deal only while a figure it keeps is above 1,000 (budget adviser
// +0xf8, not identified); taken here as the population.
const DEAL_LEAST_POP = 1000;

// Everything the rewards and deals read from the settings files, in one object: { rewards,
// deals, needs, treasuryLow, dealMonths, ok }.  rewards and deals map a kind to { fam, pop, year,
// petition, own, deal }; deals also have { amount, petition } from the Budget adviser's list.
export function readRewards(assets) {
  const lines = (name) => (assets.ini && assets.ini.get(name)) || [];
  const plan = lines('advisor-cityplanner.ini');
  const rewards = new Map();
  const deals = new Map();
  let section = null;
  // "10110=MayorHouse ;5000;0;1;0": the kind, its name, then population, year, petition, own rule
  for (const line of plan) {
    const heading = line.match(/^\s*\[(.+?)\]/);
    if (heading) {
      section = heading[1];
      continue;
    }
    if (section !== 'REWARD_BUILDINGS' && section !== 'BUSINESS_DEAL_BUILDINGS') {
      continue;
    }
    const match = line.match(/^\s*(\d+)\s*=([^;]*);\s*(-?\d+);\s*(-?\d+);\s*(-?\d+);\s*(-?\d+)/);
    if (!match) {
      continue;
    }
    const fam = +match[1];
    const entry = {
      fam,
      key: match[2].trim(),
      pop: +match[3],
      year: +match[4],
      petition: +match[5],
      own: +match[6] !== 0,
      deal: section === 'BUSINESS_DEAL_BUILDINGS',
    };
    (entry.deal ? deals : rewards).set(fam, entry);
  }
  const needs = parseIni(plan).REWARD_BUILDINGS_2 || new Map();
  const need = (key, fallback) => {
    const v = parseInt(needs.get(key), 10);
    return isNaN(v) ? fallback : v;
  };
  const budget = lines('advisor-budget.ini');
  const budgetIni = parseIni(budget);
  const whole = (sectionName, key, fallback) => {
    const s = budgetIni[sectionName];
    const v = s ? parseInt(s.get(key), 10) : NaN;
    return isNaN(v) ? fallback : v;
  };
  // "Casino =19003;1915;350;149": the kind, the year from which it is offered, what it pays a
  // month and its petition
  section = null;
  for (const line of budget) {
    const heading = line.match(/^\s*\[(.+?)\]/);
    if (heading) {
      section = heading[1];
      continue;
    }
    const match = section === 'BUSINESS_DEALS2' && line.match(/=\s*(\d+);(\d+);(\d+);(\d+)/);
    if (!match) {
      continue;
    }
    const fam = +match[1];
    const entry = deals.get(fam) || { fam, key: '', pop: 0, year: 0, own: true, deal: true };
    deals.set(fam, {
      ...entry,
      from: +match[2],
      amount: +match[3],
      petition: +match[4],
      offered: true,
      // its place in the Budget adviser's list, the order of the game's Business Deals window
      listed: [...deals.values()].filter((item) => item.offered).length,
    });
  }
  return {
    ok: rewards.size > 0,
    rewards,
    deals,
    needs: {
      parks: need('PARKS_NEEDED_FOR_NATIONAL_PARK', 35),
      life: need('LE_NEEDED_FOR_MEDICAL_CENTER', 70),
      science: need('EQ_NEEDED_FOR_SCIENCE_CENTER', 135),
      university: need('EQ_NEEDED_FOR_UNIVERSITY', 105),
      funds: need('FUNDS_NEEDED_FOR_STOCK_EXCHANGE', 50000),
      airports: need('AIRPORT_NEEDED_FOR_SPACEPORT', 50),
    },
    treasuryLow: whole('TREASURY_NUMBERS', 'TREASURY_LOW', 1500),
    dealMonths: whole('BUSINESS_DEALS', 'MONTHS_TILL_BUSINESS_DEAL', 3),
  };
}

// The rule of a reward with a rule of its own, beside the population and the year (SIMADV.DLL
// 0x1000a324: a switch on the kind).  `m` is what the City Planner measured.  Returns whether it
// passes.
function ownRule(fam, m, needs, built) {
  switch (fam) {
    case SCIENCE_CENTER_KIND:
      return m.eq > needs.science;
    case STOCK_EXCHANGE_KIND:
      return m.funds > needs.funds;
    case DEFENSE_CONTRACTOR_KIND:
      return built(MILITARY_BASE_KIND);
    case SPACEPORT_KIND:
      return m.airports > needs.airports;
    case UNIVERSITY_KIND:
      return m.eq > needs.university && m.reading;
    case MEDICAL_CENTER_KIND:
      return m.life > needs.life;
    case NATIONAL_PARK_KIND:
      return m.parks > needs.parks;
    case THEME_PARK_KIND:
      return m.airports > 5 && m.tourists;
    case LIGHTHOUSE_KIND:
      return true;
    case HAUNTED_HOUSE_KIND:
      return m.holidays && !NO_HALLOWEEN.has(m.country) && m.month >= 7 && m.month <= 9;
    case SKATING_RINK_KIND:
      return m.holidays && m.month >= 9 && m.month <= 11 && m.parks > 29;
    default:
      // a kind the game has no rule for never passes
      return false;
  }
}

// Methods of Sim (see ./sim.js).
export const rewarding = {
  // Sets up the rewards and deals of the city just read: each with the building it is (the one
  // the city's record names, or the first of its kind), and unlocked as the record says.
  startRewards() {
    const settings = (this.rewardSettings = readRewards(this.editor.assets));
    const record = this.city.rewardRecord;
    const byId = new Map();
    for (const item of this.editor.catalogue()) {
      if (!byId.has(item.fam) || item.id < byId.get(item.fam)) {
        byId.set(item.fam, item.id);
      }
    }
    const saved = new Map();
    for (const entry of record ? record.items : []) {
      const occupant = this.editor.assets.occupant(0x57e, entry.id);
      const fam = occupant && occupant.get(0x65) ? occupant.get(0x65)[0] : 0;
      if (fam && !saved.has(fam)) {
        saved.set(fam, entry);
      }
    }
    this.rewards = new Map();
    for (const entry of [...settings.rewards.values(), ...settings.deals.values()]) {
      const kept = saved.get(entry.fam);
      const id = kept ? kept.id : byId.get(entry.fam);
      if (id === undefined) {
        continue;
      }
      this.rewards.set(entry.fam, {
        ...entry,
        id,
        unlocked: !!(kept && kept.unlocked),
        built: this.standing(entry.fam),
        // asked: a petitioner is waiting with it; refused: the day the mayor last said no
        asked: false,
        refused: -Infinity,
      });
    }
    // the petitioners at the door, first come first asked: [{ fam, kind }], kind 'gift' (a reward
    // unlocked without asking), 'reward' or 'deal'
    this.petitions = [];
    // the Budget adviser's count of months with the treasury low
    this.lowMonths = 0;
    this.rewardStamp = -1;
    this.rewardsSeen();
  },

  // Whether a building of this kind stands in the city (not rubble).
  standing(fam) {
    for (const building of this.city.buildings) {
      if (building.fam === fam) {
        const state = building.st & 255;
        if (state !== DESTROYED && state !== BURNT) {
          return true;
        }
      }
    }
    return false;
  },

  // Brings each reward's and deal's "built" up to the city as it stands (SIMADV.DLL 0x1000b32a when
  // a building goes up, 0x1000b458 when it comes down): a deal built is locked again.  Keeps the
  // record the city will save.
  rewardsSeen() {
    const stamp = this.stamp();
    if (stamp === this.rewardStamp) {
      return;
    }
    this.rewardStamp = stamp;
    for (const item of this.rewards.values()) {
      const built = this.standing(item.fam);
      if (built && !item.built && item.deal) {
        item.unlocked = false;
      }
      if (built && item.asked) {
        this.withdraw(item.fam);
      }
      item.built = built;
    }
    this.keepRewards();
  },

  // Writes the rewards and deals that are unlocked or built into what the city saves, those the
  // file had first in its order.
  keepRewards() {
    const record = this.city.rewardRecord;
    if (!record) {
      return;
    }
    const items = [...this.rewards.values()]
      .filter((item) => item.built || item.unlocked)
      .map((item) => ({ id: item.id, built: item.built, unlocked: item.unlocked }));
    const order = record.items.map((entry) => entry.id);
    const rank = (id) => {
      const i = order.indexOf(id);
      return i < 0 ? order.length : i;
    };
    items.sort((a, b) => rank(a.id) - rank(b.id));
    this.city.rewardItems = items;
  },

  // What the City Planner measures for its tests (SIMADV.DLL 0x100094e7, and LANDMARK_LOCKS.md
  // in sc3kre re/analysis for each figure): the population, the date, the funds, the working
  // people's education and life expectancy, the parks and airport buildings, last month's
  // industry, three ordinances and the holiday features (always on here).
  rewardMeasures() {
    const parents = this.auraSettings.parents;
    const isA = (fam, kind) => {
      for (let k = fam, steps = 0; k && steps < 8; k = parents.get(k), steps++) {
        if (k === kind) {
          return true;
        }
      }
      return false;
    };
    let parks = 0;
    let airports = 0;
    for (const building of this.city.buildings) {
      if (isA(building.fam, PARK_KIND)) {
        parks++;
      } else if (isA(building.fam, AIRPORT_KIND)) {
        airports++;
      }
    }
    const work = this.workforce();
    return {
      pop: this.stats ? this.stats.pop : 0,
      year: this.date.y,
      month: this.date.m,
      funds: this.city.funds === null ? 0 : this.city.funds,
      eq: work.eq,
      life: Math.round(work.life),
      parks,
      airports,
      industry: this.valves.i.supply,
      reading: this.enacted('reading'),
      tourists: this.enacted('tourists'),
      // the game's holiday switch: on in every city, and nothing turns it off (SIMCITY.DLL
      // 0x1000292e, docs/systems/HOLIDAY-NOTES.md)
      holidays: true,
      country: gameCountry(this.editor.assets),
    };
  },

  // Whether a reward's test passes today (SIMADV.DLL 0x1000a324): the population and the year,
  // and its own rule if it has one.  The Lighthouse and the National Park weigh their population
  // figure against last month's industry instead.
  rewardPasses(item, m) {
    const settings = this.rewardSettings;
    const people =
      item.fam === LIGHTHOUSE_KIND || item.fam === NATIONAL_PARK_KIND ? m.industry : m.pop;
    if (people < item.pop || m.year < item.year) {
      return false;
    }
    return !item.own || ownRule(item.fam, m, settings.needs, (fam) => this.standing(fam));
  },

  // The City Planner's weekly pass (SIMADV.DLL 0x1000a324) over the rewards not built: one that
  // passes is unlocked, or asked for by a petitioner; one asked for whose test fails is taken back.
  // Returns the petitioners who came: [{ fam, kind }].
  rewardWeek() {
    this.rewardsSeen();
    const m = this.rewardMeasures();
    const came = [];
    for (const item of this.rewards.values()) {
      if (item.deal || item.built) {
        continue;
      }
      if (!this.rewardPasses(item, m)) {
        if (item.asked && !item.unlocked) {
          this.withdraw(item.fam);
        }
        continue;
      }
      if (UNLOCKED_AT_ONCE.has(item.fam)) {
        if (!item.unlocked) {
          item.unlocked = true;
          came.push(this.knock(item, 'gift'));
        }
      } else if (!item.unlocked && !item.asked && this.day - item.refused >= ASK_AGAIN_DAYS) {
        came.push(this.knock(item, 'reward'));
      }
    }
    if (came.length) {
      this.keepRewards();
    }
    return came;
  },

  // Puts a petitioner with this reward or deal at the door.
  knock(item, kind) {
    item.asked = kind !== 'gift';
    const petition = { fam: item.fam, kind };
    this.petitions.push(petition);
    return petition;
  },

  // Sends away the petitioner with this reward or deal, if one is waiting.
  withdraw(fam) {
    const item = this.rewards.get(fam);
    if (item) {
      item.asked = false;
    }
    this.petitions = this.petitions.filter((p) => p.fam !== fam);
  },

  // The mayor's answer to the petitioner with this reward or deal: yes unlocks it.  Returns false
  // when nobody with it was waiting any more.
  answer(fam, yes) {
    // the petitioners beyond rewards and deals are known by a string (petitioners.js)
    if (typeof fam === 'string') {
      return this.answerPetition(fam, yes);
    }
    const item = this.rewards.get(fam);
    const waiting = this.petitions.some((p) => p.fam === fam);
    this.petitions = this.petitions.filter((p) => p.fam !== fam);
    if (!item || !waiting) {
      return false;
    }
    item.asked = false;
    if (yes) {
      item.unlocked = true;
      // the toxic waste deal taken brings its protest at once (SIMADV.DLL 0x1000601a)
      if (item.fam === TOXIC_KIND && this.petitionQueue) {
        this.petition(TOXIC_PROTEST, PETITION_HELD, 24);
      }
    } else {
      item.refused = this.day;
    }
    this.keepRewards();
    return true;
  },

  // The Budget adviser's month (SIMADV.DLL 0x1000548d): counts the months the treasury is low,
  // takes back a deal offered last month and not answered, and after enough low months offers a
  // deal drawn at random, if that one may be offered now.  Returns the petitioner who came, or
  // null.
  dealMonth() {
    const settings = this.rewardSettings;
    this.rewardsSeen();
    const funds = this.city.funds === null ? Infinity : this.city.funds;
    const low = funds < settings.treasuryLow;
    this.lowMonths = low ? this.lowMonths + 1 : Math.max(0, this.lowMonths - 1);
    if (this.cheatOn && this.cheatOn('deals')) {
      return this.everyDeal();
    }
    if (!low || !this.stats || this.stats.pop <= DEAL_LEAST_POP) {
      return null;
    }
    const waiting = this.petitions.find((p) => p.kind === 'deal');
    if (waiting) {
      this.withdraw(waiting.fam);
      this.lowMonths = 0;
      return null;
    }
    if (this.lowMonths < settings.dealMonths) {
      return null;
    }
    const offers = [...this.rewards.values()].filter((item) => item.deal && item.offered);
    if (!offers.length) {
      return null;
    }
    const item = offers[Math.floor(this.rnd() * offers.length)];
    if (
      this.date.y < item.from ||
      item.built ||
      item.unlocked ||
      (item.fam === CASINO_KIND && !this.enacted('gambling'))
    ) {
      return null;
    }
    return this.knock(item, 'deal');
  },

  // The "let's make a deal" cheat's month (SIMADV.DLL 0x100054f3; sim/city-hall/cheats.js): every
  // deal whose year has come, which may be offered and is neither taken nor at work, comes to the
  // door, the casino only with gambling legal; the treasury need not be low.  Returns the
  // petitioners who came.
  everyDeal() {
    const came = [];
    for (const item of this.rewards.values()) {
      if (
        item.deal &&
        item.offered &&
        !item.asked &&
        this.date.y >= item.from &&
        !item.built &&
        !item.unlocked &&
        (item.fam !== CASINO_KIND || this.enacted('gambling'))
      ) {
        came.push(this.knock(item, 'deal'));
      }
    }
    return came;
  },

  // Whether a deal's building is at work and paying: built and occupied, with power and water
  // (the Query window of the recorded play-through's prison read "Monthly Income: $0" until it
  // had water), and for the casino with gambling legal (SIMADV.DLL 0x10006277).
  dealPays(item) {
    if (
      !item.deal ||
      !item.amount ||
      item.ended ||
      (item.fam === CASINO_KIND && !this.enacted('gambling'))
    ) {
      return false;
    }
    return this.city.buildings.some(
      (building) =>
        building.fam === item.fam &&
        (building.st & 255) === 1 &&
        this.lit(building) &&
        this.wet(building),
    );
  },

  // What the business deals at work bring in this month (SIMADV.DLL 0x10006277).
  businessIncome() {
    let sum = 0;
    for (const item of this.rewards.values()) {
      if (this.dealPays(item)) {
        sum += item.amount;
      }
    }
    return sum;
  },

  // Why this building may not be put up now, as a sentence, or null when it may: a reward not
  // unlocked yet or already built, a deal not accepted, a landmark already placed.  The editor
  // asks this before it builds (edit/land.js, whyNotBuild).
  whyNotOffered(item) {
    if (isLandmark(item.fam)) {
      return this.city.buildings.some((b) => b.id === item.id && b.fam === item.fam)
        ? 'this landmark is already placed'
        : null;
    }
    const reward = this.rewards.get(item.fam);
    if (!reward) {
      return null;
    }
    this.rewardsSeen();
    if (reward.built && !reward.deal) {
      return 'the city already has one';
    }
    // the "pay tribute to your king" cheat lists every reward, unlocked or not
    // (sim/city-hall/cheats.js)
    if (!reward.unlocked && !(this.cheatOn('tribute') && !reward.deal)) {
      return reward.deal
        ? 'a business deal comes only when a company offers it'
        : 'not unlocked yet: ' + this.rewardNeeds(reward);
    }
    return null;
  },

  // What a reward waits for, in words: the conditions of its test, and whether it is asked for.
  rewardNeeds(item) {
    const needs = this.rewardSettings.needs;
    const out = [];
    const num = (n) => n.toLocaleString('en-US');
    if (item.pop > 0) {
      out.push(
        item.fam === LIGHTHOUSE_KIND || item.fam === NATIONAL_PARK_KIND
          ? num(item.pop) + ' industry'
          : num(item.pop) + ' people',
      );
    }
    if (item.year > 0) {
      out.push('the year ' + item.year);
    }
    switch (item.own && item.fam) {
      case SCIENCE_CENTER_KIND:
        out.push('an education over ' + needs.science);
        break;
      case STOCK_EXCHANGE_KIND:
        out.push('funds over $' + num(needs.funds));
        break;
      case DEFENSE_CONTRACTOR_KIND:
        out.push('a military base');
        break;
      case SPACEPORT_KIND:
        out.push('over ' + needs.airports + ' airport buildings');
        break;
      case UNIVERSITY_KIND:
        out.push('an education over ' + needs.university + ' and the Pro-Reading ordinance');
        break;
      case MEDICAL_CENTER_KIND:
        out.push('a life expectancy over ' + needs.life);
        break;
      case NATIONAL_PARK_KIND:
        out.push('over ' + needs.parks + ' parks');
        break;
      case THEME_PARK_KIND:
        out.push('over 5 airport buildings and the Tourist Promotion ordinance');
        break;
      case HAUNTED_HOUSE_KIND:
        out.push(
          NO_HALLOWEEN.has(gameCountry(this.editor.assets))
            ? 'never in this country'
            : 'July to September',
        );
        break;
      case SKATING_RINK_KIND:
        out.push('September to November and over 29 parks');
        break;
    }
    const words = out.length ? out.join(', ') : 'nothing';
    return UNLOCKED_AT_ONCE.has(item.fam) ? words : words + ', then a petition';
  },
};
