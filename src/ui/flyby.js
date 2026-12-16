// The single locusts that fly up across the screen as a plague of locusts comes, in front of the
// whole view (SIMSPR.DLL 0x10039eed; motion/rules.js LOCUST has the numbers).
import { LOCUST_LEAN, FLYBY_SOUND, LOCUST_SPEED } from '../motion/rules.js';
import { spriteCanvas } from '../app/draw.js';
import { canvas, ctx, state } from '../app/state.js';
import { playSound } from '../app/audio.js';

// The locusts in flight: { kind, sprite, x, y, vx, vy } in the canvas's pixels and pixels a
// millisecond, and when they were last moved.
const flyby = { locusts: [], last: 0 };

// How many fly past at the page's zoom (0 to 4, the game's 1 to 5).
function locustsAtZoom(zoom) {
  const game = zoom + 1;
  if (game <= 3) {
    return 3;
  }
  return game === 4 ? 8 : 10 + Math.floor(Math.random() * 10);
}

// Sends the locusts up across the view, with their sound.
export function startFlyby(canvas) {
  const motion = state.motion;
  if (!motion || !canvas) {
    return;
  }
  const w = canvas.width;
  const h = canvas.height;
  const count = locustsAtZoom(state.zoom);
  flyby.locusts = [];
  for (let i = 0; i < count; i++) {
    // the first is the big one, the others one of the four smaller at random
    const kind = i === 0 ? 0 : 1 + Math.floor(Math.random() * 4);
    const sprite = motion.locustArt(kind);
    if (!sprite) {
      continue;
    }
    const speed = LOCUST_SPEED[0] + Math.random() * (LOCUST_SPEED[1] - LOCUST_SPEED[0]);
    const x = -sprite.w + Math.random() * (w + sprite.w);
    // straight up the view, leaning by its drawing's angle
    const dx = h * Math.tan((LOCUST_LEAN[kind] * Math.PI) / 180);
    const dy = -h;
    const d = Math.hypot(dx, dy) || 1;
    flyby.locusts.push({
      kind,
      sprite,
      x,
      y: h,
      vx: (dx / d) * speed,
      vy: (dy / d) * speed,
    });
  }
  flyby.last = performance.now();
  if (flyby.locusts.length) {
    playSound(FLYBY_SOUND);
  }
}

// Whether locusts are flying past.
export function flying() {
  return flyby.locusts.length > 0;
}

// Moves the locusts on and draws them over the view; those that have left it are gone.
export function drawFlyby() {
  if (!flyby.locusts.length) {
    return;
  }
  const now = performance.now();
  const w = canvas.width;
  const ms = Math.min(100, Math.max(0, now - flyby.last));
  flyby.last = now;
  flyby.locusts = flyby.locusts.filter((locust) => {
    locust.x += locust.vx * ms;
    locust.y += locust.vy * ms;
    const s = locust.sprite;
    // gone once it has left by the top or a side (it starts just under the bottom)
    return locust.y + s.h > 0 && locust.x < w && locust.x + s.w > 0;
  });
  for (const locust of flyby.locusts) {
    ctx.drawImage(
      spriteCanvas('locust' + locust.kind, locust.sprite),
      Math.round(locust.x),
      Math.round(locust.y),
    );
  }
  // the next frame is drawn too while they fly
  state.dirty = true;
}
