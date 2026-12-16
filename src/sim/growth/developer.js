// The zone developers: once in every 30 days each zoned tile is looked at, and what stands there
// is begun, finished, rebuilt, abandoned or filled again by the game's own rules and odds.  Read
// from SIMRCI.DLL with sc3kre's notes (sc3kre re/analysis/ZONE_REDEVELOPMENT.md, BUILDING_PICK.md,
// LOT_SHAPES.md 11); docs/systems/ZONE-DEVELOPER-NOTES.md says what each part rests on and which
// parts are estimates.
import { TAG } from '../../city/extension-overlay.js';
import { BLD_CLS, BLD_FLAGS, BLD_TYP } from '../../edit/tables.js';
import { LITTER_FLAG } from '../utilities/garbage.js';
import { LANDFILL_ZONE } from '../utilities/landfill.js';
import {
  ABANDONED,
  BUILDING,
  OCCUPIED,
  ROAD_EXTRA,
  VALVE_MOST,
  isHistorical,
  kindOfZone,
} from '../rules.js';

// Why a tile was abandoned or is left empty: the number a zone's developer answers with when it
// has looked at a tile (SIMRCI.DLL 0x10028f12 and its two twins), which the zone layer keeps for
// every tile of the map (0x1003372a writes 1 to 18 into its grid at +0x18c; 0 changes nothing) and
// the Query window shows (0x10035137, texts SEStringsUI 0x2c3 to 0x2d1; query/query.js).  1 to 8
// are reasons for abandonment, 9 to 18 for an empty zone.  The game never saves the grid.
export const WHY = {
  radiation: 1,
  value: 2,
  demand: 3,
  power: 4,
  water: 5,
  transport: 6,
  pollution: 7,
  // 8, "Lack of chocolate sprinkles", is never sent: the Query window gives it to an abandoned
  // building whose tile holds no reason (one abandoned before the city was opened)
  small: 9,
  emptyRadiation: 10,
  tooCheap: 11,
  tooDear: 12,
  noDemand: 13,
  emptyPower: 14,
  emptyWater: 15,
  emptyTransport: 16,
  noCoast: 17,
  planets: 18,
  // Beyond the game (app/extensions.js, the clean industry and farm zones): a farm zone left
  // empty because its air or water is too foul for a new farm, "Reason for Lack of Development:"
  // with the game's own "Pollution levels are too high" (which the game gives only to abandoned
  // buildings).  Never answered with the extension off.
  emptyPollution: 19,
};

// the valve each kind of zone grows by (SC3ZoneLayer.ini [ZoneDeveloperDescriptions])
export const DEVELOPER_VALVE = { r: 3000, c: 5000, i: 8000 };

// A pass over the whole map takes this many days: the zone layer hands W x H / 30 tiles a day to
// the developers (SIMRCI.DLL 0x100314f0, 0x1003372a), in an order shuffled for the pass
// (0x100318e8, 0x10033d91).
export const ZONE_PASS_DAYS = 30;

// The farm's lot class (the industrial developer keeps it apart: 0x10017fc0, class 0x2454).
export const FARM = 9300;

// What each of the game's developer rules does, by its class id (the rule bodies are listed in
// sc3kre re/analysis/LOT_SHAPES.md 11.1).  'block' fills the block cell by cell (0x10020762;
// 0x10026b01 is the same without the test of each cell's road, `anyRoad`); 'corners' first puts a
// large building in each corner with road along both its sides (0x10027699), then fills the rest
// as 'block' does, by the same rule's chance of a building; 'rows' are the row houses with their
// gardens (0x1002a1af, `rowHouses`); 'large', 'three' and 'farm' are the other fixed layouts (a
// fenced lot round one building, `largeLot`; two or three copies of one building, `threeLot`; a
// farm and its fields, `farmLot`).
const RULE_KINDS = new Map([
  ['0xa22653c0', { kind: 'block', anyRoad: true }],
  ['0x822c9d13', { kind: 'block' }],
  ['0x422b55f2', { kind: 'block' }],
  ['0x822c9d24', { kind: 'block' }],
  ['0xc22c9d34', { kind: 'block' }],
  ['0x822c9d62', { kind: 'block' }],
  ['0x422c9d52', { kind: 'block' }],
  ['0x222c9d00', { kind: 'corners' }],
  ['0x622c9d42', { kind: 'corners' }],
  ['0x61f44687', { kind: 'rows' }],
  ['0xe22f4a83', { kind: 'large' }],
  ['0x630ea608', { kind: 'three' }],
  ['0xa2c1eda3', { kind: 'farm' }],
]);

// The farm's sides where SC3Tune.ini does not give them (the rule's own numbers, FARM_RULE).
const FIXED_SIDES = { farm: [8, 18] };

// The large lot (SIMRCI.DLL 0x10011721 and its family's loader 0x10011078): the demand it asks, in
// tenths of the valve's top; its least side and the side it is cut to; the layout flags that sort
// its family (the corners' bits, the edges' bits with the mark of their common piece, 0x100 inside
// with 0x400 marking the common inside piece); the pairs of lists that stand in for each other;
// the draws for an edge's once-only piece and the rare inside piece, in 100.
const LARGE_LOT = {
  tenths: 1,
  least: 4,
  most: 6,
  corners: { topLeft: 0x1, bottomRight: 0x2, bottomLeft: 0x4, topRight: 0x8 },
  edges: {
    top: { bit: 0x10, mark: 0x400 },
    left: { bit: 0x20, mark: 0x800 },
    right: { bit: 0x40, mark: 0x800 },
    bottom: { bit: 0x80, mark: 0x400 },
  },
  inside: 0x100,
  common: 0x400,
  lists: [
    'topLeft',
    'bottomRight',
    'bottomLeft',
    'topRight',
    'left',
    'bottom',
    'top',
    'right',
    'leftOnce',
    'bottomOnce',
    'topOnce',
    'rightOnce',
    'centre',
    'inside',
    'insideRare',
  ],

  pairs: [
    ['topLeft', 'bottomRight'],
    ['bottomLeft', 'topRight'],
    ['left', 'right'],
    ['leftOnce', 'rightOnce'],
    ['top', 'bottom'],
    ['topOnce', 'bottomOnce'],
  ],
  oncePct: 20,
  rarePct: 5,
};

// The tiles of a row (y, from x a to x b) or a column (x, from y a to y b), ends included.
const row = (y, a, b) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, y]);
const col = (x, a, b) => Array.from({ length: b - a + 1 }, (_, i) => [x, a + i]);
// The tiles of a square of side n from its corner of least x and y, column by column.
const square = (x, y, n) => Array.from({ length: n }, (_, i) => col(x + i, y, y + n - 1)).flat();

