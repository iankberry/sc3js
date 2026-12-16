// Road wear and the road crews: roads that are not paid for fall apart, and roads paid for above
// what they need are mended (docs/systems/ROAD-WEAR-NOTES.md).  The game's rule:
//  - Once a month, in the transit layer's monthly pass (SimTransit.dll 0x10009242, after the
//    month's traffic), the road department's efficiency is taken from its funding by the same
//    curve as the other departments' (0x10008d4b, MaxEfficiencyRoads 120).  Below 100% the share
//    of the city's roads that is worn grows by (1 - efficiency) x DamageEfficiencyMultiplier
//    (100, read as 0.1): a tenth of the roads a month with no money at all.  Above 100% it falls
//    by (efficiency - 1) / (MaxEfficiencyRoads - 1) x RepairEfficiencyMultiplier (50, read as
//    0.05).  At exactly 100% nothing changes.  The share is kept within 0 and 1 and passed on in
//    whole percent, rounded down (0x10008fb9).
//  - The road network then makes the worn share what it is told (SIMNTWRK.DLL 0x1000de17): the
//    number of worn tiles it should have is the road tiles times the share, rounded down.  If it
//    has too few it walks the road tiles in their order, skipping a random number short of
//    (roads / missing - 1) between picks, picks one more than are missing (its loop ends when it
//    has more than it needs), and turns each picked
//    plain straight road into one of the three pothole pieces and each plain diagonal into its
//    own; anything else it picked stays as it is.  If it has too many it walks the worn tiles the
//    same way, by (worn / extra - 1), and mends every one it picks, with no limit, back to the
//    plain piece.
//  - A step of a trip by car or bus on to a worn tile costs DamagedCostAddToStep (32) more
//    (traffic.js), the street sim's cars slow down on the pothole pieces' own lanes (their traffic
//    blocks), and the Query window calls the piece "Road Needing Repair" (its name).
// The road department's money (sim.js month()): the game's optimal monthly cost is
// OptimalMonthlyFundingCostPerRoad (2, hundredths of a dollar) for each road tile and PerHighway
// (30) for each highway tile, each total rounded up (SimTransit.dll 0x10008e63); the mass transit
// department's has PerRail (1) and PerSubway (20) and the stations' own upkeep (0x10008ef5).
import {
  NET_HI,
  NET_TYP,
  PLAIN_DIAGONAL,
  PLAIN_STRAIGHT,
  WORN_DIAGONAL,
  WORN_HI,
  WORN_PIECES,
  WORN_STRAIGHT,
} from '../../edit/tables.js';
import { mulberry } from '../random.js';
import { efficiency } from '../services/services.js';

// The families of the pieces the road and highway departments count, from CitySim.ini's
// [AgentTypeHierarchy]: a road (16000) and the kinds under it (bridges, a tunnel, rail over road,
// a bus stop on a road, the pothole road, a road to a neighbour), a highway (16001) and the kinds
// under it (on-ramps, a road or rail under a highway, its bridges, a highway to a neighbour), a
// railway (17000 and under it) and the subway (17400 and under it).  That the game's own counts
// take exactly these is an estimate.
const PAID_ROADS = new Set([
  16000, 16002, 16003, 16004, 16005, 16006, 16007, 16011, 16012, 16014, 16015, 16016, 16017,
]);

const PAID_HIGHWAYS = new Set([16001, 17202, 17203, 17204, 17205, 17206, 17207, 17208]);

const PAID_RAILS = new Set([17000, 17001, 17002, 17003, 17004, 17005, 17006]);

const PAID_SUBWAY = new Set([17400, 17410, 17415, 17420]);

// The occupant property that holds a piece's family.
const FAMILY = 0x65;

// A whole number from 0 up to n - 1 (0 when n is 0), as the network's random draw gives it.
const below = (rnd, n) => (n > 0 ? Math.floor(rnd() * n) : 0);

