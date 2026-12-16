// The seven advisers' looks at the city (SIMADV.DLL): each gathers its figures and runs its rules,
// filing its topics (sim/advisers/advisers.js keeps the lists and the month's look).  Methods of
// Sim, as sim/advisers/advisers.js; docs/ui/ADVISER-TOPICS-NOTES.md says where each rule comes
// from. city starts every adviser runs its figures and rules once, without the upkeep (0x1001d3e4).
import {
  BUY_POWER,
  BUY_WATER,
  EXPORT_GARBAGE,
  IMPORT_GARBAGE,
  SELL_POWER,
  SELL_WATER,
} from '../../city/neighbors.js';
import { RECYCLER, WASTE_TO_ENERGY } from '../utilities/garbage.js';
import { LANDFILL_ZONE } from '../utilities/landfill.js';
import { FIRE_STATION, JAIL, POLICE_STATION } from '../services/police.js';
import { AIR_ZONE, AIRPORT, SEA_ZONE, SEAPORT } from '../transport/ports.js';
import { MARINA, ZOO } from '../growth/parks.js';
import { TOXIC_KIND } from './petitioners.js';
import { CASINO_KIND } from '../city-hall/rewards.js';
import { ABANDONED, BUILDING, OCCUPIED, RCI } from '../rules.js';
import { DESALINATION, TREATMENT } from '../environment/water-pollution.js';
import {
  DAMAGE_NONE,
  ENVIRONMENT_LOOK_POP,
  FAILED_TRIPS,
  GARBAGE_MONTHS,
  INDUSTRY_KINDS,
  KIND,
  NO_CASH_POP,
  RAIL_STATION,
  RESERVES_POP,
  SAFETY_LOOK_POP,
  SAFETY_RISK,
  TOPIC,
} from './advisers.js';

