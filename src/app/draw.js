// Drawing a frame: the finished picture of the city, what moves over it, and the preview of what
// the tool in hand would do.  Shared by every page; a page draws what is its own over the result
// (page.drawOver).
import { paintMovers } from '../motion/paint.js';
import { paintParts } from '../render/moving-parts.js';
import { Surface } from '../render/surface.js';
import { runClock } from './clock.js';
import { anim, cache, canvas, ctx, page, state } from './state.js';

// ----- drawing -----
// The scene is drawn in software into a buffer a little larger than the window; small moves just
// slide that buffer.
// What moves is drawn over a copy of the window's part of that buffer, thirty times a second: the
// moving parts of buildings (render/moving-parts.js) and cars, people, smoke and the no-power bolts
// (motion/) go on in real time whatever the clock is doing, as they do in the game.  In the
// underground view what moves is the subway's trains, where its tubes have windows.
export function draw(now) {
  requestAnimationFrame(draw);
  now = now || 0;
  runClock(now);
  const [w, h] = page.canvasSize();
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    state.dirty = true;
  }
  const moving = state.moving && !!state.motion;
  if (moving) {
    // the cars are kept to the part of the city that is looked at, as the game's are
    if (state.scene && w && h) {
      state.motion.lookAt(state.scene, state.cam.x, state.cam.y, state.cam.x + w, state.cam.y + h);
    }
    state.motion.tick((now - anim.last) / 1000);
    if (now - anim.drawn >= 33) {
      state.dirty = true;
    }
  }
  anim.last = now;
  if (!state.dirty || !state.scene || !w || !h) {
    return;
  }
  state.dirty = false;
  const cam = state.cam;
  const M = 192;
  cam.x = Math.round(cam.x);
  cam.y = Math.round(cam.y); // the buffer is addressed by whole scene pixels
  const ok =
    cache.img &&
    cache.scene === state.scene &&
    (!moving || cache.own) &&
    cache.gaps === moving &&
    cam.x >= cache.x &&
    cam.y >= cache.y &&
    cam.x + w <= cache.x + cache.w &&
    cam.y + h <= cache.y + cache.h;
  if (!ok) {
    cache.w = w + 2 * M;
    cache.h = h + 2 * M;
    cache.x = cam.x - M;
    cache.y = cam.y - M;
    cache.scene = state.scene;
    cache.gaps = moving; // while things move the buffer has gaps where buildings' moving parts go
    if (!cache.img || cache.img.width !== cache.w || cache.img.height !== cache.h) {
      cache.img = ctx.createImageData(cache.w, cache.h);
      cache.px = new Uint32Array(cache.img.data.buffer);
      cache.own = null;
    }
    const started = performance.now();
    const surf = new Surface(cache.w, cache.h, cache.x, cache.y, cache.img.data);
    // what each pixel shows, so that buildings hide the cars behind them
    if (moving) {
      surf.own = cache.own || (cache.own = new Int32Array(cache.w * cache.h));
      surf.gaps = true;
    } else {
      cache.own = null;
    }
    state.visible = state.scene.render(surf);
    state.renderMs = performance.now() - started;
  }
  if (moving) {
    if (!anim.img || anim.img.width !== w || anim.img.height !== h) {
      anim.img = ctx.createImageData(w, h);
      anim.px = new Uint32Array(anim.img.data.buffer);
    }
    const ox = cam.x - cache.x;
    const oy = cam.y - cache.y;
    for (let y = 0; y < h; y++) {
      const o = (oy + y) * cache.w + ox;
      anim.px.set(cache.px.subarray(o, o + w), y * w);
    }
    // signs, sails and fountains, under the cars and the smoke
    paintParts(
      anim.px,
      w,
      h,
      cam.x,
      cam.y,
      cache.own,
      cache.w,
      cache.h,
      cache.x,
      cache.y,
      state.scene.parts(
        state.visible,
        anim.partsStill ? 0 : state.motion.time,
        anim.partsStill ? anim.stillParts : anim.parts,
        state.sim ? state.sim.date : undefined,
      ),
    );
    anim.shown = paintMovers(
      anim.px,
      w,
      h,
      cam.x,
      cam.y,
      cache.own,
      cache.w,
      cache.h,
      cache.x,
      cache.y,
      state.visible,
      state.motion.movers(state.scene, cam.x, cam.y, cam.x + w, cam.y + h),
    );
    ctx.putImageData(anim.img, 0, 0);
    anim.drawn = now;
  } else {
    ctx.putImageData(cache.img, cache.x - cam.x, cache.y - cam.y);
  }
  if (state.preview && state.tool !== 'look') {
    drawPreview(cam);
  }
  page.drawOver();
}

// a piece of game artwork as a small canvas, for drawing over the scene and in the building list
const spriteCanvases = new Map();

