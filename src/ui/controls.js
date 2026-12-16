// The buttons, tick boxes and menus of the bar.
import { state, underView } from '../app/state.js';
import { changeView, setScene } from '../app/view.js';
import { extensionOn } from '../app/extensions.js';
import { ZONES } from '../edit/tables.js';
import { showSound, wireSound } from './audio.js';
import { showBudget } from './budget.js';
import { chooseSpeed, showClock, stepClock } from './clock.js';
import {
  lightFire,
  startLocusts,
  startToxic,
  startUfo,
  startJunk,
  startQuake,
  startRiot,
  startTornado,
  startWhirlpool,
} from './disasters.js';
import { wireFolder } from './folder.js';
import { HIGHWAY_KINDS } from '../app/highway-tool.js';
import { UNDER_TOOLS } from '../app/tool-preview.js';
import { openCity } from './loading.js';
import { showNeighbors } from './neighbor-window.js';
import { showLaws } from './ordinance-window.js';
import { closeQuery } from './query-window.js';
import { showTab, tabFills, wireDock } from './dock.js';
import { showPetition } from './petitions.js';
import { filterPicker, markRewards } from './picker.js';
import { ruleHooks, wireRules } from './rules.js';
import { wireInspect } from './inspect.js';
import { showSim, showTrends, wireTrends } from './sim-panel.js';
import { $ } from './state.js';
import { SUBWAY_KINDS, redo, refreshPreview, saveCity, setTool, undo } from './tools.js';

// Asks before leaving a city with changes that are not saved.
export const leaveOk = () =>
  !state.unsaved || confirm('This city has changes that are not saved. Leave it anyway?');

// Connects the page's buttons, boxes and lists to what they do.
export function wireControls() {
  $('zin').onclick = () => changeView(state.zoom + 1, state.rot);
  $('zout').onclick = () => changeView(state.zoom - 1, state.rot);
  $('rl').onclick = () => changeView(state.zoom, state.rot - 1);
  $('rr').onclick = () => changeView(state.zoom, state.rot + 1);
  $('zones').onchange = (event) => {
    state.zones = event.target.checked;
    if (state.scene) {
      setScene();
    }
  };
  $('grid').onchange = (event) => {
    state.grid = event.target.checked;
    if (state.scene) {
      setScene();
    }
  };
  $('moving').checked = state.moving;
  $('moving').onchange = (event) => {
    state.moving = event.target.checked;
    state.dirty = true;
    event.target.blur();
  };
  // Going underground, coming up, or changing between the pipes' view and the subway's: a tool
  // that does not work in the view now on is put down.
  const changeUnder = () => {
    const view = underView();
    const fits =
      state.tool === 'look' ||
      (state.tool === 'pipe' && view === 'pipes') ||
      (state.tool === 'subway' && view === 'subway') ||
      (state.tool !== 'pipe' && state.tool !== 'subway' && (!view || UNDER_TOOLS[state.tool]));
    if (!fits) {
      setTool('look');
    }
    if (state.query && state.query.under !== view) {
      closeQuery();
    }
    if (state.scene) {
      setScene();
    }
    refreshPreview();
  };
  $('under').onchange = (event) => {
    state.under = event.target.checked;
    changeUnder();
  };
  $('underkind').value = state.underKind;
  $('underkind').onchange = (event) => {
    state.underKind = event.target.value;
    event.target.blur();
    changeUnder();
  };
  $('city').onchange = (event) => {
    if (leaveOk()) {
      openCity(state.cities[+event.target.value]);
    } else {
      event.target.selectedIndex = state.cityIndex;
    }
  };
  wireFolder();
  $('cityfile').onchange = (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (file && leaveOk()) {
      $('city').selectedIndex = -1;
      openCity({ path: file.name, read: () => file.arrayBuffer() });
    }
  };
  for (const b of document.querySelectorAll('#tools button[data-tool]')) {
    b.onclick = () => {
      setTool(b.dataset.tool);
      b.blur();
    };
  }
  fillZones();
  $('zonekind').onchange = () => {
    pickZone();
    $('zonekind').blur();
    refreshPreview();
  };
  $('terrainkind').onchange = () => {
    setTool($('terrainkind').value);
    $('terrainkind').blur();
  };
  {
    const select = $('subwaykind');
    for (const [value, label] of SUBWAY_KINDS) {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = label;
      select.appendChild(o);
    }
    select.onchange = () => {
      state.subwayKind = +select.value;
      state.stroke = null;
      select.blur();
      refreshPreview();
    };
  }
  {
    const select = $('highwaykind');
    for (const [value, label] of HIGHWAY_KINDS) {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = label;
      select.appendChild(o);
    }
    select.onchange = () => {
      state.highwayKind = +select.value;
      state.stroke = null;
      select.blur();
      refreshPreview();
    };
  }
  $('undo').onclick = (event) => {
    undo();
    event.target.blur();
  };
  $('redo').onclick = (event) => {
    redo();
    event.target.blur();
  };
  $('save').onclick = (event) => {
    saveCity();
    event.target.blur();
  };
  $('psearch').oninput = filterPicker;
  for (const b of document.querySelectorAll('#clock button')) {
    b.onclick = () => {
      chooseSpeed(+b.dataset.speed);
      b.blur();
    };
  }
  // the game's Disasters menu: the one picked starts, and the menu goes back to its title
  const starts = {
    fire: lightFire,
    tornado: startTornado,
    earthquake: startQuake,
    riot: startRiot,
    whirlpool: startWhirlpool,
    locusts: startLocusts,
    toxic: startToxic,
    ufo: startUfo,
    junk: startJunk,
  };
  $('disasterpick').onchange = (event) => {
    const start = starts[event.target.value];
    event.target.value = '';
    event.target.blur();
    if (start) {
      start();
    }
  };
  $('qclose').onclick = () => closeQuery();
  // the City tab's three parts, each shown or put away by its button; any of them may be open at
  // once, one under another
  const parts = [
    ['budgetbtn', 'budget', showBudget],
    ['lawsbtn', 'laws', showLaws],
    ['nbbtn', 'neighbors', showNeighbors],
  ];
  for (const [button, id, fill] of parts) {
    $(button).onclick = (event) => {
      const open = $(id).hidden;
      $(id).hidden = !open;
      event.target.setAttribute('aria-pressed', String(open));
      if (open) {
        showTab('city');
        fill();
      }
      event.target.blur();
    };
  }
  tabFills.sim = showSim;
  tabFills.trends = showTrends;
  tabFills.city = () => {
    for (const [, id, fill] of parts) {
      if (!$(id).hidden) {
        fill();
      }
    }
  };
  // the Sound window opens under its button and puts itself away on a second press
  wireSound();
  $('soundbtn').onclick = (event) => {
    const open = $('sound').hidden;
    $('sound').hidden = !open;
    event.target.setAttribute('aria-pressed', String(open));
    if (open) {
      showSound();
    }
    event.target.blur();
  };
  for (const b of document.querySelectorAll('#steps button[data-step]')) {
    b.onclick = () => {
      stepClock(b.dataset.step);
      b.blur();
    };
  }
  wireDock();
  wireRules();
  wireInspect();
  wireTrends();
  ruleHooks.changed = (id) => {
    if (id === 'ext') {
      // the zones beyond the game come and go from the list, and the zones' colours with them
      fillZones();
      if (state.city) {
        setScene();
      }
    }
    refreshPreview();
    markRewards();
    showPetition();
    showClock();
  };
}