// Methods of Sim (see ./sim.js).
export const adviserLooks = {
  // ----- Budget (SIMADV.DLL gather 0x10004e80, rules 0x10005052) -----
  financeLook(f) {
    const s = this.adviceSettings['advisor-budget.ini'];
    const who = 'finance';
    // the taxes: what each rate does to its demand (the valve's tax term, demand.js taxOf) against
    // the file's thresholds
    const slots = { r: [0x82a493a5, 0x38], c: [0x42a493c2, 0x3c], i: [0x2a493dd, 0x40] };
    for (const kind of RCI) {
      const [slot, low] = slots[kind];
      const rate = this.taxRates[kind];
      // the game's table is in ten-thousandths of the valve's range (taxOf gives the share)
      const effect = this.taxOf(kind) * 10000;
      const advice =
        effect < s.TaxDeclineThreshold && rate >= 2
          ? low + 2
          : effect < s.TaxGrowthThreshold && rate >= 1
            ? low + 1
            : low;
      this.fileTopic(who, advice, slot);
    }
    // the year's books at today's rates
    const books = this.budget();
    const income = Math.max(0, books.estimate ? incomeOf(books.estimate) : 0);
    const spent = Math.max(0, books.estimate ? expenseOf(books.estimate) : 0);
    const funds = this.city.funds === null ? 0 : this.city.funds;
    const low = s.TREASURY_LOW;
    if (income > Math.trunc((spent * 110) / 100)) {
      if (funds > low * 4) {
        this.fileTopic(who, 0x44, 0xc2ebe5e9);
      }
    } else if (income < Math.trunc((spent * 98) / 100)) {
      this.fileTopic(who, funds > Math.trunc((spent - income) / 2) + low ? 0x45 : 0xd0, 0xc2ebe5e9);
    } else if (funds > low && funds < low * 3) {
      this.fileTopic(who, 0x10d, 0xc2ebe5e9);
    }
    // the treasury
    const lose = s.LOSE_GAME_LEVEL;
    if (funds > low * 2 + spent * 5 && f.pop > RESERVES_POP) {
      this.fileTopic(who, 0x47, 0xc2ebe7f2);
    } else if (funds < low && funds > 0) {
      this.fileTopic(who, 0x49, 0xc2ebe7f2);
    } else if (funds < 0) {
      // at 0xce the game throws the mayor out: SIMADV.DLL 0x10005365 calls 0x10004e4d, which posts
      // the "YOU'RE FIRED!" window (SIMUI.DLL 0x10004077); step() reports it (year-end.js)
      const advice =
        funds <= -lose
          ? 0xce
          : funds < Math.trunc(-lose / 10) * 8
            ? 0xcd
            : f.pop > NO_CASH_POP
              ? 0x4a
              : 0x125;
      this.fileTopic(who, advice, 0xc2ebe7f2);
      if (advice === 0xce) {
        this.fired = true;
      }
    }
    // short of money with no way to sell garbage: a connection, or a seaport by the sea
    if (
      funds < low &&
      !this.dealOf(IMPORT_GARBAGE) &&
      !this.linkTiles('road').length &&
      !f.count(SEAPORT)
    ) {
      this.fileTopic(who, f.neighbours >= 4 ? 3 : 4, 0x31c8d5d);
    }
    // what the Budget adviser's petitioners read (its extras, 0x10005940)
    const toxic = this.rewards && this.rewards.get(TOXIC_KIND);
    this.petitionNotes.finance = {
      pop: f.pop,
      funds,
      low,
      effect: Object.fromEntries(RCI.map((kind) => [kind, this.taxOf(kind) * 10000])),
      industryDemand: this.valves ? this.valves.i.value : 0,
      toxicOffered: !!toxic && toxic.unlocked && !toxic.built,
      toxicBuilt: f.count(TOXIC_KIND) > 0,
      casinoBuilt: f.count(CASINO_KIND) > 0,
    };
  },

  // ----- City Planner (gather 0x100094e7, rules 0x10009ea8) -----
  plannerLook(f) {
    const s = this.adviceSettings['advisor-cityplanner.ini'];
    const who = 'planner';
    const few = s.NON_DEV_SENSITIVITY;
    const zoned = {
      r: f.zones(1) + f.zones(2) + f.zones(3),
      c: f.zones(5) + f.zones(6) + f.zones(7),
      i: f.zones(9) + f.zones(10) + f.zones(11),
    };
    const zonesOf = { r: [1, 2, 3], c: [5, 6, 7], i: [9, 10, 11] };
    const why = (kind, code) => zonesOf[kind].reduce((sum, zone) => sum + f.why(zone, code), 0);
    // demand now and its average over RESPONSIVENESS_IN_MONTHS months with this one
    const demand = {};
    const average = {};
    for (const kind of RCI) {
      demand[kind] = this.valves[kind].value;
      const months = this.demandMonths[kind];
      const keep = Math.max(0, s.RESPONSIVENESS_IN_MONTHS - 1);
      average[kind] = Math.trunc(
        (demand[kind] + months.reduce((a, b) => a + b, 0)) /
          Math.max(1, s.RESPONSIVENESS_IN_MONTHS),
      );
      months.push(demand[kind]);
      while (months.length > keep) {
        months.shift();
      }
    }
    // the caps on commerce and industry (the valves' caps, demand.js) and the connections
    const neighbours = f.neighbours;
    const byRoad = f.linked('road') + f.linked('highway');
    const byRail = f.linked('rail');
    const bySea = neighbours !== 4;
    const airports = f.count(AIRPORT);
    const seaports = f.count(SEAPORT);
    // The game also asks for two flags here (+0x1a4, +0x1a5, 0x100095b3) and files nothing where
    // they are not set.  It asks the wrong thing for them: the simulator's getter it uses
    // (SIMCITY.DLL 0x10002c0c) hands the City Planner back to itself, and the answer is the low
    // byte of where the Planner sits in memory (0x10006c6d), which is next to never nothing.  So
    // the flags are taken as set.
    if (this.valves.c.cap > s.COMMERCIAL_CAP_PROBLEM) {
      if (airports === 0) {
        this.fileTopic(who, 0x83, 0xe2a4935d);
      } else {
        this.fileTopic(who, byRoad === neighbours ? 0x2b : 0x84, 0xe2a4935d);
      }
    }
    if (this.valves.i.cap > s.INDUSTRIAL_CAP_PROBLEM) {
      if (neighbours > 0 && bySea && byRail === 0 && seaports === 0) {
        this.fileTopic(who, 0x82, 0xa2a4933d);
      } else if (neighbours > byRail) {
        this.fileTopic(who, 0xe5, 0xa2a4933d);
      } else if (bySea && seaports > 0) {
        this.fileTopic(who, 0x86, 0xa2a4933d);
      }
    }
    const pop = f.pop;
    if (pop < s.SMALL_SIZE_CITY) {
      if (zoned.r > few && demand.r < 0 && average.r < 0 && (zoned.c < few || zoned.i < few)) {
        this.fileTopic(who, 0xbf);
      }
      if (
        ((zoned.c > few && average.c < 0) || (zoned.i > few && average.i < 0)) &&
        demand.r > 0 &&
        zoned.r < few
      ) {
        this.fileTopic(who, 0xd7);
      }
      if (zoned.r < few && demand.r > 0 && (why('c', 3) > few || why('i', 3) > few)) {
        this.fileTopic(who, 0xc9);
      }
      if (why('r', 3) > few && demand.r < 0 && (zoned.c < few || zoned.i < few)) {
        this.fileTopic(who, 0xe4);
      }
      // the game keeps only the low byte of each average here (0x10009bd9, 0x10009bea), so a
      // dirty city can pass for a clean one: kept as it is
      if (
        (f.foulness.air & 0xff) < s.LOW_AIR_POLLUTION_FARMS &&
        (f.foulness.water & 0xff) < s.LOW_WATER_POLLUTION_FARMS &&
        f.count(KIND.farm) < few
      ) {
        this.fileTopic(who, 0xde);
      }
    } else if (pop < s.MEDIUM_SIZE_CITY) {
      const stuck = (kind) => why(kind, 0x10) + why(kind, 0xf) + why(kind, 0xe);
      if (RCI.some((kind) => zoned[kind] > few && demand[kind] > 0 && stuck(kind) > few)) {
        this.fileTopic(who, 0xd8);
      }
    }
    // buildings abandoned for want of power, water or transport, radiation, land value
    for (const [code, advice] of [
      [4, 0xd1],
      [5, 0xd2],
      [6, 0xd3],
    ]) {
      if (RCI.some((kind) => why(kind, code) > few)) {
        this.fileTopic(who, advice, 0, 4, TOPIC.renewing);
      }
    }
    if (RCI.reduce((sum, kind) => sum + why(kind, 1), 0) > 0) {
      this.fileTopic(who, 0xd9, 0, 6, TOPIC.renewing);
    }
    if (why('r', 0xc) + why('i', 0xc) > 0) {
      this.fileTopic(who, 0xda, 0, 6, TOPIC.renewing);
    }
    // the first of each kind of business, once
    const any = (list) => list.reduce((sum, fam) => sum + f.count(fam), 0);
    if (any(KIND.cleanIndustry) > 0) {
      this.fileTopic(who, 0xc8, 0, 8, TOPIC.kept);
    }
    if (any(KIND.commerceA) > 0) {
      this.fileTopic(who, 0xdc, 0, 8, TOPIC.kept);
    }
    if (any(KIND.commerceB) > 0) {
      this.fileTopic(who, 0xdd, 0, 8, TOPIC.kept);
    }
    if (this.average < s.LOW_LAND_VALUE) {
      this.fileTopic(who, 0xdb);
    }
    const seaStuck = [0x11, 0x10, 0xf, 0xe, 0xc, 9].reduce(
      (sum, code) => sum + f.why(SEA_ZONE, code),
      0,
    );
    if (f.zones(SEA_ZONE) > 5 && seaStuck > 5) {
      this.fileTopic(who, 0xe2);
    }
    // (the landfill's own code for a tile with no road within reach, SIMRCI.DLL 0x1001aa11,
    // which also gives it to a tile whose trip fails: that test is not built)
    const landfillStuck = f.why(LANDFILL_ZONE, 0x10);
    if (f.zones(LANDFILL_ZONE) > 0 && landfillStuck > 0) {
      this.fileTopic(who, 0xe0);
    } else if (f.heaped > 0 && !this.landfillRoomLeft()) {
      // tiles in use (the eco layer's vt+0xa4, 0x1000a719) and no room on them (its vt+0xa8, the
      // garbage valve's room, 0x100093ba)
      this.fileTopic(who, 0xe1);
    }
    // what the City Planner's petitioners read (its extras, 0x1000a8d7)
    let built = 0;
    let industry = 0;
    for (const building of this.city.buildings) {
      const state = building.st & 255;
      if (state === OCCUPIED || state === ABANDONED || state === BUILDING) {
        built += (building.w || 1) * (building.d || 1);
      }
      if (state === OCCUPIED && INDUSTRY_KINDS.has(building.fam)) {
        industry++;
      }
    }
    const roads = f.roads;
    const work = this.ages ? this.workforce() : { eq: 0 };
    this.petitionNotes.planner = {
      pop,
      commerceCap: this.valves.c.cap,
      airports,
      farms: f.count(KIND.farm),
      highTech: any(KIND.cleanIndustry),
      industry,
      eq: work.eq,
      aura: this.valvesRun ? this.cityAura() : 0,
      zoned,
      demand,
      average,
      parks: this.parkAcres(),
      built: built + roads.roads + roads.highways + roads.rails,
      area: this.N * this.N,
    };
  },

  // Whether the landfill has room left.
  landfillRoomLeft() {
    const room = this.trash.capacity ? this.trash.capacity.landfill : 0;
    return room > 0;
  },

  // ----- Health, Education (gather 0x1000e4f8, rules 0x1000e748) -----
  healthLook(f) {
    const s = this.adviceSettings['advisor-demographics.ini'];
    const who = 'health';
    const pop = f.pop;
    // the patients, pupils and students as the residents' layer last counted them (a saved
    // city's own until the first month has passed), with the room the buildings have now
    const kept = this.ages || {};
    const folk = {
      ...f.folk,
      patients: kept.patients >= 0 ? kept.patients : f.folk.patients,
      students: kept.pupils >= 0 ? kept.pupils : f.folk.students,
      undergrads: kept.students >= 0 ? kept.students : f.folk.undergrads,
    };
    const hospitals = f.count(KIND.hospital);
    const schools = f.count(KIND.school);
    const colleges = f.count(KIND.college);
    // the grades the residents' layer keeps (SIMRCI.DLL 0x10020fab on: a byte each, 4 the best),
    // which are a saved city's own until the first month has passed
    const grades = kept.grades;
    const grade = grades
      ? { health: grades.hospital, school: grades.school, college: grades.college }
      : {
          health: 4 - folk.grades.hospital,
          school: 4 - folk.grades.school,
          college: 4 - folk.grades.college,
        };
    const ages = this.ages ? this.ages.out : {};
    const fund = { health: this.funding.health, education: this.funding.education };
    this.petitionNotes.health = {
      pop,
      hospitalStrike: ages.health >= 0,
      schoolStrike: ages.school >= 0,
      hospitalUnrest: this.strikeThreat('health', hospitals),
      schoolUnrest: this.strikeThreat('education', schools),
      hospitals,
      schools,
      hospitalGrade: grade.health,
      schoolGrade: grade.school,
      patients: folk.patients,
      beds: folk.beds,
      students: folk.students,
      desks: folk.desks,
      aura: this.valvesRun ? this.cityAura() : 0,
      dreary: this.drearyRating(),
      zoos: f.count(ZOO),
      marinas: f.count(MARINA),
    };
    // health
    let advice;
    if (ages.health >= 0) {
      advice = 0x65;
    } else if (hospitals > 0) {
      advice = this.strikeThreat('health', hospitals)
        ? 0x66
        : folk.patients > (folk.beds * 3) >>> 1 && fund.health > 99
          ? 0x131
          : grade.health === 4
            ? 0x69
            : grade.health === 3
              ? 0x68
              : 0x67;
    } else {
      advice = pop > s.HOSPITAL_POPULATION_MINIMUM ? 0xbd : 0x121;
    }
    this.fileTopic(who, advice, 0xe2a49484);
    // education
    const many = (have, room) => have > (room * 3) >>> 1;
    if (ages.school >= 0) {
      advice = 0x6a;
    } else if (ages.college >= 0) {
      advice = 0x104;
    } else if (schools > 0 && this.strikeThreat('education', schools)) {
      advice = 0x6b;
    } else if (colleges > 0 && this.strikeThreat('education', colleges)) {
      advice = 0x13a;
    } else if (schools > 0 && many(folk.students, folk.desks) && fund.education > 95) {
      advice = 0x135;
    } else if (schools > 0 && folk.desks > folk.students && fund.education < 85) {
      advice = 0x134;
    } else if (colleges > 0 && many(folk.undergrads, folk.seats) && fund.education > 95) {
      advice = 0x139;
    } else if (colleges > 0 && folk.seats > folk.undergrads && fund.education < 85) {
      advice = 0x138;
    } else if (schools > 0 && grade.school === 3) {
      advice = 0x6c;
    } else if (colleges > 0 && grade.college === 3) {
      advice = 0x137;
    } else if (schools > 0 && grade.school === 4) {
      advice = 0x6d;
    } else if (colleges > 0 && grade.college === 4) {
      advice = 0x136;
    } else if (schools > 0) {
      advice = 0x6b;
    } else {
      advice = pop > s.SCHOOL_POPULATION_MINIMUM || colleges > 0 ? 0x6e : 0x126;
    }
    this.fileTopic(who, advice, 0xa2a4947c);
    // what the city lacks
    if (pop > s.SCHOOL_POPULATION_MINIMUM && folk.students > folk.desks && grade.school !== 4) {
      this.fileTopic(who, 0xad);
    }
    const library = this.shelves(14130).room;
    const museum = this.shelves(14140).room;
    if (pop > s.LIBRARY_POPULATION_MINIMUM && pop > library) {
      this.fileTopic(who, 0xab);
    }
    if (pop > s.MUSEUM_POPULATION_MINIMUM && pop > museum) {
      this.fileTopic(who, 0xac);
    }
    if (pop > s.HOSPITAL_POPULATION_MINIMUM && folk.patients > folk.beds && hospitals > 0) {
      this.fileTopic(who, 0xb8);
    }
    // life expectancy and education, in a big city
    let slot = 0;
    // of the people of working age, 20 to 65, to the nearest whole point (the layer's 0x100251f6
    // and 0x10025292)
    const work = this.ages ? this.workforce() : { eq: 0, life: 0 };
    const eq = work.eq;
    const life = Math.round(work.life);
    if (pop > s.LE_AND_EQ_POPULATION_MINIMUM) {
      if (life < s.LOW_LIFE_EXPECTANCY && grade.health !== 4 && grade.health !== 3) {
        this.fileTopic(who, 0xae, 0x6307d0fb);
      } else if (life > s.HIGH_LIFE_EXPECTANCY) {
        this.fileTopic(who, 0xb1, 0x6307d0fb);
      }
      slot = 0x2307d105;
      if (eq < s.LOW_EQ_CUTOFF && grade.school !== 4 && grade.school !== 3) {
        if (!this.touchTopic(who, 0xb3) && !this.touchTopic(who, 0xb4)) {
          this.fileTopic(who, this.adviceRnd() < 0.5 ? 0xb3 : 0xb4, slot);
        }
      } else {
        this.fileTopic(
          who,
          eq < s.AVERAGE_EQ_CUTOFF ? 0xb5 : eq < s.HIGH_EQ_CUTOFF ? 0xb6 : 0xb7,
          slot,
        );
      }
    }
    // a stadium, or somewhere to play
    if (pop > s.STADIUM_GROWTH_CUTOFF && !f.standing(KIND.stadium)) {
      this.fileTopic(who, 0x27, slot);
    } else if (pop > s.RESIDENTIAL_GROWTH_CAP && this.drearyRating() > s.HIGH_DREARY_RATING) {
      this.fileTopic(who, 0x26, slot);
    }
  },

  // How dreary the city is, 0 to 100, as the Health adviser reads it: the cap that the want of
  // fun puts on residential demand (the residents' month sets it, SIMRCI.DLL 0x100243f2, and the
  // layer hands it on at 0x10021010), which demand.js keeps with the valve.
  drearyRating() {
    return this.valves && this.valves.r ? this.valves.r.cap || 0 : 0;
  },

  // ----- Public Safety (gather 0x100140c4, rules 0x10014314) -----
  safetyLook(f) {
    const s = this.adviceSettings['advisor-publicsafety.ini'];
    const who = 'safety';
    const pop = f.pop;
    // the city's crime as the crime layer keeps it (SIMSERV.DLL 0x10009cd8: a whole number),
    // from its own pass: nothing before a city's first month
    const crime = this.valvesRun ? this.crimeMean() : 0;
    const police = this.funding.police;
    const fire = this.funding.fire;
    const policeStations = f.count(POLICE_STATION);
    const fireStations = f.count(FIRE_STATION);
    const sim = this;
    this.petitionNotes.safety = {
      pop,
      crime,
      policeStrike: this.striking('police'),
      fireStrike: this.striking('fire'),
      policeUnrest: this.strikeThreat('police', policeStations),
      fireUnrest: this.strikeThreat('fire', fireStations),
      curfew: this.enacted('curfew'),
      sports: this.enacted('sports'),
      get policeCover() {
        return sim.coverShare('police');
      },
      policeFunding: police,
      policeStations,
      fireStations,
      jails: f.count(JAIL),
    };
    let advice;
    if (this.striking('police')) {
      advice = 0x9f;
    } else if (policeStations > 0) {
      advice = this.strikeThreat('police', policeStations)
        ? 0xa0
        : police > s.POLICE_FUNDING_HIGH
          ? crime > s.MED_CRIME_LEVEL
            ? 0x132
            : 0xfb
          : police > s.POLICE_FUNDING_MEDIUM
            ? 0xa2
            : 0xa0;
    } else {
      advice = 0x11f;
    }
    this.fileTopic(who, advice, 0x42a498c9);
    if (this.striking('fire')) {
      advice = 0xa7;
    } else if (fireStations > 0) {
      advice = this.strikeThreat('fire', fireStations)
        ? 0xa8
        : fire > s.FIRE_FUNDING_HIGH
          ? 0x130
          : fire > s.FIRE_FUNDING_MEDIUM
            ? 0xaa
            : 0xa9;
    } else {
      advice = pop > s.FIRE_STATION_MIN_POP ? 0xfc : 0x120;
    }
    this.fileTopic(who, advice, 0x22a498d1);
    if (crime > s.HIGH_CRIME_LEVEL) {
      this.fileTopic(who, 0xbc);
    } else if (crime > s.MED_CRIME_LEVEL) {
      this.fileTopic(who, 0xc5);
    }
    // jails, then the police's and the fire service's cover, from 1,000 people; the warnings of a
    // toxic cloud and of space junk whatever the size
    this.safetyCover(f, s, crime, police, fire);
    this.safetyWarnings();
  },
  // The Safety rules' jails and cover (0x10014314, from 0x10014467): from 1,000 people.
  safetyCover(f, s, crime, police, fire) {
    const who = 'safety';
    const pop = f.pop;
    const jails = this.jailFigures();
    if (!jails.jails) {
      if (pop <= SAFETY_LOOK_POP) {
        return;
      }
      if (crime > s.MED_CRIME_LEVEL) {
        this.fileTopic(who, 0xba, 0xc358210e);
      }
    } else if (jails.unjailed > 0) {
      this.fileTopic(who, 0xb9, 0xc358210e);
    } else if (jails.inmates * 10 > jails.cells * 8) {
      this.fileTopic(who, 0xbb, 0xc358210e);
    }
    if (pop <= SAFETY_LOOK_POP) {
      return;
    }
    const policed = this.coverShare('police');
    if (policed < 50) {
      this.fileTopic(who, 0x9b, 0xc3582dbe);
    } else if (policed < 75) {
      this.fileTopic(who, 0x9c, 0xc3582dbe);
    } else if (policed < 99) {
      this.fileTopic(who, 0x9d, 0xc3582dbe);
    } else if (crime > s.MED_CRIME_LEVEL && police < 100) {
      this.fileTopic(who, 0x9e, 0xc3582dbe);
    } else if (crime < s.MED_CRIME_LEVEL) {
      this.fileTopic(who, 0xc2, 0xc3582dbe);
    }
    const covered = this.coverShare('fire');
    if (covered < 50) {
      this.fileTopic(who, 0xa3, 0x235981f6);
    } else if (covered < 75) {
      this.fileTopic(who, 0xa4, 0x235981f6);
    } else if (covered < 99) {
      this.fileTopic(who, 0xa5, 0x235981f6);
    } else if (fire >= 100) {
      this.fileTopic(who, 0xc4, 0x235981f6);
    }
  },
  // The end of the Safety rules (0x100145a5), which every look comes to: the disaster layer's
  // likelihood of a toxic cloud and of space junk (gathered at 0x100140c4 into + 0xb4 and + 0xb8)
  // above 0.8 files the later edition's warnings, "Industry Ethics Raise Major Safety Issues"
  // (0x193) and "Danger! The Sky Is Falling" (0x199).
  safetyWarnings() {
    if (this.toxicRisk() > SAFETY_RISK) {
      this.fileTopic('safety', 0x193, 0xd9fddf6d);
    }
    if (this.junkRisk() > SAFETY_RISK) {
      this.fileTopic('safety', 0x199, 0x1a4a387f);
    }
  },
  // The share of the city a service covers, in percent, as its layer counts it (SIMSERV.DLL
  // 0x1000b7ce on, 0x1000ada8): by squares of four tiles by four that have something built in
  // them, a square counting as covered when its cover comes to a whole point or more.  (Which map
  // says that a square has something in it was not read: taken as a building standing there.)
  coverShare(service) {
    const { N, city } = this;
    const map = this.services()[service];
    const across = Math.ceil(N / 4);
    const built = new Uint8Array(across * across);
    for (const building of city.buildings) {
      const state = building.st & 255;
      if (state !== OCCUPIED && state !== ABANDONED && state !== BUILDING) {
        continue;
      }
      for (let y = building.y >> 2; y <= (building.y + (building.d || 1) - 1) >> 2; y++) {
        for (let x = building.x >> 2; x <= (building.x + (building.w || 1) - 1) >> 2; x++) {
          built[y * across + x] = 1;
        }
      }
    }
    let squares = 0;
    let bare = 0;
    for (let k = 0; k < built.length; k++) {
      if (!built[k]) {
        continue;
      }
      const x0 = (k % across) * 4;
      const y0 = Math.floor(k / across) * 4;
      let sum = 0;
      for (let y = y0; y < Math.min(N, y0 + 4); y++) {
        for (let x = x0; x < Math.min(N, x0 + 4); x++) {
          sum += map[y * N + x];
        }
      }
      squares++;
      if (Math.trunc(sum / 16) <= 0) {
        bare++;
      }
    }
    return squares ? 100 - Math.trunc((bare * 100) / squares) : 0;
  },

  // ----- Environment (gather 0x10010853, rules 0x10010b87) -----
  environmentLook(f) {
    const s = this.adviceSettings['advisor-environment.ini'];
    const who = 'environment';
    const trash = this.trash;
    const problem = trash.left > 0;
    // the months the garbage problem has lasted (+0x130: one more each look with it, one less
    // without, never under nothing)
    this.garbageMonths = Math.max(0, this.garbageMonths + (problem ? 1 : -1));
    if (f.pop < ENVIRONMENT_LOOK_POP) {
      return;
    }
    // the settings are percentages of the most the game's maps show (MaxWaterPolluteForUI,
    // MaxAirPolluteForUI), worked out once as the adviser meets the eco layer (0x1000f7d6)
    const part = (percent, most) => Math.trunc((percent * most) / 100);
    const { air, water } = f.foulness;
    const foulMost = this.tuning.foulMost;
    const airMost = this.tuning.airMost;
    const madeNow = trash.made;
    const roomNow =
      trash.capacity.toEnergy + trash.capacity.burned + trash.capacity.landfill + trash.recycled;
    this.petitionNotes.environment = {
      pop: f.pop,
      air,
      water,
      part: (percent, which) => part(percent, which === 'air' ? airMost : foulMost),
      treatmentInvented: !this.whyNotInvented(TREATMENT),
      treatmentPlants: f.count(TREATMENT),
      garbageMonths: this.garbageMonths,
      garbageProblem: problem,
      made: madeNow,
      room: roomNow,
      recyclers: f.count(RECYCLER),
      recyclerInvented: !this.whyNotInvented(RECYCLER),
    };
    if (!this.whyNotInvented(TREATMENT)) {
      if (water > part(s.WATER_POLLUTION_HIGH, foulMost)) {
        this.fileTopic(who, 0x7c, 0x82a497f0);
      } else if (water > part(s.WATER_POLLUTION_MEDIUM, foulMost)) {
        this.fileTopic(who, 0x7b, 0x82a497f0);
      } else if (this.dropTopic(who, 0x7c) || this.dropTopic(who, 0x7b)) {
        this.fileTopic(who, 0xf4, 0x82a497f0, 6, TOPIC.renewing);
      }
    }
    if (air > part(s.AIR_POLLUTION_HIGH, airMost)) {
      this.fileTopic(who, 0x7e, 0x22a497fb);
    } else if (air > part(s.AIR_POLLUTION_MEDIUM, airMost)) {
      this.fileTopic(who, 0x7f, 0x22a497fb);
    } else if (this.dropTopic(who, 0x7e) || this.dropTopic(who, 0x7f)) {
      this.fileTopic(who, 0x80, 0x22a497fb, 6, TOPIC.renewing);
    }
    // garbage: what the city makes against what it can take care of in a month
    const made = trash.made;
    const room =
      trash.capacity.toEnergy + trash.capacity.burned + trash.capacity.landfill + trash.recycled;
    const exporting = !!this.dealOf(EXPORT_GARBAGE);
    const importing = this.dealOf(IMPORT_GARBAGE);
    const year = this.date.y;
    if (!exporting) {
      let advice;
      if (problem) {
        advice =
          year < 1920
            ? 0x76
            : year <= 1969
              ? 0xef
              : year <= 1982
                ? 0xf0
                : !this.whyNotInvented(WASTE_TO_ENERGY)
                  ? 0xf2
                  : 0xf1;
      } else if (made > room) {
        advice = !this.whyNotInvented(RECYCLER) ? 0x77 : 0xf8;
      } else {
        advice = 0x78;
      }
      this.fileTopic(who, advice, 0xc2f8060c);
    }
    if (importing) {
      if (problem) {
        // the deal's neighbour goes into the words (%NEIGHBOR%, 0x10010d59), and the headline is
        // worded again with it at every look
        this.fileTopic(who, 0xf9, 0x8338651b);
        this.nameTopicNeighbour(who, 0xf9, importing.neighbour);
      } else if (made > room) {
        this.fileTopic(who, 0xfa, 0x8338651b);
      }
    }
    if (!exporting && problem && this.garbageMonths > GARBAGE_MONTHS) {
      if (f.neighbours < 4 && !f.count(SEAPORT)) {
        this.fileTopic(who, 0x70, 0x3387ea5);
      } else if (!this.garbageLinked() && f.neighbours > 0) {
        this.fileTopic(who, 0x6f, 0x3387ea5);
      }
    }
    if (this.garbageMonths > GARBAGE_MONTHS && !problem && (exporting || made * 10 < room * 7)) {
      this.fileTopic(who, 0xf3, 0x3387ea5, 0x3c, TOPIC.lasting);
    }
  },

  // Whether garbage could go to a neighbour by land: a road, rail or highway connected.
  garbageLinked() {
    return ['road', 'rail', 'highway'].some((kind) => this.linkTiles(kind).length > 0);
  },

  // ----- Transportation (gather 0x10016de2, rules 0x10017002) -----
  transportLook(f) {
    const s = this.adviceSettings['advisor-transportation.ini'];
    const who = 'transportation';
    const roads = f.roads.roads + f.roads.highways;
    const transit = f.roads.rails + f.roads.subway;
    const damage = f.roads.roads ? f.roads.worn / f.roads.roads : 0;
    const failed = f.traffic.failed;
    const roadFund = this.funding.roads;
    const transitFund = this.funding.transit;
    // the traffic on the roads and on the rails, as the game keeps it on a tile (0 to 255; the
    // average over the road tiles is the game's own history figure, the rails' an estimate)
    const roadTraffic = f.traffic.average;
    const railTraffic = this.railTraffic();
    if (roads + transit === 0) {
      this.fileTopic(who, 0x53);
    }
    let advice;
    if (roads) {
      const damageLine = s.ROAD_DAMAGE / 100;
      advice =
        roadFund > s.ROAD_FUNDING_HIGH && damage < DAMAGE_NONE
          ? 0x59
          : roadFund > s.ROAD_FUNDING_MEDIUM && damage < DAMAGE_NONE
            ? 0x5a
            : roadFund > s.ROAD_FUNDING_LOW && damage <= damageLine
              ? 0x5b
              : 0x5c;
    } else {
      advice = 0x123;
    }
    this.fileTopic(who, advice, 0xc2a499ba);
    if (transit) {
      advice = this.striking('transit')
        ? 0x61
        : !this.strikeThreat('transit', transit) && transitFund >= s.RAIL_FUNDING_MEDIUM
          ? transitFund > s.RAIL_FUNDING_HIGH
            ? 0x5e
            : 0x5f
          : 0x60;
    } else {
      advice = 0x124;
    }
    this.fileTopic(who, advice, 0xe2a499be);
    if (transit > 2) {
      if (railTraffic > roadTraffic && railTraffic > s.MED_RAIL_USAGE) {
        this.fileTopic(who, 0x11b, 0xa3372cae);
      } else if (railTraffic * 3 < roadTraffic) {
        this.fileTopic(who, 0x11c, 0xa3372cae);
      }
    }
    if (roads) {
      const stops = f.count(KIND.subwayStations[0]) + f.count(KIND.subwayStations[1]);
      if (roadTraffic > s.HIGH_ROAD_TRAFFIC) {
        this.fileTopic(who, 0x4f, 0x43372e49);
      } else if (roadTraffic > s.MED_ROAD_TRAFFIC) {
        this.fileTopic(
          who,
          !transit && stops <= 0 && f.count(KIND.busStop) <= 0 ? 0x50 : 0x51,
          0x43372e49,
        );
      } else if (failed <= FAILED_TRIPS) {
        this.fileTopic(who, 0x52, 0x43372e49);
      }
    }
    if (failed > FAILED_TRIPS) {
      this.fileTopic(who, 0x56);
    }
    const airStuck = [0x12, 0x10, 0xf, 0xe, 0xa, 9].reduce(
      (sum, code) => sum + f.why(AIR_ZONE, code),
      0,
    );
    if (f.zones(AIR_ZONE) > 0 && airStuck > 0 && !f.standing(AIRPORT)) {
      this.fileTopic(who, 0x62);
    }
    // what the Transportation adviser's petitioners read (its extras, 0x100176a7)
    this.petitionNotes.transportation = {
      pop: f.pop,
      year: this.date.y,
      strike: this.striking('transit'),
      unrest: this.strikeThreat('transit', transit),
      roadTraffic,
      railTraffic,
      rails: f.roads.rails,
      subway: f.roads.subway,
      busStops: f.count(KIND.busStop),
      trainStations: f.count(RAIL_STATION),
      subwayStations: f.count(KIND.subwayStations[0]),
      joinedStations: f.count(KIND.subwayStations[1]),
      carpool: this.enacted('carpool'),
      guards: this.enacted('guards'),
    };
  },

  // The average traffic over the city's rail and subway tiles, 0 to 255 (an estimate of the
  // figure the game's transit layer gives the adviser, vt+0x7c).
  railTraffic() {
    const net = this.network();
    const shown = this.jam.shown;
    let tiles = 0;
    let sum = 0;
    for (let k = 0; k < net.flags.length; k++) {
      const flags = net.flags[k];
      if (flags & 4) {
        tiles++;
        sum += shown[0][k];
      }
      if (flags & 8) {
        tiles++;
        sum += shown[2][k];
      }
    }
    return tiles ? sum / tiles : 0;
  },

  // The Transportation adviser takes back what was announced once it has been built (0x1000165c):
  // the subway (99), the bus stop (100), the airport (135), the highway (272).
  transportBuilt(f) {
    const who = 'transportation';
    const built = [
      [99, f.roads.subway > 0],
      [100, f.standing(KIND.busStop) > 0],
      [135, f.zones(AIR_ZONE) > 0],
      [272, f.roads.highways > 0],
    ];
    for (const [advice, done] of built) {
      if (done) {
        this.dropTopic(who, advice);
      }
    }
  },

  // ----- Utilities (gather 0x10019b78, rules 0x10019f09) -----
  utilitiesLook(f) {
    const s = this.adviceSettings['advisor-utilities.ini'];
    const who = 'utilities';
    const stats = this.stats;
    const own = stats.power.own;
    const used = stats.used;
    const wanted = f.power.wanted;
    const buyingPower = !!this.dealOf(BUY_POWER);
    const sellingPower = !!this.dealOf(SELL_POWER);
    const buyingWater = !!this.dealOf(BUY_WATER);
    const sellingWater = !!this.dealOf(SELL_WATER);
    const neighbours = f.neighbours;
    const powerLinked = this.linkTiles('power').length > 0;
    const waterLinked = this.linkTiles('pipes').length > 0;
    const water = stats.water;
    const waterOwn = water.own;
    const waterUsed = water.used;
    const pct = (part, whole, p) => part * 100 > whole * p;
    // a connection to sell or buy power or water through
    if (!sellingPower && own > used * 2 && neighbours && !powerLinked) {
      this.fileTopic(who, 5);
    }
    if (
      !buyingPower &&
      pct(used, own, s.POWER_CONSUMPTION_CRITICAL) &&
      neighbours &&
      !powerLinked
    ) {
      this.fileTopic(who, 6);
    }
    if (!sellingWater && waterOwn > waterUsed * 2 && neighbours && !waterLinked) {
      this.fileTopic(who, 7);
    }
    if (
      !buyingWater &&
      pct(waterUsed, waterOwn, s.WATER_CONSUMPTION_CRITICAL) &&
      neighbours &&
      !waterLinked
    ) {
      this.fileTopic(who, 8);
    }
    // the power supply
    const slot = 0x62a49a83;
    if (!buyingPower && f.plants.all === 0) {
      this.fileTopic(who, 0x10e, slot);
    } else if (wanted > 0) {
      if (buyingPower) {
        this.fileTopic(who, 0x11, slot);
      } else if (pct(used, own, s.POWER_CONSUMPTION_CRITICAL)) {
        if (!this.touchTopic(who, 0xf) && !this.touchTopic(who, 9)) {
          this.fileTopic(who, this.adviceRnd() < 0.5 ? 9 : 0xf, slot);
        }
      } else if (pct(used, own, s.POWER_CONSUMPTION_HIGH)) {
        if (!this.touchTopic(who, 0x10) && !this.touchTopic(who, 0xa)) {
          this.fileTopic(who, this.adviceRnd() < 0.5 ? 0xa : 0x10, slot);
        }
      } else if (pct(used, own, s.POWER_CONSUMPTION_MEDIUM)) {
        this.fileTopic(who, 0x11, slot);
      } else if (!sellingPower) {
        // (a city that sells power and uses little of its own hears nothing: 0x1001a188)
        this.fileTopic(who, 0x12, slot);
      }
    }
    if (f.plants.all > 0 && !buyingPower && wanted > own) {
      this.fileTopic(who, 0xe, 0x38a5570);
    }
    // the power grid
    const grid = 0x23440d97;
    if (own > wanted || buyingPower) {
      // (against half of the buildings that have power: the layer's 0x100038a9)
      if (f.power.dark > Math.trunc((f.power.buildings - f.power.dark) / 2)) {
        this.fileTopic(who, 0x13, grid);
      } else if (f.power.dark > 10) {
        this.fileTopic(who, 0x14, grid);
      } else if (this.dropTopic(who, 0x13) || this.dropTopic(who, 0x14)) {
        this.fileTopic(who, 0x15, grid, 6, TOPIC.renewing);
      }
    }
    // the water supply and its pipes (one slot for both)
    const pipes = 0x22a49afa;
    if (waterOwn === 0) {
      if (f.water.buildings > 30) {
        this.fileTopic(who, 0x16, pipes);
      }
    } else if (waterUsed >= waterOwn && !buyingWater) {
      this.fileTopic(
        who,
        neighbours < 4 && !this.whyNotInvented(DESALINATION) ? 0x18 : 0x17,
        pipes,
      );
    } else {
      this.fileTopic(
        who,
        pct(waterUsed, waterOwn, s.WATER_CONSUMPTION_MEDIUM) ? 0x19 : 0x1a,
        pipes,
      );
    }
    if (f.water.dry > 20 && (waterOwn > waterUsed || buyingWater)) {
      this.fileTopic(
        who,
        f.water.dry * 2 > f.water.buildings && f.water.buildings > 50 ? 0x1b : 0x1c,
        pipes,
      );
    } else if (this.dropTopic(who, 0x1b) || this.dropTopic(who, 0x1c)) {
      this.fileTopic(who, 0x1d, pipes, 6, TOPIC.renewing);
    }
    // what is wearing out
    if (f.plants.old > f.plants.all / 4) {
      this.fileTopic(who, 0x100);
    }
    if (f.plants.oldNuclear > 0) {
      this.fileTopic(who, 0xff);
    }
    if (f.pumps.old > f.pumps.all / 4) {
      this.fileTopic(who, 0x101);
    }
    if (f.burners.old > f.burners.all / 2) {
      this.fileTopic(who, 0x102);
    }
    // what the Utilities adviser's petitioners read (its extras, 0x1001a581); the garbage flag
    // comes from the Environment adviser's look, which runs after this one
    this.petitionNotes.utilities = {
      pop: f.pop,
      buyingPower,
      buyingWater,
      own,
      wanted,
      dark: f.power.dark,
      powered: f.power.buildings,
      waterOwn,
      waterUsed,
      waterBuildings: f.water.buildings,
      dry: f.water.dry,
      saveWater: this.enacted('saveWater'),
      wasteToEnergy: f.count(WASTE_TO_ENERGY),
      wasteToEnergyInvented: !this.whyNotInvented(WASTE_TO_ENERGY),
    };
  },
};

// The year's income and spending of a set of books (sim.js income and expense, without the
// import loop).
function incomeOf(books) {
  let sum = (books.fares || 0) + (books.business || 0);
  for (const kind of RCI) {
    sum += books.tax[kind] || 0;
  }
  sum += books.ordinances ? books.ordinances.income : 0;
  sum += books.deals ? books.deals.income : 0;
  return sum;
}

function expenseOf(books) {
  let sum = 0;
  for (const dept in books.spend) {
    sum += books.spend[dept] || 0;
  }
  sum += books.ordinances ? books.ordinances.cost : 0;
  sum += books.deals ? books.deals.cost : 0;
  return sum;
}
