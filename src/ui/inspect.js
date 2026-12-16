// The Inspect tab's own part, under the game's Query rows: every layer of the simulation at the
// tile inspected, as plain numbers with a bar for each, and beside it up to two pinned tiles that
// stay in the table as the clock runs.  Below it, what can be done to the tile: light a fire,
// start a riot, make the building historical, pin the tile.
import { state } from '../app/state.js';
import { kindOfZone, HISTORICAL, isHistorical } from '../sim/rules.js';
import { gotoFire, gotoRiot } from './disasters.js';
import { logEvent } from './dock.js';
import { $, say } from './state.js';

// How many tiles may be pinned at once (the side panel has room for two more columns).
const PINS_MOST = 2;

// The tiles pinned, as [x, y].
const pins = [];

// A figure for the bar: `value` over `most`, held to 0..1.
const share = (value, most) => Math.max(0, Math.min(1, value / most));

// The whole number as the page writes numbers.
const layerNumber = (n) => Math.round(n).toLocaleString('en-US');

// The layers, in the table's order: each reads its figure at a tile and gives the words and the
// bar's share (null for no bar).  The ranges are those of the game's own layers
// (app/data-maps.js gives where each was read).
const LAYERS = [
  {
    name: 'Land value',
    title: "The land's worth for the tile's zone (residential where it has none), 0 to 255",
    read: (sim, x, y) => {
      const v = sim.landValue(kindOfZone(sim.city.zoneAt(x, y)) || 'r', x, y);
      return [layerNumber(v), share(v, 255)];
    },
  },
  {
    name: 'Aura',
    title: 'How the people feel about the place, -127 to 127',
    read: (sim, x, y) => {
      const v = sim.auraAt(x, y);
      return [(v > 0 ? '+' : '') + layerNumber(v), share(v + 127, 254)];
    },
  },
  {
    name: 'Crime',
    title: 'Crime, 0 to 255, kept for each square of 2 x 2 tiles',
    read: (sim, x, y) => {
      const v = sim.crimeAt(x, y);
      return [layerNumber(v), share(v, 255)];
    },
  },
  {
    name: 'Police',
    title: "The police's hold on the tile, 0 to 255: the stations' cover and any unit sent here",
    read: (sim, x, y) => {
      const v = sim.policeAt(x, y);
      return [layerNumber(v), share(v, 255)];
    },
  },
  {
    name: 'Fire cover',
    title: "The fire protection of the tile, 0 to 255: the stations' cover and any unit sent here",
    read: (sim, x, y) => {
      const v = sim.protection(x, y);
      return [layerNumber(v), share(v, 255)];
    },
  },
  {
    name: 'Flammability',
    title: 'How readily what stands here burns, 0 to 255; a fire catches from the game’s least',
    read: (sim, x, y) => {
      const thing = sim.burnable(x, y);
      const v = thing ? sim.flammabilityOf(thing) : 0;
      return [thing ? layerNumber(v) : 'nothing', share(v, 255)];
    },
  },
  {
    name: 'Density',
    title:
      'What the building here supplied and the jobs it gave, a tile, at the last month’s end, 0 to 255',
    read: (sim, x, y) => {
      const v = sim.density(x, y);
      return [layerNumber(v), share(v, 160)];
    },
  },
  {
    name: 'Air pollution',
    title: 'Air pollution, up to the 27,000 at which the game’s map is at its darkest',
    read: (sim, x, y) => {
      const v = sim.airAt(x, y);
      return [layerNumber(v), share(v, 27000)];
    },
  },
  {
    name: 'Water pollution',
    title: 'Pollution of the ground water, up to the 32,000 of the game’s map',
    read: (sim, x, y) => {
      const v = sim.foulAt(x, y);
      return [layerNumber(v), share(v, 32000)];
    },
  },
  {
    name: 'Garbage',
    title: 'Garbage lying about, up to the 16,000 of the game’s map',
    read: (sim, x, y) => {
      const v = sim.lyingAt(x, y);
      return [layerNumber(v), share(v, 16000)];
    },
  },
  {
    name: 'Traffic',
    title: 'Traffic on a road, railway or highway, 0 to 231 (Congested from 180)',
    read: (sim, x, y) => {
      const v = Math.max(sim.trafficAt(x, y, 0), sim.trafficAt(x, y, 1));
      return [layerNumber(v), share(v, 231)];
    },
  },
  {
    name: 'Power',
    title: 'Whether the tile has power',
    read: (sim, x, y) => {
      const on = !!sim.powered[y * sim.N + x];
      return [on ? 'on' : 'off', null];
    },
  },
  {
    name: 'Water',
    title: 'Whether the tile has water from the pipes',
    read: (sim, x, y) => {
      const on = sim.watered[y * sim.N + x] === 1;
      return [on ? 'on' : 'off', null];
    },
  },
  {
    name: 'Radiation',
    title: 'Whether the land is radioactive (nothing grows there again)',
    read: (sim, x, y) => [sim.radioactive(x, y) ? 'yes' : 'no', null],
  },
];

// One layer's figure at a tile, or a dash where the simulation cannot say.
function readLayer(layer, sim, x, y) {
  try {
    return layer.read(sim, x, y);
  } catch {
    return ['–', null];
  }
}

