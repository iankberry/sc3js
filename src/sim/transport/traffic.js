// Traffic: trips from every home, shop and factory along the roads, rails and subway to a place of
// the kind it is looking for, and the traffic those trips leave on every tile they pass.
//
// The rule is the game's own, read from its traffic code (Apps/SimTransit.dll) with the numbers of
// Apps/Sys/SYS.PAK's STTraffic.ini, and held against the traffic the game keeps for every tile in
// its saved cities.  docs/systems/TRAFFIC-NOTES.md has the addresses and says which parts are a
// reading and which are estimates.  In short:
//  - A trip is a walk, not a search for the shortest way.  From the tile it stands on it looks at
//    the four tiles beside it and takes the one with the most traffic that is still under the
//    "annoyance level", a jammed one only if there is nothing else, and a station or stop it may
//    use before any road.  At a dead end it goes back and takes the next best.  It ends when it
//    stands within walking distance of a building of the kind it wants, or when what it has spent
//    passes the most a trip may cost.
//  - A step costs a base figure for the kind of tile plus the tile's traffic over a divisor, so
//    busy roads use a trip up sooner.
//  - A trip that is counted adds to the traffic of every tile on its way.  At the month's end all
//    traffic falls to three quarters.
// One thing is not the game's.  Its walk steps between any two tiles of road that lie side by side,
// joined or not.  Here a trip goes from one tile of road, highway or track to the next only where
// the game's own lanes (its traffic blocks) leave the one for the other, so that every trip is one
// a car or a train can drive: the streets show the trips (motion/trips.js).
import { HIGHWAY_TUNNEL_IDS } from '../../edit/highway-tables.js';
import { NET_TYP, NETS, WORN_DIAGONAL, WORN_PIECES } from '../../edit/tables.js';
import { parseIni } from '../../formats/settings.js';
import { mulberry } from '../random.js';
import { ABANDONED, BUILDING, OCCUPIED, PATHS_KEPT } from '../rules.js';

// What stands on a tile for a trip, as bits.  The first six are the game's own numbers.
export const ROAD_TILE = 1;

export const HIGHWAY_TILE = 2;

export const RAIL_TILE = 4;

export const SUBWAY_TILE = 8;

export const STATION_TILE = 0x10;

// passengers a day for each unit of the traffic shown on a stop's or a station's tile
// (SimTransit.dll, the double at 0x1001a670)
const PASSENGERS_A_DENSITY = 4.3;

// a station where the subway and the railway meet
const JOINT_TILE = 0x20;

// a highway's on-ramp: the only way between a road and a highway
const RAMP_TILE = 0x40;

// a worn road, a pothole piece (sim/transport/road-wear.js): a step on to it costs the game's
// DamagedCostAddToStep more (the game's 0x80, from the piece, SimTransit.dll 0x1000819d)
export const WORN_TILE = 0x80;

// a piece that runs diagonally: it costs 0.7 of a step
const SLANT_TILE = 0x100;

// A tile connected to a neighbour, where a trip leaves the map: the game sets one bit for each
// way of travelling, and only on the tiles the neighbours object lists as connected for it
// (SimTransit.dll 0x10005983 asks it, SIMMISC's neighbours +0x58, for kinds 1 road, 4 highway,
// 2 rail and 6 subway); an edge tile that is not connected is no way out.
export const ROAD_EXIT = 0x400;

const HIGHWAY_EXIT = 0x800;

const RAIL_EXIT = 0x1000;

const SUBWAY_EXIT = 0x2000;

// all four: a tile where some trip may leave the map
export const EXIT_TILE = ROAD_EXIT | HIGHWAY_EXIT | RAIL_EXIT | SUBWAY_EXIT;

// How a trip is travelling on a tile: the game's numbers.
const FROM_DOOR = 0x80;

export const BY_CAR = 1;

export const BY_HIGHWAY = 2;

export const BY_RAMP = 3;

const BY_TRAIN = 4;

const BY_SUBWAY = 8;

const AT_RAIL_STATION = 0x14;

const AT_SUBWAY_STATION = 0x18;

const AT_JOINT_STATION = 0x30;

export const BY_BUS = 0x41;

const BY_BUS_HIGHWAY = 0x42;

const BY_BUS_RAMP = 0x43;

export const AT_BUS_STOP = 0x50;

const BUS_STOP_FAM = 12210;

const RAIL_STATION_FAM = 12230;

const SUBWAY_STATION_FAM = 12360;

const JOINT_STATION_FAM = 12361;

// the kinds of piece that are highway: the highway itself, its crossings, ramps and bridges
const HIGHWAY_FAMS = new Set([16001, 17202, 17203, 17204, 17209]);

// a railway under a highway
const RAIL_UNDER_HIGHWAY = 16014;

// The mouths of tunnels, by piece: a road's, a railway's and a highway's.
const TUNNEL_MOUTHS = new Set([
  0x3f, 0x40, 0x4663, 0x4668, 0x466b, 0x466c, 0x466d, 0x466e, 0x46a8, 0x46a9, 0x46aa, 0x46ab,
]);

const KIND_BIT = { r: 1, c: 2, i: 4 };

// The game's test of the trips a building makes (SimTransit.dll 0x1000532c): it walks up the tree
// of kinds (CitySim.ini [AgentTypeHierarchy]) from the building's own and takes the first of these
// it meets.  Homes are 'r'; shops, government, landmarks, airports and the Spaceport 'c'; industry
// and seaports 'i'; and the fourth kind, 'm' ("mixed or all"), is the arcology, the military,
// garbage, power plants, the city's services and business deals.  A building of none (a park, a
// pump, a station, a tree) makes no trip.  Only the first three are where trips end.
const TRIP_KINDS = new Map([
  [3000, 'r'],
  [5000, 'c'],
  [10000, 'c'],
  [12310, 'c'],
  [12350, 'c'],
  [18000, 'c'],
  [8000, 'i'],
  [12330, 'i'],
  [1001, 'm'],
  [11000, 'm'],
  [12005, 'm'],
  [12101, 'm'],
  [13000, 'm'],
  [19000, 'm'],
]);

const SLANTED_PIECES = new Set([...NETS.road.diag, ...NETS.rail.diag, WORN_DIAGONAL]);

