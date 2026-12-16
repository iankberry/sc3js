// The sandbox's rules: the game's mechanics around the simulation, each behind a switch on the
// side panel's Rules tab.  The simulation itself always runs by the game's rules; these are what
// the game puts in the player's way.  Off, the page is a sandbox: nothing costs anything, every
// building can be placed whatever the year, no petitioner waits for an answer, the engineers
// build without asking and no disaster comes by itself.  The switches are kept in the browser;
// ?game in the address turns every one on for that visit (the browser tests open the page so).
import { extensionOn, extensionsOf, setExtension, syncExtensions } from '../app/extensions.js';
import { state } from '../app/state.js';
import { $ } from './state.js';

// The key the switches are kept under in the browser's local storage.
const RULES_KEY = 'sc3k-viewer-rules';

// Every switch: its id, its words, and a line on what it does when on.
export const RULES = [
  {
    id: 'money',
    name: 'Money',
    about:
      'Building costs the city’s funds at the game’s prices, and is refused when they run out.',
  },
  {
    id: 'inventions',
    name: 'Inventions by the year',
    about:
      'Power plants, water and garbage buildings, the subway and highways come only once invented. ' +
      'Turning this on takes effect when a city is next opened.',
  },
  {
    id: 'rewards',
    name: 'Rewards and petitioners',
    about:
      'Rewards, business deals and landmarks are built only once offered, and petitioners wait ' +
      'for an answer.',
  },
  {
    id: 'ask',
    name: 'Engineers ask first',
    about: 'Bridges, tunnels and connections to a neighbour wait for a yes.',
  },
  {
    id: 'disasters',
    name: 'Disasters by themselves',
    about:
      'Fires break out now and then, riots where too many are out of work, and storms, ' +
      'earthquakes and the rest come with warnings in the news first.',
  },
];

// Whether each switch is on now.
export const rules = {
  money: false,
  inventions: false,
  rewards: false,
  ask: false,
  disasters: false,
};

// The page opened with ?game: every switch on, and nothing kept.
const gameRules = /[?&]game\b/.test(location.search);

// Reads the kept switches (or turns all on for ?game) and sets the page's state from them, before
// any city opens.
export function readRules() {
  let kept = {};
  if (gameRules) {
    for (const rule of RULES) {
      kept[rule.id] = true;
    }
  } else {
    try {
      kept = JSON.parse(localStorage.getItem(RULES_KEY) || '{}') || {};
    } catch {
      kept = {};
    }
  }
  for (const rule of RULES) {
    rules[rule.id] = kept[rule.id] === true;
  }
  state.free = !rules.money;
  // ?invented asks for everything invented whatever the switch says
  state.invented = state.invented || !rules.inventions;
  state.disasters = rules.disasters;
}

// Keeps the switches in the browser, unless the page was opened with ?game.
function keepRules() {
  if (gameRules) {
    return;
  }
  try {
    localStorage.setItem(RULES_KEY, JSON.stringify(rules));
  } catch {
    // a browser that keeps nothing still has the switches for this visit
  }
}

// What the page does when a switch changes: set from controls.js, so that this module needs none
// of the page's other parts.
export const ruleHooks = { changed() {} };

// Turns a switch on or off and applies it to the open city.
export function setRule(id, on) {
  rules[id] = on;
  keepRules();
  applyRules();
  ruleHooks.changed(id);
  showRules();
}

// Applies the switches to the open city: its editor's prices and offers, its simulation's
// inventions and disasters.  Called when a switch changes and when a city opens.
export function applyRules() {
  state.free = !rules.money;
  state.disasters = rules.disasters;
  const editor = state.editor;
  const sim = state.sim;
  if (editor) {
    editor.free = state.free;
    // the simulation puts its own test in when it starts (sim/sim.js); the sandbox takes it out
    if (sim && sim.ready && sim.whyNotOffered) {
      editor.offered = rules.rewards ? (item) => sim.whyNotOffered(item) : null;
    }
  }
  if (sim) {
    sim.disasters = state.disasters;
    if (!rules.inventions && sim.inventions && sim.inventAll) {
      state.invented = true;
      sim.inventAll();
      sim.inventedBy = null;
    }
  }
}

// Builds the Rules tab's switches, once.
export function wireRules() {
  const box = $('rules');
  for (const rule of RULES) {
    const row = document.createElement('label');
    row.className = 'rule';
    const words = document.createElement('span');
    words.textContent = rule.name;
    const about = document.createElement('small');
    about.textContent = rule.about;
    words.appendChild(about);
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.id = 'rule-' + rule.id;
    input.onchange = () => {
      setRule(rule.id, input.checked);
      input.blur();
    };
    row.append(words, input);
    box.appendChild(row);
  }
  const all = (on) => () => {
    for (const rule of RULES) {
      rules[rule.id] = on;
    }
    keepRules();
    applyRules();
    ruleHooks.changed('');
    showRules();
  };
  // the pieces beyond the game: kept in the settings both pages share (app/settings.js)
  for (const one of extensionsOf('viewer')) {
    const row = document.createElement('label');
    row.className = 'rule';
    const words = document.createElement('span');
    words.textContent = one.name;
    const about = document.createElement('small');
    about.textContent = one.about;
    words.appendChild(about);
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.id = 'ext-' + one.id;
    input.onchange = () => {
      setExtension(one.id, input.checked);
      syncExtensions();
      ruleHooks.changed('ext');
      showRules();
      input.blur();
    };
    row.append(words, input);
    $('extensions').appendChild(row);
  }
  $('rules-sandbox').onclick = all(false);
  $('rules-game').onclick = all(true);
  showRules();
}

// Sets the switches as the rules stand.  The money switch cannot be turned on where the game's
// price list or the city's funds are missing, and disasters cannot be switched off while one is
// under way (the manual, p. 108).
export function showRules() {
  const noPrices = !!(
    state.assets &&
    (!state.assets.costs || (state.city && state.city.funds === null))
  );
  for (const rule of RULES) {
    const input = $('rule-' + rule.id);
    if (input) {
      input.checked = rules[rule.id];
    }
  }
  const money = $('rule-money');
  if (money) {
    money.disabled = noPrices;
    money.parentNode.title = noPrices
      ? !state.assets.costs
        ? 'The price list (Apps/Sys/SYS.PAK) was not in the folder you chose, so nothing costs anything.'
        : 'This city file holds no funds, so nothing costs anything.'
      : '';
  }
  const sim = state.sim;
  const disasters = $('rule-disasters');
  if (disasters) {
    disasters.disabled = !!(
      sim &&
      sim.ready &&
      (sim.fires.length > 0 || sim.riots.length > 0 || sim.stormy())
    );
  }
  for (const one of extensionsOf('viewer')) {
    $('ext-' + one.id).checked = extensionOn(one.id);
  }
  const sandbox = RULES.every((rule) => !rules[rule.id]);
  const game = RULES.every((rule) => rules[rule.id]);
  $('rules-sandbox').setAttribute('aria-pressed', String(sandbox));
  $('rules-game').setAttribute('aria-pressed', String(game));
}
