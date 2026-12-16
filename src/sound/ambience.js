// What the view sounds like as a whole: the kinds of land in view, the steady loops that follow
// them (zoom 4/5's loop, the dripping underground, a fire's roar), and which buildings near the
// middle of the view may be heard by chance.  The rules are the game's, read from AUDIO.DLL: the
// look it takes about once a second (0x10009890), the count of the tiles in view by kind
// (0x1000a995, asking the city through its bridge at 0x10011a6e), the held sounds' fade
// (0x10014c6c), a disaster's loudness (0x10013f02) and the buildings woken near the middle of the
// view (0x1000a145) with their chance (0x100143c8).  docs/sound/SOUND-NOTES.md has the reading.
//
// No browser needed: everything here answers with numbers, which the engine (./engine.js) turns
// into sounds.
import { wholeSection } from '../formats/settings.js';
import { GARBAGE_PILED, LANDFILL_ZONE, TILE_MOST } from '../sim/utilities/landfill.js';
import { BUILDING, OCCUPIED } from '../sim/rules.js';
import { inGroup, ownSound, schemeNumber } from './buildings.js';

// The kinds of land the engine counts the tiles in view by, numbered as the game numbers them
// (the bridge's answer at 0x10011a6e; each kind has a weight, a threshold and a script in MIX).
export const LAND = {
  other: 0,
  nature: 1,
  homes: 2,
  commerce: 3,
  industry: 4,
  construction: 5,
  water: 6,
  building: 7,
  farm: 8,
  abandoned: 9,
  airport: 10,
  seaport: 11,
  landfill: 14,
};

// how many kinds there are, numbers 0 to 14
const LAND_KINDS = 15;

// The game's tree of kinds (CitySim.ini, AgentTypeHierarchy): the groups the bridge asks about.
const GROUP = {
  buildings: 100,
  homes: 3000,
  commerce: 5000,
  industry: 8000,
  farms: 9300,
  airport: 12310,
  seaport: 12330,
};

// Homes of these groups (the denser ones) count as commerce, as their sound is the busy street's:
// the densest as a busy one, the others as a quiet one.
const DENSE_HOMES = [4300, 4500, 4700];

const DENSER_HOMES = [3700, 3900, 4100];

// Commerce of these groups is a quiet street, of these a busy one; other commerce is between.
const QUIET_COMMERCE = [5100, 5500];

const BUSY_COMMERCE = [6300, 6700];

// Industry of these groups (the clean kinds) sounds like the busy end of industry's script.
const CLEAN_INDUSTRY = [8700, 8900, 9100];

// How busy a tile is, 0 to 100, as the bridge says with its kind: it picks the row of the kind's
// script (MIX's `place`); most tiles are halfway.
const BUSY = { none: 0, half: 50, full: 100 };

// The steady loops, by the numbers of their lines in the table's [Fading] section.
export const LOOP = { zoom4: 81, underground: 94 };

// How far a held sound's volume moves toward where it is going each tenth of a second
// (0x10014c6c): from silence to full in about a second and a half.
export const FADE_STEP = 70;

