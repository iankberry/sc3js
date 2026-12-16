// Scenarios on the game page in the game's windows (docs/systems/SCENARIO-NOTES.md;
// game/start/scenario-window.js, sim/scenario/scenario.js), at device scale 2 with the pointer
// between pixels.
//  1. Scenario Status cannot be used with no scenario open.
//  2. Play Scenario opens the Load window as the game's Load Scenario, in the Scenarios folder,
// with
//     the chosen scenario's picture (163 x 152), its description on paper under it and the author,
//     and no Show City Stats.
//  3. Frankfurtfest opens with its greeting: the scenario's name as the title, "Greetings Mayor:"
//     and the mayor's name in a field (typing in it changes the city's mayor), the words the script
//     gave with its figure put in, the City Planner's face and name, "Scenario Goals:" and its
// three
//     goals, none met.
//  4. Put away by its tick, the script's speed is the clock's (3) and the player's to change; a day
//     on, the City Planner's first message comes up titled with the role, with the yellow sign and
//     the planner's face, the view gone to the first site at the script's zoom, and the city waits.
//  5. Scenario Status: its heading, no field, the goals; a goal met shows as met.  City Options is
//     off while the scenario runs.
//  6. The scenario's own headlines go on the ticker in its words.
//  7. A speed the script holds: the bar's speed controls are off and a click on them does nothing;
//     given back, they work again.
//  8. Saved partway into the browser's library and opened from there, the scenario carries on: no
//     greeting but Scenario Status, the goal met still met, the script's variables, its place and
//     its speed lock as they were (the bar's speed controls off).
//  9. The scenario's end: the results with no X, every rank with the SimCity mark on the one
//     reached, the three ways on each with its words and button; Return to Main Menu closes the
//     city and brings the opening screens back.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-scenarios.mjs [page]
/* global CITY_OPTIONS_COMMAND, SCENARIO_COMMANDS, clock, loadChosenCity, loadFromFolder, runCommand, saveToLibrary, scenarioNews, ticker */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
});
await p.goto('http://localhost:8765/' + page_ + '?still');
await p.waitForFunction(
  () =>
    window.sc3kui &&
    window.sc3kui.desk &&
    window.sc3kui.desk.find('opening') &&
    window.sc3k.cities.some((c) => /\.snr$/i.test(c.path)),
  null,
  { timeout: 120000 },
);
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const tree = () => p.evaluate(() => (window.sc3kui.desk.draw(), window.sc3kui.desk.tree()));
const piece = async (name) => (await tree()).find((w) => w.name === name);
const middle = (c) => [c.x + Math.floor(c.w / 2) + 0.25, c.y + Math.floor(c.h / 2) + 0.25];
const ui = (number) =>
  p.evaluate((n) => window.sc3kui.desk.paint.art.text('sestringsui', n), number);
const control = (win, name) => win && win.controls.find((c) => c.name === name);
// Clicks a control of a window on show.
const click = async (windowName, name) => {
  const button = control(await piece(windowName), name);
  await p.mouse.click(...middle(button));
  await frame();
};
const art = (table, n) =>
  p.evaluate(([t, k]) => window.sc3kui.desk.paint.art.text(t, k), [table, n]);

// ----- 1. no scenario -----
const before = await p.evaluate(() => runCommand(...SCENARIO_COMMANDS.status));
check(!before, 'with no scenario open Scenario Status does nothing', before);

// ----- 2. Load Scenario -----
await p.evaluate(() => loadFromFolder('scenario'));
await p.waitForTimeout(1500);
const load = await piece('load');
const title = await ui(2);
const files = control(load, 'files');
const rows = files ? files.words.split('\n').filter((t) => t) : [];
const map = control(load, 'map');
const description = load ? load.controls.filter((c) => /^description/.test(c.name)) : [];
const author = control(load, 'author');
const authorWord = await ui(0x2c0);
const folders = control(load, 'folders');
check(
  load &&
    load.title === title &&
    rows.length === 13 &&
    folders.words.split('\n').pop() === 'Scenarios' &&
    map.value === '163 x 152' &&
    map.x - load.x === 11 &&
    description[0].words &&
    description[0].y < load.y + 245 &&
    author.words.startsWith(authorWord + ' ') &&
    !control(load, 'stats'),
  'Load Scenario: the Scenarios folder, 13 scenarios, the picture, the description under it, the author, no Show City Stats',
  [load && load.title, rows.length, map && map.value, description.map((c) => c.words), author],
);