// The game's settings for traffic (STTraffic.ini), with the figure built into its code where the
// file is missing.
export function readTraffic(assets) {
  const file = parseIni(assets.ini.get('sttraffic.ini') || []);
  const layer = file.TrafficLayer;
  const num = (key, dflt) => {
    const v = layer && layer.get(key);
    return v === undefined || isNaN(parseFloat(v)) ? dflt : parseFloat(v);
  };
  const three = (key, dflt) => {
    const section = file.TrafficTripDestinationThresholds;
    const v = section && section.get(key);
    const f = v ? v.split(',').map(Number) : [];
    return f.length === 3 && f.every((n) => n >= 0) ? f : dflt;
  };
  const settings = {
    ok: !!layer,
    // what a step on to each kind of tile costs a trip, and what its traffic is divided by before
    // it is added to that
    cost: {
      road: num('TripCellCostBaseRoad', 4),
      roadBus: num('TripCellCostBaseRoadBus', 3),
      highway: num('TripCellCostBaseHighway', 2),
      highwayBus: num('TripCellCostBaseHighwayBus', 1),
      busStop: num('TripCellCostBaseBusStop', 8),
      railStation: num('TripCellCostBaseRailStation', 6),
      jointStation: num('TripCellCostBaseSubwayRailStation', 6),
      subwayStation: num('TripCellCostBaseSubwayStation', 6),
      rail: num('TripCellCostBaseRail', 2),
      subway: num('TripCellCostBaseSubway', 1),
    },
    divisor: {
      road: num('TrafficDensityTripCostDivisorRoad', 25),
      roadBus: num('TrafficDensityTripCostDivisorRoadBus', 30),
      highway: num('TrafficDensityTripCostDivisorHighway', 100),
      highwayBus: num('TrafficDensityTripCostDivisorHighwayBus', 120),
      busStop: num('TrafficDensityTripCostDivisorBusStop', 10),
      railStation: num('TrafficDensityTripCostDivisorRailStation', 10),
      jointStation: num('TrafficDensityTripCostDivisorSubwayRailStation', 10),
      subwayStation: num('TrafficDensityTripCostDivisorSubwayStation', 10),
      rail: num('TrafficDensityTripCostDivisorRail', 255),
      subway: num('TrafficDensityTripCostDivisorSubway', 255),
    },
    // how far, in tiles, a building may be from the road or stop its trips use
    reach: {
      r: num('TripMaxDistanceToRoadRes', 4),
      c: num('TripMaxDistanceToRoadCom', 3),
      i: num('TripMaxDistanceToRoadInd', 5),
      m: num('TripMaxDistanceToRoadDefault', 5),
    },
    // what a counted trip adds to a tile's traffic for each tile of the building it comes from
    adder: num('TripDensityAdder', 3),
    // the share of its traffic a tile keeps at the month's end, in percent
    keep: num('MonthlyDensityDecrement', 75),
    most: num('TrafficMaxDensity', 255),
    // traffic from which a road is avoided while there is another way
    annoyance: num('TrafficAnnoyanceLevel', 165),
    // of 100 visits to a building, the ones on which it makes a trip whatever its last one did
    tripShare: num('TrafficTripThresholdPercent', 20),
    // the chance in 100 that such a trip is counted as traffic: the base, and what each point of
    // the byte the demand valves' layer keeps for the building's tile adds (see commute)
    countBase: num('TripChanceCountingBase', 30),
    countPerHead: num('TripChanceDensityMultiplier', 50) / 100,
    // the chance in 100 that a trip from a home or a shop may use buses, trains and the subway
    transitChance: num('TrafficUseMassTransitChance', 60),
    // dollars a counted trip pays for each tile it rides
    fare: {
      rail: num('PerTileTransitIncomeRail', 10) / 1000,
      subway: num('PerTileTransitIncomeSubway', 10) / 1000,
      bus: num('PerTileTransitIncomeBus', 5) / 1000,
    },
    // where a trip is bound, by the kind of building it starts from: of 100, up to the first
    // figure a home, up to the second a shop, else industry.  From a home only the first figure
    // is used: the rest are divided between shops and industry as the city's jobs are.
    bound: {
      r: three('FromResidential', [10, 40, 100]),
      c: three('FromCommercial', [70, 80, 100]),
      i: three('FromIndustrial', [50, 70, 100]),
      m: three('FromMixedOrAll', [33, 66, 100]),
    },
    // The road crews (sim/transport/road-wear.js, docs/systems/ROAD-WEAR-NOTES.md): the share of
    // the roads a month wears out at no funding, and mends at the most, both per 100
    // (SimTransit.dll reads them as thousandths, 0x100037bc); what a step on to a worn tile adds to
    // a trip's cost; the road department's MaxEfficiencyRoads; and the dollars a month each tile of
    // road, highway, rail and subway is due at full funding (hundredths in the file, 0x100033f7)
    roads: {
      wear: num('DamageEfficiencyMultiplier', 100) / 1000,
      mend: num('RepairEfficiencyMultiplier', 50) / 1000,
      worn: num('DamagedCostAddToStep', 32),
      most: num('MaxEfficiencyRoads', 120),
      upkeep: {
        road: num('OptimalMonthlyFundingCostPerRoad', 2) / 100,
        highway: num('OptimalMonthlyFundingCostPerHighway', 30) / 100,
        rail: num('OptimalMonthlyFundingCostPerRail', 1) / 100,
        subway: num('OptimalMonthlyFundingCostPerSubway', 20) / 100,
      },
    },
    // What the ordinances do (SimTransit.dll 0x100093e9 and 0x100087fd apply them): points of the
    // monthly share taken off or added for roads, for roads and highways, and for everything; a
    // tile more that a building may be from its road; points added to the chance of using mass
    // transit, and the percentage of the fares that is still charged (the setting is named a
    // decrease; the code multiplies the fares by it)
    laws: {
      parking: num('ParkingFinesRoadMonthlyDecrementSubtract', 2),
      altDays: num('AlternateDayCarsRoadHighwayMonthlyDecrementSubtract', 10),
      carpool: num('CarpoolingRoadHighwayMonthlyDecrementSubtract', 5),
      guards: num('CrossingGuardsRoadMonthlyDecrementAdd', 2),
      tourists: num('TouristPromotionRoadRailMonthlyDecrementAdd', 5),
      shuttle: num('ShuttleServiceDistanceToRoadAdd', 1),
      subsidyUse: num('SubsidizedMassTransitUsePercentAdd', 20),
      subsidyFares: num('SubsidizedMassTransitFaresPercentDecrease', 35),
    },
  };
  // the figures ordinances change, as the file gives them (trafficLaws works from these)
  settings.plain = {
    reach: { ...settings.reach },
    transitChance: settings.transitChance,
    fare: { ...settings.fare },
  };
  settings.keeps = { road: settings.keep, highway: settings.keep, rail: settings.keep };
  return settings;
}

