// SimCity 3000 Unlimited - the petitioners beyond rewards and business deals: who comes to the
// mayor's door, when, how long they wait, and what the mayor's answer does.  No browser needed:
// sim.js runs it, the Node checks read it.  docs/ui/PETITIONS-NOTES.md, "Petitions beyond rewards
// and deals", has the rules with their addresses and what is an estimate.
//
// The game keeps one queue of petitions (SIMADV.DLL, the petitioner manager's +0x28).  A petition
// is filed by its number (0x100208ac) and is not filed again while one of that number is in the
// queue: asking whether it is there marks it as still wanted (0x100230b0).  Each petition is one
// of three kinds, by how it was filed:
//   held    (0x1002087a) stays while whoever filed it files it again before each weekly turn of
//           the queue; one not filed again since the last turn leaves (0x100240ab);
//   timed   (0x1002084d) stays for its life in weeks, then leaves;
//   kept    (0x10020837) stays until it is answered.
// The queue turns once a week (the clock's weekly list sets the manager's flag, 0x1001ff6d; the
// turn is 0x1001ff04): first the ordinance petitions (0x1001fff9), then every petition ages
// (0x100240ab), then the marks are wiped (0x10024059).  The advisers file theirs at the end of
// their monthly look (each adviser's extras, after the topics' upkeep).
//
// An answered petition leaves the door but stays in the queue (0x100231b6 marks it answered;
// 0x1002323f, after an ordinance's, makes it a kept one): a held one until it is not filed again or
// its life passes, a timed one until its life passes, a kept one for good, so that an ordinance's
// petitioner never comes back to a city that answered them.
import { DEAL_ARGUMENT, dealNames } from '../../city/petition-queue.js';
import { mulberry } from '../random.js';

// The kinds of petition, by how they were filed.
export const PETITION_HELD = 'held';
export const PETITION_TIMED = 'timed';
export const PETITION_KEPT = 'kept';

// The ordinance petitions: from this population (0x1001fff9), one in this many each week for
// each that may come (0x10027c58 of 100, under 1), waiting this long (life 0x78).
const ORDINANCE_PETITION_POP = 100;
const ORDINANCE_PETITION_CHANCE = 100;
const ORDINANCE_PETITION_LIFE = 120;

// The settings of the ordinance petitions (PetitionerManager.ini
// [PETITIONER_ORDINANCE_TRIGGER_MAPPINGS], read at 0x1001ed5e), with the game's own figures.
const TRIGGERS = {
  POPULATION_FOR_GAMBLING: 5000,
  MAX_GAMBLING_AURA: 10,
  PRO_READING_AURA: 10,
  PRO_READING_POP: 10000,
  LE_LEVEL_FOR_CLINIC: 60,
  PARKING_FINES_YEAR: 1925,
  POWER_CONSERVATION_YEAR: 1972,
  SHUTTLE_SERVICE_YEAR: 1972,
  NUCLEAR_FREE_YEAR: 2000,
  ELECTRONICS_JOB_FAIR_YEAR: 1988,
  WATER_METERS_YEAR: 1935,
  TIRE_RECYCLING_YEAR: 1945,
  TOURIST_PROMOTION_YEAR: 1949,
  CONSERVATION_CORPS_YEAR: 1953,
  PAPERWORK_REDUCTION_YEAR: 1962,
  PUBLIC_ACCESS_TV_YEAR: 1982,
  BACKYARD_COMPOST_YEAR: 1979,
  IND_WASTE_DISPOSAL_YEAR: 1952,
  AEROSPACE_TAX_YEAR: 1967,
  CLEAN_INDUSTRY_ASSOC_YEAR: 1971,
  BIOTECH_TAX_INCENTIVE_YEAR: 1984,
  STAIRWELL_LIGHTING_YEAR: 1931,
  HOMELESS_SHELTER_POPULATION: 10000,
};

// The figures of the advisers' petitions in their settings files that the topics do not read
// (each adviser's settings loader), with the game's own.
const ADVISER_TRIGGERS = {
  'advisor-demographics.ini': {
    SCHOOL_POPULATION_MINIMUM: 3000,
    ZOO_POPULATION_MINIMUM: 60000,
    MARINA_POPULATION_MINIMUM: 100000,
    CITY_AURA_DREARY_POPULATION: 10000,
    LOW_DREARY_RATING: 50,
    HIGH_DREARY_RATING: 75,
    CITY_AURA_LOW: -50,
    CITY_AURA_HIGH: 60,
    HOSPITAL_RATIO: 5000,
  },
  'advisor-publicsafety.ini': {
    FIRE_STATION_MIN_POP: 4000,
    JAIL_MIN_POP: 35000,
    HIGH_CRIME_LEVEL: 40,
    MED_CRIME_LEVEL: 20,
  },
  'advisor-cityplanner.ini': {
    MIN_HI_TECH_EQ: 120,
    HI_TECH_JOB_RATIO: 50,
    PARK_RATIO: 20,
    PARK_AURA_CUTOFF: 35,
    RESIDENTIAL_DEMAND_POSITIVE: 40,
    COMMERCIAL_DEMAND_POSITIVE: 40,
  },
  'advisor-transportation.ini': {
    HIGH_ROAD_TRAFFIC: 85,
    HIGH_RAIL_USAGE: 155,
    CARPOOL_TRIGGER_LEVEL: 80,
    CARPOOL_TRIGGER_YEAR: 1984,
    CROSSING_GUARD_TRIGGER_LEVEL: 40,
    CROSSING_GUARD_TRIGGER_YEAR: 1925,
    ALTERNATE_DAY_DRIVING_LEVEL: 60,
    ALTERNATE_DAY_DRIVING_YEAR: 1932,
    BUS_STOP_TRIGGER_LEVEL: 55,
  },
  'advisor-budget.ini': {
    TaxGrowthThreshold: 500,
    TaxDeclineThreshold: -1000,
  },
  'advisor-environment.ini': {
    WATER_POLLUTION_HIGH: 9,
    WATER_POLLUTION_MEDIUM: 4,
    AIR_POLLUTION_HIGH: 24,
    AIR_POLLUTION_MEDIUM: 12,
  },
};

