// The budget window: the year's books by department, a funding slider for each, what the deals
// with neighbours bring in and cost, and a small map of traffic, crime, cover, land value or
// garbage.
import { state } from '../app/state.js';
import { money } from '../edit/tables.js';
import { viewXY } from '../render/rotation.js';
import { UNITS_A_TON } from '../sim/utilities/garbage.js';
import { TILE_MOST } from '../sim/utilities/landfill.js';
import { TAX_MOST, kindOfZone } from '../sim/rules.js';
import { DEPARTMENTS, FUNDING_MOST } from '../sim/services/services.js';
import { expense, income } from '../sim/sim.js';
import { showClock } from './clock.js';
import { $ } from './state.js';

// The budget window, kept plain: tax by kind of zone, each with a slider for its rate (0 to the
// highest rate), the fares paid on buses, trains and the subway, what the ordinances in force
// bring in and cost, then the game's six departments, each with a slider for its funding (0 to
// 120% of what its buildings and roads need), what each has brought in or cost this year and what
// the year will come to.  The game has no department for garbage: its buildings cost nothing to
// run, and the money is in the deals with a neighbour, which have two rows of their own here (the
// deals themselves are in the Neighbours window, as in the game), then what the business deals at
// work bring in (sim/city-hall/rewards.js).  Under it a line on the traffic and on
// how the services are doing, a line on the garbage, a line and a chart on the residents by age, and a small map of traffic, crime, police
// cover, fire cover, land value or garbage.  The frame is made once, so that a slider being
// dragged is not replaced under the pointer; the figures are filled in afresh.
const TAXES = [
  ['r', 'Residential tax'],
  ['c', 'Commercial tax'],
  ['i', 'Industrial tax'],
];

const MAPS = {
  traffic: ['Traffic', [255, 210, 90], 'none', 'congested'],
  crime: ['Crime', [255, 120, 70], 'none', 'rampant'],
  police: ['Police cover', [100, 165, 255], 'none', 'strong'],
  fire: ['Fire cover', [255, 190, 80], 'none', 'covered'],
  land: ['Land value', [120, 220, 130], 'low', 'high'],
  garbage: ['Garbage', [215, 170, 95], 'none', 'a full tile'],
};

export const mini = { kind: '', drawn: 0, stale: true };

// The education at the top of the chart of residents by age: the game's most.
const EQ_TOP = 150;

// Builds the budget panel's rows, once.
function budgetFrame() {
  const frame = $('budget');
  if (frame.firstChild) {
    return;
  }
  // a row: its name, a slider (`slider` is 'tax' or 'fund', with the slider's highest value) and
  // the two money columns
  const line = (k, name, slider, most) =>
    '<tr><td><label for="' +
    slider +
    '-' +
    k +
    '">' +
    name +
    '</label></td><td class="fund"><input type="range" id="' +
    slider +
    '-' +
    k +
    '" data-' +
    (slider === 'tax' ? 'kind' : 'dept') +
    '="' +
    k +
    '" min="0" max="' +
    most +
    '" step="1"><output id="' +
    slider +
    'v-' +
    k +
    '" for="' +
    slider +
    '-' +
    k +
    '"></output></td><td id="bg-' +
    k +
    '-0"></td><td id="bg-' +
    k +
    '-1"></td></tr>';
  frame.innerHTML =
    '<h2 id="bgyear"></h2><table><thead><tr><th></th><th>Rate or funding</th><th>So far</th><th>Whole year</th></tr></thead><tbody>' +
    TAXES.map((t) => line(t[0], t[1], 'tax', TAX_MOST)).join('') +
    '<tr><td>Transit fares</td><td></td><td id="bg-fares-0"></td><td id="bg-fares-1"></td></tr>' +
    '<tr><td>Ordinances, income</td><td></td><td id="bg-lawin-0"></td><td id="bg-lawin-1"></td></tr>' +
    '<tr><td>Ordinances, costs</td><td></td><td id="bg-lawout-0"></td><td id="bg-lawout-1"></td></tr>' +
    DEPARTMENTS.map((d) => line(d[0], d[1], 'fund', FUNDING_MOST)).join('') +
    '<tr><td>Neighbour deals, income</td><td></td><td id="bg-dealin-0"></td><td id="bg-dealin-1"></td></tr>' +
    '<tr><td>Neighbour deals, costs</td><td></td><td id="bg-dealout-0"></td><td id="bg-dealout-1"></td></tr>' +
    '<tr><td>Business deals</td><td></td><td id="bg-business-0"></td><td id="bg-business-1"></td></tr>' +
    '<tr class="sum"><td>Cash flow</td><td></td><td id="bg-flow-0"></td><td id="bg-flow-1"></td></tr><tr id="bgend"><td>Funds at the end of the year</td><td></td><td></td><td id="bg-end-1"></td></tr></tbody></table>' +
    '<p id="bgtrash" role="status"></p>' +
    '<p id="bgpeople" role="status"></p>' +
    '<canvas id="bgages" width="372" height="92" role="img" aria-label="Residents by age"></canvas>' +
    '<p id="bgnote"></p><p id="bgserv" role="status"></p>' +
    '<div id="bgmap"><label for="mapkind">Map</label> <select id="mapkind"><option value="">None</option>' +
    Object.entries(MAPS)
      .map(([k, m]) => '<option value="' + k + '">' + m[0] + '</option>')
      .join('') +
    '</select><span id="maplegend"></span><canvas id="minimap" hidden></canvas></div>';
  for (const slider of frame.querySelectorAll('input[type=range]')) {
    slider.oninput = () => {
      if (!state.sim) {
        return;
      }
      if (slider.dataset.kind) {
        state.sim.setTax(slider.dataset.kind, +slider.value);
      } else {
        state.sim.setFunding(slider.dataset.dept, +slider.value);
      }
      // the strip above (a tax rate moves its demand bar at once), this window and the Query
      // window if one is open
      mini.stale = true;
      showClock();
    };
  }
  $('mapkind').onchange = (event) => {
    mini.kind = event.target.value;
    mini.stale = true;
    showBudget();
  };
}

