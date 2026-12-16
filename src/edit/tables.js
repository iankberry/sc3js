// What build mode can lay and what the game calls it: the record numbers of buildings and network
// pieces, the three surface networks and their pieces, water pipes, bridges, zones and their
// prices, and the groups the building picker shows.
// The numbers are the game's; docs/systems/TILING-NOTES.md, docs/systems/PRICES-NOTES.md and
// docs/systems/BRIDGES-NOTES.md say where each is from.

export const BLD_TYP = 0x57e;

export const BLD_CLS = 0x207edc0e;

export const BLD_FLAGS = 0x68100000;

export const NET_TYP = 0xa317745f;

export const NET_HI = 0x3000;

// neighbour bits used by the game's tables: bit 0 = x-1, 1 = y-1, 2 = x+1, 3 = y+1
export const DIRS = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
];

export const ALONG_X = 5;

export const ALONG_Y = 10;

// the eight neighbours in the order the game's simple rules number them
export const AROUND = [...DIRS, [-1, -1], [1, -1], [1, 1], [-1, 1]];

// directions 8-23 of the complex rules: the ring two tiles out, clockwise from two tiles toward x-1
export const FAR = [
  ...AROUND,
  [-2, 0],
  [-2, -1],
  [-2, -2],
  [-1, -2],
  [0, -2],
  [1, -2],
  [2, -2],
  [2, -1],
  [2, 0],
  [2, 1],
  [2, 2],
  [1, 2],
  [0, 2],
  [-1, 2],
  [-2, 2],
  [-2, 1],
];

// A wide road curve is a 2 x 2 block of four pieces with the same turn.  The complex rules make one
// where a straight road meets a diagonal (the last two sets; 0x36BC and 0x36C0 are the tile the
// game adds on the inside of the bend) and where a diagonal turns into the other diagonal (the
// first set).
export const CURVE_SETS = [
  [0x36b0, 0x36b1, 0x36b2, 0x36b3],
  [0x36ba, 0x36bb, 0x36bc, 0x36bd],
  [0x36be, 0x36bf, 0x36c0, 0x36c1],
];

export const CURVES = new Set(CURVE_SETS.flat());

export const CURVE_FILL = new Set([0x36bc, 0x36c0]);

// The three surface networks.  `rules` names the game's table
// (Apps/Res/TilingRules/<rules>_GRND_final.txt and _Set.txt).
// `fam` is the kind number the network's pieces carry (occupant property 0x65), which is also the
// key of their price.
// `slope` is the piece for a straight run up an even slope of 1 or 2 height units, as [running
// along y, running along x].
// The slope pieces are not in the final tables; these are the ones the bundled cities use on such
// tiles (road 0x1f on 391 of 391 plain tiles shaped 2,2,0,0 and so on - see TILING-NOTES.md).
// A power line's are pylons; its bare wire on a slope is SLOPE_WIRE, below.
// `diag` lists the pieces of a diagonal run: the half-tile diagonal itself, its two endings, and
// the pieces where a diagonal meets a straight stretch.  The game's simple rules
// (<rules>_GRND_SimpleRules.txt) say when each is used.  A power line has no diagonal pieces, and
// the game does not run one diagonally (see `turns` below).
export const NETS = {
  road: {
    label: 'Road',
    fam: 16000,
    rules: 'ROAD',
    slope: { 1: [0x2bc1, 0x2bc2], 2: [0x1f, 0x20] },
    diag: [0x23, 0x7cf, 0x4654, 0x2bc7, 0x2bc8, 0x2bc9, 0x2bca],
  },
  rail: {
    label: 'Rail',
    fam: 17000,
    rules: 'RAIL',
    slope: { 1: [0x3e89, 0x3e88], 2: [0x2f, 0x2e] },
    diag: [0x32, 0x33, 0x2d83, 0x2d84, 0x3ea8, 0x3ea9],
  },
  power: {
    label: 'Power line',
    fam: 17100,
    rules: 'POWR',
    slope: { 1: [0x46a0, 0x46a1], 2: [0x46a2, 0x46a3] },
    diag: [],
    // The game never steps a power line diagonally.  Every drag tool shares one path builder
    // (SIMNTWRK.DLL 0x1000488d) and only the power tool switches its staircase off (flag +0x64 of
    // the path, 0 from 0x1000fd4e, 1 for road, highway, rail, subway and pipe): the line runs along
    // the longer side of the drag to the pointer's row or column and turns there, the side along y
    // first when the two are equal (0x100054a0).  docs/systems/POWER-LINES-NOTES.md.
    turns: true,
  },
};

