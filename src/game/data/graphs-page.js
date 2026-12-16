// The Graphs page of the game's View Data window: the city's history (city/history.js, kept month
// by month by sim/history.js) as lines over the last year, ten years or hundred years, one for each
// ticked figure, each with its label at its end.  The window and its strip are data-map-window.js;
// where things go and the game's rules are graphs-layout.js.
import { SERIES } from '../../city/history.js';
import { state } from '../../app/state.js';
import { Control, Radio, TickBox } from '../../gameui/controls.js';
import {
  GRAPHS_AT,
  GRAPHS_COLOUR,
  GRAPHS_TICKED,
  GRAPH_LOOK,
  GRAPH_RANGES,
  axisYears,
  cssColour,
  graphPoints,
  labelRows,
  labelWords,
  newestOf,
  tickPlaces,
  valueY,
} from './graphs-layout.js';
import { ui } from '../screen.js';

// What the page was left showing: the ticked figures and the span.
const graphsNow = { ticked: new Set(GRAPHS_TICKED), range: GRAPH_RANGES[0].key };

// A line a pixel wide from `a` to `b` ([x, y]), pixel by pixel (Bresenham's way, as a line the
// game draws), leaving out what falls outside the plot.
function stepLine(g, [x0, y0], [x1, y1], plot) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    if (x >= plot.left && x <= plot.right && y >= plot.top && y < plot.axis) {
      g.fillRect(x, y, 1, 1);
    }
    if (x === x1 && y === y1) {
      return;
    }
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

// No bounds, for stepLine().
const ANYWHERE = { left: -Infinity, right: Infinity, top: -Infinity, axis: Infinity };

// The graph: the box, its bands, the axis with its marks and years, the ticked figures' lines and
// their labels.  `words(number)` gives a text of the window's table.
class GraphView extends Control {
  constructor(words) {
    super('graph', ...GRAPHS_AT.box);
    this.text = words;
  }
  // The lines to draw: each ticked figure the history has, with its points, its newest value and
  // the words at its end.
  lines() {
    const history = state.sim && state.sim.history;
    if (!history) {
      return [];
    }
    const out = [];
    for (const { key } of SERIES) {
      const one = history.series[key];
      if (!graphsNow.ticked.has(key) || !one || !(one.scale > 0)) {
        continue;
      }
      const look = GRAPH_LOOK[key];
      const newest = newestOf(one, graphsNow.range);
      out.push({
        key,
        colour: cssColour(look.colour),
        points: graphPoints(one, graphsNow.range),
        scale: one.scale,
        end: valueY(newest, one.scale),
        words: labelWords(this.text(look.label), newest),
      });
    }
    return out;
  }
  draw(g, paint) {
    const [bx, by, bw, bh] = GRAPHS_AT.box;
    const [px, py] = GRAPHS_AT.page;
    const plot = GRAPHS_AT.plot;
    g.fillStyle = GRAPHS_COLOUR.box;
    g.fillRect(bx, by, bw, bh);
    // the bands over the plot, from the top down
    const tall = plot.axis - plot.top;
    for (let k = 0; k < GRAPHS_AT.bands; k++) {
      const top = plot.top + Math.round((k * tall) / GRAPHS_AT.bands);
      const bottom = plot.top + Math.round(((k + 1) * tall) / GRAPHS_AT.bands);
      g.fillStyle = GRAPHS_COLOUR.band[k & 1];
      g.fillRect(plot.left, top, plot.right - plot.left, bottom - top);
    }
    // the box's etched edge: dark at the top and left, light at the bottom and right
    g.fillStyle = GRAPHS_COLOUR.edgeDark;
    g.fillRect(bx, by, bw, 1);
    g.fillRect(bx, by, 1, bh);
    g.fillStyle = GRAPHS_COLOUR.edgeLight;
    g.fillRect(bx, by + bh - 1, bw, 1);
    g.fillRect(bx + bw - 1, by, 1, bh);
    // the line at the graph's right end, and the small marks under the points
    g.fillStyle = GRAPHS_COLOUR.end;
    g.fillRect(plot.right, by + 1, 1, bh - 2);
    const count = graphsNow.range === 'year' ? 12 : 10;
    const xOf = (i) => plot.left + ((plot.right - plot.left) * i) / (count - 1);
    g.fillStyle = GRAPHS_COLOUR.tick;
    for (let i = 0; i < count - 1; i++) {
      const x = Math.round(xOf(i));
      g.fillRect(x, plot.axis + GRAPHS_AT.tick[0], 1, GRAPHS_AT.tick[1] - GRAPHS_AT.tick[0] + 1);
    }
    // the years under their points, kept inside the graph
    const sim = state.sim;
    if (sim && sim.ready) {
      axisYears(graphsNow.range, sim.date).forEach((year, i) => {
        if (!year) {
          return;
        }
        const w = paint.width('system9', year);
        const x = Math.max(plot.left, Math.min(plot.right + 2 - w, Math.round(xOf(i) - w / 2)));
        paint.text(g, 'system9', year, x, GRAPHS_AT.yearsY, GRAPHS_COLOUR.years);
      });
    }
    // the lines, a pixel wide and stepped as the game draws them, kept inside the plot
    const lines = this.lines();
    for (const line of lines) {
      g.fillStyle = line.colour;
      let last = null;
      line.points.forEach((value, i) => {
        const at = [Math.round(xOf(i)), py + valueY(value, line.scale)];
        if (last) {
          stepLine(g, last, at, plot);
        }
        last = at;
      });
    }
    // the labels: a short slanted line a pixel wide from the line's end to its row, and the words
    const rows = labelRows(lines.map((line) => line.end));
    const half = Math.floor(paint.line('system9') / 2);
    const [c0, c1] = GRAPHS_AT.connector;
    lines.forEach((line, k) => {
      const a = py + line.end;
      const b = py + rows[k];
      g.fillStyle = line.colour;
      stepLine(g, [px + c0, a], [px + c1, b], ANYWHERE);
      paint.text(g, 'system9', line.words, px + GRAPHS_AT.labelX, b - half, line.colour);
    });
  }
  get words() {
    return this.lines()
      .map((line) => line.words)
      .join(' / ');
  }
}

// Lays the page out in the window (its strip is the window's own).  `words(number)` gives a text
// of the window's table.
export function fillGraphs(win, words) {
  const touch = () => ui.desk && ui.desk.touch();
  win.add(new GraphView(words), 'graph');
  const t = GRAPHS_AT.ticks;
  tickPlaces().forEach(([column, row], i) => {
    const key = SERIES[i].key;
    const box = new TickBox(
      t.x + t.column * column,
      t.y + t.row * row,
      words(GRAPH_LOOK[key].name),
      graphsNow.ticked.has(key),
      (on) => {
        if (on) {
          graphsNow.ticked.add(key);
        } else {
          graphsNow.ticked.delete(key);
        }
        touch();
      },
    );
    box.font = 'system9';
    win.add(box, 'tick-' + key);
  });
  const set = {
    value: graphsNow.range,
    change: (range) => {
      graphsNow.range = range;
      touch();
    },
  };
  const r = GRAPHS_AT.radios;
  GRAPH_RANGES.forEach((range, k) => {
    const radio = new Radio(r.x, r.y + r.step * k, words(range.text), set, range.key);
    radio.font = 'system9';
    win.add(radio, 'range-' + range.key);
  });
}

// What the page shows, for the tests.
export const graphsKept = () => ({
  ticked: SERIES.map((s) => s.key).filter((key) => graphsNow.ticked.has(key)),
  range: graphsNow.range,
});
