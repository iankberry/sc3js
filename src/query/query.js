// SimCity 3000 Unlimited: what the game's Query window says about a tile.  No browser needed: the
// page lays the answer out, the checks read it.
//
// The window's words are the game's own.  They are in Apps/Res/Text/<language>/SC3StringsQuery.IXF,
// one text to a number, and this file names them by number only (0x02 is "Elevation:", 0x04
// "Powered:" and so on), so none of the game's text is written down here.
// Which rows the window has for which kind of thing was read off the Query windows of a recorded
// play-through, 160 of them (docs/ui/QUERY-WINDOW-NOTES.md lists them); the kinds that play-through
// never asks about get the rows the game's texts have for them.
//
// queryAt(sim, x, y, { underground }) returns
//   { what: 'building' | 'piece' | 'water' | 'trees' | 'land', x, y, tiles: [[x, y] ...], title,
//     name, status, picture: { typ, id } | null, building, rows: [{ id, label, value, tone, gap }]
//     }  (id is the number of the label's text)
// A row with gap set is one the game shows and this project has nothing behind yet (a library's
// books, a museum's visitors ...): the page says so rather than make a figure up.  tone 'bad' is a
// value the game writes in red.
// Crime and what a school or a hospital holds come from the services (services.js,
// docs/systems/BUDGET-DEPARTMENTS-NOTES.md); a police station's crimes, arrests and rating, a
// jail's inmates, a fire station's fires, calls and rating and a library's and a museum's grade
// from police.js (docs/systems/SERVICES-NOTES.md).  How readily a thing burns and what is left of a
// building that burnt down come from disasters/fire.js (docs/systems/FIRE-NOTES.md).
// A park's benches, a zoo's visitors, a ballpark's little league and a marina's boats come from
// sim/growth/parks.js (docs/systems/PARKS-NOTES.md).  The rows of the rewards, the deals, the
// landmarks, the airports, the seaports and the castle, and their Date Built, are laid out by
// own-rows.js from sim/city-hall/building-figures.js (docs/ui/QUERY-ROWS-NOTES.md).
import { FLORA_TYPE } from '../city/city.js';
import { isLinked } from '../city/neighbors.js';
import { TAG } from '../city/extension-overlay.js';
import { BURNT } from '../disasters/fire.js';
import { UNITS_A_TON } from '../sim/utilities/garbage.js';
import { IN_USE, LANDFILL_ZONE } from '../sim/utilities/landfill.js';
import { BALLPARK, MARINA, ZOO, isPark } from '../sim/growth/parks.js';
import { ABANDONED, BUILDING, DESTROYED, OCCUPIED, kindOfFam, kindOfZone } from '../sim/rules.js';
import { deptOf } from '../sim/services/services.js';
import { buildingOrigin } from '../sim/city-hall/building-figures.js';
import { PAYING_CLASSES, ownRows, queryClassKey } from './own-rows.js';
import { HIGHWAY_TILE, RAIL_TILE, ROAD_TILE } from '../sim/transport/traffic.js';

const Q_BLD = 0x57e;

// The neighbour the Query window names for a connection on the edge (SIMNTWRK.DLL 0x1000cf79): on
// the edge x = 0 neighbour 0, else on y = N - 1 neighbour 3, else on x = N - 1 neighbour 2, else 1.
// Its corners differ from the rule a connection is counted by (city/neighbors.js neighborOf).
const connectionSide = (N, x, y) => (x === 0 ? 0 : y === N - 1 ? 3 : x === N - 1 ? 2 : 1);

const Q_NET = 0xa317745f;

// How many metres one step of height is.  An estimate: the play-through's windows read 26, 52 and
// 78 Meters and nothing else, on land that every terrain in the game keeps 2, 4 and 6 steps above
// its sea, and a lake two steps deep reads "Depth: 26 Meters".
export const METRES_A_STEP = 13;

// The words the game has for how much, lowest first, as text numbers.
const WORDS = {
  landValue: [0x1c0, 0x09, 0x0a, 0x0b, 0x0c, 0x0d],
  crime: [0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x21],
  flammable: [0x23, 0x24, 0x25, 0x26, 0x27, 0x28],
  makes: [0x2a, 0x2b, 0x2c, 0x2d, 0x2e, 0x2f],
  air: [0x188, 0x189, 0x18a, 0x18b, 0x18c, 0x18d],
  foul: [0x18f, 0x190, 0x191, 0x192, 0x193, 0x194],
  spoils: [0x61, 0x62, 0x63, 0x64, 0x65],
  traffic: [0x3d, 0x3e, 0x3f, 0x40, 0x41],
  railUse: [0x44, 0x45, 0x46, 0x47, 0x48],
  subwayUse: [0x4a, 0x4b, 0x4c, 0x4d, 0x4e],
};

