// The game's sounds by number, as AUDIO.INI numbers them, and which of them a tool makes.
// docs/sound/SOUND-FORMATS-NOTES.md has the table and where each number was found in the game's
// code; docs/sound/SOUND-NOTES.md says which are wired to what in the viewer.

// The numbers the pages use, by a name of their own.
export const SOUND = {
  zoomIn: 1,
  zoomOut: 2,
  rotate: 4,
  bulldoze: 5,
  layRoad: 14,
  layPower: 16,
  // AUDIO.INI [Fading] 15 "UiLevelTerrain", 18 "UiTerrainRaise", 19 "UiTerrainLower" and 20
  // "UiLayWater", which SIMDIRT.DLL's Landscape tools play as the ground or the water moves
  levelTerrain: 15,
  layTrees: 17,
  terrainRaise: 18,
  terrainLower: 19,
  layWater: 20,
  plop: 22,
  play: 23,
  pause: 24,
  // the four speeds are 25 to 28
  speed: 24,
  error: 30,
  noMoney: 32,
  dispatchPolice: 34,
  dispatchFire: 35,
  // AUDIO.INI 246, played as a crop duster is sent (SIMDSTR.DLL 0x1000c5dc)
  dispatchDuster: 246,
  // AUDIO.INI [1ShotSfx] 48 "UiEarlyWarningSiren": the Emergency menu's warning siren
  // (SIMDSTR.DLL 0x100076a2 sends sound event 209, kBoxxEarlyWarningSiren, which plays 48)
  siren: 48,
  // AUDIO.INI [1ShotSfx] 57 to 59 and 64, the omens before an earthquake (AUDIO.DLL 0x1000a8f4
  // takes the game's event 218, kDisasterPremonition): a tremor, and an animal by the land in view
  // (a statue's creak where nature has it, a dog among homes, a cat among shops and industry)
  omenTremor: 57,
  omenNature: 58,
  omenHomes: 59,
  omenShops: 64,
  zone: 38,
  dezone: 44,
  layPipe: 50,
  layRail: 51,
  layTunnel: 52,
  laySubway: 53,
  queryResidential: 136,
  queryCommercial: 137,
  queryIndustrial: 138,
  queryConstruction: 139,
  queryWater: 140,
  queryAbandoned: 143,
  queryPower: 144,
  queryTree: 151,
  layBridge: 152,
  queryLandfill: 172,
  queryAirport: 173,
  querySeaport: 174,
  // a whirlpool swallows a marina or seaport building (SIMDSTR.DLL 0x1001d64a)
  whirlpoolSwallows: 240,
  // a whirlpool wrecks a bridge (SIMDSTR.DLL 0x1001da8f, "WhirlpoolDestroysBridge") and sucks a
  // ship or boat under (0x6491d945, "WhirlpoolSucksUpBoat")
  whirlpoolBridge: 239,
  whirlpoolSinks: 251,
  // The UFO's sounds, which the saucer's sprite code plays (SIMSPR.DLL): AUDIO.INI [1ShotSfx] 77
  // "UfoVaporizeBuilding" as its laser starts on a building (0x100329f3) and 78 "UfoMakeCropCircle"
  // on a block of fields (0x1003267f).  When the rest play is an estimate: [Disaster] 75
  // "DisasterUfoSuckUpPeople" as it takes someone up, 80 "UfoFireLaserBomb" and 95
  // "UfoLaserBombHit" as the building is hit, 79 "UfoExplodes" as one blows up
  ufoSuck: 75,
  ufoBomb: 80,
  ufoHit: 95,
  ufoCircle: 78,
  ufoVaporize: 77,
  ufoBlast: 79,
  // Space junk (SIMDSTR.DLL 0x10011e52): AUDIO.INI 243 "SpaceJunkHits" where a piece lands on land,
  // 244 "SpaceJunkShakesScreen" with a hit that shakes the screen, 250 "SpaceJunkHitsWater"
  junkHits: 243,
  junkShakes: 244,
  junkWater: 250,
  // AUDIO.INI 170, thunder with each bolt of lightning in the city view (SIMSPR.DLL 0x1002bf43;
  // motion/sky.js)
  thunder: 170,
  queryTreeDesert: 252,
  queryTreeJungle: 253,
  // the interface's own (SIMUI plays them from about a hundred places): which control of the game
  // page's kit makes which is an estimate (docs/ui/FRAME-NOTES.md, "Sound")
  buttonClick: 12,
  tickBox: 13,
  closeWindow: 56,
  smallClick: 146,
};

// What laying a line with a tool sounds like.  The road, power line, pipe, rail and subway numbers
// are the ones the game's network tools send (SIMNTWRK.DLL); the highway has none of its own in
// the table and is taken to share the road's (an estimate).
const LAY_SOUND = {
  road: SOUND.layRoad,
  highway: SOUND.layRoad,
  rail: SOUND.layRail,
  power: SOUND.layPower,
  pipe: SOUND.layPipe,
  subway: SOUND.laySubway,
};

// Connecting a line at the edge of the map to the neighbour there: one number for each kind of
// line, all the same sound (SIMNTWRK.DLL sends the road's; the others are the table's).
const LINK_SOUND = { road: 36, highway: 36, rail: 37, pipe: 45, power: 46, subway: 145 };

// The sound of a line a tool has just laid: the bridge's where it crossed water on one, the
// tunnel's where one was bored, else the tool's own.  A power line goes over water on pylons, not
// on a bridge.  `laid` is { bridge, tunnel }.
export function laySound(tool, laid = {}) {
  if (laid.tunnel) {
    return SOUND.layTunnel;
  }
  if (laid.bridge && tool !== 'power') {
    return SOUND.layBridge;
  }
  return LAY_SOUND[tool] || 0;
}

// The sound of connecting a line of a kind to a neighbour.
export const linkSound = (kind) => LINK_SOUND[kind] || LINK_SOUND.road;

// The sound of choosing a speed (1 to 4) or of stopping the clock (0).
export const speedSound = (speed) => (speed ? SOUND.speed + speed : SOUND.pause);
