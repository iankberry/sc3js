// Connections to the neighbours.  In the game a road, a rail line, a power line, a pipe or a
// subway that is brought to the edge of the map has the city's engineer ask whether to connect it
// to the neighbour there, for a price; the tile is then one of the city's connections
// (city/neighbors.js), which is what trade, freight and the deals with neighbours go by.
// docs/systems/NEIGHBOR-NOTES.md has what the saved cities show about which edge tiles are connections.
import { addLink, dropLink, isLinked, neighborOf } from '../city/neighbors.js';
import { DIRS, NETS } from './tables.js';

// The entry of the game's price list for each kind of connection (SC3BudgetLayer.ini,
// [BuildingPlacementCosts]).
const LINK_FAM = {
  road: 16017,
  rail: 17006,
  power: 12102,
  highway: 17207,
  pipes: 17310,
  subway: 17410,
};

// The kind of connection each line tool makes.
const LINK_OF_TOOL = {
  road: 'road',
  rail: 'rail',
  power: 'power',
  highway: 'highway',
  pipe: 'pipes',
  subway: 'subway',
};

// The step from an edge tile into the map, by the neighbour the edge belongs to.
const INWARD = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

// The connection list each network's tiles are kept in (the pipes' line is named 'pipe').
const LINK_OF_NET = { road: 'road', rail: 'rail', power: 'power', pipe: 'pipes', subway: 'subway' };