// Where one word gives way to the next.  All but the traffic's are estimates fitted to what the
// play-through shows:
//   land value   the bounds the game's zone developers use (SC3ZoneDeveloper.ini) between cheap and
//                dear land
//   pollution    a Waste to Energy Incinerator (2500 in SC3Pollution.ini) reads "Very High", an oil
//                plant (3500) and a coal plant (5000) "Hazardous", a microwave plant (none) "None"
//   flammability buildings whose number (property 0x6e) is 50 to 90 read "Low", 110 to 130 "Medium"
//   crime        the first word is for no crime at all; the next two bounds are the levels the
//                game's public safety adviser calls medium and high (20 and 40 in
//                Advisor-PublicSafety.ini); the two above are estimates, each twice the one before
//   traffic      the game's own (SimTransit.dll 0x1000b2c2): a road's, a highway's and a railway's
//                traffic reads "None" at 0, "Light" under 65, "Medium" under 130, "Heavy" under
//                180 and "Congested" from there; the subway's at 0, under 72, under 129, under 187
const STEPS = {
  traffic: [1, 65, 130, 180],
  subway: [1, 72, 129, 187],
  landValue: [35, 75, 150, 180, 225],
  pollution: [1, 1000, 2000, 2500, 3500],
  flammable: [1, 100, 140, 170, 190],
  crime: [1, 20, 40, 80, 160],
};

// The words for how well a police station and a fire station do their work, and the grades of a
// school, a college and a hospital (A first).
const RATING = { police: [0x8d, 0x8e, 0x8f, 0x90], fire: [0xa1, 0xa2, 0xa3, 0xa4] };

const GRADES = { school: 0xba, college: 0xcf, hospital: 0xae, library: 0xd9, museum: 0xe5 };

// A jail's conditions, good first (police.js jailConditions).
const CONDITIONS = [0x9a, 0x99, 0x98, 0x9b];

const ON_STRIKE = 0x186;

// The classes of building whose rows of their own are laid out below with the park's
// (sim/growth/parks.js).
const OWN_ROWS_ELSEWHERE = new Set(['park', 'zoo', 'ballpark', 'marina']);

const ZONE_TEXT = {
  0: 0x195,
  1: 0x0f,
  2: 0x10,
  3: 0x11,
  5: 0x12,
  6: 0x13,
  7: 0x14,
  9: 0x15,
  10: 0x16,
  11: 0x17,
  14: 0x19,
  15: 0x18,
  17: 0x1a,
};

export const POWER_LINE = new Set([12103, 12104, 17100, 17105, 17106, 17209]);

// rails, and a road, an avenue, a highway, their bridges and crossings: what the Query tool's
// sound tells apart (sound/buildings.js)
export const RAILS = new Set([17000, 17002, 17003, 17004, 16014]);

export const carries = (fam) =>
  (fam >= 16000 && fam <= 16016) || (fam >= 17202 && fam <= 17209) || fam === 17105;

const PIPE_FAM = 17300;

// the subway's tube, its wide stretch and the piece between the two
const SUBWAY_FAMS = new Set([17400, 17415, 17420]);

// How many of the steps a value has reached.
const grade = (v, steps) => {
  let i = 0;
  while (i < steps.length && v >= steps[i]) {
    i++;
  }
  return i;
};

// A whole number with commas.
const count = (n) => Math.round(n).toLocaleString('en-US');

// An amount in dollars.
const cash = (n) => '$' + count(n);

const seas = new WeakMap();

// the level of the sea: the commonest value in the city's water map, as the renderer takes it
function seaOf(city) {
  let known = seas.get(city);
  if (known === undefined) {
    const counts = new Uint32Array(256);
    for (const v of city.water) {
      counts[v]++;
    }
    known = 0;
    for (let i = 1; i < 256; i++) {
      if (counts[i] > counts[known]) {
        known = i;
      }
    }
    seas.set(city, known);
  }
  return known;
}

// Beyond the game: the row under the zone's that says a clean industry or farm zone grows only
// that (app/extensions.js).  Ours, so a name and not one of the game's numbers.
export const ZONE_TAG_ROW = 'zone-tag';