// The zones beyond the game (app/extensions.js), with the game's code each lays and its tag: the
// clean industrial zones and farms, as the game page's toolbar has them.
const EXTRA_ZONES = [
  { code: 9, tag: 1, label: 'Clean industry, light' },
  { code: 10, tag: 1, label: 'Clean industry, medium' },
  { code: 11, tag: 1, label: 'Clean industry, dense' },
  { code: 9, tag: 2, label: 'Farms' },
];

// The game's industrial zones: with the zones beyond the game on they lay tag 0, the game's own.
const GAME_INDUSTRY = [9, 10, 11];

// Fills the zone list: the game's zones, and those beyond it while their switch is on.  Keeps the
// zone chosen where it is still in the list.
function fillZones() {
  const select = $('zonekind');
  const was = select.value;
  const extra = extensionOn('zones') ? EXTRA_ZONES : [];
  select.replaceChildren(
    ...ZONES.concat(extra).map((zone) => {
      const option = document.createElement('option');
      option.value = zone.tag === undefined ? String(zone.code) : zone.code + ':' + zone.tag;
      option.textContent = zone.label;
      return option;
    }),
  );
  if ([...select.options].some((option) => option.value === was)) {
    select.value = was;
  }
  pickZone();
}

// Sets the zone the zone tool lays, and its tag (null, the game's way, leaves tags as they are).
function pickZone() {
  const [code, tag] = $('zonekind').value.split(':');
  state.zoneCode = +code;
  state.zoneTag =
    tag !== undefined
      ? +tag
      : extensionOn('zones') && GAME_INDUSTRY.includes(state.zoneCode)
        ? 0
        : null;
}