export const KINDS = Object.keys(NETS);

// A road's worn pieces, "Road Needing Repair" (sim/transport/road-wear.js): the game wears a plain
// straight road (0x1d) to one of three pothole pieces, picked at random, and a plain diagonal
// (0x23) to its own, and mends them back (SIMNTWRK.DLL 0x1000de17).  The game writes a worn piece's
// record with 0x800 in its high word where a laid road has NET_HI (Sacramento's three).
export const PLAIN_STRAIGHT = 0x1d;

export const PLAIN_DIAGONAL = 0x23;

export const WORN_STRAIGHT = [0x3ac0, 0x3ac1, 0x3ac2];

export const WORN_DIAGONAL = 0x235b;

export const WORN_PIECES = new Set([...WORN_STRAIGHT, WORN_DIAGONAL]);

export const WORN_HI = 0x800;

// Water pipes are a network of their own, under the ground: list 1 in the save, joined by the
// game's PIPE tables (Apps/Res/TilingRules/PIPE_GRND_*.txt) as roads are by theirs.  A pipe may run
// under anything: of the 123,194 pipes in the bundled cities 39% lie under a building, 44% under a
// road, rail or power line and 609 under water.  `slope` is the piece for a straight run up an even
// slope of 1 or 2 height units, as [running along y, running along x], turned as a road's slope
// piece is (1,694 of the 1,780 pipes on sloping ground in those cities are these).  A pipe's height
// in the file is always its tile's first corner.
export const PIPE = {
  label: 'Water pipe',
  fam: 17300,
  slope: { 1: [0x2d81, 0x2d82], 2: [0x2d7f, 0x2d80] },
};

// The water buildings are pieces of the pipe network too: the game's PIPE_GRND_Set.txt lists them
// beside the pipes (pump 220, tower 235, treatment plant 244, desalination plant 250), no bundled
// city has a pipe under one, and the pipes beside them join them.
export const WATER_NODE = { 12810: 0xdc, 12840: 0xeb, 12820: 0xf4, 12830: 0xfa };

// The subway is the other network under the ground: list 2 in the save, joined by the game's SUBW
// tables.  The game sets it up exactly as it does the pipes (SIMNTWRK.DLL 0x1000f3c6 beside
// 0x100101b6: the same flags, only the network's number differs), and the 30,175 subway tiles of
// the bundled cities bear that out: 13,312 lie under a building, 10,257 under a road, rail or power
// line and 332 under water, every one at the height of its tile's first corner.  `slope` is the
// piece for a straight run up an even slope of 1 or 2, as [running along y, running along x], as
// the game's SUBW_GRND_SlopeRULES.txt has them (241 of the 241 on sloping ground).
// docs/systems/SUBWAY-NOTES.md has the rest.
export const SUBWAY = {
  label: 'Subway',
  fam: 17400,
  slope: { 1: [0x2d61, 0x2d60], 2: [0x2d5f, 0x2d5e] },
};

// The two stations are pieces of the subway as the water buildings are pieces of the pipes: the
// game's SUBW_GRND_Set.txt lists them (Subway Station 233, Subway to Rail Connection 16010), no
// bundled city has a tube under one (1,745 stations), and the tubes beside them join them.
export const SUBWAY_NODE = { 12360: 0xe9, 12361: 0x3e8a };

