// What a tile sounds like when it is queried and when something is placed on it: a building's own
// sound (the fire station's bell, the school's children), or a general one for what is there.
// The rule is the game's, read from AUDIO.DLL: the engine's part at 0x1000904a (Query), 0x1000af17
// (placing) and 0x1000aff8 and 0x1000b212 (the general sounds), and the questions it puts to the
// city at 0x100111ec to 0x10012320.  docs/sound/SOUND-NOTES.md has the reading; what is an estimate here
// is said where it stands.
//
// No browser needed: everything here answers with sound numbers, which the table
// (formats/audio-table.js) turns into files.
import { wholeSection } from '../formats/settings.js';
import { POWER_LINE, RAILS, carries } from '../query/query.js';
import { GARBAGE_PILED, LANDFILL_ZONE, TILE_MOST } from '../sim/utilities/landfill.js';
import { ABANDONED, BUILDING } from '../sim/rules.js';
import { SOUND } from './one-shots.js';

const SOUND_BLD = 0x57e;

const SOUND_NET = 0xa317745f;

// a building's states beyond abandoned and being built: destroyed, and damaged by fire
const RUINED = new Set([8, 16]);

// The three views the game has, as its sound engine numbers them.
export const SOUND_VIEW = { surface: 0, subway: 1, pipes: 2 };

// The view the page's own name for it means ('' on the surface, 'pipes', 'subway').
export const soundView = (name) =>
  name === 'pipes' ? SOUND_VIEW.pipes : name === 'subway' ? SOUND_VIEW.subway : SOUND_VIEW.surface;

// The kinds of land the engine tells apart when it has no better answer, by zone code (the
// game's table at 0x10026b2c): homes, commerce, industry, airport, seaport, landfill.  A code not
// here is none of them.
const ZONE_KIND = {
  1: 'r',
  2: 'r',
  3: 'r',
  5: 'c',
  6: 'c',
  7: 'c',
  9: 'i',
  10: 'i',
  11: 'i',
  13: 'i',
  14: 'airport',
  15: 'seaport',
  16: 'i',
  17: 'landfill',
};

// A building on unzoned land counts as the zone its family's group would stand on.  The groups are
// the game's own (CitySim.ini, AgentTypeHierarchy), asked in this order (0x10012084 on).
const GROUP_ZONE = [
  [3000, 2],
  [5000, 6],
  [8000, 10],
  [11000, 13],
  [12310, 14],
  [12330, 15],
  [12850, 17],
];

// The sound of each kind when the tile is queried and when something is placed there.  On placing
// the airport, the seaport and the landfill answer with their buildings' sounds.
const KIND_SOUND = {
  query: {
    r: SOUND.queryResidential,
    c: SOUND.queryCommercial,
    i: SOUND.queryIndustrial,
    airport: SOUND.queryAirport,
    seaport: SOUND.querySeaport,
    landfill: SOUND.queryLandfill,
  },
  place: {
    r: SOUND.queryResidential,
    c: SOUND.queryCommercial,
    i: SOUND.queryIndustrial,
    airport: 0x103,
    seaport: 0x123,
    landfill: 0x138,
  },
};

// The sound number a building's record carries: the third number of its property 0x6f, 0 for
// none.
function recordSound(assets, type, id) {
  const record = assets.occupant(type, id);
  const sound = record && record.get(0x6f);
  return (sound && sound[0] && sound[0][2]) || 0;
}

// The sound number a building's own record carries, whatever state it is in.
export const ownSoundOf = (assets, building) => recordSound(assets, SOUND_BLD, building.id);

// A building's own sound, 0 for none.  It is the sound of what the city view shows: an abandoned
// building and one being built have the sounds of the stand-ins the game draws for them, and a
// ruin has none.  (That the game asks the stand-in is an estimate: its general sounds for an
// abandoned building and a building site are the same two files.)
export function ownSound(sim, building) {
  const assets = sim.editor.assets;
  const shown = assets.shownAs(building, sim.city.litterAt(building.x, building.y));
  return recordSound(assets, SOUND_BLD, shown);
}

// Whether a kind of building belongs to a group of the game's tree of kinds.
export function inGroup(parents, fam, group) {
  for (let kind = fam, steps = 0; kind && steps < 8; kind = parents.get(kind), steps++) {
    if (kind === group) {
      return true;
    }
  }
  return false;
}

