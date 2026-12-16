// The ticker's triggered headlines: which the game sends, and when (docs/ui/HEADLINES-NOTES.md).
// Pure: no page, no drawing; ticker.js puts what these choose on the ticker.
//
// SC3StringsNewstickerTriggered holds 328 headlines and its Holidays twin 9 more, all in table
// 0x42c1ed2d.  The game sends very few of them.  Every place in its code that names the table was
// followed (SIMCITY.DLL, SIMGEOM.DLL, SIMADV.DLL, SIMDSTR.DLL, SC3U.exe, SCENARIO.DLL):
//  - SIMGEOM 0x10008599, as the first of the buildings a tool put down stands: a headline by the
//    building's kind, some only for the first of their kind (the city counts them, its method
//    +0x60), the bus stop's for the first and the tenth, a landmark's one of twelve at random with
//    its name, the Holidays' two buildings one of three at random;
//  - SIMCITY 0x100054e7, at the turn of the year: the city's birthdays, by the years since the
//    year the city's record says it was founded (+0x13c, 1900 where none is read);
//  - SIMCITY 0x10006bfa, as a city opens, by what the city's file says it is (+8, the file's kind
//    entry 0x43598384, 3 where it has none): a new city's welcome, kept while the clock stands; a
//    saved city's one line of waking up at random, then "Simulation Paused"; anything else (a
//    starter town) "Simulation Paused" only;
//  - SIMCITY 0x100056bb, as the clock is stopped, "Simulation Paused" where none of the kept lines
//    stands; 0x10005773, as it runs again, every kept line is taken off;
//  - the disasters' (SIMDSTR, SIMADV 0x100132ce and 0x1001406d: built with the disasters,
//    game/frame/emergency.js); the cheat box's answers (SC3U.exe 0x4213db:
//    game/settings/cheat-box.js); the scenarios' (SCENARIO.DLL, not built).
// Nothing sends the rest: the population's milestones, the first highway, rail and subway, the
// treasury and land area lines, "Founded In" with its three endings, the first zones, the airport,
// seaport and landfill, taxes, loans, sports, the city's mood, the surplus funding lines, "Game
// Saved", the speeds' lines and the 43 jokes while paused.  Their words and ticker lines are in the
// files; no code in this build names them.

// The table of the triggered headlines (SC3StringsNewstickerTriggered and its Holidays twin).
export const TRIGGERED = 0x42c1ed2d;

// What a building put down sends, by its kind (the game's switch at 0x100085b5): always, or only
// for the first of its kind (`first`).
export const PLACED_HEADLINE = {
  1001: { number: 0x2a9 }, // arcology (named in the code; no building of it comes with the game)
  1002: { number: 0x2b4 }, // Stock Exchange
  10110: { number: 0x2a4 }, // Mayor's House
  10120: { number: 0x2a5 }, // City Hall
  11001: { number: 0x2ab }, // Defense Contractor
  11002: { number: 0x2aa }, // Military Base
  12350: { number: 0x2b5 }, // Spaceport
  12810: { number: 0x2bb, first: true }, // water pump
  12820: { number: 0x2be }, // water treatment plant
  12830: { number: 0x2bd }, // desalinization plant
  12840: { number: 0x2bc }, // water tower
  12851: { number: 0x2c0, first: true }, // recycling centre
  12852: { number: 0x2bf, first: true }, // incinerator
  13002: { number: 0x2b9, first: true }, // fire station
  13010: { number: 0x2b6, first: true }, // school
  13130: { number: 0x2ba, first: true }, // police station
  13310: { number: 0x2b8, first: true }, // hospital
  13871: { number: 0x2b2 }, // University
  13872: { number: 0x2af }, // Medical Research Institute
  13873: { number: 0x2b7, first: true }, // college
  13874: { number: 0x2b0 }, // Science Center
  14003: { number: 0x2ac }, // Geyser Park
  14170: { number: 0x2b1 }, // Performing Arts Center
  14312: { number: 0x29d }, // big park
  14313: { number: 0x29e }, // ball field
  14314: { number: 0x29f }, // playground
  14325: { number: 0x2b3 }, // Theme Park
  14370: { number: 0x2ae }, // Country Club
  14430: { number: 0x2a1 }, // marina
  14450: { number: 0x2a0 }, // zoo
  14550: { number: 0x2ad }, // Lighthouse
  14600: { number: 0x2a2 }, // Stadium
  19001: { number: 0x2a6 }, // Toxic Waste Conversion Plant
  19002: { number: 0x2a8 }, // Gigamall
  19003: { number: 0x2a3 }, // Casino
  19004: { number: 0x2a7 }, // Maximum-Security Prison
};