// A long straight run of subway is drawn two tracks wide.  The game's SUBW_GRND_COMPLEXRULES.txt
// does it: the straight piece (along x, along y) becomes the "Subway Double Wide" piece, with a
// "Subway Zipperizer" where the wide stretch begins and ends.
export const SUBWAY_STRAIGHT = [0x2d5b, 0x2d5c];

export const SUBWAY_WIDE = { 0x3e8c: 0x2d5b, 0x3ea7: 0x2d5b, 0x3e8d: 0x2d5c, 0x3ea5: 0x2d5c };

// The shape of the bank at each end of a bridge, in height units above the water: the edge of the
// end tile toward the land and the edge toward the water, and the height the end piece is recorded
// at for a bridge along x and along y.  A road or rail ramp climbs from 3 to 5 (546 of 546 road
// ramps; the two ramp pictures are anchored differently, hence 5 and 7).  The shore piece of a
// power line stands on a tile levelled at 1 (82 of 82).
const ROAD_BANK = { land: 5, water: 3, z: [5, 7] };

// Bridges.  A road or rail line drawn straight across water becomes a bridge: a ramp piece on the
// last dry tile at each end and one piece on every tile between.  Which pieces, by the number of
// tiles between the ramps, is read off the 344 road and rail bridges in the bundled cities
// (docs/systems/BRIDGES-NOTES.md): a `unit` is a run of pieces laid `floor(tiles / unit length)`
// times in the middle (one time only for `once`), and `fill` goes on the tiles left over, half
// before (rounded down) and the rest after.  A plain bridge and a rail bridge alternate two pieces
// instead.  Each list is [running along x, running along y]; a piece is an id, or [id, turn].
// `ask` is the question the game's engineers put before they build (its strings 0x28b, and 0x2d2
// for a power line), with %s where the price goes, and `unpriced` the same question where nothing
// is charged; `yes` and `no` are the answers' buttons here.
export const BRIDGE_ASK = {
  ask: 'Bridge construction costs will be %s.  Do you wish to build a bridge?',
  unpriced: 'Do you wish to build a bridge?',
  yes: 'Build the bridge',
  no: 'No bridge',
};

