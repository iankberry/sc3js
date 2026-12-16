// The city's power, grid by grid, as the game shares it out each month (SIMUTIL.DLL 0x10004c1f and
// 0x10004e57; docs/systems/POWER-GRID-NOTES.md has the addresses).
//
// A grid is what one plant's power reaches: survey.js starts one at each plant the earlier ones
// did not reach, then at each tile where bought power comes in, and keeps the grid of each tile
// in `gridAt`.  For each grid the game then works out:
//  - what its plants make (its `own`);
//  - what it may give: its own, and a tenth more when no neighbour's power line is connected
//    inside it (the game's 1.1 at 0x10004f9c, cut short as the game does); with a neighbour
//    connected, just its own, and what a deal to buy brings;
//  - what its plants give: what the grid uses and sells, up to what it may give, less what is
//    bought;
//  - each plant's load: its output times what the plants give over what they make (0x10004132,
//    the share kept as the game keeps it, in single precision, and cut short).  A plant whose load
//    is more than its output is overworked that month (0x100078c1; sim/utilities/radiation.js).
// So only a grid with no neighbour connected works its plants beyond what they make, and only when
// it uses more than they make.
import { BUY_POWER, SELL_POWER } from '../../city/neighbors.js';
import { OCCUPIED } from '../rules.js';

// The game's headroom for a grid with no neighbour connected: the single-precision 1.1 it keeps.
const GRID_HEADROOM = Math.fround(1.1);