// Three of a kind's layouts (SIMRCI.DLL 0x10012715, 0x10012ab3, 0x1001305a), drawn below 33, 66
// and 100 in 100.  `fits` is the block's test before any side is tried; `plan` the layout against
// side or corner 0 to 3 (the top or top left, then round by the right) where the road along it
// allows, as the steps the game puts them up in: a copy of the building (turned half round where
// `turn` is 2) or fillers on the tiles listed; null where it does not fit there.  The block's
// sides are counted as road along the outside of them (`road`, ZoneLayer 0x100331a1): the second
// layout's sides count every tile of it, the third's all but one of its 2n + 1, so a straight road
// right along them is refused (as the game's code has it, and as its cities show).
const THREE_LAYOUTS = [
  {
    // an L of three in a square 2n a side at a corner with road along both its sides, fillers in
    // the square's inner quarter
    below: 33,
    fits: (n, wide, deep) => wide >= 2 * n && deep >= 2 * n,
    plan(side, n, { x0, y0, x1, y1 }, road) {
      const m = 2 * n;
      const corner = [
        () =>
          road('left', y0, y0 + m - 1) === m &&
          road('top', x0, x0 + m - 1) === m && [
            [x0, y0],
            [x0, y0 + n],
            [x0 + n, y0],
            [x0 + n, y0 + n],
          ],
        () =>
          road('top', x1 - m + 1, x1) === m &&
          road('right', y0, y0 + m - 1) === m && [
            [x1 - m + 1, y0],
            [x1 - n + 1, y0],
            [x1 - n + 1, y0 + n],
            [x1 - m + 1, y0 + n],
          ],
        () =>
          road('right', y1 - m + 1, y1) === m &&
          road('bottom', x1 - m + 1, x1) === m && [
            [x1 - m + 1, y1 - n + 1],
            [x1 - n + 1, y1 - n + 1],
            [x1 - n + 1, y1 - m + 1],
            [x1 - m + 1, y1 - m + 1],
          ],
        () =>
          road('bottom', x0, x0 + m - 1) === m &&
          road('left', y1 - m + 1, y1) === m && [
            [x0, y1 - m + 1],
            [x0, y1 - n + 1],
            [x0 + n, y1 - n + 1],
            [x0 + n, y1 - m + 1],
          ],
      ][side]();
      if (!corner) {
        return null;
      }
      const [a, b, c, [qx, qy]] = corner;
      return [
        { x: a[0], y: a[1] },
        { x: b[0], y: b[1] },
        { x: c[0], y: c[1] },
        { fill: square(qx, qy, n) },
      ];
    },
  },
  {
    // three in a row along a side with road all along its 3n tiles: the middle one against the
    // road and turned, the two beside it set back a tile or the other way round, fillers in the
    // tiles left of the strip n + 1 deep
    below: 66,
    fits: (n, wide, deep) => (wide >= n + 1 || deep >= n + 1) && (wide >= 3 * n || deep >= 3 * n),
    plan(side, n, { x0, y0, x1, y1, wide, deep }, road) {
      const m = 3 * n;
      const across = side % 2 === 0 ? wide >= m && deep >= n + 1 : deep >= m && wide >= n + 1;
      if (!across) {
        return null;
      }
      if (side === 0 && road('top', x0, x0 + m - 1) === m) {
        return [
          { fill: [...row(y0, x0, x0 + n - 1), ...row(y0, x0 + 2 * n, x0 + m - 1)] },
          { fill: row(y0 + n, x0 + n, x0 + 2 * n - 1) },
          { x: x0, y: y0 + 1 },
          { x: x0 + n, y: y0, turn: 2 },
          { x: x0 + 2 * n, y: y0 + 1 },
        ];
      }
      if (side === 1 && road('right', y0, y0 + m - 1) === m) {
        return [
          { x: x1 - n, y: y0 },
          { x: x1 - n + 1, y: y0 + n, turn: 2 },
          { x: x1 - n, y: y0 + 2 * n },
          { fill: [...col(x1, y0, y0 + n - 1), ...col(x1, y0 + 2 * n, y0 + m - 1)] },
          { fill: col(x1 - n, y0 + n, y0 + 2 * n - 1) },
        ];
      }
      if (side === 2 && road('bottom', x1 - m + 1, x1) === m) {
        const xs = x1 - m + 1;
        return [
          { fill: [...row(y1 - n, xs, x1 - 2 * n), ...row(y1 - n, x1 - n + 1, x1)] },
          { fill: row(y1, x1 - 2 * n + 1, x1 - n) },
          { x: xs, y: y1 - n + 1 },
          { x: xs + n, y: y1 - n, turn: 2 },
          { x: xs + 2 * n, y: y1 - n + 1 },
        ];
      }
      if (side === 3 && road('left', y1 - m + 1, y1) === m) {
        const ys = y1 - m + 1;
        return [
          { x: x0, y: ys },
          { x: x0 + 1, y: ys + n, turn: 2 },
          { x: x0, y: ys + 2 * n },
          { fill: [...col(x0 + n, ys, y1 - 2 * n), ...col(x0 + n, y1 - n + 1, y1)] },
          { fill: col(x0, y1 - 2 * n + 1, y1 - n) },
        ];
      }
      return null;
    },
  },
  {
    // two against a side, the second turned, a line of fillers between them
    below: 100,
    fits: (n, wide, deep) => (wide >= n || deep >= n) && (wide >= 2 * n + 1 || deep >= 2 * n + 1),
    plan(side, n, { x0, y0, x1, y1, wide, deep }, road) {
      const m = 2 * n;
      const across = side % 2 === 0 ? wide >= m + 1 && deep >= n : deep >= m + 1 && wide >= n;
      if (!across) {
        return null;
      }
      if (side === 0 && road('top', x0, x0 + m) === m) {
        return [
          { x: x0, y: y0 },
          { fill: col(x0 + n, y0, y0 + n - 1) },
          { x: x0 + n + 1, y: y0, turn: 2 },
        ];
      }
      if (side === 1 && road('right', y0, y0 + m) === m) {
        return [
          { x: x1 - n + 1, y: y0 },
          { fill: row(y0 + n, x1 - n + 1, x1) },
          { x: x1 - n + 1, y: y0 + n + 1, turn: 2 },
        ];
      }
      if (side === 2 && road('bottom', x1 - m, x1) === m) {
        return [
          { x: x1 - m, y: y1 - n + 1 },
          { fill: col(x1 - n, y1 - n + 1, y1) },
          { x: x1 - n + 1, y: y1 - n + 1, turn: 2 },
        ];
      }
      if (side === 3 && road('left', y1 - m, y1) === m) {
        return [
          { x: x0, y: y1 - m },
          { fill: row(y1 - n, x0, x0 + n - 1) },
          { x: x0, y: y1 - n + 1, turn: 2 },
        ];
      }
      return null;
    },
  },
];

// The farm rule's four numbers where SC3Tune.ini lacks them (SIMRCI.DLL 0x100571d0 to 0x100571dc:
// least side, most side, the foulest air and water along its edges), and the zones the ring round
// a farm may hold (0x10001645: none, the three light zones, and 22).
const FARM_RULE = [8, 18, 450, 450];
const FARM_RING_ZONES = new Set([0, 1, 5, 9, 22]);

// The row houses' rule (SIMRCI.DLL 0x1002a1af): a block of 6 or more each way, an even number,
// cut to 8 from its first corner; the demand it asks, in fiftieths of the valve's top; the places
// of its family's buildings by their layout flags (the family's loader 0x10029dea: a 2 x 2 member
// with bit 1, 2, 4 or 8 in a corner, with 0x10 to 0x80 along an edge; a 1 x 1 with 0x100 in the
// middle).  A place with nothing of its own takes its opposite's (0x1002a0bd); a family short of
// both, or of middle pieces, gives the rule nothing to build.
const ROW_HOUSES = {
  least: 6,
  most: 8,
  fiftieths: 1,
  corners: { topLeft: 0x1, bottomRight: 0x2, bottomLeft: 0x4, topRight: 0x8 },
  edges: { top: 0x10, left: 0x20, right: 0x40, bottom: 0x80 },
  middle: 0x100,
};