// The row a building that a user-made building stands in for ends with: "Architect:" (SEStringsUI
// 0x132) and the architect the override names, when it names one (SIMGEOM.DLL 0x1001d943, the
// base of every building's rows, adds it last).
export const ARCHITECT_ROW = 'architect';

// The row the zone layer adds under the zone's (its id in the game's window, SIMRCI.DLL
// 0x10035137).
export const WHY_ROW = 0x45e5f4d6;

// The texts of the reasons, by the number the zone developers answer with (sim/growth/developer.js
// WHY): [heading, reason] in the game's SEStringsUI table, the headings being 0x2c1 "Reason for
// Abandonment:" and 0x2c2 "Reason for Lack of Development:" (the jump table at 0x100353c5).
const WHY_TEXT = [
  [0x2c1, 0x2c5],
  [0x2c1, 0x2cb],
  [0x2c1, 0x2c3],
  [0x2c1, 0x2c7],
  [0x2c1, 0x2c8],
  [0x2c1, 0x2c9],
  [0x2c1, 0x2ca],
  [0x2c1, 0x2c4],
  [0x2c1, 0x2c5],
  [0x2c2, 0x2cc],
  [0x2c2, 0x2cb],
  [0x2c2, 0x2cd],
  [0x2c2, 0x2ce],
  [0x2c2, 0x2c7],
  [0x2c2, 0x2c8],
  [0x2c2, 0x2c9],
  [0x2c2, 0x2ca],
  [0x2c2, 0x2cf],
  [0x2c2, 0x2d1],
  // beyond the game (sim/growth/developer.js WHY.emptyPollution): a farm zone too foul for a farm
  [0x2c2, 0x2c4],
];

// The reason row for tile (x, y), as the zone layer gives it (SIMRCI.DLL 0x10035137): only on a
// zoned tile, and not under a building that is not abandoned.  The reason is the last one the
// tile's developer answered with (sim.whyAt); where none is kept, an abandoned building is put
// down to "Lack of chocolate sprinkles" and empty land to "Planets not aligned", as in the game,
// which keeps no reasons in its city files.  Returns { label, value } or null.
export function whyRow(sim, x, y) {
  const { city, editor } = sim;
  if (!city.zoneAt(x, y)) {
    return null;
  }
  const i = editor.buildingIndex[y * city.N + x];
  const building = i ? city.buildings[i - 1] : null;
  if (building && (building.st & 255) !== ABANDONED) {
    return null;
  }
  let why = sim.whyAt ? sim.whyAt(x, y) : 0;
  if (!why) {
    // the last of the game's own reasons, "Planets not aligned" (18)
    why = building ? 0 : 18;
  }
  const [heading, reason] = WHY_TEXT[why];
  const ui = editor.assets.uiText;
  const say = (id) => (ui && ui.get(id)) || '(text ' + id.toString(16) + ')';
  return { label: say(heading), value: say(reason) };
}

