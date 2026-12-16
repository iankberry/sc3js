// A scenario on the game page: the greeting as a scenario opens, its pop-up messages, Scenario
// Status from the toolbar, its headlines on the ticker and its results, each in the game's own
// window (scenario-layout.js has the measures, docs/systems/SCENARIO-NOTES.md, "The windows",
// where they come from).  The script runs in the
// simulation (sim/scenario/scenario.js); this shows what it says.
//
// What the script says comes in order and is shown in order: a message waits for the one before it
// to be answered, and what the script did between them (the view going to a place, a sound, the
// clock's speed) is done as its turn comes, so that the view goes to each place with its message,
// as on film.  The city waits while a scenario's window is up (an estimate).
import { playSound } from '../../app/audio.js';
import { clock } from '../../app/clock.js';
import { state } from '../../app/state.js';
import { changeView } from '../../app/view.js';
import { readScenario } from '../../city/scenario.js';
import { readScenarioState } from '../../city/scenario-state.js';
import { ADVISER_CLASS } from '../../city/adviser-lists.js';
import { UI_FILE } from '../../gameui/art.js';
import { Control, EditField, Label, Paper, StripButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { putVariables } from '../../sim/scenario/scenario-script.js';
import { ADVISER_PEOPLE, PLAIN_MOOD, facePicture } from '../advisers/adviser-layout.js';
import { cityNames } from '../advisers/adviser-window.js';
import { chooseSpeed, freeSpeed } from '../frame/info-bar.js';
import { petitionerFace } from '../advisers/petition-layout.js';
import { PetitionWords, SunkPicture } from '../advisers/petition-window.js';
import {
  BRIEF_AT,
  GOAL_ROW,
  GOAL_SIGNS,
  POPUP_AT,
  POPUP_SIGN,
  RESULTS_AT,
  RESULTS_BUTTON,
  RESULTS_WAYS,
  SCENARIO_FONT,
  SCENARIO_INK,
  SCENARIO_TABLE,
  goalRows,
  goalsThatFit,
  scenarioMood,
  stockName,
} from './scenario-layout.js';
import { centreInFrame, ui } from '../screen.js';
import { onCommand } from '../frame/tools.js';
import { addHeadlineLines, postNamedHeadline, ticker } from '../news/ticker.js';

// The windows' words, in SEStringsUI (SCENARIO.DLL 0x10001f00 to 0x100053ab).
const SCENARIO_TEXT = {
  play: 1,
  load: 2,
  greetings: 3,
  goals: 4,
  status: 5,
  completed: 7,
  replay: 8,
  another: 9,
  menu: 0xa,
  results: 0x25,
  author: 0x2c0,
};

// The Toolbar's Scenario Status (MenuItem.INI 0x10008003) and the Settings menu's Load ▸ Scenario
// (0x10009304), as the game sends them.
export const SCENARIO_COMMANDS = {
  status: [0x844587ae, 0],
  load: [0x610438a4, 0xa42c7725],
};

// The scenario on show: the records read from its file, the events waiting to be shown, and
// whether one of its windows is up.
const scenarioShown = {
  scenario: null,
  queue: [],
  open: false,
  actions: null,
};

const scenarioArt = () => ui.desk.paint.art;

const uiWords = (number) => scenarioArt().text(SCENARIO_TABLE, number);

// The script's running state, while a scenario runs in the open city.
const scenarioScript = () => (state.sim && state.sim.scenario) || null;

// A scenario's words with the names and the script's figures put in: the mayor's and the city's
// names, the population, and %SCNVN n%, variable n (as it was when the script showed them).
function scenarioWords(table, number, vars) {
  let text = scenarioArt().textOf(table, number);
  if (!text) {
    return '';
  }
  const names = cityNames();
  const sim = state.sim;
  text = putVariables(text, vars || (scenarioScript() ? scenarioScript().vars : new Int32Array(1)));
  return text
    .replace(/%MAYOR%/g, names.mayor || names.city)
    .replace(/%CITYNAME%/g, names.city)
    .replace(/%POPULATION%/g, sim && sim.ready ? String(sim.shown || 0) : '0')
    .replace(/\r\n?/g, '\n');
}

// The scenario's name: string 1 of its table.
const scenarioName = () =>
  scenarioShown.scenario ? scenarioArt().textOf(scenarioShown.scenario.table, 1) : '';

// Who presents a window: { adviser, face, title, name }.  An adviser (SCENARIO.DLL 0x10003174:
// one of the seven by its class, the City Planner for any other) has a face for each mood, its
// title and name of SC3StringsWindow; a stock presenter (0x100032fe) the petitioners' face of
// its number and a name of SEStringsUI (scenario-layout.js, STOCK_PRESENTER).
function presenterOf(id, adviser) {
  const art = scenarioArt();
  if (adviser) {
    const key = Object.keys(ADVISER_CLASS).find((k) => ADVISER_CLASS[k] === id >>> 0) || 'planner';
    const who = ADVISER_PEOPLE[key];
    return {
      adviser: key,
      face: 0,
      title: art.text('sc3stringswindow', who.title),
      name: art.text('sc3stringswindow', who.name),
    };
  }
  const number = stockName(id);
  const name = number ? uiWords(number) : '';
  return { adviser: null, face: petitionerFace(id), title: name || scenarioName(), name };
}

// The picture of a presenter's face in a mood: an adviser's face for that mood, or its plain one
// where the file has none (as SCENARIO.DLL 0x10003174 falls back); a stock presenter's one face.
function faceOf(who, mood) {
  if (!who.adviser) {
    return who.face;
  }
  const wanted = facePicture(who.adviser, scenarioMood(mood));
  return ui.desk.paint.image(UI_FILE.advisors, wanted)
    ? wanted
    : facePicture(who.adviser, PLAIN_MOOD);
}

// The greeting's, Scenario Status's and the results' presenter: the scenario's own (its header).
const ownPresenter = () => {
  const { id, adviser } = scenarioShown.scenario.presenter;
  return presenterOf(id, adviser);
};

// A picture of the game's at its place, as it is (the signs).
class ScenarioPicture extends Control {
  constructor(x, y, file, number) {
    super('picture', x, y, 0, 0);
    this.file = file;
    this.number = number;
  }
  draw(g, paint) {
    const image = paint.image(this.file, this.number);
    if (image) {
      this.w = image.width;
      this.h = image.height;
      g.drawImage(image, this.x, this.y);
    }
  }
  get value() {
    return this.number;
  }
}

// Words on paper, cut into lines, with a scroll bar where they do not all fit; `bare` leaves the
// paper out (the pop-up's words stand on the paper the window lays under its sign).
class ScenarioWords extends PetitionWords {
  constructor(paint, [x, y, w, h], text, words, bare = false) {
    const font = SCENARIO_FONT.words;
    const fits = Math.max(1, Math.floor((h - words.capitals) / words.line));
    let lines = paint.wrap(font, text, w - words.inset - words.room);
    const scrolls = lines.length > fits;
    if (scrolls) {
      lines = paint.wrap(font, text, w - words.inset - words.room - GOAL_ROW.bar);
    }
    super(x, y, w, h, lines, fits, scrolls, words);
    this.bare = bare;
    this.text = text;
  }
  get barX() {
    return this.x + this.w - 1 - GOAL_ROW.bar;
  }
  draw(g, paint, look) {
    if (!this.bare) {
      paint.paper(g, this.x, this.y, this.w, this.h);
    }
    this.drawRows(g, paint);
    this.drawBar(g, paint, look);
  }
  get words() {
    return this.text;
  }
}

// The goals' list: each goal with its sign (not met, or met with its words greyed), cut into lines
// short of the scroll bar, which shows where they do not all fit; the bar steps a goal at a time.
class GoalList extends PetitionWords {
  constructor(paint, [x, y, w, h], goals) {
    const wrap = (text, width) => paint.wrap(SCENARIO_FONT.goal, text, width);
    let laid = goalRows(goals, w, wrap);
    const scrolls = laid.h > h;
    if (scrolls) {
      laid = goalRows(goals, w, wrap, true);
    }
    super(x, y, w, h, laid.rows, goalsThatFit(laid.rows, h), scrolls, {
      inset: 0,
      capitals: 0,
      line: 0,
    });
    this.goals = goals;
  }
  get barX() {
    return this.x + this.w - 1 - GOAL_ROW.bar;
  }
  drawRows(g, paint) {
    const font = SCENARIO_FONT.goal;
    const lift = paint.capTop(font);
    const shown = this.lines[this.top];
    const shift = shown ? shown.top - GOAL_ROW.top : 0;
    g.save();
    g.beginPath();
    g.rect(this.x + 1, this.y + 1, this.w - 2, this.h - 3);
    g.clip();
    for (let i = this.top; i < this.lines.length; i++) {
      const row = this.lines[i];
      const top = this.y + row.top - shift;
      if (top >= this.y + this.h) {
        break;
      }
      const sign = row.met ? GOAL_SIGNS.met : GOAL_SIGNS.open;
      const image = paint.image(UI_FILE.dialogs, sign.number);
      if (image) {
        g.drawImage(image, this.x + GOAL_ROW.signX, top);
      }
      const ink = row.met ? SCENARIO_INK.done : SCENARIO_INK.goal;
      row.lines.forEach((line, j) => {
        const at = top + GOAL_ROW.capitals + j * GOAL_ROW.line - lift;
        paint.text(g, font, line, this.x + GOAL_ROW.wordsX, at, ink);
      });
    }
    g.restore();
  }
  get words() {
    return this.goals.map((goal) => (goal.met ? '+ ' : '- ') + goal.words).join('\n');
  }
}

// A label whose capitals stand at `capitals`.
const atCapitals = (paint, x, capitals, text, font, ink) =>
  new Label(x, capitals - paint.capTop(font), text, font, ink);

// A label centred on `middle`.
const centredAt = (paint, middle, capitals, text, font, ink) =>
  atCapitals(paint, Math.round(middle - paint.width(font, text) / 2), capitals, text, font, ink);

// The presenter's face in its sunken line and the name centred under it.
function addFace(win, paint, who, mood, [x, y, w, h], name) {
  win.add(new SunkPicture(x, y, w, h, UI_FILE.advisors, faceOf(who, mood)), 'face');
  const font = SCENARIO_FONT.name;
  win.add(centredAt(paint, name.middle, name.capitals, who.name, font, SCENARIO_INK.name), 'name');
}

// Opens one of the scenario's windows in the middle of the screen (where the game opens each, on
// film) and holds what follows until it is put away; `then()` after.
function openScenarioWindow(win, then = () => {}) {
  scenarioShown.open = true;
  const close = win.close;
  win.close = () => {
    if (close) {
      close();
    }
    scenarioShown.open = false;
    then();
    showNext();
  };
  ui.desk.open(win);
  return win;
}

// The goals as the lists show them: { words, met }.
const goalsNow = () =>
  [...(scenarioScript() ? scenarioScript().goals.values() : [])].map((goal) => ({
    words: scenarioWords(goal.table, goal.number),
    met: goal.met === 1,
  }));

// The greeting as the scenario opens, and Scenario Status (the toolbar's button): one window, the
// scenario's name as its title.  "Greetings Mayor:" and the mayor's name in a field that changes
// it (the greeting), or "Scenario Status:" (no field); the words the script gave last
// (cmdMakeDialogText); the presenter's face in the last mood given and the name; "Scenario
// Goals:" and the goals' list; the tick.
function openBrief(kind) {
  const desk = ui.desk;
  const paint = desk.paint;
  const s = scenarioScript();
  const greeting = kind === 'greeting';
  const win = new GameWindow({
    name: greeting ? 'scenarioGreeting' : 'scenarioStatus',
    w: BRIEF_AT.w,
    h: BRIEF_AT.h,
    title: scenarioName(),
    strip: BRIEF_AT.strip,
    foot: BRIEF_AT.foot,
    plates: BRIEF_AT.plates,
    tick: true,
    tickAt: BRIEF_AT.tick,
    modal: true,
  });
  const headingFont = SCENARIO_FONT.heading;
  const heading = uiWords(greeting ? SCENARIO_TEXT.greetings : SCENARIO_TEXT.status);
  const capitals = BRIEF_AT.headingCapitals[kind];
  win.add(
    atCapitals(paint, BRIEF_AT.headingX, capitals, heading, headingFont, SCENARIO_INK.heading),
    'heading',
  );
  if (greeting) {
    const { field } = BRIEF_AT;
    const x = BRIEF_AT.headingX + paint.width(headingFont, heading) + field.gap;
    const mayor = new EditField(
      x,
      field.y,
      field.right - x,
      field.h,
      cityNames().mayor,
      field.most,
    );
    mayor.change = (text) => {
      if (state.city && state.city.choices) {
        state.city.setChoices({ mayor: text });
        state.unsaved = true;
      }
    };
    win.add(mayor, 'mayor');
  }
  const [paperY, paperH] = BRIEF_AT.paper[kind];
  const dialog = s && s.dialog;
  const text = dialog ? scenarioWords(dialog.table, dialog.number, dialog.vars) : '';
  win.add(
    new ScenarioWords(
      paint,
      [BRIEF_AT.paper.x, paperY, BRIEF_AT.paper.w, paperH],
      text,
      BRIEF_AT.words,
    ),
    'words',
  );
  addFace(win, paint, ownPresenter(), s ? s.mood : PLAIN_MOOD, BRIEF_AT.face, BRIEF_AT.name);
  const [goalsX, goalsCapitals] = BRIEF_AT.goalsHeading;
  const goalsHeading = uiWords(SCENARIO_TEXT.goals);
  win.add(
    atCapitals(paint, goalsX, goalsCapitals, goalsHeading, headingFont, SCENARIO_INK.heading),
    'goalsHeading',
  );
  win.add(new GoalList(paint, BRIEF_AT.goals, goalsNow()), 'goals');
  Object.assign(win, { heading, text });
  return openScenarioWindow(win);
}

// Scenario Status, while a scenario runs and none of its windows is up.
function openStatus() {
  if (!scenarioScript() || !ui.desk || scenarioShown.open || !scenarioShown.scenario) {
    return null;
  }
  return openBrief('status');
}

// A pop-up message (cmdPopUpMsg): the presenter's role as the title (an adviser's), or a stock
// presenter's name; the yellow sign and the words on their paper; the face in the message's mood
// and the name; the tick.
function openPopup(event) {
  const paint = ui.desk.paint;
  const who = presenterOf(event.presenter, event.adviser);
  const win = new GameWindow({
    name: 'scenarioPopup',
    w: POPUP_AT.w,
    h: POPUP_AT.h,
    title: who.title,
    strip: POPUP_AT.strip,
    foot: POPUP_AT.foot,
    plates: POPUP_AT.plates,
    tick: true,
    modal: true,
  });
  const [px, py, pw, ph] = POPUP_AT.paper;
  win.add(new Paper(px, py, pw, ph), 'paper');
  const [signX, signY] = POPUP_AT.sign;
  win.add(new ScenarioPicture(signX, signY, UI_FILE.sys, POPUP_SIGN.number), 'sign');
  const text = scenarioWords(event.table, event.number, event.vars);
  win.add(new ScenarioWords(paint, POPUP_AT.words.box, text, POPUP_AT.words, true), 'words');
  addFace(win, paint, who, event.mood, POPUP_AT.face, POPUP_AT.name);
  Object.assign(win, { text, mood: event.mood, presenter: who });
  return openScenarioWindow(win);
}

// The results as the scenario ends (no X: one of the three ways on must be taken): the scenario's
// name as the title; "Scenario Completed!" and "Results for Mayor ..."; every rank, the one
// reached marked with the SimCity mark, the others greyed; the words the script gave last
// (cmdSetResultsDlgText); the face in the last mood given and the name; the three ways on, each
// its words over the round SimCity button.
function openResults(rank) {
  const paint = ui.desk.paint;
  const s = scenarioScript();
  const actions = scenarioShown.actions || {};
  const win = new GameWindow({
    name: 'scenarioResults',
    w: RESULTS_AT.w,
    h: RESULTS_AT.h,
    title: scenarioName(),
    strip: RESULTS_AT.strip,
    plates: RESULTS_AT.plates,
    shuts: false,
    stays: true,
    modal: true,
  });
  const ink = SCENARIO_INK;
  const [cx, cCapitals] = RESULTS_AT.completed;
  const completed = uiWords(SCENARIO_TEXT.completed);
  win.add(
    atCapitals(paint, cx, cCapitals, completed, SCENARIO_FONT.heading, ink.heading),
    'completed',
  );
  const { ranks } = RESULTS_AT;
  win.add(new Paper(...RESULTS_AT.ranksPaper), 'ranksPaper');
  const [rx, rCapitals] = RESULTS_AT.results;
  const forMayor = uiWords(SCENARIO_TEXT.results).replace('%YOURNAME%', cityNames().mayor || '');
  win.add(atCapitals(paint, rx, rCapitals, forMayor, SCENARIO_FONT.rank, ink.goal), 'forMayor');
  let top = ranks.y;
  const order = s ? [...s.ranks.keys()].sort((a, b) => a - b) : [];
  for (const number of order) {
    const named = s.ranks.get(number);
    const reached = number === rank;
    if (reached) {
      win.add(
        new ScenarioPicture(ranks.x + ranks.signX, top, UI_FILE.dialogs, GOAL_SIGNS.met.number),
        'mark',
      );
    }
    const words = scenarioWords(named.table, named.number);
    const label = atCapitals(
      paint,
      ranks.x + ranks.wordsX,
      top + ranks.capitals,
      words,
      SCENARIO_FONT.rank,
      reached ? ink.goal : ink.done,
    );
    win.add(label, 'rank' + number);
    top += reached ? ranks.reachedLine : ranks.line;
  }
  const said = s && s.results;
  const text = said ? scenarioWords(said.table, said.number, said.vars) : '';
  win.add(new ScenarioWords(paint, RESULTS_AT.paper, text, RESULTS_AT.words), 'words');
  addFace(win, paint, ownPresenter(), s ? s.mood : PLAIN_MOOD, RESULTS_AT.face, RESULTS_AT.name);
  const strip = { file: UI_FILE.dialogs, ...RESULTS_BUTTON };
  RESULTS_WAYS.forEach((way, index) => {
    const [bx, by, bw, bh] = RESULTS_AT.boxes[index];
    win.add(new Paper(bx, by, bw, bh), way + 'Box');
    const middle = bx + bw / 2;
    const lines = paint.wrap(
      SCENARIO_FONT.box,
      uiWords(SCENARIO_TEXT[way]),
      bw - RESULTS_AT.boxWords.room,
    );
    lines.forEach((line, j) => {
      const capitals = RESULTS_AT.boxWords.capitals + j * RESULTS_AT.boxWords.line;
      win.add(
        centredAt(paint, middle, capitals, line, SCENARIO_FONT.box, ink.goal),
        way + 'Words' + j,
      );
    });
    const go = () => {
      win.shut();
      if (actions[way]) {
        actions[way]();
      }
    };
    const x = Math.round(middle - RESULTS_BUTTON.w / 2);
    win.add(new StripButton(x, RESULTS_AT.button.y, strip, go), way);
  });
  Object.assign(win, { rank, text, ranksShown: order.length });
  return openScenarioWindow(win);
}

// Does one of the script's events.
function doEvent(event) {
  switch (event.kind) {
    case 'greeting':
      openBrief('greeting');
      break;
    case 'status':
      openBrief('status');
      break;
    case 'popup':
      openPopup(event);
      break;
    case 'camera':
      if (state.scene) {
        changeView(event.zoom, state.rot);
      }
      centreInFrame(event.x + 0.5, event.y + 0.5);
      break;
    case 'sound':
      playSound(event.sound);
      break;
    case 'speed':
      if (state.sim && state.sim.ready) {
        chooseSpeed(Math.max(0, Math.min(4, event.speed)));
      }
      freeSpeed(event.free);
      break;
    case 'ticker':
      postNamedHeadline(event.table, event.number, { vars: event.vars });
      break;
    case 'end':
      openResults(event.rank);
      break;
    default:
      break;
  }
}

// Whether an event puts up a window that waits to be answered.
const asks = (event) =>
  event.kind === 'popup' ||
  event.kind === 'end' ||
  event.kind === 'greeting' ||
  event.kind === 'status';

// Does what waits, in order, up to the next window (which waits to be put away).  What comes after
// a window is done with it, up to the next window, but for a move of the view that comes right
// before the next window, which goes with that one: on film (Frankfurtfest) the first site's
// message comes up with the view already there, where the script moves the view after the message;
// the Getting Started tutorial moves it before each of its messages, several in one day.
// **Estimate:** whether the game's messages wait for each other at all was not read.
function showNext() {
  while (scenarioShown.queue.length && !scenarioShown.open && ui.desk) {
    doEvent(scenarioShown.queue.shift());
    if (!scenarioShown.open) {
      continue;
    }
    const queue = scenarioShown.queue;
    while (queue.length && !asks(queue[0])) {
      if (queue[0].kind === 'camera' && queue[1] && asks(queue[1])) {
        break;
      }
      doEvent(queue.shift());
    }
  }
}

// What a day of the script showed (page.dayRan, result.scenario): it waits its turn.
export function scenarioNews(events) {
  if (!events || !scenarioShown.scenario) {
    return;
  }
  scenarioShown.queue.push(...events);
  showNext();
}

// Starts the scenario of the city just opened, as the game's scenario layer does as a file opens
// (SCENARIO.DLL 0x10007ed0): an .SNR file (`fromScenario`) starts its scenario afresh; another
// city file that carries a scenario's records carries on from the state it kept
// (city/scenario-state.js), or starts afresh where it kept none.  Afresh: the script's first
// moment, its headlines on the ticker, then the greeting and what the script showed with it.
// Carried on: the headlines, the speed lock as saved, then Scenario Status where the greeting
// would be (the layer's start message says which, 0x1000a9d9, and 0x10006984 opens the one window
// in its greeting mode or not).  Returns whether a scenario began.
export function beginScenario(fromScenario) {
  scenarioShown.scenario = null;
  scenarioShown.queue = [];
  freeSpeed(true);
  const sim = state.sim;
  const scenario = sim && sim.ready && state.city ? readScenario(state.city.ixf) : null;
  if (!scenario) {
    return false;
  }
  const saved = fromScenario ? null : readScenarioState(state.city.ixf);
  scenarioShown.scenario = scenario;
  addHeadlineLines([...scenario.ticker.values()]);
  if (saved) {
    sim.resumeScenario(scenario, saved);
    freeSpeed(saved.free);
    scenarioShown.queue.push({ kind: 'status' });
  } else {
    const first = sim.startScenario(scenario);
    scenarioShown.queue.push({ kind: 'greeting' }, ...first);
  }
  showNext();
  return true;
}

// The scenario is no longer on show (the city closed): the speed is the player's again.
export function endScenario() {
  scenarioShown.scenario = null;
  scenarioShown.queue = [];
  scenarioShown.open = false;
  freeSpeed(true);
}

// Whether one of the scenario's windows is up, which the city waits for.
export const scenarioWaits = () => scenarioShown.open;

// Whether a scenario runs in the open city.
const scenarioOn = () => !!scenarioScript();

// Connects Scenario Status and the ticker's words for the scenarios' headlines.  `actions` are what
// the results' three buttons do: { replay, another, menu } (game/files/file-commands.js).
export function wireScenarios(actions) {
  scenarioShown.actions = actions;
  onCommand(...SCENARIO_COMMANDS.status, openStatus, () => scenarioOn() && !scenarioShown.open);
  ticker.wordsOf = (table, number, names) =>
    scenarioShown.scenario ? scenarioWords(table, number, names && names.vars) : '';
  const waitedBefore = clock.waits;
  clock.waits = () => !!(waitedBefore && waitedBefore()) || scenarioWaits();
}
