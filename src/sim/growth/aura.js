// SimCity 3000 Unlimited - the aura: how the people feel about each part of the city, -127 to 127.
// The game keeps one figure for every square of 4 x 4 tiles and calls the city's average the
// mayor's approval.  Parks, zoos and marinas lift it; so do police and fire cover, schooling and
// long lives.  Crime, pollution, jails and some ordinances pull it down.
//
// The rule is the game's own, read from its code (SIMMISC.DLL 0x10002d0b, with the table of
// buildings filled at 0x1000314a) and held against the map every saved city keeps:
// docs/systems/PARKS-NOTES.md has the addresses, the fit and what is left out.
import { gameNumber, parseIni, rawSection } from '../../formats/settings.js';
import { OCCUPIED } from '../rules.js';

// the side of a square of the aura map, in tiles
export const AURA_SQUARE = 4;

// the least and the most a square's aura can be
export const AURA_MOST = 127;

// the side of a square of the game's pollution maps, in tiles
export const POLLUTION_SQUARE = 2;

// The aura layer's sweeps (SIMMISC.DLL 0x10049130): where in the map each of its 16 sweeps
// starts, x and y in tiles; a sweep goes AURA_SWEEP_STEP tiles at a time.
export const AURA_SWEEPS = [
  [4, 8],
  [0, 12],
  [4, 0],
  [8, 12],
  [12, 8],
  [0, 8],
  [0, 4],
  [12, 4],
  [4, 12],
  [4, 4],
  [12, 0],
  [8, 8],
  [8, 4],
  [12, 12],
  [8, 0],
  [0, 0],
];

const AURA_SWEEP_STEP = 16;

// The kind number the game gives every tile of trees.
export const FLORA = 300;

// The top of the game's scale for education, and one year past the oldest age it keeps: where the
// bonus for a well schooled and for a long-lived city reaches its full figure.
const EQ_FULL = 150;
const LIFE_FULL = 89;

// Reads the game's settings for the aura (SC3Aura.ini) and its tree of building kinds
// (CitySim.ini [AgentTypeHierarchy], child = parent):
//   { ok, police: { best, atBest, over, none }, fire, crime, air, water, garbage, radiation, eq,
//     life, laws, by, parents }
// `by` is Map(kind -> [reach in tiles, points]): a park is [8, 2], a jail [15, -2].
export function readAura(assets) {
  const lines = assets.ini.get('sc3aura.ini') || [];
  const settings = parseIni(lines);
  const tune = settings.TuningParameters;
  const num = (key, otherwise) => {
    const v = tune && parseFloat(tune.get(key));
    return v === undefined || isNaN(v) ? otherwise : v;
  };
  const out = {
    ok: !!tune,
    police: {
      best: num('OptimalPoliceCoverage', 100),
      atBest: num('OptimalPoliceCoverageEffect', 20),
      over: num('OppressivePoliceCoverageEffect', -10),
      none: num('InadequatePoliceCoverageEffect', 0),
    },
    // the days the layer takes to work out every square once
    period: Math.max(1, num('UpdatePeriod', 50)),
    fire: num('FireCoverageFactor', 10),
    crime: num('CrimeFactor', -4),
    air: num('AirPollutionFactor', -300),
    water: num('WaterPollutionFactor', -200),
    garbage: num('StandingGarbageFactor', 20),
    radiation: num('RadiationFactor', -100),
    eq: {
      high: num('HighEQFactor', 40),
      low: num('LowEQFactor', -80),
      from: num('HighEQThreshold', 120),
      under: num('LowEQThreshold', 70),
    },
    life: {
      high: num('HighLEFactor', 60),
      low: num('LowLEFactor', -120),
      from: num('HighLEThreshold', 75),
      under: num('LowLEThreshold', 60),
    },
    laws: {
      parking: num('ParkingFineOrdEffect', -5),
      altDays: num('AltDrivingOrdEffect', -5),
      nuclearFree: num('NukeFreeOrdEffect', 5),
    },
    by: new Map(),
    parents: new Map(),
  };
  // "14310=8,2       Park": the reach, then the points.  The game reads the reach from the text
  // before the comma and the points from all that follows it, remark and all, with its reader of
  // numbers (SIMMISC.DLL 0x100020a3, 0x100307d4), which takes text with a letter a to f in it for
  // hexadecimal (formats/settings.js, gameNumber).  The points are kept in a signed byte.  Every
  // line's points are a single digit but Quigley Castle's, whose 30 is read as 48.
  for (const [kind, text] of rawSection(lines, 'AgentIDModifiers')) {
    const comma = text.indexOf(',');
    if (comma < 0) {
      continue;
    }
    const reach = gameNumber(text.slice(0, comma)) & 255;
    const points = (gameNumber(text.slice(comma + 1)) << 24) >> 24;
    if (+kind && points) {
      out.by.set(+kind, [reach, points]);
    }
  }
  const tree = parseIni(assets.ini.get('citysim.ini') || []).AgentTypeHierarchy;
  for (const [child, parent] of tree || []) {
    if (+child && +parent) {
      out.parents.set(+child, +parent);
    }
  }
  return out;
}