// A sprite as a canvas the browser can draw, kept by name.
export function spriteCanvas(name, sprite) {
  let made = spriteCanvases.get(name);
  if (made) {
    return made;
  }
  made = document.createElement('canvas');
  made.width = sprite.w;
  made.height = sprite.h;
  made
    .getContext('2d')
    .putImageData(
      new ImageData(
        new Uint8ClampedArray(sprite.px.buffer, sprite.px.byteOffset, sprite.w * sprite.h * 4),
        sprite.w,
        sprite.h,
      ),
      0,
      0,
    );
  spriteCanvases.set(name, made);
  return made;
}

// The Query tool's mark on a building or on trees.  The game tints the whole picture teal and lets
// it show through (the longplay, part 5 at 4:45 and 10:15); it does not colour the tiles under it.
// The picture is drawn again with the tint on it, and then whatever the scene drew after it and
// over it is drawn again too, so that a building in front still hides it.
const tintCanvases = new Map();

// The same sprite washed with the colour that marks what the pointer is over.  A sprite with no name
// (a moving part's picture) is kept by itself.
const tintParts = new WeakMap();

function tintCanvas(name, sprite) {
  let made = name ? tintCanvases.get(name) : tintParts.get(sprite);
  if (made) {
    return made;
  }
  made = document.createElement('canvas');
  made.width = sprite.w;
  made.height = sprite.h;
  const x = made.getContext('2d');
  if (name) {
    x.drawImage(spriteCanvas(name, sprite), 0, 0);
  } else {
    x.putImageData(
      new ImageData(
        new Uint8ClampedArray(sprite.px.buffer, sprite.px.byteOffset, sprite.w * sprite.h * 4),
        sprite.w,
        sprite.h,
      ),
      0,
      0,
    );
  }
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = 'rgba(28, 150, 178, 0.6)';
  x.fillRect(0, 0, sprite.w, sprite.h);
  if (name) {
    tintCanvases.set(name, made);
  } else {
    tintParts.set(sprite, made);
  }
  return made;
}

// A marked building with moving parts while things move: its picture with the gaps, tinted, and
// each part as it shows now, tinted too, so that the parts go on moving under the Query pointer.
// Returns the rectangles drawn.
function tintMoving(one, cam) {
  const { item, r: rect } = one;
  const sprite = state.assets.sprite(item.bare);
  ctx.drawImage(tintCanvas(item.bare, sprite), rect.x - cam.x, rect.y - cam.y, rect.w, rect.h);
  const parts = state.scene.parts(
    [one],
    anim.partsStill ? 0 : state.motion.time,
    anim.partsStill ? anim.stillParts : anim.parts,
    state.sim ? state.sim.date : undefined,
  );
  const out = [rect];
  for (const { sprite: pic, x, y, s } of parts) {
    ctx.drawImage(tintCanvas(null, pic), x - cam.x, y - cam.y, pic.w * s, pic.h * s);
    out.push({ x, y, w: pic.w * s, h: pic.h * s });
  }
  return out;
}

// Where a visible thing's whole picture lies: its rectangle, or while things move, for a building
// drawn with gaps for its parts, the larger one of the picture with its parts set in.
function wholeRect(one) {
  const { item, r: rect } = one;
  if (!cache.gaps || !item.parts || !item.bare) {
    return rect;
  }
  const bare = state.assets.sprite(item.bare);
  const whole = state.assets.sprite(item.picture) || bare;
  return {
    x: rect.x - (whole.ox - bare.ox) * item.scale,
    y: rect.y - (whole.oy - bare.oy) * item.scale,
    w: whole.w * item.scale,
    h: whole.h * item.scale,
  };
}