// The general kind of a tile, as the engine asks for it (0x10012011): 'r', 'c', 'i', 'airport',
// 'seaport', 'landfill', 'site' for a building being built on zoned land, 'abandoned', 'water',
// or '' for none of them.
function landKind(sim, x, y, building) {
  const zone = sim.city.zoneAt(x, y);
  if (zone) {
    const state = building ? building.st & 255 : 0;
    if (state === BUILDING) {
      return 'site';
    }
    if (state === ABANDONED) {
      return 'abandoned';
    }
    return ZONE_KIND[zone] || '';
  }
  if (!building) {
    return sim.editor.wet(x, y) ? 'water' : '';
  }
  const parents = sim.auraSettings.parents;
  if (!inGroup(parents, building.fam, 100)) {
    return '';
  }
  for (const [group, asZone] of GROUP_ZONE) {
    if (inGroup(parents, building.fam, group)) {
      return ZONE_KIND[asZone];
    }
  }
  return '';
}

// The number SC3CityScheme.ini ends a line of one of its lists with, for the set of that list the
// city uses (`slot` of city.sets: 'building', 'flora' or 'landscape'): the game's city scheme
// answers the sound engine's three questions with them (0x100122d5, 0x100122f2, 0x1001230f).
// Which question reads which list is an estimate, from the numbers each list has: the trees' list
// has 0, 1 and 2 (the tree sounds and the nature scripts of the desert and the jungle), the
// landscapes' has the snow's 3 (the arctic wind), the buildings' has 1 (farms as nature).
export function schemeNumber(sim, section, slot) {
  const lines = sim.editor.assets.ini.get('sc3cityscheme.ini');
  const id = sim.city.sets[slot];
  for (const [key, value] of wholeSection(lines, section)) {
    if (id && key.toLowerCase() === '0x' + id) {
      return +value.split(',').pop() || 0;
    }
  }
  return 0;
}

// Which of the game's sets of trees the city has: 1 and 2 have a tree sound of their own.
const treeSet = (sim) => schemeNumber(sim, 'FloraSets', 'flora');

// What stands on a tile's surface, for the general sounds: the first of these that is there.
function surfaceSound(sim, x, y, placing) {
  const editor = sim.editor;
  const city = sim.city;
  const building = editor.buildingAt(x, y);
  const piece = editor.pieceAt(x, y);
  const trees = city.treeIdAt(x, y) !== null;
  if (!building && !piece && !trees) {
    // bare ground says nothing; open water has its wave on Query
    return !placing && editor.wet(x, y) ? SOUND.queryWater : 0;
  }
  const state = building ? building.st & 255 : 0;
  if (!placing) {
    if (RUINED.has(state)) {
      return 0;
    }
    if (state === ABANDONED) {
      return SOUND.queryAbandoned;
    }
    // a landfill's square with much garbage on it answers with the trees' general sound: the
    // engine asks the city (its bridge's slot 0x50, 0x10011687) whether the tile is landfill zone
    // (17) and the pollution layer's IsGarbageAccumulated (SIMECO.DLL 0x10008eab: the square's
    // garbage, the word's low 15 bits, at least 16000, 0x1002026c), and takes the tree sound
    // (151) without asking which set of trees the city has, before it asks about trees
    if (
      sim.city.zoneAt(x, y) === LANDFILL_ZONE &&
      (sim.city.garbageWord(x, y) & TILE_MOST) >= GARBAGE_PILED
    ) {
      return SOUND.queryTree;
    }
  }
  if (trees && !building && !piece) {
    if (placing) {
      return SOUND.layTrees;
    }
    const set = treeSet(sim);
    return set === 1 ? SOUND.queryTreeDesert : set === 2 ? SOUND.queryTreeJungle : SOUND.queryTree;
  }
  if (piece) {
    const record = editor.assets.occupant(SOUND_NET, piece.id);
    const fam = ((record && record.get(0x65)) || [0])[0];
    // a tunnel's mouth is asked after the kinds of line (the engine's seventh kind of network,
    // which answers with the tunnel's sound; that it is the tunnel is an estimate)
    if (carries(fam) && !editor.tunnelAt(x, y)) {
      return SOUND.layRoad;
    }
    if (RAILS.has(fam) && !editor.tunnelAt(x, y)) {
      return SOUND.layRail;
    }
    if (POWER_LINE.has(fam)) {
      return SOUND.queryPower;
    }
    if (editor.tunnelAt(x, y)) {
      return SOUND.layTunnel;
    }
  }
  const kind = landKind(sim, x, y, building);
  if (kind === 'site') {
    return SOUND.queryConstruction;
  }
  if (kind === 'abandoned') {
    return SOUND.queryAbandoned;
  }
  if (kind === 'water') {
    return placing ? 0x169 : SOUND.queryWater;
  }
  return KIND_SOUND[placing ? 'place' : 'query'][kind] || 0;
}

