// SimCity 3000 Unlimited - the cheats: the words the cheat box takes, how a typed line is matched
// to one, and what each does to the city.  No browser needed: game/settings/cheat-box.js is the
// box, the Node checks read this.  docs/ui/CHEATS-NOTES.md has every address and what is an
// estimate.
//
// The game keeps one list of cheats (SC3U.EXE's cheat manager): each module registers its words
// with a number as it starts (the manager's +0xc), and subscribes to the numbers it answers
// (+0x14).  The box hands the line typed to the manager's match (0x46ac89): the line and each
// cheat's words are put in small letters, and the first cheat in the list whose words the line
// STARTS with is the one, so "I am weakling" is "I am weak" and anything may follow a cheat's
// words.  Its number goes to every module subscribed to it, with the whole line (0x46ac27).
//
// What each does, read in the module that answers it:
//   SIMMISC  "I am weak"        everything is free: the price of a building (0x10008fbe) and of
//                               the special costs (0x10008fa0) are nought while the byte at +0x11
//                               is set; typing it again sets it back (a switch)
//            "so sue me"        the funds are kept above -100,000 when the year's books are paid
//                               in (0x100082f2: at or below it they become -99,999); a switch
//            "I love red tape"  every ordinance not yet on offer comes on offer (0x1001ae60)
//   SIMADV   "force <adviser> to say"  the number after the words (the C library's atoi of the
//                               line past the words' own length) is filed by that adviser at the
//                               end of every look from then on (0x1001dece; 0x1001df05 files the
//                               list after the topics' upkeep); Maria and Randall were registered
//                               with one number (0x83110c8b), so each answers the other's words
//                               too, reading the number from its own words' length
//            "force petitioners to say"  the same for the petitioners' queue: the number is filed
//                               as a held petition at every weekly turn (0x10021aee, 0x10021b03)
//            "stop forcing advice"  every adviser's and the petitioners' lists are emptied
//            "power to the masses", "water in the desert", "garbage in, garbage out"  the power,
//                               water and garbage building windows list every building of their
//                               adviser's, invented or not (0x1001c69c, 0x10011590); the Nuclear
//                               Free Zone still keeps the nuclear plant out
//            "pay tribute to your king"  the rewards window lists every reward not built, unlocked
//                               or not (business deals are not rewards: 0x1000b264)
//            "let's make a deal"  every month the Budget adviser offers every business deal whose
//                               year has come and which is not taken or at work, the casino only
//                               with gambling legal; the treasury need not be low (0x100054f3)
//            "call cousin Vinnie"  Vinnie's fundraiser comes to the door at once (petition 0xd7,
//                               kept, 6 weeks: 0x10021a60)
//            "zyxwvu"           once the mayor has said no to Vinnie's fundraiser (the City
//                               Planner's +0x30e, set by the answer at 0x10020f05), unlocks the
//                               Castle (19999, 0x4e1f), the one building of the planner's list no
//                               petitioner offers: the planner's unlock (vtable slot 0x14,
//                               0x1000ad4d) sets the kind's unlocked byte (+0x40), as a yes to a
//                               reward's petitioner does (0x1000ad2a); the Rewards window lists it
//   SIMDSTR  "Locust Swarm", "UFO Swarm"  switches: a plague of locusts comes with the settings'
//                               cheat swarm (MaxLocustsPerInstanceCheatSwarm, 50) in place of the
//                               count by the crops (0x1000c06e), and a visit of UFOs with
//                               MaxUFOsPerInstanceCheatSwarm (50) saucers whatever its kind
//                               (0x1001ac4a)
//   SimTransit "traffic lights" with "on" after it (either case) switches on a makers' view that
//                               colours buildings by their trips (0x10005896, flag +0x11): not built
//   simvariables "tuneup"       reads SimTune.ini again from the disk (0x100014ee): the page reads
//                               its files once, so nothing is built for it
//   SIMRCI   "nerdz rool"       the industry developer, past its roll for farms, builds clean
//                               industry every time (0x10018a08: group 0, not by the schooling)
//   SIMSPR   "The Birds"        switches a flag of the city view's sky (+0x74 of the manager): flocks
//                               of birds cross it while it is on (motion/sky.js, WEATHER-NOTES.md)
//   SIMDIRT  "Terrain one up", "Terrain one down", "Terrain ten up", "Terrain ten down"  every
//                               corner's land and water, and the sea, go up or down by 1 or 10,
//                               each kept between 2 and 253 (0x1000f240)
//            "Salt on"          the salt water is worked out again from the map's coasts
//                               (0x1000e520): an edge more than 60 in 100 of whose corners are
//                               under water is a coast, and from each coast the water is salt
//                               inward for a quarter of the map, until five dry corners have been
//                               passed
//            "Salt off"         no water is salt
//            "Load terrain"     reads a terrain file by the name typed: a page cannot, not built
//   SC3U     the ticker's words (0x4213db): each puts one of the triggered headlines on the
//                               ticker; "simon says" puts the rest of the line there
//            "Crash"            stops the game by writing to nothing: not built
// A string in SIMMISC asks for "Cheesy funds cheat" and another points to "i cant spel": neither
// is ever registered, so the box takes neither.  Nothing a cheat sets is saved with the city, and
// the port starts each city with none set (an estimate: the game's are kept in its modules while
// it runs).