// Reads `name = number` lines of a settings file over the defaults given.
function readFigures(lines, defaults) {
  const read = { ...defaults };
  for (const line of lines || []) {
    const match = line.match(/^\s*([A-Za-z_]+)\s*=\s*(-?\d+)/);
    if (match && match[1] in read) {
      read[match[1]] = parseInt(match[2], 10);
    }
  }
  return read;
}

// The petitions' settings: { triggers, advisers: { file: figures } }.
export function readPetitionSettings(assets) {
  const ini = assets && assets.ini;
  const advisers = {};
  for (const [file, defaults] of Object.entries(ADVISER_TRIGGERS)) {
    advisers[file] = readFigures(ini && ini.get(file), defaults);
  }
  return {
    triggers: readFigures(ini && ini.get('petitionermanager.ini'), TRIGGERS),
    advisers,
  };
}

// The ordinance petitions, in the order the game looks at them (0x1001fff9).  Each names its
// ordinance and the test it needs besides its ordinance being on offer (`m` the measures, `t` the
// settings); `on` is the petition that comes while the ordinance is in force (to repeal it), `off`
// the one while it is not (to pass it); `offIf` a further test for that one.  Those with no `on`
// come only while their ordinance is on offer and not in force (the manager's +0x14).
export const ORDINANCE_PETITIONS = [
  {
    law: 'gambling',
    when: (m, t) => m.pop > t.POPULATION_FOR_GAMBLING,
    on: 0x68,
    off: 0x69,
    offIf: (m, t) => m.aura < t.MAX_GAMBLING_AURA,
  },
  {
    law: 'reading',
    when: (m, t) => m.aura < t.PRO_READING_AURA && m.pop > t.PRO_READING_POP,
    off: 0x6a,
  },
  { law: 'detectors', off: 0x63 },
  { law: 'watch', off: 0x64 },
  { law: 'cpr', on: 0x62, off: 0x61 },
  { law: 'smoking', on: 0x6d, off: 0x6b },
  { law: 'clinics', when: (m, t) => m.life < t.LE_LEVEL_FOR_CLINIC, off: 0x6e },
  { law: 'shelters', when: (m, t) => m.pop > t.HOMELESS_SHELTER_POPULATION, off: 0x71 },
  { law: 'shuttle', when: (m, t) => m.year > t.SHUTTLE_SERVICE_YEAR, off: 0x73 },
  { law: 'savePower', when: (m, t) => m.year > t.POWER_CONSERVATION_YEAR, on: 0x75, off: 0x76 },
  { law: 'nuclearFree', when: (m, t) => m.year > t.NUCLEAR_FREE_YEAR, off: 0x7f },
  { law: 'parking', when: (m, t) => m.year > t.PARKING_FINES_YEAR, on: 0x81, off: 0x80 },
  { law: 'jobFair', when: (m, t) => m.year > t.ELECTRONICS_JOB_FAIR_YEAR, off: 0xd6 },
  { law: 'meters', when: (m, t) => m.year > t.WATER_METERS_YEAR, off: 0xdc },
  { law: 'tires', when: (m, t) => m.year > t.TIRE_RECYCLING_YEAR, off: 0xde },
  { law: 'tourists', when: (m, t) => m.year > t.TOURIST_PROMOTION_YEAR, off: 0xdf },
  { law: 'corps', when: (m, t) => m.year > t.CONSERVATION_CORPS_YEAR, off: 0xe0 },
  { law: 'paper', when: (m, t) => m.year > t.PAPERWORK_REDUCTION_YEAR, off: 0xe1 },
  { law: 'cable', when: (m, t) => m.year > t.PUBLIC_ACCESS_TV_YEAR, off: 0xe2 },
  { law: 'compost', when: (m, t) => m.year > t.BACKYARD_COMPOST_YEAR, off: 0xe4 },
  { law: 'wasteTax', when: (m, t) => m.year > t.IND_WASTE_DISPOSAL_YEAR, off: 0xe5 },
  { law: 'aerospace', when: (m, t) => m.year > t.AEROSPACE_TAX_YEAR, off: 0xf1 },
  { law: 'cleanIndustry', when: (m, t) => m.year > t.CLEAN_INDUSTRY_ASSOC_YEAR, off: 0xf3 },
  // the quake ordinance's only while disasters are on (the settings' byte +2, 0x10029f6e)
  { law: 'quake', when: (m) => m.disasters, off: 0xf4 },
  { law: 'biotech', when: (m, t) => m.year > t.BIOTECH_TAX_INCENTIVE_YEAR, off: 0xf5 },
  { law: 'stairs', when: (m, t) => m.year > t.STAIRWELL_LIGHTING_YEAR, off: 0xf6 },
];

// What a yes to a petition does (the answer's switch, 0x1002096a): passes or repeals an ordinance
// (the ordinance manager's +0x1c), [ordinance, in force].  Every other petition's yes does nothing
// but the few below.
export const ORDINANCE_ANSWER = {
  0x69: ['gambling', true],
  0x68: ['gambling', false],
  0x6a: ['reading', true],
  0x6b: ['smoking', true],
  0x6d: ['smoking', false],
  0x61: ['cpr', true],
  0x62: ['cpr', false],
  0x63: ['detectors', true],
  0x64: ['watch', true],
  0x6e: ['clinics', true],
  0x71: ['shelters', true],
  0x73: ['shuttle', true],
  0x76: ['savePower', true],
  0x75: ['savePower', false],
  0x7f: ['nuclearFree', true],
  0x80: ['parking', true],
  0x81: ['parking', false],
  0x66: ['curfew', true],
  0x67: ['curfew', false],
  0x6f: ['sports', true],
  0x70: ['sports', false],
  0x72: ['carpool', true],
  0x74: ['guards', true],
  0x77: ['saveWater', true],
  0x78: ['saveWater', false],
  0x7b: ['cleanAir', true],
  0x7c: ['cleanAir', false],
  0x85: ['presort', true],
  0x86: ['smog', true],
  0xd4: ['lawns', true],
  0xd6: ['jobFair', true],
  0xd8: ['altDays', true],
  0xdc: ['meters', true],
  0xdd: ['market', true],
  0xde: ['tires', true],
  0xdf: ['tourists', true],
  0xe0: ['corps', true],
  0xe1: ['paper', true],
  0xe2: ['cable', true],
  0xe4: ['compost', true],
  0xe5: ['wasteTax', true],
  0xf1: ['aerospace', true],
  0xf2: ['gas', true],
  0xf3: ['cleanIndustry', true],
  0xf4: ['quake', true],
  0xf5: ['biotech', true],
  0xf6: ['stairs', true],
};

