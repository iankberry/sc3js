// Figures about the running page that the game itself has no place for: how fast it runs (frames
// a second, how long a frame's drawing and a simulated day take) and what is open.  Gathered here
// and not in a window, so that any page can show them and a browser test can read them.  A page calls the three counters from the hooks the shared code already calls
// (app/state.js): frameBegins() from page.runDisasters, which is the first thing a frame does,
// dayCounted() from page.dayRan and frameDrawn() from page.drawOver.
import { dateOf } from '../city/calendar.js';
import { shownDay } from './clock.js';
import { anim, state } from './state.js';

// The figures as they stand.  Times are in thousandths of a second, each smoothed over the last
// few so that it can be read.
const perf = {
  // frames the browser asked for and frames that drew something, in the last whole second
  frames: 0,
  painted: 0,
  // drawing a frame (what moves, the picture, a page's own layer) and running one simulated day
  drawMs: 0,
  dayMs: 0,
  // days simulated since the page opened
  days: 0,
};

const tally = { second: 0, frames: 0, painted: 0, mark: 0 };

// Brings a smoothed figure a step towards a new measure.
const towards = (old, now) => (old ? old + (now - old) * 0.2 : now);

// A frame begins.
export function frameBegins() {
  const now = performance.now();
  if (now - tally.second >= 1000) {
    perf.frames = Math.round((tally.frames * 1000) / (now - tally.second));
    perf.painted = Math.round((tally.painted * 1000) / (now - tally.second));
    tally.second = now;
    tally.frames = 0;
    tally.painted = 0;
  }
  tally.frames++;
  tally.mark = now;
}

// A simulated day has just run.
export function dayCounted() {
  const now = performance.now();
  perf.dayMs = towards(perf.dayMs, now - tally.mark);
  perf.days++;
  tally.mark = now;
}

// The frame was drawn.
export function frameDrawn() {
  const now = performance.now();
  perf.drawMs = towards(perf.drawMs, now - tally.mark);
  tally.painted++;
}

// The figures with what the shared state knows beside them: making the city's picture again (the
// last time it was made), and how many moving things were drawn in the last frame.
export function perfFigures() {
  return {
    ...perf,
    drawMs: Math.round(perf.drawMs * 10) / 10,
    dayMs: Math.round(perf.dayMs * 10) / 10,
    pictureMs: Math.round((state.renderMs || 0) * 10) / 10,
    movers: anim.shown || 0,
  };
}

// The open city and its clock: its name, the map's size, the date, the speed, how much is on it.
// Null while no city is open.
export function cityFigures() {
  const city = state.city;
  const sim = state.sim;
  if (!city) {
    return null;
  }
  const day = sim && sim.ready ? shownDay(sim) : city.day;
  const date = day === null || day === undefined ? null : dateOf(day);
  const entry = state.cities[state.cityIndex];
  return {
    name: state.name,
    file: entry ? entry.path : '',
    size: city.N,
    date: date ? date.m + '/' + date.d + '/' + date.y : '',
    speed: state.speed,
    held: !!(sim && sim.ready && sim.clockHeld()),
    simulating: !!(sim && sim.ready),
    funds: city.funds,
    buildings: city.buildings.length,
    zoom: state.zoom + 1,
    turn: state.rot,
  };
}
