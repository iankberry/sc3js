// The side panel's Sim and Trends tabs.  Sim gives the city-wide figures the simulation keeps, as
// plain numbers grouped by the part of the simulation they belong to: the demand valves, people,
// buildings, power, water, garbage, the services, the environment, traffic, and how fast the
// page runs.  Trends draws the sixteen figures of the game's Graphs window (sim/history.js) over
// the last 12 months, 10 years or 10 decades, each against the figure the game draws it against.
import { perfFigures } from '../app/figures.js';
import { state } from '../app/state.js';
import { SERIES } from '../city/history.js';
import { RCI, VALVE_MOST } from '../sim/rules.js';
import { $ } from './state.js';

// ----- Sim -----

// A whole number as the page writes numbers.
const wholeNumber = (n) => Math.round(n).toLocaleString('en-US');

// A share as a percentage.
const percent = (n) => Math.round(n * 100) + '%';

const RCI_WORDS = { r: 'Residential', c: 'Commercial', i: 'Industrial' };

// The panel's sections: each gives its rows, [label, value, title], from the running simulation.
// A section whose figures the simulation cannot give (a city without the settings it needs) is
// left out.
const SECTIONS = [
  {
    head: 'People',
    rows: (sim) => {
      const stats = sim.stats;
      const residents = sim.population();
      const work = sim.ages ? sim.workforce() : { share: 0 };
      const workers = Math.round(residents * work.share);
      const out = workers <= stats.jobs ? 0 : (workers - stats.jobs) / workers;
      return [
        ['Residents', wholeNumber(residents), 'What the demand valves count, as the bar shows'],
        ['Jobs', wholeNumber(stats.jobs), 'Jobs in the shops and factories that are open'],
        ['Of working age', percent(work.share), 'The share of residents of working age'],
        [
          'Workers without jobs',
          percent(out),
          'Workers of working age there are no jobs for (the Graphs window counts unemployment its own way)',
        ],
        ['Education', sim.ages ? wholeNumber(sim.ageMean('eq', 0, 89)) : '–', 'Mean EQ'],
        ['Life expectancy', sim.ages ? wholeNumber(sim.ageMean('life', 0, 89)) : '–', ''],
        ['Approval', wholeNumber(sim.approval()), "The mayor's rating the Graphs window draws"],
      ];
    },
  },
  {
    head: 'Buildings',
    rows: (sim) => {
      const stats = sim.stats;
      const rows = [['Occupied', wholeNumber(stats.built), 'Buildings of every kind in use']];
      for (const kind of RCI) {
        rows.push([
          RCI_WORDS[kind],
          wholeNumber(stats.have[kind]) +
            ' · ' +
            wholeNumber(stats.coming[kind]) +
            ' coming · ' +
            wholeNumber(stats.empty[kind]) +
            ' empty lots',
          'What the occupied buildings supply, what the ones being built will, and zoned lots left empty',
        ]);
      }
      return rows;
    },
  },
  {
    head: 'Power',
    rows: (sim) => {
      const stats = sim.stats;
      const power = stats.power;
      return [
        ['Made', wholeNumber(power.own), "What the city's plants make"],
        ['Bought', wholeNumber(power.bought), 'From a neighbour'],
        ['Used', wholeNumber(stats.used), 'With what is sold to a neighbour'],
        ['Sold', wholeNumber(power.sold), 'To a neighbour'],
        [
          'Spare',
          stats.capacity > 0
            ? percent(Math.max(0, stats.capacity - stats.used) / stats.capacity)
            : '–',
          'What is left over, as the Graphs window counts it',
        ],
      ];
    },
  },
  {
    head: 'Water',
    rows: (sim) => {
      const water = sim.stats.water;
      return [
        ['Made', wholeNumber(water.made), 'Pumps and towers, and what is bought'],
        ['Used', wholeNumber(water.used), ''],
        ['Wanted', wholeNumber(water.wanted), 'What the pipes would carry with water enough'],
        ['Short', wholeNumber(water.short), ''],
        ['Networks', wholeNumber(water.networks || 0), 'Pipe networks, each sharing its own water'],
      ];
    },
  },
  {
    head: 'Garbage, last month',
    rows: (sim) => {
      const trash = sim.trash;
      const room = trash.capacity || {};
      return [
        ['Made', wholeNumber(trash.made), ''],
        ['Recycled', wholeNumber(trash.recycled), ''],
        [
          'Burned',
          wholeNumber(trash.burned + trash.toEnergy),
          'Incinerators and waste-to-energy plants',
        ],
        ['Buried', wholeNumber(trash.buried), 'Taken to the landfill'],
        ['Sent away', wholeNumber(trash.exported), 'To a neighbour, by a deal'],
        ['Left lying', wholeNumber(trash.lying), 'On ' + wholeNumber(trash.lyingTiles) + ' tiles'],
        [
          'Landfill',
          wholeNumber(trash.held) + ' of ' + wholeNumber(room.landfill || 0),
          'Held, and the room its tiles have',
        ],
      ];
    },
  },
  {
    head: 'Services',
    rows: (sim) => {
      const report = sim.report();
      return [
        ['Crime', wholeNumber(sim.crimeMean()), "The city's mean, as the Graphs window draws it"],
        ['Crime at home and work', wholeNumber(report.crime), 'The mean over occupied buildings'],
        ['Police cover', percent(report.policed), 'Occupied buildings a police station covers'],
        ['Fire cover', percent(report.fireCover), 'Occupied buildings a fire station covers'],
        ['On strike', report.strikes.length ? report.strikes.join(', ') : 'nobody', ''],
      ];
    },
  },
  {
    head: 'Environment',
    rows: (sim) => {
      const dirt = sim.cityPollution();
      return [
        ['Air pollution', wholeNumber(dirt.air), "The city's mean"],
        ['Water pollution', wholeNumber(dirt.water), "The city's mean"],
        ['Land value', wholeNumber(sim.average), 'The mean the tax works from'],
      ];
    },
  },
  {
    head: 'Traffic',
    rows: (sim) => {
      const traffic = sim.trafficReport();
      const count = traffic.count;
      return [
        ['Mean traffic', wholeNumber(traffic.average), 'On a tile of road or railway, 0 to 231'],
        ['Jammed', percent(traffic.jammed), 'Share of tiles that are congested'],
        [
          'Tiles',
          wholeNumber(count.road) +
            ' road · ' +
            wholeNumber(count.highway) +
            ' highway · ' +
            wholeNumber(count.rail) +
            ' rail · ' +
            wholeNumber(count.subway) +
            ' subway',
          '',
        ],
      ];
    },
  },
  {
    head: 'This page',
    rows: () => {
      const perf = perfFigures();
      return [
        ['Frames a second', wholeNumber(perf.frames), ''],
        ['A day of the simulation', perf.dayMs + ' ms', 'Smoothed over the last few days'],
        ['Drawing a frame', perf.drawMs + ' ms', ''],
        ['Days run', wholeNumber(perf.days), 'Since the page opened'],
      ];
    },
  },
];

