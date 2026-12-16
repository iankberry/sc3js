// The side panel: its tabs (Inspect, Layers, City, Events, Rules), the button that shows or hides
// it, the Layers tab's overlays (the game's data maps laid over the city: app/data-maps.js draws
// them, app/view.js lays them on), and the Events tab's list of what happened.
import {
  CITY_LAYERS,
  DATA_GREY,
  MAP_PALETTE,
  POLLUTION_KINDS,
  cityColour,
} from '../app/data-maps.js';
import { state } from '../app/state.js';
import { setScene } from '../app/view.js';
import { dateOf } from '../city/calendar.js';
import { $ } from './state.js';

// The words for each overlay, in the order of the game's View City Layers list.
const LAYER_WORDS = {
  aura: 'Aura (how people feel)',
  crime: 'Crime',
  density: 'Population density',
  power: 'Power',
  fire: 'Fire cover',
  value: 'Land value',
  pollution: 'Pollution',
  traffic: 'Traffic',
  water: 'Water',
};

// The overlays the sandbox offers: the game's View City Layers list, and the water map of its
// Data Map window, which the city view can show as well.
const OVERLAYS = [...CITY_LAYERS, 'water'];

// The words at the two ends of an overlay's key, from the least to the most.
const KEY_WORDS = {
  aura: ['unhappy', 'happy'],
  power: ['powered', 'not powered'],
  water: ['watered', 'not watered'],
};

// How many colours each of the game's palettes has (app/data-maps.js).
const PALETTE_ROWS = 32;

const POLLUTION_WORDS = { air: 'Air', water: 'Water', garbage: 'Garbage' };

// How many lines the Events tab keeps.
const EVENTS_MOST = 200;

// What a tab shows as it opens: set by controls.js for the tabs that fill themselves.
export const tabFills = {};

// Opens a tab of the side panel (showing the panel if it was hidden).
export function showTab(id) {
  showDock(true);
  for (const tab of document.querySelectorAll('#tabs [role=tab]')) {
    const on = tab.dataset.tab === id;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    $('pane-' + tab.dataset.tab).hidden = !on;
  }
  if (tabFills[id]) {
    tabFills[id]();
  }
}

// The tab open now.
export const tabOpen = () => {
  const tab = document.querySelector('#tabs [aria-selected=true]');
  return tab && !$('bar').classList.contains('nodock') ? tab.dataset.tab : '';
};

// Shows or hides the side panel.
export function showDock(on) {
  $('bar').classList.toggle('nodock', !on);
  $('dockbtn').setAttribute('aria-pressed', String(on));
}

// Lays one of the data maps over the city, or none ('').
export function setOverlay(layer, kind = state.pollutionKind) {
  state.cityLayer = layer;
  state.pollutionKind = kind;
  for (const input of document.querySelectorAll('#overlays input')) {
    input.checked = input.value === layer;
  }
  for (const input of document.querySelectorAll('#pollkinds input')) {
    input.checked = input.value === kind;
  }
  $('pollkinds').hidden = layer !== 'pollution';
  showKey(layer);
  if (state.city) {
    setScene();
  }
}

// The key under the overlays: the overlay's colours from the least to the most, in the game's
// own tables; lots the map gives nothing keep the tables' grey.
export function showKey(layer = state.cityLayer) {
  const key = $('layerkey');
  key.hidden = !layer || !state.assets;
  if (key.hidden) {
    return;
  }
  const kind = MAP_PALETTE[layer];
  const two = kind === 'power' || kind === 'water';
  // the blues and the aura's colours start from the most (index 0), the reds from the least
  const order = [];
  for (let i = 0; i < (two ? 2 : PALETTE_ROWS); i++) {
    order.push(two || kind === 'red' ? i : PALETTE_ROWS - 1 - i);
  }
  const strip = $('keystrip');
  strip.replaceChildren(
    ...order.map((i) => {
      const colour = cityColour(state.assets, layer, i) || DATA_GREY;
      const cell = document.createElement('i');
      cell.style.background = 'rgb(' + colour.join(',') + ')';
      return cell;
    }),
  );
  const [least, most] = KEY_WORDS[layer] || ['least', 'most'];
  $('keyleast').textContent = least;
  $('keymost').textContent = most;
}

// A radio button with its words.
function radio(name, value, words, pick) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = name;
  input.value = value;
  input.onchange = () => {
    pick(value);
    input.blur();
  };
  label.append(input, ' ' + words);
  return label;
}

// Connects the tabs, the panel's button and the Layers tab's overlays.
export function wireDock() {
  const tabs = [...document.querySelectorAll('#tabs [role=tab]')];
  for (const tab of tabs) {
    tab.onclick = () => showTab(tab.dataset.tab);
    // the arrow keys move along the tabs, as a tab list's do
    tab.onkeydown = (event) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (step) {
        const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
        showTab(next.dataset.tab);
        next.focus();
        event.preventDefault();
        event.stopPropagation();
      }
    };
  }
  $('dockbtn').onclick = (event) => {
    showDock($('bar').classList.contains('nodock'));
    event.target.blur();
  };
  const overlays = $('overlays');
  overlays.appendChild(radio('overlay', '', 'None', (v) => setOverlay(v)));
  for (const layer of OVERLAYS) {
    overlays.appendChild(
      radio('overlay', layer, LAYER_WORDS[layer] || layer, (v) => setOverlay(v)),
    );
  }
  for (const kind of POLLUTION_KINDS) {
    $('pollkinds').appendChild(
      radio('pollkind', kind, POLLUTION_WORDS[kind], (v) => setOverlay('pollution', v)),
    );
  }
  setOverlay(state.cityLayer);
  for (const button of document.querySelectorAll('#logkinds button')) {
    button.onclick = () => showLogKind(button.dataset.kind);
  }
  showTab('inspect');
}

// The month an overlay was last drawn for: it is drawn again as each month begins, as the game's
// data maps change no faster (app/view.js keys its colours by the month).
let overlayMonth = -1;

// A day ran: the overlay is drawn again when a month has begun.
export function overlayDay() {
  const sim = state.sim;
  const month = sim && sim.ready ? sim.date.y * 12 + sim.date.m : -1;
  if (month !== overlayMonth) {
    overlayMonth = month;
    if (state.cityLayer && !state.under && state.city) {
      setScene();
    }
  }
}

// Adds a line to the Events tab: what happened, on the city's date.  `kind` is 'disaster' for a
// disaster or a power plant that broke down, 'news' for the rest; the tab's buttons show one kind.
export function logEvent(text, kind = 'news') {
  const sim = state.sim;
  const day = sim && sim.ready ? sim.day : state.city && state.city.day;
  const dt = day === null || day === undefined ? null : dateOf(day);
  const line = document.createElement('li');
  const when = document.createElement('time');
  when.textContent = dt ? dt.m + '/' + dt.d + '/' + dt.y : '';
  const what = document.createElement('span');
  what.textContent = text;
  line.dataset.kind = kind;
  line.append(when, what);
  const log = $('log');
  log.prepend(line);
  while (log.children.length > EVENTS_MOST) {
    log.lastChild.remove();
  }
}

// Shows the lines of one kind in the Events tab, or all ('').
function showLogKind(kind) {
  for (const button of document.querySelectorAll('#logkinds button')) {
    button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
  }
  $('log').dataset.only = kind;
}

// Empties the Events tab (another city was opened).
export function clearLog() {
  $('log').replaceChildren();
}