// ----- 3. the greeting -----
const index = rows.indexOf('Frankfurtfest') + 1;
await p.evaluate(
  (i) =>
    window.sc3kui.desk
      .find('load')
      .controls.find((c) => c.name === 'files')
      .twice(i),
  index,
);
await p.waitForFunction(
  () => window.sc3k.sim && window.sc3k.sim.scenario && window.sc3kui.desk.find('scenarioGreeting'),
  null,
  { timeout: 120000 },
);
await frame();
const greeting = await piece('scenarioGreeting');
const table = await p.evaluate(() => window.sc3k.sim.scenario.scenario.table);
const name = await p.evaluate((t) => window.sc3kui.desk.paint.art.textOf(t, 1), table);
const mayorBefore = await p.evaluate(() => window.sc3k.city.choices.mayor);
const goals = control(greeting, 'goals');
const goalLines = goals ? goals.words.split('\n') : [];
check(
  greeting &&
    greeting.title === name &&
    control(greeting, 'heading').words === (await ui(3)) &&
    control(greeting, 'mayor').words === mayorBefore &&
    control(greeting, 'words').words.length > 50 &&
    !control(greeting, 'words').words.includes('%') &&
    control(greeting, 'face') &&
    control(greeting, 'name').words === (await art('sc3stringswindow', 0x156)) &&
    control(greeting, 'goalsHeading').words === (await ui(4)) &&
    goalLines.length === 3 &&
    goalLines.every((line) => line.startsWith('- ')),
  "the greeting: the name, Greetings Mayor and the mayor's field, the words with their figure, the planner, the goals",
  [greeting && greeting.title, mayorBefore, goalLines],
);
await click('scenarioGreeting', 'mayor');
await p.keyboard.type('Q');
const mayorTyped = await p.evaluate(() => window.sc3k.city.choices.mayor);
await p.keyboard.press('Backspace');
const mayorAfter = await p.evaluate(() => window.sc3k.city.choices.mayor);
check(
  mayorTyped === mayorBefore + 'Q' && mayorAfter === mayorBefore,
  "typing in the greeting's field changes the city's mayor",
  [mayorBefore, mayorTyped, mayorAfter],
);

// ----- 4. the first message -----
const camBefore = await p.evaluate(() => ({ ...window.sc3k.cam }));
await click('scenarioGreeting', 'ok');
const speed = await p.evaluate(() => window.sc3k.speed);
const barFree = await p.evaluate(
  () => !window.sc3kui.desk.find('infobar').controls.find((c) => c.name === 'speed4').disabled,
);
check(
  speed === 3 && barFree,
  "put away, the clock runs at the script's speed, the player's to change",
  [speed, barFree],
);
await p.waitForFunction(() => window.sc3kui.desk.find('scenarioPopup'), null, { timeout: 60000 });
await frame();
const first = await piece('scenarioPopup');
const planner = await art('sc3stringswindow', 0x6d);
const view = await p.evaluate(() => {
  const s = window.sc3k;
  return { zoom: s.zoom, cam: { ...s.cam }, date: s.sim.date, waits: clock.waits() };
});
await p.waitForTimeout(1500);
const later = await p.evaluate(() => window.sc3k.sim.date);
check(
  first &&
    first.title === planner &&
    control(first, 'sign').value === 0x42e55fd5 &&
    control(first, 'face') &&
    control(first, 'words').words.length > 20 &&
    view.zoom === 3 &&
    (view.cam.x !== camBefore.x || view.cam.y !== camBefore.y) &&
    view.waits &&
    later.d === view.date.d,
  "a day on: the City Planner's message with the sign and the planner's face, the view at the first site at zoom 3, the city waits",
  [first && first.title, view, later],
);
await click('scenarioPopup', 'ok');

// ----- 5. Scenario Status, City Options -----
await p.evaluate(() => runCommand(...SCENARIO_COMMANDS.status));
await frame();
let status = await piece('scenarioStatus');
check(
  status &&
    status.title === name &&
    control(status, 'heading').words === (await ui(5)) &&
    !control(status, 'mayor') &&
    control(status, 'goals')
      .words.split('\n')
      .every((line) => line.startsWith('- ')),
  'Scenario Status: its heading, no field, the goals, none met yet',
  status && control(status, 'goals').words,
);
await click('scenarioStatus', 'ok');
await p.evaluate(() => {
  [...window.sc3k.sim.scenario.goals.values()][0].met = 1;
  runCommand(...SCENARIO_COMMANDS.status);
});
await frame();
status = await piece('scenarioStatus');
const metLines = status ? control(status, 'goals').words.split('\n') : [];
check(
  metLines[0].startsWith('+ ') && metLines[1].startsWith('- '),
  'a goal met shows as met',
  metLines,
);
await click('scenarioStatus', 'ok');
await p.evaluate(() => ([...window.sc3k.sim.scenario.goals.values()][0].met = 0));
const options = await p.evaluate(() => runCommand(CITY_OPTIONS_COMMAND, 0));
check(!options, 'City Options is off while the scenario runs', options);

// ----- 6. the scenario's headlines -----
const headline = await p.evaluate((t) => {
  const kept = window.sc3k.sim.scenario.scenario.ticker;
  const line = [...kept.values()][0];
  scenarioNews([{ kind: 'ticker', table: t, number: line.number, vars: null }]);
  const text = ticker.wordsOf(t, line.number, null);
  const queued = ticker.news.queues.some((q) => q.some((item) => item.table === t));
  return { text, queued };
}, table);
check(
  headline.queued && headline.text && !headline.text.includes('%'),
  "the scenario's own headline waits on the ticker in its words",
  headline,
);

