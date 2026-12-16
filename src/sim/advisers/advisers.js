// SimCity 3000 Unlimited - the advisers' topics: what each of the seven advisers has to say about
// the city, and the headline each topic puts on the news ticker.  The rules are the game's own,
// read in SIMADV.DLL with the numbers of the advisers' settings files (Advisor-*.ini in SYS.PAK);
// docs/ui/ADVISER-TOPICS-NOTES.md says where each comes from and which figures are estimates.
//
// The topic list (SIMADV.DLL; each adviser keeps one, at +0x80 of its object):
//  - Filing a topic (0x1001db07): a topic already listed is kept and marked as heard again,
//    unless it is one that renews itself, which is taken back and filed afresh.  A new topic
//    first takes back any topic of the same slot (0x100016f8), then joins the list and puts its
//    headline on the ticker (0x10001466, 0x1000287e).
//  - The wrappers the rules file through give a topic its slot, its life (in looks), whether it
//    is kept when no longer heard, and whether it renews itself: see TOPIC below.
//  - The adviser's look ends with the topics' upkeep (0x1000273c), then every topic is marked as
//    not heard (0x1000270b): a plain topic not heard again at the next look is taken off the list
//    with its headline; a kept one (and an invention) loses its headline once its life is over and
//    stays; one that renews itself is taken off once its life is over.
//  - Reading a topic in the adviser's window (0x10001ceb, 0x10001817) takes its headline off the
//    ticker, except for a plain topic of no life; a plain topic of some life read puts its
//    headline back once its life has passed again (0x1000299b).
//
// The look: each adviser is one of the simulator's agents (citysim.ini [AgentTypes]) and looks
// once a month: the month's message sets its flag (0x100094dd), the next turn runs the look (its
// routine at vtable +0x48: gather the figures, the rules, the extras, the upkeep).  The game's
// own saved cities agree (London's solar topic of 1990 is 17 looks old on May 20 1991).  As a
// city starts every adviser runs its figures and rules once, without the upkeep (0x1001d3e4).
import { ADVISER_ORDER, packTopicNames, readTopicNames } from '../../city/adviser-lists.js';
import { INCINERATOR, WASTE_TO_ENERGY } from '../utilities/garbage.js';
import { IN_USE, LANDFILL_ZONE, TILE_MOST } from '../utilities/landfill.js';
import { AIR_ZONE, SEA_ZONE } from '../transport/ports.js';
import { NUCLEAR } from '../utilities/radiation.js';
import { mulberry } from '../random.js';
import { ABANDONED, BUILDING, OCCUPIED, kindOfZone } from '../rules.js';
import { forFam } from '../tuning.js';
import { PUMP, pollutionSums } from '../environment/water-pollution.js';

// The advisers, in the order the simulator makes them (SIMCITY.DLL 0x10006480), which is the
// order of their looks and of their lists in a saved city (city/adviser-lists.js).
export const ADVISER_KEYS = ADVISER_ORDER;

// Kinds of building the rules count (the family numbers the game passes to its counts).
// The kinds of industrial building (the game counts its group 8000 for the City Planner's
// petitions: taken as every industrial building lived in).
export const INDUSTRY_KINDS = new Set([8100, 8300, 8500, 8700, 8900, 9100]);

export const RAIL_STATION = 12230;

export const KIND = {
  hospital: 13310,
  school: 13010,
  college: 13873,
  stadium: 14600,
  busStop: 12210,
  subwayStations: [12360, 12361],
  farm: 9300,
  // the first of each kind of commercial and industrial building (Planner 0x100094e7): clean
  // industry, and the two kinds of commerce
  cleanIndustry: [9100, 8900, 8700],
  commerceA: [6100, 5700],
  commerceB: [6700, 6300],
};