// The entry for a kind of building in a table by kind, or the entry of the nearest kind above it
// in the game's tree (a pond is a park, a park is recreation): what the game does when its tables
// name only the group.
export function forKind(by, parents, fam) {
  for (let kind = fam, steps = 0; kind && steps < 8; kind = parents.get(kind), steps++) {
    const entry = by.get(kind);
    if (entry) {
      return entry;
    }
  }
  return undefined;
}

// A whole number as the game's code leaves it after a division: cut toward nothing.
const cut = (v) => Math.trunc(v);

// What a city-wide figure adds: nothing between the two thresholds, up to `high` at `top` above
// them, down to `low` at nothing below them.
const banded = (v, band, top) =>
  v >= band.from
    ? cut(((v - band.from) * band.high) / (top - band.from))
    : v <= band.under
      ? cut(((band.under - v) * band.low) / band.under)
      : 0;

// What the buildings and trees of a city add to the aura of every tile: each adds its points to
// its own tiles and to every tile within its reach, a square measured from its walls.  Buildings
// that are not occupied add nothing.
export function auraPoints(N, buildings, floraAt, settings) {
  const points = new Int32Array(N * N);
  const spread = (x, y, width, depth, [reach, amount]) => {
    for (let j = Math.max(0, y - reach); j <= Math.min(N - 1, y + depth - 1 + reach); j++) {
      for (let i = Math.max(0, x - reach); i <= Math.min(N - 1, x + width - 1 + reach); i++) {
        points[j * N + i] += amount;
      }
    }
  };
  for (const building of buildings) {
    const entry =
      (building.st & 255) === OCCUPIED && forKind(settings.by, settings.parents, building.fam);
    if (entry) {
      spread(building.x, building.y, building.w || 1, building.d || 1, entry);
    }
  }
  const trees = settings.by.get(FLORA);
  if (trees) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (floraAt(x, y)) {
          spread(x, y, 1, 1, trees);
        }
      }
    }
  }
  return points;
}

// The aura of every square, and the city's.  `figures` gives what the rule reads for a tile and
// for the whole city: { occupied(k), police(k), fire(k), crime(k), air(x, y), water(x, y),
// garbage(x, y), radioactive(x, y), eq, life, laws: { parking, altDays, nuclearFree } }, k being
// y * N + x.
// Only tiles under an occupied building count: a square's aura is the mean over those tiles, and a
// square with none has no aura.  What its buildings and trees add (auraPoints) is summed over all
// 16 tiles and shared among the tiles that count, so a lone house among parks feels them strongly.
// Returns { across, map: Int8Array, counts: Uint8Array, city, tiles }: `counts` are the tiles that
// count in each square, `city` is the mean over every tile that counts.
function auraMap(N, points, figures, settings) {
  const across = Math.ceil(N / AURA_SQUARE);
  const map = new Int8Array(across * across);
  const counts = new Uint8Array(across * across);
  const { police } = settings;
  const overSlope = (police.over - police.atBest) / (255 - police.best);
  const underSlope = (police.atBest - police.none) / police.best;
  let everywhere = banded(cut(figures.eq), settings.eq, EQ_FULL);
  everywhere += banded(cut(figures.life), settings.life, LIFE_FULL);
  for (const key in settings.laws) {
    if (figures.laws[key]) {
      everywhere += settings.laws[key];
    }
  }
  let sum = 0;
  let tiles = 0;
  for (let cy = 0; cy < across; cy++) {
    for (let cx = 0; cx < across; cx++) {
      let total = 0;
      let count = 0;
      for (let j = 0; j < AURA_SQUARE; j++) {
        for (let i = 0; i < AURA_SQUARE; i++) {
          const x = cx * AURA_SQUARE + i;
          const y = cy * AURA_SQUARE + j;
          if (x >= N || y >= N) {
            continue;
          }
          const k = y * N + x;
          total += points[k];
          if (!figures.occupied(k)) {
            continue;
          }
          count++;
          const cover = Math.min(255, Math.round(figures.police(k)));
          total +=
            cover > police.best
              ? Math.round((cover - police.best) * overSlope + police.atBest)
              : Math.round(police.atBest - (police.best - cover) * underSlope);
          total += cut(Math.min(255, Math.round(figures.fire(k))) / settings.fire);
          total += cut(Math.min(255, Math.round(figures.crime(k))) / settings.crime);
          total += cut(figures.air(x, y) / settings.air);
          total += cut(figures.water(x, y) / settings.water);
          // the game adds its StandingGarbageFactor of 20 where garbage lies: more aura, not less
          if (figures.garbage(x, y) > 0) {
            total += settings.garbage;
          }
          // and its RadiationFactor of -100 where the land is radioactive (radiation.js)
          if (figures.radioactive && figures.radioactive(x, y)) {
            total += settings.radiation;
          }
          total += everywhere;
        }
      }
      if (count) {
        const aura = Math.max(-AURA_MOST, Math.min(AURA_MOST, cut(total / count)));
        map[cy * across + cx] = aura;
        counts[cy * across + cx] = count;
        sum += aura * count;
        tiles += count;
      }
    }
  }
  return { across, map, counts, city: tiles ? cut(sum / tiles) : 0, tiles };
}