// ----- 7. a speed the script holds -----
await p.evaluate(() => scenarioNews([{ kind: 'speed', speed: 2, free: false }]));
await frame();
await click('infobar', 'speed4');
const held = await p.evaluate(() => ({
  speed: window.sc3k.speed,
  off: window.sc3kui.desk.find('infobar').controls.find((c) => c.name === 'speed4').disabled,
}));
await p.evaluate(() => scenarioNews([{ kind: 'speed', speed: 2, free: true }]));
await frame();
await click('infobar', 'speed4');
const freed = await p.evaluate(() => window.sc3k.speed);
check(
  held.speed === 2 && held.off && freed === 4,
  'a speed the script holds cannot be changed on the bar; given back, it can',
  [held, freed],
);

// ----- 8. saving partway -----
const keptBefore = await p.evaluate(async () => {
  const s = window.sc3k.sim.scenario;
  [...s.goals.values()][0].met = 1;
  s.vars[300] = 4242;
  s.free = false;
  scenarioNews([{ kind: 'speed', speed: 2, free: false }]);
  await saveToLibrary('Scenario partway');
  return { at: s.at, minutes: s.minutes, index: window.sc3k.cityIndex };
});
await p.evaluate((i) => loadChosenCity(i), keptBefore.index);
await p.waitForFunction(
  () => window.sc3kui.desk.find('scenarioStatus') || window.sc3kui.desk.find('scenarioGreeting'),
  null,
  { timeout: 60000 },
);
await frame();
const resumed = await p.evaluate(() => {
  const s = window.sc3k.sim.scenario;
  return {
    greeting: !!window.sc3kui.desk.find('scenarioGreeting'),
    status: !!window.sc3kui.desk.find('scenarioStatus'),
    met: [...s.goals.values()].map((g) => g.met),
    mark: s.vars[300],
    at: s.at,
    minutes: s.minutes,
    off: window.sc3kui.desk.find('infobar').controls.find((c) => c.name === 'speed4').disabled,
  };
});
const resumedStatus = await piece('scenarioStatus');
check(
  !resumed.greeting &&
    resumed.status &&
    resumedStatus.title === name &&
    control(resumedStatus, 'goals').words.split('\n')[0].startsWith('+ ') &&
    resumed.met[0] === 1 &&
    resumed.mark === 4242 &&
    resumed.at === keptBefore.at &&
    resumed.minutes === keptBefore.minutes &&
    resumed.off,
  'saved partway and opened again: Scenario Status, not the greeting; the goal met, the variables, the place and the speed lock kept',
  [resumed, keptBefore],
);
await click('scenarioStatus', 'ok');
await p.evaluate(() => scenarioNews([{ kind: 'speed', speed: 2, free: true }]));

// ----- 9. the end -----
await p.evaluate(() => scenarioNews([{ kind: 'end', rank: 1 }]));
await frame();
const end = await piece('scenarioResults');
const ranks = await p.evaluate(() => {
  const s = window.sc3k.sim.scenario;
  return [...s.ranks.keys()]
    .sort((a, b) => a - b)
    .map((k) => {
      const rank = s.ranks.get(k);
      return { k, words: window.sc3kui.desk.paint.art.textOf(rank.table, rank.number) };
    });
});
const rankLabels = end ? end.controls.filter((c) => /^rank\d/.test(c.name)) : [];
const reached = control(end, 'rank1');
const others = rankLabels.filter((c) => c.name !== 'rank1');
const ways = [await ui(8), await ui(9), await ui(0xa)];
const boxWords = ['replay', 'another', 'menu'].map((way) =>
  end.controls
    .filter((c) => c.name.startsWith(way + 'Words'))
    .map((c) => c.words)
    .join(' '),
);
check(
  end &&
    end.title === name &&
    !control(end, 'close') &&
    control(end, 'completed').words === (await ui(7)) &&
    rankLabels.length === ranks.length &&
    reached.words === ranks[0].words &&
    control(end, 'mark') &&
    others.every((c) => c.colour !== reached.colour) &&
    JSON.stringify(boxWords) === JSON.stringify(ways) &&
    ['replay', 'another', 'menu'].every((way) => control(end, way)),
  'the results: no X, Scenario Completed, every rank with the mark on the one reached, the three ways on',
  [end && end.title, rankLabels.map((c) => c.words), boxWords, ways],
);
await click('scenarioResults', 'menu');
await p.waitForTimeout(500);
const after = await p.evaluate(() => ({
  city: !!window.sc3k.city,
  opening: !!window.sc3kui.desk.find('opening'),
}));
check(
  !after.city && after.opening,
  'Return to Main Menu: the city goes, the opening screens come back',
  after,
);

check(errs.length === 0, 'no errors on the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