// Fills the budget panel from the simulation: the year so far, the estimate, each department's
// funding and the city's figures beside it.
export function showBudget() {
  budgetFrame();
  const sim = state.sim;
  const budget = sim.budget();
  const cash = (v) => money(Math.round(v) || 0);
  const put = (id, v, out) => {
    const n = Math.round(out ? -v : v) || 0;
    const td = $(id);
    td.textContent = money(n);
    td.className = n < 0 ? 'neg' : '';
  };
  $('bgyear').textContent = 'Budget for ' + budget.year;
  const even = sim.evenTax(sim.population());
  for (const [k, name] of TAXES) {
    put('bg-' + k + '-0', budget.toDate.tax[k], 0);
    put('bg-' + k + '-1', budget.estimate.tax[k], 0);
    const slider = $('tax-' + k);
    if (document.activeElement !== slider) {
      slider.value = budget.taxRates[k];
    }
    $('taxv-' + k).textContent = budget.taxRates[k] + '%';
    // what the rate adds to that kind's demand valve, in points of its 2,000
    const pull = sim.demand.tax[k];
    slider.title =
      name +
      ' at ' +
      budget.taxRates[k] +
      '%: ' +
      (pull > 0
        ? 'adds ' + pull + ' to demand for this kind (a full bar is 2,000)'
        : pull < 0
          ? 'takes ' + -pull + ' off demand for this kind (a full bar is 2,000)'
          : 'leaves demand as it is');
  }
  put('bg-fares-0', budget.toDate.fares, 0);
  put('bg-fares-1', budget.estimate.fares, 0);
  put('bg-lawin-0', budget.toDate.ordinances.income, 0);
  put('bg-lawin-1', budget.estimate.ordinances.income, 0);
  put('bg-lawout-0', budget.toDate.ordinances.cost, 1);
  put('bg-lawout-1', budget.estimate.ordinances.cost, 1);
  put('bg-dealin-0', budget.toDate.deals.income, 0);
  put('bg-dealin-1', budget.estimate.deals.income, 0);
  put('bg-dealout-0', budget.toDate.deals.cost, 1);
  put('bg-dealout-1', budget.estimate.deals.cost, 1);
  put('bg-business-0', budget.toDate.business, 0);
  put('bg-business-1', budget.estimate.business, 0);
  for (const [k, name] of DEPARTMENTS) {
    put('bg-' + k + '-0', budget.toDate.spend[k], 1);
    put('bg-' + k + '-1', budget.estimate.spend[k], 1);
    const slider = $('fund-' + k);
    const strike = sim.striking(k);
    if (document.activeElement !== slider) {
      slider.value = budget.funding[k];
    }
    $('fundv-' + k).textContent = budget.funding[k] + '%';
    $('fundv-' + k).className = strike ? 'neg' : '';
    slider.title = strike
      ? name + ' workers are on strike: they accept no less than ' + sim.backAt(k) + '%'
      : budget.funding[k] < sim.serviceSettings.floor[k]
        ? name +
          ' workers accept no less than ' +
          sim.serviceSettings.floor[k] +
          '%: paid less for long, they may go on strike'
        : k === 'roads'
          ? 'Changes what roads cost; nothing else depends on it yet'
          : k === 'transit'
            ? 'Paid less than in full, fewer trips go by bus, train and subway'
            : '';
  }
  put('bg-flow-0', income(budget.toDate) - expense(budget.toDate), 0);
  put('bg-flow-1', budget.cashFlow, 0);
  $('bgend').hidden = budget.endFunds === null;
  if (budget.endFunds !== null) {
    put('bg-end-1', budget.endFunds, 0);
  }
  $('bgnote').textContent =
    "Tax is paid in on 1 January, with the year's costs taken off.  It is worked out on the city's" +
    ' average land value, now ' +
    Math.round(budget.averageValue) +
    '.  In a city of this size a rate of ' +
    even +
    '% is the highest rate that leaves demand alone; a lower one draws people and business, a higher one turns them away.  A demand bar moves with a new rate at the end of the month.' +
    (budget.last ? ' ' + budget.last.year + ' came to ' + cash(budget.last.cashFlow) + '.' : '');
  const report = sim.report();
  const marks = sim.serviceSettings.marks.crime;
  const percent = (v) => Math.round(v * 100) + '%';
  const crime = Math.round(report.crime);
  const traffic = sim.trafficReport();
  $('bgserv').textContent =
    'Traffic on the roads ' +
    Math.round(traffic.average) +
    ' of 255 on average, ' +
    percent(traffic.jammed) +
    ' of road tiles so busy that trips avoid them' +
    (traffic.transit >= 0.005
      ? ', ' + percent(traffic.transit) + ' of trips by bus, train or subway'
      : '') +
    (traffic.failed > 0 ? ', ' + percent(traffic.failed) + ' of trips get nowhere' : '') +
    '  ·  crime where people live and work ' +
    crime +
    ' (' +
    (crime < 1 ? 'none' : crime < marks[0] ? 'low' : crime < marks[1] ? 'medium' : 'high') +
    ')  ·  police cover ' +
    percent(report.policed) +
    ' of buildings, fire stations ' +
    percent(report.fireCover) +
    '  ·  education ' +
    Math.round(report.eq) +
    '  ·  life expectancy ' +
    Math.round(report.life) +
    ' years' +
    (report.strikes.length
      ? '  ·  on strike: ' +
        report.strikes.map((k) => DEPARTMENTS.find((d) => d[0] === k)[1]).join(', ')
      : '');
  showGarbage(sim);
  showPeople(sim);
  showMiniMap();
}

