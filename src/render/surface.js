// The software drawing surface: w x h pixels whose top-left is scene pixel (ox, oy), with the
// triangle, line and sprite drawing the renderer needs.
import { BACKDROP, EDGE_ROWS, NOISE, pack } from './look.js';

// A rectangle of 32-bit pixels and the few drawing operations the scene needs.
export class Surface {
  // w x h pixels whose top left is at (ox, oy) of the scene's picture; `buffer` lets a caller
  // supply the pixels.
  constructor(w, h, ox = 0, oy = 0, buffer = null) {
    w = Math.round(w);
    h = Math.round(h);
    ox = Math.round(ox);
    // pixel addresses must be whole numbers; a fractional origin makes every write miss
    oy = Math.round(oy);
    this.w = w;
    this.h = h;
    this.ox = ox;
    this.oy = oy;
    this.px = buffer
      ? new Uint32Array(buffer.buffer, buffer.byteOffset, w * h)
      : new Uint32Array(w * h);
    this.px.fill(pack(...BACKDROP));
    this.dash = 2;
    this.sand = 0;
    this.own = null;
    this.tag = 0;
  }
  // triangle with two values (p, q) interpolated across it.
  // mode 0 land: p = height, q = light, tab = 32 x 512 colours, arg = sea level mode 1 water: p =
  // depth, tab = 3 x 256 colours (a dash's shade picked at random, then by depth), arg = opacity
  // scale, q = how far towards `foul` (the same colours for polluted water, 0 to 1) mode 2: flat
  // tint, arg = colour, tab = how strong of 256 (232 if not given)
  tri(mode, ax, ay, ap, aq, bx, by, bp, bq, cx, cy, cp, cq, table, arg, foul = null) {
    const den = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (den > -1e-6 && den < 1e-6) {
      return;
    }
    const dpx = ((bp - ap) * (cy - ay) - (cp - ap) * (by - ay)) / den;
    const dpy = ((cp - ap) * (bx - ax) - (bp - ap) * (cx - ax)) / den;
    const dqx = ((bq - aq) * (cy - ay) - (cq - aq) * (by - ay)) / den;
    const dqy = ((cq - aq) * (bx - ax) - (bq - aq) * (cx - ax)) / den;
    const px = this.px;
    const width = this.w;
    const ox = this.ox;
    const oy = this.oy;
    let ys = Math.ceil(Math.min(ay, by, cy) - 0.5);
    let ye = Math.ceil(Math.max(ay, by, cy) - 0.5) - 1;
    if (ys < oy) {
      ys = oy;
    }
    if (ye > oy + this.h - 1) {
      ye = oy + this.h - 1;
    }
    for (let y = ys; y <= ye; y++) {
      const yc = y + 0.5;
      let xl = Infinity;
      let xr = -Infinity;
      let x;
      if (ay <= yc !== by <= yc) {
        x = ax + ((yc - ay) * (bx - ax)) / (by - ay);
        if (x < xl) {
          xl = x;
        }
        if (x > xr) {
          xr = x;
        }
      }
      if (by <= yc !== cy <= yc) {
        x = bx + ((yc - by) * (cx - bx)) / (cy - by);
        if (x < xl) {
          xl = x;
        }
        if (x > xr) {
          xr = x;
        }
      }
      if (cy <= yc !== ay <= yc) {
        x = cx + ((yc - cy) * (ax - cx)) / (ay - cy);
        if (x < xl) {
          xl = x;
        }
        if (x > xr) {
          xr = x;
        }
      }
      let xs = Math.ceil(xl - 0.5);
      let xe = Math.ceil(xr - 0.5) - 1;
      if (xs < ox) {
        xs = ox;
      }
      if (xe > ox + width - 1) {
        xe = ox + width - 1;
      }
      if (xs > xe) {
        continue;
      }
      let p = ap + dpx * (xs + 0.5 - ax) + dpy * (yc - ay);
      let q = aq + dqx * (xs + 0.5 - ax) + dqy * (yc - ay);
      let at = (y - oy) * width + xs - ox;
      const ny = (y & 63) << 6;
      const sand = this.sand;
      if (mode === 0) {
        if (this.own) {
          this.own.fill(this.tag, at, at + xe - xs + 1);
        }
        for (let xx = xs; xx <= xe; xx++, at++, p += dpx, q += dqx) {
          // The table has a row for each unit of height: 255 at the level of the sea, lower rows
          // above it, higher ones under it.  Level ground at a whole height is one row's colour; on
          // a slope the colour passes evenly from one row to the next, which is what makes the
          // game's beach (the sand of row 255 fading into the grass of row 254 over one triangle)
          // and the soft edge between low and high ground.  The sand is also brighter than the
          // grass beside it: this.sand columns at the water's level, none from one unit up.
          const n2 = NOISE[(ny + xx * 7 + 911) & 4095];
          let rf = 255 - (p - arg);
          if (rf < 0) {
            rf = 0;
          } else if (rf > 511) {
            rf = 511;
          }
          let col =
            (q + (rf > 254 ? sand * (rf < 255 ? rf - 254 : 1) : 0) + (n2 - 128) * 0.012) | 0;
          if (col < 0) {
            col = 0;
          } else if (col > 31) {
            col = 31;
          }
          const row = rf | 0;
          const f = rf - row;
          if (f < 0.03 || row >= 511) {
            px[at] = table[(row << 5) | col];
            continue;
          }
          if (f > 0.97) {
            px[at] = table[((row + 1) << 5) | col];
            continue;
          }
          const a = table[(row << 5) | col];
          const b = table[((row + 1) << 5) | col];
          const g = 1 - f;
          px[at] =
            (0xff000000 |
              ((((a >>> 16) & 255) * g + ((b >>> 16) & 255) * f + 0.5) << 16) |
              ((((a >>> 8) & 255) * g + ((b >>> 8) & 255) * f + 0.5) << 8) |
              ((a & 255) * g + (b & 255) * f + 0.5)) >>>
            0;
        }
      } else if (mode === 1) {
        const sh = this.dash;
        const a = (236 * arg) | 0;
        const ia = 255 - a;
        const fouled = foul && (aq > 0 || bq > 0 || cq > 0);
        for (let xx = xs; xx <= xe; xx++, at++, p += dpx, q += dqx) {
          const n = NOISE[ny | ((xx >> sh) & 63)];
          const dp = p <= 0 ? 0 : p >= 255 ? 255 : (p + 0.5) | 0;
          const k = (n < 56 ? 0 : n < 190 ? 256 : 512) + dp;
          let s = table[k];
          if (fouled && q > 0.004) {
            const f = q >= 1 ? 256 : (q * 256) | 0;
            const c = 256 - f;
            const o = foul[k];
            s =
              (0xff000000 |
                (((((s >>> 16) & 255) * c + ((o >>> 16) & 255) * f) >> 8) << 16) |
                (((((s >>> 8) & 255) * c + ((o >>> 8) & 255) * f) >> 8) << 8) |
                (((s & 255) * c + (o & 255) * f) >> 8)) >>>
              0;
          }
          // opaque from above; see-through in the underground view
          if (arg >= 1) {
            px[at] = s;
            continue;
          }
          const d = px[at];
          px[at] =
            (0xff000000 |
              (((((s >>> 16) & 255) * a + ((d >>> 16) & 255) * ia) >> 8) << 16) |
              (((((s >>> 8) & 255) * a + ((d >>> 8) & 255) * ia) >> 8) << 8) |
              (((s & 255) * a + (d & 255) * ia) >> 8)) >>>
            0;
        }
      } else {
        const s = arg;
        const a = table || 232;
        // zones are all but solid colour; the underground wash says how strong it is
        const ia = 255 - a;
        for (let xx = xs; xx <= xe; xx++, at++) {
          const d = px[at];
          px[at] =
            (0xff000000 |
              (((((s >>> 16) & 255) * a + ((d >>> 16) & 255) * ia) >> 8) << 16) |
              (((((s >>> 8) & 255) * a + ((d >>> 8) & 255) * ia) >> 8) << 8) |
              (((s & 255) * a + (d & 255) * ia) >> 8)) >>>
            0;
        }
      }
    }
  }
  // a one-pixel line that darkens what is under it to k/256 of its brightness
  line(x0, y0, x1, y1, k) {
    const px = this.px;
    const width = this.w;
    const height = this.h;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const dx = (x1 - x0) / n;
    const dy = (y1 - y0) / n;
    let last = -1;
    for (let i = 0; i <= n; i++) {
      const x = Math.floor(x0 + dx * i) - this.ox;
      const y = Math.floor(y0 + dy * i) - this.oy;
      if (x < 0 || y < 0 || x >= width || y >= height) {
        continue;
      }
      const at = y * width + x;
      if (at === last) {
        continue;
      }
      last = at;
      const d = px[at];
      // a grid line over a building with moving parts: see paintParts
      if (this.dashes) {
        const t = this.own[at];
        if (this.dashes.has(t)) {
          this.dashes.get(t).push(x + this.ox, y + this.oy, k);
        }
      }
      px[at] =
        (0xff000000 |
          (((((d >>> 16) & 255) * k) >> 8) << 16) |
          (((((d >>> 8) & 255) * k) >> 8) << 8) |
          (((d & 255) * k) >> 8)) >>>
        0;
    }
  }
  // vertical cut face between two edge corners: yl = land top, yw = water top (<= yl), yb = bottom
  skirt(xa, yla, ywa, yba, xb, ylb, ywb, ybb, table, heightStep, rock, rockH) {
    if (xa > xb) {
      [xa, xb, yla, ylb, ywa, ywb, yba, ybb] = [xb, xa, ylb, yla, ywb, ywa, ybb, yba];
    }
    const px = this.px;
    const width = this.w;
    const ox = this.ox;
    const oy = this.oy;
    let xs = Math.ceil(xa - 0.5);
    let xe = Math.ceil(xb - 0.5) - 1;
    if (xs < ox) {
      xs = ox;
    }
    if (xe > ox + width - 1) {
      xe = ox + width - 1;
    }
    for (let x = xs; x <= xe; x++) {
      const t = (x + 0.5 - xa) / (xb - xa);
      const yl = yla + (ylb - yla) * t;
      const yw = ywa + (ywb - ywa) * t;
      const yb = yba + (ybb - yba) * t;
      let y = Math.ceil(yw - 0.5);
      const ye = Math.min(oy + this.h - 1, Math.ceil(yb - 0.5) - 1);
      if (y < oy) {
        y = oy;
      }
      for (; y <= ye; y++) {
        const n = NOISE[((y & 63) << 6) | (x & 63)];
        let row;
        if (y + 0.5 < yl) {
          row = (((y + 0.5 - yw) / heightStep) * EDGE_ROWS) | 0;
          if (row > 255) {
            row = 255;
          }
        } else {
          row = 256 + ((((y + 0.5 - yl) / heightStep) * EDGE_ROWS + (n - 128) * 0.01) | 0);
          if (row > 511) {
            row = 511;
          }
          if (row < 256) {
            row = 256;
          }
        }
        const at = (y - oy) * width + x - ox;
        // the cut face over a building with moving parts
        if (this.dashes) {
          const t = this.own[at];
          if (this.dashes.has(t)) {
            this.dashes.get(t).push(x, y, -1);
          }
        }
        px[at] = (rock && y + 0.5 > yb - rockH && y + 0.5 >= yl ? rock : table)[row];
      }
    }
  }
  // mark the pixels a picture would cover as `tag`'s in the record of what each pixel shows,
  // without drawing it
  claim(sprite, x, y, scale, tag) {
    const width = this.w;
    const height = this.h;
    const src = sprite.px;
    const spriteWidth = sprite.w;
    const own = this.own;
    x -= this.ox;
    y -= this.oy;
    for (let r = 0; r < sprite.h * scale; r++) {
      const yy = y + r;
      if (yy < 0 || yy >= height) {
        continue;
      }
      for (let c = 0; c < spriteWidth * scale; c++) {
        const xx = x + c;
        if (
          xx >= 0 &&
          xx < width &&
          src[((r / scale) | 0) * spriteWidth + ((c / scale) | 0)] >>> 24
        ) {
          own[yy * width + xx] = tag;
        }
      }
    }
  }
  // Draws a sprite with its top left at scene pixel (x, y), blending its soft edges. `tag` is
  // recorded in `own` for each pixel drawn.
  blit(sprite, x, y, scale = 1, tag = 0) {
    const px = this.px;
    const width = this.w;
    const height = this.h;
    const src = sprite.px;
    const spriteWidth = sprite.w;
    const spriteHeight = sprite.h;
    const own = this.own;
    x -= this.ox;
    y -= this.oy;
    if (scale === 1 && !sprite.alpha) {
      let r0 = 0;
      let r1 = spriteHeight;
      let c0 = 0;
      let c1 = spriteWidth;
      if (y < 0) {
        r0 = -y;
      }
      if (y + spriteHeight > height) {
        r1 = height - y;
      }
      if (x < 0) {
        c0 = -x;
      }
      if (x + spriteWidth > width) {
        c1 = width - x;
      }
      if (own) {
        for (let r = r0; r < r1; r++) {
          let so = r * spriteWidth + c0;
          let at = (y + r) * width + x + c0;
          for (let c = c0; c < c1; c++, so++, at++) {
            const pixel = src[so];
            if (pixel) {
              px[at] = pixel;
              own[at] = tag;
            }
          }
        }
      } else {
        for (let r = r0; r < r1; r++) {
          let so = r * spriteWidth + c0;
          let at = (y + r) * width + x + c0;
          for (let c = c0; c < c1; c++, so++, at++) {
            const pixel = src[so];
            if (pixel) {
              px[at] = pixel;
            }
          }
        }
      }
      return;
    }
    for (let r = 0; r < spriteHeight * scale; r++) {
      const yy = y + r;
      if (yy < 0 || yy >= height) {
        continue;
      }
      for (let c = 0; c < spriteWidth * scale; c++) {
        const xx = x + c;
        if (xx < 0 || xx >= width) {
          continue;
        }
        const pixel = src[((r / scale) | 0) * spriteWidth + ((c / scale) | 0)];
        const alpha = pixel >>> 24;
        if (!alpha) {
          continue;
        }
        const at = yy * width + xx;
        if (own && alpha > 127) {
          own[at] = tag;
        }
        if (alpha === 255) {
          px[at] = pixel;
        } else {
          const under = px[at];
          const inverse = 255 - alpha;
          px[at] =
            (0xff000000 |
              (((((pixel >>> 16) & 255) * alpha + ((under >>> 16) & 255) * inverse) >> 8) << 16) |
              (((((pixel >>> 8) & 255) * alpha + ((under >>> 8) & 255) * inverse) >> 8) << 8) |
              (((pixel & 255) * alpha + (under & 255) * inverse) >> 8)) >>>
            0;
        }
      }
    }
  }
}
