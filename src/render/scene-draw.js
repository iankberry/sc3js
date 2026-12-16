// Drawing a Scene.  Everything is drawn in software into one 32-bit pixel buffer (a Surface), back
// to front, so hills hide what is behind them.
import { BEDROCK, FLAT_LIGHT, SAND_LIGHT, UNDER_WASH, WET } from './look.js';
import { runPart } from './moving-parts.js';
import { viewXY } from './rotation.js';

// Methods of Scene (see ./scene.js).
export const sceneDrawing = {
  // Which corners of the view's grid the water is drawn polluted at (look.js FOUL_WATER), 1 or 0
  // for each, or null when none is: read again from the city's pollution when it has changed.
  foulCorners() {
    const city = this.city;
    if (!this.foulTable || !city.pollutionWord) {
      return null;
    }
    const N = this.N;
    const half = N >> 1;
    const squares = this.foulSquares || (this.foulSquares = new Uint8Array(half * half));
    let changed = !this.foulKept;
    let any = false;
    for (let sx = 0; sx < half; sx++) {
      for (let sy = 0; sy < half; sy++) {
        const bad = (city.pollutionWord(sx, sy) & 0x7fff) >= this.foulAt ? 1 : 0;
        const k = sy * half + sx;
        if (squares[k] !== bad) {
          squares[k] = bad;
          changed = true;
        }
        any = any || bad === 1;
      }
    }
    if (!any) {
      this.foulKept = null;
      return null;
    }
    if (!changed) {
      return this.foulKept;
    }
    const across = N + 1;
    const corners = (this.foulKept = new Uint8Array(across * across));
    for (let y = 0; y < across; y++) {
      // the tile up and to the left of the corner, or the corner's own at the top and left edges
      const ty = Math.min(N - 1, y > 0 ? y - 1 : 0);
      for (let x = 0; x < across; x++) {
        const tx = Math.min(N - 1, x > 0 ? x - 1 : 0);
        if (squares[(ty >> 1) * half + (tx >> 1)]) {
          const [u, v] = viewXY(N, this.rot, x, y, true);
          corners[v * across + u] = 1;
        }
      }
    }
    return corners;
  },

  // draw everything that falls inside the surface; returns the sprites drawn (for hit-testing)
  render(surf) {
    const { N, tileWidth, tileHeight, heightStep, heights, waterLevels, light, zones, sea } = this;
    const cornersAcross = N + 1;
    const options = this.options;
    const items = this.build();
    const visible = [];
    const x0 = surf.ox;
    const y0 = surf.oy;
    const x1 = x0 + surf.w;
    const y1 = y0 + surf.h;
    const land = this.landColours;
    const water = this.waterColours;
    const foul = this.foulCorners();
    const highestY = (255 - this.base) * heightStep;
    const itemUp = 24 * tileWidth;
    const itemSide = 6 * tileWidth;
    // how dark the grid lines are (of 256): soft, as in the game; none at the smallest zoom, where
    // tiles are 8 pixels
    const gridK = !options.grid || this.zoom < 1 ? 0 : this.zoom === 1 ? 238 : 212;
    // the dashes on the water are 2, 4 or 8 pixels long
    surf.dash = this.zoom >= 3 ? 3 : this.zoom >= 1 ? 2 : 1;
    // how many columns brighter the land is drawn at the level of the sea
    surf.sand = options.underground ? 0 : Math.max(0, SAND_LIGHT - FLAT_LIGHT[this.zoom]);
    // surf.gaps, when the caller sets it, leaves the moving parts of buildings out: the caller
    // draws them, as they are at each moment, with paintParts().  Without it every part shows its
    // first picture.
    // surf.own, when the caller gives one, records what each pixel shows, for the things that move
    // over the picture afterwards (motion.js): 0 for flat ground pieces, -(row + 1) for bare land,
    // and 1 + the place in the returned list for anything that stands up.
    if (surf.own) {
      surf.own.fill(0);
    }
    surf.dashes = surf.gaps && surf.own ? new Map() : null;
    // The ground of one tile of the view's grid, (u, v) on `diagonal`: land, water, the zone's wash
    // and the grid's lines.
    const ground = (u, v, diagonal) => {
      // screen y of this row at base height
      const rowY = this.originY + ((diagonal + 1) * tileHeight) / 2;
      const i0 = v * cornersAcross + u;
      const i1 = i0 + 1;
      const i2 = i0 + cornersAcross + 1;
      const i3 = i0 + cornersAcross;
      const h0 = heights[i0];
      const h1 = heights[i1];
      const h2 = heights[i2];
      const h3 = heights[i3];
      const xa = this.screenX(u, v);
      const xb = xa - tileWidth / 2;
      const xc = xa;
      // corners: (u,v) top, (u+1,v) left, (u+1,v+1) bottom, (u,v+1) right
      const xd = xa + tileWidth / 2;
      const yb = rowY;
      const ya = yb - tileHeight / 2;
      const yc = yb + tileHeight / 2; // at base height: middle, top, bottom
      const Ya = ya - (h0 - this.base) * heightStep;
      const Yb = yb - (h1 - this.base) * heightStep;
      const Yc = yc - (h2 - this.base) * heightStep;
      const Yd = yb - (h3 - this.base) * heightStep;
      if (
        Math.max(Ya, Yb, Yc, Yd) < y0 - 2 &&
        rowY -
          (Math.max(waterLevels[i0], waterLevels[i1], waterLevels[i2], waterLevels[i3]) -
            this.base) *
            heightStep +
          tileHeight <
          y0
      ) {
        return;
      }
      // below the picture, and so is any water over it
      if (
        Math.min(Ya, Yb, Yc, Yd) > y1 + 2 &&
        rowY -
          (Math.max(waterLevels[i0], waterLevels[i1], waterLevels[i2], waterLevels[i3]) -
            this.base) *
            heightStep -
          tileHeight >
          y1
      ) {
        return;
      }
      // which diagonal divides the tile; the water must use the same one as the land
      const acSplit = Math.abs(h0 - h2) <= Math.abs(h1 - h3);
      // The land's colour row counts from each corner's own water level, not from the sea: the
      // game's corner colour (SIMDIRT.DLL 0x1001309e) takes the row from the water layer less the
      // altitude layer at that corner (DirtBag +0x38 and +0x30, copied to its draw singleton at
      // 0x100167cb).  Dry corners carry the sea's level, so the two agree almost everywhere; they
      // differ by a river or lake that stands above the sea, whose banks then get their beach (in
      // Sacramento the river is one above the sea and its banks were drawn as grass).
      const g0 = sea + h0 - waterLevels[i0];
      const g1 = sea + h1 - waterLevels[i1];
      const g2 = sea + h2 - waterLevels[i2];
      const g3 = sea + h3 - waterLevels[i3];
      if (land) {
        if (acSplit) {
          surf.tri(
            0,
            xa,
            Ya,
            g0,
            light[i0],
            xb,
            Yb,
            g1,
            light[i1],
            xc,
            Yc,
            g2,
            light[i2],
            land,
            sea,
          );
          surf.tri(
            0,
            xa,
            Ya,
            g0,
            light[i0],
            xc,
            Yc,
            g2,
            light[i2],
            xd,
            Yd,
            g3,
            light[i3],
            land,
            sea,
          );
        } else {
          surf.tri(
            0,
            xa,
            Ya,
            g0,
            light[i0],
            xb,
            Yb,
            g1,
            light[i1],
            xd,
            Yd,
            g3,
            light[i3],
            land,
            sea,
          );
          surf.tri(
            0,
            xb,
            Yb,
            g1,
            light[i1],
            xc,
            Yc,
            g2,
            light[i2],
            xd,
            Yd,
            g3,
            light[i3],
            land,
            sea,
          );
        }
      }
      if (options.underground && land) {
        const colour = this.washColours[this.wash[v * N + u]];
        if (acSplit) {
          surf.tri(2, xa, Ya, 0, 0, xb, Yb, 0, 0, xc, Yc, 0, 0, UNDER_WASH, colour);
          surf.tri(2, xa, Ya, 0, 0, xc, Yc, 0, 0, xd, Yd, 0, 0, UNDER_WASH, colour);
        } else {
          surf.tri(2, xa, Ya, 0, 0, xb, Yb, 0, 0, xd, Yd, 0, 0, UNDER_WASH, colour);
          surf.tri(2, xb, Yb, 0, 0, xc, Yc, 0, 0, xd, Yd, 0, 0, UNDER_WASH, colour);
        }
      }
      const w0 = waterLevels[i0];
      const w1 = waterLevels[i1];
      const w2 = waterLevels[i2];
      const w3 = waterLevels[i3];
      // The game fills whole half-tiles with water.  A triangle is water when one of its
      // corners is under the water level or all three are level with it (so a tile with one or
      // two corners at the water's edge stays dry, as the saves show).  The water's surface
      // meets the land at each corner: a corner of a wet triangle that stands above the water
      // is drawn at the land's height, so the water joins the dry triangle beside it along
      // their shared edge with no gap.  (Drawn flat at the water's level instead, the bank
      // inside the wet triangle sticks out past it as a spike, and a lake whose dry corners
      // carry the sea's level in the water map, as in Craterville, drops away at its shore.)
      const e0 = h0 - w0 < WET;
      const e1 = h1 - w1 < WET;
      const e2 = h2 - w2 < WET;
      const e3 = h3 - w3 < WET;
      const u0 = h0 - w0 <= -WET;
      const u1 = h1 - w1 <= -WET;
      const u2 = h2 - w2 <= -WET;
      const u3 = h3 - w3 <= -WET;
      const tw = (ea, eb, ec, ua, ub, uc) => ua || ub || uc || (ea && eb && ec);
      const s1 = acSplit && tw(e0, e1, e2, u0, u1, u2);
      const s3 = acSplit && tw(e0, e2, e3, u0, u2, u3);
      const s0 = !acSplit && tw(e0, e1, e3, u0, u1, u3);
      const s2 = !acSplit && tw(e1, e2, e3, u1, u2, u3);
      const wet = water && (s0 || s1 || s2 || s3);
      if (wet) {
        const Wa = ya - (Math.max(h0, w0) - this.base) * heightStep;
        const Wb = yb - (Math.max(h1, w1) - this.base) * heightStep;
        const Wc = yc - (Math.max(h2, w2) - this.base) * heightStep;
        const Wd = yb - (Math.max(h3, w3) - this.base) * heightStep;
        const alpha = options.underground ? 0.35 : 1;
        const waterTable = this.waterTable;
        if (acSplit) {
          if (s1) {
            surf.tri(
              1,
              xa,
              Wa,
              w0 - h0,
              foul ? foul[i0] : 0,
              xb,
              Wb,
              w1 - h1,
              foul ? foul[i1] : 0,
              xc,
              Wc,
              w2 - h2,
              foul ? foul[i2] : 0,
              waterTable,
              alpha,
              foul && this.foulTable,
            );
          }
          if (s3) {
            surf.tri(
              1,
              xa,
              Wa,
              w0 - h0,
              foul ? foul[i0] : 0,
              xc,
              Wc,
              w2 - h2,
              foul ? foul[i2] : 0,
              xd,
              Wd,
              w3 - h3,
              foul ? foul[i3] : 0,
              waterTable,
              alpha,
              foul && this.foulTable,
            );
          }
        } else {
          if (s0) {
            surf.tri(
              1,
              xa,
              Wa,
              w0 - h0,
              foul ? foul[i0] : 0,
              xb,
              Wb,
              w1 - h1,
              foul ? foul[i1] : 0,
              xd,
              Wd,
              w3 - h3,
              foul ? foul[i3] : 0,
              waterTable,
              alpha,
              foul && this.foulTable,
            );
          }
          if (s2) {
            surf.tri(
              1,
              xb,
              Wb,
              w1 - h1,
              foul ? foul[i1] : 0,
              xc,
              Wc,
              w2 - h2,
              foul ? foul[i2] : 0,
              xd,
              Wd,
              w3 - h3,
              foul ? foul[i3] : 0,
              waterTable,
              alpha,
              foul && this.foulTable,
            );
          }
        }
      }
      const zt = this.zoneTagged ? this.zoneTagged[v * N + u] : 0;
      const zc = zt === 2 ? 'f' : zt === 1 ? 'c' + zones[v * N + u] : zones[v * N + u];
      const dataColour = this.dataWash && !options.underground ? this.dataWash[v * N + u] : 0;
      if (dataColour || (zc && options.zones && !options.underground && this.zoneColours[zc])) {
        // a data map's colour takes the place of the zone's (the game's City Layer Views); beyond
        // the game, a clean or farm zone has a colour of its own
        const colour = dataColour || this.zoneColours[zc];
        const Za = ya - (Math.max(h0, w0) - this.base) * heightStep;
        const Zb = yb - (Math.max(h1, w1) - this.base) * heightStep;
        const Zc = yc - (Math.max(h2, w2) - this.base) * heightStep;
        const Zd = yb - (Math.max(h3, w3) - this.base) * heightStep;
        surf.tri(2, xa, Za, 0, 0, xb, Zb, 0, 0, xc, Zc, 0, 0, null, colour);
        surf.tri(2, xa, Za, 0, 0, xc, Zc, 0, 0, xd, Zd, 0, 0, null, colour);
      }
      if (gridK) {
        // the tile grid: each tile draws its two far edges, on the water where there is water
        const Ga = ya - (Math.max(h0, w0) - this.base) * heightStep;
        const Gb = yb - (Math.max(h1, w1) - this.base) * heightStep;
        const Gd = yb - (Math.max(h3, w3) - this.base) * heightStep;
        surf.line(xa, Ga, xb, Gb, gridK);
        surf.line(xa, Ga, xd, Gd, gridK);
        if (u === N - 1 || v === N - 1) {
          const Gc = yc - (Math.max(h2, w2) - this.base) * heightStep;
          if (u === N - 1) {
            surf.line(xb, Gb, xc, Gc, gridK);
          }
          if (v === N - 1) {
            surf.line(xd, Gd, xc, Gc, gridK);
          }
        }
      }
    };
    // only the tiles of a row that can touch the surface horizontally: the range of v - u
    const lo = (x0 - this.originX) / (tileWidth / 2) - 2;
    const hi = (x1 - this.originX) / (tileWidth / 2) + 2;
    // the ground under the front of a building of several tiles is drawn with the building, not in
    // its own row (see Scene.item)
    const early = options.underground ? null : this.early;
    let next = 0;
    for (let diagonal = 0; diagonal <= 2 * N - 2; diagonal++) {
      surf.tag = -(diagonal + 1);
      const rowY = this.originY + ((diagonal + 1) * tileHeight) / 2;
      if (rowY - highestY - tileHeight <= y1 && rowY + tileHeight >= y0) {
        const ua = Math.max(0, diagonal - (N - 1), Math.ceil((diagonal - hi) / 2));
        const ub = Math.min(N - 1, diagonal, Math.floor((diagonal - lo) / 2));
        for (let u = ua; u <= ub; u++) {
          const v = diagonal - u;
          if (!early || !early[v * N + u]) {
            ground(u, v, diagonal);
          }
        }
      }
      // pipes and tunnels lie under the surface, so draw them over it at the end
      const upTo = options.underground ? (diagonal === 2 * N - 2 ? Infinity : -1) : diagonal;
      for (; next < items.length && items[next].row <= upTo; next++) {
        const item = items[next];
        if (item.early && early) {
          for (const [u, v] of item.early) {
            if (v - u >= lo && v - u <= hi) {
              ground(u, v, u + v);
            }
          }
        }
        if (
          item.cx < x0 - itemSide ||
          item.cx > x1 + itemSide ||
          item.cy < y0 - tileWidth ||
          item.cy > y1 + itemUp
        ) {
          continue;
        }
        const gaps = surf.gaps && item.bare;
        const sprite = this.assets.sprite(gaps ? item.bare : item.picture);
        if (!sprite) {
          continue;
        }
        const rect = this.rect(item, sprite);
        // in view by the whole picture, which is larger than the bare one where a part reaches
        // outside it
        const seen = gaps ? this.rect(item, this.assets.sprite(item.picture) || sprite) : rect;
        if (seen.x >= x1 || seen.y >= y1 || seen.x + seen.w <= x0 || seen.y + seen.h <= y0) {
          continue;
        }
        visible.push({ item, r: rect });
        surf.blit(sprite, rect.x, rect.y, item.scale, item.flat ? 0 : visible.length);
        // the gaps are left open for paintParts(), but count as the building's, so that a car
        // behind it does not show through one
        if (gaps && surf.own) {
          surf.dashes.set(visible.length, []);
          for (const part of item.parts) {
            const first = this.assets.sprite(part.rest);
            if (first) {
              surf.claim(
                first,
                rect.x + (sprite.ox + part.x) * item.scale,
                rect.y + (sprite.oy + part.y) * item.scale,
                item.scale,
                visible.length,
              );
            }
          }
        }
      }
    }
    if (options.edges && this.edgeLit) {
      this.edges(surf);
    }
    visible.dashes = surf.dashes;
    surf.dashes = null;
    return visible;
  },

  // The moving parts of the buildings in `visible` (what render() returned for a surface with
  // `gaps`) as they are at `now`, in seconds: a list for paintParts().  `states` is a WeakMap the
  // caller keeps, so that a part carries on where it was when the scene is built again; date is {
  // m, d }.  An entry the script names that is drawn at another scale than its building is passed
  // over (the Science Center has one run that goes two entries past its end, into the next zoom's).
  parts(visible, now, states, date = this.date, random = Math.random) {
    const out = [];
    const assets = this.assets;
    const later = visible.later || (visible.later = new Map());
    for (let i = 0; i < visible.length; i++) {
      const { item, r: bare } = visible[i];
      if (!item.parts) {
        continue;
      }
      const base = assets.sprite(item.bare);
      if (!base) {
        continue;
      }
      // whatever was drawn after this building and over it: drawn again over each part, so that it
      // still hides it.  Its place is the whole picture's, which is larger than the bare one where a
      // part reaches outside it.
      let after = later.get(i);
      if (!after) {
        after = [];
        const whole = assets.sprite(item.picture) || base;
        const rect = {
          x: bare.x - (whole.ox - base.ox) * item.scale,
          y: bare.y - (whole.oy - base.oy) * item.scale,
          w: whole.w * item.scale,
          h: whole.h * item.scale,
        };
        for (let j = i + 1; j < visible.length; j++) {
          const otherRect = visible[j].r;
          if (
            otherRect.x >= rect.x + rect.w ||
            otherRect.y >= rect.y + rect.h ||
            otherRect.x + otherRect.w <= rect.x ||
            otherRect.y + otherRect.h <= rect.y
          ) {
            continue;
          }
          const other = visible[j].item;
          const sprite = assets.sprite(other.bare || other.picture);
          if (sprite) {
            after.push({ sprite, x: otherRect.x, y: otherRect.y, s: other.scale });
          }
        }
        later.set(i, after);
      }
      const who = item.ref || item;
      let partStates = states.get(who);
      if (!partStates) {
        states.set(who, (partStates = new Map()));
      }
      for (const part of item.parts) {
        let state = partStates.get(part.script);
        if (!state) {
          partStates.set(part.script, (state = {}));
        }
        const entry = item.table.entries[runPart(part.script, state, now, date, random)];
        if (entry && (entry.flag === 2 ? 2 : 1) === item.scale) {
          state.pic = entry.sprite;
        }
        const sprite = assets.sprite(state.pic || part.rest);
        if (!sprite) {
          continue;
        }
        out.push({
          sprite,
          x: bare.x + (base.ox + part.x) * item.scale,
          y: bare.y + (base.oy + part.y) * item.scale,
          s: item.scale,
          at: i + 1,
          row: item.row,
          after,
          dashes: visible.dashes && visible.dashes.get(i + 1),
        });
      }
    }
    return out;
  },

  // the cut faces along the two front edges of the map: water above, earth below
  edges(surf) {
    const { N, heightStep, heights, waterLevels } = this;
    const cornersAcross = N + 1;
    for (let k = 0; k < N; k++) {
      for (const side of [0, 1]) {
        const ia = side ? N * cornersAcross + (N - k) : k * cornersAcross + N;
        // side 0: u = N (left face), side 1: v = N (right face)
        const ib = side ? N * cornersAcross + (N - k - 1) : (k + 1) * cornersAcross + N;
        const [ua, va, ub, vb] = side ? [N - k, N, N - k - 1, N] : [N, k, N, k + 1];
        const xa = this.screenX(ua, va);
        const xb = this.screenX(ub, vb);
        surf.skirt(
          xa,
          this.screenY(ua, va, heights[ia]),
          this.screenY(ua, va, Math.max(heights[ia], waterLevels[ia])),
          this.screenY(ua, va, 0) + 1,
          xb,
          this.screenY(ub, vb, heights[ib]),
          this.screenY(ub, vb, Math.max(heights[ib], waterLevels[ib])),
          this.screenY(ub, vb, 0) + 1,
          side ? this.edgeDark : this.edgeLit,
          heightStep,
          side ? this.rockDark : this.rockLit,
          BEDROCK * heightStep,
        );
      }
    }
  },
};