import { PETITION_HELD, PETITION_KEPT, FUNDRAISER } from '../advisers/petitioners.js';

// The Castle's kind: "zyxwvu" unlocks it (SIMADV.DLL 0x1000b058).
export const CASTLE_KIND = 0x4e1f;

// The message the cheat manager sends with a cheat's number (0x230e27ac).
export const CHEAT_MESSAGE = 0x230e27ac;

// The ticker's table of triggered headlines (Sc3StringsNewstickerTriggered), whose lines the
// ticker's words put up.
export const CHEAT_HEADLINES = 0x42c1ed2d;

// The advisers the force cheats name, with the adviser each is (sim/advisers/advisers.js keys).
// The words themselves are below in CHEAT_LIST.
const FORCE_FOR = {
  0xe3110bf8: ['finance'],
  0x83110c50: ['planner'],
  0x43110c27: ['transportation'],
  0xc310f7d4: ['utilities'],
  0x23110bad: ['environment'],
};

// Every cheat in the order the game's list holds them: [words, number, what it does, more].
// The ticker's words come first (the game makes its own list before it loads the modules); the
// modules follow in the order the simulator loads them.  Where one cheat's words start another's
// (sim, simon says, simcity), the one earlier in the list wins.
export const CHEAT_LIST = [
  // SC3U: the ticker's words, with the headline each puts up ([line, line when the line is
  // exactly the capitals]: SC3U 0x4213db compares the line, letter for letter, with them)
  ['fund', 0xc352e7ae, 'ticker', [0x326, 0x325, 'FUND']],
  ['advisor', 0x0352e7c2, 'ticker', [0x327]],
  ['moremoney', 0x0352e7cc, 'ticker', [0x32a]],
  ['maxis', 0x8352e7d6, 'ticker', [0x32c, 0x32b, 'MAXIS']],
  ['1234', 0x4352e7e1, 'ticker', [0x32d]],
  ['sc3k', 0x4352e7ed, 'ticker', [0x32e]],
  ['mayor', 0x4352e7f6, 'ticker', [0x32f]],
  ['hello', 0xa352e800, 'ticker', [0x330]],
  ['simon says', 0x03546e10, 'simon', [0x341]],
  ['simcity', 0xe352e809, 'ticker', [0x331]],
  ['money', 0xa352e814, 'ticker', [0x332]],
  ['ticker', 0xe352e822, 'ticker', [0x333]],
  ['electronic arts', 0x4352e828, 'ticker', [0x334]],
  ['erts', 0x0352e873, 'ticker', [0x335]],
  ['will wright', 0x0352e87c, 'ticker', [0x336]],
  ['help', 0x0352e885, 'ticker', [0x338, 0x337, 'HELP']],
  ['sim', 0xe352e88f, 'ticker', [0x339, 0x33a, 'SIM']],
  ['easter egg', 0x4352e897, 'ticker', [0x33b]],
  ['llama', 0xc352e8a2, 'ticker', [0x33c]],
  ['scurk', 0xc352e8ac, 'ticker', [0x33d]],
  ['bat', 0xc352e8b4, 'ticker', [0x33e]],
  ['porntipsguzzardo', 0x8352e8bd, 'ticker', [0x33f]],
  ['broccoli', 0x2352e8c7, 'ticker', [0x340]],
  // matched, but SC3U's routine has no case for its number
  ['***', 0xe37fb7b8, 'nothing'],
  ['Crash', 0x8889284a, 'crash'],
  // SIMMISC
  ['I am weak', 0x62e8630b, 'switch', 'weak'],
  ['so sue me', 0x23b4418f, 'switch', 'sueMe'],
  ['I love red tape', 0xc37a5aaa, 'redTape'],
  // SIMADV
  ['stop forcing advice', 0x831109b4, 'stopForcing'],
  ['force Mortimer to say', 0xe3110bf8, 'force'],
  ['force Moe to say', 0x43110c27, 'force'],
  ['force Constance to say', 0x83110c50, 'force'],
  ['force Maria to say', 0x83110c8b, 'force'],
  ['force Randall to say', 0x83110c8b, 'force'],
  ['force Gus to say', 0xc310f7d4, 'force'],
  ['force Karen to say', 0x23110bad, 'force'],
  ['force petitioners to say', 0x031dce55, 'forcePetition'],
  ['garbage in, garbage out', 0xc2faa2f5, 'set', 'garbage'],
  ['power to the masses', 0xc2fa8e82, 'set', 'power'],
  ['water in the desert', 0x42fa93fe, 'set', 'water'],
  ['pay tribute to your king', 0x631dc6ba, 'set', 'tribute'],
  ['zyxwvu', 0x234da4d2, 'castle'],
  ['call cousin Vinnie', 0xa3558fd6, 'vinnie'],
  ["let's make a deal", 0xa3713d78, 'set', 'deals'],
  // SIMDSTR
  ['Locust Swarm', 0xc5326321, 'switch', 'locusts'],
  ['UFO Swarm', 0x6303efa6, 'switch', 'ufos'],
  // SimTransit: a makers' view that colours the buildings by their trips
  ['traffic lights', 0x837961ea, 'nothing'],
  // simvariables: reads SimTune.ini again from the disk
  ['tuneup', 0xa42483b1, 'nothing'],
  // SIMRCI
  ['nerdz rool', 0x23742a09, 'set', 'nerds'],
  // SIMSPR
  ['The Birds', 0x0367f938, 'switch', 'birds'],
  // SIMDIRT
  ['Load terrain', 0xc31cc15e, 'nothing'],
  ['Salt on', 0x831cc164, 'saltOn'],
  ['Salt off', 0xa31cc169, 'saltOff'],
  ['Terrain one up', 0xa31cf2ef, 'terrain', 1],
  ['Terrain one down', 0xc31cf2f6, 'terrain', -1],
  ['Terrain ten up', 0xc31cf2fa, 'terrain', 10],
  ['Terrain ten down', 0x831cf2ff, 'terrain', -10],
].map(([words, id, does, more]) => ({ words, id: id >>> 0, does, more }));