// The kind of land a tile counts as when the engine counts the view (LAND), and how busy it is:
// { kind, busy }.  The bridge's rule, the first that fits: a landfill; nothing on the tile, on
// water or land; trees (busy) or a line (not) as nature; a building abandoned, burnt or wrecked; a
// building being built (homes quiet, others busy); then by the building's group: farms (as
// nature in a city whose buildings are of the set that says so), industry (clean industry busy),
// commerce (by its density), homes (the dense ones as commerce), the seaport, the airport, any
// other building, anything else.
//   The landfill is a tile of the landfill's zone where garbage has piled up: the bridge asks its
// slot 0x50 first (0x10011687), the zone and the pollution layer's IsGarbageAccumulated (SIMECO.DLL
// 0x10008eab: the square's garbage at least 16000).  Any other tile of the zone is asked about as
// any tile is.
function ambienceTile(sim, x, y, farmsAreNature = false) {
  const editor = sim.editor;
  if (
    sim.city.zoneAt(x, y) === LANDFILL_ZONE &&
    (sim.city.garbageWord(x, y) & TILE_MOST) >= GARBAGE_PILED
  ) {
    return { kind: LAND.landfill, busy: BUSY.half };
  }
  const building = editor.buildingAt(x, y);
  if (!building) {
    if (sim.city.treeIdAt(x, y) !== null) {
      return { kind: LAND.nature, busy: BUSY.full };
    }
    if (editor.pieceAt(x, y)) {
      return { kind: LAND.nature, busy: BUSY.none };
    }
    return editor.wet(x, y)
      ? { kind: LAND.water, busy: BUSY.half }
      : { kind: LAND.nature, busy: BUSY.none };
  }
  const parents = sim.auraSettings.parents;
  const fam = building.fam;
  const any = (groups) => groups.some((group) => inGroup(parents, fam, group));
  const state = building.st & 255;
  if (state === BUILDING) {
    return {
      kind: LAND.construction,
      busy: inGroup(parents, fam, GROUP.homes) ? BUSY.none : BUSY.full,
    };
  }
  if (state !== OCCUPIED) {
    // abandoned, and the states beyond it (burnt, wrecked) alike
    return { kind: LAND.abandoned, busy: BUSY.half };
  }
  if (inGroup(parents, fam, GROUP.industry)) {
    if (inGroup(parents, fam, GROUP.farms)) {
      return { kind: farmsAreNature ? LAND.nature : LAND.farm, busy: BUSY.half };
    }
    return { kind: LAND.industry, busy: any(CLEAN_INDUSTRY) ? BUSY.full : BUSY.none };
  }
  if (inGroup(parents, fam, GROUP.commerce)) {
    const busy = any(QUIET_COMMERCE) ? BUSY.none : any(BUSY_COMMERCE) ? BUSY.full : BUSY.half;
    return { kind: LAND.commerce, busy };
  }
  if (inGroup(parents, fam, GROUP.homes)) {
    if (any(DENSE_HOMES)) {
      return { kind: LAND.commerce, busy: BUSY.full };
    }
    if (any(DENSER_HOMES)) {
      return { kind: LAND.commerce, busy: BUSY.none };
    }
    return { kind: LAND.homes, busy: BUSY.half };
  }
  if (inGroup(parents, fam, GROUP.seaport)) {
    return { kind: LAND.seaport, busy: BUSY.half };
  }
  if (inGroup(parents, fam, GROUP.airport)) {
    return { kind: LAND.airport, busy: BUSY.half };
  }
  const kind = inGroup(parents, fam, GROUP.buildings) ? LAND.building : LAND.other;
  return { kind, busy: BUSY.half };
}

// The kind of land alone (ambienceTile).
export const ambienceKind = (sim, x, y, farmsAreNature = false) =>
  ambienceTile(sim, x, y, farmsAreNature).kind;

// Whether the city's farms sound like nature: so in a city whose buildings are of the set whose
// line in the city scheme ends in 1 (the bridge at 0x100122f2; see schemeNumber).
const farmsAreNature = (sim) => schemeNumber(sim, 'BuildingSets', 'building') === 1;

// The tiles of a view counted by kind: { total, counts, busy } with counts[kind] the number of
// tiles of each kind and busy[kind] how busy they are between them (the sum of each tile's 0 to
// 100).  `tiles` is a list of [x, y].
export function countLand(sim, tiles) {
  const counts = new Array(LAND_KINDS).fill(0);
  const busy = new Array(LAND_KINDS).fill(0);
  const farms = farmsAreNature(sim);
  for (const [x, y] of tiles) {
    const tile = ambienceTile(sim, x, y, farms);
    counts[tile.kind]++;
    busy[tile.kind] += tile.busy;
  }
  return { total: tiles.length, counts, busy };
}