// The figures of every layer at a tile, as { name, text, share } (for the tests and the table).
export function layersAt(x, y) {
  const sim = state.sim;
  if (!sim || !sim.ready) {
    return [];
  }
  return LAYERS.map((layer) => {
    const [text, part] = readLayer(layer, sim, x, y);
    return { name: layer.name, text, share: part };
  });
}

// The building on the tile inspected, or null.
function buildingInspected() {
  const query = state.query;
  const editor = state.editor;
  if (!query || !editor) {
    return null;
  }
  const index = editor.buildingIndex[query.y * editor.N + query.x];
  return index ? state.city.buildings[index - 1] : null;
}

// A cell of the table's head: a tile's place, with a button that unpins it.
function headCell(text, unpin) {
  const cell = document.createElement('th');
  cell.scope = 'col';
  cell.textContent = text;
  if (unpin) {
    const button = document.createElement('button');
    button.className = 'unpin';
    button.textContent = '×';
    button.setAttribute('aria-label', 'Unpin ' + text);
    button.onclick = unpin;
    cell.append(button);
  }
  return cell;
}

// Fills the table and the buttons under it: again each time the clock shows a new day.
export function showLayers() {
  const sim = state.sim;
  const query = state.query;
  const here = query ? [query.x, query.y] : null;
  const columns = (here ? [here] : []).concat(pins);
  const box = $('layersat');
  box.hidden = !(sim && sim.ready) || !columns.length;
  if (box.hidden) {
    return;
  }
  const head = $('lhead');
  head.replaceChildren(headCell('', null));
  if (here) {
    head.append(headCell('This tile', null));
  }
  for (const [i, [x, y]] of pins.entries()) {
    head.append(
      headCell(x + ', ' + y, () => {
        pins.splice(i, 1);
        showLayers();
      }),
    );
  }
  const figures = columns.map(([x, y]) => layersAt(x, y));
  $('lrows').replaceChildren(
    ...LAYERS.map((layer, row) => {
      const line = document.createElement('tr');
      const name = document.createElement('th');
      name.scope = 'row';
      name.textContent = layer.name;
      name.title = layer.title;
      line.append(name);
      for (const [column, at] of figures.entries()) {
        const cell = document.createElement('td');
        const figure = at[row];
        if (column === 0 && here && figure.share !== null) {
          const bar = document.createElement('i');
          bar.className = 'lbar';
          const fill = document.createElement('b');
          fill.style.width = Math.round(figure.share * 100) + '%';
          bar.append(fill);
          cell.append(bar);
        }
        const number = document.createElement('span');
        number.className = 'lnum';
        number.textContent = figure.text;
        cell.append(number);
        line.append(cell);
      }
      return line;
    }),
  );
  // the buttons work on the tile inspected
  $('dohere').hidden = !here;
  if (here) {
    const building = buildingInspected();
    const historic = $('do-historic');
    historic.disabled = !building;
    historic.setAttribute('aria-pressed', String(isHistorical(building)));
    $('do-fire').disabled = !sim.burnable(...here);
    $('do-riot').disabled = !sim.riotable(...here);
    const pinned = pins.some(([x, y]) => x === here[0] && y === here[1]);
    $('do-pin').disabled = pinned || pins.length >= PINS_MOST;
    $('do-pin').title = pinned
      ? 'This tile is pinned already'
      : pins.length >= PINS_MOST
        ? 'Two tiles are pinned: unpin one first'
        : 'Keep this tile in the table, beside any other you inspect';
  }
}

// Forgets the pinned tiles (another city was opened).
export function clearPins() {
  pins.length = 0;
}

// Wires the buttons under the table.
export function wireInspect() {
  $('do-fire').onclick = () => {
    const sim = state.sim;
    const query = state.query;
    if (!query || !sim || !sim.ready) {
      return;
    }
    const fire = sim.ignite(query.x, query.y);
    if (!fire) {
      say(
        'This does not catch: it burns less readily than the least a fire needs, or burns already',
      );
      return;
    }
    logEvent('A fire was lit at ' + query.x + ', ' + query.y, 'disaster');
    gotoFire(fire, 'A fire has been lit');
    showLayers();
  };
  $('do-riot').onclick = () => {
    const sim = state.sim;
    const query = state.query;
    if (!query || !sim || !sim.ready) {
      return;
    }
    const building = sim.riotable(query.x, query.y);
    if (!building || sim.riots.some((riot) => riot.building === building)) {
      say('A riot is on here already, or nothing stands here to riot at');
      return;
    }
    if (sim.riots.length >= sim.riotSettings.most) {
      say('As many riots as the game allows are on already');
      return;
    }
    const riot = sim.beginRiot(building, false);
    logEvent('A riot was started at ' + query.x + ', ' + query.y, 'disaster');
    gotoRiot(riot, 'A crowd is gathering');
    showLayers();
  };
  $('do-historic').onclick = () => {
    const building = buildingInspected();
    if (!building) {
      return;
    }
    const on = !isHistorical(building);
    building.st = (on ? building.st | HISTORICAL : building.st & ~HISTORICAL) >>> 0;
    state.unsaved = true;
    say(
      on
        ? 'Historical: it will never be rebuilt, and the bulldozer leaves it'
        : 'No longer historical',
    );
    showLayers();
  };
  $('do-pin').onclick = () => {
    const query = state.query;
    if (!query || pins.length >= PINS_MOST) {
      return;
    }
    pins.push([query.x, query.y]);
    showLayers();
  };
}