export const BRIDGES = {
  road: {
    ...BRIDGE_ASK,
    noun: 'bridge',
    bank: ROAD_BANK,
    kinds: [
      {
        name: 'bridge',
        from: 2,
        ramp: [0x4683, 0x4682],
        alt: [
          (w) => (i) => (i % 2 === 1 || i === w - 1 ? 0x58 : 0x57),
          () => (i) => (i % 2 === 0 ? 0x2c07 : 0x2c01),
        ],
        ids: [
          [0x57, 0x58],
          [0x2c01, 0x2c07],
        ],
      },
      {
        name: 'arch bridge',
        from: 6,
        once: true,
        ramp: [0x4684, 0x4685],
        unit: [
          [0x4693, 0x4691, 0x468f, 0x468d, 0x468b, 0x4689],
          [0x468a, 0x468c, 0x468e, 0x4690, 0x4692, 0x4694],
        ],
        fill: [
          [0x4695, 0x4695],
          [0x4696, 0x4696],
        ],
      },
      {
        name: 'suspension bridge',
        from: 10,
        ramp: [0x4683, 0x4682],
        unit: [
          [0x2c04, 0x2c05, 0x53, 0x52, 0x51],
          [0x2c06, 0x2c08, 0x2c0b, 0x2c0a, 0x2c09],
        ],
        fill: [
          [0x58, 0x58],
          [0x2c07, 0x2c07],
        ],
      },
      {
        name: 'long suspension bridge',
        from: 18,
        ramp: [0x3ec3, 0x3ec6],
        unit: [
          [
            [0x2c28, 2],
            [0x2c27, 2],
            [0x2c26, 2],
            [0x2c25, 2],
            [0x2c24, 2],
            0x2c25,
            0x2c26,
            0x2c27,
            0x2c28,
          ],
          [
            0x3eb5,
            0x3eb4,
            0x3eb3,
            0x3eb2,
            0x3eb1,
            [0x3eb2, 2],
            [0x3eb3, 2],
            [0x3eb4, 2],
            [0x3eb5, 2],
          ],
        ],
        fill: [
          [0x2c02, 0x2c02],
          [0x3eb0, [0x3eb0, 2]],
        ],
      },
    ],
  },
  rail: {
    ...BRIDGE_ASK,
    noun: 'bridge',
    bank: ROAD_BANK,
    kinds: [
      {
        name: 'rail bridge',
        from: 2,
        ramp: [0x3b, 0x3c],
        alt: [
          (w) => (i) => (i % 2 === 1 || i === w - 1 ? 0x3e82 : 0x5a),
          () => (i) => (i % 2 === 0 ? 0x3e83 : 0x5b),
        ],
        ids: [
          [0x5a, 0x3e82],
          [0x3e83, 0x5b],
        ],
      },
    ],
  },
  // A power line crosses water on tall pylons (Apps/Res/TilingRules/POWR_GRND_Bridges.txt, which
  // this copies: 41 of the 41 crossings in the bundled cities are laid by it).
  power: {
    ask: 'Construction of platforms for high-tension power lines will be %s.  Do you wish to build?',
    unpriced: 'Do you wish to build platforms for high-tension power lines?',
    yes: 'Build them',
    no: 'Do not build',
    noun: 'water crossing',
    bank: { land: 1, water: 1, z: [1, 1] },
    turns: true,
    kinds: [
      {
        name: 'water crossing',
        from: 1,
        ramp: [0x2731, 0x2738],
        unit: [
          [0x3ebf, 0x3ec0, 0x3ebf, 0x3ebf, 0x3ebd, 0x3ebf],
          [[0x3ebf, 1], [0x3ec0, 1], [0x3ebf, 1], [0x3ebf, 1], 0x3ebe, [0x3ebf, 1]],
        ],
        fill: [
          [0x3ebf, 0x3ebf],
          [
            [0x3ebf, 1],
            [0x3ebf, 1],
          ],
        ],
      },
    ],
  },
};

// What a tile of bridge costs: the entry "Road Bridge" of the game's price list
// (SC3BudgetLayer.ini, 100).  The game's bridge routine (SIMNTWRK.DLL 0x1000122a) charges it for
// every tile between the two ends of a road bridge, a rail bridge and a power line's crossing
// alike; the list's "Rail Bridge" (16003, 500) is not used when one is built.
export const BRIDGE_PRICE = 16002;

// The longest line that gets no bridge: the game's drag routine calls its bridge routine only for
// a line of more than this many tiles (SIMNTWRK.DLL 0x10014d68, "cmp [ebp-0x30], 3").
export const BRIDGE_LEAST_LINE = 3;

// Why the game gives a bridge up, in its own words (its string 0x285).
export const DISCONTINUED =
  'bridge construction was discontinued due to possible structural damage to surrounding buildings';

// How far above or below the top of a bridge's ramp the ground three tiles behind it may stay: the
// game brings it within this, so that two tiles of the steepest slope reach the ramp.
export const BANK_REACH = 4;

// Tunnels.  A road or rail line that is drawn to a stop on ground rising steeply ahead of it is
// offered a tunnel (docs/systems/TUNNEL-NOTES.md, from the game's own routine at SIMNTWRK.DLL
// 0x1001c102). `mouth` is the piece at each end, as [running along x, running along y]; it is
// turned 2 where the hill lies toward higher x or y and 0 where it lies toward lower (the game's
// table at 0x10031fd8, and all 36 mouths in the bundled cities).
export const TUNNELS = {
  road: { mouth: [0x40, 0x3f] },
  rail: { mouth: [0x4668, 0x4663] },
};

