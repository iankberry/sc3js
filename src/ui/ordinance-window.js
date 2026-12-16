// The Ordinances window: the ordinances on offer, grouped by the game's advisers, each with a box
// to pass or repeal it, what it does in this rebuild and what it costs or brings in a month.
import { state } from '../app/state.js';
import { money } from '../edit/tables.js';
import { ADVISERS } from '../sim/city-hall/ordinances.js';
import { showClock } from './clock.js';
import { $ } from './state.js';

// What the game does with an ordinance that nothing in this rebuild follows yet.
const ONLY_IN_GAME = {
  quake: 'less damage in an earthquake',
  smog: 'less air pollution from traffic',
  nuclearFree: 'a better aura',
};

// Whose garbage an ordinance lessens, for those that do not lessen everybody's
// (sim/utilities/garbage.js).
const GARBAGE_FROM = {
  compost: 'light and medium residential zones',
  paper: 'commercial zones',
  wasteTax: 'industrial zones and seaports',
};

// what the window was last built for: the simulation and the ordinances on offer
const lawsShown = { sim: null, keys: '' };

// What an ordinance does in this rebuild, as a short line made from the game's own figures (the
// simulation's settings: sim/city-hall/ordinances.js and sim/transport/traffic.js say how each is
// applied).
function lawEffects(sim, key) {
  const settings = sim.ordSettings;
  const traffic = sim.trafficSettings.laws;
  const out = [];
  const signed = (v) => (v > 0 ? '+' : '−') + Math.abs(v);
  const has = (group) => settings[group][key] !== undefined;
  if (has('crime')) {
    out.push('crime ' + signed(sim.ordSettings.crime[key] / 4) + ' on every tile');
  }
  if (has('power')) {
    out.push('power use −' + settings.power[key] + '%');
  }
  if (has('water')) {
    out.push('water use −' + settings.water[key] + '%');
  }
  if (has('air')) {
    out.push('air pollution −' + settings.air[key] + '%');
  }
  if (has('landfillAir')) {
    out.push('air pollution from the landfill −' + settings.landfillAir[key] + '%');
  }
  if (has('garbage')) {
    out.push(
      'garbage −' +
        settings.garbage[key] +
        '%' +
        (GARBAGE_FROM[key] ? ' from ' + GARBAGE_FROM[key] : ''),
    );
  }
  if (has('foul')) {
    out.push('water pollution −' + settings.foul[key] + '%');
  }
  if (has('industry')) {
    out.push('industry wants ' + settings.industry[key] + '% less');
  }
  if (has('wants')) {
    const { c, i } = settings.wants[key];
    if (c) {
      out.push('commerce wants ' + (c > 0 ? 'more' : 'less'));
    }
    if (i) {
      out.push('industry wants ' + (i > 0 ? 'more' : 'less'));
    }
  }
  if (has('farm')) {
    out.push((settings.farm[key] > 0 ? 'more' : 'fewer') + ' new farms');
  }
  if (has('clean')) {
    out.push('clean industry ' + signed(settings.clean[key]) + ' in 100 new lots');
  }
  if (has('schooling')) {
    out.push('more education');
  }
  if (has('health')) {
    out.push('health care ' + signed(settings.health[key] / 100) + '%');
  }
  if (has('landValue')) {
    out.push('land value ' + signed(settings.landValue[key]) + '%');
  }
  if (has('roads')) {
    out.push('roads cost ' + settings.roads[key] + '% less');
  }
  if (key === 'parking' || key === 'altDays' || key === 'carpool') {
    out.push(
      (key === 'parking' ? 'roads' : 'roads and highways') +
        ' keep ' +
        traffic[key] +
        ' points less of their traffic a month',
    );
  } else if (key === 'guards' || key === 'tourists') {
    out.push(
      (key === 'guards' ? 'roads' : 'roads, highways and rails') +
        ' keep ' +
        traffic[key] +
        ' points more of their traffic a month',
    );
  } else if (key === 'shuttle') {
    out.push('buildings may stand ' + traffic.shuttle + ' tile further from a road');
  } else if (key === 'subsidy') {
    out.push('more trips by bus, train and subway, at ' + traffic.subsidyFares + '% of the fare');
  }
  // how readily things burn (disasters/fire.js)
  if (key === 'leaves' || key === 'detectors') {
    out.push('flammability −' + sim.fireSettings[key] + '%');
  }
  if (ONLY_IN_GAME[key]) {
    out.push('nothing here yet (in the game: ' + ONLY_IN_GAME[key] + ')');
  } else if (!out.length) {
    out.push('nothing here yet');
  }
  const line = out.join(', ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

// Builds the window's rows for the ordinances on offer.  They are made again only when the list
// changes, so that a box being clicked is not replaced under the pointer.
function lawsFrame(sim, list) {
  const frame = $('laws');
  const keys = list.map((law) => law.key).join(' ');
  if (lawsShown.sim === sim && lawsShown.keys === keys && frame.firstChild) {
    return;
  }
  lawsShown.sim = sim;
  lawsShown.keys = keys;
  const texts = state.assets.simText;
  const rows = [];
  for (const [adviser, name] of ADVISERS) {
    const group = list.filter((law) => law.adviser === adviser);
    if (!group.length) {
      continue;
    }
    rows.push('<tr class="grp"><th colspan="2">' + name + '</th></tr>');
    for (const law of group) {
      // the game's own name for it, by its number in SC3StringsSim.IXF
      const title = (texts.get(law.text) || law.key).trim();
      rows.push(
        '<tr><td><label class="chk"><input type="checkbox" id="law-' +
          law.key +
          '" data-key="' +
          law.key +
          '"> ' +
          title.replace(/&/g, '&amp;').replace(/</g, '&lt;') +
          '</label><div class="what">' +
          lawEffects(sim, law.key) +
          '</div></td><td id="lawm-' +
          law.key +
          '"></td></tr>',
      );
    }
  }
  frame.innerHTML =
    '<h2>Ordinances</h2>' +
    (rows.length
      ? '<table><thead><tr><th>What it does in this rebuild</th><th>A month</th></tr></thead><tbody>' +
        rows.join('') +
        '<tr class="sum"><td>In force</td><td id="lawm-all"></td></tr></tbody></table>'
      : '') +
    '<p id="lawnote"></p>';
  for (const box of frame.querySelectorAll('input[type=checkbox]')) {
    box.onchange = () => {
      if (!state.sim) {
        return;
      }
      state.sim.setOrdinance(box.dataset.key, box.checked);
      state.unsaved = true;
      // the funds' estimate, the demand bars, the budget and the Query window follow
      showClock();
      box.blur();
    };
  }
}

// Fills the Ordinances window from the simulation.
export function showLaws() {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return;
  }
  const list = sim.ordinances();
  lawsFrame(sim, list);
  const put = (id, v) => {
    const td = $(id);
    td.textContent = v ? money(v) : '$0';
    td.className = v < 0 ? 'neg' : '';
  };
  let total = 0;
  for (const law of list) {
    const box = $('law-' + law.key);
    if (document.activeElement !== box) {
      box.checked = law.on;
    }
    put('lawm-' + law.key, law.monthly);
    if (law.on) {
      total += law.monthly;
    }
  }
  if (list.length) {
    put('lawm-all', total);
  }
  const later = sim.laws.size - list.length;
  $('lawnote').textContent =
    (list.length ? '' : 'No ordinance is on offer yet.  ') +
    'A cost or an income follows the population month by month and is settled with the budget on' +
    ' 1 January.' +
    (later
      ? '  ' +
        later +
        ' more will come on offer, some in a later year, some once the city has what they need' +
        ' (a police station, bus stops and stations, more shops, an airport).'
      : '');
}