// One row of label and figure.
function kv(label, value, title) {
  const row = document.createElement('div');
  row.className = 'kv';
  const name = document.createElement('span');
  name.textContent = label;
  if (title) {
    name.title = title;
  }
  const figure = document.createElement('span');
  figure.textContent = value;
  row.append(name, figure);
  return row;
}

// The demand valves: for each kind where the valve stands, with a bar from the middle.
function demandRows(sim) {
  const out = [];
  for (const kind of RCI) {
    const valve = sim.valves[kind];
    const row = document.createElement('div');
    row.className = 'valve';
    const name = document.createElement('span');
    name.textContent = RCI_WORDS[kind];
    name.title =
      'Supply ' +
      wholeNumber(valve.supply) +
      ', demand ' +
      wholeNumber(valve.demand) +
      ', cap ' +
      wholeNumber(valve.cap) +
      ', tax ' +
      valve.tax.toFixed(3);
    const bar = document.createElement('i');
    bar.className = 'vbar ' + kind;
    const fill = document.createElement('b');
    const share = Math.max(-1, Math.min(1, valve.value / VALVE_MOST));
    fill.style.left = (share < 0 ? 50 + share * 50 : 50) + '%';
    fill.style.width = Math.abs(share) * 50 + '%';
    bar.append(fill);
    const value = document.createElement('span');
    value.textContent = wholeNumber(valve.value);
    row.append(name, bar, value);
    out.push(row);
    out.push(
      kv(
        'Supplied, wanted',
        wholeNumber(valve.supply) + ' \u00b7 ' + wholeNumber(valve.demand),
        'Last month: what the ' +
          RCI_WORDS[kind].toLowerCase() +
          ' buildings supplied, and what was wanted of them',
      ),
    );
  }
  return out;
}