// Methods of Sim (see ./sim.js).
export const auras = {
  // The aura map of the city as it stands (auraMap), kept until the month turns, an ordinance
  // changes or the city's buildings, cover or funding change.
  aura() {
    const maps = this.services();
    const kept = this.crimeTiles();
    if (this.auraGrid && this.auraGrid.maps === maps) {
      return this.auraGrid;
    }
    const { city, N } = this;
    const settings = this.auraSettings;
    const occupied = new Uint8Array(N * N);
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED) {
        continue;
      }
      for (let j = 0; j < (building.d || 1); j++) {
        for (let i = 0; i < (building.w || 1); i++) {
          occupied[(building.y + j) * N + building.x + i] = 1;
        }
      }
    }
    const grid = auraMap(
      N,
      auraPoints(N, city.buildings, (x, y) => city.floraAt(x, y), settings),
      {
        occupied: (k) => occupied[k],
        police: (k) => maps.police[k],
        fire: (k) => maps.fire[k],
        crime: (k) => kept[k],
        air: (x, y) => this.airAt(x, y),
        water: (x, y) => this.foulAt(x, y),
        garbage: (x, y) => this.lyingAt(x, y),
        radioactive: (x, y) => this.radioactive(x, y),
        eq: this.eq || 0,
        life: this.life || 0,
        laws: {
          parking: this.enacted('parking'),
          altDays: this.enacted('altDays'),
          nuclearFree: this.enacted('nuclearFree'),
        },
      },
      settings,
    );
    grid.maps = maps;
    return (this.auraGrid = grid);
  },

  // The aura of the square a tile is in, -127 to 127; 0 where nothing stands: the map the game
  // keeps, worked a square at a time (auraDay).
  auraAt(x, y) {
    return this.city.auraSquare((x / AURA_SQUARE) | 0, (y / AURA_SQUARE) | 0);
  },

  // The city's aura, the game's mayor's approval: the average the layer kept at the end of its
  // last whole round.
  cityAura() {
    return this.city.auraState().city;
  },

  // The squares the layer works out in a day (SIMMISC.DLL: the map's tiles over 16 times
  // UpdatePeriod).
  auraSquaresADay() {
    return Math.max(1, Math.trunc((this.N * this.N) / (16 * this.auraSettings.period)));
  },

  // The layer's day (SIMMISC.DLL 0x10002d0b): the next squares of its sweep worked out afresh by
  // the rule (aura) and written into the map, each adding its aura times the tiles that count in
  // it to the round's sum, and those tiles to its count.  The sweep goes 16 tiles at a time along
  // x, then along y, from one of 16 starting places; when the 16 sweeps are done the city's aura
  // is the sum over the count (toward nothing; 0x10002b98) and a new round starts.
  auraDay(squares = this.auraSquaresADay()) {
    if (!this.auraSettings.ok) {
      return;
    }
    const { city, N } = this;
    const fresh = this.aura();
    const state = city.auraState();
    for (let done = 0; done < squares; done++) {
      const cx = Math.min(fresh.across - 1, (state.x / AURA_SQUARE) | 0);
      const cy = Math.min(fresh.across - 1, (state.y / AURA_SQUARE) | 0);
      const k = cy * fresh.across + cx;
      city.setAuraSquare(cx, cy, fresh.map[k]);
      state.sum += fresh.map[k] * fresh.counts[k];
      state.count += fresh.counts[k];
      state.x += AURA_SWEEP_STEP;
      if (state.x >= N) {
        state.y += AURA_SWEEP_STEP;
        if (state.y >= N) {
          state.phase++;
          if (state.phase >= AURA_SWEEPS.length) {
            state.phase = 0;
            state.city = state.count ? cut(state.sum / state.count) : 0;
            state.sum = 0;
            state.count = 0;
          }
          state.y = AURA_SWEEPS[state.phase][1];
        }
        state.x = AURA_SWEEPS[state.phase][0];
      }
    }
    city.setAuraState(state);
  },

  // One whole round at once: every square worked out as the city stands, and the city's aura with
  // it.  For the checks.
  auraRound() {
    if (!this.auraSettings.ok) {
      return;
    }
    const fresh = this.aura();
    for (let cy = 0; cy < fresh.across; cy++) {
      for (let cx = 0; cx < fresh.across; cx++) {
        this.city.setAuraSquare(cx, cy, fresh.map[cy * fresh.across + cx]);
      }
    }
    const state = this.city.auraState();
    state.city = Math.max(-AURA_MOST, Math.min(AURA_MOST, fresh.city));
    state.sum = 0;
    state.count = 0;
    state.phase = 0;
    [state.x, state.y] = AURA_SWEEPS[0];
    this.city.setAuraState(state);
  },
};