// Which plane of traffic a way of travelling is counted on: 0 roads and rails, 1 highways,
// 2 the subway.
// A copy of an Int32Array twice as long.
const growArray = (a) => {
  const b = new Int32Array(a.length * 2);
  b.set(a);
  return b;
};
const planeOf = (mode) =>
  mode === BY_SUBWAY ? 2 : mode === BY_HIGHWAY || mode === BY_BUS_HIGHWAY ? 1 : 0;

// Methods of Sim (see ./sim.js).
export const trafficking = {
  // ----- the traffic on every tile -----
  // Sets up this.jam: the traffic as the game last showed it (`shown`) and as it stands today
  // (`today`), each as three planes of a byte a tile, [roads and rails, highways, subway], a
  // tile's byte at y * N + x.  A city read from a file starts with the traffic the game saved.
  startTraffic(seed) {
    const { city, N } = this;
    const size = N * N;
    this.trafficSettings = readTraffic(this.editor.assets);
    this.tripRnd = mulberry((seed ^ 0x7a11c0de) >>> 0);
    // which of the four weekly visitors the next building is handed (see commute)
    this.tripTurn = 0;
    const jam = (this.jam = {
      shown: [0, 1, 2].map(() => new Uint8Array(size)),
      today: [0, 1, 2].map(() => new Uint8Array(size)),
    });
    const saved = city.trafficPlanes();
    if (saved) {
      for (const which of ['shown', 'today']) {
        for (let p = 0; p < 3; p++) {
          const from = saved[which][p];
          const to = jam[which][p];
          for (let y = 0; y < N; y++) {
            for (let x = 0; x < N; x++) {
              to[y * N + x] = from[(N - 1 - x) * N + y];
            }
          }
        }
      }
    }
    this.net = null;
    // the walk's own memory: which tiles this trip has been to, and the trip so far
    this.tripSeen = new Uint32Array(size);
    this.tripBits = new Uint8Array(size);
    // the tiles a trip's step looks at (trip())
    this.tripAround = new Int32Array(64);
    this.tripNumber = 0;
    const deep = 4 * N + 64;
    this.tripStack = {
      deep,
      x0: new Int16Array(deep),
      y0: new Int16Array(deep),
      x1: new Int16Array(deep),
      y1: new Int16Array(deep),
      at: new Int32Array(deep),
      mode: new Uint8Array(deep),
      prev: new Uint8Array(deep),
      cost: new Int32Array(deep),
    };
    // the month so far: trips tried and failed, counted trips, fares taken
    this.tripTally = { tried: 0, failed: 0, counted: 0, transit: 0, fares: 0 };
    this.lastTally = null;
    // who used each stop and station (by the tile of its near corner): this month so far, and in
    // the month before
    this.ridersNow = new Map();
    this.riders = null;
    // trips of late, for what moves on the streets (motion/trips.js): each { tiles, modes, b }, the
    // tiles the trip went over one after another, how it travelled on each, and the building it
    // began at.  pathStamp changes whenever the list does.
    this.paths = [];
    this.pathNumber = 0;
    this.pathStamp = 0;
  },

  // Sets the traffic settings that ordinances move, from the file's figures and the ordinances in
  // force (ordinances.js):
  //  - the share of its traffic a tile keeps at the month's end, in percent: roads keep less under
  //    parking fines, alternate day driving and carpooling and more with crossing guards, highways
  //    less under alternate day driving and carpooling, and everything (rails and the subway too)
  //    more with tourist promotion.  A city with all of them but tourist promotion keeps 60%, and
  //    its busiest road stands at 153 where another city's stands at 191;
  //  - how far a building may be from the road its trips use: a tile more with a shuttle service;
  //  - with subsidized mass transit, a higher chance that a trip may use it and lower fares.
  trafficLaws() {
    const settings = this.trafficSettings;
    const { laws, plain } = settings;
    const when = (key, amount) => (this.enacted(key) ? amount : 0);
    const tourists = when('tourists', laws.tourists);
    const shared = when('altDays', laws.altDays) + when('carpool', laws.carpool);
    const pct = (v) => Math.max(0, Math.min(100, v));
    settings.keeps = {
      road: pct(
        settings.keep -
          when('parking', laws.parking) -
          shared +
          when('guards', laws.guards) +
          tourists,
      ),
      highway: pct(settings.keep - shared + tourists),
      rail: pct(settings.keep + tourists),
    };
    const further = when('shuttle', laws.shuttle);
    if (settings.reach.r !== plain.reach.r + further) {
      this.net = null;
    }
    // the game adds the shuttle's tile to all four (SimTransit.dll 0x10008880 to 0x100088a1)
    for (const kind of ['r', 'c', 'i', 'm']) {
      settings.reach[kind] = plain.reach[kind] + further;
    }
    const subsidy = this.enacted('subsidy');
    settings.transitChance = subsidy
      ? Math.min(255, plain.transitChance + laws.subsidyUse)
      : plain.transitChance;
    for (const kind of ['rail', 'subway', 'bus']) {
      settings.fare[kind] = subsidy
        ? (plain.fare[kind] * laws.subsidyFares) / 100
        : plain.fare[kind];
    }
  },

  // Writes the traffic into the city's own bytes, where the game keeps it, so that it is saved
  // with the city.
  keepTraffic() {
    const { N, jam } = this;
    const saved = this.city.trafficPlanes();
    if (!saved) {
      return;
    }
    for (const which of ['shown', 'today']) {
      for (let p = 0; p < 3; p++) {
        const from = jam[which][p];
        const to = saved[which][p];
        for (let y = 0; y < N; y++) {
          for (let x = 0; x < N; x++) {
            to[(N - 1 - x) * N + y] = from[y * N + x];
          }
        }
      }
    }
  },

  // What stands on a tile for a trip: a piece of road, rail or highway by its number.
  pieceFlags(id) {
    const key = 't' + id;
    const cache = this.editor.assets.cache;
    let flags = cache.get(key);
    if (flags !== undefined) {
      return flags;
    }
    const kinds = this.editor.kindsOf(id);
    const occupant = this.editor.assets.occupant(NET_TYP, id);
    const fam = occupant && occupant.get(0x65) ? occupant.get(0x65)[0] : 0;
    const road = kinds.includes('road');
    const rail = kinds.includes('rail');
    flags = (road ? ROAD_TILE : 0) | (rail ? RAIL_TILE : 0);
    if (HIGHWAY_FAMS.has(fam)) {
      flags |= road && fam === 17202 ? RAMP_TILE : HIGHWAY_TILE;
    } else if ((fam === RAIL_UNDER_HIGHWAY && !road) || HIGHWAY_TUNNEL_IDS.has(id)) {
      flags |= HIGHWAY_TILE;
    }
    if (SLANTED_PIECES.has(id)) {
      flags |= SLANT_TILE;
    }
    if (WORN_PIECES.has(id)) {
      flags |= WORN_TILE;
    }
    cache.set(key, flags);
    return flags;
  },

  // 'r', 'c', 'i' or 'm' for the trips a building family makes (TRIP_KINDS), null for none.
  tripKind(fam) {
    if (!this.tripKinds) {
      this.tripKinds = new Map();
    }
    const known = this.tripKinds;
    let kind = known.get(fam);
    if (kind === undefined) {
      kind = null;
      const parents = this.auraSettings.parents;
      for (let k = fam, steps = 0; k && steps < 10; k = parents.get(k), steps++) {
        if (TRIP_KINDS.has(k)) {
          kind = TRIP_KINDS.get(k);
          break;
        }
      }
      known.set(fam, kind);
    }
    return kind;
  },

  // The city as a trip sees it, worked out again after every survey (which drops it):
  //   flags    for every tile, what a trip can do there (the bits above)
  //   rects    the stations and stops, as [x0, y0, x1, y1], and rectOf: a tile's station + 1
  //   serves   for every tile, the kinds of building within walking distance of it (KIND_BIT)
  //   sources  the buildings that make trips: [building, kind]
  network() {
    if (this.net) {
      return this.net;
    }
    const { city, N, editor } = this;
    const size = N * N;
    const assets = editor.assets;
    const settings = this.trafficSettings;
    const flags = new Uint16Array(size);
    // the sides a tile's lanes leave it by (the game's traffic blocks): bits 0 to 3 a road's or a
    // highway's, bits 4 to 7 a railway's
    const outs = new Uint8Array(size);
    const rectOf = new Int32Array(size);
    const serves = new Uint8Array(size);
    const rects = [];
    const sources = [];
    const count = { road: 0, highway: 0, rail: 0, subway: 0, stops: 0, stations: 0 };
    // the connected tiles of each kind, as numbers x << 16 | y (city/neighbors.js)
    const links = city.neighbors ? city.neighbors.links : null;
    const linked = (kind) => new Set(links ? links[kind] : []);
    const exits = {
      road: linked('road'),
      highway: linked('highway'),
      rail: linked('rail'),
      subway: linked('subway'),
    };
    for (const piece of city.nets[0]) {
      const f = this.pieceFlags(piece.id);
      const k = piece.y * N + piece.x;
      const at = ((piece.x << 16) | piece.y) >>> 0;
      flags[k] |=
        f |
        (f & ROAD_TILE && exits.road.has(at) ? ROAD_EXIT : 0) |
        (f & HIGHWAY_TILE && exits.highway.has(at) ? HIGHWAY_EXIT : 0) |
        (f & RAIL_TILE && exits.rail.has(at) ? RAIL_EXIT : 0);
      const block = assets.blocks.get(((piece.id << 8) | (piece.pos >>> 30)) >>> 0);
      // The block tells a railway's lanes from a road's by their height over its ground
      // (assets/movers.js), which a bridge's deck and the top of a railway's slope do not keep:
      // on a piece that is railway alone every lane is the railway's.
      const railOnly = (f & (RAIL_TILE | ROAD_TILE | HIGHWAY_TILE)) === RAIL_TILE;
      outs[k] |= !block
        ? 0xff
        : railOnly
          ? (block.roadOut | block.railOut) << 4
          : block.roadOut | (block.railOut << 4);
      count.road += f & ROAD_TILE ? 1 : 0;
      count.highway += f & HIGHWAY_TILE ? 1 : 0;
      count.rail += f & RAIL_TILE ? 1 : 0;
    }
    for (const piece of city.nets[2]) {
      flags[piece.y * N + piece.x] |=
        SUBWAY_TILE | (exits.subway.has(((piece.x << 16) | piece.y) >>> 0) ? SUBWAY_EXIT : 0);
      count.subway++;
    }
    // Tunnels.  A mouth leads to the mouth at the other end, which the editor finds whatever has
    // been built over the tunnel since (edit/tunnels.js): that is one step of a trip.  A highway's
    // mouth is two tiles deep in each lane, and the inner tile is the one that leads on.
    const tunnels = new Map();
    for (const piece of city.nets[0]) {
      if (!TUNNEL_MOUTHS.has(piece.id)) {
        continue;
      }
      const both = editor.tunnelAt(piece.x, piece.y);
      if (both && both.length === 2) {
        tunnels.set(piece.y * N + piece.x, both[1][1] * N + both[1][0]);
      }
    }
    for (const building of city.buildings) {
      const state = building.st & 255;
      if (state !== OCCUPIED) {
        // a building abandoned or still being built makes trips too, though none is ever counted
        // (SimTransit.dll 0x100097b9 visits every building and looks at its state only before the
        // draw that counts a trip); only a building lived in is somewhere a trip may end
        const kind = state === ABANDONED || state === BUILDING ? this.tripKind(building.fam) : null;
        if (kind) {
          sources.push([building, kind]);
        }
        continue;
      }
      const width = building.w || 1;
      const depth = building.d || 1;
      const fam = building.fam;
      const stationFlags =
        fam === BUS_STOP_FAM
          ? STATION_TILE | ROAD_TILE
          : fam === RAIL_STATION_FAM
            ? STATION_TILE | RAIL_TILE
            : fam === SUBWAY_STATION_FAM
              ? STATION_TILE | SUBWAY_TILE
              : fam === JOINT_STATION_FAM
                ? STATION_TILE | JOINT_TILE | RAIL_TILE | SUBWAY_TILE
                : 0;
      if (stationFlags) {
        rects.push([building.x, building.y, building.x + width - 1, building.y + depth - 1]);
        count[fam === BUS_STOP_FAM ? 'stops' : 'stations']++;
        for (let j = 0; j < depth; j++) {
          for (let i = 0; i < width; i++) {
            const k = (building.y + j) * N + building.x + i;
            // a piece of track under a station is the station's
            flags[k] = (flags[k] & SUBWAY_TILE) | stationFlags;
            rectOf[k] = rects.length;
          }
        }
        continue;
      }
      // Every building of a kind the game's test knows makes trips (tripKind), the fourth kind
      // ('m': civic, utility and deal buildings) among them, as the game's cities bear out: their
      // power plants, garbage buildings, services, airports and seaports all have a last trip on
      // record.  Only a home, a shop or industry lived in is somewhere a trip may end
      // (SimTransit.dll 0x100055b1 marks the land round the first three kinds and no other).
      const kind = this.tripKind(fam);
      if (!kind) {
        continue;
      }
      sources.push([building, kind]);
      if (kind === 'm') {
        continue;
      }
      const reach = settings.reach[kind];
      const bit = KIND_BIT[kind];
      const x1 = Math.min(N - 1, building.x + width - 1 + reach);
      const y1 = Math.min(N - 1, building.y + depth - 1 + reach);
      for (let y = Math.max(0, building.y - reach); y <= y1; y++) {
        for (let x = Math.max(0, building.x - reach); x <= x1; x++) {
          serves[y * N + x] |= bit;
        }
      }
    }
    // a remembered trip that goes where there is no longer a road or a track is forgotten
    const kept = this.paths.filter((path) => path.tiles.every((k) => flags[k]));
    if (kept.length !== this.paths.length) {
      this.paths = kept;
      this.pathStamp++;
    }
    return (this.net = { flags, outs, tunnels, rectOf, rects, serves, sources, count });
  },

  // ----- a day's trips -----
  // A Monday's trips (rules.js tripDay), as the game's weekly visitor makes them (SimTransit.dll
  // 0x100097b9).  The game hands its four visitors, one for each week, to the buildings in turn
  // (0x10005283), so the Monday of week `week` (0 to 3) visits one building in four and each
  // building is visited once a month; with no week given every building is visited.  On most
  // visits only a building that has never made a trip makes one, to learn whether it can get
  // anywhere; on the game's share of them (TrafficTripThresholdPercent, 21 in 100) every building
  // makes one, and that one is counted as traffic by a second draw.  Buildings abandoned or still
  // being built are visited too and make their trips, but none of theirs is counted: an abandoned
  // building is lived in again only after a trip from it has arrived (developer.js).  A trip from
  // a home or a shop may use buses, trains and the subway by the game's chance (less with the mass
  // transit department under-paid); one from industry may use the railway.  While the transit
  // workers are on strike nothing rides: no bus, no subway, no train, freight included.
  commute(week) {
    const settings = this.trafficSettings;
    if (!settings.ok) {
      return;
    }
    const net = this.network();
    const rnd = this.tripRnd;
    const roll = () => Math.floor(rnd() * 100);
    const transit = (settings.transitChance * Math.min(100, this.eff('transit'))) / 100;
    const running = !this.striking('transit');
    const tally = this.tripTally;
    for (const [building, kind] of net.sources) {
      if (week !== undefined) {
        const turn = this.tripTurn;
        this.tripTurn = (turn + 1) & 3;
        if (turn !== week) {
          continue;
        }
      }
      let counted = false;
      let rides;
      // industry and the fourth kind always may take the railway and nothing else; homes and shops
      // ride by the game's chance (SimTransit.dll 0x10009b78 sets the visitors' flags)
      const freight = kind === 'i' || kind === 'm';
      if (roll() > settings.tripShare) {
        if (building.trip !== undefined) {
          continue;
        }
        rides = freight || roll() < transit;
      } else {
        // the game's second draw is against TripChanceCountingBase plus TripChanceDensityMultiplier
        // times the byte the demand valves' layer keeps for the building's tile (SIMRCI.DLL
        // 0x1002e9da): what a tile of the building there supplied and the jobs it gave when the
        // last month closed (sim/growth/demand.js, density).  A light home's trip is counted about
        // 41 times in 100 and one from any dense building every time.
        const chance =
          settings.countBase + settings.countPerHead * this.density(building.x, building.y);
        counted = (building.st & 255) === OCCUPIED && roll() <= Math.trunc(chance);
        rides = freight || roll() <= transit;
      }
      rides = rides && running;
      const top = this.trip(building, kind, this.boundFor(kind), {
        rail: rides,
        bus: rides && !freight,
        subway: rides && !freight,
      });
      tally.tried++;
      building.trip = top >= 0;
      if (top < 0) {
        tally.failed++;
      } else if (counted) {
        const tiles = (building.w || 1) * (building.d || 1);
        this.countTrip(top, (tiles * settings.adder) & 255, this.units(building, kind));
        this.keepPath(top, building);
      }
    }
  },

  // Makes trips that count for nothing until `count` are remembered, so that the streets of a city
  // just opened have trips to show.  They are made like any other, from buildings picked evenly,
  // with a random source of their own so that the city's own run of chances is not disturbed.
  samplePaths(count) {
    const settings = this.trafficSettings;
    if (!settings.ok || !this.ready) {
      return;
    }
    const net = this.network();
    if (!net.sources.length) {
      return;
    }
    const cityRnd = this.tripRnd;
    const rnd = (this.tripRnd = mulberry((this.day * 2654435761 + net.sources.length) >>> 0));
    for (let tries = count * 3; tries > 0 && this.paths.length < count; tries--) {
      const [building, kind] = net.sources[Math.floor(rnd() * net.sources.length)];
      if ((building.st & 255) !== OCCUPIED) {
        continue;
      }
      const freight = kind === 'i' || kind === 'm';
      const rides = (freight || rnd() * 100 < settings.transitChance) && !this.striking('transit');
      const top = this.trip(building, kind, this.boundFor(kind), {
        rail: rides,
        bus: rides && !freight,
        subway: rides && !freight,
      });
      if (top > 1) {
        this.keepPath(top, building);
      }
    }
    this.tripRnd = cityRnd;
  },

  // Remembers the trip on the stack, up to `top`, in this.paths, in place of the oldest when
  // there are PATHS_KEPT.
  keepPath(top, building) {
    const stack = this.tripStack;
    if (top < 2) {
      return;
    }
    const path = {
      tiles: stack.at.slice(1, top + 1),
      modes: stack.mode.slice(1, top + 1),
      b: building,
    };
    if (this.paths.length < PATHS_KEPT) {
      this.paths.push(path);
    } else {
      this.paths[this.pathNumber % PATHS_KEPT] = path;
    }
    this.pathNumber++;
    this.pathStamp++;
  },

  // Forgets every remembered trip that rides a bus, a train or the subway, so that none is seen
  // running: called when the transit workers walk out.
  dropRides() {
    const kept = this.paths.filter((path) =>
      path.modes.every((mode) => mode <= BY_RAMP || mode === FROM_DOOR),
    );
    if (kept.length !== this.paths.length) {
      this.paths = kept;
      this.pathNumber = kept.length;
      this.pathStamp++;
    }
  },

  // The kind of building a trip from a building of `kind` looks for.
  boundFor(kind) {
    const steps = this.trafficSettings.bound[kind];
    const roll = Math.floor(this.tripRnd() * 100);
    if (roll < steps[0]) {
      return 'r';
    }
    // from a home and from the fourth kind only the first figure is used (SimTransit.dll
    // 0x100099f1)
    if (kind !== 'r' && kind !== 'm') {
      return roll < steps[1] ? 'c' : 'i';
    }
    const { c, i } = this.stats.have;
    return this.tripRnd() * (c + i) < c ? 'c' : 'i';
  },

  // One trip from a building to anything of the kind `bound`; `may` says whether it may go by
  // rail, bus and subway.  Returns -1 if it gets nowhere, else how many steps it took: the trip is
  // then steps 1 to that number of this.tripStack (step 0 is the building).
  trip(building, kind, bound, may) {
    const { N, tripStack: stack, tripSeen: seenAt, tripBits: bits } = this;
    let around = this.tripAround;
    const net = this.network();
    const settings = this.trafficSettings;
    const { flags, outs, tunnels, rectOf, rects, serves } = net;
    const today = this.jam.today;
    const want = KIND_BIT[bound];
    const budget = settings.cost.road * N;
    const annoyance = settings.annoyance;
    const number = ++this.tripNumber;
    const rnd = this.tripRnd;
    // a tile is marked with how the trip was travelling when it came to it or passed it over
    const mark = (k, mode) => {
      if (seenAt[k] !== number) {
        seenAt[k] = number;
        bits[k] = 0;
      }
      bits[k] |= mode;
    };
    const { cost, divisor } = settings;
    // what a step on to a tile costs: by how it is travelled, the traffic there, and how the trip
    // was travelling before
    // a worn tile adds the game's DamagedCostAddToStep to a step by car or bus, on a road or a
    // highway, before the diagonal's 0.7 (SimTransit.dll 0x10008190 to 0x1000835d)
    const worn = settings.roads.worn;
    const price = (mode, from, d, f) => {
      const slant = f & SLANT_TILE ? 0.7 : 1;
      const wear = f & WORN_TILE ? worn : 0;
      switch (mode) {
        case BY_CAR:
          return Math.ceil((cost.road + Math.trunc(d / divisor.road) + wear) * slant);
        case BY_RAMP:
          return cost.road + Math.trunc(d / divisor.road);
        case BY_HIGHWAY:
          return Math.ceil((cost.highway + Math.trunc(d / divisor.highway) + wear) * slant);
        case BY_BUS:
          return Math.ceil((cost.roadBus + Math.trunc(d / divisor.roadBus) + wear) * slant);
        case BY_BUS_RAMP:
          return cost.roadBus + Math.trunc(d / divisor.roadBus);
        case BY_BUS_HIGHWAY:
          return Math.ceil((cost.highwayBus + Math.trunc(d / divisor.highwayBus) + wear) * slant);
        case BY_TRAIN:
          return Math.ceil((cost.rail + Math.trunc(d / divisor.rail)) * slant);
        case BY_SUBWAY:
          return Math.ceil((cost.subway + Math.trunc(d / divisor.subway)) * slant);
        case AT_RAIL_STATION:
          return from === BY_TRAIN
            ? cost.rail + Math.trunc(d / divisor.rail)
            : cost.railStation + Math.trunc(d / divisor.railStation);
        case AT_SUBWAY_STATION:
          return from === BY_SUBWAY
            ? cost.subway + Math.trunc(d / divisor.subway)
            : cost.subwayStation + Math.trunc(d / divisor.subwayStation);
        case AT_JOINT_STATION:
          return from === BY_TRAIN || from === BY_SUBWAY
            ? cost.subway + Math.trunc(d / divisor.subway)
            : cost.jointStation + Math.trunc(d / divisor.jointStation);
        default:
          return cost.busStop + Math.trunc(d / divisor.busStop);
      }
    };
    // from a station on to a bus stop on the road beside it
    const busChange = (prev, f) =>
      may.bus && f & STATION_TILE && f & ROAD_TILE && prev !== AT_BUS_STOP ? AT_BUS_STOP : 0;
    // how a trip travelling by `mode` (and by `prev` before that) would go on to a tile with these
    // flags: a way of travelling, or 0 where it cannot
    const enter = (mode, prev, f) => {
      const station = f & STATION_TILE;
      switch (mode) {
        case FROM_DOOR:
          if (!station) {
            return f & ROAD_TILE ? BY_CAR : 0;
          }
        // falls through: from the door a stop or a station is boarded as from the road
        case BY_CAR:
        case BY_BUS:
          if (station) {
            return mode !== BY_BUS && may.bus && f & ROAD_TILE
              ? AT_BUS_STOP
              : (may.rail || may.subway) && f & JOINT_TILE
                ? AT_JOINT_STATION
                : may.rail && f & RAIL_TILE
                  ? AT_RAIL_STATION
                  : may.subway && f & SUBWAY_TILE
                    ? AT_SUBWAY_STATION
                    : 0;
          }
          return f & ROAD_TILE ? (f & RAMP_TILE ? mode + 2 : mode) : 0;
        case BY_RAMP:
        case BY_BUS_RAMP:
          return station
            ? 0
            : f & ROAD_TILE
              ? f & RAMP_TILE
                ? mode
                : mode - 2
              : f & HIGHWAY_TILE
                ? mode - 1
                : 0;
        case BY_HIGHWAY:
        case BY_BUS_HIGHWAY:
          return station ? 0 : f & RAMP_TILE ? mode + 1 : f & HIGHWAY_TILE ? mode : 0;
        case BY_TRAIN:
          return f & RAIL_TILE
            ? station
              ? f & JOINT_TILE
                ? AT_JOINT_STATION
                : AT_RAIL_STATION
              : BY_TRAIN
            : 0;
        case BY_SUBWAY:
          return station && f & JOINT_TILE
            ? AT_JOINT_STATION
            : station && f & SUBWAY_TILE && !(f & (ROAD_TILE | RAIL_TILE))
              ? AT_SUBWAY_STATION
              : f & SUBWAY_TILE
                ? BY_SUBWAY
                : 0;
        case AT_RAIL_STATION:
          return !station && f & RAIL_TILE && prev !== BY_TRAIN ? BY_TRAIN : busChange(prev, f);
        case AT_SUBWAY_STATION:
          return !station && f & SUBWAY_TILE && prev !== BY_SUBWAY ? BY_SUBWAY : busChange(prev, f);
        case AT_JOINT_STATION:
          return !station && may.rail && f & RAIL_TILE && prev !== BY_TRAIN
            ? BY_TRAIN
            : !station && may.subway && f & SUBWAY_TILE && prev !== BY_SUBWAY
              ? BY_SUBWAY
              : busChange(prev, f);
        case AT_BUS_STOP:
          return !station && f & ROAD_TILE && prev !== BY_BUS
            ? f & RAMP_TILE
              ? BY_BUS_RAMP
              : BY_BUS
            : 0;
        default:
          return 0;
      }
    };
    // whether the trip, where it stands, is where it wants to be: within walking distance of a
    // building of the kind it looks for, or on a tile connected to a neighbour for the way it
    // travels (SimTransit.dll 0x10008a94): by car or bus on a connected road it has arrived, or
    // goes on to look for the building; on a highway, a railway or the subway it arrives only at
    // that line's connection
    const arrived = (top) => {
      const mode = stack.mode[top];
      const f = flags[stack.at[top]];
      if (mode === BY_HIGHWAY || mode === BY_BUS_HIGHWAY) {
        return (f & HIGHWAY_EXIT) !== 0;
      }
      if (mode === BY_TRAIN) {
        return (f & RAIL_EXIT) !== 0;
      }
      if (mode === BY_SUBWAY) {
        return (f & SUBWAY_EXIT) !== 0;
      }
      if ((mode === BY_CAR || mode === BY_BUS) && f & ROAD_EXIT) {
        return true;
      }
      for (let y = stack.y0[top]; y <= stack.y1[top]; y++) {
        for (let x = stack.x0[top]; x <= stack.x1[top]; x++) {
          if (serves[y * N + x] & want) {
            return true;
          }
        }
      }
      return false;
    };
    // The next step from the top of the stack: looks at the tiles round where the trip stands (at
    // the start, every tile within walking distance of the building) and puts the one chosen on
    // the stack.  False where there is nowhere left to go.
    const step = (top) => {
      const mode = stack.mode[top];
      const prev = stack.prev[top];
      if (stack.cost[top] > budget || top + 1 >= stack.deep) {
        return false;
      }
      const grow = mode === FROM_DOOR ? settings.reach[kind] : 1;
      const ax = stack.x0[top] - grow;
      const ay = stack.y0[top] - grow;
      const bx = stack.x1[top] + grow;
      const by = stack.y1[top] + grow;
      const here = stack.at[top];
      const hereX = here % N;
      const hereY = (here - hereX) / N;
      const onLane =
        mode === BY_CAR ||
        mode === BY_RAMP ||
        mode === BY_HIGHWAY ||
        mode === BY_BUS ||
        mode === BY_BUS_RAMP ||
        mode === BY_BUS_HIGHWAY ||
        mode === BY_TRAIN;
      // the tiles to look at, in the order the game goes over them: by its own first axis, which is
      // taken here to run against x, the rectangle's corners left out; then through a tunnel, to
      // the mouth at its other end
      let count = 0;
      for (let x = Math.min(N - 1, bx); x >= Math.max(0, ax); x--) {
        for (let y = Math.max(0, ay); y <= Math.min(N - 1, by); y++) {
          if ((x === ax || x === bx) && (y === ay || y === by)) {
            continue;
          }
          if (count === around.length) {
            around = this.tripAround = growArray(around);
          }
          around[count++] = y * N + x;
        }
      }
      if (onLane && tunnels.has(here)) {
        if (count === around.length) {
          around = this.tripAround = growArray(around);
        }
        around[count++] = tunnels.get(here);
      }
      let pick = -1;
      let pickMode = 0;
      let pickTraffic = 0;
      let best = 0;
      let under = false;
      let ties = 0;
      // Looks at each tile the trip might go on to.  The game's rule for which to take: a tile at
      // or over the annoyance level only while there is nothing else; under it, a stop or station
      // before any road, and of roads the one with the most traffic, the later of two as busy.
      // Round a building the game goes over the tiles in an order it shuffles, so there any of
      // those as good as each other may be the one.
      for (let n = 0; n < count; n++) {
        const k = around[n];
        // been there travelling this way
        if (seenAt[k] === number && (bits[k] & mode) === mode) {
          continue;
        }
        const f = flags[k];
        const next = f ? enter(mode, prev, f) : 0;
        // from one tile of road, highway or track to the next only where a lane leaves the one
        // for the other (not the game's rule: see above)
        if (next && onLane && !(f & STATION_TILE) && k !== here) {
          const x = k % N;
          const y = (k - x) / N;
          const side = x < hereX ? 0 : y < hereY ? 1 : x > hereX ? 2 : 3;
          // not marked as tried: the tile may still be come to from another side
          if (!((outs[here] >> (mode === BY_TRAIN ? side + 4 : side)) & 1)) {
            continue;
          }
        }
        if (!next) {
          mark(k, mode);
          continue;
        }
        const d = today[planeOf(next)][k];
        if (d >= annoyance) {
          if (pick >= 0) {
            continue;
          }
        } else {
          const worth = f & STATION_TILE ? 255 : d;
          if (under && worth < best) {
            continue;
          }
          if (!under || worth > best) {
            ties = 1;
          } else if (mode === FROM_DOOR && rnd() * ++ties >= 1) {
            continue;
          }
          best = worth;
          under = true;
        }
        pick = k;
        pickMode = next;
        pickTraffic = d;
      }
      if (pick < 0) {
        return false;
      }
      const f = flags[pick];
      const to = top + 1;
      const rect = rectOf[pick] ? rects[rectOf[pick] - 1] : null;
      stack.x0[to] = rect ? rect[0] : pick % N;
      stack.y0[to] = rect ? rect[1] : (pick / N) | 0;
      stack.x1[to] = rect ? rect[2] : stack.x0[to];
      stack.y1[to] = rect ? rect[3] : stack.y0[to];
      stack.at[to] = pick;
      stack.mode[to] = pickMode;
      stack.prev[to] = mode;
      stack.cost[to] = stack.cost[top] + price(pickMode, mode, pickTraffic, f);
      for (let y = stack.y0[to]; y <= stack.y1[to]; y++) {
        for (let x = stack.x0[to]; x <= stack.x1[to]; x++) {
          mark(y * N + x, mode);
        }
      }
      return true;
    };
    const width = building.w || 1;
    const depth = building.d || 1;
    stack.x0[0] = building.x;
    stack.y0[0] = building.y;
    stack.x1[0] = building.x + width - 1;
    stack.y1[0] = building.y + depth - 1;
    stack.at[0] = building.y * N + building.x;
    stack.mode[0] = FROM_DOOR;
    stack.prev[0] = 0;
    stack.cost[0] = 0;
    for (let j = 0; j < depth; j++) {
      for (let i = 0; i < width; i++) {
        mark((building.y + j) * N + building.x + i, FROM_DOOR);
      }
    }
    let top = 0;
    while (!arrived(top)) {
      // a subway station come to by subway that is not where the trip is going is ridden through
      // (the game turns the stop into a piece of the line)
      if (stack.mode[top] === AT_SUBWAY_STATION && stack.prev[top] === BY_SUBWAY) {
        stack.mode[top] = BY_SUBWAY;
      }
      if (step(top)) {
        top++;
        continue;
      }
      // back to the last place that had another way on
      if (--top < 0) {
        return -1;
      }
    }
    return top;
  },

  // Adds a finished trip, the stack up to `top`, to the traffic: `amount` on every tile it rode,
  // on the plane for how it rode it, and the fare for every tile of bus, rail and subway.  A bus
  // rider adds no traffic to the road.  `people` is how many live or work in the building the trip
  // came from: they are counted at every stop and station it used.
  countTrip(top, amount, people) {
    const { N, tripStack: stack, tripTally: tally } = this;
    const settings = this.trafficSettings;
    const today = this.jam.today;
    const most = settings.most;
    // the game adds a signed byte
    const add = amount > 127 ? amount - 256 : amount;
    const put = (plane, i) => {
      for (let y = stack.y0[i]; y <= stack.y1[i]; y++) {
        for (let x = stack.x0[i]; x <= stack.x1[i]; x++) {
          const k = y * N + x;
          today[plane][k] = Math.max(0, Math.min(most, today[plane][k] + add));
        }
      }
    };
    let fares = 0;
    for (let i = 1; i <= top; i++) {
      const mode = stack.mode[i];
      if (
        mode === AT_BUS_STOP ||
        mode === AT_RAIL_STATION ||
        mode === AT_SUBWAY_STATION ||
        mode === AT_JOINT_STATION
      ) {
        const corner = stack.y0[i] * N + stack.x0[i];
        this.ridersNow.set(corner, (this.ridersNow.get(corner) || 0) + people);
      }
      switch (mode) {
        case BY_CAR:
          put(0, i);
          break;
        case BY_HIGHWAY:
          put(1, i);
          break;
        case BY_TRAIN:
        case AT_RAIL_STATION:
          fares += settings.fare.rail;
          put(0, i);
          break;
        case BY_SUBWAY:
          fares += settings.fare.subway;
          put(2, i);
          break;
        case AT_JOINT_STATION:
          fares += settings.fare.rail;
        // falls through: the rest is a subway station's
        case AT_SUBWAY_STATION:
          fares += settings.fare.subway;
          put(0, i);
          put(2, i);
          break;
        case AT_BUS_STOP:
          put(0, i);
        // falls through: the stop is paid for as the ride is
        case BY_BUS:
        case BY_BUS_HIGHWAY:
          fares += settings.fare.bus;
          break;
        default:
      }
    }
    tally.counted++;
    tally.fares += fares;
    if (fares > 0) {
      tally.transit++;
    }
  },

  // The month's end: every tile's traffic falls to the share the game keeps, and that is what is
  // shown until the next month's end.  The share is the game's 75 in 100, moved by the ordinances
  // in force (trafficLaws): one figure for the road tiles of the first plane, one for its other
  // tiles (rails and stations) and the subway, one for the highways.  The month's tally of trips
  // is kept as lastTally and a new one opened.  Returns the fares taken.
  trafficMonth() {
    const { jam } = this;
    const keeps = this.trafficSettings.keeps;
    const flags = keeps.road === keeps.rail ? null : this.network().flags;
    for (let p = 0; p < 3; p++) {
      const today = jam.today[p];
      const shown = jam.shown[p];
      const keep = p === 1 ? keeps.highway : keeps.rail;
      for (let k = 0; k < today.length; k++) {
        if (today[k] || shown[k]) {
          const pct =
            p === 0 && flags && flags[k] & ROAD_TILE && !(flags[k] & STATION_TILE)
              ? keeps.road
              : keep;
          shown[k] = today[k] = Math.trunc((today[k] * pct) / 100);
        }
      }
    }
    this.lastTally = this.tripTally;
    this.tripTally = { tried: 0, failed: 0, counted: 0, transit: 0, fares: 0 };
    this.riders = this.ridersNow;
    this.ridersNow = new Map();
    this.keepTraffic();
    return this.lastTally.fares;
  },

  // ----- what others ask -----
  // The traffic on a tile as the game shows it, 0 to 255: `plane` 0 for a road or a railway, 1 a
  // highway, 2 the subway.
  trafficAt(x, y, plane = 0) {
    return this.jam.shown[plane][y * this.N + x];
  },

  // "Passengers Per Day" as the game's Query window has it for a bus stop or a station
  // (SimTransit.dll 0x1000c49c): the traffic shown on the tile asked about, which a stop or a
  // station keeps with the roads' and the railways', times 4.3 and cut to a whole number; nothing
  // while the transit workers are on strike.  At most 1,096.
  passengersADay(x, y) {
    return this.striking('transit') ? 0 : Math.trunc(this.trafficAt(x, y) * PASSENGERS_A_DENSITY);
  },

  // The people who boarded at a bus stop or a station: those who live or work in the buildings
  // whose counted trips used it in the month before (in this month so far, until a month has
  // ended).  This project's own tally; the Query window shows the game's figure above.
  passengersAt(building) {
    const corner = building.y * this.N + building.x;
    return (this.riders || this.ridersNow).get(corner) || 0;
  },

  // The city's traffic in a few figures: the average over its road tiles (the figure the game
  // keeps a history of), the share of road tiles at or over the annoyance level, and the share of
  // last month's trips that got nowhere.
  trafficReport() {
    const net = this.network();
    const { shown } = this.jam;
    const annoyance = this.trafficSettings.annoyance;
    let tiles = 0;
    let sum = 0;
    let jammed = 0;
    for (let k = 0; k < net.flags.length; k++) {
      const f = net.flags[k];
      if (!(f & (ROAD_TILE | HIGHWAY_TILE)) || f & STATION_TILE) {
        continue;
      }
      const d = Math.max(f & ROAD_TILE ? shown[0][k] : 0, f & HIGHWAY_TILE ? shown[1][k] : 0);
      tiles++;
      sum += d;
      if (d >= annoyance) {
        jammed++;
      }
    }
    const tally = this.lastTally || this.tripTally;
    return {
      average: tiles ? sum / tiles : 0,
      jammed: tiles ? jammed / tiles : 0,
      failed: tally.tried ? tally.failed / tally.tried : 0,
      counted: tally.counted,
      transit: tally.counted ? tally.transit / tally.counted : 0,
      fares: tally.fares,
      count: net.count,
    };
  },
};