// The workers who threaten to strike or are on strike: a yes raises their department's funding to
// this, where it is lower (the advisers' answers: Health 0x1000eefe, Safety 0x100149a1,
// Transportation 0x10017915).
export const RAISE_TO = 110;

const RAISE_ANSWER = {
  0x9b: 'health',
  0x9c: 'health',
  0x9d: 'education',
  0x9e: 'education',
  0x9f: 'police',
  0xa0: 'police',
  0xa2: 'fire',
  0xcc: 'fire',
  0xa3: 'transit',
  0xa4: 'transit',
};

// Vinnie's "Local Fundraising Event": a yes puts this in the treasury (the budget's DepositFunds,
// 0x10020efd).
export const FUNDRAISER = 0xd7;
const FUNDRAISER_MONEY = 100000;

// The City Planner's petition against a bigger airport comes while commerce's cap is under this
// (0x1000a90c).
const AIRPORT_CAP_LOW = 40;

// The Utilities adviser's petition for the Water Conservation ordinance comes when the city uses
// over this share of its water, in a hundred; the one to repeal it at this or under (0x1001a5b0).
const WATER_SAVING_USE = 90;

// The neighbours' petitioners, by kind of deal (neighbors.js DEAL_NAMES: buy power, sell power,
// buy water, sell water, export garbage, import garbage; SIMADV.DLL 0x1001a85f on, answers
// 0x1001c1a8).  An offer comes with one of three, drawn at random; new terms for a deal in force
// with its own; a deal the city buys by has, after DEAL_COMPLAINT_MONTHS, a complaint whose yes
// ends it; Discuss Deal on a deal in force shows its terms, whose yes ends it too; a deal that ends
// because its connection was cut, or because the city stopped delivering, leaves a notice.
export const OFFER_PETITIONS = [
  [0xac, 0xad, 0xca],
  [0xb3, 0xb4, 0xb5],
  [0xa5, 0xa6, 0xa7],
  [0xb9, 0xba, 0xbb],
  [0xc4, 0xc5, 0xf7],
  [0xbf, 0xc0, 0xc1],
];
const RENEW_PETITIONS = [0xaf, 0xf8, 0xa8, 0xbd, 0xc7, 0xc2];
export const COMPLAINT_PETITIONS = [0xb1, 0, 0xaa, 0, 0xc3, 0];
const DEAL_COMPLAINT_MONTHS = 24;
export const TERMS_PETITIONS = [0xea, 0xe9, 0xec, 0xeb, 0xee, 0xed];
export const CUT_PETITIONS = [0xe6, 0xe6, 0xe3, 0xe3, 0xf9, 0xf9];
const STOPPED_PETITIONS = [0xef, 0xef, 0xf0, 0xf0, 0, 0];
// The weeks an ended deal's notice waits (a timed petition, 0x1001bd20).
const DEAL_NOTICE_WEEKS = 12;

// The kind of deal a neighbour's petition is about, and what it is: 'offer', 'renew', 'complaint',
// 'terms' or 'ended'; null for any other petition.
export function dealPetition(number) {
  for (let kind = 0; kind < 6; kind++) {
    if (OFFER_PETITIONS[kind].includes(number)) {
      return { kind, is: 'offer' };
    }
    if (RENEW_PETITIONS[kind] === number) {
      return { kind, is: 'renew' };
    }
    if (COMPLAINT_PETITIONS[kind] === number) {
      return { kind, is: 'complaint' };
    }
    if (TERMS_PETITIONS[kind] === number) {
      return { kind, is: 'terms' };
    }
  }
  const cut = CUT_PETITIONS.indexOf(number);
  const stopped = STOPPED_PETITIONS.indexOf(number);
  if (cut >= 0 || stopped >= 0) {
    return { kind: cut >= 0 ? cut : stopped, is: 'ended' };
  }
  return null;
}

// The protests of the toxic waste deal: one while the factory is offered and not yet built (also
// filed as the deal is taken, 0x1000601a), one now and then once it stands.
// The toxic waste factory, the deal they protest.
export const TOXIC_KIND = 19001;
export const TOXIC_PROTEST = 0x11;
const TOXIC_DUMP_PROTEST = 0x12;

// The key the door and the window know a petition of this number by (rewards and deals are known
// by their building's kind, a number; these by a string).
export const petitionKey = (number) => 'p' + number;

// The parade's petition (disasters/parade.js): the disaster layer files it (message 0xa4c68296 with
// 0x12d, SIMDSTR.DLL 0x1002100c), the petitioners file it held for PetitionerTiming weeks
// (SIMADV.DLL 0x10021ac9), and a yes tells the parade (0x10020f1a: the parade's interface, +0x18).
export const PARADE_PETITION = 0x12d;