// Methods of Sim (see ./sim.js).
export const developing = {
  // A whole number from 0 to n - 1, as the game's RandomUint32Uniform gives (0 for n of 0).
  roll(n) {
    return n > 0 ? Math.floor(this.rnd() * n) : 0;
  },

  // The developer of a zone code, or null where none grows homes, shops or industry: its kind, its
  // lot classes ({ cls, density, min, max, group }: the land value each is built for), the lowest
  // and highest land value any class is built for, its rules and its figures.
  developerOf(zone) {
    if (!this.developers) {
      this.developers = new Map();
    }
    if (this.developers.has(zone)) {
      return this.developers.get(zone);
    }
    const { tuning } = this;
    const kind = kindOfZone(zone);
    const steps = tuning.zones.get(zone);
    let dev = null;
    if (kind && steps && steps.length) {
      // the classes in the order the game's pickers go through them: by density, and in the
      // order the file gives within one density (a multimap keyed by density, 0x10028ce0)
      const classes = steps
        .map((s, i) => ({
          cls: s.fam,
          density: s.stage,
          min: s.from,
          max: s.to,
          group: s.group,
          i,
        }))
        .sort((a, b) => a.density - b.density || a.i - b.i);
      const records = new Map(classes.map((c) => [c.cls, c]));
      const rules = (tuning.rules.get(zone) || [])
        .map((rule) => ({ ...rule, ...RULE_KINDS.get(rule.clsid) }))
        .filter((rule) => rule.kind);
      dev = {
        zone,
        kind,
        classes,
        records,
        // by lowest land value, for the richer picker (a multimap keyed by it)
        byValue: classes.slice().sort((a, b) => a.min - b.min || a.i - b.i),
        lo: Math.min(...classes.map((c) => c.min)),
        hi: Math.max(...classes.map((c) => c.max)),
        rules,
        figures: tuning.developer[kind],
      };
    }
    this.developers.set(zone, dev);
    return dev;
  },

  // How far from a road a lot of this kind may be: the game's MaxDistFromTransport, one more with
  // the shuttle service ordinance (the developers ask the ordinance 0xa2bf1de5), and the tile the
  // build has always added for diagonal steps (ROAD_EXTRA).
  developerReach(kind) {
    return this.tuning.reach[kind] + ROAD_EXTRA + (this.enacted('shuttle') ? 1 : 0);
  },

  // ----- the lot classes (SIMRCI.DLL 0x100295dc, 0x1002971a, 0x100298af, 0x100297fb) -----
  // The class a lot on empty land becomes: of those built for this land value, the one built for
  // the highest, and only one of the least density where water does not reach.  Industry chooses
  // between farms, clean and dirty industry first (industryChances), then takes the first class of
  // that group the land and water allow.
  pickNew(dev, value, water, x, y, again = false) {
    if (dev.kind === 'i') {
      return this.pickIndustry(dev, value, water, x, y, false, again);
    }
    let best = null;
    let bestMin = 0;
    for (const c of dev.classes) {
      if (c.min <= value && value <= c.max && c.min > bestMin && (water || c.density === 1)) {
        best = c.cls;
        bestMin = c.min;
      }
    }
    return best;
  },

  // A richer class for a lot of class `cls`: built for a higher land value that this land still
  // has, at least as dense, of the least density without water; the richest such.
  pickRicher(dev, cls, value, water) {
    const now = dev.records.get(cls);
    let best = null;
    let bestMin = now.min;
    for (const c of dev.byValue) {
      if (c.min < now.min) {
        continue;
      }
      if (
        value >= c.min &&
        value <= c.max &&
        c.density >= now.density &&
        c.min > bestMin &&
        (water || c.density === 1) &&
        (dev.kind !== 'i' || c.group === now.group)
      ) {
        best = c.cls;
        bestMin = c.min;
      }
    }
    return best;
  },

  // A denser class for a lot of class `cls`, any denser one built for this land value, the one built
  // for the highest.  (Industry keeps to its group: an estimate, the industrial picker was not read.)
  pickDenser(dev, cls, value) {
    const now = dev.records.get(cls);
    let best = null;
    let bestMin = 0;
    for (const c of dev.classes) {
      if (
        c.density > now.density &&
        c.min <= value &&
        value <= c.max &&
        c.min > bestMin &&
        (dev.kind !== 'i' || c.group === now.group)
      ) {
        best = c.cls;
        bestMin = c.min;
      }
    }
    return best;
  },

  // The game's picker of a cheaper class works one out and then returns nothing (0x100297fb, and
  // the industrial one 0x10018e45), so LowerLandValueRedevelopmentPct never comes into play: a
  // lot whose land has lost its value is abandoned.
  pickCheaper() {
    return null;
  },

  // Industry's class (SIMRCI.DLL 0x100188d3).  First a group: a farm, if the zone's developer has
  // farm classes, farms may go here (the tile's air and water no fouler than MinAg...Pollution,
  // 0x100180db) and a draw falls under the farm chance; else clean industry with the "nerdz rool"
  // cheat on; else clean industry if a draw falls under its chance, else dirty while its chance is
  // above nothing, else nothing.  Then, of that group's classes the land value and water allow
  // (without water only those of the least density), the one built for the highest land value,
  // the first of equals; none, and the answer is none, whatever the other groups have.  On empty
  // land (`again`) the developer asks once more with farms left out when farms might have gone
  // here and nothing came (0x10018212).  `noFarm` leaves farms out from the start.
  // Beyond the game, a tile of a clean industry zone takes the first clean class and nothing else,
  // and one of a farm zone a farm where the air and water allow a new one and nothing else; no
  // chance is drawn for either (zoneTag).
  pickIndustry(dev, value, water, x, y, noFarm = false, again = false) {
    const fits = (c) => c.min <= value && value <= c.max && (water || c.density === 1);
    const best = (group) => {
      let found = null;
      for (const c of dev.classes) {
        if (c.group === group && fits(c) && (!found || c.min > found.min)) {
          found = c;
        }
      }
      return found ? found.cls : null;
    };
    const tag = this.zoneTag(x, y);
    if (tag === TAG.clean) {
      return best('C');
    }
    if (tag === TAG.farm) {
      return this.farmAirOk(dev, x, y) ? best('A') : null;
    }
    const farms = !noFarm && this.farmAirOk(dev, x, y);
    const cls = best(this.industryGroup(dev, farms));
    if (cls || !farms || !again) {
      return cls;
    }
    return best(this.industryGroup(dev, false));
  },

  // The group a new industrial lot is of: 'A' farm, 'C' clean, 'D' dirty, or null (the first half
  // of 0x100188d3; industryChances gives the chances).
  industryGroup(dev, farms) {
    const chance = this.industryChances();
    if (
      dev.classes.some((c) => c.group === 'A') &&
      chance.farm > 0 &&
      farms &&
      this.roll(100) < chance.farm
    ) {
      return 'A';
    }
    // the "nerdz rool" cheat: clean industry every time (SIMRCI.DLL 0x10018a08; cheats.js)
    if (this.cheatOn && this.cheatOn('nerds')) {
      return 'C';
    }
    if (chance.clean > 0 && this.roll(100) < chance.clean) {
      return 'C';
    }
    return chance.dirty > 0 ? 'D' : null;
  },

  // Whether the air and water on a tile are clean enough for a new farm (MinAgAirPollution,
  // MinAgWaterPollution).
  farmAirOk(dev, x, y) {
    return (
      this.airAt(x, y) <= dev.figures.newFarmAir && this.foulAt(x, y) <= dev.figures.newFarmWater
    );
  },

  // A tile's zone beyond the game (city/extension-overlay.js TAG): clean industry, farms, or 0 for
  // the game's own zone, which every tile is while the extension is off (app/extensions.js).
  zoneTag(x, y) {
    return this.extensions && this.extensions.zones ? this.city.zoneTagAt(x, y) : 0;
  },

  // ----- the pass -----
  // The day's share of the pass: W x H / 30 tiles, each handed to its zone's developer.  Returns
  // { built, started, moved, rebuilt }: lots finished, pieces begun (all of them, rebuilt ones
  // too), buildings abandoned, filled again or taken away, and pieces begun in place of buildings
  // that stood.
  zoneDay() {
    const out = { built: 0, started: 0, moved: 0, rebuilt: 0 };
    const { N, city, editor } = this;
    const total = N * N;
    if (!this.walk || this.walk.length !== total) {
      this.walk = new Uint32Array(total);
      this.walkAt = total;
    }
    this.changed = false;
    this.whySwept();
    const perDay = Math.floor(total / ZONE_PASS_DAYS);
    for (let i = 0; i < perDay; i++) {
      if (this.walkAt >= total) {
        this.shuffleWalk();
      }
      const k = this.walk[this.walkAt++];
      // a landfill tile is the landfill's own developer's (garbage-pass.js)
      if (this.tip && city.zoneAt(k % N, (k - (k % N)) / N) === LANDFILL_ZONE) {
        this.landfillVisit(k % N, (k - (k % N)) / N);
        continue;
      }
      const why = this.zoneTile(k % N, (k - (k % N)) / N, out);
      if (why) {
        this.setWhy(k, why);
      }
    }
    if (this.heapsMade) {
      out.heaps = this.heapsSettle();
    }
    if (this.changed) {
      city.buildings = city.buildings.filter((building) => !building.gone);
      editor.reindex();
    }
    return out;
  },

  // The zone layer's grid of reasons (WHY), a byte a tile, nought where no developer has answered
  // with one since the city was opened.  Beside it, ours: the tile's zone and tag (whyStamp) when
  // its reason was written.
  whyGrid() {
    const total = this.N * this.N;
    if (!this.zoneWhy || this.zoneWhy.length !== total) {
      this.zoneWhy = new Uint8Array(total);
      this.zoneWhyStamp = new Uint8Array(total);
    }
    return this.zoneWhy;
  },

  // A tile's zone code and its tag beyond the game, the tag as the city keeps it whether the
  // extension is on or not (so turning it off or on leaves reasons alone).
  whyStamp(k) {
    const { city, N } = this;
    const x = k % N;
    const y = (k - x) / N;
    return (city.zoneAt(x, y) << 2) | (city.zoneTagAt ? city.zoneTagAt(x, y) : 0);
  },

  // Keeps reason why (0 clears it) for tile index k, with the tile's zone and tag as they are now.
  setWhy(k, why) {
    this.whyGrid()[k] = why;
    this.zoneWhyStamp[k] = why ? this.whyStamp(k) : 0;
  },

  // Beyond the game: once the city has been edited, clears every reason written under a zone or tag
  // the tile no longer has, so that zoning it back later does not bring the old reason back.
  whySwept() {
    const changes = this.editor.changes;
    if (!this.zoneWhy || this.whySeen === changes) {
      return;
    }
    this.whySeen = changes;
    for (let k = 0; k < this.zoneWhy.length; k++) {
      if (this.zoneWhy[k] && this.zoneWhyStamp[k] !== this.whyStamp(k)) {
        this.setWhy(k, 0);
      }
    }
  },

  // The reason kept for tile (x, y), 0 for none.  Beyond the game: a reason written under another
  // zone or tag is forgotten (the game keeps it until the developer's next look writes another,
  // and a tile its developer answers nought for, such as a clean industry tile that found no lot,
  // would keep a farm's old "Pollution" for good).
  whyAt(x, y) {
    if (!this.zoneWhy) {
      return 0;
    }
    const k = y * this.N + x;
    const why = this.zoneWhy[k];
    return why && this.zoneWhyStamp[k] === this.whyStamp(k) ? why : 0;
  },

  // The reasons to keep with a saved city, beyond the game (which saves none: a city opened in it
  // starts without any): a copy of the grid without reasons gone stale, or null where no tile holds
  // one.
  whyKept() {
    if (!this.zoneWhy) {
      return null;
    }
    const N = this.N;
    const kept = new Uint8Array(N * N);
    for (let k = 0; k < kept.length; k++) {
      if (this.zoneWhy[k]) {
        kept[k] = this.whyAt(k % N, (k - (k % N)) / N);
      }
    }
    return kept.some(Boolean) ? kept : null;
  },

  // Takes back the reasons whyKept() gave, where they are a grid of this city's size holding
  // nothing but reasons.  Returns whether it did.
  whyRestored(kept) {
    if (
      !(kept instanceof Uint8Array) ||
      kept.length !== this.N * this.N ||
      kept.some((why) => why > WHY.emptyPollution)
    ) {
      return false;
    }
    this.zoneWhy = kept.slice();
    // kept with the city as it is now, so each reason belongs to the tile's zone and tag as opened
    this.zoneWhyStamp = new Uint8Array(kept.length);
    for (let k = 0; k < kept.length; k++) {
      if (kept[k]) {
        this.zoneWhyStamp[k] = this.whyStamp(k);
      }
    }
    return true;
  },

  // A new order for the next pass: every tile once, shuffled.  The demand each developer counts as
  // met starts again from nothing (the zone layer zeroes its map at the end of a pass, SIMRCI.DLL
  // 0x10033897).
  shuffleWalk() {
    for (const kind of Object.keys(DEVELOPER_VALVE)) {
      this.filled[kind] = 0;
    }
    const walk = this.walk;
    for (let i = 0; i < walk.length; i++) {
      walk[i] = i;
    }
    for (let i = walk.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      const v = walk[i];
      walk[i] = walk[j];
      walk[j] = v;
    }
    this.walkAt = 0;
  },

  // What a building begun, occupied, abandoned or taken away does to the demand met in this pass:
  // `sign` (1 or -1) times the supply its kind gives each developer's valve, a tile, times its
  // tiles.  The zone layer is told of every building put up or taken down (and of each change of
  // state, as a taking down and a putting up), and counts those under construction or occupied
  // (SIMRCI.DLL 0x10032ca9: the supply from SC3ValveLayer.ini [AgentValveEffects] by the
  // building's kind, times its cells, added to or taken from each valve's figure).
  fillDemand(building, sign) {
    const effects = sign && this.tuning.valves.get(building.fam);
    if (!effects) {
      return;
    }
    const area = (building.w || 1) * (building.d || 1);
    for (const kind of Object.keys(DEVELOPER_VALVE)) {
      const effect = effects[DEVELOPER_VALVE[kind]];
      if (effect) {
        this.filled[kind] += sign * effect[0] * area;
      }
    }
  },

  // The building on a tile today, or null.
  buildingOn(k) {
    const i = this.editor.buildingIndex[k];
    const building = i ? this.city.buildings[i - 1] : null;
    return building && !building.gone ? building : null;
  },

  // One tile, as the residential developer looks at it (SIMRCI.DLL 0x10028f12; the commercial one,
  // 0x1000fd53, is the same code, and the industrial one, 0x10017fc0, the same with farms).  Returns
  // the reason it answers with (WHY), or 0.  A historical building (Make Historical, the st word's
  // bit 0x200) is never rebuilt or taken away, but may be abandoned (and comes back as itself).
  zoneTile(x, y, out) {
    const { city, editor, N } = this;
    const k = y * N + x;
    const dev = this.developerOf(city.zoneAt(x, y));
    if (!dev) {
      return 0;
    }
    const kind = dev.kind;
    const fig = dev.figures;
    const building = this.buildingOn(k);
    // a road, rail or power line: something the developers cannot take away
    if (!building && editor.pieceIndex[k]) {
      return 0;
    }
    // the valve (the demand bar, -2000 to 2000) and what of it the developer counts as met
    const demand = this.valves[kind].value;
    const net = demand - (this.filled[kind] || 0);
    const powered = !!this.powered[k];
    const near = this.roadDist[k] <= this.developerReach(kind);
    const water = this.watered[k] === 1;
    // a meltdown's radiation (radiation.js)
    const radioactive = this.radioactive(x, y);
    if (!building) {
      // empty land: with demand above nothing, power, a road and land value some class is built
      // for, a lot is begun (no chance is drawn); else the first thing missing is the answer
      if (demand < 0) {
        return WHY.noDemand;
      }
      if (demand === 0 || net <= 0) {
        return 0;
      }
      if (radioactive) {
        return WHY.emptyRadiation;
      }
      if (!powered) {
        return WHY.emptyPower;
      }
      if (!near) {
        return WHY.emptyTransport;
      }
      const value = this.landValue(kind, x, y);
      if (value < dev.lo) {
        return WHY.tooCheap;
      }
      if (value > dev.hi) {
        return WHY.tooDear;
      }
      const cls = this.pickNew(dev, value, water, x, y, true);
      const tag = kind === 'i' ? this.zoneTag(x, y) : 0;
      if (!cls) {
        // a farm zone's air or water too foul for a farm (beyond the game)
        if (tag === TAG.farm && !this.farmAirOk(dev, x, y)) {
          return WHY.emptyPollution;
        }
        // no class for this land: for want of water, or (with water) for none of the reasons
        // above, which industry calls land too dear and homes and shops "Planets not aligned"
        return !water ? WHY.emptyWater : kind === 'i' ? WHY.tooDear : WHY.planets;
      }
      // a farm zone where no field fits stays empty: "Zone is too small" (beyond the game)
      if (tag) {
        if (!this.developLot(dev, x, y, cls, 0, net, out) && tag === TAG.farm) {
          return WHY.small;
        }
        return 0;
      }
      // a farm the block does not take: industry of another kind is asked for, farms left out,
      // and begun if it is not a farm (0x10018cb0)
      if (!this.developLot(dev, x, y, cls, 0, net, out) && cls === FARM) {
        const other = this.pickIndustry(dev, value, water, x, y, true);
        if (other && other !== FARM) {
          this.developLot(dev, x, y, other, 0, net, out);
        }
      }
      return 0;
    }
    // a building is looked at once a pass, at its first tile
    if (building.x !== x || building.y !== y || !this.plainRecord(building)) {
      return 0;
    }
    const historical = isHistorical(building);
    const record = dev.records.get(building.fam);
    const cls = record ? building.fam : 0;
    const filler = editor.assets.isFiller(building.id);
    const density = record ? record.density : 1;
    const side = building.w || 1;
    // the last trip from it: 0 arrived, 1 failed, 2 none made (SimTransit.dll 0x10006965 reads it
    // from a grid of the map's tiles, which the city file keeps: city.js tripAt).  A filler is taken as having arrived whatever its own trips
    // did, as when fillers made none (an estimate: the game keeps the result for the tile)
    const trip = filler ? 0 : building.trip === undefined ? 2 : building.trip ? 0 : 1;
    const farm = kind === 'i' && cls === FARM;
    const state = building.st & 255;
    if (state === BUILDING) {
      if (!cls && !filler) {
        // a lot of a class this zone no longer builds is cleared while there is demand
        if (demand > 0 && net > 0 && !historical) {
          this.clearBuilding(building);
          out.moved++;
        }
      } else if (
        powered &&
        near &&
        !radioactive &&
        this.roll(side * 100) < fig.build &&
        this.setState(building, OCCUPIED)
      ) {
        // finished: three in four looks for a lot one tile wide, three in eight for two
        out.built++;
      }
      return 0;
    }
    if (state === ABANDONED) {
      if (!cls && !filler) {
        if (demand > 0 && net > 0 && !radioactive && !historical) {
          const fresh = this.pickNew(dev, this.landValue(kind, x, y), water, x, y);
          if (fresh) {
            this.developLot(dev, x, y, fresh, 0, net, out);
          }
        }
        return 0;
      }
      // people come back only where there is power, a road, a trip that arrives and demand; then
      // the class today's land and water call for is the old one (they move in) or another (the
      // lot is built afresh)
      if (!powered || !near || trip !== 0 || radioactive || demand <= 0 || net <= 0) {
        return 0;
      }
      // a historical building is moved into as it stands (0x10029315)
      const fresh = historical
        ? cls
        : this.pickNew(dev, this.landValue(kind, x, y), water, x, y) || 0;
      if (fresh === cls) {
        if (this.setState(building, OCCUPIED)) {
          out.moved++;
        }
      } else if (fresh) {
        this.developLot(dev, x, y, fresh, cls, net, out);
      }
      return 0;
    }
    if (state !== OCCUPIED) {
      return 0;
    }
    // (a) radioactive land empties it at once (a historical farm stays, with no reason given)
    if (radioactive) {
      if (farm && historical) {
        return 0;
      }
      this.abandonOrClear(building, farm, out);
      return WHY.radiation;
    }
    // (b) no power, no road in reach, a trip that failed, or no water for a denser class: by
    // NoServicePercentage / width (homes 15, shops 35, industry 30); farms go on regardless
    if (!powered || !near || trip === 1 || (!water && density > 1)) {
      if (!farm && this.roll(100) < Math.floor(fig.noService / side)) {
        this.abandonOrClear(building, false, out);
        // the reason: no power, else no water for a class that needs it, else the road or the
        // trip (0x10029544)
        return !powered ? WHY.power : !water && density > 1 ? WHY.water : WHY.transport;
      }
      return 0;
    }
    // (p) a farm in air or water fouler than MaxAgAirPollution or MaxAgWaterPollution is taken away
    if (farm && (this.airAt(x, y) > fig.farmAir || this.foulAt(x, y) > fig.farmWater)) {
      if (historical) {
        return 0;
      }
      this.abandonOrClear(building, true, out);
      return WHY.pollution;
    }
    // (c) demand below nothing: by (-net / width) in 2,000, net being demand less what the
    // developer counts as met (a farm draws the roll but is left)
    if (demand < 0) {
      const draw = this.roll(VALVE_MOST);
      if (draw < -Math.trunc(net / side)) {
        if (!farm) {
          this.abandonOrClear(building, false, out);
          return WHY.demand;
        }
        return 0;
      }
    }
    const value = this.landValue(kind, x, y);
    // (d) land worth less than half what its class is built for: the cheaper picker gives nothing,
    // so it is abandoned (a farm is taken away)
    if (cls && value < record.min >> 1) {
      if (!this.pickCheaper()) {
        if (farm && historical) {
          return 0;
        }
        this.abandonOrClear(building, farm, out);
        return WHY.value;
      }
      return 0;
    }
    // a historical building is never rebuilt (0x1002943b, 0x10029480)
    if (demand <= 0 || !cls || historical) {
      return 0;
    }
    // rebuilding, with demand above nothing: for a richer class by HigherLandValueRedevelopmentPct
    const richer = this.pickRicher(dev, cls, value, water);
    if (richer) {
      if (this.roll(100) < fig.richer) {
        this.developLot(dev, x, y, richer, cls, net, out);
      }
      return 0;
    }
    if (!water) {
      return 0;
    }
    // for a denser class, tried more often the higher demand stands (by demand in 2,000 / width),
    // then by HigherDensityRedevelopmentPct; failing that, as the same class for no reason at all,
    // by AnarchyFactor in 10,000 (homes 300, shops and industry 100)
    if (this.roll(Math.floor(VALVE_MOST / side)) < demand) {
      const denser = this.pickDenser(dev, cls, value);
      if (denser && this.roll(100) < fig.denser) {
        this.developLot(dev, x, y, denser, cls, net, out);
      }
      return 0;
    }
    if (this.roll(10000) < fig.anarchy) {
      this.developLot(dev, x, y, cls, cls, net, out);
    }
    return 0;
  },

  // A record the simulation may rewrite: one it made, or a plain 28-byte one from the file.
  plainRecord(building) {
    return building.recordStart === undefined || building.recordEnd - building.recordStart === 28;
  },

  // Abandons a building, or takes a farm away (the industrial developer removes farms).
  abandonOrClear(building, remove, out) {
    if (remove) {
      this.clearBuilding(building);
      out.moved++;
    } else if (this.setState(building, ABANDONED)) {
      out.moved++;
    }
  },

  // Takes a building off the map (from the end of the day; until then it is marked gone).
  clearBuilding(building) {
    const { editor, N } = this;
    const state = building.st & 255;
    if (state === BUILDING || state === OCCUPIED) {
      this.fillDemand(building, -1);
    }
    building.gone = true;
    for (let j = 0; j < (building.d || 1); j++) {
      for (let i = 0; i < (building.w || 1); i++) {
        const k = (building.y + j) * N + building.x + i;
        if (building.x + i < N && building.y + j < N) {
          editor.buildingIndex[k] = 0;
        }
      }
    }
    this.changed = true;
  },

  // ----- a lot (SIMRCI.DLL 0x10029666, 0x10029962) -----
  // Builds class `cls` at (x, y) in place of `old` (0 on empty land): finds the buildable block
  // around the tile, then tries up to four of the zone's rules, picked at random and each once,
  // until one takes it.  Returns whether one did.
  developLot(dev, x, y, cls, old, net, out) {
    const k = y * this.N + x;
    // the game develops only where there is power, a road, and no radiation; this build also
    // begins nothing where the lot's power grid is short of power (grids.js: the game leaves the
    // last tiles of such a grid without power)
    if (
      !this.powered[k] ||
      this.roadDist[k] > this.developerReach(dev.kind) ||
      this.radioactive(x, y)
    ) {
      return false;
    }
    if (this.shortOfPower(k)) {
      return false;
    }
    const record = dev.records.get(cls);
    if (!record) {
      return false;
    }
    const rect = this.buildableRect(dev, x, y, record.min, old);
    const left = dev.rules.slice();
    for (let tries = Math.min(4, left.length); tries > 0; tries--) {
      const rule = left.splice(this.roll(left.length), 1)[0];
      if (this.applyRule(dev, rule, rect, cls, net, out, old)) {
        return true;
      }
    }
    return false;
  },

  // The block a lot may take (ZoneLayer FindBuildableRect, 0x100332e4): from the tile, a column
  // on the left or else the right, then a row above or else below, in turn, each only while every
  // tile of it may be built on (lotTile), until neither grows.
  buildableRect(dev, x, y, minValue, old) {
    const { city, N } = this;
    const seed = { zone: city.zoneAt(x, y), height: city.landAt(x, y), tag: this.zoneTag(x, y) };
    const ok = (tx, ty) => this.lotTile(dev, tx, ty, minValue, old, seed);
    const rect = { x0: x, y0: y, x1: x, y1: y };
    const column = (cx) => {
      for (let ty = rect.y0; ty <= rect.y1; ty++) {
        if (!ok(cx, ty)) {
          return false;
        }
      }
      return true;
    };
    const row = (cy) => {
      for (let tx = rect.x0; tx <= rect.x1; tx++) {
        if (!ok(tx, cy)) {
          return false;
        }
      }
      return true;
    };
    const growX = () => {
      if (rect.x0 > 0 && column(rect.x0 - 1)) {
        rect.x0--;
        return true;
      }
      if (rect.x1 + 1 < N && column(rect.x1 + 1)) {
        rect.x1++;
        return true;
      }
      return false;
    };
    const growY = () => {
      if (rect.y0 > 0 && row(rect.y0 - 1)) {
        rect.y0--;
        return true;
      }
      if (rect.y1 + 1 < N && row(rect.y1 + 1)) {
        rect.y1++;
        return true;
      }
      return false;
    };
    let wide = true;
    let deep = true;
    while (wide || deep) {
      if (wide) {
        wide = growX();
      }
      if (deep) {
        deep = growY();
      }
    }
    return rect;
  },

  // Whether a tile may join a lot (0x10033368): the seed's zone and height (the game compares a
  // byte of another layer, taken here as the height), power, land value at least the class's
  // lowest, a road in reach, and either nothing on it (flat dry land) or a building that may go:
  // one of the class being replaced, an abandoned one, or a filler, and never a historical one
  // (0x10033435).
  lotTile(dev, x, y, minValue, old, seed) {
    const { city, editor, N } = this;
    if (x < 0 || y < 0 || x >= N || y >= N) {
      return false;
    }
    const k = y * N + x;
    if (city.zoneAt(x, y) !== seed.zone || city.landAt(x, y) !== seed.height || !this.powered[k]) {
      return false;
    }
    // beyond the game, a lot keeps to tiles of one kind: clean, farm or the game's own zone
    if (seed.tag !== undefined && this.zoneTag(x, y) !== seed.tag) {
      return false;
    }
    if (this.landValue(dev.kind, x, y) < minValue) {
      return false;
    }
    const building = this.buildingOn(k);
    if (building) {
      if (
        !this.plainRecord(building) ||
        isHistorical(building) ||
        !(
          (old && building.fam === old) ||
          (building.st & 255) === ABANDONED ||
          editor.assets.isFiller(building.id)
        )
      ) {
        return false;
      }
    } else if (
      editor.pieceIndex[k] ||
      editor.wet(x, y) ||
      new Set(editor.corners(x, y)).size !== 1
    ) {
      return false;
    }
    return this.roadDist[k] <= this.developerReach(dev.kind);
  },

  // How many tiles of road lie along the outside of one side of a block (ZoneLayer 0x100331a1, which
  // counts the transport pieces on the line one tile beyond the side).
  roadAlong(x0, y0, x1, y1) {
    const N = this.N;
    if (x0 < 0 || y0 < 0 || x1 >= N || y1 >= N) {
      return 0;
    }
    let count = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (this.roadDist[y * N + x] === 0) {
          count++;
        }
      }
    }
    return count;
  },

  // A block cut down to at most `most` tiles each way, keeping the end with more road along it
  // (the block rules, 0x10020762).
  cropBlock(rect, most) {
    let { x0, y0, x1, y1 } = rect;
    if (x1 - x0 + 1 > most) {
      if (this.roadAlong(x0 - 1, y0, x0 - 1, y1) > this.roadAlong(x1 + 1, y0, x1 + 1, y1)) {
        x1 = x0 + most - 1;
      } else {
        x0 = x1 - most + 1;
      }
    }
    if (y1 - y0 + 1 > most) {
      if (this.roadAlong(x0, y0 - 1, x1, y0 - 1) > this.roadAlong(x0, y1 + 1, x1, y1 + 1)) {
        y1 = y0 + most - 1;
      } else {
        y0 = y1 - most + 1;
      }
    }
    return { x0, y0, x1, y1 };
  },

  // ----- the rules -----
  // One rule's try at a block for class `cls`.  Returns whether the rule took the lot (a block
  // rule takes it once the demand and the sides allow, even if nothing then fits).
  applyRule(dev, rule, rect, cls, net, out, old) {
    const family = this.ruleFamily(rule, cls);
    // the large lot asks net x 10 / top >= 1 (10 in 100), three of a kind net x 100 / top >= 1
    if (rule.kind === 'large' || rule.kind === 'three') {
      const need = rule.kind === 'large' ? 10 * LARGE_LOT.tenths : 1;
      if (Math.trunc((net * 100) / VALVE_MOST) < need || !family) {
        return false;
      }
      return rule.kind === 'large'
        ? this.largeLot(dev, rect, family, out, old)
        : this.threeLot(dev, rect, family, out, old);
    }
    // the block rules' four numbers (their largest side is held to the game's 10 x 10 grid); the
    // farm's first two are its sides, its last two pollution limits
    const nums = rule.nums;
    const plain = nums && rule.kind !== 'farm';
    const sides = plain
      ? [nums[0], Math.min(10, nums[1])]
      : rule.kind === 'farm' && nums
        ? [nums[0], nums[1]]
        : rule.kind === 'rows'
          ? [ROW_HOUSES.least, ROW_HOUSES.most]
          : FIXED_SIDES[rule.kind];
    // (the row houses ask net x 50 / top >= 1, the same as 2 in 100)
    const need = plain ? nums[2] : rule.kind === 'rows' ? 2 * ROW_HOUSES.fiftieths : 0;
    const pct = plain ? nums[3] : 100;
    // the demand the rule asks for, in percent of the valve's top
    if (Math.trunc((net * 100) / VALVE_MOST) < need || !family || !sides) {
      return false;
    }
    if (rule.kind === 'farm') {
      return this.farmLot(dev, rect, family, nums || FARM_RULE, out, old, rule);
    }
    const wide = rect.x1 - rect.x0 + 1;
    const deep = rect.y1 - rect.y0 + 1;
    if (wide < sides[0] || deep < sides[0]) {
      return false;
    }
    // the row houses' block must be even each way before it is cut to 8 from its first corner
    if (rule.kind === 'rows' && (wide % 2 || deep % 2)) {
      return false;
    }
    const block =
      rule.kind === 'rows'
        ? {
            ...rect,
            x1: Math.min(rect.x1, rect.x0 + sides[1] - 1),
            y1: Math.min(rect.y1, rect.y0 + sides[1] - 1),
          }
        : this.cropBlock(rect, sides[1]);
    const lot = this.newLot(dev, block, out, old, rule);
    if (rule.kind === 'rows') {
      return this.rowHouses(lot, family);
    }
    if (rule.kind === 'corners') {
      this.cornerLots(lot, family);
    }
    // the block fill that ends a block or corner rule draws a building by the rule's fourth number
    // (SC3Tune [ZoneDeveloperRules]; the corner rule 0x10027699 draws from the family's buildings
    // of any size by it, else from its fillers: sc3kre BUILDING_PICK.md)
    const fillPct = rule.kind === 'block' || rule.kind === 'corners' ? pct : 0;
    this.fillBlock(lot, family, fillPct);
    return true;
  },

  // The first of a rule's families that builds class `cls` (one family per class per rule: the
  // game takes the first and stops), as the building lists sim.js made of it.
  ruleFamily(rule, cls) {
    const families = this.editor.assets.families;
    for (const id of rule.families) {
      const family = families && families.get(id);
      if (family && family.use === cls) {
        return this.fams.get(id) || null;
      }
    }
    return null;
  },

  // A block being filled: which of its tiles are taken so far.
  newLot(dev, block, out, old, rule) {
    const wide = block.x1 - block.x0 + 1;
    const deep = block.y1 - block.y0 + 1;
    return {
      dev,
      block,
      wide,
      deep,
      used: new Uint8Array(wide * deep),
      out,
      old,
      anyRoad: !!rule.anyRoad,
    };
  },

  // Whether a tile of a lot is taken.
  lotUsed(lot, x, y) {
    return lot.used[(x - lot.block.x0) * lot.deep + y - lot.block.y0] === 1;
  },

  // Marks a square of a lot taken.
  takeSquare(lot, x, y, size) {
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        const at = (x + i - lot.block.x0) * lot.deep + y + j - lot.block.y0;
        if (at >= 0 && at < lot.used.length) {
          lot.used[at] = 1;
        }
      }
    }
  },

  // The block fill (0x10020762): each tile of the block not yet taken, column by column, gets a
  // building drawn by weight (by `pct` in 100) or else a filler; one that would reach past the
  // block is not put up and the tile is left.  Tiles without a road in reach are skipped (but by
  // the rule that tests no road).
  fillBlock(lot, family, pct) {
    const { x0, y0, x1, y1 } = lot.block;
    const reach = this.developerReach(lot.dev.kind);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        if (this.lotUsed(lot, x, y)) {
          continue;
        }
        if (!lot.anyRoad && this.roadDist[y * this.N + x] > reach) {
          this.takeSquare(lot, x, y, 1);
          continue;
        }
        const list = this.roll(100) < pct ? family.bld : family.fill;
        const item = list.length ? this.weighted(list) : null;
        if (!item) {
          continue;
        }
        const size = item.w;
        if (size - 1 + x - x0 >= lot.wide || size - 1 + y - y0 >= lot.deep) {
          continue;
        }
        if (this.placeBuilding(lot, item, x, y)) {
          this.takeSquare(lot, x, y, size);
        }
      }
    }
  },

  // The corner lots (0x10027699): in each corner of the block with road all along both its sides,
  // one of the family's large buildings (three tiles or more a side), then a strip beside it: 4 in
  // 10 a row across the block's depth side, 4 in 10 a column across its width side, else none.
  // One filler is drawn for the whole strip and put up on each of its tiles still free, where it
  // fits in the block (0x10027bcc).
  cornerLots(lot, family) {
    const { x0, y0, x1, y1 } = lot.block;
    const big = family.bld.filter((e) => e[0].w >= 3);
    if (!big.length) {
      return;
    }
    const sides = {
      top: this.roadAlong(x0, y0 - 1, x1, y0 - 1) === lot.wide,
      bottom: this.roadAlong(x0, y1 + 1, x1, y1 + 1) === lot.wide,
      left: this.roadAlong(x0 - 1, y0, x0 - 1, y1) === lot.deep,
      right: this.roadAlong(x1 + 1, y0, x1 + 1, y1) === lot.deep,
    };
    const corners = [
      [sides.top && sides.left, 0, 0],
      [sides.top && sides.right, 1, 0],
      [sides.bottom && sides.right, 1, 1],
      [sides.bottom && sides.left, 0, 1],
    ];
    for (const [roads, right, below] of corners) {
      if (!roads) {
        continue;
      }
      const item = this.weighted(big);
      const size = item.w;
      if (size > lot.wide || size > lot.deep) {
        continue;
      }
      const x = right ? x1 - size + 1 : x0;
      const y = below ? y1 - size + 1 : y0;
      let free = true;
      for (let i = 0; i < size && free; i++) {
        for (let j = 0; j < size && free; j++) {
          free = !this.lotUsed(lot, x + i, y + j);
        }
      }
      if (!free || !this.placeBuilding(lot, item, x, y)) {
        continue;
      }
      this.takeSquare(lot, x, y, size);
      // the strip beside it: one filler, drawn once, on each of its tiles
      const draw = this.roll(100);
      const along = draw < 40 ? 'x' : draw < 80 ? 'y' : null;
      if (!along || !family.fill.length) {
        continue;
      }
      const filler = this.weighted(family.fill);
      for (let n = 0; n < size; n++) {
        const sx = along === 'x' ? x + n : right ? x - 1 : x + size;
        const sy = along === 'x' ? (below ? y - 1 : y + size) : y + n;
        if (sx < x0 || sx > x1 || sy < y0 || sy > y1 || this.lotUsed(lot, sx, sy)) {
          continue;
        }
        if (sx + filler.w - 1 > x1 || sy + filler.w - 1 > y1) {
          continue;
        }
        if (this.placeBuilding(lot, filler, sx, sy)) {
          this.takeSquare(lot, sx, sy, filler.w);
        }
      }
    }
  },

  // The row houses' places in a family, by layout flags (ROW_HOUSES), kept with the family; null
  // where the family cannot fill them all.
  rowPlaces(family) {
    if (family.rowPlaces !== undefined) {
      return family.rowPlaces;
    }
    const assets = this.editor.assets;
    const places = { middle: [] };
    const named = { ...ROW_HOUSES.corners, ...ROW_HOUSES.edges };
    for (const name of Object.keys(named)) {
      places[name] = [];
    }
    for (const entry of [...family.bld, ...family.fill]) {
      const flags = assets.layoutFlags(entry[0].id);
      if (entry[0].w === 2) {
        for (const [name, bit] of Object.entries(named)) {
          if (flags & bit) {
            places[name].push(entry);
          }
        }
      }
      if (entry[0].w === 1 && flags & ROW_HOUSES.middle) {
        places.middle.push(entry);
      }
    }
    let whole = places.middle.length > 0;
    for (const [a, b] of [
      ['topLeft', 'bottomRight'],
      ['bottomLeft', 'topRight'],
      ['left', 'right'],
      ['top', 'bottom'],
    ]) {
      if (!places[a].length) {
        places[a] = places[b];
      } else if (!places[b].length) {
        places[b] = places[a];
      }
      whole = whole && places[a].length > 0;
    }
    family.rowPlaces = whole ? places : null;
    return family.rowPlaces;
  },

  // The row houses (0x1002a1af).  A 2 x 2 building goes in each corner of the block whose two
  // tiles beside the corner have road in reach (a road among the eight round them, ZoneLayer
  // 0x100330b7 with 0); between two corners put up, a row of 2 x 2 buildings along the edge they
  // share; with all four up, a 1 x 1 garden on every tile of the middle, put up at once.  Returns
  // whether a corner went up (the rule took the lot).
  rowHouses(lot, family) {
    const places = this.rowPlaces(family);
    if (!places) {
      return false;
    }
    const { x0, y0, x1, y1 } = lot.block;
    const N = this.N;
    const near = (x, y) => x >= 0 && y >= 0 && x < N && y < N && this.roadDist[y * N + x] <= 1;
    const put = (list, x, y, state) =>
      this.placeBuilding(lot, list[this.roll(list.length)][0], x, y, state);
    const corner = (list, x, y, a, b) => near(...a) && near(...b) && put(list, x, y);
    const topLeft = corner(places.topLeft, x0, y0, [x0 + 1, y0], [x0, y0 + 1]);
    const bottomRight = corner(places.bottomRight, x1 - 1, y1 - 1, [x1, y1 - 1], [x1 - 1, y1]);
    const bottomLeft = corner(places.bottomLeft, x0, y1 - 1, [x0 + 1, y1], [x0, y1 - 1]);
    const topRight = corner(places.topRight, x1 - 1, y0, [x1, y0 + 1], [x1 - 1, y0]);
    if (!topLeft && !bottomRight && !bottomLeft && !topRight) {
      return false;
    }
    if (topLeft && bottomLeft) {
      for (let y = y0 + 2; y < y1 - 1; y += 2) {
        put(places.left, x0, y);
      }
    }
    if (topLeft && topRight) {
      for (let x = x0 + 2; x < x1 - 1; x += 2) {
        put(places.top, x, y0);
      }
    }
    if (bottomRight && bottomLeft) {
      for (let x = x0 + 2; x < x1 - 1; x += 2) {
        put(places.bottom, x, y1 - 1);
      }
    }
    if (bottomRight && topRight) {
      for (let y = y0 + 2; y < y1 - 1; y += 2) {
        put(places.right, x1 - 1, y);
      }
    }
    if (topLeft && bottomRight && bottomLeft && topRight) {
      for (let x = x0 + 2; x < x1 - 1; x++) {
        for (let y = y0 + 2; y < y1 - 1; y++) {
          put(places.middle, x, y, OCCUPIED);
        }
      }
    }
    return true;
  },

  // The farm's places in a family, kept with the family (the farm rule's loader, 0x1000138f): the
  // farmhouse among the buildings of three tiles a side or more, outbuildings among those of two,
  // yard pieces among those of one, fields among the fillers of one; each as often as the family
  // lists it.  Null where any of the four is missing (0x10001572: the rule then has no family).
  farmPlaces(family) {
    if (family.farmPlaces !== undefined) {
      return family.farmPlaces;
    }
    const places = { house: [], sheds: [], yard: [], fields: [] };
    const assets = this.editor.assets;
    for (const entry of [...family.bld, ...family.fill]) {
      const [item, weight] = entry;
      const list = assets.isFiller(item.id)
        ? item.w === 1
          ? places.fields
          : null
        : item.w > 2
          ? places.house
          : item.w === 2
            ? places.sheds
            : places.yard;
      for (let n = 0; list && n < weight; n++) {
        list.push(item);
      }
    }
    const whole = Object.values(places).every((list) => list.length > 0);
    family.farmPlaces = whole ? places : null;
    return family.farmPlaces;
  },

  // The farm (SIMRCI.DLL 0x100015ab).  The block must be at least the rule's least side each way
  // (8); every tile in a ring round it (beyond the map's edge not counted, nor the ring's corners)
  // must be unzoned or of a light zone (zone 0, 1, 5, 9 or 22); every tile along its four edges
  // inside (corners left out) must have air and water no fouler than the rule's last two numbers
  // (450 each); and one or two of those edges must have road near one of their tiles (a transport
  // piece among the 9 round it, ZoneLayer 0x100330b7).  A block longer than the rule's most (18)
  // is cut to it, keeping the right end where the right edge has road near, else the left, and the
  // top where the top edge has, else the bottom.  The edge with the most such tiles (the first of
  // top, right, bottom, left) is the farmyard's: a yard half the block long (3 to 8) and a third
  // deep (3 to 4), at a random place against that edge.  In the yard the farmhouse at a random
  // spot, then five draws of an outbuilding at a random spot where it overlaps nothing, until two
  // are up; a yard piece on every tile of the yard still free; all of them under construction.
  // Then fields on every free tile of the block, finished at once: column by column, or row by
  // row turned a quarter (an even draw), one kind of field until a 3 in 10 draw after each changes
  // it, and a tile already taken changes it too.  Returns whether the farm was laid out.
  farmLot(dev, rect, family, nums, out, old, rule) {
    const places = this.farmPlaces(family);
    if (!places) {
      return false;
    }
    const [least, most, foulAir, foulWater] = nums;
    const { city, N } = this;
    let { x0, y0, x1, y1 } = rect;
    let wide = x1 - x0 + 1;
    let deep = y1 - y0 + 1;
    if (wide < least || deep < least) {
      return false;
    }
    // the ring round the block
    const light = (x, y) => FARM_RING_ZONES.has(city.zoneAt(x, y));
    const ring = [];
    if (y0 > 0) {
      for (let x = x0; x <= x1; x++) {
        ring.push([x, y0 - 1]);
      }
    }
    if (x0 > 0) {
      for (let y = y0; y <= y1; y++) {
        ring.push([x0 - 1, y]);
      }
    }
    if (x1 < N - 1) {
      for (let y = y0; y <= y1; y++) {
        ring.push([x1 + 1, y]);
      }
    }
    if (y1 < N - 1) {
      for (let x = x0; x <= x1; x++) {
        ring.push([x, y1 + 1]);
      }
    }
    if (!ring.every(([x, y]) => light(x, y))) {
      return false;
    }
    // the four edges inside: top, right, bottom, left, each without its corners
    const near = (x, y) => this.roadDist[y * N + x] <= 1;
    const edges = [
      [x0 + 1, y0, x1 - 1, y0],
      [x1, y0 + 1, x1, y1 - 1],
      [x0 + 1, y1, x1 - 1, y1],
      [x0, y0 + 1, x0, y1 - 1],
    ];
    const roads = [];
    for (const [ex0, ey0, ex1, ey1] of edges) {
      let count = 0;
      for (let y = ey0; y <= ey1; y++) {
        for (let x = ex0; x <= ex1; x++) {
          if (this.airAt(x, y) > foulAir || this.foulAt(x, y) > foulWater) {
            return false;
          }
          if (near(x, y)) {
            count++;
          }
        }
      }
      roads.push(count);
    }
    const sides = roads.filter((n) => n > 0).length;
    if (sides < 1 || sides > 2) {
      return false;
    }
    if (wide > most) {
      if (roads[1] > 0) {
        x0 = x1 - most + 1;
      } else {
        x1 = x0 + most - 1;
      }
      wide = most;
    }
    if (deep > most) {
      if (roads[0] > 0) {
        y1 = y0 + most - 1;
      } else {
        y0 = y1 - most + 1;
      }
      deep = most;
    }
    let side = 0;
    for (let n = 1; n < 4; n++) {
      if (roads[n] > roads[side]) {
        side = n;
      }
    }
    const lot = this.newLot(dev, { x0, y0, x1, y1 }, out, old, rule);
    // the farmyard against its edge
    const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
    const across = side === 0 || side === 2;
    const yw = across ? clamp(Math.trunc(wide / 2), 3, 8) : clamp(Math.trunc(wide / 3), 3, 4);
    const yd = across ? clamp(Math.trunc(deep / 3), 3, 4) : clamp(Math.trunc(deep / 2), 3, 8);
    let yx;
    let yy;
    if (across) {
      yx = x0 + this.roll(wide - yw + 1);
      yy = side === 0 ? y0 : y1 - yd + 1;
    } else {
      yy = y0 + this.roll(deep - yd + 1);
      yx = side === 3 ? x0 : x1 - yw + 1;
    }
    const free = (x, y, size) => {
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
          if (this.lotUsed(lot, x + i, y + j)) {
            return false;
          }
        }
      }
      return true;
    };
    const putUp = (item, x, y) => {
      if (this.placeBuilding(lot, item, x, y)) {
        this.takeSquare(lot, x, y, item.w);
        return true;
      }
      return false;
    };
    const pick = (list) => list[this.roll(list.length)];
    const house = pick(places.house);
    putUp(house, yx + this.roll(yw - house.w + 1), yy + this.roll(yd - house.w + 1));
    let sheds = 0;
    for (let n = 0; n < 5 && sheds < 2; n++) {
      const shed = pick(places.sheds);
      const sx = yx + this.roll(yw - shed.w + 1);
      const sy = yy + this.roll(yd - shed.w + 1);
      if (free(sx, sy, shed.w) && putUp(shed, sx, sy)) {
        sheds++;
      }
    }
    for (let x = yx; x < yx + yw; x++) {
      for (let y = yy; y < yy + yd; y++) {
        if (!this.lotUsed(lot, x, y)) {
          putUp(pick(places.yard), x, y);
        }
      }
    }
    // the fields: turned a quarter and laid row by row, or column by column
    const turned = this.roll(100) <= 50;
    let field = pick(places.fields);
    for (let n = 0; n < wide * deep; n++) {
      const x = turned ? x0 + (n % wide) : x0 + Math.trunc(n / deep);
      const y = turned ? y0 + Math.trunc(n / wide) : y0 + (n % deep);
      if (!this.lotUsed(lot, x, y)) {
        this.placeBuilding(lot, field, x, y, OCCUPIED, turned ? 1 : 0);
        this.takeSquare(lot, x, y, 1);
        if (this.roll(100) >= 30) {
          continue;
        }
      }
      field = pick(places.fields);
    }
    return true;
  },

  // The large lot's places in a family, kept with the family (the rule's loader, 0x10011078): each
  // member once, whatever its weight, by its layout flags.  A one-tile member with a corner bit
  // goes in that corner's list; else one with 0x100 goes inside, 0x400 marking the common piece
  // and the rest the rare one (of any size); else a one-tile member with an edge bit goes along
  // that edge, the common piece where it has the edge's mark (0x400 for the top and bottom, 0x800
  // for the left and right) and the once-only piece where it has not; else one of three tiles a
  // side or less is a centre building.  An empty list takes its opposite's, turned half round
  // (0x100114be); a pair both empty, or no centre or inside pieces, leaves the family no layout.
  largePlaces(family) {
    if (family.largePlaces !== undefined) {
      return family.largePlaces;
    }
    const assets = this.editor.assets;
    const places = {};
    for (const name of LARGE_LOT.lists) {
      places[name] = { items: [], turn: 0 };
    }
    for (const [item] of [...family.bld, ...family.fill]) {
      const flags = assets.layoutFlags(item.id);
      const one = item.w === 1;
      if (flags & 0xf && one) {
        for (const [name, bit] of Object.entries(LARGE_LOT.corners)) {
          if (flags & bit) {
            places[name].items.push(item);
          }
        }
      } else if (flags & LARGE_LOT.inside) {
        places[flags & LARGE_LOT.common ? 'inside' : 'insideRare'].items.push(item);
      } else if (flags & 0xf0) {
        for (const [name, { bit, mark }] of Object.entries(LARGE_LOT.edges)) {
          if (flags & bit && one) {
            places[flags & mark ? name : name + 'Once'].items.push(item);
          }
        }
      } else if (item.w <= 3) {
        places.centre.items.push(item);
      }
    }
    let whole = ['centre', 'inside', 'insideRare'].every((name) => places[name].items.length);
    for (const [a, b] of LARGE_LOT.pairs) {
      if (!places[a].items.length) {
        places[a] = { items: places[b].items, turn: 2 };
      } else if (!places[b].items.length) {
        places[b] = { items: places[a].items, turn: 2 };
      }
      whole = whole && places[a].items.length > 0;
    }
    family.largePlaces = whole ? places : null;
    return family.largePlaces;
  },

  // A large lot (SIMRCI.DLL 0x10011721): demand of a tenth of the valve's top or more, a block of 4
  // or more each way, cut to 6 from its first corner.  A centre building drawn from its list at a
  // random place clear of the block's edges; a corner piece in each corner with road in reach of
  // it (ZoneLayer 0x100330b7 with the developer's MaxDistFromTransport); along each edge, each
  // tile a common piece, but for a 20 in 100 draw at each tile, until it has come up once on that
  // edge, for its once-only piece (a gate, a garage); all of these under construction, turned
  // where their list was taken from the opposite one.  Then every inside tile but the centre
  // building's gets an inside piece put up at once: the rare one at 5 in 100.  Returns whether
  // the rule took the lot (once the demand and the sides allow, even if nothing then fits).
  largeLot(dev, rect, family, out, old) {
    const places = this.largePlaces(family);
    if (!places) {
      return false;
    }
    const { x0, y0 } = rect;
    if (rect.x1 - x0 + 1 < LARGE_LOT.least || rect.y1 - y0 + 1 < LARGE_LOT.least) {
      return false;
    }
    const x1 = Math.min(rect.x1, x0 + LARGE_LOT.most - 1);
    const y1 = Math.min(rect.y1, y0 + LARGE_LOT.most - 1);
    const lot = this.newLot(dev, { x0, y0, x1, y1 }, out, old, {});
    const N = this.N;
    const reach = this.tuning.reach[dev.kind] + ROAD_EXTRA;
    const pick = (list) => list[this.roll(list.length)];
    const put = (name, x, y) => {
      const { items, turn } = places[name];
      this.placeBuilding(lot, pick(items), x, y, BUILDING, turn);
    };
    const centre = pick(places.centre.items);
    const size = centre.w;
    const cx = x0 + 1 + this.roll(lot.wide - size - 1);
    const cy = y0 + 1 + this.roll(lot.deep - size - 1);
    this.placeBuilding(lot, centre, cx, cy);
    for (const [name, x, y] of [
      ['topLeft', x0, y0],
      ['bottomRight', x1, y1],
      ['bottomLeft', x0, y1],
      ['topRight', x1, y0],
    ]) {
      if (this.roadDist[y * N + x] <= reach) {
        put(name, x, y);
      }
    }
    for (const [name, tiles] of [
      ['left', (i) => [x0, y0 + i]],
      ['top', (i) => [x0 + i, y0]],
      ['bottom', (i) => [x0 + i, y1]],
      ['right', (i) => [x1, y0 + i]],
    ]) {
      const long = name === 'left' || name === 'right' ? lot.deep : lot.wide;
      let once = false;
      for (let i = 1; i < long - 1; i++) {
        const [x, y] = tiles(i);
        if (!once && this.roll(100) < LARGE_LOT.oncePct) {
          put(name + 'Once', x, y);
          once = true;
        } else {
          put(name, x, y);
        }
      }
    }
    for (let x = x0 + 1; x < x1; x++) {
      for (let y = y0 + 1; y < y1; y++) {
        if (x >= cx && x < cx + size && y >= cy && y < cy + size) {
          continue;
        }
        const name = this.roll(100) < LARGE_LOT.rarePct ? 'insideRare' : 'inside';
        this.placeBuilding(lot, pick(places[name].items), x, y, OCCUPIED);
      }
    }
    return true;
  },

  // The three-of-a-kind rule's places in a family (its loader, 0x100124e6): a member with 0x100 in
  // its layout flags and one tile a side is a filler, one without it and larger than a tile a
  // building, each as often as the family gives it.  Null where either list is empty.
  threePlaces(family) {
    if (family.threePlaces !== undefined) {
      return family.threePlaces;
    }
    const assets = this.editor.assets;
    const places = { bld: [], fill: [] };
    for (const [item, weight] of [...family.bld, ...family.fill]) {
      const flags = assets.layoutFlags(item.id);
      const list =
        flags & LARGE_LOT.inside
          ? item.w === 1
            ? places.fill
            : null
          : item.w > 1
            ? places.bld
            : null;
      for (let n = 0; list && n < weight; n++) {
        list.push(item);
      }
    }
    family.threePlaces = places.bld.length && places.fill.length ? places : null;
    return family.threePlaces;
  },

  // Three of a kind (SIMRCI.DLL 0x10012661): demand of a hundredth of the valve's top or more, one
  // building drawn from the family, then one of three layouts by a draw in 100 (THREE_LAYOUTS),
  // each against a side or corner of the block with road all along it, tried from a side drawn at
  // random round the four until one fits; everything under construction.  Returns whether a
  // layout was laid (a block where none fits leaves the lot to the next rule).
  threeLot(dev, rect, family, out, old) {
    const places = this.threePlaces(family);
    if (!places) {
      return false;
    }
    const item = places.bld[this.roll(places.bld.length)];
    const draw = this.roll(100);
    const layout = THREE_LAYOUTS.find((l) => draw < l.below);
    const n = item.w;
    const { x0, y0, x1, y1 } = rect;
    const wide = x1 - x0 + 1;
    const deep = y1 - y0 + 1;
    if (!layout.fits(n, wide, deep)) {
      return false;
    }
    const lot = this.newLot(dev, rect, out, old, {});
    const N = this.N;
    // how many tiles of road lie along the outside of a side of the block, from one tile of the
    // block to another (ZoneLayer 0x100331a1)
    const road = (side, a, b) => {
      const [lo, hi] = a < b ? [a, b] : [b, a];
      if (side === 'top' || side === 'bottom') {
        const y = side === 'top' ? y0 - 1 : y1 + 1;
        return y < 0 || y >= N ? 0 : this.roadAlong(lo, y, hi, y);
      }
      const x = side === 'left' ? x0 - 1 : x1 + 1;
      return x < 0 || x >= N ? 0 : this.roadAlong(x, lo, x, hi);
    };
    const start = this.roll(4);
    let side = start;
    do {
      const plan = layout.plan(side, n, { x0, y0, x1, y1, wide, deep }, road);
      if (plan) {
        const filler = () => places.fill[this.roll(places.fill.length)];
        for (const step of plan) {
          if (step.fill) {
            for (const [x, y] of step.fill) {
              this.placeBuilding(lot, filler(), x, y);
            }
          } else {
            this.placeBuilding(lot, item, step.x, step.y, BUILDING, step.turn || 0);
          }
        }
        return true;
      }
      side = (side + 1) % 4;
    } while (side !== start);
    return false;
  },

  // Puts up a building under construction (ZoneLayer PlaceBuilding, 0x10032dfc): every tile of it in
  // the lot's zone, flat at the lot's height and free of roads and the like; any building standing
  // on them goes (the game removes every building a new one overlaps, its own new ones too).
  placeBuilding(lot, item, x, y, state = BUILDING, turn = 0) {
    const { city, editor, N } = this;
    const size = item.w;
    const zone = lot.dev.zone;
    const z = city.landAt(x, y);
    if (x + size > N || y + size > N) {
      return false;
    }
    const gone = new Set();
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const tx = x + i;
        const ty = y + j;
        const k = ty * N + tx;
        if (city.zoneAt(tx, ty) !== zone || editor.pieceIndex[k] || editor.wet(tx, ty)) {
          return false;
        }
        if (new Set(editor.corners(tx, ty)).size !== 1 || city.landAt(tx, ty) !== z) {
          return false;
        }
        const standing = this.buildingOn(k);
        if (standing) {
          if (!this.plainRecord(standing)) {
            return false;
          }
          gone.add(standing);
        }
      }
    }
    for (const building of gone) {
      this.clearBuilding(building);
    }
    // a filler put up on a tile where garbage lies carries the litter flag from the start (the game
    // sets it on the developer's next visit to the tile, SIMRCI.DLL 0x100182cd; garbage.js keeps it
    // from then on)
    const littered = editor.assets.isFiller(item.id) && city.litterAt(x, y);
    const building = {
      pos: (x | (y << 11) | (z << 22) | (turn << 30)) >>> 0,
      flags: (BLD_FLAGS | size | (size << 6)) >>> 0,
      fam: item.fam,
      cls: BLD_CLS,
      typ: BLD_TYP,
      id: item.id,
      st: (state | (littered ? LITTER_FLAG : 0)) >>> 0,
      x,
      y,
      z,
      w: size,
      d: size,
    };
    city.buildings.push(building);
    this.fillDemand(building, 1);
    const index = city.buildings.length;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        editor.buildingIndex[(y + j) * N + x + i] = index;
        city.setFlora(x + i, y + j, 0);
        // beyond the game: a building begun forgets the reason its land stood empty or its
        // predecessor was abandoned (the game keeps it until a later look writes another)
        if (this.zoneWhy) {
          this.setWhy((y + j) * N + x + i, 0);
        }
      }
    }
    lot.out.started++;
    if (gone.size || lot.old) {
      lot.out.rebuilt++;
    }
    this.changed = true;
    return true;
  },
};