// What a tile of tunnel costs, road or rail: the entry "Tunnels" of the game's price list
// (SC3BudgetLayer.ini), charged for every tile between the two mouths.
export const TUNNEL_PRICE = 16006;

// How far the ground rises across a mouth's tile.  The game offers a tunnel where the two corners
// ahead stand at least this much above the two behind, added together, and shapes the tile to
// rise by exactly this much.
export const TUNNEL_RISE = 4;

// The least distance from one mouth to the other, in tiles (two tiles under the ground).
export const TUNNEL_LEAST = 3;

// every tunnel mouth this editor lays or takes away: id -> { kind, axis ('x' or 'y') }
export const TUNNEL_PIECE = new Map();

for (const kind in TUNNELS) {
  TUNNELS[kind].mouth.forEach((id, a) => {
    TUNNEL_PIECE.set(id, { kind, axis: a ? 'y' : 'x' });
  });
}

// the steepest slope a road, rail or power-line piece exists for
export const STEEPEST = 2;

// every bridge piece: id -> { kind, axis ('x' or 'y'), ramp }.  A power line's wire and first pylon
// over water serve both ways, a quarter-turn apart: their axis is 'turn' (even turns run along x).
export const BRIDGE_PIECE = new Map();

for (const kind in BRIDGES) {
  for (const b of BRIDGES[kind].kinds) {
    for (const a of [0, 1]) {
      const axis = a ? 'y' : 'x';
      const add = (v, ramp) => {
        const id = Array.isArray(v) ? v[0] : v;
        const known = BRIDGE_PIECE.get(id);
        BRIDGE_PIECE.set(id, { kind, axis: known && known.axis !== axis ? 'turn' : axis, ramp });
      };
      add(b.ramp[a], true);
      for (const v of b.ids ? b.ids[a] : [...b.unit[a], ...b.fill[a]]) {
        add(v, false);
      }
    }
  }
}

// Where two networks cross at right angles one piece stands for both
// (Apps/Res/TilingRules/networkIntesection.txt).  Quarter-turn 0 = the first-named network runs
// along x.
export const CROSSING = { 'road,rail': 0x45, 'road,power': 0x43, 'rail,power': 0x47 };

export const CIVIC = 22; // zone code under placed buildings (SC3ZoneLayer.ini)

// The building family of the heap of garbage on a landfill tile.  The simulation puts it there and
// takes it away (sim/utilities/garbage.js); the bulldozer leaves it alone.
export const HEAP = 12850;

export const WIRE = 0x5c;

export const POLE_X = 0xe;

export const POLE_Y = 0xf;

// a straight power line is bare wire with a pole on every fourth tile (577 of 607 gaps in the
// bundled cities)
export const WIRES_BETWEEN_POLES = 3;

// On a slope a power line has two pieces.  NETS.power.slope is a pylon standing on the slope.  The
// other is bare wire, which is what the game's POWR_GRND_SlopeRULES.txt names: 0x2BFE for a rise of
// 1 and 0x2BFF for 2, turned so that the high side is toward x-1, y-1, x+1 and y+1 for turns 0 to
// 3.  docs/systems/POWER-LINES-NOTES.md has where the game puts which.
export const SLOPE_WIRE = { 1: 0x2bfe, 2: 0x2bff };

// the most bare wire in a row on a slope in the bundled cities (38 runs of 1 to 4, none longer)
export const WIRES_ON_A_SLOPE = 4;

// after a pylon on a slope the next pole on level ground comes two tiles of wire on (20 of 23)
export const WIRES_AFTER_A_SLOPE = 2;

export const FLORA_FAM = 300; // the price key for planting a tree

// the piece the game puts where two roads run side by side; build mode leaves these alone
export const AVENUE = 0x2bc4;

