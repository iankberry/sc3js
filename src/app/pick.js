// What of the city is under a point of the canvas.  Shared by every page: a page turns its own
// pointer position into the canvas's pixels first.
import { state } from './state.js';

// The map tile under a point of the canvas, or null.
export const tileUnder = (px, py) =>
  state.scene ? state.scene.pickTile(px + state.cam.x, py + state.cam.y) : null;

// The building, the trees or the piece of highway whose picture is under a point of the canvas:
// the topmost one drawn there with a pixel that is not clear, so that a click on a tower's upper
// floors asks about the tower and not about the land behind it, and one on a highway's roadway
// about the highway and not the ground a tile behind.
export function pictureUnder(canvasX, canvasY) {
  const px = canvasX + state.cam.x;
  const py = canvasY + state.cam.y;
  for (let i = state.visible.length - 1; i >= 0; i--) {
    const { item, r: rect } = state.visible[i];
    if (
      (!item.ref && !item.at && !item.tile) ||
      px < rect.x ||
      py < rect.y ||
      px >= rect.x + rect.w ||
      py >= rect.y + rect.h
    ) {
      continue;
    }
    const sprite = state.assets.sprite(item.picture);
    if (!sprite) {
      continue;
    }
    const sx = Math.min(sprite.w - 1, Math.floor(((px - rect.x) * sprite.w) / rect.w));
    const sy = Math.min(sprite.h - 1, Math.floor(((py - rect.y) * sprite.h) / rect.h));
    if (sprite.px[sy * sprite.w + sx] >>> 24) {
      return item;
    }
  }
  return null;
}

// The tile the Query tool would ask about at a point of the canvas: a tile of the building, the
// trees or the highway drawn there, or the tile itself.  The picture found is kept in state.qb.
export function queryTileUnder(canvasX, canvasY) {
  const item = state.scene ? pictureUnder(canvasX, canvasY) : null;
  state.qb = item;
  return item
    ? item.ref
      ? [item.ref.x, item.ref.y]
      : item.at || item.tile
    : tileUnder(canvasX, canvasY);
}

// The swarm of locusts whose picture is under a point of the canvas, the nearest to its middle
// when two are there, or null.  A swarm flies high over the ground, so the tile under the pointer
// is not where it is: a crop duster sent with a click on its picture goes after it.
export function swarmUnder(canvasX, canvasY) {
  const sim = state.sim;
  if (!sim || !sim.swarmsOut) {
    return null;
  }
  const sx = canvasX + state.cam.x;
  const sy = canvasY + state.cam.y;
  let best = null;
  let bestD = Infinity;
  for (const swarm of sim.swarmsOut()) {
    const r = swarm.drawn;
    if (!r || swarm.stage === 'fade' || sx < r.left || sy < r.top) {
      continue;
    }
    if (sx >= r.left + r.w || sy >= r.top + r.h) {
      continue;
    }
    const d = (sx - r.left - r.w / 2) ** 2 + (sy - r.top - r.h / 2) ** 2;
    if (d < bestD) {
      bestD = d;
      best = swarm;
    }
  }
  return best;
}