// Methods of Editor (see ./editor.js).
export const linkEditing = {
  // Whether a tile on the edge of the map joins toward direction d, off the map: where it is a
  // connection of its network to the neighbour there, the line runs on to the neighbour.  In the
  // bundled cities every connected tile on the edge has its piece joined that way (221 straight
  // roads and 194 others, 107 rails, 22 subway tubes and 4 tees, 81 pipes and 37 others), where
  // the tables alone would end it.  `net` is 'road', 'rail', 'power', 'pipe' or 'subway'.
  linkedOut(net, x, y, d) {
    const neighbors = this.city.neighbors;
    const kind = LINK_OF_NET[net];
    if (!neighbors || !kind || this.inside(x + DIRS[d][0], y + DIRS[d][1])) {
      return false;
    }
    const to = neighborOf(this.N, x, y);
    return to === d && isLinked(neighbors, kind, x, y);
  },

  // ----- connections to the neighbours -----
  // Whether a tile carries what a kind of connection runs over: a road, a rail line, a power
  // line, a highway, a pipe, a subway.
  carries(kind, x, y) {
    if (!this.inside(x, y)) {
      return false;
    }
    if (kind === 'pipes') {
      return !!this.pipeAt(x, y);
    }
    if (kind === 'subway') {
      return !!this.subwayAt(x, y);
    }
    if (kind === 'highway') {
      return !!this.highwayAt(x, y);
    }
    const piece = this.pieceAt(x, y);
    return !!piece && this.kindsOf(piece.id).includes(kind);
  },

  // What the game charges to connect a kind of line to a neighbour, or null when nothing is
  // being charged.
  linkCost(kind) {
    return this.priced ? this.placing(LINK_FAM[kind]) : null;
  },

  // The connections a line just laid with a tool could make: [{ kind, x, y, to, name, cost }],
  // `to` the neighbour's number and `name` its name.  Mine, from the saved cities: a tile at
  // either end of the line that lies on the edge of the map, is no connection yet, and has the
  // line coming to it from inside the map (a line that runs along the edge connects nothing).
  linkOffers(tool, tiles) {
    const neighbors = this.city.neighbors;
    const kind = LINK_OF_TOOL[tool];
    const out = [];
    if (!neighbors || !kind || !tiles.length) {
      return out;
    }
    if (kind === 'highway') {
      return this.highwayLinkOffers(tiles);
    }
    const ends = tiles.length > 1 ? [tiles[0], tiles[tiles.length - 1]] : [tiles[0]];
    for (const [x, y] of ends) {
      const to = neighborOf(this.N, x, y);
      if (to < 0 || isLinked(neighbors, kind, x, y) || !this.carries(kind, x, y)) {
        continue;
      }
      if (this.carries(kind, x + INWARD[to][0], y + INWARD[to][1])) {
        out.push({ kind, x, y, to, name: neighbors.list[to].name, cost: this.linkCost(kind) });
      }
    }
    return out;
  },

  // The connections a highway just laid could make.  A highway reaches the edge two lanes wide and
  // both tiles become connections (as the highway connections of the bundled cities are, but for
  // one in Madison that is three tiles wide), so an offer names one tile and has the other in
  // `also`; the price is charged once for the two (*an estimate: the price list has one entry for
  // it*).
  highwayLinkOffers(tiles) {
    const neighbors = this.city.neighbors;
    const out = [];
    const open = (x, y, to) =>
      neighborOf(this.N, x, y) === to &&
      !isLinked(neighbors, 'highway', x, y) &&
      this.carries('highway', x, y) &&
      this.carries('highway', x + INWARD[to][0], y + INWARD[to][1]);
    const seen = new Set();
    for (const [x, y] of tiles) {
      const to = neighborOf(this.N, x, y);
      if (to < 0 || seen.has(y * this.N + x) || !open(x, y, to)) {
        continue;
      }
      // the other lane lies beside this one along the edge
      const [ex, ey] = [Math.abs(INWARD[to][1]), Math.abs(INWARD[to][0])];
      const also = [
        [x + ex, y + ey],
        [x - ex, y - ey],
      ].find(([ax, ay]) => this.inside(ax, ay) && open(ax, ay, to));
      seen.add(y * this.N + x);
      if (also) {
        seen.add(also[1] * this.N + also[0]);
      }
      out.push({
        kind: 'highway',
        x,
        y,
        also: also ? [also] : [],
        to,
        name: neighbors.list[to].name,
        cost: this.linkCost('highway'),
      });
    }
    return out;
  },

  // Connects a tile on the edge to the neighbour there and pays the game's price.  `also` lists
  // further tiles that the same connection takes in (a highway's other lane).  Returns '' when
  // done, or why not.
  link(kind, x, y, also = []) {
    const neighbors = this.city.neighbors;
    if (!neighbors || neighborOf(this.N, x, y) < 0 || !this.carries(kind, x, y)) {
      return 'nothing to connect there';
    }
    if (isLinked(neighbors, kind, x, y)) {
      return 'it is connected already';
    }
    const cost = this.linkCost(kind);
    if (!this.afford(cost)) {
      return this.short(cost);
    }
    this.begin();
    this.pay(cost);
    addLink(neighbors, this.N, kind, x, y);
    for (const [ax, ay] of also) {
      if (this.carries(kind, ax, ay) && !isLinked(neighbors, kind, ax, ay)) {
        addLink(neighbors, this.N, kind, ax, ay);
      }
    }
    this.rejoinEdge(kind, x, y);
    return '';
  },

  // The piece of a tile just connected chosen again, now that it joins off the map (linkedOut).
  rejoinEdge(kind, x, y) {
    const alongX = neighborOf(this.N, x, y) % 2 === 0;
    const net = Object.keys(LINK_OF_NET).find((k) => LINK_OF_NET[k] === kind);
    const line = this.lines[net];
    if (line) {
      const plan = this.planLine(line, [[x, y]], alongX);
      if (plan.ok && plan.set.size) {
        this.applyLine(line, plan);
      }
    } else if (NETS[net]) {
      const plan = this.planNet(net, [[x, y]], alongX);
      if (plan.ok && plan.set.size) {
        this.applyNet(plan);
      }
    }
  },

  // The connections to neighbours the bulldozer would take on these tiles: [{ x, y, kinds }], one
  // for each tile with a connected piece, in the order of the tiles.  `kinds` are the kinds of
  // connection (LINK_KINDS) among `only` connected there.  The surface bulldozer takes roads,
  // rails, power lines and highways (with whole bridges, tunnels and highways, as it clears
  // them); `under` is true for the underground view's, which takes `only` (pipes or the subway)
  // on the tiles as they are.  The game asks before each such piece goes (SIMNTWRK.DLL
  // 0x1000909f, then 0x100090f4 for every kind the piece carries: its neighbours object +0x58).
  linksGoing(tiles, only = ['road', 'rail', 'power', 'highway'], under = false) {
    const neighbors = this.city.neighbors;
    const out = [];
    if (!neighbors) {
      return out;
    }
    const seen = new Set();
    const all = under ? tiles : this.wholeHighways(this.wholeTunnels(this.wholeBridges(tiles)));
    for (const [x, y] of all) {
      const k = y * this.N + x;
      if (seen.has(k) || neighborOf(this.N, x, y) < 0) {
        continue;
      }
      seen.add(k);
      const kinds = only.filter(
        (kind) => isLinked(neighbors, kind, x, y) && this.carries(kind, x, y),
      );
      if (kinds.length) {
        out.push({ x, y, kinds });
      }
    }
    return out;
  },

  // The tiles less those in `keep` (a set of y * N + x, or null for none).
  keeping(tiles, keep) {
    return keep && keep.size ? tiles.filter(([x, y]) => !keep.has(y * this.N + x)) : tiles;
  },

  // Forgets the connections whose line is gone, after something was cleared.
  unlinkGone() {
    const neighbors = this.city.neighbors;
    if (!neighbors) {
      return;
    }
    for (const kind of ['road', 'rail', 'power', 'pipes', 'highway', 'subway']) {
      for (const tile of [...neighbors.links[kind]]) {
        if (!this.carries(kind, tile >>> 16, tile & 0xffff)) {
          dropLink(neighbors, this.N, kind, tile >>> 16, tile & 0xffff);
        }
      }
    }
  },
};