// The tiles the engine counts at zoom 3/5: every second one each way, from the corner of the
// view (0x1000aa9e; which corner it counts from is an estimate, the view's least x and y here).
export function everySecondTile(tiles) {
  let x0 = Infinity;
  let y0 = Infinity;
  for (const [x, y] of tiles) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
  }
  return tiles.filter(([x, y]) => !((x - x0) & 1) && !((y - y0) & 1));
}

// How built-up a view is, 0 to 100: twice the shares of homes, commerce and industry in it, each
// share a whole number of hundredths (0x1000997c, from the shares the count gives at 0x1000ab37).
export function builtUp(count) {
  if (!count.total) {
    return 0;
  }
  const share = (kind) => Math.floor((count.counts[kind] * 100) / count.total);
  return Math.min(100, 2 * (share(LAND.homes) + share(LAND.commerce) + share(LAND.industry)));
}

// The loudness of zoom 4/5's steady loop for a view built up so much (0 to 100), 0 to 1024 of the
// ambience volume: silent up to 10, then from 400 rising with the share to full
// (0x100099a4; `ZoomLoopVol` is the table's option, 1024).
export function zoomLoopVolume(built, zoomLoopVol = 1024) {
  if (built <= 10) {
    return 0;
  }
  const volume = Math.floor((zoomLoopVol * built) / 100);
  return volume ? Math.min(1024, volume + 400) : 0;
}

// What the game is told about a disaster (SC3DisasterLayer.ini): the disaster's sound number and
// how many of it make it as bad as it gets, from a line of its section ("[FireDisaster]
// 0x621cda33=20,62": 20 fires, sound 62; "[TornadoDisaster] 0x02963821=5,60").
function disasterLine(assets, section, fallback) {
  const lines = assets && assets.ini ? assets.ini.get('sc3disasterlayer.ini') : null;
  for (const [, value] of wholeSection(lines, section)) {
    const [most, sound] = value.split(',').map(Number);
    if (most > 0 && sound > 0) {
      return { most, sound };
    }
  }
  return fallback;
}
export const fireDisaster = (assets) =>
  disasterLine(assets, 'FireDisaster', { most: 20, sound: 62 });
export const tornadoDisaster = (assets) =>
  disasterLine(assets, 'TornadoDisaster', { most: 5, sound: 60 });
// "[RiotDisaster] 0x4296380e=3,63": its loop starts with the first riot to rage and is louder
// while one is on the screen (SIMDSTR.DLL 0x1000d3e1, 0x1000d408, 0x1000d21c).
export const riotDisaster = (assets) =>
  disasterLine(assets, 'RiotDisaster', { most: 3, sound: 63 });
// The whirlpool's section is empty; its code names its sound itself (SIMDSTR.DLL 0x1001d21a), as
// the earthquake's does (0x100029fe).
export const WHIRLPOOL_SOUND = 229;
export const QUAKE_SOUND = 61;
// The locusts' section is empty too: the swarm names its own sounds (SIMSPR.DLL, the swarm
// sprite): AUDIO.INI [Disaster] 233 "DisasterLocustSwarm" (loop 234, LocustSw.WAV) while swarms
// fly, and 235 "DisasterLocustsEat" (loop 236, LocustEa.xa) while one eats.
export const LOCUST_SOUND = 233;
export const LOCUST_EAT_SOUND = 235;
// The toxic cloud's section is empty as well; its code starts its loop, AUDIO.INI [Disaster] 175
// "DisasterToxicCloud" (loop 176, ToxCloud.wav), and while it rains 231 "DisasterToxicRain" (loop
// 232, ToxRain.xa) (SIMDSTR.DLL 0x10016ebd).
export const TOXIC_SOUND = 175;
export const TOXIC_RAIN_SOUND = 231;
// A UFO's loop: its code sends sound 74 as the saucers come, and says whether one is on the screen
// each tick (SIMDSTR.DLL 0x10019aed, messages (1, 0x4a) and (5, 0x4a, on)).
export const UFO_SOUND = 74;
// Space junk's loop, AUDIO.INI [Disaster] 237 "DisasterSpaceJunk" (loop 238, SpJunk.WAV), heard in
// the surface view only.  **Estimate:** it plays while the pieces fall, from the first to the
// last word.
export const JUNK_SOUND = 237;
// The car alarms after an earthquake, at zoom 3/5, 4/5 and 5/5 (AUDIO.DLL 0x1001405a).
export const QUAKE_ALARMS = { 3: 147, 4: 148, 5: 149 };