// What the game's Query tool says about tile (x, y): { name, status, rows, tiles } with the game's
// own texts and the simulation's figures. opts.underground asks about what lies under the ground.
export function queryAt(sim, x, y, opts = {}) {
  const editor = sim.editor;
  const city = sim.city;
  const assets = editor.assets;
  const N = city.N;
  const tuning = sim.tuning;
  if (!editor.inside(x, y)) {
    return null;
  }
  const text = (id) => assets.queryText.get(id) || '(text ' + id.toString(16) + ')';
  const fill = (id, ...v) => {
    let i = 0;
    return text(id)
      .replace(/%[sd]/g, () => v[i++])
      .replace(/%%/g, '%');
  };
  const rows = [];
  const row = (label, value, tone) =>
    rows.push({ id: label, label: text(label), value, tone: tone || '', gap: false });
  const word = (list, steps, v) =>
    text(WORDS[list][Math.min(WORDS[list].length - 1, grade(v, steps))]);
  const yes = (v) => text(v ? 0x05 : 0x06);
  const sea = seaOf(city);
  const metres = (z) => fill(0x03, count(Math.max(0, z - sea) * METRES_A_STEP));
  const k = y * N + x;
  // the name as the game shows it, in the language chosen (assets.buildingName)
  const nameOf = (typ, id) => assets.buildingName(typ, id);
  const out = {
    what: 'land',
    x,
    y,
    tiles: [[x, y]],
    title: text(0x01),
    name: '',
    status: '',
    picture: null,
    building: null,
    rows,
  };
  const elevation = (z) => row(0x02, metres(z));
  const powered = (on) => row(0x04, yes(on));
  const watered = (on) => row(0x07, yes(on));
  const airAt = (cx, cy) => row(0x187, word('air', STEPS.pollution, sim.airAt(cx, cy)));
  const foulAt = (cx, cy) => row(0x18e, word('foul', STEPS.pollution, sim.foulAt(cx, cy)));
  const landValue = (kind, cx, cy) =>
    row(
      0x08,
      word(
        'landValue',
        STEPS.landValue.map((v) => v + 1),
        sim.landValue(kind, cx, cy),
      ),
    );
  // the zone's row and, on a zoned tile, the reason it is empty or abandoned (whyRow)
  const zone = (cx, cy) => {
    row(0x0e, text(ZONE_TEXT[city.zoneAt(cx, cy)] || 0x195));
    // beyond the game: what the zone grows (our own words; the game has no such row)
    const tag = sim.zoneTag ? sim.zoneTag(cx, cy) : 0;
    if (tag) {
      rows.push({
        id: ZONE_TAG_ROW,
        label: 'Grows',
        value: tag === TAG.farm ? 'Farms only' : 'Clean industry only',
        tone: '',
        gap: false,
      });
    }
    const why = whyRow(sim, cx, cy);
    if (why) {
      rows.push({ id: WHY_ROW, label: why.label, value: why.value, tone: '', gap: false });
    }
  };
  const crime = (cx, cy) => {
    const i = grade(sim.crimeAt(cx, cy), STEPS.crime);
    row(0x1b, text(WORDS.crime[i]), i === 5 ? 'bad' : '');
  };
  // the landfill's two rows are for all landfill tiles of the city together
  const landfill = () => {
    const now = sim.landfillNow();
    row(0x10c, fill(0x10d, count(now.capacity / UNITS_A_TON)));
    row(0x10e, fill(0x10f, now.capacity ? Math.round((100 * now.held) / now.capacity) : 0));
  };

  // ----- a building -----
  const under = !!opts.underground;
  // Under the ground the game has a view for the pipes and one for the subway (opts.subway).  In
  // each the pump or the station on a tile is asked about; over any other building it is the pipe
  // or the tube beneath it.
  const tubes = under && !!opts.subway;
  const node = tubes ? editor.subwayNode(x, y) : editor.waterNode(x, y);
  const below = under && !node ? (tubes ? editor.subwayAt(x, y) : editor.pipeAt(x, y)) : null;
  const building = below ? null : editor.buildingAt(x, y);
  if (building) {
    const fam = building.fam;
    const state = building.st & 255;
    const width = building.w || 1;
    const depth = building.d || 1;
    const cx = building.x + (width >> 1);
    const cy = building.y + (depth >> 1);
    const kind = kindOfFam(fam);
    // the class of building the game's window has rows of its own for (own-rows.js), if any
    const ownKey = queryClassKey(assets, building.id);
    const ownKit = { row, text, fill, count, cash };
    out.what = 'building';
    out.building = building;
    out.x = building.x;
    out.y = building.y;
    out.tiles = [];
    for (let j = 0; j < depth; j++) {
      for (let i = 0; i < width; i++) {
        out.tiles.push([building.x + i, building.y + j]);
      }
    }
    // the picture is what the city view shows: a lawn or a yard with garbage on it has its piles
    const shown = assets.shownAs(building, sim.city.litterAt(building.x, building.y));
    // a name typed over in the Query window is the building's from then on
    // (game/frame/query-window.js)
    out.name =
      typeof building.name === 'string'
        ? building.name
        : nameOf(Q_BLD, building.id) || nameOf(Q_BLD, shown) || '';
    out.picture = { typ: Q_BLD, id: shown };
    let lit = false;
    for (const [tx, ty] of out.tiles) {
      if (sim.powered[ty * N + tx]) {
        lit = true;
      }
    }
    const wet = sim.wet(building);
    // what the building is paid a month: the game's optimal upkeep at its department's funding.  A
    // department under the funding its workers accept is on strike, which the window says under the
    // name.
    const dept = deptOf(fam);
    const paid = dept ? sim.funding[dept] / 100 : 1;
    const folk = sim.people();
    const upkeep = () => {
      const u = tuning.upkeep.get(fam);
      if (u) {
        row(0x86, fill(0x87, cash(u * paid)));
      }
      if (state === OCCUPIED && dept && sim.striking(dept)) {
        out.status = text(ON_STRIKE).trim();
      }
    };
    const basics = () => {
      elevation(building.z);
      powered(lit);
      watered(wet);
    };
    // A station's rating, by the game's own rule (police.js): a police station's by how well the
    // police cover the land round it, a fire station's by its pay.
    const rating = (which, figures) =>
      row(which === 'police' ? 0x8c : 0xa0, text(RATING[which][figures.rating]));
    const marks = (which) => text(GRADES[which] + (lit ? folk.grades[which] : 4));
    const span = sim.span(building);
    const age = sim.age(building);
    const vigour = sim.vigour(building);
    const aged = () => {
      if (!span || age === null) {
        return;
      }
      row(0x1b5, fill(0x1b6, Math.floor(age), Math.round(span.life / 12)));
      if (vigour <= 0) {
        out.status = text(0x197).trim();
      } else if (age * 12 > span.decline) {
        out.status = text(0x196).trim();
      }
    };
    // A power plant, a garbage burner, a recycling center or a business deal whose last trip got
    // nowhere says so under its name, in place of its age (SIMUTIL.DLL 0x1000a6d9, SIMECO.DLL
    // 0x10001787 and 0x10003779, the deals' classes in SIMMISC.DLL: the traffic layer's slot 0x68
    // giving 1 for the building's tile, asked only of a building in use, before the age).
    const noAccess = () => {
      if (state === OCCUPIED && building.trip === false) {
        out.status = text(0x1b8).trim();
      }
    };
    const makes = () => {
      const a = tuning.air.get(fam);
      const v = a ? a[0] : 0;
      const i = grade(v, STEPS.pollution);
      row(0x29, text(WORDS.makes[i]), i === 5 ? 'bad' : '');
    };
    const plant = () => {
      const full = tuning.power.get(fam);
      const now = sim.output.get(building) || 0;
      row(0x198, fill(0x1b7, count(full)));
      row(0x56, fill(0x57, count(now)));
      // its share of what its grid uses (sim/utilities/grids.js), shown up to what it makes
      row(0x58, fill(0x57, count(Math.min(now, sim.plantLoad(building)))));
    };
    // A burner's setting is what it takes in a day, in tenths of a ton: the window shows the
    // tons of a month of 30 days.  Usage is what it took last month (sim/utilities/garbage.js).
    const burner = () => {
      const full = (30 * tuning.holds.burns.get(fam)) / UNITS_A_TON;
      row(0x1ab, fill(0x77, count(full)));
      row(0x76, fill(0x77, count(sim.burnerRoom(building) / UNITS_A_TON)));
      row(0x58, fill(0x77, count((sim.burnt.get(building) || 0) / UNITS_A_TON)));
    };
    // rubble: what it costs to clear
    if (state === DESTROYED || state === BURNT || (fam >= 15410 && fam <= 15421)) {
      out.status = state === DESTROYED || state === BURNT ? text(0xc7).trim() : '';
      const c = editor.bulldozeCost([[building.x, building.y]]);
      if (c !== null) {
        row(0x31, cash(c));
      }
      return out;
    }
    if (state === BUILDING) {
      out.status = text(0xc4).trim();
    } else if (state === ABANDONED) {
      out.status = text(0xc5).trim();
    } else if (
      city.zoneAt(building.x, building.y) === LANDFILL_ZONE &&
      !(city.garbageWord(building.x, building.y) & IN_USE)
    ) {
      // a heap on landfill no longer in use (SIMUI.DLL 0x10010c39: a building on a tile of the
      // landfill's zone whose garbage word lacks the bit in use, the pollution layer's slot 0x104,
      // SIMECO.DLL 0x100093c5)
      out.status = text(0x1b4).trim();
    }
    if (kind || (fam >= 15100 && fam < 15400)) {
      // a home, a shop, a factory, a farm, and the lawns and parking lots of their lots
      elevation(building.z);
      landValue(kind || kindOfZone(city.zoneAt(building.x, building.y)) || 'r', cx, cy);
      zone(building.x, building.y);
      powered(lit);
      watered(wet);
      crime(cx, cy);
      row(0x22, word('flammable', STEPS.flammable, sim.flammability(building)));
      airAt(cx, cy);
      foulAt(cx, cy);
    } else if (fam === 12853) {
      // burns garbage and makes power: both sets of rows
      aged();
      noAccess();
      elevation(building.z);
      makes();
      burner();
      plant();
    } else if (tuning.power.has(fam)) {
      // a power plant has no "Powered" row
      aged();
      noAccess();
      elevation(building.z);
      makes();
      plant();
    } else if (tuning.water.make.has(fam)) {
      // a pump, a tower, a desalinization plant
      const full = tuning.water.make.get(fam);
      const now = sim.output.get(building) || 0;
      aged();
      elevation(building.z);
      powered(lit);
      row(0x180, fill(0x5f, count(full)));
      row(0x5e, fill(0x5f, count(now)));
      // its share of what the pipes joined to it used (survey.js flow)
      row(0x58, fill(0x5f, count((sim.waterUse && sim.waterUse.get(building)) || 0)));
      // the pollution of the water under it, which is what takes from its output: none up to 1,
      // then a word for each quarter of the pollution at which it gives nothing (SIMUTIL.DLL
      // 0x10010830)
      const foul = sim.foulAt(building.x, building.y);
      row(
        0x60,
        text(
          WORDS.spoils[
            foul <= 1 ? 0 : Math.min(4, 1 + Math.trunc((4 * foul - 1) / tuning.foulMost))
          ],
        ),
      );
    } else if (fam === 12820) {
      // a water treatment plant: what it can take off the water in a day at its best and today,
      // and what it took a day in the last month (water-pollution.js)
      const treats = sim.treatmentFigures(building);
      aged();
      elevation(building.z);
      powered(lit);
      row(0x180, fill(0x5f, count(tuning.holds.treats)));
      row(0x5e, fill(0x5f, count(treats.capacity)));
      row(0x58, fill(0x5f, count(treats.usage)));
      row(0x73, text(sim.piped(building) ? 0x74 : 0x75));
    } else if (fam === 12852) {
      aged();
      noAccess();
      elevation(building.z);
      powered(lit);
      makes();
      burner();
    } else if (fam === 12851) {
      aged();
      noAccess();
      elevation(building.z);
      powered(lit);
      const recycler = sim.recyclerFigures(building);
      row(0x1ae, text(recycler.adequate ? 0x1af : 0x1b0), recycler.adequate ? '' : 'bad');
      row(0x1b1, fill(0x1b2, count(recycler.jugs)));
    } else if (fam === 12850) {
      // a heap on a landfill tile
      elevation(building.z);
      landfill();
    }
    // schools, hospitals and colleges answer for all of their kind in the city together, as the
    // game's window does
    else if (fam === 13010) {
      basics();
      row(0xb3, count(folk.desks));
      row(0xb5, count(folk.students));
      row(0xb7, count(folk.teachers));
      row(0xb9, marks('school'));
      upkeep();
    } else if (fam === 13310) {
      basics();
      upkeep();
      row(0xab, count(folk.doctors));
      row(0xa9, count(folk.patients));
      row(0xa7, count(folk.beds));
      row(0xad, marks('hospital'));
    } else if (fam === 13873) {
      basics();
      row(0xc8, count(folk.seats));
      row(0xca, count(folk.undergrads));
      row(0xcc, count(folk.professors));
      row(0xce, marks('college'));
      upkeep();
    } else if (fam === 14130) {
      // a library's books, books in circulation and grade, by the game's formulas (police.js)
      const shelf = sim.libraryFigures();
      basics();
      row(0xd4, fill(0xd5, count(shelf.books)));
      row(0xd6, fill(0xd7, count(shelf.circulation)));
      row(0xd8, text(GRADES.library + sim.shelfGrade(building)));
      upkeep();
    } else if (fam === 14140) {
      // a museum's attendance last year, grade and dinosaur bones, by the game's formulas
      const show = sim.museumFigures();
      basics();
      row(0xde, fill(0xdf, count(show.attendance)));
      row(0xe4, text(GRADES.museum + sim.shelfGrade(building)));
      row(0xe0, fill(0xe1, count(show.bones)));
      upkeep();
    } else if (fam === 13881) {
      // a jail: its inmates and what that does to its conditions (police.js)
      basics();
      row(0x93, count(sim.inmatesOf(building)));
      row(0x95, count(tuning.holds.cells));
      row(0x97, text(CONDITIONS[sim.jailConditions(building)]));
      upkeep();
    } else if (fam === 13130) {
      // crimes and arrests a month round the station and its rating, by the game's formulas
      // (police.js)
      const figures = sim.policeFigures(building);
      basics();
      row(0x88, fill(0x89, count(figures.crimes)));
      row(0x8a, fill(0x8b, count(figures.arrests)));
      rating('police', figures);
      upkeep();
      row(0x91, fill(0x92, count(sim.donutsEaten(building, figures.crimes))));
    } else if (fam === 13002) {
      // fires and calls a month round the station and its rating, by the game's formulas
      // (police.js)
      const figures = sim.fireFigures(building);
      basics();
      row(0x9c, fill(0x9d, count(figures.fires)));
      row(0x9e, fill(0x9f, count(figures.calls)));
      rating('fire', figures);
      upkeep();
      row(0xa5, fill(0xa6, count(sim.dalmatianSpots(building))));
    } else if (fam === 12360 || fam === 12361) {
      basics();
      // Service Quality (SimTransit.dll 0x1000cd1d): "Poor" while the transit workers strike (the
      // traffic layer's +0x108 is 1); else by the station's byte +0x3c, Poor under 40, Fair under
      // 80, Good under 100, Excellent from 100.  The byte is set to 100 when the station is made
      // (0x1000ca1d) and nothing in the game changes it, so a station that runs is Excellent.
      row(0x181, text(sim.striking('transit') ? 0x185 : 0x182));
      row(0x37, fill(0x38, count(sim.passengersADay(x, y))));
      upkeep();
    } else if (fam === 12210 || fam === 12230) {
      basics();
      row(0x37, fill(0x38, count(sim.passengersADay(x, y))));
      upkeep();
    } else if (ownKey && !OWN_ROWS_ELSEWHERE.has(ownKey)) {
      // a reward, a business deal, a landmark, an airport's or a seaport's buildings, the castle:
      // the rows of the building's class (own-rows.js), then the day it was built
      basics();
      if (PAYING_CLASSES.has(ownKey)) {
        noAccess();
      }
      if (fam === 14600) {
        const team = building.texts && [...building.texts.values()][0];
        if (team) {
          row(0x1ad, team);
        }
      }
      ownRows(sim, building, ownKey, ownKit, {
        cityName: (city.choices && city.choices.name) || opts.cityName || '',
        origin: ownKey === 'landmark' ? buildingOrigin(assets, building.id) : '',
        // a business deal: what it pays the city this month, nothing while its building does
        // not work (sim/city-hall/rewards.js), as the play-through's prison read "Monthly Income:
        // $0" until it had water
        income: () => {
          const deal = sim.rewards && sim.rewards.get(fam);
          row(0x118, fill(0x119, cash(deal && sim.dealPays(deal) ? deal.amount : 0)));
        },
      });
    } else if (isPark(fam) || fam === ZOO || fam === MARINA) {
      // parks and places to play (sim/growth/parks.js).  The game has a window of its own for a
      // ballpark, a zoo and a marina; a ballpark counts as park land in the others' acres
      basics();
      if (fam === BALLPARK) {
        row(0xf2, fill(0xf3, count(sim.littleLeaguers(building))));
      } else if (isPark(fam)) {
        row(0xea, fill(0xeb, count(sim.parkAcres())));
        row(0xec, fill(0xed, count(sim.benchesInUse(building))));
      } else if (fam === ZOO) {
        const zoo = sim.zooFigures(building);
        row(0xee, fill(0xef, count(zoo.attendance)));
        row(0xf0, fill(0xf1, count(zoo.manure)));
      } else if (fam === MARINA) {
        row(0xf4, fill(0xf5, count(sim.boatsBerthed(building))));
      }
    } else {
      basics();
    }
    // Customize Your City: whether the window offers Replace (the game asks SIMINIT.DLL's list,
    // SIMUI.DLL 0x10063fbc) and, for a building a user-made one stands in for, its architect
    out.replaceable = !!assets.isReplaceable && assets.isReplaceable(building.id);
    const user = assets.replacementOf ? assets.replacementOf(building.id) : null;
    if (user && user.architect) {
      rows.push({
        id: ARCHITECT_ROW,
        label: (assets.uiText && assets.uiText.get(0x132)) || 'Architect:',
        value: user.architect,
        tone: '',
        gap: false,
      });
    }
    return out;
  }

  // ----- a road, a railway, a power line; under the ground the subway or a pipe -----
  const piece = under ? below : editor.pieceAt(x, y);
  if (piece) {
    const occupant = assets.occupant(Q_NET, piece.id);
    const f = occupant && occupant.get(0x65);
    const fam = f ? f[0] : 0;
    out.what = 'piece';
    out.name = nameOf(Q_NET, piece.id);
    // a bridge reads as the water it crosses
    elevation(Math.max(city.landAt(x, y), editor.wet(x, y) ? city.waterAt(x, y) : 0));
    // The traffic, in the game's words and one row of them (SimTransit.dll 0x1000b2c2): a piece
    // with a road on it reads the road's traffic, or else one with a highway the highway's, or
    // else one with rails "Rail Usage:", or else the tube the subway's.  So a level crossing
    // reads as a road and says nothing of its trains.  While the transit workers are on strike
    // the rails and the tube read "None".
    const usage = (list, v, steps = STEPS.traffic) => {
      const i = grade(v, steps);
      return [text(WORDS[list][i]), i === 4 ? 'bad' : ''];
    };
    const flags = under ? 0 : sim.pieceFlags(piece.id);
    const idle = sim.striking('transit');
    if (flags & ROAD_TILE) {
      row(0x3c, ...usage('traffic', sim.trafficAt(x, y)));
    } else if (flags & HIGHWAY_TILE) {
      row(0x3c, ...usage('traffic', sim.trafficAt(x, y, 1)));
    } else if (flags & RAIL_TILE) {
      row(0x43, ...usage('railUse', idle ? 0 : sim.trafficAt(x, y)));
    } else if (SUBWAY_FAMS.has(fam)) {
      row(0x49, ...usage('subwayUse', idle ? 0 : sim.trafficAt(x, y, 2), STEPS.subway));
    }
    if (POWER_LINE.has(fam)) {
      powered(!!sim.powered[k]);
    }
    if (fam === PIPE_FAM) {
      watered(sim.watered[k] === 1);
    }
    // a piece the city has connected to a neighbour: which (SIMNTWRK.DLL 0x1000ceef)
    const kinds = under
      ? [SUBWAY_FAMS.has(fam) ? 'subway' : fam === PIPE_FAM ? 'pipes' : '']
      : [
          flags & ROAD_TILE ? 'road' : '',
          flags & HIGHWAY_TILE ? 'highway' : '',
          flags & RAIL_TILE ? 'rail' : '',
          POWER_LINE.has(fam) ? 'power' : '',
        ];
    const neighbours = city.neighbors;
    if (neighbours && kinds.some((kind) => kind && isLinked(neighbours, kind, x, y))) {
      const there = neighbours.list[connectionSide(N, x, y)];
      if (there && there.name) {
        row(0x54, there.name);
      }
    }
    return out;
  }

  // ----- open water -----
  if (editor.wet(x, y)) {
    let land = 255;
    let level = 0;
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      land = Math.min(land, city.landAt(x + dx, y + dy));
      level = Math.max(level, city.waterAt(x + dx, y + dy));
    }
    out.what = 'water';
    // salt water where the pollution layer's word for the square has its salt bit (SIMUI.DLL
    // 0x10010ec8 asks the layer's slot 20, SIMECO.DLL 0x10008d90: bit 30)
    out.name = text(sim.saltAt(x, y) ? 0xc3 : 0xc2);
    row(0x17f, fill(0x03, count(Math.max(1, level - land) * METRES_A_STEP)));
    airAt(x, y);
    foulAt(x, y);
    return out;
  }

  // ----- trees, and bare land, zoned or not -----
  // Each size of each kind of tree is an entry in the game's table with a name and a flammability
  // of its own, as a building is, so the window names the trees and shows their picture.  The
  // play-through never asks about a tree: the rows are the ground's.  The name is the game's text
  // for the record, which each tree set has of its own (docs/systems/TREES-NOTES.md).
  const treeId = city.treeIdAt(x, y);
  const tree = treeId === null ? null : assets.occupant(FLORA_TYPE, treeId);
  const gameName = tree && tree.get(0x64);
  if (gameName && gameName[0]) {
    out.what = 'trees';
    out.name = assets.buildingName(FLORA_TYPE, treeId);
    out.picture = { typ: FLORA_TYPE, id: treeId };
  } else {
    out.name = text(0xc1);
  }
  elevation(city.landAt(x, y));
  landValue(kindOfZone(city.zoneAt(x, y)) || 'r', x, y);
  zone(x, y);
  if (city.zoneAt(x, y) === LANDFILL_ZONE) {
    landfill();
  }
  powered(!!sim.powered[k]);
  watered(sim.watered[k] === 1);
  crime(x, y);
  const burns = out.what === 'trees' && sim.treeFlammability(x, y);
  row(
    0x22,
    burns
      ? word('flammable', STEPS.flammable, burns)
      : text(WORDS.flammable[treeId === null ? 0 : 1]),
  );
  airAt(x, y);
  foulAt(x, y);
  return out;
}
