// The Charts page of the game's View Data window: five charts, three of bars over the residents'
// ages (education, health, how many) and two pies over the year's books (the power each kind of
// plant gave, where the garbage went), each with its lines of words below and a radio button to
// choose it.  The window and its strip are data-map-window.js; where things go and the game's
// rules are charts-layout.js; the books are city/books.js, kept month by month by sim/history.js.
import { state } from '../../app/state.js';
import { Control, Radio } from '../../gameui/controls.js';
import {
  CHARTS,
  CHARTS_AT,
  CHARTS_COLOUR,
  CHART_WORDS,
  WORKING_AGES,
  chartBars,
  chartFigures,
  chartLine,
  pieSlices,
  wordsOn,
} from './charts-layout.js';
import { ui } from '../screen.js';

// What the page was left showing.  The game opens it on Education (the manual's picture).
const chartsNow = { chart: CHARTS[0].key };

// The chosen chart's description.
const chosen = () => CHARTS.find((c) => c.key === chartsNow.chart);

// The font of the page's words (as wide as the manual's picture shows them).
const CHART_FONT = 'main9';

// A colour part way to another, as CSS: `part` of the way from `colour` to `to` (both #rrggbb).
function mixColour(colour, to, part) {
  const a = parseInt(colour.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const one = (s) => Math.round(((a >> s) & 255) * (1 - part) + ((b >> s) & 255) * part);
  return `rgb(${one(16)},${one(8)},${one(0)})`;
}

// The words of a text that fit on its first line `wide` across, broken between words (the pie's
// heading is one line of 18 in a control 180 wide: the game shows the first line alone).
function firstLine(paint, text, wide) {
  const words = text.split(' ');
  let line = words[0];
  for (let k = 1; k < words.length; k++) {
    const longer = line + ' ' + words[k];
    if (paint.width(CHART_FONT, longer) > wide) {
      break;
    }
    line = longer;
  }
  return line;
}

// The chart: the bars over the ages, or the pie with its heading and legend.  `words(number)`
// gives a text of the window's table.
class ChartView extends Control {
  constructor(words) {
    super('chart', ...CHARTS_AT.box);
    this.text = words;
  }
  // The chart's lines of words, filled in.
  lines() {
    const sim = state.sim;
    const chart = chosen();
    if (!sim || !sim.ready || !sim.chartBooks) {
      return [];
    }
    const figures = chartFigures(chart.key, sim, sim.population());
    return chart.lines.map((text, k) => chartLine(this.text(text), figures[k]));
  }
  draw(g, paint) {
    const [bx, by, bw, bh] = CHARTS_AT.box;
    g.fillStyle = CHARTS_COLOUR.box;
    g.fillRect(bx, by, bw, bh);
    // the box's etched edge, as the Graphs page's
    g.fillStyle = CHARTS_COLOUR.edgeDark;
    g.fillRect(bx, by, bw, 1);
    g.fillRect(bx, by, 1, bh);
    g.fillStyle = CHARTS_COLOUR.edgeLight;
    g.fillRect(bx, by + bh - 1, bw, 1);
    g.fillRect(bx + bw - 1, by, 1, bh);
    const chart = chosen();
    if (chart.top) {
      this.drawBars(g, paint, chart);
    } else {
      this.drawPie(g, paint, chart);
    }
    // the lines of words below the box, centred
    const colours = [CHARTS_COLOUR.first, CHARTS_COLOUR.second];
    this.lines().forEach((words, k) => {
      const [x, y, w] = CHARTS_AT.lines[k];
      const at = x + Math.round((w - paint.width(CHART_FONT, words)) / 2);
      paint.text(g, CHART_FONT, words, at, y, colours[k]);
    });
  }
  // A bar chart: the stripes a step of the axis apart, the working ages' band laid over them, the
  // bars, the axis with its figures and ages, and the upright axis's words turned to read upwards.
  drawBars(g, paint, chart) {
    const plot = CHARTS_AT.plot;
    const wide = plot.right - plot.left;
    const tall = plot.bottom - plot.top;
    const yOf = (v) => plot.bottom - (tall * v) / chart.top;
    const [from, to] = CHARTS_AT.barsAcross;
    const xOfAge = (age) => from + ((to - from) * age) / 100;
    const [w0, w1] = WORKING_AGES;
    const band = [Math.round(xOfAge(w0)), Math.round(xOfAge(w1))];
    const [, by, , bh] = CHARTS_AT.box;
    for (let v = 0, k = 0; v < chart.top; v += chart.step, k++) {
      // the top stripe reaches up to the box's edge
      const top = v + chart.step >= chart.top ? by + 1 : Math.round(yOf(v + chart.step));
      const bottom = Math.round(yOf(v));
      g.fillStyle = CHARTS_COLOUR.stripe[k & 1];
      g.fillRect(plot.left, top, wide, bottom - top);
    }
    // the working ages' band, laid over the stripes
    g.fillStyle = CHARTS_COLOUR.workforce;
    g.globalAlpha = CHARTS_COLOUR.workforceOver;
    g.fillRect(band[0], by + 1, band[1] - band[0], plot.bottom - by - 1);
    g.globalAlpha = 1;
    const sim = state.sim;
    const people = sim && sim.ready ? sim.population() : 0;
    const bars = sim && sim.ready ? chartBars(chart.key, sim, people) : [];
    const slot = (to - from) / CHARTS_AT.bars;
    g.fillStyle = CHARTS_COLOUR.bar;
    bars.forEach((value, i) => {
      if (!(value > 0)) {
        return;
      }
      const x = Math.round(from + slot * i + (slot - CHARTS_AT.barWide) / 2);
      const top = Math.round(yOf(Math.min(value, chart.top)));
      g.fillRect(x, top, CHARTS_AT.barWide, plot.bottom - top);
    });
    // the axis, its marks between the bars, and the line on the bars' left
    g.fillStyle = CHARTS_COLOUR.axis;
    g.fillRect(plot.left, plot.bottom, wide, 1);
    for (let i = 1; i < CHARTS_AT.bars; i++) {
      g.fillRect(Math.round(from + slot * i), plot.bottom + 1, 1, 2);
    }
    g.fillRect(plot.left - 1, by + 1, 1, bh - 2);
    const ink = CHARTS_COLOUR.first;
    // "Workforce" over the band
    const workforce = this.text(CHART_WORDS.workforce);
    const ww = paint.width(CHART_FONT, workforce);
    paint.text(
      g,
      CHART_FONT,
      workforce,
      Math.round((band[0] + band[1] - ww) / 2),
      plot.top + 1,
      CHARTS_COLOUR.workforce,
    );
    // the axis's figures, one each step below the top, their right ends in line
    const half = Math.floor(paint.line(CHART_FONT) / 2);
    for (let v = 0; v < chart.top; v += chart.step) {
      const words = String(v);
      const x = CHARTS_AT.yLabelsRight - paint.width(CHART_FONT, words);
      paint.text(g, CHART_FONT, words, x, Math.round(yOf(v)) - half, ink);
    }
    // the ages 10 to 90 under every second bar, from the bar of 5 to 9
    for (let i = 1; i < CHARTS_AT.bars - 2; i += 2) {
      const words = String((i + 1) * 5);
      const centre = from + slot * i + slot / 2;
      const x = Math.round(centre - paint.width(CHART_FONT, words) / 2);
      paint.text(g, CHART_FONT, words, x, CHARTS_AT.agesY, ink);
    }
    const across = this.text(CHART_WORDS.across);
    const ax = Math.round(plot.left + (wide - paint.width(CHART_FONT, across)) / 2);
    paint.text(g, CHART_FONT, across, ax, CHARTS_AT.acrossY, ink);
    // the upright axis's words, a word to a line where they are two, turned to read upwards, their
    // feet in line
    const axis = this.text(chart.axis);
    const parts = axis.includes(' ')
      ? [axis.slice(0, axis.indexOf(' ')), axis.slice(axis.indexOf(' ') + 1)]
      : [axis];
    const at = CHARTS_AT.axisWords;
    const lines = parts.length === 1 ? [at.x[0] + Math.round((at.x[1] - at.x[0]) / 2)] : at.x;
    parts.forEach((words, k) => {
      g.save();
      g.translate(lines[k], at.foot);
      g.rotate(-Math.PI / 2);
      paint.text(g, CHART_FONT, words, 0, 0, ink);
      g.restore();
    });
  }
  // A pie: its heading (one line, the words that fit its width), the legend of its slices, and the
  // pie, its first slice from the top going round anticlockwise (the game's screenshots), tilted
  // with its side below, lit from a little left of the middle, each slice's share on it.
  drawPie(g, paint, chart) {
    const sim = state.sim;
    const [hx, hy, hw] = CHARTS_AT.heading;
    paint.text(g, CHART_FONT, firstLine(paint, this.text(chart.heading), hw), hx, hy, '#000000');
    if (!sim || !sim.ready || !sim.chartBooks) {
      return;
    }
    const streets = sim.trash ? sim.trash.lying : 0;
    const slices = pieSlices(chart.key, sim.chartBooks, streets);
    const legend = CHARTS_AT.legend;
    const tall = legend.h[chart.key];
    const line = paint.line(CHART_FONT);
    slices.forEach((slice, k) => {
      const y = legend.y + (tall + legend.gap) * k;
      g.fillStyle = slice.colour;
      g.fillRect(legend.x, y, legend.w, tall);
      const ty = y + Math.round((tall - line) / 2);
      const words = this.text(slice.text);
      paint.text(g, CHART_FONT, words, legend.x + legend.inset, ty, wordsOn(slice.colour));
    });
    if (!slices.length) {
      return;
    }
    const pie = CHARTS_AT.pie;
    const rx = pie.w / 2;
    const ry = pie.h / 2;
    const cx = pie.x + rx;
    const cy = pie.y + ry;
    const turns = [];
    let start = -Math.PI / 2;
    for (const slice of slices) {
      const end = start - slice.share * Math.PI * 2;
      turns.push([start, end, slice]);
      start = end;
    }
    // the light across the pie: darker at the left edge, brightest a little left of the middle
    const lit = (colour, edge, bright, right) => {
      const fill = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
      fill.addColorStop(0, mixColour(colour, '#000000', edge));
      fill.addColorStop(0.45, mixColour(colour, '#ffffff', bright));
      fill.addColorStop(1, mixColour(colour, '#000000', right));
      return fill;
    };
    const sector = (y, a, b) => {
      g.beginPath();
      g.moveTo(cx, y);
      g.ellipse(cx, y, rx, ry, 0, a, b, true);
      g.closePath();
      g.fill();
    };
    // the side: each slice a side's depth down, from the bottom up
    for (const [a, b, slice] of turns) {
      g.fillStyle = lit(slice.colour, 0.25, 0.2, 0.15);
      for (let d = pie.depth; d > 0; d--) {
        sector(cy + d, a, b);
      }
    }
    for (const [a, b, slice] of turns) {
      g.fillStyle = lit(slice.colour, 0.1, 0.35, 0);
      sector(cy, a, b);
    }
    // the shares, on each slice part way out along its middle
    for (const [a, b, slice] of turns) {
      const mid = (a + b) / 2;
      const words = Math.round(slice.share * 100) + '%';
      const x = cx + rx * pie.words * Math.cos(mid) - paint.width(CHART_FONT, words) / 2;
      const y = cy + ry * pie.words * Math.sin(mid) - line / 2;
      paint.text(g, CHART_FONT, words, Math.round(x), Math.round(y), wordsOn(slice.colour));
    }
  }
  get words() {
    return this.lines().join(' / ');
  }
}

// Lays the page out in the window (its strip is the window's own).  `words(number)` gives a text
// of the window's table.
export function fillCharts(win, words) {
  win.add(new ChartView(words), 'chart');
  const set = {
    value: chartsNow.chart,
    change: (chart) => {
      chartsNow.chart = chart;
      if (ui.desk) {
        ui.desk.touch();
      }
    },
  };
  const r = CHARTS_AT.radios;
  CHARTS.forEach((chart, k) => {
    win.add(
      new Radio(r.x, r.y + r.step * k, words(chart.radio), set, chart.key),
      'chart-' + chart.key,
    );
  });
}

// What the page shows, for the tests.
export const chartsKept = () => ({ chart: chartsNow.chart });