// The measures the ordinance petitions read (the manager's gather, 0x1001ff77): the population,
// the city's aura, life expectancy and the year.
// Methods of Sim (see ./sim.js).
export const petitioning = {
  // Sets up the queue as the file keeps it (city/petition-queue.js), empty where it keeps none.
  // Every petition is wanted as the game opens a city, and each not answered comes to the door
  // again (0x10022fd2, which the game's load calls for each).
  startPetitioners(seed) {
    this.petitionSettings = readPetitionSettings(this.editor.assets);
    this.petitionRnd = mulberry((seed ^ 0x9e7171e5) >>> 0);
    // the queue: [{ number, keep, life, age, answered, wanted, arg, names }], `arg` and `names`
    // as the file had them (written back with the petition)
    const saved = this.city.petitionRecord;
    this.petitionQueue = saved ? saved.queue.map((one) => ({ ...one, wanted: true })) : [];
    for (const one of this.petitionQueue) {
      if (!one.answered) {
        this.petitions.push({ fam: petitionKey(one.number), kind: 'petition', number: one.number });
      }
    }
  },

  // The queue as the city file keeps it (city/petition-queue.js).  A neighbour's offer or
  // complaint is written with the game's argument for its kind of deal and the names its words
  // show: an offer's from the offer (as the game's files have them), a complaint's as the file had
  // them or else from the deal; any other petition with what the file had for it (nothing for one
  // filed here: the game's argument for most petitions was not read).
  petitionsToSave() {
    return this.petitionQueue.map((one) => {
      const about = dealPetition(one.number);
      const own = about && (about.is === 'offer' || about.is === 'complaint');
      const named = own && (about.is === 'offer' || !(one.names && one.names.length));
      const deal = named ? this.dealOfPetition(one.number) : null;
      return {
        number: one.number,
        keep: one.keep,
        life: one.life,
        age: one.age,
        answered: one.answered,
        wanted: one.wanted,
        arg: own ? DEAL_ARGUMENT[about.kind] : one.arg || 0,
        names: deal ? dealNames(deal) : one.names || [],
      };
    });
  },

  // A whole number below n (the game's 0x10027c58).
  petitionRandom(n) {
    return Math.min(n - 1, Math.floor(this.petitionRnd() * n));
  },

  // The petition of this number in the queue, or undefined.
  queued(number) {
    return this.petitionQueue.find((one) => one.number === number);
  },

  // Whether a petition of this number is in the queue, marking it as still wanted (0x100230b0).
  stillWanted(number) {
    const one = this.queued(number);
    if (one) {
      one.wanted = true;
    }
    return !!one;
  },

  // Whether a petition of this number waits, not answered (0x10023106).
  waiting(number) {
    const one = this.queued(number);
    return !!one && !one.answered;
  },

  // Files a petition (0x100208ac): `keep` PETITION_HELD, PETITION_TIMED or PETITION_KEPT, `life` in weeks.  Not filed where
  // one of that number is in the queue already.  Returns whether it was filed.
  petition(number, keep, life = 0) {
    if (this.stillWanted(number)) {
      return false;
    }
    this.petitionQueue.push({
      number,
      keep,
      life,
      age: 0,
      answered: false,
      wanted: true,
      arg: 0,
      names: [],
    });
    this.petitions.push({ fam: petitionKey(number), kind: 'petition', number });
    return true;
  },

  // Takes a petitioner from the door, leaving their petition in the queue.
  leaveDoor(number) {
    const key = petitionKey(number);
    this.petitions = this.petitions.filter((p) => p.fam !== key);
  },

  // Takes a petition out of the queue (and its petitioner from the door).
  unqueue(one) {
    this.petitionQueue = this.petitionQueue.filter((other) => other !== one);
    this.leaveDoor(one.number);
  },

  // The window's item for a petitioner of these: { petition } (rewards' and deals' are their own).
  petitionItem(key) {
    if (typeof key !== 'string') {
      return this.rewards ? this.rewards.get(key) : undefined;
    }
    const number = parseInt(key.slice(1), 10);
    if (!this.waiting(number)) {
      return undefined;
    }
    const deal = this.dealOfPetition(number);
    return deal ? { fam: key, petition: number, deal } : { fam: key, petition: number };
  },

  // The mayor's answer to a petitioner of these (0x1002096a): the petitioner leaves the door and
  // their petition is marked answered (0x100231b6); a yes does what the petition asks.  Returns
  // false when nobody with it was waiting any more.
  answerPetition(key, yes) {
    const number = parseInt(key.slice(1), 10);
    const one = this.queued(number);
    if (!one || one.answered) {
      this.leaveDoor(number);
      return false;
    }
    if (one.life || one.keep !== PETITION_HELD) {
      one.answered = true;
    }
    this.leaveDoor(number);
    const law = ORDINANCE_ANSWER[number];
    if (law) {
      if (yes) {
        this.setOrdinance(law[0], law[1]);
      }
      // an ordinance's petition stays in the queue for good (0x1002323f)
      one.keep = PETITION_KEPT;
      one.answered = true;
    } else if (number === FUNDRAISER) {
      if (yes && this.city.funds !== null) {
        this.city.funds += FUNDRAISER_MONEY;
      } else if (!yes) {
        // a no is what lets "zyxwvu" unlock the Castle (0x10020f05; sim/city-hall/cheats.js)
        this.vinnieRefused = true;
      }
      one.keep = PETITION_KEPT;
      one.answered = true;
    } else if (number === PARADE_PETITION) {
      if (yes && this.acceptParade) {
        this.acceptParade();
      }
    } else if (dealPetition(number)) {
      this.answerDeal(one, dealPetition(number), yes);
    } else if (number === TOXIC_PROTEST || number === TOXIC_DUMP_PROTEST) {
      // the Budget adviser's answer (0x10005f27): agreeing with the protest locks the factory
      // again before it is built (its deal's +0x1c), or ends the deal of the one built (0x10006136)
      const deal = yes && this.rewards && this.rewards.get(TOXIC_KIND);
      if (deal && number === TOXIC_PROTEST) {
        deal.unlocked = false;
        this.keepRewards();
      } else if (deal) {
        deal.ended = true;
      }
    } else if (yes && RAISE_ANSWER[number]) {
      const dept = RAISE_ANSWER[number];
      if (this.funding[dept] < RAISE_TO) {
        this.setFunding(dept, RAISE_TO);
      }
    }
    return true;
  },

  // A neighbour's petition answered (0x1001c1a8): an offer or new terms taken or refused (the
  // offer leaves the queue with its answer); a complaint's or the terms' yes ends the deal.
  answerDeal(one, { kind, is }, yes) {
    if (is === 'offer' || is === 'renew') {
      this.unqueue(one);
      if (yes) {
        this.accept(kind);
      } else {
        this.decline(kind);
      }
    } else if ((is === 'complaint' || is === 'terms') && yes) {
      this.cancel(kind);
      this.decline(kind);
    }
  },

  // The neighbours' petitions of the month, after their deals' month (`out` is what
  // neighbourMonth gave).  Each offer standing has its petitioner: one already in the queue is
  // still wanted, else one comes (new terms kept in the queue until answered, a fresh offer held
  // for a week, so it comes again each month it stands); one whose offer has gone leaves.
  dealPetitions(out) {
    const all = this.city.neighbors;
    if (!all || !this.petitionQueue) {
      return;
    }
    for (let kind = 0; kind < 6; kind++) {
      const offer = this.offerOf(kind);
      const deal = this.dealOf(kind);
      const renew = RENEW_PETITIONS[kind];
      if (offer && deal) {
        this.petition(renew, PETITION_KEPT);
      } else if (this.queued(renew)) {
        this.unqueue(this.queued(renew));
      }
      const asked = OFFER_PETITIONS[kind].find((number) => this.queued(number));
      if (offer && !deal) {
        if (asked) {
          this.stillWanted(asked);
        } else {
          const variants = OFFER_PETITIONS[kind];
          this.petition(variants[this.petitionRandom(variants.length)], PETITION_HELD, 1);
        }
      } else if (asked) {
        this.unqueue(this.queued(asked));
      }
      // a deal bought by for long: the complaint, kept until the deal ends
      const complaint = COMPLAINT_PETITIONS[kind];
      if (complaint) {
        if (deal && deal.months > DEAL_COMPLAINT_MONTHS) {
          this.petition(complaint, PETITION_KEPT);
        } else if (!deal && this.queued(complaint)) {
          this.unqueue(this.queued(complaint));
        }
      }
    }
    for (const ended of (out && out.ended) || []) {
      const number = (ended.cut ? CUT_PETITIONS : STOPPED_PETITIONS)[ended.kind];
      if (number) {
        this.endedDeals = this.endedDeals || new Map();
        this.endedDeals.set(number, ended);
        this.petition(number, PETITION_TIMED, DEAL_NOTICE_WEEKS);
      }
    }
  },

  // Discuss Deal in the Neighbors window (SIMUI 0x10003e62): an offer's petitioner, or for a deal
  // in force its terms (a timed petition), at the door.  Returns the petitioner's key, or null.
  discussDeal(kind) {
    if (!this.petitionQueue) {
      return null;
    }
    const offer = this.offerOf(kind);
    const deal = this.dealOf(kind);
    let number;
    if (offer) {
      number = deal
        ? RENEW_PETITIONS[kind]
        : OFFER_PETITIONS[kind].find((n) => this.queued(n)) || OFFER_PETITIONS[kind][0];
      if (!this.queued(number)) {
        this.petition(number, deal ? PETITION_KEPT : PETITION_HELD, deal ? 0 : 1);
      }
    } else if (deal) {
      // the terms come afresh each time they are asked for
      number = TERMS_PETITIONS[kind];
      if (this.queued(number)) {
        this.unqueue(this.queued(number));
      }
      this.petition(number, PETITION_TIMED, DEAL_NOTICE_WEEKS);
    } else {
      return null;
    }
    const one = this.queued(number);
    if (one.answered) {
      return null;
    }
    const key = petitionKey(number);
    if (!this.petitions.some((p) => p.fam === key)) {
      this.petitions.push({ fam: key, kind: 'petition', number });
    }
    return key;
  },

  // The deal or offer a neighbour's petition speaks of, for its words, or null.
  dealOfPetition(number) {
    const about = dealPetition(number);
    if (!about) {
      return null;
    }
    if (about.is === 'ended') {
      return (this.endedDeals && this.endedDeals.get(number)) || null;
    }
    if (about.is === 'offer' || about.is === 'renew') {
      return this.offerOf(about.kind);
    }
    return this.dealOf(about.kind);
  },

  // The measures the ordinance petitions read (0x1001ff77).
  petitionMeasures() {
    const work = this.ages ? this.workforce() : { life: 0 };
    return {
      pop: this.stats ? this.stats.pop : 0,
      aura: this.valvesRun ? this.cityAura() : 0,
      life: Math.round(work.life),
      year: this.date.y,
      disasters: !!this.disasters,
    };
  },

  // The ordinance petitions of the week (0x1001fff9): for each ordinance on offer whose test
  // passes, the petition to pass it or to repeal it, where none is in the queue, one time in 100.
  ordinancePetitions(m = this.petitionMeasures()) {
    if (m.pop < ORDINANCE_PETITION_POP) {
      return [];
    }
    const t = this.petitionSettings.triggers;
    const came = [];
    for (const rule of ORDINANCE_PETITIONS) {
      const law = this.laws.get(rule.law);
      if (!law || !law.offered || (rule.when && !rule.when(m, t))) {
        continue;
      }
      let number;
      if (law.on) {
        number = rule.on;
      } else if (!rule.offIf || rule.offIf(m, t)) {
        number = rule.off;
      }
      if (!number || this.stillWanted(number)) {
        continue;
      }
      if (this.petitionRandom(ORDINANCE_PETITION_CHANCE) < 1) {
        this.petition(number, PETITION_HELD, ORDINANCE_PETITION_LIFE);
        came.push(number);
      }
    }
    return came;
  },

  // The queue's weekly turn (0x1001ff04): the ordinance petitions, then every petition ages
  // (0x100240ab), then the marks are wiped (0x10024059).  Returns the numbers filed.
  petitionWeek() {
    const came = this.ordinancePetitions();
    for (const one of [...this.petitionQueue]) {
      if (one.keep === PETITION_KEPT) {
        if (one.life && one.age >= one.life) {
          one.answered = true;
          this.leaveDoor(one.number);
        } else {
          one.age++;
        }
      } else if (one.keep === PETITION_TIMED) {
        if (one.age >= one.life) {
          this.unqueue(one);
        } else {
          one.age++;
        }
      } else if (!one.wanted) {
        this.unqueue(one);
      } else if (one.answered) {
        if (one.life && one.age >= one.life) {
          this.unqueue(one);
        } else {
          one.age++;
        }
      }
    }
    for (const one of this.petitionQueue) {
      one.wanted = false;
    }
    // then what the force cheat told the petitioners to bring (0x10021b03; cheats.js)
    if (this.forcedPetitionWeek) {
      this.forcedPetitionWeek();
    }
    return came;
  },

  // ----- the advisers' petitions, at the end of each monthly look -----

  // A held petition the adviser asks whether it is wanted first, then files by chance in 100.
  mayPetition(number, chance, life) {
    if (this.stillWanted(number) || this.petitionRandom(100) >= chance) {
      return false;
    }
    return this.petition(number, PETITION_HELD, life);
  },

  // Every adviser's petitions, from what each saw in this month's look (`notes`).
  adviserPetitions(notes) {
    if (notes.health) {
      this.healthPetitions(notes.health);
    }
    if (notes.safety) {
      this.safetyPetitions(notes.safety);
    }
    if (notes.environment) {
      this.environmentPetitions(notes.environment);
    }
    if (notes.finance) {
      this.financePetitions(notes.finance);
    }
    if (notes.planner) {
      this.plannerPetitions(notes.planner);
    }
    if (notes.transportation) {
      this.transportPetitions(notes.transportation);
    }
    if (notes.utilities) {
      this.utilitiesPetitions(notes.utilities, notes.environment);
    }
  },

  // The Utilities adviser's (0x1001a581), from 100 people: water, garbage (the garbage layer's
  // problem flag, which the Environment adviser's look also reads) and power.  Buying power or
  // water from a neighbour quiets some of them.
  utilitiesPetitions(n, environment) {
    if (n.pop < 100) {
      return;
    }
    const used = n.waterOwn ? Math.trunc((n.waterUsed * 100) / n.waterOwn) : 0;
    const save = this.laws && this.laws.get('saveWater');
    if (used > WATER_SAVING_USE) {
      if (save && save.offered && !save.on) {
        this.mayPetition(0x77, 1, 120);
      }
    } else if (n.saveWater) {
      this.mayPetition(0x78, 1, 120);
    }
    // the water supply
    if (n.waterOwn === 0 && n.waterUsed === 0) {
      this.mayPetition(0x3d, 5, 6);
    } else if (n.dry > n.waterBuildings - n.dry) {
      this.mayPetition(0x3e, 5, 12);
    } else if (n.waterUsed >= n.waterOwn) {
      if (n.dry > 10 && n.dry < 35) {
        this.mayPetition(0x4d, 10, 12);
      } else if (!n.buyingWater) {
        this.mayPetition(0x4b, 10, 12);
      }
    }
    // garbage in the streets
    if (environment && environment.garbageProblem) {
      if (n.wasteToEnergyInvented && n.wasteToEnergy === 0 && !this.stillWanted(0x45)) {
        this.mayPetition(0x45, 3, 12);
      } else if (
        (!this.stillWanted(0x43) || !this.stillWanted(0x44)) &&
        this.petitionRandom(100) < 4
      ) {
        this.petition(this.petitionRandom(2) === 0 ? 0x43 : 0x44, PETITION_HELD, 24);
      }
    }
    // the power supply
    if (!n.buyingPower && n.wanted > 0) {
      if (n.dark > Math.trunc(n.powered / 4) && n.dark > 10) {
        this.petition(0x50, PETITION_HELD, 12);
      } else if (n.own <= n.wanted) {
        this.petition(0x53, PETITION_HELD, 6);
      } else if (n.own <= Math.trunc((n.wanted * 11) / 10)) {
        this.petition(0x52, PETITION_HELD, 9);
      }
    }
  },

  // The Transportation adviser's (0x100176a7), from 100 people.  The traffic is the average on a
  // road tile, 0 to 255, and on a rail or subway tile (the topics' figures).
  transportPetitions(n) {
    if (n.pop < 100) {
      return;
    }
    const s = this.petitionSettings.advisers['advisor-transportation.ini'];
    if (n.strike) {
      this.petition(0xa4, PETITION_HELD, 6);
    } else if (n.unrest) {
      this.petition(0xa3, PETITION_HELD, 6);
    }
    // ordinances for the traffic, by the file's levels and years
    const road = n.roadTraffic;
    if (road > s.CARPOOL_TRIGGER_LEVEL && n.year >= s.CARPOOL_TRIGGER_YEAR && !n.carpool) {
      this.mayPetition(0x72, 1, 120);
    }
    if (
      road > s.CROSSING_GUARD_TRIGGER_LEVEL &&
      n.year > s.CROSSING_GUARD_TRIGGER_YEAR &&
      !n.guards
    ) {
      this.mayPetition(0x74, 1, 120);
    }
    const altDays = this.laws && this.laws.get('altDays');
    if (
      road > s.ALTERNATE_DAY_DRIVING_LEVEL &&
      n.year > s.ALTERNATE_DAY_DRIVING_YEAR &&
      altDays &&
      altDays.offered &&
      !altDays.on
    ) {
      this.mayPetition(0xd8, 1, 120);
    }
    // stuck in traffic: buses wanted, then trains
    if (road > s.BUS_STOP_TRIGGER_LEVEL && n.busStops < 2) {
      this.petition(0xf, PETITION_HELD, 24);
    }
    if (road > s.HIGH_ROAD_TRAFFIC && n.rails + n.subway < 2) {
      this.petition(n.busStops < 2 ? 0x15 : 0x1c, PETITION_HELD, 24);
    }
    // crowded trains and subways
    if (n.railTraffic > s.HIGH_RAIL_USAGE) {
      if (n.rails > 2 && n.joinedStations + n.trainStations > 2) {
        this.petition(0xd, PETITION_HELD, 24);
      }
      if (
        n.subway > 2 &&
        n.joinedStations + n.subwayStations > 2 &&
        !this.stillWanted(0x16) &&
        !this.stillWanted(0x1a)
      ) {
        if (this.petitionRandom(2) === 0) {
          this.petition(0x16, PETITION_HELD, 24);
        }
        this.petition(0x1a, PETITION_HELD, 24);
      }
    }
  },

  // The City Planner's (0x1000a8d7), after its rewards.  Where a coin is tossed between two
  // petitions, heads files both (the game's code runs on into the second).
  plannerPetitions(n) {
    const s = {
      ...this.adviceSettings['advisor-cityplanner.ini'],
      ...this.petitionSettings.advisers['advisor-cityplanner.ini'],
    };
    const few = s.NON_DEV_SENSITIVITY;
    // the airport: not wanted bigger while the Planner says commerce needs one and its cap is low,
    // wanted where there is none and commerce is capped
    if (
      (this.hasTopic('planner', 0x2b) || this.hasTopic('planner', 0x84)) &&
      n.commerceCap < AIRPORT_CAP_LOW
    ) {
      this.petition(0x14, PETITION_HELD, 48);
    }
    if (n.airports === 0 && n.commerceCap > s.COMMERCIAL_CAP_PROBLEM) {
      this.petition(0x1b, PETITION_HELD, 48);
    }
    // farms and the Farmer's Market ordinance on offer and not in force
    const market = this.laws && this.laws.get('market');
    if (n.farms > 0 && market && market.offered && !market.on) {
      this.mayPetition(0xdd, 2, 120);
    }
    // shops wanted: empty commercial zones few, commerce wanted now and over the months
    const shops = s.COMMERCIAL_DEMAND_POSITIVE;
    if (
      n.zoned.c > few &&
      n.demand.c >= shops &&
      n.average.c >= shops &&
      n.pop > 500 &&
      !this.stillWanted(0x29) &&
      !this.stillWanted(0x2a)
    ) {
      if (this.petitionRandom(2) === 0) {
        this.petition(0x29, PETITION_HELD, 12);
      }
      this.petition(0x2a, PETITION_HELD, 12);
    }
    // homes wanted
    const homes = s.RESIDENTIAL_DEMAND_POSITIVE;
    if (n.zoned.r > few && n.demand.r >= homes && n.average.r >= homes) {
      this.petition(0x2f, PETITION_HELD, 12);
    }
    // high-tech jobs: an educated city whose high-tech industry is over HI_TECH_JOB_RATIO in a
    // hundred of its industry
    if (
      n.eq > s.MIN_HI_TECH_EQ &&
      n.highTech * 100 > s.HI_TECH_JOB_RATIO * n.industry &&
      !this.stillWanted(0x27) &&
      !this.stillWanted(0x28) &&
      this.petitionRandom(100) < 3
    ) {
      if (this.petitionRandom(2) === 0) {
        this.petition(0x27, PETITION_HELD, 30);
      }
      this.petition(0x28, PETITION_HELD, 30);
    }
    // parks: the built land against the park land, and the aura
    const { built, parks, farms } = n;
    if (built - farms - parks > s.PARK_RATIO * parks && n.aura < s.PARK_AURA_CUTOFF) {
      this.mayPetition(0x49, 2, 120);
    }
    if (built - parks * 2 - farms > Math.trunc(n.area / 2)) {
      this.mayPetition(0x4a, 2, 120);
    }
  },

  // The Budget adviser's (0x10005940): the toxic waste factory and the casino protested, and the
  // taxes, by what each rate does to its zone's demand (the topics' effect) against the file's
  // TaxGrowthThreshold and TaxDeclineThreshold, from 100 people.
  financePetitions(n) {
    const s = this.petitionSettings.advisers['advisor-budget.ini'];
    if (n.toxicOffered) {
      this.petition(TOXIC_PROTEST, PETITION_HELD, 24);
    } else if (n.toxicBuilt && this.petitionRandom(100) < 2) {
      this.petition(TOXIC_DUMP_PROTEST, PETITION_KEPT);
    }
    if (n.casinoBuilt && this.petitionRandom(100) < 2) {
      this.petition(0xd5, PETITION_KEPT);
    }
    if (n.pop <= 100) {
      return;
    }
    const { r, c, i } = n.effect;
    const grow = s.TaxGrowthThreshold;
    const fall = s.TaxDeclineThreshold;
    // commerce
    if (c < fall) {
      this.mayPetition(0x5a, 4, 12);
    } else if (n.funds > n.low) {
      if (c < 0) {
        this.mayPetition(0x59, 3, 12);
      } else if (c < grow) {
        this.mayPetition(0x34, 1, 12);
      }
    }
    // industry: the worst of the three, or (the game's +0xf0, taken as industry's demand) failing
    if (i < fall) {
      if (i < c && i < r) {
        this.mayPetition(0x5c, 4, 12);
      } else if (n.industryDemand < 0) {
        this.mayPetition(0x5d, 4, 12);
      }
    } else if (i < grow && n.funds > n.low * 2) {
      this.mayPetition(0x5b, 1, 12);
    }
    // homes
    if (r < fall) {
      this.mayPetition(0x60, 4, 12);
    } else if (r < grow) {
      if (n.funds > n.low && !this.stillWanted(0x5f)) {
        this.mayPetition(0x5f, 2, 12);
      } else {
        this.mayPetition(0x5e, 1, 12);
      }
    }
  },

  // The Health, Education and Aura adviser's (0x1000eb8a).  `n` has the look's figures.
  healthPetitions(n) {
    const s = this.petitionSettings.advisers['advisor-demographics.ini'];
    const { pop } = n;
    // the hospitals' and the schools' staff on strike, or threatening to
    if (n.hospitalStrike) {
      this.petition(0x9c, PETITION_HELD, 6);
    } else if (n.hospitalUnrest) {
      this.petition(0x9b, PETITION_HELD, 6);
    }
    if (n.schoolStrike) {
      this.petition(0x9e, PETITION_HELD, 6);
    } else if (n.schoolUnrest) {
      this.petition(0x9d, PETITION_HELD, 6);
    }
    if (pop > 200) {
      let plenty = false;
      if (n.hospitals > 0 && n.hospitalGrade === 4) {
        if (!this.stillWanted(5)) {
          if (this.petitionRandom(100) < 2) {
            this.petition(5, PETITION_HELD, 40);
          }
          plenty = true;
        }
      }
      if (!plenty) {
        if (n.hospitals === 0) {
          if (pop > s.HOSPITAL_RATIO) {
            this.mayPetition(0xc, 10, 12);
          }
        } else if (n.hospitals > 1 && n.patients > n.beds && n.hospitalGrade < 3) {
          this.mayPetition(2, 5, 12);
        }
      }
    }
    if (pop > s.SCHOOL_POPULATION_MINIMUM) {
      if (n.schools === 0) {
        this.mayPetition(0x1d, 10, 12);
      }
      if (n.students > n.desks && n.schoolGrade !== 4 && n.schoolGrade !== 3) {
        this.mayPetition(0x19, 10, 12);
      }
      if (
        n.desks > n.students &&
        n.desks * 7 < n.students * 10 &&
        (n.schoolGrade === 4 || n.schoolGrade === 3)
      ) {
        this.mayPetition(6, 10, 120);
      }
    }
    // the city's aura, and how dreary it is
    if (pop > 500) {
      const { aura, dreary } = n;
      if (aura < s.CITY_AURA_LOW && dreary > s.HIGH_DREARY_RATING) {
        this.petition(0x3c, PETITION_HELD, 18);
      } else if (aura < s.CITY_AURA_LOW || (dreary > 70 && pop > s.CITY_AURA_DREARY_POPULATION)) {
        this.petition(0x39, PETITION_HELD, 24);
      } else if (aura > s.CITY_AURA_HIGH && dreary < s.LOW_DREARY_RATING) {
        if (!this.waiting(0x3b) && this.petitionRandom(100) < 4) {
          this.petition(0x3b, PETITION_TIMED, 24);
        }
      }
    }
    if (n.zoos === 0 && pop > s.ZOO_POPULATION_MINIMUM) {
      this.mayPetition(0x9a, 2, 60);
    }
    if (n.marinas === 0 && pop > s.MARINA_POPULATION_MINIMUM) {
      this.mayPetition(0x99, 2, 60);
    }
  },

  // The Public Safety adviser's (0x100145ef), from 100 people.
  safetyPetitions(n) {
    const s = this.petitionSettings.advisers['advisor-publicsafety.ini'];
    const { pop, crime } = n;
    if (pop < 100) {
      return;
    }
    if (n.policeStrike) {
      this.petition(0xa0, PETITION_HELD, 6);
    } else if (n.policeUnrest) {
      this.petition(0x9f, PETITION_HELD, 6);
    }
    if (n.fireStrike) {
      this.petition(0xa2, PETITION_HELD, 6);
    } else if (n.fireUnrest) {
      this.petition(0xcc, PETITION_HELD, 6);
    }
    const high = crime > s.HIGH_CRIME_LEVEL;
    if (high && pop > 50000) {
      this.mayPetition(0x22, 4, 48);
    }
    if (high && pop > 10000) {
      if (!n.curfew) {
        this.mayPetition(0x66, 2, 84);
      }
      if (!n.sports) {
        this.mayPetition(0x6f, 3, 84);
      }
      this.mayPetition(0x37, 4, 84);
    } else if (crime > s.MED_CRIME_LEVEL) {
      if (pop > 1000) {
        if (!n.sports) {
          this.mayPetition(0x6f, 2, 84);
        }
        this.mayPetition(0x37, 2, 84);
      }
    } else if (crime < s.MED_CRIME_LEVEL && pop > 100) {
      if (n.curfew) {
        this.mayPetition(0x67, 3, 84);
      }
      if (n.sports) {
        this.mayPetition(0x70, 2, 84);
      }
    }
    if (crime < s.MED_CRIME_LEVEL) {
      // the crime topics of before taken back: crime has fallen
      const fell = this.dropTopic('safety', 0xbc) || this.dropTopic('safety', 0xc5);
      if (fell && this.petitionRandom(100) < 40) {
        this.petition(0x38, PETITION_TIMED, 6);
      }
      if (pop > 10000) {
        if (n.policeCover > 98) {
          this.mayPetition(0x23, 5, 60);
        }
        if (n.policeFunding > 105) {
          this.mayPetition(0xd3, 5, 36);
        }
      }
    }
    if (n.policeStations > 0 && n.jails === 0 && pop > s.JAIL_MIN_POP) {
      this.petition(0xb, PETITION_HELD, 36);
    }
    if (n.fireStations === 0 && pop > s.FIRE_STATION_MIN_POP) {
      this.mayPetition(0x32, 3, 24);
    }
  },

  // The Environment adviser's (0x10011060), from 100 people.
  environmentPetitions(n) {
    const s = this.petitionSettings.advisers['advisor-environment.ini'];
    const { pop } = n;
    if (pop < 100) {
      return;
    }
    const offered = (law) => {
      const it = this.laws.get(law);
      return !!it && it.offered && !it.on;
    };
    if (n.air > n.part(s.AIR_POLLUTION_HIGH, 'air')) {
      for (const [law, number] of [
        ['cleanAir', 0x7b],
        ['smog', 0x86],
        ['leaves', 0x87],
        ['gas', 0xf2],
      ]) {
        if (offered(law)) {
          this.mayPetition(number, 1, 120);
        }
      }
    } else if (n.air < n.part(s.AIR_POLLUTION_MEDIUM, 'air') && this.enacted('cleanAir')) {
      this.mayPetition(0x7c, 1, 120);
    }
    if (n.water > n.part(s.WATER_POLLUTION_HIGH, 'water')) {
      if (offered('lawns')) {
        this.mayPetition(0xd4, 1, 120);
      }
      if (n.treatmentInvented && n.treatmentPlants === 0 && pop > 2500) {
        if ((!this.stillWanted(0x42) || !this.stillWanted(0x4c)) && this.petitionRandom(100) < 6) {
          this.petition(this.petitionRandom(2) ? 0x4c : 0x42, PETITION_HELD, 24);
        }
      }
    } else if (n.water > n.part(s.WATER_POLLUTION_MEDIUM, 'water') && pop > 2500) {
      this.mayPetition(0x41, 4, 36);
    }
    // garbage: room to spare after a long problem; what the city throws away beyond what it can
    // take care of
    if (n.garbageMonths > 6 && !n.garbageProblem && n.room * 7 > Math.trunc(n.made / 10)) {
      this.petition(0xe7, PETITION_HELD, 12);
    }
    if (n.recyclers > 0 && offered('presort') && n.made > n.room) {
      this.mayPetition(0x85, 1, 120);
    }
    if (n.made > n.room && n.recyclerInvented && n.recyclers === 0) {
      this.mayPetition(0xcf, 7, 36);
    }
  },
};
