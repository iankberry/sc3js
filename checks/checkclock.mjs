// The clock's frames without a browser or the game's files (app/clock.js), with a stand-in for
// the simulation that counts its days:
//  1. At the fastest speed no frame works out more than one day; the days of a jump run ahead of
//     it, and the date shown (shownDay) moves six days at a time, in the same frames as when all
//     six were worked out in one frame (that rule is worked out here beside it), with as many
//     days run in all.
//  2. The page hears of a jump once (jumpBegins before its first day, daysRan after its last with
//     six days); dayRan after each day, with the jump's record kept from day to day.
//  3. A fire, a riot, a broken power plant or a window the city waits for (frame.stop) ends a jump
//     early, as it ended the six days of one frame; so do a slower speed, a pause, a disaster
//     holding the clock and another city.
//  4. The picture is not made again while a jump's days are ahead of it, and never in a frame that
//     ran a day; at the slower speeds as many days run as before, a frame later where the picture
//     took that frame.
// usage: node checks/checkclock.mjs
import { checker } from './kit.mjs';

// app/state.js looks for the page's canvas and address as it loads
globalThis.document = { getElementById: () => ({ getContext: () => ({}) }) };
globalThis.location = { search: '?still' };
const { clock, runClock, setClockSpeed, shownDay } = await import('../src/app/clock.js');
const { page, state } = await import('../src/app/state.js');

let failures = 0;
const check = checker('json', () => failures++);

// A stand-in for Sim: each day may bring what `script` says for it (by the day it becomes).
function fakeSim(script = {}) {
  return {
    ready: true,
    day: 1000,
    held: false,
    steps: 0,
    step() {
      this.day++;
      this.steps++;
      return { ...(script[this.day] || {}) };
    },
    clockHeld() {
      return this.held;
    },
  };
}

// What the page heard, in order.
let heard = [];
page.jumpBegins = () => heard.push(['begins', state.sim.day]);
page.dayRan = (result, frame) => {
  heard.push(['day', state.sim.day, frame.days]);
  if (result.stop) {
    frame.stop = true;
  }
};
page.daysRan = (frame) => heard.push(['days', frame.days, !!frame.fire, frame.stop]);
page.pictureRemade = () => {};
state.scenes = new Map();

// A frame at `now`: the picture's making throws here (there is no city to draw), after the clock
// has marked it made, so a frame that made it is told by `clock.drawn`.
function frameAt(now) {
  const drawn = clock.drawn;
  try {
    runClock(now);
  } catch {
    // setScene without a city
  }
  return clock.drawn !== drawn;
}

// Opens `sim` at `speed` with the clock at `now`.
function start(sim, speed, now = 0) {
  state.sim = sim;
  state.speed = 0;
  clock.last = now;
  clock.jump = null;
  clock.ahead = 0;
  clock.stale = false;
  clock.drawn = -1e9;
  setClockSpeed(speed);
  heard = [];
}

const FRAME = 1000 / 120;

// ----- 1 and 2: a city running at the fastest speed for ten seconds at 120 frames a second -----
{
  const sim = fakeSim();
  start(sim, 4);
  const shown = [shownDay(sim)];
  let most = 0;
  // the rule before: six days in one frame once six were owed
  let owed = 0;
  let last = 0;
  const oldJumps = [];
  const newJumps = [];
  for (let f = 1; f <= 1200; f++) {
    const now = f * FRAME;
    owed += (Math.min(500, now - last) / 1000) * 5.5;
    last = now;
    if (owed >= 6) {
      owed -= 6;
      oldJumps.push(f);
    }
    const before = sim.steps;
    frameAt(now);
    most = Math.max(most, sim.steps - before);
    if (shownDay(sim) !== shown[shown.length - 1]) {
      shown.push(shownDay(sim));
      newJumps.push(f);
    }
  }
  const moves = shown.slice(1).map((day, k) => day - shown[k]);
  check(most === 1, 'at the fastest speed no frame works out more than one day', most);
  check(
    moves.length >= 9 && moves.every((days) => days === 6),
    'the date shown moves six days at a time',
    moves,
  );
  check(
    JSON.stringify(newJumps) === JSON.stringify(oldJumps),
    'each jump is shown in the frame in which all six days used to run',
    { newJumps, oldJumps },
  );
  check(
    sim.steps - clock.ahead === oldJumps.length * 6,
    'as many days have run as before, and the days ahead of the date are part of the next jump',
    { steps: sim.steps, ahead: clock.ahead, old: oldJumps.length * 6 },
  );
  const begins = heard.filter(([what]) => what === 'begins');
  const ends = heard.filter(([what]) => what === 'days');
  check(
    begins.length === oldJumps.length + (clock.ahead ? 1 : 0) &&
      ends.length === oldJumps.length &&
      ends.every(([, days, fire, stop]) => days === 6 && !fire && !stop),
    'the page hears of each jump once: jumpBegins, and daysRan with six days',
    { begins: begins.length, ends: ends.slice(0, 3) },
  );
  // each jump: begins, then six days with the jump's count growing, then days
  const first = heard.slice(0, 8);
  check(
    JSON.stringify(first) ===
      JSON.stringify([
        ['begins', 1000],
        ['day', 1001, 1],
        ['day', 1002, 2],
        ['day', 1003, 3],
        ['day', 1004, 4],
        ['day', 1005, 5],
        ['day', 1006, 6],
        ['days', 6, false, false],
      ]),
    'jumpBegins comes before the first day, and the jump keeps one record from day to day',
    first,
  );
}