// Fills the Sim tab.
export function showSim() {
  const sim = state.sim;
  const box = $('simfigures');
  if (!sim || !sim.ready || !sim.stats) {
    box.replaceChildren(kv('No simulation is running', '', ''));
    return;
  }
  const parts = [];
  const head = (words, title = '') => {
    const h = document.createElement('h3');
    h.textContent = words;
    h.title = title;
    parts.push(h);
  };
  head('Demand', 'The game’s valves, -2,000 to 2,000; point at a kind for its figures');
  parts.push(...demandRows(sim));
  for (const section of SECTIONS) {
    let rows;
    try {
      rows = section.rows(sim);
    } catch {
      continue;
    }
    head(section.head);
    parts.push(...rows.map(([label, value, title]) => kv(label, value, title)));
  }
  box.replaceChildren(...parts);
}

// ----- Trends -----

// The words for each figure of the Graphs window, and how a kept number reads.
const SERIES_WORDS = {
  approval: ['Approval', (v) => wholeNumber(v)],
  pollution: ['Pollution', (v) => wholeNumber(v)],
  crime: ['Crime', (v) => wholeNumber(v)],
  residents: ['Residents', (v) => wholeNumber(v)],
  education: ['Education', (v) => wholeNumber(v)],
  health: ['Life expectancy', (v) => wholeNumber(v)],
  landValue: ['Land value', (v) => wholeNumber(v)],
  traffic: ['Traffic', (v) => wholeNumber(v)],
  // kept in thousands over -100,000 (sim/history.js)
  funds: ['Funds', (v) => '$' + wholeNumber(v * 1000 - 100000)],
  citySize: ['City size', (v) => wholeNumber(v)],
  commerce: ['Commerce', (v) => wholeNumber(v)],
  industry: ['Industry', (v) => wholeNumber(v)],
  unemployment: ['Unemployment', (v) => v + '%'],
  nationalPop: ['National population', (v) => wholeNumber(v)],
  power: ['Spare power', (v) => v + '%'],
  water: ['Spare water', (v) => v + '%'],
};

// The colours of the lines shown at once, in a fixed order: a figure takes the first free one as
// it is ticked and keeps it while it is shown, so a colour never moves from one figure to another.
const LINE_COLOURS = [
  '#338ced',
  '#e76624',
  '#00a888',
  '#d28e05',
  '#e24d8b',
  '#0aac23',
  '#9887ef',
  '#eb6263',
];

// The figures shown, key to its colour's slot.
const shown = new Map([
  ['residents', 0],
  ['approval', 1],
  ['crime', 2],
  ['pollution', 3],
]);

// The span drawn: months, years or decades.
let span = 'months';

const SPAN_WORDS = {
  months: ['12 months', 'month'],
  years: ['10 years', 'year'],
  decades: ['10 decades', 'decade'],
};

// The chart's size in its own units.
const CHART = { w: 360, h: 170, left: 4, right: 4, top: 8, bottom: 20 };

const SVG = 'http://www.w3.org/2000/svg';

// A new element of the chart.
function svg(name, attributes) {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  return element;
}

// The point of each kept value: newest last, on the right.
function points(kept, scale) {
  const values = kept.slice().reverse();
  const n = values.length;
  const width = CHART.w - CHART.left - CHART.right;
  const height = CHART.h - CHART.top - CHART.bottom;
  return values.map((v, i) => [
    CHART.left + (n > 1 ? (i * width) / (n - 1) : width),
    CHART.top + height - Math.max(0, Math.min(1, scale ? v / scale : 0)) * height,
  ]);
}