// The adviser of each "force ... to say" cheat by its words (Maria's and Randall's share a number:
// both answer it).
const FORCE_WHO = {
  'force Maria to say': 'safety',
  'force Randall to say': 'health',
};

// The adviser a "force ... to say" cheat tells (sim/advisers/advisers.js keys), by its words and
// number.
export const forceWho = (cheat) => FORCE_WHO[cheat.words] || FORCE_FOR[cheat.id][0];

// The building windows' sections each of three cheats opens.
const CHEAT_SECTION = {
  POWER_BUILDINGS: 'power',
  WATER_BUILDINGS: 'water',
  GARBAGE_BUILDINGS: 'garbage',
};

// The cheats that answer a number, in the list's order.
const answering = (id) => CHEAT_LIST.filter((cheat) => cheat.id === id >>> 0);

// The first cheat whose words the typed line starts with, small letters and capitals alike (SC3U
// 0x46ac89), as { cheat, exact } (`exact`: the line is the words and nothing more), or null.
export function matchCheat(line) {
  const typed = String(line).toLowerCase();
  for (const cheat of CHEAT_LIST) {
    const words = cheat.words.toLowerCase();
    if (typed.startsWith(words)) {
      return { cheat, exact: typed.length === words.length };
    }
  }
  return null;
}