// The line on the garbage (last month's, in tons).
function showGarbage(sim) {
  const trash = sim.trash;
  const tons = (units) => Math.round(units / UNITS_A_TON).toLocaleString('en-US') + ' tons';
  const landfill = sim.landfillNow();
  const parts = [
    ['recycled', trash.recycled],
    ['burned for power', trash.toEnergy],
    ['burned', trash.burned],
    ['buried', trash.buried],
    ['sent to a neighbour', trash.exported],
    ['found no room', trash.left],
  ].filter((part) => part[1] > 0);
  $('bgtrash').textContent =
    'Garbage: ' +
    tons(trash.made) +
    ' a month' +
    (trash.imported ? ' and ' + tons(trash.imported) + " of a neighbour's" : '') +
    (parts.length ? ', ' + parts.map((part) => tons(part[1]) + ' ' + part[0]).join(', ') : '') +
    '  ·  landfill ' +
    (landfill.capacity
      ? // (tiles that hold garbage but can take no more, such as a heap cut off from the rest of
        // its block of four, hold more than the capacity counts: full is full)
        Math.min(100, Math.round((100 * landfill.held) / landfill.capacity)) +
        '% full of ' +
        tons(landfill.capacity)
      : landfill.tiles
        ? 'has no road'
        : 'none') +
    (trash.lying
      ? '  ·  ' + tons(trash.lying) + ' lying in the streets on ' + trash.lyingTiles + ' tiles'
      : '');
  $('bgtrash').className = trash.lying ? 'neg' : '';
}