export const roadWearing = {
  // Sets up the road crews' random draws.
  startRoadWear(seed) {
    this.wearRnd = mulberry((seed ^ 0x5d2c41b7) >>> 0);
  },

  // A piece's family, by its number.
  familyOf(id) {
    const key = 'f' + id;
    const cache = this.editor.assets.cache;
    let fam = cache.get(key);
    if (fam === undefined) {
      const occupant = this.editor.assets.occupant(NET_TYP, id);
      fam = occupant && occupant.get(FAMILY) ? occupant.get(FAMILY)[0] : 0;
      cache.set(key, fam);
    }
    return fam;
  },

  // The tiles the transport departments pay for: { roads, highways, rails, subway, worn }, and
  // the road pieces in the city's order (the order the game's network walks them in, an
  // estimate: the order the saved file keeps them in).
  roadTiles() {
    const { city } = this;
    const out = { roads: 0, highways: 0, rails: 0, subway: 0, worn: 0, list: [] };
    for (const piece of city.nets[0]) {
      const fam = this.familyOf(piece.id);
      if (PAID_ROADS.has(fam)) {
        out.roads++;
        out.list.push(piece);
        if (WORN_PIECES.has(piece.id)) {
          out.worn++;
        }
      } else if (PAID_HIGHWAYS.has(fam)) {
        out.highways++;
      } else if (PAID_RAILS.has(fam)) {
        out.rails++;
      }
    }
    for (const piece of city.nets[2] || []) {
      if (PAID_SUBWAY.has(this.familyOf(piece.id))) {
        out.subway++;
      }
    }
    return out;
  },

  // The share of the road tiles that is worn, 0 to 1.
  wornShare(tiles = this.roadTiles()) {
    return tiles.roads ? tiles.worn / tiles.roads : 0;
  },

  // How well the road crews work at their funding, as a fraction (1 at 100%).
  roadEfficiency() {
    const roads = this.trafficSettings.roads;
    return efficiency(this.funding.roads, { most: roads.most }) / 100;
  },

  // The month's wear or mending.  Returns { worn, mended } (tiles), or null when nothing changed.
  roadsMonth() {
    const roads = this.trafficSettings.roads;
    const eff = this.roadEfficiency();
    if (eff === 1) {
      return null;
    }
    const tiles = this.roadTiles();
    let share = this.wornShare(tiles);
    if (eff < 1) {
      share = Math.min(1, share + (1 - eff) * roads.wear);
    } else {
      share = Math.max(0, share - ((eff - 1) / (roads.most / 100 - 1)) * roads.mend);
    }
    return this.wearTo(Math.floor(share * 100) / 100, tiles);
  },

  // Makes the worn share of the roads `share` as the game's network does (see the top of this
  // file).  Returns { worn, mended }, or null when nothing changed.
  wearTo(share, tiles = this.roadTiles()) {
    const rnd = this.wearRnd;
    const want = Math.floor(tiles.roads * share);
    const done = { worn: 0, mended: 0 };
    if (want > tiles.worn) {
      const missing = want - tiles.worn;
      const gap = Math.max(0, Math.floor(tiles.roads / missing) - 1);
      let skip = below(rnd, gap);
      let count = 0;
      const picked = [];
      for (const piece of tiles.list) {
        if (count < skip) {
          count++;
          continue;
        }
        // the game asks the piece one more question here (0x1000df52, through 0x10032460); that
        // it is whether the piece is not worn already is an estimate
        if (WORN_PIECES.has(piece.id)) {
          continue;
        }
        picked.push(piece);
        skip = below(rnd, gap);
        count = 0;
        if (picked.length > missing) {
          break;
        }
      }
      for (const piece of picked) {
        if (piece.id === PLAIN_STRAIGHT) {
          piece.id = WORN_STRAIGHT[below(rnd, WORN_STRAIGHT.length)];
        } else if (piece.id === PLAIN_DIAGONAL) {
          piece.id = WORN_DIAGONAL;
        } else {
          continue;
        }
        piece.hi = WORN_HI;
        done.worn++;
      }
    } else if (want < tiles.worn) {
      const worn = tiles.list.filter((piece) => WORN_PIECES.has(piece.id));
      const extra = tiles.worn - want;
      const gap = Math.max(0, Math.floor(worn.length / extra) - 1);
      let skip = below(rnd, gap);
      let count = 0;
      for (const piece of worn) {
        if (count < skip) {
          count++;
          continue;
        }
        piece.id = piece.id === WORN_DIAGONAL ? PLAIN_DIAGONAL : PLAIN_STRAIGHT;
        piece.hi = NET_HI;
        done.mended++;
        skip = below(rnd, gap);
        count = 0;
      }
    }
    if (!done.worn && !done.mended) {
      return null;
    }
    // the trips see the worn tiles from now on (traffic.js)
    this.net = null;
    return done;
  },

  // What the road and mass transit departments are due in a month at full funding, in dollars:
  // { roads, transit } (the stations' own upkeep is counted with the buildings).
  transportDue(tiles = this.roadTiles()) {
    const upkeep = this.trafficSettings.roads.upkeep;
    return {
      roads: Math.ceil(tiles.roads * upkeep.road) + Math.ceil(tiles.highways * upkeep.highway),
      transit: Math.ceil(tiles.rails * upkeep.rail) + Math.ceil(tiles.subway * upkeep.subway),
    };
  },
};
