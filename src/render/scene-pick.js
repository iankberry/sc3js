// Between the map and the picture of a Scene: where a tile is drawn, and which tile is under a
// point of the picture.
import { viewXY } from './rotation.js';

// Methods of Scene (see ./scene.js).
export const scenePicking = {
  // a point on the map (x, y in tiles, not whole; h its height) -> [scene x, scene y, u, v], u and
  // v being its place in view coordinates
  point(x, y, h) {
    const N = this.N;
    let u;
    let v;
    switch (this.rot) {
      case 0:
        u = x;
        v = y;
        break;
      case 1:
        u = y;
        v = N - x;
        break;
      case 2:
        u = N - x;
        v = N - y;
        break;
      default:
        u = N - y;
        v = x;
    }
    return [this.screenX(u, v), this.screenY(u, v, h), u, v];
  },

  // map tile -> scene pixel (ground level) and back
  tileToScreen(x, y) {
    const [u, v] = viewXY(this.N, this.rot, x, y, false);
    const h = this.heightAt(
      Math.max(0, Math.min(this.N, Math.round(u))),
      Math.max(0, Math.min(this.N, Math.round(v))),
    );
    return [this.screenX(u + 0.5, v + 0.5), this.screenY(u + 0.5, v + 0.5, h)];
  },

  // The map position under a point of the picture, taking the land's height into account.
  screenToTile(px, py) {
    let h = this.sea;
    let u = 0;
    let v = 0;
    for (let k = 0; k < 4; k++) {
      const d = -(px - this.originX) / (this.tileWidth / 2);
      const s = (py - this.originY + (h - this.base) * this.heightStep) / (this.tileHeight / 2);
      u = (s + d) / 2;
      v = (s - d) / 2;
      h = this.heightAt(
        Math.max(0, Math.min(this.N, Math.round(u))),
        Math.max(0, Math.min(this.N, Math.round(v))),
      );
    }
    const last = this.N - 1;
    u -= 0.5;
    v -= 0.5;
    switch (this.rot) {
      case 0:
        return [u, v];
      case 1:
        return [last - v, u];
      case 2:
        return [last - u, last - v];
      default:
        return [v, last - u];
    }
  },

  // the four screen corners of a map tile, lying on the ground or on the water over it; with
  // onDeck, on the roadway of the highway or the tunnel's mouth that stands on the tile
  tileQuad(x, y, onDeck = false) {
    const [u, v] = viewXY(this.N, this.rot, x, y, false);
    const cornersAcross = this.N + 1;
    const k = y * this.N + x;
    const up = onDeck ? (this.build() && this.decks.get(k)) || 0 : 0;
    const level = onDeck ? this.levels.get(k) : undefined;
    const quad = [];
    for (const [du, view] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const i = (v + view) * cornersAcross + u + du;
      quad.push([
        this.screenX(u + du, v + view),
        this.screenY(
          u + du,
          v + view,
          level === undefined ? Math.max(this.heights[i], this.waterLevels[i]) + up : level,
        ),
      ]);
    }
    return quad;
  },

  // the map tile drawn under a scene pixel, as [x, y], or null off the map.  Where hills overlap
  // the nearest one wins.
  pickTile(px, py) {
    const N = this.N;
    const cornersAcross = N + 1;
    const last = N - 1;
    const top = (u, v) => {
      const i =
        Math.max(0, Math.min(N, Math.round(v))) * cornersAcross +
        Math.max(0, Math.min(N, Math.round(u)));
      return Math.max(this.heights[i], this.waterLevels[i]);
    };
    let h = this.sea;
    let u = 0;
    let v = 0;
    for (let k = 0; k < 6; k++) {
      const d = -(px - this.originX) / (this.tileWidth / 2);
      const s = (py - this.originY + (h - this.base) * this.heightStep) / (this.tileHeight / 2);
      u = (s + d) / 2;
      v = (s - d) / 2;
      h = top(u, v);
    }
    const unview = (a, b) => {
      switch (this.rot) {
        case 0:
          return [a, b];
        case 1:
          return [last - b, a];
        case 2:
          return [last - a, last - b];
        default:
          return [b, last - a];
      }
    };
    const u0 = Math.floor(u);
    const v0 = Math.floor(v);
    let best = null;
    let row = -1;
    for (let dv = -5; dv <= 5; dv++) {
      for (let du = -5; du <= 5; du++) {
        const a = u0 + du;
        const b = v0 + dv;
        if (a < 0 || b < 0 || a >= N || b >= N || a + b <= row) {
          continue;
        }
        const tile = unview(a, b);
        const quad = this.tileQuad(tile[0], tile[1]);
        let inside = false;
        for (let i = 0, j = 3; i < 4; j = i++) {
          if (
            quad[i][1] > py !== quad[j][1] > py &&
            px <
              quad[i][0] +
                ((py - quad[i][1]) * (quad[j][0] - quad[i][0])) / (quad[j][1] - quad[i][1])
          ) {
            inside = !inside;
          }
        }
        if (inside) {
          best = tile;
          row = a + b;
        }
      }
    }
    return best;
  },

  // The zone code of the map tile nearest a (fractional) map position, 0 off the map.
  zoneAtTile(x, y) {
    x = Math.floor(x + 0.5);
    y = Math.floor(y + 0.5);
    if (x < 0 || y < 0 || x >= this.N || y >= this.N) {
      return 0;
    }
    const [u, v] = viewXY(this.N, this.rot, x, y, false);
    return this.zones[v * this.N + u];
  },
};
