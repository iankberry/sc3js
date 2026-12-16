// Build mode on the land itself: zoning, planting trees, placing buildings from the catalogue, and
// the bulldozer.
import { TREE_BIGGEST, tileCoin } from '../city/city.js';
import {
  BLD_CLS,
  BLD_FLAGS,
  BLD_TYP,
  CIVIC,
  GROUPS,
  ON_WATER,
  PARK_MENU,
  REWARD_PIECES,
  SUBWAY_NODE,
  WATER_NODE,
  groupOf,
} from './tables.js';

// The three kinds of tree, as the high half of a tile's tree code.
export const PALM = 2;
export const DECIDUOUS = 3;
export const PINE = 4;

// Steps above the sea at which the game changes the kind of tree it plants: palms up to `palmTop`,
// deciduous trees from `deciduous`, pines from `pine`; from `end` up (and at or below the sea)
// only deciduous trees.
export const TREE_HEIGHTS = { palmTop: 4, deciduous: 3, pine: 8, end: 127 };

// Methods of Editor (see ./editor.js).
export const landEditing = {
  // ----- zones and trees -----
  rectTiles(x0, y0, x1, y1) {
    const out = [];
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        if (this.inside(x, y)) {
          out.push([x, y]);
        }
      }
    }
    return out;
  },

  // Whether a tile can take a zone, as the game's check (SIMRCI.DLL CanZone, 0x1003559f) has it:
  // dry land with nothing on it but trees, or a plain power line, which a zone takes away at the
  // demolition price (`zoneLine`).  Taking a zone away leaves the lines standing (PlaceZone,
  // 0x1003591f, removes nothing for the de-zone tool), so here it does not reach them.
  canZone(x, y, code = 1) {
    return (
      this.inside(x, y) &&
      !this.touchesWater(x, y) &&
      !this.buildingAt(x, y) &&
      (!this.pieceAt(x, y) || (code > 0 && this.zoneLine(x, y)))
    );
  },

  // Whether the piece on a tile is a plain power line that a zone may go over: the game lets a
  // zone take an occupant flagged 0x400000 and 0x800 (a power line) and charges for its removal;
  // anything else on the tile but trees refuses the tile.  A road or rail line crossed by a power
  // line, and the pylons of a water crossing, are not plain lines.
  zoneLine(x, y) {
    const piece = this.pieceAt(x, y);
    if (!piece || this.bridgePiece(piece.id)) {
      return false;
    }
    const kinds = this.kindsOf(piece.id);
    return kinds.length === 1 && kinds[0] === 'power';
  },

  // The tiles of a drag that a zone would change, as the game counts them: those that can take
  // it and are not that zone already.  A single tile (a click, not a drag) must also be flat: the
  // game's check reads its four corners only when the rectangle is one tile.  `tag`, beyond the
  // game (app/extensions.js), is the clean or farm tag the zone carries (city/extension-overlay.js
  // TAG, 0 for the game's own zone): a tile of the zone already counts where its tag differs.  Null,
  // the game's way, leaves tags out.
  zoneTiles(tiles, code, tag = null) {
    const city = this.city;
    const todo = tiles.filter(
      ([x, y]) =>
        this.canZone(x, y, code) &&
        (city.zoneAt(x, y) !== code || (tag !== null && city.zoneTagAt(x, y) !== tag)),
    );
    if (tiles.length === 1 && todo.length) {
      const c = this.corners(todo[0][0], todo[0][1]);
      if (c.some((h) => h !== c[0])) {
        return [];
      }
    }
    return todo;
  },

  // What laying a zone over the drag does, as the game's PlaceZone has it (SIMRCI.DLL 0x1003591f):
  // the ground under the rectangle is levelled first (SetupZone, zoneGround below), then each tile
  // that CanZone counted is zoned only if it is now flat and dry (PlaceZone reads its four corners
  // and asks IsWater; a tile still sloped keeps no zone).  Returns { land, todo }: the corners that
  // move, as Map(index into city.land -> height), and the tiles that take the zone.  Taking a zone
  // away levels nothing and tests no slope.
  zonePlan(tiles, code, tag = null) {
    const counted = this.zoneTiles(tiles, code, tag);
    if (!code || !counted.length) {
      return { land: new Map(), todo: counted };
    }
    const land = this.zoneGround(tiles);
    const todo = this.onGradedLand(land, () =>
      counted.filter(([x, y]) => {
        const c = this.corners(x, y);
        return c.every((h) => h === c[0]) && !this.touchesWater(x, y);
      }),
    );
    return { land, todo };
  },

  // How the game's SetupZone (SIMDIRT.DLL 0x1000d4f0) reshapes the ground under a zone's
  // rectangle before the zone is laid.  Returns Map(index into city.land -> new height).
  // - On a rectangle at least 2 tiles each way, every corner inside it (not on its edge) that is
  //   above the water and stands alone, none of the four next to it along the grid at its height,
  //   is brought down to an even number of steps above the lowest of those inside corners.
  // - On a rectangle at least 4 tiles each way with nothing in it but trees and plain power lines
  //   (no building, road, rail, pipe or subway: PlaceZone's first pass, its fourth argument),
  //   every tile inside its outer ring of tiles that is rough (neither flat nor an even slope) is
  //   made flat: at the height three or two of its corners share (taken in the order the code
  //   tries them), else at the mean of the four, rounded down; only where that height lies
  //   within 4 of each of the eight corners round the tile and above the water at each of its
  //   own.  An even slope is left as it is, and so is the outer ring.
  // The game also works out the price of the earth moved; PlaceZone does not charge it (it
  // charges the zone's price for each tile it zones, and the power lines it takes away).
  zoneGround(tiles) {
    const { city } = this;
    const land = new Map();
    if (!tiles.length) {
      return land;
    }
    const xs = tiles.map((t) => t[0]);
    const ys = tiles.map((t) => t[1]);
    // the game's bounds: x0 up to x1 (not included), in tiles
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const x1 = Math.max(...xs) + 1;
    const y1 = Math.max(...ys) + 1;
    if (x1 - x0 < 2 || y1 - y0 < 2) {
      return land;
    }
    const h = (cx, cy) => {
      const i = city.landIndex(cx, cy);
      return land.has(i) ? land.get(i) : city.land[i];
    };
    const set = (cx, cy, v) => land.set(city.landIndex(cx, cy), v);
    // the lowest corner inside the rectangle, as the ground lies
    let lowest = 255;
    for (let cx = x0 + 1; cx <= x1 - 1; cx++) {
      for (let cy = y0 + 1; cy <= y1 - 1; cy++) {
        lowest = Math.min(lowest, city.landAt(cx, cy));
      }
    }
    for (let cx = x0 + 1; cx <= x1 - 1; cx++) {
      for (let cy = y0 + 1; cy <= y1 - 1; cy++) {
        const v = h(cx, cy);
        if (city.waterAt(cx, cy) >= v) {
          continue;
        }
        if (
          h(cx, cy + 1) === v ||
          h(cx + 1, cy) === v ||
          h(cx, cy - 1) === v ||
          h(cx - 1, cy) === v
        ) {
          continue;
        }
        const step = (v - lowest) & 0xfe;
        if (step) {
          set(cx, cy, lowest + step);
        }
      }
    }
    // the second part: only over open ground, at least 4 tiles each way
    if (x1 - x0 <= 3 || y1 - y0 <= 3) {
      return land;
    }
    for (let x = x0; x < x1; x++) {
      for (let y = y0; y < y1; y++) {
        const piece = this.pieceAt(x, y);
        if (
          this.buildingAt(x, y) ||
          (piece && !this.zoneLine(x, y)) ||
          this.pipeAt(x, y) ||
          this.subwayAt(x, y)
        ) {
          return land;
        }
      }
    }
    for (let x = x0 + 1; x < x1 - 1; x++) {
      for (let y = y0 + 1; y < y1 - 1; y++) {
        const a = h(x, y);
        const b = h(x, y + 1);
        const c = h(x + 1, y);
        const d = h(x + 1, y + 1);
        // flat, or an even slope either way: left as it is
        if ((a === c && b === d) || (a === b && c === d)) {
          continue;
        }
        const level =
          a === c || a === b || a === d
            ? a
            : c === b || c === d
              ? c
              : b === d
                ? b
                : Math.floor((a + b + c + d) / 4);
        let lo = 0;
        let hi = 255;
        for (const [nx, ny] of [
          [x, y - 1],
          [x + 1, y - 1],
          [x - 1, y],
          [x + 2, y],
          [x - 1, y + 1],
          [x + 2, y + 1],
          [x, y + 2],
          [x + 1, y + 2],
        ]) {
          const n = h(nx, ny);
          lo = Math.max(lo, n < 4 ? 0 : n - 4);
          hi = Math.min(hi, n > 0xfb ? 255 : n + 4);
        }
        for (const [cx, cy] of [
          [x, y],
          [x, y + 1],
          [x + 1, y + 1],
          [x + 1, y],
        ]) {
          lo = Math.max(lo, (city.waterAt(cx, cy) + 1) & 0xff);
        }
        if (lo > hi || level < lo || level > hi) {
          continue;
        }
        set(x, y, level);
        set(x, y + 1, level);
        set(x + 1, y + 1, level);
        set(x + 1, y, level);
      }
    }
    for (const [i, v] of [...land]) {
      if (city.land[i] === v) {
        land.delete(i);
      }
    }
    return land;
  },

  // Zones the tiles that can take it, taking away the power lines in its way, after levelling the
  // ground as the game does (zonePlan).  Returns how many changed: 0 if none could, if the city
  // cannot pay for the whole drag (see zoneCost and afford: the game refuses all of it then, never
  // a part) or if the zone is not invented yet (the airport's).  The price is the zone's for each
  // tile zoned and the demolition price for each power line taken away (PlaceZone counts the tiles
  // it zones, 0x10035f1a).  `tag` as zoneTiles has it: each tile zoned takes it.
  zone(tiles, code, tag = null) {
    const city = this.city;
    if (this.notYet('zone:' + code)) {
      return 0;
    }
    const counted = this.zoneTiles(tiles, code, tag);
    const cost = this.zoneCost(tiles, code, false, tag);
    if (!counted.length || !this.afford(cost)) {
      return 0;
    }
    const { land, todo } = this.zonePlan(tiles, code, tag);
    if (!todo.length && !land.size) {
      return 0;
    }
    const price = this.zoneCost(todo, code, true);
    this.begin();
    for (const [i, h] of land) {
      city.land[i] = h;
    }
    const lines = todo.filter(([x, y]) => this.pieceAt(x, y));
    if (lines.length) {
      this.applyNet(
        this.ready
          ? this.planNet(null, lines, true, true)
          : { set: new Map(lines.map(([x, y]) => [y * this.N + x, null])) },
      );
      this.reindex();
      this.unlinkGone();
    }
    for (const [x, y] of todo) {
      city.setZone(x, y, code);
      if (tag !== null) {
        city.setZoneTag(x, y, tag);
      }
    }
    this.pay(price);
    return todo.length;
  },

  // The kind of tree the game plants on a bare tile (the high half of the tile's tree code: 2 palm,
  // 3 deciduous, 4 pine).  The mayor has no say: the game goes by how high the tile's first corner
  // stands above the sea (SIMGEOM.DLL 0x1000c4f5).  Palms up to 4 steps above it, deciduous trees
  // from 3, pines from 8; where two kinds can grow (3 and 4 steps, and from 8 up) the game tosses a
  // coin, which here is settled by the tile so that planting the same tile again gives the same.
  treeKindAt(x, y) {
    const above = this.city.landAt(x, y) - this.city.seaLevel();
    const coin = tileCoin(x, y);
    if (above >= 1 && above <= TREE_HEIGHTS.palmTop) {
      return above >= TREE_HEIGHTS.deciduous && coin ? DECIDUOUS : PALM;
    }
    return above >= TREE_HEIGHTS.pine && above < TREE_HEIGHTS.end && coin ? PINE : DECIDUOUS;
  },

  // Whether a tree can go on a tile.
  canPlant(x, y) {
    return (
      this.inside(x, y) &&
      !this.wet(x, y) &&
      !this.buildingAt(x, y) &&
      !this.pieceAt(x, y) &&
      (this.city.floraAt(x, y) & 15) < TREE_BIGGEST
    );
  },

  // plants a tree, or thickens the one already there (seven sizes)
  plant(tiles) {
    const city = this.city;
    const todo = tiles.filter(([x, y]) => this.canPlant(x, y));
    const cost = this.plantCost(tiles);
    if (!todo.length || !this.afford(cost)) {
      return 0;
    }
    this.begin();
    for (const [x, y] of todo) {
      const f = city.floraAt(x, y);
      city.setFlora(x, y, f ? f + 1 : (this.treeKindAt(x, y) << 4) | 1);
    }
    this.pay(cost);
    return todo.length;
  },

  // ----- buildings -----
  // every building the game data describes: [{ id, name, fam, w, d, group, cost, power }], sorted
  // by group then name; power is what it uses (property 0xc9: 1 for a small house, 100 for a police
  // station, 0 for a power plant, in the units of the plants' output) (property 0x66 is [tiles
  // wide, storeys, tiles deep]; all 284,319 buildings in the bundled cities match it and all are
  // square)
  catalogue() {
    if (this._cat) {
      return this._cat;
    }
    const assets = this.assets;
    const out = [];
    const seen = new Set();
    for (const st of assets.active) {
      for (const key of st.tkb.keys()) {
        const [type, id] = key.split(':').map(Number);
        if (type !== BLD_TYP || seen.has(id)) {
          continue;
        }
        seen.add(id);
        const occupant = assets.occupant(type, id);
        if (!occupant) {
          continue;
        }
        const name = occupant.get(0x64);
        const fam = occupant.get(0x65);
        const size = occupant.get(0x66);
        const sprite = occupant.get(0x67);
        if (!name || !fam || !size || !sprite || !assets.spriteTable(sprite[0])) {
          continue;
        }
        const table = assets.spriteTable(sprite[0]);
        // no artwork
        if (
          !table.entries.length ||
          !assets.find('sprites', table.entries[Math.min(8, table.entries.length - 1)].sprite)
        ) {
          continue;
        }
        // cars, trains, ships and people share the building table
        if (fam[0] < 1000) {
          continue;
        }
        out.push({
          id,
          // the name as the game shows it, in the language chosen
          name: assets.buildingName(type, id) || name[0],
          fam: fam[0],
          w: size[0] || 1,
          d: size[2] || size[0] || 1,
          group: groupOf(fam[0]),
          cost: assets.costs ? assets.costs.place.get(fam[0]) || 0 : 0,
          power: (occupant.get(0xc9) || [0])[0] || 0,
        });
      }
    }
    const order = GROUPS.map((g) => g[1]).concat('Other');
    out.sort(
      (a, b) =>
        order.indexOf(a.group) - order.indexOf(b.group) ||
        a.name.localeCompare(b.name) ||
        a.id - b.id,
    );
    return (this._cat = out);
  },

  // The game's Parks menu as catalogue entries, in the menu's order: the eight parks and places to
  // play that a mayor can always build (tables.js, PARK_MENU).
  parkMenu() {
    if (!this._parks) {
      const catalogue = this.catalogue();
      this._parks = PARK_MENU.map(([fam, id]) =>
        catalogue.find((item) => item.fam === fam && item.id === id),
      ).filter(Boolean);
    }
    return this._parks;
  },

  // The height a building with its corner on (x, y) stands at: the land's, or for a marina, which
  // floats, the water's.
  standsAt(item, x, y) {
    return item.fam === ON_WATER ? this.city.waterAt(x, y) : this.city.landAt(x, y);
  },

  // The buildings a catalogue entry puts up with its corner on (x, y), as [id, x, y]: one, or for
  // the Military Base, the University and the Theme Park the game's four (tables.js,
  // REWARD_PIECES).  Which of the four orders a University or Theme Park gets is the game's draw
  // at random; here it goes by the corner, so that the preview shows what is built.
  pieces(item, x, y) {
    const orders = REWARD_PIECES[item.fam];
    if (!orders || !orders[0].includes(item.id)) {
      return [[item.id, x, y]];
    }
    const ids = orders[((tileCoin(x, y, 4) ? 1 : 0) | (tileCoin(x, y, 5) ? 2 : 0)) % orders.length];
    return ids.map((id, i) => [id, x + (i & 1) * item.w, y + (i >> 1) * item.d]);
  },

  // The width and depth of the whole lot a catalogue entry puts up.
  lotSize(item) {
    const many = this.pieces(item, 0, 0).length > 1;
    return { w: item.w * (many ? 2 : 1), d: item.d * (many ? 2 : 1) };
  },

  // tiles a building would cover with its corner on (x, y), and why it cannot go there (null if it
  // can)
  footprint(item, x, y) {
    const out = [];
    const size = item.id === undefined ? item : this.lotSize(item);
    for (let j = 0; j < size.d; j++) {
      for (let i = 0; i < size.w; i++) {
        out.push([x + i, y + j]);
      }
    }
    return out;
  },

  // Why a building cannot stand with its corner at (x, y), as a sentence for the player, or null
  // when it can.  A reward, a business deal or a landmark may also not be on offer (this.offered,
  // which the simulation sets: sim/city-hall/rewards.js, whyNotOffered), and a building the game
  // invents with the years may not be invented yet (this.notYet: sim/advisers/inventions.js).
  whyNotBuild(item, x, y) {
    const offer = (this.offered ? this.offered(item) : null) || this.notYet(item.fam);
    if (offer) {
      return offer;
    }
    let h = null;
    const city = this.city;
    const afloat = item.fam === ON_WATER;
    const under = (cx, cy) => city.landAt(cx, cy) < city.waterAt(cx, cy);
    for (const [tx, ty] of this.footprint(item, x, y)) {
      if (!this.inside(tx, ty)) {
        return 'off the map';
      }
      if (this.buildingAt(tx, ty)) {
        return 'a building is in the way';
      }
      if (this.pieceAt(tx, ty)) {
        return 'a road, rail or power line is in the way';
      }
      // a marina stands on the water, whatever the bed under it is like: every corner of every
      // tile of the game's own cities' 84 marinas is under water
      if (afloat) {
        if (![tx, tx + 1].every((cx) => [ty, ty + 1].every((cy) => under(cx, cy)))) {
          return 'a marina needs open water under all of it';
        }
        continue;
      }
      if (this.wet(tx, ty)) {
        return 'buildings need dry land';
      }
      for (const v of this.corners(tx, ty)) {
        if (h === null) {
          h = v;
        } else if (v !== h) {
          return 'buildings need level ground';
        }
      }
    }
    const cost = this.buildCost(item, x, y);
    return this.afford(cost) ? null : this.short(cost);
  },

  // Places a building and pays for it. Returns the reason when it cannot be done, null when it is.
  build(item, x, y) {
    const why = this.whyNotBuild(item, x, y);
    if (why) {
      return why;
    }
    const city = this.city;
    const z = this.standsAt(item, x, y);
    const cost = this.buildCost(item, x, y);
    this.begin();
    // The zone plane runs under buildings too.  Homes, shops and factories stand on their own kind
    // of zone; everything else stands on a civic lot (code 22) or on unzoned land.  A building put
    // on the wrong kind of zone gets a civic lot.
    const own =
      item.fam >= 3000 && item.fam < 5000
        ? [1, 3]
        : item.fam >= 5000 && item.fam < 8000
          ? [5, 7]
          : item.fam >= 8000 && item.fam < 10000
            ? [9, 11]
            : null;
    for (const [tx, ty] of this.footprint(item, x, y)) {
      city.setFlora(tx, ty, 0);
      // a marina closes its water to ships (the game's BlockCell over it, 0x10007cd7)
      if (item.fam === ON_WATER) {
        city.setBlocked(tx, ty);
      }
      const zc = city.zoneAt(tx, ty);
      if (!(own && zc >= own[0] && zc <= own[1])) {
        city.setZone(tx, ty, CIVIC);
      }
    }
    city.buildings = city.buildings.concat(
      this.pieces(item, x, y).map(([id, px, py]) => ({
        pos: (px | (py << 11) | (z << 22)) >>> 0,
        flags: (BLD_FLAGS | item.w | (item.d << 6)) >>> 0,
        fam: item.fam,
        cls: BLD_CLS,
        typ: BLD_TYP,
        id,
        st: 1,
        x: px,
        y: py,
        z,
        w: item.w,
        d: item.d,
      })),
    );
    this.reindex();
    if (WATER_NODE[item.fam]) {
      this.rejoinPipes(this.footprint(item, x, y));
    }
    // a station takes the place of the tube under it, and the tubes beside it join it
    if (SUBWAY_NODE[item.fam]) {
      this.rejoinSubway(this.footprint(item, x, y));
    }
    this.pay(cost);
    return null;
  },

  // ----- bulldozer -----
  // Takes these buildings (a set of their indexes in the city's list) off the map, and a civic lot
  // with its building.  The caller pays, and rejoins any network a building was a piece of.
  takeBuildings(gone) {
    const city = this.city;
    for (const i of gone) {
      const building = city.buildings[i];
      for (let j = 0; j < (building.d || 1); j++) {
        for (let k = 0; k < (building.w || 1); k++) {
          if (
            this.inside(building.x + k, building.y + j) &&
            city.zoneAt(building.x + k, building.y + j) === CIVIC
          ) {
            city.setZone(building.x + k, building.y + j, 0);
          }
        }
      }
    }
    if (gone.size) {
      city.buildings = city.buildings.filter((_, i) => !gone.has(i));
    }
  },

  // Clears buildings, network pieces and trees from the tiles.  Zones stay, and so does the
  // garbage on a landfill: the game's manual says a landfill cannot be demolished while it holds
  // any.  Returns how many things went (0 if there was nothing, or if the city cannot pay - see
  // bulldozeCost and afford).  `keep`: tiles (y * N + x) left as they are, the connections to
  // neighbours the player answered No for (linksGoing).
  bulldoze(tiles, keep = null) {
    const city = this.city;
    const N = this.N;
    const bGone = new Set();
    const nTiles = [];
    const trees = [];
    const cost = this.bulldozeCost(tiles, keep);
    tiles = this.keeping(this.wholeHighways(this.wholeTunnels(this.wholeBridges(tiles))), keep);
    for (const [x, y] of tiles) {
      if (!this.inside(x, y)) {
        continue;
      }
      // a heap on a landfill stays until it has rotted away, a historical building until it is
      // made ordinary again (stays)
      const bi = this.buildingIndex[y * N + x];
      if (bi && !this.stays(city.buildings[bi - 1])) {
        bGone.add(bi - 1);
      }
      if (this.pieceIndex[y * N + x]) {
        nTiles.push([x, y]);
      }
      if (city.floraAt(x, y)) {
        trees.push([x, y]);
      }
    }
    if (!bGone.size && !nTiles.length && !trees.length) {
      return 0;
    }
    if (!this.afford(cost)) {
      return 0;
    }
    this.begin();
    this.pay(cost);
    for (const [x, y] of trees) {
      city.setFlora(x, y, 0);
    }
    const nodes = [];
    const stations = [];
    for (const i of bGone) {
      const building = city.buildings[i];
      if (WATER_NODE[building.fam] || SUBWAY_NODE[building.fam]) {
        (WATER_NODE[building.fam] ? nodes : stations).push(
          ...this.footprint({ w: building.w || 1, d: building.d || 1 }, building.x, building.y),
        );
      }
    }
    this.takeBuildings(bGone);
    if (nTiles.length) {
      this.reindex();
      // a highway is taken up by its own rules (./highways.js), the rest by the networks'
      const all = new Set(tiles.map(([x, y]) => y * N + x));
      const lanes = nTiles.filter(([x, y]) => this.highwayAt(x, y));
      const others = nTiles.filter(([x, y]) => !this.highwayAt(x, y));
      const highways = lanes.length ? this.planHighwayGone(lanes, all) : null;
      if (others.length) {
        const plan = this.ready
          ? this.planNet(null, others, true, true)
          : { set: new Map(others.map(([x, y]) => [y * N + x, null])) };
        this.applyNet(plan);
      }
      if (highways) {
        this.applyNet(highways);
      }
    }
    this.reindex();
    if (nodes.length) {
      this.rejoinPipes(nodes);
    }
    if (stations.length) {
      this.rejoinSubway(stations);
    }
    this.unlinkGone();
    return bGone.size + nTiles.length + trees.length;
  },
};