// ----- 3: what ends a jump early -----
// runs frames until the page hears daysRan or `frames` pass; returns what it heard
function runUntilShown(sim, from, frames = 400, each = () => {}) {
  for (let f = from; f < from + frames; f++) {
    each(f);
    frameAt(f * FRAME);
    if (heard.some(([what]) => what === 'days')) {
      return f;
    }
  }
  return -1;
}
for (const [name, brings] of [
  ['a fire', { fire: { x: 1, y: 1 } }],
  ['a riot', { riots: [{ x: 1, y: 1 }] }],
  ['a power plant that blows up', { plants: [{ building: {} }] }],
  ['a window the city waits for', { stop: true }],
]) {
  const sim = fakeSim({ 1003: brings });
  start(sim, 4);
  runUntilShown(sim, 1);
  const end = heard.find(([what]) => what === 'days');
  check(
    end && end[1] === 3 && sim.day === 1003 && clock.ahead === 0 && !clock.jump,
    name + ' on the third day ends the jump there and shows it',
    { end, day: sim.day, ahead: clock.ahead },
  );
}
for (const [name, change] of [
  ['a slower speed', () => setClockSpeed(3)],
  ['a pause', () => setClockSpeed(0)],
  ['a disaster holding the clock', () => (state.sim.held = true)],
]) {
  const sim = fakeSim();
  start(sim, 4);
  let at = 0;
  runUntilShown(sim, 1, 400, (f) => {
    if (!at && sim.steps === 2) {
      at = f;
      change();
    }
  });
  const end = heard.find(([what]) => what === 'days');
  check(
    end && end[1] === 2 && clock.ahead === 0 && shownDay(sim) === sim.day,
    name + ' part way through a jump shows the days that ran of it',
    { end, ahead: clock.ahead },
  );
}
{
  const sim = fakeSim();
  start(sim, 4);
  let f = 1;
  while (sim.steps < 2) {
    frameAt(f++ * FRAME);
  }
  const other = fakeSim();
  state.sim = other;
  frameAt(f * FRAME);
  check(
    !heard.some(([what]) => what === 'days') && (!clock.jump || clock.jump.sim === other),
    'another city opened part way through a jump drops it unshown',
    { heard: heard.slice(-3), ahead: clock.ahead },
  );
}

// ----- 4: the picture -----
{
  const sim = fakeSim({ 1002: { built: true } });
  start(sim, 4);
  let madeDuring = false;
  let madeWith = false;
  let madeAfter = -1;
  for (let f = 1; f < 400 && madeAfter < 0; f++) {
    const before = sim.steps;
    const ahead = clock.ahead;
    const made = frameAt(f * FRAME);
    if (made && sim.steps !== before) {
      madeWith = true;
    }
    if (made && ahead) {
      madeDuring = true;
    }
    if (made) {
      madeAfter = sim.steps;
    }
  }
  check(
    !madeDuring && !madeWith && madeAfter === 6,
    'a building on the second day is drawn once the jump is shown, in a frame of its own',
    { madeDuring, madeWith, madeAfter },
  );
}
for (const speed of [1, 2, 3]) {
  const sim = fakeSim({ 1001: { built: true }, 1004: { built: true } });
  start(sim, speed);
  let owed = 0;
  let last = 0;
  let oldDays = 0;
  let madeWith = false;
  for (let f = 1; f <= 1200; f++) {
    const now = f * FRAME;
    owed += (Math.min(500, now - last) / 1000) * [0, 7 / 60, 0.5, 1.5][speed];
    last = now;
    const n = Math.min(4, Math.floor(owed));
    owed -= n;
    oldDays += n;
    const before = sim.steps;
    if (frameAt(now) && sim.steps !== before) {
      madeWith = true;
    }
  }
  check(
    Math.abs(sim.steps - oldDays) <= 1 && !madeWith && clock.ahead === 0,
    'at speed ' + speed + ' the days run as before, none in a frame that makes the picture',
    { steps: sim.steps, oldDays, madeWith },
  );
}

console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
