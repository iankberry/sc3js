// The clock in the viewer: the speed buttons, what the line under the map says of the days that
// ran, and the date, funds, population and demand shown in the bar.  The clock itself, which every
// page shares, is app/clock.js.
import { clock, setClockSpeed, shownDay } from '../app/clock.js';
import { dayCounted } from '../app/figures.js';
import { anim, state } from '../app/state.js';
import { dateOf } from '../city/calendar.js';
import { money } from '../edit/tables.js';
import { SOUND_EVENT } from '../sound/engine.js';
import { SOUND, speedSound } from '../sound/one-shots.js';
import { playSound, soundEvent } from '../app/audio.js';
import { showBudget } from './budget.js';
import { gotoFire, gotoPlant, gotoRiot, plantNote, showAlarm } from './disasters.js';
import { describe } from './loading.js';
import { dealNews, showNeighbors } from './neighbor-window.js';
import { showLaws } from './ordinance-window.js';
import { showPetition } from './petitions.js';
import { markRewards } from './picker.js';
import { showQuery } from './query-window.js';
import { showLayers } from './inspect.js';
import { logEvent, overlayDay, tabOpen } from './dock.js';
import { showSim, showTrends } from './sim-panel.js';
import { rules, showRules } from './rules.js';
import { $ } from './state.js';
import { plural } from '../app/tool-marks.js';

// ----- the clock -----
// How long the line under the map keeps saying that a power plant broke down, in milliseconds.
const NOTE_HOLD = 10000;

// Sets how fast the clock runs (0 pauses it) and shows it on the buttons.  While a disaster holds
// the clock its speed stays as it is, as in the game.
export function setSpeed(n) {
  const set = setClockSpeed(n);
  if (!set) {
    return;
  }
  const on = set.on;
  for (const b of document.querySelectorAll('#clock button')) {
    b.setAttribute('aria-pressed', String(+b.dataset.speed === state.speed));
  }
  $('clock').style.display =
    $('steps').style.display =
    $('citystats').style.display =
      on ? 'flex' : 'none';
  for (const b of document.querySelectorAll('#steps button')) {
    b.disabled = !on || stepping.on;
  }
  showAlarm();
  if (!on) {
    $('needs').hidden = true;
  }
}

// The player chooses a speed, with a button or the P key: the clock is set and the game's sound
// for it plays (the pause sound; the speed's own for a button; the play sound when the P key
// starts the clock again, `resumed`).  Nothing sounds where the clock does not change.
export function chooseSpeed(n, resumed = false) {
  const was = state.speed;
  setSpeed(n);
  if (state.speed !== was) {
    playSound(resumed && state.speed ? SOUND.play : speedSound(state.speed));
  }
}

// the city and the month the aura was last written for
const auraShown = { sim: null, month: -1 };

// Writes the city's aura in the corner of the view: the game's mayor's rating, -127 to 127.
// Working it out takes a moment in a big city, so while the clock runs fast it is written once a
// month.
function showAura(sim) {
  const month = sim.date.y * 12 + sim.date.m;
  if (state.speed > 2 && auraShown.sim === sim && auraShown.month === month) {
    return;
  }
  auraShown.sim = sim;
  auraShown.month = month;
  const aura = sim.auraSettings.ok ? sim.cityAura() : null;
  $('aura').textContent = aura === null ? '' : 'Aura ' + aura;
  $('aura').hidden = aura === null;
}