// The sound of a Query on tile (x, y) in a view (SOUND_VIEW), 0 for silence.  On the surface a
// building answers with its own sound if it has one, and anything else with the general sound of
// what is there: a road with the road tool's sound, a railway with the rail tool's, a power line
// with the hum of a power plant, trees with a bird, water with a wave, homes, shops and factories
// with their kind's.  Under the ground a pump or a station that shows in the view answers with
// its own sound, a pipe with the pipe tool's and the subway with the subway tool's.
export function querySound(sim, x, y, view = SOUND_VIEW.surface) {
  const editor = sim.editor;
  if (!editor.inside(x, y)) {
    return 0;
  }
  if (view === SOUND_VIEW.surface) {
    const building = editor.buildingAt(x, y);
    return (building && ownSound(sim, building)) || surfaceSound(sim, x, y, false);
  }
  const subway = view === SOUND_VIEW.subway;
  const node = subway ? editor.subwayNode(x, y) : editor.waterNode(x, y);
  if (node) {
    const own = ownSound(sim, node);
    if (own) {
      return own;
    }
  }
  if (subway) {
    return editor.subwayAt(x, y) ? SOUND.laySubway : 0;
  }
  return editor.pipeAt(x, y) ? SOUND.layPipe : 0;
}

// The sounds of something having been placed on tile (x, y), in the order they play.  A building
// with a sound of its own gives that and then the thud of placing; one without gives the general
// sound of its kind.  Under the ground a station placed in the subway's view gives its own sound
// alone (the engine's branches for the two views under the ground are followed as they stand).
export function placeSounds(sim, x, y, view = SOUND_VIEW.surface) {
  const editor = sim.editor;
  if (!editor.inside(x, y)) {
    return [];
  }
  const building = editor.buildingAt(x, y);
  const own = building ? ownSound(sim, building) : 0;
  if (view === SOUND_VIEW.surface) {
    if (!building) {
      const general = surfaceSound(sim, x, y, true);
      return general ? [general] : [];
    }
    if (own) {
      return [own, SOUND.plop];
    }
    const general = surfaceSound(sim, x, y, true);
    return general ? [general] : [];
  }
  // under the ground: what shows in the view (a station in the subway's, a pump or a tower in the
  // pipes') answers as on the surface, without the thud
  const subway = view === SOUND_VIEW.subway;
  const node = subway ? editor.subwayNode(x, y) : editor.waterNode(x, y);
  const line = subway ? editor.subwayAt(x, y) : editor.pipeAt(x, y);
  const lay = subway ? SOUND.laySubway : SOUND.layPipe;
  if (node) {
    return own ? [own] : line ? [lay] : [];
  }
  if (subway) {
    return [lay];
  }
  return own ? [own] : [];
}

// Whether a date falls in a building sound's season ({ from: [month, day], to: [month, day] }, or
// null for all year): from its first day up to the day before its last (0x10014464), so the
// school's, 1 September to 1 June, runs across the new year and ends on 31 May.  A season that
// starts and ends in the same month with its end before its start is that month alone, without
// the days between.  Outside it the building is not heard by chance in the background.
export function inSeason(season, date) {
  if (!season) {
    return true;
  }
  const day = date.m * 100 + date.d;
  const from = season.from[0] * 100 + season.from[1];
  const to = season.to[0] * 100 + season.to[1];
  if (from < to) {
    return day >= from && day < to;
  }
  if (season.from[0] === season.to[0]) {
    return date.m === season.from[0] && (day >= from || day < to);
  }
  return day >= from || day < to;
}