// How bad the fires are, 0 to 100, as the disaster code tells the engine (SIMDSTR.DLL 0x10005488):
// a hundredth for each fire in a hundred over the number that makes it as bad as it gets.
export const fireSeverity = (fires, most = 20) => Math.min(100, Math.floor((fires * 100) / most));

// The loudness of a disaster's loop (0x10013f02), in the game's 0 to 1024 with the ambience
// volume `ambience` in it.  The table says how each disaster is heard (AUDIO.INI [Disaster]):
//   0, by how bad it is: three fifths of the ambience volume and up to two fifths more by how bad
//      it is; 100 less for each zoom step out beyond 4/5; 250 less when none of it is on the
//      screen; never under half the ambience volume (fire, tornado, riot, whirlpool);
//   1 and 2, the ambience volume as it is (1 on the surface only, 2 in every view: the
//      earthquake).
// Silent under the ground but for the second way.
export function disasterVolume({ severity, ambience, zoom, onScreen, surface = true, heard = 0 }) {
  if (heard === 2) {
    return ambience;
  }
  if (!surface) {
    return 0;
  }
  if (heard === 1) {
    return ambience;
  }
  if (heard !== 0) {
    return 0;
  }
  let volume = Math.trunc((severity * ambience * 2) / 500) + Math.trunc((ambience * 3) / 5);
  if (zoom < 4) {
    volume += (zoom - 4) * 100;
  }
  if (!onScreen) {
    volume -= 250;
  }
  return Math.max(volume, Math.trunc(ambience / 2));
}

// The squares round the middle of the view whose buildings may be heard by chance (0x1000a145):
// 3 tiles a zoom step from the nearest zoom and one more, so 6 each way at zoom 4/5 and 3 at 5/5.
// The square runs from the middle less that many to the middle plus that many, the last left out,
// kept on the map.  Below zoom 4/5 (the table's `BuildingsInAmbienceMinZoom`) none.
export function chanceSquare(centre, zoom, N, minZoom = 4) {
  if (zoom < minZoom) {
    return null;
  }
  const half = 3 * (6 - zoom);
  const [cx, cy] = centre;
  return {
    x0: Math.max(0, cx - half),
    y0: Math.max(0, cy - half),
    x1: Math.min(N, cx + half),
    y1: Math.min(N, cy + half),
  };
}

// The building sounds woken by a view: the own sound of every building on a tile of the square
// round its middle, as a set of sound numbers.  A sound is one line of the table, so two
// buildings with the same sound share it.
export function wokenSounds(sim, square) {
  const woken = new Set();
  if (!square) {
    return woken;
  }
  const editor = sim.editor;
  let last = null;
  for (let x = square.x0; x < square.x1; x++) {
    for (let y = square.y0; y < square.y1; y++) {
      const building = editor.buildingAt(x, y);
      if (!building || building === last) {
        continue;
      }
      last = building;
      const sound = ownSound(sim, building);
      if (sound) {
        woken.add(sound);
      }
    }
  }
  return woken;
}

// Whether one of a woken building's files plays now: ten times a second the engine draws a number
// out of 2^32 and plays the file if it is under the file's chance times the table's
// `BuildingRandMultiplier` (10,000), so a file with a chance of 600 plays about once in 72
// seconds (0x10014521).  `random` returns 0 to 1.
export const chanceNow = (chance, multiplier, random) =>
  Math.floor(random() * 4294967296) < chance * multiplier;