// the date, the funds, the population, the demand bars, the aura, what the city needs, and the
// budget if it is open
export function showClock() {
  const city = state.city;
  const sim = state.sim;
  const funds = city.funds;
  if (!city) {
    return;
  }
  // the funds matter only with the Money rule on (rules.js)
  $('funds').textContent = funds === null ? '' : money(funds);
  $('funds').hidden = !rules.money || funds === null;
  const day = sim && sim.ready ? shownDay(sim) : city.day;
  const dt = day === null ? null : dateOf(day);
  $('date').textContent = dt ? dt.m + '/' + dt.d + '/' + dt.y : '';
  $('date').style.display = dt ? '' : 'none';
  if (!sim || !sim.ready) {
    return;
  }
  const stats = sim.stats;
  // the bars follow the simulation's demand month by month (sim.bars)
  const demand = sim.bars;
  const word = (v) =>
    v > 0.6 ? 'high' : v > 0.15 ? 'some' : v >= -0.15 ? 'none' : 'too much built';
  // the game counts it on the first of each month
  $('pop').textContent =
    'Pop. ' + (sim.shown === undefined ? stats.pop : sim.shown).toLocaleString();
  $('pop').title = 'Population, as the game counts it on the first of each month';
  for (const [id, v] of [
    ['dr', demand.r],
    ['dc', demand.c],
    ['di', demand.i],
  ]) {
    const b = $(id).firstChild;
    const h = Math.round(Math.abs(v) * 50);
    b.style.height = h + '%';
    b.style.top = v >= 0 ? 50 - h + '%' : '50%';
  }
  $('rci').title =
    'Demand.  Residential: ' +
    word(demand.r) +
    '.  Commercial: ' +
    word(demand.c) +
    '.  Industrial: ' +
    word(demand.i) +
    '.';
  $('rci').setAttribute('aria-label', $('rci').title);
  const w = stats.water;
  $('water').textContent = w.made
    ? 'Water ' +
      Math.round(w.wanted).toLocaleString() +
      ' of ' +
      Math.round(w.made).toLocaleString()
    : 'No water';
  $('water').title = w.made
    ? 'What the buildings in reach of a pipe use, of what the pumps and towers supply' +
      (w.idle
        ? '.  ' +
          plural(w.idle, 'pump or tower stands', 'pumps or towers stand') +
          ' idle: no power, or no water close by'
        : '')
    : 'Nothing supplies water: build a pump beside water, or a water tower, and lay pipes from it (key 9)';
  showAura(sim);
  showRules();
  const needs = sim.needs();
  $('needs').hidden = !needs.length;
  $('needs').textContent = needs.join('  \u00b7  ');
  if (!$('budget').hidden) {
    showBudget();
  }
  if (!$('laws').hidden) {
    showLaws();
  }
  if (!$('neighbors').hidden) {
    showNeighbors();
  }
  if (state.query) {
    showQuery();
  } else {
    showLayers();
  }
  // the Sim tab follows the days; the Trends tab the months, as the figures it draws change
  const tab = tabOpen();
  if (tab === 'sim') {
    showSim();
  } else if (tab === 'trends') {
    const month = sim.date.y * 12 + sim.date.m;
    if (month !== trendsMonth) {
      trendsMonth = month;
      showTrends();
    }
  }
}

// The month the Trends tab was last drawn for.
let trendsMonth = -1;

// A day of the simulation ran (app/clock.js): its sounds, and what the line under the map will
// say of this frame's days, kept on `frame` until they have all run.
export function dayRan(result, frame) {
  const sim = state.sim;
  // counted for the Sim tab, the days the step buttons run among them
  dayCounted();
  overlayDay();
  if (frame.plant) {
    // each is heard as the game sends it: as something blowing up at tile 0, 0 (SIMUTIL
    // 0x10006ce8, 0x100092df), which is usually off the screen and holds no building, so a
    // small explosion, 300 quieter
    for (let i = 0; i < result.plants.length; i++) {
      soundEvent(SOUND_EVENT.blewUp, 0, 0);
    }
  }
  // a petitioner with a reward or a business deal (petitions.js), or a month began: what may be
  // built may have changed
  if (result.petitions || result.month) {
    frame.callers = true;
  }
  if (result.year) {
    frame.note = 'The budget for ' + (sim.date.y - 1) + ' came to ' + money(result.paid);
  } else if (result.invented && !frame.note) {
    // an adviser has something new to build (sim/advisers/inventions.js)
    frame.note = inventionNews(result.invented);
  } else if (result.offered && !frame.note) {
    // the game's own name for it, by its number in SC3StringsSim.IXF
    const law = sim.laws.get(result.offered);
    frame.note =
      'A new ordinance is on offer: ' + (state.assets.simText.get(law.text) || law.key).trim();
  }
  // a deal ended or a neighbour made an offer
  if (result.deals && !frame.note) {
    frame.note = dealNews(sim, result.deals);
  }
}