// The settings files' figures the rules read, with the game's own where a file has none.
const SETTINGS = {
  'advisor-budget.ini': {
    TaxGrowthThreshold: 500,
    TaxDeclineThreshold: -1000,
    TREASURY_LOW: 1500,
    LOSE_GAME_LEVEL: 100000,
  },
  'advisor-cityplanner.ini': {
    SMALL_SIZE_CITY: 20000,
    MEDIUM_SIZE_CITY: 80000,
    NON_DEV_SENSITIVITY: 30,
    LOW_LAND_VALUE: 30,
    LOW_AIR_POLLUTION_FARMS: 33,
    LOW_WATER_POLLUTION_FARMS: 33,
    COMMERCIAL_CAP_PROBLEM: 75,
    INDUSTRIAL_CAP_PROBLEM: 75,
    RESPONSIVENESS_IN_MONTHS: 12,
  },
  'advisor-demographics.ini': {
    HEALTH_FUNDING_HIGH: 100,
    EDUCATION_FUNDING_HIGH: 105,
    EDUCATION_FUNDING_MEDIUM: 85,
    LOW_LIFE_EXPECTANCY: 60,
    HIGH_LIFE_EXPECTANCY: 80,
    LOW_EQ_CUTOFF: 75,
    AVERAGE_EQ_CUTOFF: 100,
    HIGH_EQ_CUTOFF: 120,
    LE_AND_EQ_POPULATION_MINIMUM: 50000,
    RESIDENTIAL_GROWTH_CAP: 15000,
    STADIUM_GROWTH_CUTOFF: 150000,
    SCHOOL_POPULATION_MINIMUM: 3000,
    HOSPITAL_POPULATION_MINIMUM: 6000,
    LIBRARY_POPULATION_MINIMUM: 15000,
    MUSEUM_POPULATION_MINIMUM: 40000,
    HIGH_DREARY_RATING: 75,
  },
  'advisor-publicsafety.ini': {
    POLICE_FUNDING_HIGH: 101,
    POLICE_FUNDING_MEDIUM: 75,
    FIRE_FUNDING_HIGH: 100,
    FIRE_FUNDING_MEDIUM: 75,
    FIRE_COVERAGE_CUTOFF: 30,
    FIRE_STATION_MIN_POP: 4000,
    HIGH_CRIME_LEVEL: 40,
    MED_CRIME_LEVEL: 20,
  },
  'advisor-transportation.ini': {
    ROAD_FUNDING_HIGH: 110,
    ROAD_FUNDING_MEDIUM: 90,
    ROAD_FUNDING_LOW: 75,
    RAIL_FUNDING_HIGH: 110,
    RAIL_FUNDING_MEDIUM: 90,
    ROAD_DAMAGE: 15,
    HIGH_ROAD_TRAFFIC: 85,
    MED_ROAD_TRAFFIC: 45,
    MED_RAIL_USAGE: 70,
  },
  'advisor-utilities.ini': {
    POWER_CONSUMPTION_CRITICAL: 95,
    POWER_CONSUMPTION_HIGH: 85,
    POWER_CONSUMPTION_MEDIUM: 40,
    WATER_CONSUMPTION_CRITICAL: 95,
    WATER_CONSUMPTION_MEDIUM: 40,
  },
  'advisor-environment.ini': {
    WATER_POLLUTION_HIGH: 9,
    WATER_POLLUTION_MEDIUM: 4,
    AIR_POLLUTION_HIGH: 24,
    AIR_POLLUTION_MEDIUM: 12,
  },
};

// Figures written into the code rather than the files.
// - ROAD_DAMAGE is a percentage (the loader multiplies it by 0.01, 0x10030f1c), and "no damage"
//   is under 0.01 of the roads (0x10030f24); "can't get to work" is over 0.2 of the trips failing
//   (0x10030f20).
export const DAMAGE_NONE = 0.01;
export const FAILED_TRIPS = 0.2;
// - Unrest past this (the figure the game keeps, over 100) has the workers threaten to strike.
// - The Safety adviser looks at jails and cover only from 1,000 people (0x1001445d).
export const SAFETY_LOOK_POP = 1000;
// - The disaster layer's likelihood (of a toxic cloud, of space junk) over which the Safety
//   adviser warns of it (0x10030cf4).
export const SAFETY_RISK = 0.8;
// - The Environment adviser says nothing under 100 people (0x10010b87).
export const ENVIRONMENT_LOOK_POP = 100;
// - The Budget adviser calls the cash reserves excess only over 10,000 people, and "no cash on
//   hand" (rather than "broke") from 50,000 (0x100052ca, 0x100053a0).
export const RESERVES_POP = 10000;
export const NO_CASH_POP = 50000;
// - Garbage: months the problem must last before the Environment adviser speaks of a deal, and
//   the years that word the problem (0x10010b87 on).
export const GARBAGE_MONTHS = 6;
// - The life each adviser gives what it announces as invented, in looks: the Utilities and
//   Environment advisers 24 (0x1001a568, 0x10011044), the Transportation adviser 120.
export const INVENTION_LIFE = { utilities: 24, environment: 24, transportation: 120 };

