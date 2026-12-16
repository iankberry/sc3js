// Builds an isometric view of a City: the ground, and everything that stands on it as a list of
// items in drawing order.  Shared by the browser viewer and the Node renderer.  The drawing itself
// is in scene-draw.js, finding the tile under a point of the picture in scene-pick.js.
import { dateOf } from '../city/calendar.js';
import { FLORA_TYPE } from '../city/city.js';
import {
  EDGE_LIFT,
  FLAT_LIGHT,
  LANDSCAPE,
  OPTS,
  TILE_W,
  UNDER_RGB,
  FOUL_THRESHOLD,
  FOUL_WATER,
  WATER_FAR,
  FARM_RGB,
  ZONE_RGB,
  ZONE_SHIFT,
  pack,
  pal32,
  taggedRGB,
} from './look.js';
import { partsAt } from './moving-parts.js';
import { gameCountry } from '../assets/country.js';
import { spriteTurn, viewXY } from './rotation.js';
import { sceneDrawing } from './scene-draw.js';
import { scenePicking } from './scene-pick.js';
import { extend } from '../util/extend.js';
import { gameNumber, parseIni } from '../formats/settings.js';

const NET = 0xa317745f;

// The property of a building's table entry that names its picture under the ground.  The two
// subway stations have one (tables 11602 and 16011); every other building's is empty.
const UNDER_ART = 0x75;

// network pieces; the families of road, highway, rail, the two kinds of power line, water pipe and
// subway
const GROUND_FAMILY = new Set([16000, 16001, 17000, 12103, 17100, 17300, 17400]);

// A highway stands above its ground.  The families of its lanes (plain, and over a railway, a road
// and a power line): their roadway is DECK steps of land up on a wall, which hides what is behind
// it and what passes under it; so does the top piece of an on-ramp and the corner of an
// interchange, which are as high.  With the rest of the on-ramps, the bridges and the mouths of
// tunnels they are the pieces a pointer picks by their picture, as it does a building.  A mouth's
// roadway runs level into the hill while the ground rises over it.
const DECK_FAMILY = new Set([16001, 16014, 17203, 17209]);

const RAMP_FAMILY = 17202;

const TUNNEL_FAMILY = 16006;

const HIGHWAY_FAMILY = new Set([...DECK_FAMILY, TUNNEL_FAMILY, RAMP_FAMILY, 17204, 17205]);

// The pieces that stand over the water: the road bridges (Golden Gate, Brooklyn, Harbour and the
// long suspension's), the railroad bridge, the highway bridge (its family also holds the
// interchange's pieces, which stand on land) and the power line over water.  A ship or a boat
// passes under them, so they hide what floats behind and under them; what rides on them they do
// not hide.
const SPAN_FAMILY = new Set([16002, 16003, 16004, 16007, 17003, 17204, 17106]);

export const DECK = 4;