// The loudness of a building heard by chance, in the game's 0 to 1024: the ambience volume, 400
// (the table's `BuildingsInAmbienceAttenuation`) less for each zoom step out from 5/5; a sound
// that would be 300 or quieter is not played (0x100145e4).
export function chanceVolume(ambience, zoom, attenuation = 400) {
  const volume = ambience - (5 - zoom) * attenuation;
  return volume > 300 ? volume : 0;
}

// ----- the ambience mix -----

// The scripts the engine plays (Sfx/ZONES, each in a folder of its own; formats/fsc.js), by the
// names this module gives them.  The game loads them as it starts (0x100082b1).
export const SCRIPTS = {
  nature: 'sfx/zones/nature/nature.fsc',
  desert: 'sfx/zones/nature/desert.fsc',
  jungle: 'sfx/zones/nature/jungle.fsc',
  arctic: 'sfx/zones/wind/arctic.fsc',
  commercial: 'sfx/zones/commercial/commercial.fsc',
  industrial: 'sfx/zones/industrial/industrial.fsc',
  residential: 'sfx/zones/residential/residential.fsc',
  wind: 'sfx/zones/wind/wind.fsc',
  construction: 'sfx/zones/construction/construction.fsc',
  water: 'sfx/zones/water/water.fsc',
  zoom3: 'sfx/zones/zoom3/zm3.fsc',
  zoom3city: 'sfx/zones/zoom3city/zm3city.fsc',
  traffic: 'sfx/zones/traffic/traffic.fsc',
  farms: 'sfx/zones/agri/agricult.fsc',
  seaport: 'sfx/zones/seaport/seaport.fsc',
  airport: 'sfx/zones/airport/airports.fsc',
  abandoned: 'sfx/zones/abandoned/abandoned.fsc',
  garbage: 'sfx/zones/garbage/garbage.fsc',
  crime: 'sfx/zones/crime/crime.fsc',
  unpowered: 'sfx/zones/unpowered/unpwrd.fsc',
  pipes: 'sfx/zones/pipes/pipes.fsc',
  subway: 'sfx/zones/subway_v/subway_v.fsc',
};

// The mix's line for each kind of land (built at 0x100082b1 by 0x10004e72): how much a tile of it
// weighs, whether it takes part in sharing the mix out, the share under which it drops out, how
// busy its tiles are moves its script's row (by `place` tenths of the busyness; a negative one
// counts down from the last row), its script, and whether it plays on through a disaster.
//   `nature` is whichever of the four nature scripts the city's scheme picks (natureScript).
export const MIX = [
  { kind: 0, weight: 100, shared: true, threshold: 101, place: 0, script: '', inDisaster: true },
  { kind: 1, weight: 34, shared: true, threshold: 25, place: -500, script: 'nature' },
  { kind: 2, weight: 200, shared: true, threshold: 25, place: 100, script: 'residential' },
  {
    kind: 3,
    weight: 300,
    shared: true,
    threshold: 25,
    place: 100,
    script: 'commercial',
    inDisaster: true,
  },
  {
    kind: 4,
    weight: 300,
    shared: true,
    threshold: 25,
    place: 100,
    script: 'industrial',
    inDisaster: true,
  },
  { kind: 5, weight: 800, shared: false, threshold: 0, place: 100, script: 'construction' },
  { kind: 6, weight: 34, shared: true, threshold: 25, place: 0, script: 'water', inDisaster: true },
  { kind: 7, weight: 100, shared: true, threshold: 101, place: 0, script: '', inDisaster: true },
  { kind: 8, weight: 200, shared: true, threshold: 25, place: 0, script: 'farms' },
  {
    kind: 9,
    weight: 200,
    shared: true,
    threshold: 50,
    place: 0,
    script: 'abandoned',
    inDisaster: true,
  },
  {
    kind: 10,
    weight: 300,
    shared: true,
    threshold: 25,
    place: 100,
    script: 'airport',
    inDisaster: true,
  },
  {
    kind: 11,
    weight: 300,
    shared: true,
    threshold: 25,
    place: 100,
    script: 'seaport',
    inDisaster: true,
  },
  { kind: 12, weight: 100, shared: true, threshold: 50, place: 0, script: '', inDisaster: true },
  { kind: 13, weight: 100, shared: true, threshold: 101, place: 0, script: '', inDisaster: true },
  {
    kind: 14,
    weight: 250,
    shared: false,
    threshold: 30,
    place: 0,
    script: 'garbage',
    inDisaster: true,
  },
];