// The wrappers the rules file through (SIMADV.DLL): a topic's slot is given at each call; these
// give the rest.
//   plain   0x1001dabb (msg, slot), 0x1001daa8 (msg): life 0, not kept, not renewed
//   lasting 0x1001dad1 (msg, slot, life): a plain topic with a life
//   renewing 0x1001da74 (msg, slot, life): kept, renewed at each filing
//   kept    0x1001da5a (msg, slot, life): kept, not renewed
//   invention 0x1001da8e (msg, slot, life): kept, renewed, an invention
export const TOPIC = {
  plain: { keep: false, renew: false, invention: false },
  lasting: { keep: false, renew: false, invention: false },
  renewing: { keep: true, renew: true, invention: false },
  kept: { keep: true, renew: false, invention: false },
  invention: { keep: true, renew: true, invention: true },
};

// The adviser who announces each kind of invention (inventions.js: item.adviser).
const INVENTION_ADVISERS = new Set(Object.keys(INVENTION_LIFE));

// The settings: { file: { key: number } }, each file's own figures where it has them.
function readAdviserSettings(assets) {
  const out = {};
  for (const [file, defaults] of Object.entries(SETTINGS)) {
    const lines = (assets && assets.ini && assets.ini.get(file)) || [];
    const read = { ...defaults };
    for (const line of lines) {
      const match = line.match(/^\s*([A-Za-z_]+)\s*=\s*(-?\d+)/);
      if (match && match[1] in read) {
        read[match[1]] = parseInt(match[2], 10);
      }
    }
    out[file] = read;
  }
  return out;
}