// Draws the tinted pictures of the visible things isIt() picks (one for Query, every building and
// tree under the bulldozer), each with whatever stands in front of it drawn over it again.
// Returns false when none is in view.
function tintPictures(isIt, cam) {
  const visible = state.visible;
  const marked = new Set();
  let first = -1;
  visible.forEach((one, i) => {
    if (isIt(one) && state.assets.sprite(one.item.picture)) {
      marked.add(i);
      first = first < 0 ? i : first;
    }
  });
  if (first < 0) {
    return false;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  // only where a tinted picture is drawn does anything change
  ctx.beginPath();
  for (const i of marked) {
    const rect = wholeRect(visible[i]);
    ctx.rect(rect.x - cam.x, rect.y - cam.y, rect.w, rect.h);
  }
  ctx.clip();
  // the tinted pictures drawn so far: what the scene drew after one and over it is drawn again
  const tinted = [];
  for (let j = first; j < visible.length; j++) {
    const { item, r: rect } = visible[j];
    const sprite = state.assets.sprite(item.picture);
    if (!sprite) {
      continue;
    }
    if (marked.has(j) && cache.gaps && item.parts && item.bare) {
      tinted.push(...tintMoving(visible[j], cam));
      continue;
    } else if (marked.has(j)) {
      tinted.push(rect);
    } else if (
      // what lies flat on the ground hides nothing, and keeps the tint its tile was given
      item.flat ||
      !tinted.some(
        (other) =>
          rect.x < other.x + other.w &&
          rect.y < other.y + other.h &&
          rect.x + rect.w > other.x &&
          rect.y + rect.h > other.y,
      )
    ) {
      continue;
    }
    ctx.drawImage(
      marked.has(j) ? tintCanvas(item.picture, sprite) : spriteCanvas(item.picture, sprite),
      rect.x - cam.x,
      rect.y - cam.y,
      rect.w,
      rect.h,
    );
  }
  ctx.restore();
  return true;
}

// what the tool in hand would do: tinted tiles, with the new pieces drawn faintly over them
function drawPreview(cam) {
  const preview = state.preview;
  const scene = state.scene;
  if (preview.mark && tintPictures(preview.mark, cam)) {
    return;
  }
  // a line that reshapes the ground is shown on the ground it will lie on (Scene.onLand)
  scene.onLand(preview.land, () => drawPreviewOn(preview, scene, cam));
}

// drawPreview() with the ground as the tool would leave it
function drawPreviewOn(preview, scene, cam) {
  const N = scene.N;
  // the tinted tiles; with `only`, those of them a set of tiles holds
  const tint = (only) => {
    for (const fill of preview.fills) {
      const tiles = only ? fill.tiles.filter(([x, y]) => only.has(y * N + x)) : fill.tiles;
      if (!tiles.length) {
        continue;
      }
      ctx.fillStyle = fill.fill;
      ctx.strokeStyle = fill.line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const [x, y] of tiles) {
        const q = scene.tileQuad(x, y, fill.deck);
        ctx.moveTo(q[0][0] - cam.x, q[0][1] - cam.y);
        for (let i = 1; i < 4; i++) {
          ctx.lineTo(q[i][0] - cam.x, q[i][1] - cam.y);
        }
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    }
  };
  tint(null);
  // the bulldozer's buildings and trees: their pictures tinted over the tinted tiles
  if (preview.marks) {
    tintPictures(preview.marks, cam);
  }
  if (!preview.ghosts.length) {
    return;
  }
  // The new pieces go where the scene would draw them: after what is behind them and before what
  // stands in front, which is drawn again over them (a building, trees, the highway they join).
  // Otherwise a piece of highway, whose picture is a block with its walls, would show its end wall
  // through the highway it carries on from.
  const list = [];
  const taken = new Set();
  for (const g of preview.ghosts) {
    const item = scene.item(g.typ, g.id, g.x, g.y, g.w, g.d, g.rot, 0, g.z, undefined, g.below);
    const sprite = item && state.assets.sprite(item.picture);
    if (sprite) {
      list.push({ item, sprite, r: scene.rect(item, sprite), ghost: true });
    }
    for (let j = 0; j < g.d; j++) {
      for (let i = 0; i < g.w; i++) {
        taken.add((g.y + j) * N + g.x + i);
      }
    }
  }
  const ghosts = list.slice();
  const again = new Set();
  // what stands on a new piece's own tile makes way for it
  const makesWay = (item) => {
    const b = item.ref;
    const at = b ? [b.x, b.y] : item.at || item.tile;
    if (!at) {
      return false;
    }
    for (let j = 0; j < ((b && b.d) || 1); j++) {
      for (let i = 0; i < ((b && b.w) || 1); i++) {
        if (taken.has((at[1] + j) * N + at[0] + i)) {
          return true;
        }
      }
    }
    return false;
  };
  for (const { item, r } of state.visible) {
    if (
      !item.flat &&
      !makesWay(item) &&
      ghosts.some(
        (g) =>
          g.item.row < item.row &&
          r.x < g.r.x + g.r.w &&
          r.y < g.r.y + g.r.h &&
          r.x + r.w > g.r.x &&
          r.y + r.h > g.r.y,
      )
    ) {
      const sprite = state.assets.sprite(item.picture);
      if (sprite) {
        list.push({ item, sprite, r, ghost: false });
        // a piece of highway drawn again loses the tint on its roadway
        if (item.tile) {
          again.add(item.tile[1] * N + item.tile[0]);
        }
      }
    }
  }
  list.sort((a, b) => a.item.row - b.item.row || b.ghost - a.ghost);
  ctx.imageSmoothingEnabled = false;
  // only where a new piece is drawn does anything change
  ctx.save();
  ctx.beginPath();
  for (const g of ghosts) {
    ctx.rect(g.r.x - cam.x, g.r.y - cam.y, g.r.w, g.r.h);
  }
  ctx.clip();
  for (const { item, sprite, r, ghost } of list) {
    ctx.globalAlpha = ghost ? 0.85 : 1;
    ctx.drawImage(spriteCanvas(item.picture, sprite), r.x - cam.x, r.y - cam.y, r.w, r.h);
  }
  ctx.globalAlpha = 1;
  tint(again);
  ctx.restore();
}