// The C library's atoi, as the advisers read the number after their words: spaces, a sign, then
// digits up to the first that is not; nought where there are none.
export function cAtoi(text) {
  const found = /^[ \t\n\v\f\r]*([+-]?)(\d*)/.exec(String(text));
  const digits = found[2];
  if (!digits) {
    return 0;
  }
  const value = Number.parseInt(digits, 10);
  return found[1] === '-' ? -value | 0 : value | 0;
}

// What a ticker word puts on the ticker: { table, number, words } (`words` the line's own for
// "simon says": the line from its twelfth letter, SC3U 0x421500), or null for a cheat that is not
// one.
export function cheatHeadline(cheat, line) {
  if (cheat.does === 'simon') {
    return { table: CHEAT_HEADLINES, number: cheat.more[0], words: String(line).slice(0xb) };
  }
  if (cheat.does !== 'ticker') {
    return null;
  }
  const [number, capitals, exactly] = cheat.more;
  return { table: CHEAT_HEADLINES, number: line === exactly ? capitals : number, words: null };
}

// The edges of the land, for the salt water: [corner of the walk's step n and t] for each.
const EDGES = [
  (C, n, t) => [t, n],
  (C, n, t) => [C - 1 - t, n],
  (C, n, t) => [n, t],
  (C, n, t) => [n, C - 1 - t],
];