// One view of a city: a zoom, a rotation and the options for what is shown.
export class Scene {
  // Turns the city's grids to the view's rotation and works out everything that does not depend on
  // where the window is: light on the land, colours, the size of the whole picture.
  constructor(city, assets, zoom, rot, opts = {}) {
    this.city = city;
    this.assets = assets;
    this.zoom = zoom;
    this.rot = rot & 3;
    const options = (this.options = Object.assign({}, OPTS, opts));
    assets.use(city.sets, city.replacements);
    // { m, d }: a few buildings dress up for a season
    this.date = options.date || (city.day ? dateOf(city.day) : null);
    const N = (this.N = city.N);
    const cornersAcross = N + 1;
    const tileWidth = (this.tileWidth = TILE_W(zoom));
    const tileHeight = (this.tileHeight = tileWidth / 2);
    const heightStep = (this.heightStep = tileWidth * options.heightK);
    // corner heights, water levels, zone codes in view orientation
    const heights = (this.heights = new Float32Array(cornersAcross * cornersAcross));
    const waterLevels = (this.waterLevels = new Float32Array(cornersAcross * cornersAcross));
    let maxH = 0;
    let minH = 255;
    for (let y = 0; y < cornersAcross; y++) {
      for (let x = 0; x < cornersAcross; x++) {
        const [u, v] = viewXY(N, rot, x, y, true);
        const h = city.landAt(x, y);
        heights[v * cornersAcross + u] = h;
        waterLevels[v * cornersAcross + u] = city.waterAt(x, y);
        if (h > maxH) {
          maxH = h;
        }
        if (h < minH) {
          minH = h;
        }
      }
    }
    this.sea = city.seaLevel();
    this.base = 0; // the cut faces at the map's edge go down to height 0, as in the game
    // light on each corner from the slope around it (lit from the left of the screen); 0 dark .. 31
    // bright
    const light = (this.light = new Float32Array(cornersAcross * cornersAcross));
    const flat = FLAT_LIGHT[zoom];
    for (let v = 0; v < cornersAcross; v++) {
      for (let u = 0; u < cornersAcross; u++) {
        const slopeU =
          (heights[v * cornersAcross + Math.min(N, u + 1)] -
            heights[v * cornersAcross + Math.max(0, u - 1)]) /
          2;
        const slopeV =
          (heights[Math.min(N, v + 1) * cornersAcross + u] -
            heights[Math.max(0, v - 1) * cornersAcross + u]) /
          2;
        light[v * cornersAcross + u] = Math.max(1, Math.min(29, flat - 4 * slopeU + 3 * slopeV));
      }
    }
    // which tiles are covered by something, and each tile's zone
    const occupant = new Uint8Array(N * N);
    const mark = (x, y, w, d) => {
      for (let j = 0; j < d; j++) {
        for (let i = 0; i < w; i++) {
          if (x + i < N && y + j < N) {
            const [u, v] = viewXY(N, rot, x + i, y + j, false);
            occupant[v * N + u] = 1;
          }
        }
      }
    };
    for (const b of city.buildings) {
      if (this.showsBuilding(b)) {
        mark(b.x, b.y, b.w || 1, b.d || 1);
      }
    }
    for (const n of city.nets[0] || []) {
      if (this.showsNet(n)) {
        mark(n.x, n.y, 1, 1);
      }
    }
    const zones = (this.zones = new Uint8Array(N * N));
    // beyond the game (app/extensions.js, options.zoneTags): each view tile's clean or farm tag,
    // drawn in its own colour (render/look.js taggedRGB)
    const tagged = (this.zoneTagged = options.zoneTags ? new Uint8Array(N * N) : null);
    // a data map's colour on each tile of the view's grid, where it has one (options.data)
    const wash = (this.dataWash = options.data ? new Uint32Array(N * N) : null);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const [u, v] = viewXY(N, rot, x, y, false);
        const z = city.zoneAt(x, y);
        zones[v * N + u] = occupant[v * N + u] ? 0 : z;
        if (tagged && !occupant[v * N + u]) {
          tagged[v * N + u] = city.zoneTagAt(x, y);
        }
        if (wash && !occupant[v * N + u]) {
          wash[v * N + u] = options.data[y * N + x];
        }
      }
    }
    // underground: what each tile is washed with (an index into UNDER_RGB).  options.water is the
    // simulation's map of watered tiles.  The game has two views of the underground: the pipes'
    // shows where the water reaches, the subway's (options.subway) does not.
    if (options.underground) {
      const wash = (this.wash = new Uint8Array(N * N));
      const wet = options.subway ? null : options.water;
      const road = new Map();
      const isRoad = (id) => {
        let known = road.get(id);
        if (known === undefined) {
          const occupant = assets.occupant(NET, id);
          const f = occupant && occupant.get(0x65);
          known = !!f && f[0] !== 17100 && f[0] !== 12103;
          road.set(id, known);
        }
        return known;
      };
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const [u, v] = viewXY(N, rot, x, y, false);
          const z = city.zoneAt(x, y);
          const w = wet && wet[y * N + x] === 1;
          wash[v * N + u] = z && ZONE_RGB[z] ? (w ? 4 : 2) : w ? 1 : 0;
        }
      }
      for (const n of city.nets[0] || []) {
        if (isRoad(n.id)) {
          const [u, v] = viewXY(N, rot, n.x, n.y, false);
          wash[v * N + u] = 1;
        }
      }
      for (const b of city.buildings) {
        for (let j = 0; j < (b.d || 1); j++) {
          for (let i = 0; i < (b.w || 1); i++) {
            if (b.x + i < N && b.y + j < N) {
              const [u, v] = viewXY(N, rot, b.x + i, b.y + j, false);
              wash[v * N + u] = wet && wet[(b.y + j) * N + b.x + i] === 1 ? 5 : 3;
            }
          }
        }
      }
      this.washColours = UNDER_RGB.map((c) => pack(c[0], c[1], c[2]));
    }
    // colour tables
    const palettes = assets.palettes;
    const group = LANDSCAPE[city.sets.landscape] || 1;
    const land = options.underground
      ? palettes.palunder
      : assets.landPalettes.get(group) || palettes.palland;
    this.landColours = land ? pal32(land) : null;
    this.waterColours = palettes.palwater ? pal32(palettes.palwater) : null;
    // The game's water is a blue broken by short lighter and darker dashes (about half base, a
    // quarter each way), and the blue is darker where the water is deeper: PALWATER.BMP is one
    // colour for each unit of depth, (45,69,122) at the shore to (39,62,113) at 24 deep and on
    // down.  (The longplay's open sea measures (39,62,113) and its shallows (43,68,125).)
    // Table: three runs of 256, the darker dash, the base and the lighter dash, each by depth.
    if (this.waterColours) {
      const far = zoom <= 1 ? WATER_FAR : [0, 0, 0];
      const table = (this.waterTable = new Uint32Array(768));
      const byte = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
      for (let d = 0; d < 256; d++) {
        const c0 = this.waterColours[Math.min(d, this.waterColours.length - 1)];
        const r = (c0 & 255) + far[0];
        const g = ((c0 >>> 8) & 255) + far[1];
        const b = ((c0 >>> 16) & 255) + far[2];
        table[d] = pack(byte(r - 9), byte(g - 11), byte(b - 7));
        table[256 + d] = pack(byte(r), byte(g), byte(b));
        table[512 + d] = pack(byte(r + 7), byte(g + 9), byte(b + 10));
      }
      // the same, half-way to the brown of polluted water (look.js FOUL_WATER)
      const basic = palettes.palbasic;
      if (basic && basic.rgb.length >= 3 * (FOUL_WATER + 1)) {
        const fr = byte(basic.rgb[3 * FOUL_WATER] + far[0]);
        const fg = byte(basic.rgb[3 * FOUL_WATER + 1] + far[1]);
        const fb = byte(basic.rgb[3 * FOUL_WATER + 2] + far[2]);
        const foul = (this.foulTable = new Uint32Array(768));
        for (let i = 0; i < 768; i++) {
          const c = table[i];
          foul[i] = pack(
            ((c & 255) + fr) >> 1,
            (((c >>> 8) & 255) + fg) >> 1,
            (((c >>> 16) & 255) + fb) >> 1,
          );
        }
      }
      const ini = parseIni(assets.ini ? assets.ini.get('sc3pollution.ini') || [] : []);
      const said = ini.TuningParameters && ini.TuningParameters.get('WaterPollutedThreshold');
      this.foulAt = said ? gameNumber(said) : FOUL_THRESHOLD;
    }
    // cut faces: the game's two tables (lit and shaded), lighter at the further zooms, and a duller
    // copy for the bedrock
    const lift = (bitmap, add, k) => {
      const lifted = new Uint32Array(bitmap.w * bitmap.h);
      const byteOf = (v) => Math.max(0, Math.min(255, Math.round(v)));
      for (let i = 0; i < lifted.length; i++) {
        lifted[i] = pack(
          byteOf((bitmap.rgb[3 * i] + add) * k[0]),
          byteOf((bitmap.rgb[3 * i + 1] + add) * k[1]),
          byteOf((bitmap.rgb[3 * i + 2] + add) * k[2]),
        );
      }
      return lifted;
    };
    const edgeLift = EDGE_LIFT[zoom];
    const dull = [0.91, 0.96, 1.02];
    this.edgeLit = palettes.paledgel ? lift(palettes.paledgel, edgeLift, [1, 1, 1]) : null;
    this.edgeDark = palettes.paledged ? lift(palettes.paledged, edgeLift, [1, 1, 1]) : null;
    this.rockLit = palettes.paledgel ? lift(palettes.paledgel, edgeLift, dull) : null;
    this.rockDark = palettes.paledged ? lift(palettes.paledged, edgeLift, dull) : null;
    const zoneShift = ZONE_SHIFT[zoom];
    const byte = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
    this.zoneColours = {};
    for (const k in ZONE_RGB) {
      this.zoneColours[k] = pack(
        byte(ZONE_RGB[k][0] + zoneShift[0]),
        byte(ZONE_RGB[k][1] + zoneShift[1]),
        byte(ZONE_RGB[k][2] + zoneShift[2]),
      );
      const own = taggedRGB(+k, 1);
      if (own) {
        this.zoneColours['c' + k] = pack(
          byte(own[0] + zoneShift[0]),
          byte(own[1] + zoneShift[1]),
          byte(own[2] + zoneShift[2]),
        );
      }
    }
    this.zoneColours.f = pack(
      byte(FARM_RGB[0] + zoneShift[0]),
      byte(FARM_RGB[1] + zoneShift[1]),
      byte(FARM_RGB[2] + zoneShift[2]),
    );
    // scene extent
    this.originX = (N * tileWidth) / 2;
    this.top = maxH; // the highest ground
    this.originY = Math.ceil((maxH - this.base) * heightStep) + 12;
    this.width = N * tileWidth;
    this.height = Math.ceil(this.originY + N * tileHeight + 12);
    this.items = null;
  }
  // the art assumes this handedness
  screenX(u, v) {
    return this.originX + ((v - u) * this.tileWidth) / 2;
  }
  // The picture's y for a corner of the view's grid at a height.
  screenY(u, v, h) {
    return this.originY + ((u + v) * this.tileHeight) / 2 - (h - this.base) * this.heightStep;
  }
  // The land's height at a corner of the view's grid.
  heightAt(u, v) {
    return this.heights[v * (this.N + 1) + u];
  }

  // Where one piece of artwork goes: map tile (x, y), footprint w x d tiles, the piece's own
  // quarter-turn, and the height it stands at (undefined = the highest corner under it).  `below`
  // asks for the picture the thing has under the ground (a subway station's platforms).  Returns
  // null when the game data has no artwork for it.
  item(type, id, x, y, w, d, pieceRot, layer, z, label, below = false) {
    const { assets, N, zoom, rot } = this;
    const occupant = assets.occupant(type, id);
    const deep = below && occupant && occupant.get(UNDER_ART);
    const key = occupant && occupant.get(0x67);
    const table = (deep && assets.spriteTable(deep[0])) || (key && assets.spriteTable(key[0]));
    if (!table) {
      return null;
    }
    const turn = spriteTurn(pieceRot, rot);
    const entry = table.entries[zoom * 4 + turn] || table.entries[turn];
    if (!entry) {
      return null;
    }
    const c = [viewXY(N, rot, x, y, false), viewXY(N, rot, x + w - 1, y + d - 1, false)];
    const u0 = Math.min(c[0][0], c[1][0]);
    const v0 = Math.min(c[0][1], c[1][1]);
    const seenWidth = rot & 1 ? d : w;
    const seenDepth = rot & 1 ? w : d;
    let h = z;
    if (h === undefined) {
      h = 0;
      for (let v = v0; v <= v0 + seenDepth; v++) {
        for (let u = u0; u <= u0 + seenWidth; u++) {
          h = Math.max(h, this.heightAt(u, v));
        }
      }
    } else if (type === NET && this.onSlope(occupant, x, y, z)) {
      h = this.heightAt(u0 + (turn < 2 ? 1 : 0), v0 + (turn === 1 || turn === 2 ? 1 : 0));
    }
    const cx = this.screenX(u0 + seenWidth / 2, v0 + seenDepth / 2);
    const cy = this.screenY(u0 + seenWidth / 2, v0 + seenDepth / 2, h);
    // A building with moving parts (a sign, sails, a fountain) has a gap in its picture for each.
    // `picture` names the picture with every part's first picture set in, which is what anything
    // that wants the whole building takes; `bare` is the picture with the gaps and `parts` what
    // goes in them, for a caller that keeps the parts moving (see Scene.parts).
    const scale = entry.flag === 2 ? 2 : 1;
    const parts = partsAt(table, zoom, turn, scale, this.date, gameCountry(assets));
    const picture = parts
      ? assets.whole(
          entry.sprite,
          parts.map((p) => [p.rest, p.x, p.y]),
        )
      : entry.sprite;
    // row: the diagonal of the view's grid it is drawn with, after that row's ground.  A thing on
    // one tile goes with its tile.  A building of several tiles goes with the diagonal through its
    // left and right corners: whatever its picture can fall across lies on an earlier diagonal if it
    // is behind the building and on a later one if in front, which the row of its front corner (the
    // highway beside a park) or of its back corner does not give.  (All the game's buildings are
    // square; one that is not goes with the nearer of the two corners' rows, an estimate.)
    // fu, fv: its front edges in view coordinates; flat: lies on the ground and hides nothing;
    // span: stands over the water, and hides only what floats (SPAN_FAMILY);
    // deck: how far above its ground a highway's piece carries its roadway (see deckOf), and tile,
    // the map tile it is on
    const family = type === NET ? occupant.get(0x65)[0] : 0;
    const deck = DECK_FAMILY.has(family)
      ? DECK
      : HIGHWAY_FAMILY.has(family) && family !== TUNNEL_FAMILY
        ? this.deckOf(id, pieceRot)
        : 0;
    const raised = deck > DECK - 0.01 && (DECK_FAMILY.has(family) || family === RAMP_FAMILY);
    const span = SPAN_FAMILY.has(family);
    const item = {
      picture,
      scale,
      cx,
      cy,
      half: ((seenWidth + seenDepth) * this.tileWidth) / 4,
      row: u0 + v0 + Math.min(seenWidth, seenDepth) - 1,
      layer,
      name: occupant.get(0x64)[0],
      label,
      fu: u0 + seenWidth,
      fv: v0 + seenDepth,
      flat: type === NET && !raised && !span,
      raised,
      span,
    };
    if (HIGHWAY_FAMILY.has(family)) {
      item.tile = [x, y];
      item.deck = deck;
      // a mouth's roadway is level, at the height of the highway or the road that runs into it
      if (family === TUNNEL_FAMILY) {
        item.level = h + this.deckOf(id, pieceRot);
      }
    }
    // the tiles under its front, whose ground must be drawn before it (see build)
    if (seenWidth > 1 || seenDepth > 1) {
      item.front = [];
      for (let k = item.row + 1; k <= item.row + Math.max(seenWidth, seenDepth) - 1; k++) {
        for (let u = u0; u < u0 + seenWidth; u++) {
          if (k - u >= v0 && k - u < v0 + seenDepth) {
            item.front.push([u, k - u]);
          }
        }
      }
    }
    if (parts) {
      item.bare = entry.sprite;
      item.parts = parts;
      item.table = table;
    }
    return item;
  }
  // Runs fn() with the ground as a tool would leave it, and gives back what fn() gives: `land`
  // lists corners as [index into city.land, height] (or is a Map of them), as an editor's plan does (planNet,
  // planPipe, planHighway).  The preview of a line that reshapes the ground draws its pieces and
  // its tint on the ground they will lie on, so that a sloped piece is placed by the slope it will
  // have (onSlope) and the strip runs on unbroken; the ground itself is drawn as it lies until the
  // click.  Nothing is kept: the heights are put back before this returns.
  onLand(land, fn) {
    if (!land || !(land.length || land.size)) {
      return fn();
    }
    const { city, N, rot, heights } = this;
    const across = N + 1;
    const saved = [];
    try {
      for (const [i, h] of land) {
        // city.land holds corner (x, y) at (N - x) * (N + 1) + y (City.landAt)
        const [u, v] = viewXY(N, rot, N - Math.floor(i / across), i % across, true);
        const j = v * across + u;
        saved.push([i, city.land[i], j, heights[j]]);
        city.land[i] = h;
        heights[j] = h;
      }
      return fn();
    } finally {
      for (let k = saved.length - 1; k >= 0; k--) {
        const [i, h, j, seen] = saved[k];
        city.land[i] = h;
        heights[j] = seen;
      }
    }
  }
  // Whether a network piece above the ground is shown (options.show: the View City Layers
  // window's Transportation and Power Lines).
  showsNet(n) {
    const { show, netKind } = this.options;
    if (!show || !netKind) {
      return true;
    }
    return netKind(n.id) === 'power' ? show.power !== false : show.transport !== false;
  }
  // Whether a building is shown: the zones' own buildings and the others each have a switch.
  showsBuilding(building) {
    const { show, zoned } = this.options;
    if (!show) {
      return true;
    }
    return zoned && zoned(building) ? show.zoned !== false : show.other !== false;
  }
  // Whether the trees of a tile are shown: not with Flora off, nor on a tile a data map colours.
  showsFlora(x, y) {
    const { show, data } = this.options;
    if (show && show.flora === false) {
      return false;
    }
    return !(data && data[y * this.N + x]);
  }
  // How far above its ground an on-ramp or a bridge of the highway carries its roadway, in steps of
  // land: the middle height of the lanes of its traffic block (an on-ramp's first piece climbs from
  // 0 to 2, its second from 2 to 4), 0 where the game's blocks are not loaded.
  deckOf(id, pieceRot) {
    const blocks = this.assets.blocks;
    const block = blocks && blocks.get(((id << 8) | pieceRot) >>> 0);
    if (!block || !block.cars.length) {
      return 0;
    }
    const H = block.ground;
    let sum = 0;
    for (const point of block.cars) {
      const { x, z } = point;
      sum +=
        point.h -
        (H[0] * (1 - x) * (1 - z) + H[1] * x * (1 - z) + H[2] * x * z + H[3] * (1 - x) * z);
    }
    return Math.max(0, sum / block.cars.length);
  }
  // Whether a network piece lies along sloping ground.  The file gives such a piece the height of
  // its tile's first corner, (x, y), whichever way it faces, but its artwork is drawn from the
  // corner the piece's own turn points to: for the sprite shown at turn 0, 1, 2, 3 that is the
  // tile's left, front, right and back corner on screen.  Drawn at the file's height, half of all
  // sloped pieces sit one or two steps off.
  // Only roads, highways, rail, power lines and water pipes on an even slope of one or two steps
  // follow the ground like this; bridges, ramps and tunnel mouths keep the height in the file.
  onSlope(occupant, x, y, z) {
    const city = this.city;
    const a = city.landAt(x, y);
    const b = city.landAt(x + 1, y);
    const d = city.landAt(x + 1, y + 1);
    const e = city.landAt(x, y + 1);
    if (
      z !== a ||
      (a === b && b === d && d === e) ||
      !((a === b && d === e) || (a === e && b === d)) ||
      Math.abs(a - d) > 2
    ) {
      return false;
    }
    return GROUND_FAMILY.has(occupant.get(0x65)[0]);
  }
  // sprite placements, sorted back to front
  build() {
    if (this.items) {
      return this.items;
    }
    const { city, N } = this;
    const items = [];
    const options = this.options;
    // how far above its ground each tile of highway carries its roadway, and the height of the
    // level roadway in each tile of a tunnel's mouth
    const decks = (this.decks = new Map());
    const levels = (this.levels = new Map());
    let missing = 0;
    const place = (...a) => {
      const item = this.item(...a);
      if (item) {
        items.push(item);
      } else {
        missing++;
      }
      return item;
    };
    if (options.underground) {
      // the water pipes, or in the subway's view the tubes
      for (const n of city.nets[options.subway ? 2 : 1] || []) {
        place(0xa317745f, n.id, n.x, n.y, 1, 1, n.pos >>> 30, 0, n.z);
      }
      // pumps, towers and plants show among the pipes, as in the game, and the subway's stations
      // among the tubes, with the picture they have for it: the platforms the tubes run into
      for (const building of city.buildings) {
        const station = building.fam === 12360 || building.fam === 12361;
        if (options.subway ? station : building.fam >= 12810 && building.fam <= 12840) {
          const item = place(
            building.typ,
            station ? building.id : this.assets.shownAs(building),
            building.x,
            building.y,
            building.w || 1,
            building.d || 1,
            building.pos >>> 30,
            1,
            building.z,
            building.name,
            station,
          );
          if (item) {
            item.ref = building;
          }
        }
      }
    } else {
      for (const n of city.nets[0] || []) {
        if (!this.showsNet(n)) {
          continue;
        }
        const item = place(0xa317745f, n.id, n.x, n.y, 1, 1, n.pos >>> 30, 0, n.z);
        if (item && item.deck) {
          decks.set(n.y * N + n.x, item.deck);
        }
        if (item && item.level !== undefined) {
          levels.set(n.y * N + n.x, item.level);
        }
      }
      // a lot being built, abandoned or burnt shows the game's stand-in
      for (const building of city.buildings) {
        if (!this.showsBuilding(building)) {
          continue;
        }
        const item = place(
          building.typ,
          this.assets.shownAs(building, city.litterAt(building.x, building.y)),
          building.x,
          building.y,
          building.w || 1,
          building.d || 1,
          building.pos >>> 30,
          1,
          building.z,
          building.name,
        );
        if (item) {
          item.ref = building;
        }
      }
      // trees: one byte per tile, kind and size, by the game's table of trees (city.js)
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const flora = city.floraAt(x, y);
          if (!flora || !this.showsFlora(x, y)) {
            continue;
          }
          const id = city.treeIdAt(x, y);
          if (id === null) {
            this.unknownFlora = (this.unknownFlora || 0) + 1;
            continue;
          }
          const item = place(FLORA_TYPE, id, x, y, 1, 1, 0, 0);
          // which tile the trees stand on, for the Query tool, and their name: the game's text
          // for the record, each tree set's own (docs/systems/TREES-NOTES.md)
          if (item) {
            item.at = [x, y];
            item.name = this.assets.buildingName(FLORA_TYPE, id) || item.name;
          }
        }
      }
    }
    items.sort((a, b) => a.row - b.row || a.layer - b.layer);
    // The ground under the front of a building of several tiles lies on later diagonals than the
    // building is drawn with: render() draws those tiles with the building (`early` on the item)
    // and passes over them in their own rows (`this.early`, by tile of the view's grid).
    const early = (this.early = new Uint8Array(N * N));
    if (!options.underground) {
      for (const item of items) {
        if (item.front) {
          item.early = item.front.filter(([u, v]) => !early[v * N + u]);
          for (const [u, v] of item.early) {
            early[v * N + u] = 1;
          }
        }
      }
    }
    this.missing = missing;
    this.items = items;
    return items;
  }
  // a sprite's x origin is where the footprint's left corner falls, counted from the sprite's own
  // left edge: it is negative for art narrower than its footprint (a single tree, half a diagonal
  // road), which therefore starts to the right of that corner
  rect(item, sprite) {
    const scale = item.scale;
    return {
      x: Math.round(item.cx - item.half - sprite.ox * scale),
      y: Math.round(item.cy - sprite.oy * scale),
      w: sprite.w * scale,
      h: sprite.h * scale,
    };
  }
}
extend(Scene, sceneDrawing, scenePicking);
