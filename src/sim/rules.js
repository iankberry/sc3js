// The simulation's own rules: the constants that are not in the game's files, each with what it
// rests on, and the building states and kinds everything else in sim/ uses.
// docs/systems/GROWTH-NOTES.md and docs/systems/WATER-NOTES.md say where each figure comes from.

// building states in the save (the st word, low byte): the same numbers SC3BuildingLayer.ini uses
export const OCCUPIED = 1;

export const ABANDONED = 2;

export const BUILDING = 4;

// a building knocked down by a disaster, left as rubble
export const DESTROYED = 8;

// the st word's bit for Make Historical (SIMGEOM.DLL 0x100245ca sets and clears it from the Query
// window's tick): the zone developers never rebuild or clear such a building (SIMRCI.DLL
// 0x10028f12), no lot takes it in (0x10033435) and the bulldozer leaves it (SIMGEOM 0x10013ddf)
export const HISTORICAL = 0x200;

export const isHistorical = (building) => !!building && !!(building.st & HISTORICAL);

// the valves of SC3ValveLayer.ini: what a building supplies and asks for
export const RESIDENTS = 3000;

export const FUN = 3001;

export const TRADE = 5001;

export const WORKERS = 7000;

export const FREIGHT = 8001;

export const SHOPS = 5000;

export const INDUSTRY = 8000;

// 'r', 'c' or 'i' for a residential, commercial or industrial building family, null for any other.
export const kindOfFam = (fam) =>
  fam >= 3000 && fam < 5000
    ? 'r'
    : fam >= 5000 && fam < 8000
      ? 'c'
      : fam >= 8000 && fam < 10000
        ? 'i'
        : null;

// 'r', 'c' or 'i' for a zone code, null for none.
export const kindOfZone = (z) =>
  z >= 1 && z <= 3 ? 'r' : z >= 5 && z <= 7 ? 'c' : z >= 9 && z <= 11 ? 'i' : null;

export const RCI = ['r', 'c', 'i'];

// ----- the port's own rules (not in the game's files; docs/systems/GROWTH-NOTES.md says what each
// rests on) -----
// a powered plant, building, line or zoned tile powers everything within this many tiles (measured
// on the bundled cities)
export const POWER_REACH = 5;

// a zone builds up to the game's MaxDistFromTransport + 1 tiles from a road, counting diagonal
// steps (measured)
export const ROAD_EXTRA = 1;

// The demand valves (demand.js; docs/systems/DEMAND-VALVES-NOTES.md).  Every valve of the game's
// runs from -VALVE_MOST to VALVE_MOST (SIMMISC.DLL 0x10026795 for the world's; the three the bars
// show have the same) and moves at most VALVE_STEP percent of its range in a month (SIMRCI.DLL
// 0x10042e89): 280 points.  The game's table of what a tax rate does to demand runs from 0% to
// TAX_TOP (SIMMISC.DLL 0x1000878d), past the slider's top.
export const VALVE_MOST = 2000;

export const VALVE_STEP = 7;

export const TAX_TOP = 22;

// The highest tax rate, in percent: the top of the game's slider as I remember it (not in the
// files or the manual).
export const TAX_MOST = 20;

// Land value (land-value.js, docs/systems/LAND-VALUE-NOTES.md).  The settings give what each
// building, tree and road adds, the value at the city's centre by population and what water adds.
// The game adds up the effects of everything standing in each square of 4 x 4 tiles, once for
// each tile it stands on, and smooths the squares twice (SIMRCI.DLL 0x1001d3f1, read with
// sc3kre's notes).  What a square ends with is a percentage of the tile's value without it, held
// between -150 and 150 (0x1001deca).
export const VALUE_SQUARE = 4;

export const VALUE_PASSES = 2;

export const VALUE_MOD_MOST = 150;

// Air and water pollution together that count as the heaviest for the people's health: where the
// Query window's words for pollution end (an estimate).
export const FILTHY = 3500;

export const TAX_RATE = 7; // percent; the game's opening rate for each kind of zone

// A month's tax from one kind of zone, as the game reckons it (SIMMISC.DLL 0x100090a7, read with
// sc3kre's notes, sc3kre re/analysis/LAND_VALUE.md): its rate in percent x its residents (or jobs),
// cut to a whole number, x the city's average land value (a whole number, never under
// MinAverageLV) x the kind's "transmogrifier" (35, 45, 50) x 0.0001 (0x1003c644, set in
// 0x100053bb), cut to whole dollars.  A year of it is 12 months, so the yearly constant is
// 1,000,000 / 12, about 83,333; the longplay's four budget windows then give an average land value
// of 40, 40, 55 and 74 for its town at 2,100, 12,467, 38,814 and 68,292 people
// (docs/systems/TAX-NOTES.md).
export const TAX_SCALE = 0.0001;

// The game's month of tax: rate in percent, residents or jobs, the average land value already
// raised to MinAverageLV, and the kind's transmogrifier.
export function monthTax(rate, units, average, transmogrifier) {
  return Math.trunc(
    Math.trunc((rate * units) / 100) * Math.floor(average) * transmogrifier * TAX_SCALE,
  );
}

// Ageing (docs/systems/AGEING-NOTES.md).  The lifespans are the game's.  That a plant or pump loses
// output in a straight line from the age its decline starts to nothing at the end of its life is
// read off five Query windows on the longplay (a coal plant aged 61 of 63 years made 981 of its
// 6,000, a pump aged 69 of 110 made 1,109 of its 1,500), and is what the game's code does
// (SIMUTIL.DLL 0x1000f771).  A pump's decline starts at half its life: the game's files give pumps
// no figure for it, its code sets the two side by side (SIMUTIL.DLL 0x1000e3c5).
export const PUMP_DECLINE = 0.5;

// Traffic (docs/systems/TRIPS-NOTES.md).  When the homes, shops and factories make their
// trips.  The game's traffic layer gives every zoned building one of four visitors, one for each of
// the first four weeks of a month, and runs them on the clock's weekly tier, which comes on Mondays
// (SIMCITY.DLL 0x1000aa4d, 0x100096f0).  A visitor goes on only when the day of the month over 7 is
// its week (SimTransit.dll 0x100097b9), so trips go out on the Mondays from the 1st to the 27th and
// on no other day, and a Monday takes the buildings of its week alone: the layer hands the four
// visitors out in turn, one building after another (0x10005283), so each building is visited on one
// Monday of the month.
const TRIP_WEEKS = 4;

// The week of the month the `date`th is in, as the visitors count it: 0 to 3 are theirs, 4 (from
// the 28th) nobody's.
export function tripWeek(date) {
  return Math.floor(date / 7);
}

// Whether day `day` of the calendar (a Julian day number), the `date`th of its month, is a day the
// buildings make their trips.  The game's day of the week is Monday when the day number is a
// multiple of 7.
export function tripDay(day, date) {
  return day % 7 === 0 && tripWeek(date) < TRIP_WEEKS;
}

// How many of the latest counted trips are remembered for the cars, buses, trains and people on
// the streets to follow (not the game's: its street life does not know the trips).
export const PATHS_KEPT = 600;