// Which nature script the city has (0x1000a9a8): the arctic wind where the landscape is the snow
// (its scheme number 3), otherwise by the trees: nature, the desert's (1) or the jungle's (2).
export function natureScript(sim) {
  if (schemeNumber(sim, 'LandScapes', 'landscape') === 3) {
    return 'arctic';
  }
  const trees = schemeNumber(sim, 'FloraSets', 'flora');
  return trees === 1 ? 'desert' : trees === 2 ? 'jungle' : 'nature';
}

// a share rounds up to the next quarter when within this of it (0x1000ac6b)
const QUARTER = 25;

const ROUND_UP_WITHIN = 10;

// The mix of a view counted by kind (0x1000a995): for each line of MIX its share, 0 to 100 for
// the lines that share (rounded up to a quarter when close), the plain weighted share for the two
// that do not (construction up to 800, the landfill to 250); and how busy its tiles are on
// average.  Null when no line that shares has anything (the engine then leaves its scripts be).
//   Each kind's weighted share is its weight times its part of the tiles.  The shares of the kinds
// that drop out (under their threshold, or not sharing) are handed to those that stay in
// proportion to theirs, and those that stay are made to add up to 100.
export function mixShares(count) {
  const total = count.total;
  const shares = MIX.map((line) =>
    count.counts[line.kind] ? Math.trunc((line.weight * count.counts[line.kind]) / total) : 0,
  );
  const busy = MIX.map((line) =>
    count.counts[line.kind] ? Math.trunc(count.busy[line.kind] / count.counts[line.kind]) : 0,
  );
  const stays = (line, i) => line.shared && shares[i] >= line.threshold;
  let kept = 0;
  let dropped = 0;
  MIX.forEach((line, i) => {
    if (stays(line, i)) {
      kept += shares[i];
    } else {
      dropped += shares[i];
    }
  });
  if (kept) {
    const before = shares.slice();
    MIX.forEach((line, i) => {
      if (line.shared) {
        shares[i] =
          before[i] >= line.threshold ? before[i] + Math.trunc((before[i] * dropped) / kept) : 0;
      }
    });
  }
  let sum = 0;
  MIX.forEach((line, i) => {
    if (line.shared) {
      sum += shares[i];
    }
  });
  if (!sum) {
    return null;
  }
  MIX.forEach((line, i) => {
    if (!line.shared) {
      return;
    }
    let share = Math.trunc((shares[i] * 100) / sum);
    const up = QUARTER - (share % QUARTER);
    if (up < ROUND_UP_WITHIN) {
      share += up;
    }
    shares[i] = Math.min(100, share);
  });
  return { shares, busy };
}

// the quietest a script of the mix plays at, of 1024, however small its share (the table's
// `AmbienceMinimumFadedVolume`)
const MIX_QUIETEST = 700;

// The row a line's script is put at for how busy its tiles are (0x1000ad32): `place` tenths of the
// busyness, kept within a thousand either way, a negative `place` counted from the end; null when
// the line moves no row.
export function mixRow(line, busy) {
  if (!line.place) {
    return null;
  }
  let row = Math.trunc((busy * line.place) / 10);
  row = Math.max(-1000, Math.min(1000, row));
  if (line.place < 0) {
    row += 1000;
  }
  return Math.min(1000, row);
}