// Methods of Sim (see ./sim.js).
export const advising = {
  // Sets up the advisers: their lists of topics as the city's file has them (the game's load,
  // 0x10002bfe: a topic already read is left out, every other joins its list again and its
  // headline goes on the ticker afresh), the planner's months of demand, and the chance behind the
  // rules that pick one of two topics.  `welcome` files the welcome of the advisers who greet a
  // new city, where the file has no lists.
  startAdvisers(seed, welcome = false) {
    this.adviceSettings = readAdviserSettings(this.editor.assets);
    this.topics = {};
    for (const who of ADVISER_KEYS) {
      this.topics[who] = [];
    }
    this.adviceRnd = mulberry((seed ^ 0x2ad71ce5) >>> 0);
    this.adviceNews = { posted: [], gone: [] };
    // the demand of the months before (City Planner 0x100094e7: the last eleven, with this
    // month's they make a year's average)
    this.demandMonths = { r: [], c: [], i: [] };
    this.garbageMonths = 0;
    const saved = this.city.adviserLists;
    let kept = 0;
    for (const who of ADVISER_KEYS) {
      for (const topic of (saved && saved[who] && saved[who].topics) || []) {
        if (topic.read) {
          continue;
        }
        // as a topic is added (0x10001466): one of no slot is not added twice, one with a slot
        // takes the place of the topic in it
        const list = this.topics[who];
        if (!topic.slot && list.some((one) => one.advice === topic.advice)) {
          continue;
        }
        const same = topic.slot ? list.findIndex((one) => one.slot === topic.slot) : -1;
        if (same >= 0) {
          this.takeTopic(who, same);
        }
        list.push({
          advice: topic.advice,
          slot: topic.slot,
          life: topic.life,
          age: topic.age,
          keep: topic.keep,
          renew: topic.renew,
          invention: topic.invention,
          heard: topic.heard,
          read: false,
          on: true,
          names: topic.names,
        });
        this.adviceNews.posted.push({ adviser: who, advice: topic.advice });
        kept++;
      }
    }
    if (welcome && !kept) {
      // the Utilities, City Planner, Transportation and Budget advisers greet a city just started
      // (0x1001874f, 0x100075d6, 0x10015d7d, 0x10004416, when the city's state is 4 or 7)
      this.fileTopic('utilities', 0x10e);
      this.fileTopic('planner', 0x10f);
      this.fileTopic('transportation', 0x118);
      this.fileTopic('finance', 0x128);
    }
  },
  // The advisers' lists for the city's file (city/adviser-lists.js): every topic, read or not, as
  // the game writes them.  The handle of a headline is the ticker's own number in the game; here
  // a count, 0 for a topic with no headline on the ticker.
  topicsToSave() {
    const out = {};
    let handle = 0;
    for (const who of ADVISER_KEYS) {
      out[who] = this.topics[who].map((topic) => ({
        advice: topic.advice,
        handle: topic.on ? ++handle : 0,
        slot: topic.slot,
        invention: topic.invention,
        spare: 0,
        life: topic.life,
        age: topic.age,
        read: topic.read,
        keep: topic.keep,
        renew: topic.renew,
        heard: topic.heard,
        names: topic.names || null,
      }));
    }
    return out;
  },

  // ----- the list -----
  // Files a topic (SIMADV.DLL 0x1001db07).  Returns whether it was filed afresh.
  fileTopic(who, advice, slot = 0, life = 0, how = TOPIC.plain) {
    const list = this.topics[who];
    const at = list.findIndex((topic) => topic.advice === advice);
    if (at >= 0) {
      if (!list[at].renew) {
        list[at].heard = true;
        return false;
      }
      this.takeTopic(who, at);
    }
    if (slot) {
      const same = list.findIndex((topic) => topic.slot === slot);
      if (same >= 0) {
        this.takeTopic(who, same);
      }
    }
    list.push({
      advice,
      slot,
      life,
      age: 0,
      keep: how.keep,
      renew: how.renew,
      invention: how.invention,
      heard: true,
      read: false,
      on: true,
    });
    this.adviceNews.posted.push({ adviser: who, advice });
    return true;
  },
  // Puts a neighbour (its place in the city's list) into a listed topic's words as %NEIGHBOR%, and
  // words its headline again (0x1001db9f, then 0x1000299b: the game takes the headline off the
  // ticker and puts it on again with the name, at every look that files the topic).
  nameTopicNeighbour(who, advice, neighbour) {
    const topic = this.topics[who].find((one) => one.advice === advice);
    if (!topic) {
      return;
    }
    topic.names = packTopicNames([{ kind: 4, name: '%NEIGHBOR%', first: neighbour }]);
    const news = this.adviceNews;
    const waiting = (item) => item.adviser === who && item.advice === advice;
    if (!news.posted.some(waiting)) {
      if (topic.on) {
        news.gone.push({ adviser: who, advice });
      }
      news.posted.push({ adviser: who, advice });
    }
    topic.on = true;
  },
  // The name of the neighbour a listed topic's words name (a %NEIGHBOR% of kind 4 that it keeps),
  // or '' for none.
  topicNeighbour(who, advice) {
    const topic = ((this.topics && this.topics[who]) || []).find((one) => one.advice === advice);
    const named = topic ? readTopicNames(topic.names).find((name) => name.kind === 4) : null;
    const list = this.city.neighbors ? this.city.neighbors.list : [];
    const there = named ? list[named.first] : null;
    return (there && there.name) || '';
  },
  // Takes the topic at a place in an adviser's list off it, and its headline off the ticker.
  takeTopic(who, at) {
    const [topic] = this.topics[who].splice(at, 1);
    if (topic.on) {
      // a headline not yet handed to the ticker is not handed to it at all
      const news = this.adviceNews;
      news.posted = news.posted.filter(
        (item) => item.adviser !== who || item.advice !== topic.advice,
      );
      news.gone.push({ adviser: who, advice: topic.advice });
    }
  },
  // Takes a topic back.  Returns whether it was listed.  (The game asks whether it is listed,
  // 0x1001da36, and files the next topic in the same slot, which takes it back the same way; or the
  // look's upkeep does, a plain topic not heard again: 0x10010c5d, 0x1001a222, 0x1001a344, 0x10014872.)
  dropTopic(who, advice) {
    const at = this.topics[who].findIndex((topic) => topic.advice === advice);
    if (at < 0) {
      return false;
    }
    this.takeTopic(who, at);
    return true;
  },
  // Whether a topic is listed (0x1001da36, 0x1000158c).  It does nothing to the topic.
  hasTopic(who, advice) {
    return this.topics[who].some((topic) => topic.advice === advice);
  },
  // Whether a topic is listed, and it heard again (0x1001da48, 0x100015e1): a listed topic is kept
  // by this look as fileTopic keeps it, a renewing one is taken back instead (and false).  The
  // looks that file one of two topics at random ask this first, so the one chosen stays chosen.
  touchTopic(who, advice) {
    const list = this.topics[who];
    const at = list.findIndex((topic) => topic.advice === advice);
    if (at < 0) {
      return false;
    }
    if (list[at].renew) {
      this.takeTopic(who, at);
      return false;
    }
    list[at].heard = true;
    return true;
  },
  // Takes a topic's headline off the ticker, keeping the topic.
  quietTopic(who, topic) {
    if (topic.on) {
      topic.on = false;
      this.adviceNews.gone.push({ adviser: who, advice: topic.advice });
    }
  },
  // The end of an adviser's look (0x1000273c, then 0x1000270b).
  topicUpkeep(who) {
    const list = this.topics[who];
    for (let at = list.length - 1; at >= 0; at--) {
      const topic = list[at];
      if (topic.invention || topic.keep) {
        if (topic.age >= topic.life) {
          topic.read = true;
          this.quietTopic(who, topic);
        } else {
          topic.age++;
        }
      } else if (topic.renew) {
        if (topic.age >= topic.life) {
          this.takeTopic(who, at);
        } else {
          topic.age++;
        }
      } else if (topic.heard) {
        if (topic.read && ++topic.age >= topic.life) {
          topic.age = 0;
          topic.read = false;
          topic.on = true;
          this.adviceNews.posted.push({ adviser: who, advice: topic.advice });
        }
      } else {
        this.takeTopic(who, at);
      }
    }
    for (const topic of list) {
      topic.heard = false;
    }
  },
  // The player reads a topic in the adviser's window (0x10001ceb, 0x10001817).  Returns what it
  // did to the ticker: { posted, gone }.
  readTopic(who, advice) {
    const topic = (this.topics[who] || []).find((one) => one.advice === advice);
    if (topic && (topic.life || topic.keep || topic.renew)) {
      topic.read = true;
      this.quietTopic(who, topic);
    }
    return this.takeAdviceNews();
  },
  // What the topics did to the ticker since last asked: { posted, gone }, each [{ adviser,
  // advice }].
  takeAdviceNews() {
    const news = this.adviceNews;
    this.adviceNews = { posted: [], gone: [] };
    return news;
  },
  // An adviser's topics, in the order they were filed: [{ advice, read, on }].
  adviserTopics(who) {
    return (this.topics[who] || []).map(({ advice, read, on }) => ({ advice, read, on }));
  },

  // ----- the look -----
  // Every adviser's look of the month.  `invented` is what the advisers made available this
  // month (inventions.js), `plants` the power plants that exploded (radiation.js).  Returns {
  // posted, gone }.
  adviserMonth(invented = [], plants = []) {
    const figures = this.adviserRules();
    // the extras: what was invented (each adviser's own routine, filing 0x1001da8e), and the
    // plants that blew up (the Safety adviser's notice for the nuclear plant 0x2f53 at
    // 0x10014aa3, the Utilities adviser's for any other at 0x1001c5f5)
    for (const item of invented) {
      if (item.advice && INVENTION_ADVISERS.has(item.adviser)) {
        this.fileTopic(item.adviser, item.advice, 0, INVENTION_LIFE[item.adviser], TOPIC.invention);
      }
    }
    for (const plant of plants) {
      if (plant.fam === NUCLEAR || (plant.building && plant.building.fam === NUCLEAR)) {
        this.fileTopic('safety', 0x11d, 0, 8, TOPIC.renewing);
      } else {
        this.fileTopic('utilities', 0xb, 0, 8, TOPIC.renewing);
      }
    }
    this.transportBuilt(figures);
    for (const who of ADVISER_KEYS) {
      this.topicUpkeep(who);
    }
    // each adviser's petitions, after the upkeep (petitioners.js)
    if (this.adviserPetitions) {
      this.adviserPetitions(this.petitionNotes || {});
    }
    // and last what the force cheats told each to say (cheats.js)
    if (this.forcedAdvice) {
      this.forcedAdvice();
    }
    return this.takeAdviceNews();
  },

  // Every adviser's figures and rules, without the upkeep: the first part of a look, and all the
  // game runs as a city starts (each adviser's 0x1001d3e4, called by the simulator's start,
  // SIMCITY.DLL 0x10006d95).
  adviserRules() {
    const figures = this.adviceFigures();
    // what each adviser saw, for their petitions at the end of the month's look
    this.petitionNotes = {};
    this.utilitiesLook(figures);
    this.healthLook(figures);
    this.safetyLook(figures);
    this.environmentLook(figures);
    this.plannerLook(figures);
    this.transportLook(figures);
    this.financeLook(figures);
    return figures;
  },
  // The advisers as the city starts: their rules once, so that what they have to say is on the
  // ticker before the first month is out.  Returns nothing; takeAdviceNews has the headlines.
  adviserStart() {
    this.adviserRules();
  },

  // The figures the advisers share, gathered once a look.
  adviceFigures() {
    const { city, N } = this;
    const fams = new Map();
    const standing = new Map();
    const count = (fam) => fams.get(fam) || 0;
    const plants = { all: 0, old: 0, oldNuclear: 0 };
    const pumps = { all: 0, old: 0 };
    const burners = { all: 0, old: 0 };
    const power = { buildings: 0, dark: 0, wanted: 0 };
    const water = { buildings: 0, dry: 0 };
    for (const building of city.buildings) {
      const state = building.st & 255;
      if (state === OCCUPIED || state === ABANDONED || state === BUILDING) {
        standing.set(building.fam, (standing.get(building.fam) || 0) + 1);
        // the water layer marks every building that wants water where it stands, lived in or
        // not, and counts the marks its water did not reach (SIMUTIL.DLL 0x1000dff3, 0x1000eea5)
        if (forFam(this.tuning.water.use, building.fam) > 0) {
          water.buildings++;
          if (!this.wet(building)) {
            water.dry++;
          }
        }
      }
      if (state !== OCCUPIED) {
        continue;
      }
      fams.set(building.fam, (fams.get(building.fam) || 0) + 1);
      const old = this.vigour(building) < 1;
      if (this.tuning.power.has(building.fam)) {
        plants.all++;
        if (old) {
          plants.old++;
          if (building.fam === NUCLEAR) {
            plants.oldNuclear++;
          }
        }
      }
      if (building.fam === PUMP) {
        pumps.all++;
        pumps.old += old ? 1 : 0;
      }
      if (building.fam === INCINERATOR || building.fam === WASTE_TO_ENERGY) {
        burners.all++;
        burners.old += old ? 1 : 0;
      }
      const uses = this.use.get(building.id) || 0;
      if (uses > 0) {
        power.buildings++;
        power.wanted += uses;
        if (!this.lit(building)) {
          power.dark++;
        }
      }
    }
    const saving = Math.max(0, 1 - this.lawTotal(this.ordSettings.power) / 100);
    power.wanted = Math.round(power.wanted * saving);
    // the zones: tiles of each zone, empty zoned tiles by what keeps them empty, abandoned
    // buildings by why they were left (the zone layer's counts, vt+0x48 and vt+0x50)
    // The game gives a tile its code when a zone's developer comes to it, so a city that has not
    // seen a month yet (a new one, a starter town) has none.
    const zones = new Map();
    const why = new Map();
    const visited = this.valvesRun;
    const note = (zone, code, n = 1) => {
      const key = zone * 256 + code;
      if (visited) {
        why.set(key, (why.get(key) || 0) + n);
      }
    };
    // and the tiles the landfill has in use (the eco layer's count, SIMECO.DLL 0x1000944d)
    let heaped = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (city.garbageWord(x, y) & IN_USE) {
          heaped++;
        }
        const zone = city.zoneAt(x, y);
        if (!zone) {
          continue;
        }
        zones.set(zone, (zones.get(zone) || 0) + 1);
        const k = y * N + x;
        const building = this.buildingOn(k);
        if (building) {
          if (
            (building.st & 255) === ABANDONED &&
            building.why &&
            building.x === x &&
            building.y === y
          ) {
            note(zone, building.why, (building.w || 1) * (building.d || 1));
          }
          continue;
        }
        if (this.editor.pieceIndex[k]) {
          continue;
        }
        note(zone, this.emptyTileWhy(zone, x, y, k));
      }
    }
    const traffic = this.trafficReport();
    const roads = this.roadTiles();
    const neighbours = city.neighbors ? city.neighbors.list : [];
    const linked = (kind) => neighbours.filter((there) => (there.counts[kind] || 0) > 0).length;
    const report = this.report();
    const pop = this.population();
    return {
      pop,
      count,
      standing: (fam) => standing.get(fam) || 0,
      plants,
      pumps,
      burners,
      power,
      water,
      zones: (zone) => zones.get(zone) || 0,
      why: (zone, code) => why.get(zone * 256 + code) || 0,
      heaped,
      traffic,
      roads,
      report,
      folk: this.people(),
      neighbours: neighbours.filter((there) => there.land).length,
      linked,
      foulness: this.cityPollution(),
    };
  },

  // What keeps an empty zoned tile empty, as the zone layer's UpdateCell writes it (SIMRCI.DLL
  // 0x10004784 for the airport): 10 radiation, 15 no power, 16 no road near, 14 no water (a port
  // tile), 12 (homes, shops, industry) land worth more than the zone builds for, 9 nothing.
  emptyTileWhy(zone, x, y, k) {
    if (this.radioactive(x, y)) {
      return 0xa;
    }
    const port = zone === AIR_ZONE || zone === SEA_ZONE || zone === LANDFILL_ZONE;
    if (port && this.watered[k] !== 1 && zone !== LANDFILL_ZONE) {
      return 0xe;
    }
    const kind = kindOfZone(zone);
    const reach = kind ? this.developerReach(kind) : 6;
    if (this.roadDist[k] > reach) {
      return 0x10;
    }
    if (!this.powered[k] && zone !== LANDFILL_ZONE) {
      return 0xf;
    }
    if (kind) {
      const dev = this.developerOf(zone);
      if (dev && this.landValue(kind, x, y) > dev.hi) {
        return 0xc;
      }
    }
    return 9;
  },

  // The pollution layer's three averages (SIMECO.DLL 0x10007a9e, worked out at each month's end from
  // the sums its daily sweep 0x100089d0 keeps): what the squares of 2 x 2 tiles make in a month (the
  // air before it is quartered, the water after the treatment plants), and the garbage lying on the
  // map, each over four for every square that has something making air or water or litter lying on
  // it (0x10008a17).  Clean land does not thin the averages.  The advisers read the first two, the
  // Graphs' pollution figure the same two (0x10007ddb) and a scenario's Get Pollution Value all
  // three (its kinds 0, 1 and 2: the layer's slots +0x78, +0x7c and +0x80; the third kept in 16
  // bits).  { air, water, garbage }, whole numbers.
  cityPollution() {
    const { city, N } = this;
    const half = N >> 1;
    const flora = (x, y) => city.floraAt(x, y);
    const parents = this.auraSettings.parents;
    const airs = pollutionSums(N, city.buildings, flora, this.tuning.air, parents);
    const waters = pollutionSums(N, city.buildings, flora, this.tuning.foul, parents);
    const laws = this.airLaws();
    const flags = this.network().flags;
    let counted = 0;
    let air = 0;
    let garbage = 0;
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        const k = sy * half + sx;
        air += this.squareAir(sx, sy, airs[k], laws, flags);
        let dirty = airs[k] > 0 || waters[k] > 0;
        for (let t = 0; t < 4; t++) {
          const lying = city.garbageWord(sx * 2 + (t & 1), sy * 2 + (t >> 1)) & TILE_MOST;
          garbage += lying;
          dirty = dirty || lying > 0;
        }
        if (dirty) {
          counted += 4;
        }
      }
    }
    if (!counted) {
      return { air: 0, water: 0, garbage: 0 };
    }
    const foul = this.foul;
    return {
      air: Math.trunc(air / counted),
      water: Math.trunc(Math.max(0, foul.made - foul.cleaned) / counted),
      garbage: Math.trunc(garbage / counted) & 0xffff,
    };
  },

  // Whether a department's workers threaten to strike: an estimate of the unrest the game keeps
  // (the advisers read it over 100 and speak over 15), taken as the department paid under the
  // funding its workers accept, with somewhere for them to work.
  strikeThreat(dept, buildings) {
    return buildings > 0 && this.funding[dept] < (this.serviceSettings.floor[dept] || 0);
  },
};