// Methods of Sim (see ./sim.js).
export const gridding = {
  // The grid a building is in (its first tile that passes power on), or -1.
  gridOfBuilding(building) {
    const N = this.N;
    for (let j = 0; j < (building.d || 1); j++) {
      for (let i = 0; i < (building.w || 1); i++) {
        const g = this.gridAt[(building.y + j) * N + building.x + i];
        if (g >= 0) {
          return g;
        }
      }
    }
    return -1;
  },

  // Works out each grid's figures (called by survey() once the grids are found): this.grids, one
  // entry a grid, { own, used, asked, sold, bought, linked, room, budget, drawn, short }: `own`
  // what its plants make, `asked` what its buildings use, `used` that less the power ordinances'
  // savings, `sold` a sale's amount when the sale goes out through it, `bought` what a purchase
  // brings into it, `linked` whether a neighbour's power line is connected inside it, `room` what
  // its plants may give, `budget` what its buildings may take, `drawn` what its plants give,
  // `short` whether its buildings ask for more than the budget.
  //
  // What a building uses is one figure a building (its kind's, `this.use`), kept on one tile of it
  // (SIMUTIL 0x100041ce: the occupant's own tile).  Only buildings in use count: the power bought
  // in the two saved cities that buy it (Moscow, Criminalville) comes within 2 in 100 of the
  // buildings in use's figures and a quarter short of them all (water is asked for by every
  // building: survey.js flow).  The ordinances divide the budget, (room + bought) / (1 - savings)
  // in single precision, cut short (0x10004fff); a sale takes what is left after.
  shareGrids() {
    const city = this.city;
    const grids = (this.grids = []);
    for (let g = 0; g < this.gridCount; g++) {
      grids.push({
        own: 0,
        used: 0,
        asked: 0,
        sold: 0,
        bought: 0,
        linked: false,
        room: 0,
        budget: 0,
        drawn: 0,
        short: false,
      });
    }
    for (const building of city.buildings) {
      if ((building.st & 255) !== OCCUPIED) {
        continue;
      }
      const g = this.gridOfBuilding(building);
      if (g < 0) {
        continue;
      }
      grids[g].own +=
        this.output.has(building) && this.tuning.power.has(building.fam)
          ? this.output.get(building)
          : 0;
      grids[g].asked += this.use.get(building.id) || 0;
    }
    const saving = Math.max(0, 1 - this.lawTotal(this.ordSettings.power) / 100);
    for (const grid of grids) {
      grid.used = Math.round(grid.asked * saving);
    }
    // the grids a neighbour's power line is connected inside
    for (const k of this.linkTiles('power')) {
      if (this.gridAt[k] >= 0) {
        grids[this.gridAt[k]].linked = true;
      }
    }
    // a sale goes out through the first grid connected to its neighbour (the game takes it from
    // the first grid's power left over); a purchase makes up what each grid connected to its
    // neighbour is short of (this build's reading of a purchase: neighbors.js)
    const inside = (deal) => {
      const out = new Set();
      for (const k of this.linkTiles('power', deal.neighbour)) {
        if (this.gridAt[k] >= 0) {
          out.add(this.gridAt[k]);
        }
      }
      return [...out].sort((a, b) => a - b);
    };
    const selling = this.dealOf(SELL_POWER);
    if (selling) {
      const first = inside(selling)[0];
      if (first !== undefined) {
        grids[first].sold = selling.size;
      }
    }
    const buying = this.dealOf(BUY_POWER);
    const buys = new Set(buying ? inside(buying) : []);
    for (const g of buys) {
      grids[g].bought = Math.max(0, grids[g].used + grids[g].sold - grids[g].own);
    }
    const factor = Math.fround(saving) || 1e-6;
    for (const [g, grid] of grids.entries()) {
      grid.room = grid.linked ? grid.own : Math.trunc(grid.own * GRID_HEADROOM);
      grid.budget = Math.trunc((grid.room + grid.bought) / factor);
      // a purchase covers the whole of what the grid asks for (the savings rounded the other
      // way could leave it a unit short)
      while (buys.has(g) && grid.budget < grid.asked) {
        grid.bought++;
        grid.budget = Math.trunc((grid.room + grid.bought) / factor);
      }
      grid.drawn = Math.min(grid.used + grid.sold, grid.room);
      grid.short = grid.asked > grid.budget;
    }
  },

  // The tiles each short grid leaves without power (SIMUTIL 0x10005047): the game takes a grid's
  // tiles row by row, each building's figure from the budget on its own tile, and when one asks
  // for more than is left that tile is the last to have power; every tile of the grid after it
  // goes dark.  Takes them out of `live` (survey.js) and returns them; a short grid keeps the
  // tile it ran out on in `cut` and what was left of its budget there in `left`.
  darkenShortGrids(live) {
    const N = this.N;
    const gridAt = this.gridAt;
    const dark = [];
    const short = this.grids.filter((grid) => grid.short);
    if (!short.length) {
      return dark;
    }
    // each short grid's buildings, by their own tile
    const asks = new Map();
    for (const building of this.city.buildings) {
      if ((building.st & 255) !== OCCUPIED) {
        continue;
      }
      const k = building.y * N + building.x;
      const grid = this.grids[gridAt[k]];
      const use = this.use.get(building.id) || 0;
      if (grid && grid.short && use) {
        asks.set(k, use);
      }
    }
    const left = this.grids.map((grid) => grid.budget);
    const cut = this.grids.map(() => -1);
    for (const k of [...asks.keys()].sort((a, b) => a - b)) {
      const g = gridAt[k];
      if (cut[g] >= 0) {
        continue;
      }
      if (asks.get(k) <= left[g]) {
        left[g] -= asks.get(k);
      } else {
        cut[g] = k;
      }
    }
    this.grids.forEach((grid, g) => {
      grid.cut = cut[g];
      grid.left = left[g];
    });
    for (let k = 0; k < N * N; k++) {
      const g = gridAt[k];
      if (g >= 0 && cut[g] >= 0 && k > cut[g]) {
        live[k] = 0;
        dark.push(k);
      }
    }
    return dark;
  },

  // A plant's load this month: its output times what its grid's plants give over what they make
  // (SIMUTIL 0x10004132), or 0 for a plant in no grid.
  plantLoad(building) {
    const output = (this.output && this.output.get(building)) || 0;
    const grid = this.grids && this.grids[this.gridOfBuilding(building)];
    if (!grid || !grid.own || !output) {
      return 0;
    }
    return Math.trunc(output * Math.fround(grid.drawn / grid.own));
  },

  // Whether a plant is given more than it makes this month.
  overworkedPlant(building) {
    return this.plantLoad(building) > ((this.output && this.output.get(building)) || 0);
  },

  // Whether the tile's grid uses more power than it has (false for a tile in no grid).
  shortOfPower(k) {
    const grid = this.grids && this.grids[this.gridAt[k]];
    return !!(grid && grid.short);
  },
};