// The volume a line's script is set to for its share (0x1000ad8b): from the quietest at no share
// to the player's volume at a full one.  `volume` is the player's volume (the ambience volume).
export function mixVolume(share, volume, quietest = MIX_QUIETEST) {
  return Math.min(
    1024,
    Math.trunc(((Math.trunc(((1024 - quietest) * share) / 100) + quietest) * volume) / 1024),
  );
}

// The crime and the want of power in view (in the look, 0x10009890): the average crime of the
// tiles, 0 to 100, and the part of them, 0 to 100, that holds a building without power (power
// plants left out). The game also counts a building in a state numbered 3, which the viewer has no
// match for.  `tiles` is a list of [x, y].
export function crimeAndPower(sim, tiles) {
  if (!tiles.length) {
    return { crime: 0, unpowered: 0 };
  }
  const N = sim.N;
  const editor = sim.editor;
  const powered = sim.powered;
  let crime = 0;
  let dark = 0;
  for (const [x, y] of tiles) {
    crime += sim.crimeAt(x, y);
    const building = editor.buildingAt(x, y);
    if (!building || !powered) {
      continue;
    }
    if (
      (building.st & 255) === OCCUPIED &&
      !powered[y * N + x] &&
      !sim.tuning.power.get(building.fam)
    ) {
      dark++;
    }
  }
  return {
    crime: Math.trunc((crime * 100) / (tiles.length * 255)),
    unpowered: Math.trunc((dark * 100) / tiles.length),
  };
}

// how fast the crime script beats for the crime in view: 65 for each 40 of crime (the look)
export const crimeTempo = (crime) => Math.trunc((crime * 65) / 40);

// how many of the no-power script's sounds play: twice the part of the view without power
export const unpoweredDensity = (share) => Math.min(100, 2 * share);

// The part of the tiles in view, 0 to 100, with a pipe (or, `subway`, the subway) under them
// (0x1000ae7a, 0x1000ae06).
export function undergroundShare(sim, tiles, subway = false) {
  if (!tiles.length) {
    return 0;
  }
  const editor = sim.editor;
  let under = 0;
  for (const [x, y] of tiles) {
    if (subway ? editor.subwayAt(x, y) : editor.pipeAt(x, y)) {
      under++;
    }
  }
  return Math.trunc((under * 100) / tiles.length);
}

// The figure for the traffic in view, 0 to 100, as the street simulation tells the engine
// (STRTSIM.DLL 0x1001f556, event 1026): the game adds up its street simulation's own map of
// traffic over its screen, takes 0.008 of it rounded and kept to 200, as a part of 200.  What that
// map holds is not read.  The viewer takes the average traffic of the tiles in view (roads and
// highways, 0 to 255 a tile as the game shows it), so that the size of the window does not change
// it, scaled so that the engine's figure (five times this, see trafficDensity) reaches its top in
// about the busiest tenth of the views of the game's cities and is about two fifths of it in the
// middle one: an estimate, set by ear (adding the tiles up as the game does puts even moderate
// traffic at the top).
export function trafficFigure(sim, tiles) {
  if (!sim.jam || !tiles.length) {
    return 0;
  }
  let sum = 0;
  for (const [x, y] of tiles) {
    sum += sim.trafficAt(x, y, 0) + sim.trafficAt(x, y, 1);
  }
  return Math.min(
    100,
    Math.round((sum * TRAFFIC_TOP_FIGURE) / (tiles.length * TRAFFIC_TOP_AVERAGE)),
  );
}

// the average traffic a tile in view at which the figure reaches the top of the traffic script
// (15, as 5 x 15 = 75): the busiest tenth of 24 by 24 views of the game's cities are above it
const TRAFFIC_TOP_AVERAGE = 26;

const TRAFFIC_TOP_FIGURE = 15;

// How busy the traffic script plays for the figure: the table's `TrafficDensityMultiplier` (5)
// times it, kept to 75, once it is at least `TrafficDensityMin` (1) (the look).
export function trafficDensity(figure, multiplier = 5, least = 1) {
  return figure >= least ? Math.min(75, multiplier * figure) : 0;
}
