// How the city view looks: tile sizes by zoom, the options a Scene takes and the colours and light
// levels measured off the game (docs/systems/GROUND-NOTES.md for the ground, water and zones,
// docs/systems/GROUND-NOTES.md for the underground view).

// tile width in pixels at zoom 0..4
export const TILE_W = (z) => 8 << z;

export const OPTS = {
  heightK: 1 / 8,
  zones: true,
  underground: false,
  subway: false,
  edges: true,
  grid: true,
  // What stands above the ground (the game's View City Layers): each kind of thing on or off.
  // `netKind(id)` says whether a network piece is 'transport' or 'power', `zoned(building)` whether
  // a building is one of the zones' own; without them everything is shown.
  show: null,
  netKind: null,
  zoned: null,
  // A data map laid over the city (City Layer Views): a packed colour for each map tile
  // (y * N + x), 0 where the tile keeps its own ground.  The tiles it colours lose their trees
  // and, with show.zoned off, their buildings.
  data: null,
};

// landscape id -> land colour table, from SC3CityScheme.ini [LandScapes] inside Apps/Sys/SYS.PAK
export const LANDSCAPE = { c55a6d62: 3, c55a6d84: 2, '655b8076': 5, e55b8055: 4 };

// zone codes from SC3ZoneLayer.ini: 1-3 residential, 5-7 commercial, 9-11 industrial
// (light/medium/dense), 14 airport, 15 seaport, 17 landfill.  Zone colours at zoom 3/5.  Measured
// off recorded play: the three light shades and landfill (the beginner's guide and a screenshot
// agree to a unit), and medium residential, dense industrial and seaport (the longplay, part 5 at
// 1:47, 3:51 and 11:13, where the price tag under the pointer names the density: $20 and $50 a
// tile).  A denser zone is not a darker one: it is a stronger colour, with less blue in the greens
// and yellows (dense industry is orange).  The game keeps its zone colours in PALBASIC.BMP (rows 21
// to 32: industrial dense, medium, light; residential the same; commercial the same; airport,
// seaport, landfill), and the seven measured shades are 92% of that file's, to 7 units in 255.
// Dense residential, medium industrial, the two denser commercial shades and airport were never
// caught on a recording: they are that file's colours at 92% (docs/systems/ZONE-COLOURS-NOTES.md).
// The game draws everything on the ground a little lighter at each step out and darker at each step
// in.
export const ZONE_RGB = {
  1: [82, 132, 73],
  2: [76, 120, 49],
  3: [43, 102, 15],
  5: [100, 104, 148],
  6: [79, 87, 153],
  7: [62, 64, 163],
  9: [164, 146, 74],
  10: [181, 143, 36],
  11: [220, 133, 8],
  14: [104, 176, 186],
  15: [90, 172, 136],
  17: [117, 91, 68],
};

// Beyond the game (app/extensions.js): the colours of the clean industry zones, by zone code, and
// of the farm zone.  Ours: the game has no such zones.  Greener than the game's industrial yellows
// and oranges, the farm a wheat colour paler than light industry.
const CLEAN_RGB = { 9: [150, 178, 72], 10: [128, 178, 40], 11: [100, 178, 10] };
export const FARM_RGB = [204, 182, 118];

// The colour of a zone with a tag beyond the game (city/extension-overlay.js TAG: 1 clean, 2
// farm), or undefined for none.
export const taggedRGB = (code, tag) =>
  tag === 1 ? CLEAN_RGB[code] : tag === 2 ? FARM_RGB : undefined;

// by zoom; 3/5 -> 4/5 and 3/5 -> 2/5 measured, the ends continue the trend
export const ZONE_SHIFT = [
  [14, 13, 13],
  [8, 7, 7],
  [0, 0, 0],
  [-10, -5, -8],
  [-13, -8, -11],
];

// the column of the land table that level ground uses, by zoom (2/5, 3/5, 4/5 measured)
export const FLAT_LIGHT = [14, 11, 8, 4.5, 3.5];

// the column the sand at the water's level uses at the close zooms: the beach is as bright at 4/5
// as at 3/5, where the grass is not (measured on four shores)
export const SAND_LIGHT = 12;

// how much lighter the cut faces at the map's edge are drawn, by zoom (2/5 and 3/5 measured)
export const EDGE_LIFT = [24, 18, 12, 6, 0];

export const EDGE_ROWS = 1.125;

// table rows per unit of depth below the surface; below this height the face is duller
export const BEDROCK = 16;

export const WATER_FAR = [18, 14, 1]; // the water is this much lighter at the two furthest zooms

// Polluted water.  The game's colour for a corner of the water (SIMDIRT.DLL 0x10013fab, 0x1001477f)
// asks the pollution layer whether the tile up and to the left of the corner (the corner's own
// tile at the map's top and left edges) is polluted: its square's water pollution at
// SC3Pollution.ini's WaterPollutedThreshold or more (SIMECO.DLL 0x10008e89, 2,000).  A polluted
// corner is drawn half-way between the water's colour and entry 51 (0x33) of PALBASIC.BMP, a
// muddy brown (110, 82, 0), lightened at the far zooms as the water is (0x10013503, 0x10013208).
// Between the corners the colour passes evenly, as the water's does.
export const FOUL_WATER = 51;
export const FOUL_THRESHOLD = 2000;

// The underground view.  The soil is the game's PALUNDER table, by height and light as the land is,
// under a wash of colour that says what the tile is.  Measured on the longplay (part 5 at 3:02,
// 6:28 and 13:42, zoom 4/5): every colour there is 42% of the table's and 58% of one of these six.
// Bare ground is brown; a road, and bare ground that a pipe's water reaches, grey; zoned land
// without water orange, paler while it is empty; with water, teal while it is empty and blue once
// it is built on.
export const UNDER_WASH = 148; // of 256

// bare, grey, zoned dry, built dry, zoned wet, built wet
export const UNDER_RGB = [
  [88, 56, 29],
  [87, 85, 83],
  [129, 85, 51],
  [157, 74, 18],
  [41, 83, 118],
  [15, 48, 161],
];

export const BACKDROP = [82, 89, 107]; // the slate colour the game shows beyond the map's edge

export const ZONE_NAME = {
  1: 'Light residential zone',
  2: 'Medium residential zone',
  3: 'Dense residential zone',
  5: 'Light commercial zone',
  6: 'Medium commercial zone',
  7: 'Dense commercial zone',
  9: 'Light industrial zone',
  10: 'Medium industrial zone',
  11: 'Dense industrial zone',
  14: 'Airport zone',
  15: 'Seaport zone',
  17: 'Landfill zone',
};

// A colour as the 32-bit number a pixel buffer holds.
export const pack = (r, g, b) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;

// a corner this close to the water level counts as level with it; the coast is a hard line, as in
// the game
export const WET = 0.02;

export const NOISE = new Uint8Array(4096);

{
  let s = 12345;
  for (let i = 0; i < 4096; i++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    NOISE[i] = s >>> 24;
  }
}

// A palette bitmap as a list of pixel colours.
export function pal32(bitmap) {
  const colours = new Uint32Array(bitmap.w * bitmap.h);
  for (let i = 0; i < colours.length; i++) {
    colours[i] = pack(bitmap.rgb[3 * i], bitmap.rgb[3 * i + 1], bitmap.rgb[3 * i + 2]);
  }
  return colours;
}