// Fills the Trends tab: the span buttons, the list of figures, the chart and its table.
export function showTrends() {
  const sim = state.sim;
  const history = sim && sim.ready ? sim.history : null;
  for (const button of document.querySelectorAll('#spans button')) {
    button.setAttribute('aria-pressed', String(button.dataset.span === span));
  }
  const list = $('serieslist');
  const chart = $('trendchart');
  if (!history) {
    list.replaceChildren();
    chart.replaceChildren();
    return;
  }
  // the list of figures, each with its tick box, colour and latest value
  list.replaceChildren(
    ...SERIES.map(({ key }) => {
      const kept = history.series[key];
      const [words, read] = SERIES_WORDS[key];
      const label = document.createElement('label');
      label.className = 'series';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.dataset.series = key;
      box.checked = shown.has(key);
      box.disabled = !box.checked && shown.size >= LINE_COLOURS.length;
      box.onchange = () => {
        if (box.checked) {
          const taken = new Set(shown.values());
          shown.set(
            key,
            LINE_COLOURS.findIndex((_, i) => !taken.has(i)),
          );
        } else {
          shown.delete(key);
        }
        showTrends();
      };
      const swatch = document.createElement('i');
      swatch.className = 'swatch';
      swatch.style.background = shown.has(key) ? LINE_COLOURS[shown.get(key)] : 'transparent';
      const name = document.createElement('span');
      name.textContent = words;
      const latest = document.createElement('span');
      latest.className = 'latest';
      latest.textContent = kept && kept.months.length ? read(kept.months[0]) : '–';
      label.append(box, swatch, name, latest);
      return label;
    }),
  );
  // the chart: each figure against the number the game draws it against, so all share one axis
  // that runs from nothing to that number
  const height = CHART.h - CHART.top - CHART.bottom;
  const parts = [];
  for (const share of [0, 0.5, 1]) {
    const y = CHART.top + height - share * height;
    parts.push(
      svg('line', {
        x1: CHART.left,
        x2: CHART.w - CHART.right,
        y1: y,
        y2: y,
        class: share ? 'grid' : 'base',
      }),
    );
  }
  const count = SERIES[0] ? history.series[SERIES[0].key][span].length : 0;
  const [spanWords, unit] = SPAN_WORDS[span];
  const axis = svg('text', { x: CHART.left, y: CHART.h - 4, class: 'axis' });
  axis.textContent = count + ' ' + unit + 's ago';
  const now = svg('text', { x: CHART.w - CHART.right, y: CHART.h - 4, class: 'axis end' });
  now.textContent = 'now';
  parts.push(axis, now);
  for (const [key, slot] of shown) {
    const kept = history.series[key];
    if (!kept) {
      continue;
    }
    const line = points(kept[span], kept.scale)
      .map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1))
      .join(' ');
    parts.push(
      svg('polyline', {
        points: line,
        stroke: LINE_COLOURS[slot],
        class: 'trend',
        'data-series': key,
      }),
    );
  }
  const cross = svg('line', {
    class: 'cross',
    y1: CHART.top,
    y2: CHART.top + height,
    x1: 0,
    x2: 0,
  });
  cross.style.display = 'none';
  parts.push(cross);
  chart.replaceChildren(...parts);
  chart.setAttribute('aria-label', 'The figures ticked over the last ' + spanWords);
  // the tooltip follows the pointer to the nearest point
  const tip = $('trendtip');
  chart.onpointermove = (event) => {
    const box = chart.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * CHART.w;
    const width = CHART.w - CHART.left - CHART.right;
    const i = Math.max(
      0,
      Math.min(count - 1, Math.round(((x - CHART.left) / width) * (count - 1))),
    );
    const at = CHART.left + (count > 1 ? (i * width) / (count - 1) : width);
    cross.setAttribute('x1', at);
    cross.setAttribute('x2', at);
    cross.style.display = '';
    const ago = count - 1 - i;
    const lines = [ago ? ago + ' ' + unit + (ago > 1 ? 's' : '') + ' ago' : 'This ' + unit];
    for (const [key] of shown) {
      const kept = history.series[key];
      const [words, read] = SERIES_WORDS[key];
      lines.push(words + ': ' + read(kept[span][ago]));
    }
    tip.textContent = lines.join('\n');
    tip.hidden = false;
    tip.style.left = Math.min(box.width - 150, Math.max(0, (at / CHART.w) * box.width + 8)) + 'px';
  };
  chart.onpointerleave = () => {
    cross.style.display = 'none';
    tip.hidden = true;
  };
  // the same numbers as a table, for reading rather than looking
  const table = $('trendtable');
  const head = document.createElement('tr');
  head.append(document.createElement('th'));
  for (let ago = count - 1; ago >= 0; ago--) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = ago ? '-' + ago : 'now';
    head.append(cell);
  }
  const rows = [head];
  for (const [key] of shown) {
    const kept = history.series[key];
    const [words, read] = SERIES_WORDS[key];
    const row = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = words;
    row.append(name);
    for (let ago = count - 1; ago >= 0; ago--) {
      const cell = document.createElement('td');
      cell.textContent = read(kept[span][ago]);
      row.append(cell);
    }
    rows.push(row);
  }
  table.replaceChildren(...rows);
}

// Wires the span buttons.
export function wireTrends() {
  for (const button of document.querySelectorAll('#spans button')) {
    button.onclick = () => {
      span = button.dataset.span;
      showTrends();
    };
  }
}
