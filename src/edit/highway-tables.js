// The highway's pieces and prices, as the game numbers them.  docs/systems/HIGHWAY-NOTES.md says where each
// is from: the game's tiling tables (Apps/Res/TilingRules/HWAY_GRND_*.txt), its price list, its
// code and the highways of the bundled cities.

// A highway is two lanes wide, each lane a tile.  `fam` is the kind number its plain pieces carry
// and the key of their price; `ramp`, `bridge` and `link` are the price list's entries for a piece
// of on-ramp, a tile of bridge and a connection to a neighbour.
export const HIGHWAY = { label: 'Highway', fam: 16001, ramp: 17202, bridge: 16004, link: 17207 };

// The plain lane of a highway running along x and of one running along y.  Turned 2 it is the lane
// on the side of lower y (or lower x), turned 0 the lane on the higher side.
export const LANE_X = 0x3acb;

export const LANE_Y = 0x49;

// Pieces that a tool places and the tiling rules leave where they are: the on-ramps, the bridges,
// the tunnels' mouths and the lanes on a slope.
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const HIGHWAY_RAMP_IDS = new Set(range(0x3b1a, 0x3b25));

export const HIGHWAY_BRIDGE_IDS = new Set([...range(0x3eaa, 0x3eaf), 0x3eb6, 0x3eb7]);

export const HIGHWAY_TUNNEL_IDS = new Set([...range(0x466b, 0x4680), ...range(0x46a4, 0x46ab)]);

export const HIGHWAY_SLOPE_IDS = new Set([0x370e, ...range(0x3afb, 0x3b01)]);

// Pieces the complex rules put on empty ground beside a highway: the outside of a curve and the
// corners of an interchange.  They are no part of what the player drew, so they are taken up and
// laid again whenever the highway near them changes.
export const HIGHWAY_CREATED = new Set([
  0x3a9c, 0x3a9d, 0x3aae, 0x3ab9, 0x3ad7, 0x3ad8, 0x3ae2, 0x3aea, 0x3af4, 0x3af9, 0x3b13, 0x3b14,
  0x3b15, 0x3b16, 0x3e9e, 0x3ea3,
]);

// A lane with a road, a railway or a power line passing under it: by what passes under, the piece
// that stands for a lane along y (LANE_Y) and for one along x (LANE_X).  The piece is turned as the
// lane is (all 1,894 such tiles in the bundled cities).
export const HIGHWAY_OVER = {
  road: [0x2bfa, 0x3afa],
  rail: [0x3e86, 0x3e87],
  power: [0x3abc, 0x3abd],
};

// The lanes on an even slope, by the rise across the tile and the way the highway runs: [the lane
// on the side of lower x or y, the other lane] where the high edge is toward lower x or y (turn
// 0); the two change places where it is toward higher (turn 2).
export const HIGHWAY_SLOPE = {
  1: { x: [0x3afe, 0x3b00], y: [0x3b01, 0x3aff] },
  2: { x: [0x370e, 0x3afc], y: [0x3afd, 0x3afb] },
};

// The eight on-ramps.  A ramp is three tiles in a row beside a lane, in the corner between the
// highway and a road that passes under it: [the first tile's piece, its turn, the way the row runs
// from the road, the side the highway lies on].  The second and third tiles are the pieces 4 and 8
// below the first, with the same turn.
export const HIGHWAY_RAMPS = [
  [0x3b22, 0, [1, 0], [0, -1]],
  [0x3b22, 2, [-1, 0], [0, 1]],
  [0x3b23, 0, [1, 0], [0, 1]],
  [0x3b23, 2, [-1, 0], [0, -1]],
  [0x3b24, 0, [0, 1], [1, 0]],
  [0x3b24, 2, [0, -1], [-1, 0]],
  [0x3b25, 0, [0, 1], [-1, 0]],
  [0x3b25, 2, [0, -1], [1, 0]],
];

// the road piece beside one ramp or two (the game's ROAD simple rules give them)
export const RAMP_ROADS = [0x3ac5, 0x3ac6, 0x3ac7];

// A highway bridge, a lane at a time (the game's HWAY_GRND_Bridges.txt and the 59 bridges of the
// bundled cities): for a highway along x and along y, and for the lane on the side of lower y or x
// and the other, the piece on the bank at the low end, a tile of deck, a tile with a pier and the
// piece on the bank at the high end, each as [id, turn].
export const HIGHWAY_BRIDGE = {
  x: [
    { start: [0x3eb7, 0], deck: [0x3ead, 0], pier: [0x3eab, 2], end: [0x3eb6, 2] },
    { start: [0x3eb6, 0], deck: [0x3ead, 2], pier: [0x3eab, 0], end: [0x3eb7, 2] },
  ],
  y: [
    { start: [0x3eae, 2], deck: [0x3eac, 2], pier: [0x3eaa, 2], end: [0x3eaf, 0] },
    { start: [0x3eaf, 2], deck: [0x3eac, 0], pier: [0x3eaa, 0], end: [0x3eae, 0] },
  ],
};

// how far above the water the banks of a highway bridge stand, and the fewest tiles of deck
export const HIGHWAY_BANK = 2;

export const HIGHWAY_BRIDGE_LEAST = 2;

// A highway tunnel's mouth is two tiles deep in each lane (SIMNTWRK.DLL 0x1001ca1a and the tables
// at 0x10031ff8 to 0x10032028).  By the way into the hill (0 = lower x, 1 = lower y, 2 = higher x,
// 3 = higher y): the outer and the inner piece of the lane on the side of lower y or x, then of the
// other lane.  All are turned 0 where the hill lies toward lower x or y and 2 where toward higher.
export const HIGHWAY_MOUTH = [
  { low: [0x46a9, 0x466c], high: [0x46ab, 0x466e] },
  { low: [0x46aa, 0x466d], high: [0x46a8, 0x466b] },
  { low: [0x46ab, 0x466e], high: [0x46a9, 0x466c] },
  { low: [0x46a8, 0x466b], high: [0x46aa, 0x466d] },
];

// the inner pieces, whose records say how far off the other mouth is, and the outer ones
export const HIGHWAY_MOUTH_INNER = new Set([0x466b, 0x466c, 0x466d, 0x466e]);

export const HIGHWAY_MOUTH_OUTER = new Set([0x46a8, 0x46a9, 0x46aa, 0x46ab]);

// The ground rises by this much across each of a mouth's two tiles, and the fewest tiles a highway
// tunnel hides in each lane.
export const HIGHWAY_TUNNEL_RISE = 4;

export const HIGHWAY_TUNNEL_LEAST = 3;