// The bus stop's two: the first in the city and the tenth.
export const BUS_STOP = 12210;

export const BUS_STOP_HEADLINE = { 1: 0x20a, 10: 0x20b };

// The Holidays' two buildings: one of three at random each (the game's random of 3).
export const HOLIDAY_HEADLINES = {
  20001: [0x3e8, 0x3eb, 0x3ec], // Haunted House
  20002: [0x3ee, 0x3ef, 0x3f0], // Winter Wonderland's skating rink
};

// A landmark (family 18000): one of twelve at random, from this one, with its name.
export const LANDMARK_FIRST = 0x1fc;

export const LANDMARK_COUNT = 12;

export const isLandmarkKind = (fam) => fam >= 18000 && fam < 19000;

// The headline a building put down sends: { number, landmark } or null.  `count` is how many of
// its kind the city has with it; `random(n)` gives a whole number below n.
export function placedHeadline(fam, count, random) {
  const plain = PLACED_HEADLINE[fam];
  if (plain) {
    return !plain.first || count === 1 ? { number: plain.number } : null;
  }
  if (fam === BUS_STOP) {
    return BUS_STOP_HEADLINE[count] ? { number: BUS_STOP_HEADLINE[count] } : null;
  }
  if (HOLIDAY_HEADLINES[fam]) {
    return { number: HOLIDAY_HEADLINES[fam][random(3)] };
  }
  if (isLandmarkKind(fam)) {
    return { number: LANDMARK_FIRST + random(LANDMARK_COUNT), landmark: true };
  }
  return null;
}

// The city's birthdays, by its years at the turn of the year.
export const BIRTHDAY_HEADLINE = {
  10: 0x1f4,
  25: 0x1f5,
  50: 0x1f6,
  100: 0x1f7,
  250: 0x1f8,
  500: 0x1f9,
  1000: 0x1fa,
  2000: 0x1fb,
};

// The year a city is founded in where its record says none (SIMCITY 0x1000287b).
export const FOUNDED_UNREAD = 1900;

// The headline of the year `year` begins, for a city founded in `founded`, or 0.
export const birthdayHeadline = (year, founded) => BIRTHDAY_HEADLINE[year - founded] || 0;

// How a city was opened, as the game's city keeps it (+8): a city the New City window made, a
// saved city, anything else.
export const OPENED = { made: 7, saved: 3 };

// The new city's welcome: "Founded In", "Greetings, Mayor", "The Simulator Is Paused" and the hints
// (0x64 to 0x68, then 0x69 to 0x72), all kept while the clock stands.
export const WELCOME_FIRST = 0x64;

export const WELCOME_LAST = 0x72;

// A saved city's waking up: one of six at random, shown once.
export const WAKING = [0x2ed, 0x2ee, 0x2ef, 0x2f0, 0x2f1, 0x2f2];

// "Simulation Paused", yellow, shown until the clock runs again.
export const PAUSED_LINE = 0x2f9;

// What a city sends as it opens: { kept: [numbers taken off as the clock runs], once: [numbers] }.
export function openingHeadlines(opened, random) {
  if (opened === OPENED.made) {
    const kept = [];
    for (let number = WELCOME_FIRST; number <= WELCOME_LAST; number++) {
      kept.push(number);
    }
    return { kept, once: [] };
  }
  if (opened === OPENED.saved) {
    return { kept: [PAUSED_LINE], once: [WAKING[random(WAKING.length)]] };
  }
  return { kept: [PAUSED_LINE], once: [] };
}
