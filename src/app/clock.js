// The clock: the game's speeds, and running the simulation in step with them.  Shared by every
// page; what a page shows of a day that ran (the date, a note, the view going to a fire) is its
// own (page.dayRan, page.daysRan).
import { dateOf } from '../city/calendar.js';
import { seasonOf } from '../render/moving-parts.js';
import { anim, page, state } from './state.js';
import { setScene } from './view.js';

// ----- the clock -----
// The game's speeds, in days a second.  SIMCITY.DLL sets the clock's rate when the speed changes
// (0x10005b6b, read with sc3kre's notes, sc3kre re/analysis): 10,080, 43,200, 129,600 and 525,600
// for the four speeds, and 0x1000a066 makes a game day last 86,400,000 ms divided by that rate.  So
// Turtle runs a week a minute (0.117 days a second), Llama a month a minute (0.5), Cheetah a
// quarter (1.5) and African Swallow a year a minute (6.08).  The longplay timed the first three
// near that (eleven days in 95 seconds, 0.12; 96 in 207, 0.46; 1.4 in every part).  At the fastest
// the shipped game falls short of its rate: the longplay ran between 4.1 and 6 a second, most
// stretches 5.2 to 5.7, and sc3kre measured 5.27 to 5.9, so the fastest speed keeps the 5.5
// measured (docs/video/index.md).
const SPEEDS = [0, 7 / 60, 0.5, 1.5, 5.5];

// At the fastest speed the game's date does not tick a day at a time: it jumps six days about once
// a second (8/22, 8/28, 9/4, 9/10, 9/16 ... in part 5 of the longplay), and everything in the city
// that changes, changes at a jump.  So do the days here: this many are shown together.  They are
// not worked out together: a jump's days run ahead of it, one a frame as each comes due, and what
// they changed is held back until the last has run (runClock).  Six days in one frame took a
// third of a second in a city of 400,000 (Firefox), and the ticker, the cars and
// the pointer stood still for it.
const FASTEST = 4;

const JUMP_DAYS = 6;

// `waits`, where a page sets it, says whether the city stands still for a window that must be
// answered first (the game page's building windows): no day passes and no disaster moves, and the
// speed shown stays as it is.  `ahead` is how many days of a jump have run ahead of it and are not
// shown yet, and `jump` what they brought (runClock's `frame`).
export const clock = {
  last: 0,
  owed: 0,
  stale: false,
  drawn: 0,
  resume: 2,
  waits: null,
  ahead: 0,
  jump: null,
};

// The day the page shows: the simulation's, less the days of a jump that have run ahead of it.
export const shownDay = (sim) => sim.day - clock.ahead;

// Sets how fast the clock runs (0 pauses it).  While a disaster holds the clock its speed stays as
// it is, as in the game, and false is returned.  Otherwise returns { on }: whether there is a
// simulation to run.
export function setClockSpeed(n) {
  const on = !!(state.sim && state.sim.ready);
  if (on && state.sim.clockHeld()) {
    return false;
  }
  state.speed = on ? n : 0;
  if (n) {
    clock.resume = n;
  }
  clock.owed = 0;
  return { on };
}

// Runs the days that have come due since the last frame: one after another, or six at a jump at
// the fastest speed, worked out one a frame and shown together.  The picture is made again at most
// five times a second, not while a jump's days are ahead of it, and in a frame of its own: the days
// due then wait for the next frame.  No day passes while the game holds the clock for a disaster
// (disasters/fire.js, disasters/riot.js); the fires and riots go on.
export function runClock(now) {
  const sim = state.sim;
  const dt = Math.min(500, now - clock.last);
  clock.last = now;
  const waiting = !!(clock.waits && clock.waits());
  const wrecked = !waiting && page.runDisasters(dt / 1000);
  if (wrecked) {
    clock.stale = true;
  }
  // a jump begun for another city, or one the clock no longer runs at the fastest speed (paused,
  // slowed, held): what has run of it is shown now
  if (clock.jump && (clock.jump.sim !== sim || state.speed !== FASTEST)) {
    endJump(clock.jump.sim === sim);
  }
  // the picture is not made again while a jump's days are ahead of it, unless a disaster wrecked
  // something in the meantime
  const remake = clock.stale && (!clock.ahead || wrecked) && now - clock.drawn >= 200;
  if (waiting || (sim && sim.ready && state.speed && sim.clockHeld())) {
    clock.owed = 0;
    if (clock.jump) {
      endJump(true);
    }
  } else if (sim && sim.ready && state.speed) {
    clock.owed += (dt / 1000) * SPEEDS[state.speed];
    const fastest = state.speed === FASTEST;
    // days run in this frame: at most four, or at the fastest speed the next day of the jump
    let left = remake ? 0 : Math.min(fastest ? 1 : 4, Math.floor(clock.owed));
    // what this frame's days (or this jump's) brought: a fire, a riot or a broken power plant ends
    // them early, and so does a window the page put up that the city waits for (frame.stop, set by
    // page.dayRan)
    const frame = (fastest && clock.jump) || {
      days: 0,
      fire: null,
      riot: null,
      plant: null,
      stop: false,
      now,
      sim,
    };
    frame.now = now;
    if (fastest && left && !clock.jump) {
      page.jumpBegins();
    }
    while (left-- > 0 && !frame.fire && !frame.riot && !frame.plant && !frame.stop) {
      clock.owed -= 1;
      frame.days++;
      const result = sim.step();
      if (
        result.built ||
        result.started ||
        result.moved ||
        result.heaps ||
        result.litter ||
        result.wornOut ||
        result.roads
      ) {
        clock.stale = true;
      }
      frame.fire = result.fire || null;
      frame.riot = result.riots ? result.riots[0] : null;
      // a power plant that exploded or melted down: a meltdown before an explosion
      frame.plant = result.plants
        ? result.plants.find((p) => p.meltdown) || result.plants[0]
        : null;
      if (frame.plant) {
        clock.stale = true;
      }
      page.dayRan(result, frame);
    }
    if (fastest && frame.days) {
      clock.jump = frame;
      clock.ahead = frame.days;
      if (frame.days >= JUMP_DAYS || frame.fire || frame.riot || frame.plant || frame.stop) {
        endJump(true);
      }
    } else if (frame.days) {
      state.unsaved = true;
      page.daysRan(frame);
    }
  }
  // the buildings' parts change with the holidays: on the day they do, the picture is made again
  if (
    sim &&
    sim.ready &&
    state.scene &&
    state.scene.date &&
    seasonOf(state.scene.date) !== seasonOf(dateOf(shownDay(sim)))
  ) {
    clock.stale = true;
  }
  if (remake) {
    clock.stale = false;
    clock.drawn = now;
    state.scenes.clear();
    setScene();
    page.pictureRemade();
    anim.stale = true;
  }
  // new buildings send out cars and smoke; looked over at most every two seconds
  if (anim.stale && state.motion && now - anim.surveyed >= 2000) {
    anim.stale = false;
    anim.surveyed = now;
    state.motion.survey();
  }
}

// The days of a jump that have run are shown: the page hears of them (page.daysRan) when `shown`,
// and the picture is made again in a frame of its own.
function endJump(shown) {
  const frame = clock.jump;
  clock.jump = null;
  clock.ahead = 0;
  if (shown && frame.days) {
    state.unsaved = true;
    page.daysRan(frame);
  }
}