// What the line under the map says of a month's inventions: "Invented: the Gas Power Plant".  The
// adviser's own window and the ticker's headline are the frame's (docs/ui/INTERFACE-NOTES.md).
function inventionNews(items) {
  const names = items.map((item) => inventionName(item));
  return 'Invented: ' + names.join(' and ') + ' can now be built';
}

// The name a list item goes by on the page: the building's, from the catalogue, for a building;
// the adviser's word for the four transport inventions.
function inventionName(item) {
  const fam = item.kinds[0];
  const found =
    fam !== undefined &&
    !item.tools.length &&
    state.editor.catalogue().find((it) => it.fam === fam);
  return 'the ' + (found ? found.name : item.name);
}

// The days of this frame have run: the view goes to a disaster that began, and the line under the
// map and the bar are brought up to date.
export function daysRan(frame) {
  const { fire, riot, plant, note, now } = frame;
  if (note) {
    logEvent(note);
  }
  if (frame.callers) {
    markRewards();
  }
  showPetition();
  if (fire) {
    logEvent('A fire has broken out', 'disaster');
    // the game goes to a disaster as it starts
    gotoFire(fire, 'A fire has broken out');
  } else if (riot) {
    logEvent('A crowd is gathering', 'disaster');
    gotoRiot(riot, 'A crowd is gathering');
  } else if (plant) {
    logEvent(plantNote(plant), 'disaster');
    gotoPlant(plant);
    // the line keeps saying so for a while as the days run on
    clock.lasting = { text: plantNote(plant), until: now + NOTE_HOLD, city: state.city };
  } else if (note) {
    describe(note);
  } else if (clock.stale) {
    const lasting = clock.lasting;
    describe(
      lasting && lasting.city === state.city && now < lasting.until ? lasting.text : undefined,
    );
  } else {
    showClock();
  }
}

// ----- stepping the clock -----
// How many days a step runs at most before the page is drawn again, so that a long step does not
// hold the page still for seconds.
const STEP_SLICE = 15;

// A step under way: on while its days run.
const stepping = { on: false };

// Runs the clock by a day, to the first of the next month or to the first of the next year, as
// fast as the computer can, then stops it.  What the days brought is shown at the end, as after a
// jump of days at the fastest speed.  A disaster that holds the clock, or one that starts, ends the
// step there.
export function stepClock(kind) {
  const sim = state.sim;
  if (!sim || !sim.ready || stepping.on || sim.clockHeld()) {
    return;
  }
  const start = { ...sim.date };
  const done = () =>
    kind === 'day' ||
    (kind === 'month' && sim.date.d === 1) ||
    (kind === 'year' && sim.date.d === 1 && sim.date.m === 1 && sim.date.y !== start.y);
  const frame = { days: 0, fire: null, riot: null, plant: null, stop: false, now: 0, sim };
  stepping.on = true;
  setSpeed(0);
  const slice = () => {
    if (state.sim !== sim) {
      stepping.on = false;
      setSpeed(0);
      return;
    }
    for (let i = 0; i < STEP_SLICE; i++) {
      frame.days++;
      const result = sim.step();
      frame.fire = result.fire || null;
      frame.riot = result.riots ? result.riots[0] : null;
      frame.plant = result.plants
        ? result.plants.find((p) => p.meltdown) || result.plants[0]
        : null;
      dayRan(result, frame);
      if (done() || frame.fire || frame.riot || frame.plant || sim.clockHeld()) {
        stepping.on = false;
        break;
      }
    }
    describe('Ran ' + plural(frame.days, 'day', 'days') + (stepping.on ? '…' : ''));
    showClock();
    if (stepping.on) {
      setTimeout(slice, 0);
      return;
    }
    setSpeed(0);
    state.unsaved = true;
    clock.stale = true;
    anim.stale = true;
    frame.now = performance.now();
    const ran = frame.days;
    daysRan(frame);
    if (!frame.fire && !frame.riot && !frame.plant && !frame.note) {
      describe('Ran ' + plural(ran, 'day', 'days'));
    }
  };
  slice();
}