// zone codes (SC3ZoneLayer.ini)
export const ZONES = [
  { code: 1, label: 'Residential, light' },
  { code: 2, label: 'Residential, medium' },
  { code: 3, label: 'Residential, dense' },
  { code: 5, label: 'Commercial, light' },
  { code: 6, label: 'Commercial, medium' },
  { code: 7, label: 'Commercial, dense' },
  { code: 9, label: 'Industrial, light' },
  { code: 10, label: 'Industrial, medium' },
  { code: 11, label: 'Industrial, dense' },
  { code: 14, label: 'Airport' },
  { code: 15, label: 'Seaport' },
  { code: 17, label: 'Landfill' },
  { code: 0, label: 'Remove zone' },
];

// what a tile of each zone costs: the name of its price in SC3BudgetLayer.ini [SpecialCosts]
export const ZONE_PRICE = {
  0: 'Dezone',
  1: 'LowDensityZone',
  2: 'MedDensityZone',
  3: 'HighDensityZone',
  5: 'LowDensityZone',
  6: 'MedDensityZone',
  7: 'HighDensityZone',
  9: 'LowDensityZone',
  10: 'MedDensityZone',
  11: 'HighDensityZone',
  14: 'AirportZone',
  15: 'SeaportZone',
  17: 'LandfillZone',
};

// An amount as the page writes it: $1,234 or -$1,234.
export const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US');

// building groups, from the kind number each building carries (occupant property 0x65; names from
// CitySim.ini [AgentTypes])
export const GROUPS = [
  [1000, 'Special'],
  [3000, 'Residential'],
  [5000, 'Commercial'],
  [8000, 'Industrial'],
  [10000, 'Government'],
  [11000, 'Military'],
  [12000, 'Utilities and transport'],
  [13000, 'City services'],
  [14000, 'Parks and culture'],
  [15000, 'Undeveloped and rubble'],
  [18000, 'Landmarks'],
  [19000, 'Business deals'],
  [20000, 'Seasonal'],
];

// The game's Parks menu, in its order, as [kind, record]: a small park, a big park, a fountain,
// a pond, a playground, a marina, a zoo and a ballpark (MenuItem.INI; the record of each is the
// one the menu's own cities are built of: docs/systems/PARKS-NOTES.md).
export const PARK_MENU = [
  [14311, 0xd],
  [14312, 0xd5],
  [14316, 0x234e],
  [14315, 0x234c],
  [14314, 0x234b],
  [14430, 0xf8],
  [14450, 0xda],
  [14313, 0xd7],
];

// The kind of building that stands on water and nowhere else: the marina.
export const ON_WATER = 14430;

// The heading a family of buildings goes under in the list of things to place.
export function groupOf(fam) {
  let group = 'Other';
  for (const [from, name] of GROUPS) {
    if (fam >= from) {
      group = name;
    }
  }
  return fam >= 16000 && fam < 18000 ? 'Other' : group;
}

// Rewards the game puts up as four buildings at once, each a square of the reward's own size: its
// 4-key tool (SIMGEOM.DLL 0x1000a2a9, made by 0x1000a896) gets the four in the order they stand,
// across then down: the corner, the next along x, the next along y, the far corner.  The Military
// Base's four come in one order; the University's and the Theme Park's are turned round by a draw
// at random (one of the four orders below, `& 3`).  Every one of the game's cities with these
// rewards has them so.
export const REWARD_PIECES = {
  11002: [[8078, 8077, 8075, 8076]],
  13871: [
    [8088, 8089, 8090, 8091],
    [8089, 8090, 8091, 8088],
    [8090, 8091, 8088, 8089],
    [8091, 8088, 8089, 8090],
  ],
  14325: [
    [8029, 8030, 8031, 8032],
    [8030, 8031, 8032, 8029],
    [8031, 8032, 8029, 8030],
    [8032, 8029, 8030, 8031],
  ],
};