// The line on the residents by age, and under it a plain chart as the game's Education chart has
// it: a bar for every five years of age, as tall as the share of the people who are that old, the
// ages that work (20 to 65) on a lighter ground, and a line for the education of each band (the
// top of the chart is the game's most, 150).
function showPeople(sim) {
  const work = sim.workforce();
  const bands = sim.ageBands();
  const share = (first, last) => Math.round(100 * sim.ageShare(first, last)) + '%';
  const oldest = bands.filter((band) => band.share > 0).pop();
  $('bgpeople').textContent =
    'Residents: ' +
    share(0, 19) +
    ' under 20, ' +
    share(20, 65) +
    ' of working age (education ' +
    work.eq +
    '), ' +
    share(66, 89) +
    ' older' +
    (oldest ? '  ·  the oldest are ' + oldest.first + ' to ' + oldest.last : '');
  const canvas = $('bgages');
  const g = canvas.getContext('2d');
  const { width, height } = canvas;
  const foot = 12;
  const tall = height - foot;
  const step = width / bands.length;
  const most = Math.max(0.01, ...bands.map((band) => band.share));
  g.clearRect(0, 0, width, height);
  g.fillStyle = 'rgba(255, 255, 255, 0.08)';
  g.fillRect(4 * step, 0, (66 - 20) * (step / 5), tall);
  g.font = '9px sans-serif';
  g.textAlign = 'center';
  bands.forEach((band, i) => {
    g.fillStyle = 'rgba(150, 190, 235, 0.75)';
    const bar = (band.share / most) * (tall - 4);
    g.fillRect(i * step + 2, tall - bar, step - 4, bar);
    if (i % 2 === 0) {
      g.fillStyle = 'rgba(255, 255, 255, 0.7)';
      g.fillText(String(band.first), i * step + step / 2, height - 2);
    }
  });
  g.strokeStyle = 'rgb(255, 215, 110)';
  g.lineWidth = 1.5;
  g.beginPath();
  let drawn = false;
  bands.forEach((band, i) => {
    if (band.share > 0) {
      const y = tall - (Math.min(EQ_TOP, band.eq) / EQ_TOP) * (tall - 4);
      if (drawn) {
        g.lineTo(i * step + step / 2, y);
      } else {
        g.moveTo(i * step + step / 2, y);
        drawn = true;
      }
    }
  });
  g.stroke();
}

// The small map: the whole city seen from the same side as the main view, one tile to a dot,
// brighter where there is more.  Made again at most once a second while the clock runs.
function showMiniMap() {
  const miniCanvas = $('minimap');
  const kind = mini.kind;
  const sim = state.sim;
  const shown = MAPS[kind];
  miniCanvas.hidden = !shown;
  $('maplegend').textContent = shown ? 'dark: ' + shown[2] + ', bright: ' + shown[3] : '';
  if (!shown || !sim) {
    return;
  }
  const now = performance.now();
  const signature = kind + ':' + state.rot + ':' + sim.day + ':' + state.city.N;
  if (!mini.stale && (signature === mini.sig || now - mini.drawn < 1000)) {
    return;
  }
  mini.stale = false;
  mini.sig = signature;
  mini.drawn = now;
  const N = state.city.N;
  const across = 2 * N;
  const city = state.city;
  const maps = sim.services();
  const context = miniCanvas.getContext('2d');
  if (miniCanvas.width !== across) {
    miniCanvas.width = across;
    miniCanvas.height = across;
  }
  const img = context.createImageData(across, across);
  const px = img.data;
  const [mapRed, mapGreen, mapBlue] = shown[1];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      const wet = city.landAt(x, y) < city.waterAt(x, y);
      let strength;
      if (kind === 'traffic') {
        strength =
          Math.max(sim.trafficAt(x, y), sim.trafficAt(x, y, 1), sim.trafficAt(x, y, 2)) / 165;
      } else if (kind === 'crime') {
        strength = sim.crimeTiles()[k] / 120;
      } else if (kind === 'police') {
        strength = maps.police[k] / 160;
      } else if (kind === 'fire') {
        strength = maps.fire[k] > 0 ? 0.75 : 0;
      } else if (kind === 'garbage') {
        // what a landfill tile holds, or what lies in the street
        strength = (city.garbageWord(x, y) & TILE_MOST) / TILE_MOST;
      } else {
        strength = wet ? 0 : sim.landValue(kindOfZone(city.zoneAt(x, y)) || 'r', x, y) / 160;
      }
      strength = strength <= 0 ? 0 : 0.25 + 0.75 * Math.min(1, strength);
      const red = wet ? 24 : 44 + (mapRed - 44) * strength;
      const green = wet ? 38 : 50 + (mapGreen - 50) * strength;
      const blue = wet ? 66 : 62 + (mapBlue - 62) * strength;
      const [u, w] = viewXY(N, state.rot, x, y, false);
      const X = u - w + N - 1;
      const Y = u + w;
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 2; i++) {
          const at = ((Y + j) * across + X + i) * 4;
          px[at] = red;
          px[at + 1] = green;
          px[at + 2] = blue;
          px[at + 3] = 255;
        }
      }
    }
  }
  context.putImageData(img, 0, 0);
}