// Methods of Sim (see ./sim.js).
export const cheating = {
  // No cheat set as a city starts (an estimate: see the top of the file).
  startCheats() {
    this.cheatsOn = new Set();
    // the numbers each adviser was told to file, and the petitioners: small to large, as the
    // game's sets keep them
    this.forcedTopics = {};
    this.forcedPetitions = [];
    // whether the mayor has said no to Vinnie's fundraiser (the City Planner's +0x30e: cleared
    // with a new city, 0x10006a86, and written by no save, so a city opens without it)
    this.vinnieRefused = false;
  },

  // Whether a switch or a flag of the cheats is on ('weak', 'sueMe', 'power', 'water',
  // 'garbage', 'tribute', 'deals', 'nerds', 'birds', 'locusts', 'ufos').
  cheatOn(flag) {
    return !!this.cheatsOn && this.cheatsOn.has(flag);
  },

  // Whether a cheat opens a building window's whole list: the adviser's section of buildings
  // ('POWER_BUILDINGS', 'WATER_BUILDINGS', 'GARBAGE_BUILDINGS': game/buildings/building-lists.js),
  // each by its own cheat.
  cheatOpens(section) {
    return this.cheatOn(CHEAT_SECTION[section]);
  },

  // Does to the city what the cheat matched to a typed line does, with every other cheat of its
  // number (Maria's and Randall's).  Returns { ground, salt, petitions } where something the page
  // must show again changed: the ground moved, the salt water changed, a petitioner came.
  useCheat(cheat, line) {
    const out = { ground: false, salt: false, petitions: false };
    for (const one of answering(cheat.id)) {
      this.cheatDoes(one, line, out);
    }
    return out;
  },

  // One module's answer to a cheat's number.
  cheatDoes(cheat, line, out) {
    switch (cheat.does) {
      case 'switch':
        if (this.cheatsOn.has(cheat.more)) {
          this.cheatsOn.delete(cheat.more);
        } else {
          this.cheatsOn.add(cheat.more);
        }
        break;
      case 'set':
        this.cheatsOn.add(cheat.more);
        break;
      case 'redTape':
        this.offerEveryLaw();
        break;
      case 'force': {
        const who = forceWho(cheat);
        const list = this.forcedTopics[who] || (this.forcedTopics[who] = []);
        addSorted(list, cAtoi(String(line).slice(cheat.words.length)));
        break;
      }
      case 'forcePetition':
        addSorted(this.forcedPetitions, cAtoi(String(line).slice(cheat.words.length)));
        break;
      case 'stopForcing':
        this.forcedTopics = {};
        this.forcedPetitions = [];
        break;
      case 'vinnie':
        if (this.petition(FUNDRAISER, PETITION_KEPT, 6)) {
          out.petitions = true;
        }
        break;
      case 'castle': {
        const castle = this.vinnieRefused && this.rewards && this.rewards.get(CASTLE_KIND);
        if (castle) {
          castle.unlocked = true;
          this.keepRewards();
        }
        break;
      }
      case 'terrain':
        this.shiftGround(cheat.more);
        out.ground = true;
        break;
      case 'saltOn':
        this.saltFromCoasts();
        out.salt = true;
        break;
      case 'saltOff':
        this.setSalt(() => false);
        out.salt = true;
        break;
      default:
        break;
    }
  },

  // "I love red tape": every ordinance not on offer comes on offer, each told to its adviser as
  // one offered in the month's look is (ordinances.js offerLaw).
  offerEveryLaw() {
    let any = false;
    for (const law of this.laws.values()) {
      if (!law.offered) {
        law.offered = true;
        this.briefLaw(law);
        any = true;
      }
    }
    if (any) {
      this.keepLaws();
    }
  },

  // The end of every adviser's look: each files the numbers it was told to (0x1001df05).
  forcedAdvice() {
    for (const [who, numbers] of Object.entries(this.forcedTopics || {})) {
      for (const advice of numbers) {
        this.fileTopic(who, advice);
      }
    }
  },

  // The end of the petitioners' weekly turn: each number they were told to file, as a held
  // petition (0x10021b03 files with 0x10020892: held, no life).
  forcedPetitionWeek() {
    let came = false;
    for (const number of this.forcedPetitions || []) {
      came = this.petition(number, PETITION_HELD, 0) || came;
    }
    return came;
  },

  // "Terrain one up" and the rest: every corner's land and water and the sea's height move by
  // `by`, each kept between 2 and 253 (SIMDIRT.DLL 0x1000f240).
  shiftGround(by) {
    const city = this.city;
    const moved = (h) => Math.max(2, Math.min(253, h + by));
    for (let k = 0; k < city.land.length; k++) {
      city.land[k] = moved(city.land[k]);
      city.water[k] = moved(city.water[k]);
    }
    city.sea = moved(city.seaLevel());
  },

  // Marks each square of 2 x 2 tiles salt or not by its middle corner (`salt(i, j)`, the corner
  // as city.land holds it: row i, place j), as a new city's are marked (city/new-city.js).
  setSalt(salt) {
    const city = this.city;
    const half = city.N >> 1;
    for (let r = 0; r < half; r++) {
      for (let c = 0; c < half; c++) {
        const sx = half - 1 - r;
        const word = city.pollutionWord(sx, c) & ~(1 << 30);
        city.setPollutionWord(sx, c, (salt(2 * r + 1, 2 * c + 1) ? word | (1 << 30) : word) >>> 0);
      }
    }
  },

  // "Salt on": the salt water worked out from the coasts as the map stands (SIMDIRT.DLL
  // 0x1000e520).  An edge is a coast where more than 60 in 100 of its corners are under water;
  // from a coast each line inward is salt for a quarter of the map's corners, until five corners
  // of dry land (water more than a step below the land) have been passed.
  saltFromCoasts() {
    const city = this.city;
    const C = city.N + 1;
    const at = (i, j) => i * C + j;
    const salt = new Uint8Array(C * C);
    const reach = C >>> 2;
    for (const edge of EDGES) {
      let wet = 0;
      for (let n = 0; n < C; n++) {
        const k = at(...edge(C, n, 0));
        if (city.land[k] < city.water[k]) {
          wet++;
        }
      }
      if (wet * 100 <= C * 60) {
        continue;
      }
      for (let n = 0; n < C; n++) {
        let left = 5;
        for (let t = 0; t < reach && left > 0; t++) {
          const k = at(...edge(C, n, t));
          if (city.water[k] < city.land[k] - 1) {
            left--;
          }
          salt[k] = 1;
        }
      }
    }
    this.setSalt((i, j) => salt[at(i, j)] === 1);
  },
};

// Puts a number into a list kept small to large, once.
function addSorted(list, number) {
  if (list.includes(number)) {
    return;
  }
  list.push(number);
  list.sort((a, b) => a - b);
}
