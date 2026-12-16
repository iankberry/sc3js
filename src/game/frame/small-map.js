// The small map in the bottom right corner of the screen: the whole city as a square stood on its
// corner, seen from the same side as the main view, with the part of it on the screen outlined,
// and round it the buttons that zoom and turn the main view.  A click on the map goes there.  The
// panel's pictures and where things go are measured (docs/ui/FRAME-NOTES.md); the colours
// the map itself is drawn in are an estimate, the film was not read for them.
import { cityFigures } from '../../app/figures.js';
import { state } from '../../app/state.js';
import { changeView } from '../../app/view.js';
import { UI_FILE } from '../../gameui/art.js';
import { HotSpot, StripButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { blankCanvas } from '../../gameui/paint.js';
import { ZONE_RGB } from '../../render/look.js';
import { viewXY } from '../../render/rotation.js';
import { openCityLayers } from './city-layers-window.js';
import { dataMapCanvas } from '../data/data-map-window.js';
import { frameLayout } from './frame-layout.js';
import { centreInFrame, cityPart } from '../screen.js';
import { cityEdits } from './tools.js';

// The panel's three pictures and where each goes in it.
const PANEL = [
  [0x22f96e32, 0, 0],
  [0x22f96e33, 72, 0],
  [0x22f96e34, 0, 70],
];

// The top left picture is cut on a slant: on its row y the panel begins at x = 70 - y.
const CUT = 70;

// The map: 129 x 129 at (14, 15) of the panel.
const MAP = { x: 14, y: 15, size: 129 };

// The buttons: each picture holds four states side by side.  Texts are SC3StringsGUI's.
const BUTTONS = [
  ['layers', 0x22f96e35, 114, 6, 36, 35, 0x9],
  ['zoomin', 0x22f96e2d, 14, 100, 26, 29, 0xa],
  ['zoomout', 0x22f96e2e, 120, 100, 26, 29, 0xb],
  ['turnleft', 0x22f96e2f, 34, 120, 26, 29, 0xc],
  ['turnright', 0x22f96e30, 100, 120, 26, 29, 0xd],
];

// The outline of what the screen shows, as on film.
const OUTLINE = '#991e0c';

// The map's colours: water, land from low to high, roads and rails, a building on land with no
// zone.
const WATER = [36, 60, 132];

const LAND_LOW = [70, 104, 58];

const LAND_HIGH = [150, 150, 104];

const ROAD = [40, 40, 44];

const BUILT = [200, 200, 204];

const small = { desk: null, win: null, picture: null, g: null, drawnFor: '' };

// The data map shown in place of the city, as last made (data-map-window.js keeps it).
const smallData = { picture: null, g: null, pictureFor: '' };

// The view's tile for a tile of the map: viewXY the other way round.
const mapXY = (N, rot, u, w) => viewXY(N, (4 - rot) & 3, u, w, false);

// Makes the map's picture again where the city, the view's side or the date has changed.
function remake() {
  const city = state.city;
  const editor = state.editor;
  const figures = cityFigures();
  const signature = [state.cityIndex, state.rot, figures ? figures.date : '', cityEdits()].join();
  if (!city || signature === small.drawnFor) {
    return;
  }
  small.drawnFor = signature;
  if (!small.picture) {
    [small.picture, small.g] = blankCanvas(MAP.size, MAP.size);
  }
  const N = city.N;
  const size = MAP.size;
  const data = small.g.createImageData(size, size);
  const px = data.data;
  const reach = N - 1;
  let low = Infinity;
  let high = -Infinity;
  for (let y = 0; y < N; y += 4) {
    for (let x = 0; x < N; x += 4) {
      low = Math.min(low, city.landAt(x, y));
      high = Math.max(high, city.landAt(x, y));
    }
  }
  for (let py = 0; py < size; py++) {
    for (let qx = 0; qx < size; qx++) {
      // across the map w - u runs from -reach to reach, as across the screen (the view's first
      // corner at the top, its u to the left and its w to the right); down it u + w runs from 0
      // to twice reach
      const across = ((qx / (size - 1)) * 2 - 1) * reach;
      const down = (py / (size - 1)) * 2 * reach;
      const u = Math.round((down - across) / 2);
      const w = Math.round((down + across) / 2);
      if (u < 0 || w < 0 || u >= N || w >= N) {
        continue;
      }
      const [x, y] = mapXY(N, state.rot, u, w);
      let colour;
      if (city.landAt(x, y) < city.waterAt(x, y)) {
        colour = WATER;
      } else if (editor && editor.pieceAt(x, y)) {
        colour = ROAD;
      } else {
        const zone = ZONE_RGB[city.zoneAt(x, y)];
        const built = editor && editor.buildingAt(x, y);
        if (zone) {
          // a zone's colour, brighter where it is built on
          colour = built ? zone.map((part) => Math.min(255, part + 70)) : zone;
        } else if (built) {
          colour = BUILT;
        } else {
          const t = high > low ? (city.landAt(x, y) - low) / (high - low) : 0;
          colour = LAND_LOW.map((part, i) => Math.round(part + (LAND_HIGH[i] - part) * t));
        }
      }
      const at = 4 * (py * size + qx);
      px[at] = colour[0];
      px[at + 1] = colour[1];
      px[at + 2] = colour[2];
      px[at + 3] = 255;
    }
  }
  small.g.putImageData(data, 0, 0);
}

// Where a tile is on the map, in the map's own pixels.
function mapPoint(tx, ty) {
  const N = state.city.N;
  const [u, w] = viewXY(N, state.rot, tx, ty, false);
  const reach = N - 1;
  const half = (MAP.size - 1) / 2;
  return [half + ((w - u) / reach) * half, ((u + w) / (2 * reach)) * (MAP.size - 1)];
}

// The tile at a point of the map, or null outside the city.
function mapTile(mx, my) {
  const N = state.city.N;
  const reach = N - 1;
  const across = ((mx / (MAP.size - 1)) * 2 - 1) * reach;
  const down = (my / (MAP.size - 1)) * 2 * reach;
  const u = Math.round((down - across) / 2);
  const w = Math.round((down + across) / 2);
  return u < 0 || w < 0 || u >= N || w >= N ? null : mapXY(N, state.rot, u, w);
}

// The outline of the part of the city the screen shows, in the map's pixels: [x, y, w, h], or
// null.  The map is the main view made smaller, twice as much down as across (a tile is a square
// on the map and twice as wide as tall on the screen).
export function viewOutline() {
  const scene = state.scene;
  if (!scene || !state.city) {
    return null;
  }
  const part = cityPart();
  const middle = scene.screenToTile(state.cam.x + part.w / 2, state.cam.y + part.h / 2);
  const [cx, cy] = mapPoint(middle[0], middle[1]);
  const perPixel = (MAP.size - 1) / (state.city.N - 1) / scene.tileWidth;
  const w = Math.max(3, Math.round(part.w * perPixel));
  const h = Math.max(3, Math.round(part.h * perPixel * 2));
  return [Math.round(cx - w / 2), Math.round(cy - h / 2), w, h];
}

function paintMap(g, paint) {
  for (const [number, x, y] of PANEL) {
    const image = paint.image(UI_FILE.frame, number);
    if (image) {
      g.drawImage(image, x, y);
    }
  }
  if (!state.city) {
    return;
  }
  // with the Data Map window's Use As Map on, the chosen data map in place of the city
  const shown = state.mapShown;
  const data = shown ? dataMapCanvas(smallData, MAP.size, shown.map, shown.kind) : null;
  if (data) {
    g.save();
    g.beginPath();
    const middle = (MAP.size - 1) / 2;
    g.moveTo(MAP.x + middle + 0.5, MAP.y);
    g.lineTo(MAP.x + MAP.size, MAP.y + middle + 0.5);
    g.lineTo(MAP.x + middle + 0.5, MAP.y + MAP.size);
    g.lineTo(MAP.x, MAP.y + middle + 0.5);
    g.closePath();
    g.clip();
    g.drawImage(data, MAP.x, MAP.y);
    g.restore();
  } else {
    remake();
    g.drawImage(small.picture, MAP.x, MAP.y);
  }
  const outline = viewOutline();
  if (outline) {
    // only the part of the outline that is on the map's square is drawn
    g.save();
    g.beginPath();
    const half = (MAP.size - 1) / 2;
    g.moveTo(MAP.x + half + 0.5, MAP.y);
    g.lineTo(MAP.x + MAP.size, MAP.y + half + 0.5);
    g.lineTo(MAP.x + half + 0.5, MAP.y + MAP.size);
    g.lineTo(MAP.x, MAP.y + half + 0.5);
    g.closePath();
    g.clip();
    g.fillStyle = OUTLINE;
    const [x, y, w, h] = outline;
    g.fillRect(MAP.x + x, MAP.y + y, w, 1);
    g.fillRect(MAP.x + x, MAP.y + y + h - 1, w, 1);
    g.fillRect(MAP.x + x, MAP.y + y, 1, h);
    g.fillRect(MAP.x + x + w - 1, MAP.y + y, 1, h);
    g.restore();
  }
}

// Lays the panel's controls out: the map itself, then the buttons round it.
function fillMap() {
  const win = small.win;
  const art = small.desk.paint.art;
  win.controls = [];
  const goTo = (x, y) => {
    const tile = state.city ? mapTile(x - MAP.x, y - MAP.y) : null;
    if (tile) {
      centreInFrame(tile[0], tile[1]);
    }
  };
  const map = new HotSpot(MAP.x, MAP.y, MAP.size, MAP.size, null);
  map.pressed = goTo;
  map.dragged = goTo;
  // the square stands on its corner: the rest of its box is the panel's
  map.has = (x, y) => {
    const half = (MAP.size - 1) / 2;
    return Math.abs(x - MAP.x - half) + Math.abs(y - MAP.y - half) <= half;
  };
  win.add(map, 'map');
  const act = {
    layers: () => openCityLayers(),
    zoomin: () => changeView(state.zoom + 1, state.rot),
    zoomout: () => changeView(state.zoom - 1, state.rot),
    turnleft: () => changeView(state.zoom, state.rot - 1),
    turnright: () => changeView(state.zoom, state.rot + 1),
  };
  for (const [name, number, x, y, w, h, text] of BUTTONS) {
    const button = new StripButton(x, y, { file: UI_FILE.frame, number, w, h }, act[name]);
    button.tip = art.text('sc3stringsgui', text);
    // a zoom or a turn makes its own sound (app/view.js), not a button's click
    button.quiet = name !== 'layers';
    // no nearer than the nearest zoom, no further than the furthest
    button.disabled =
      !act[name] ||
      (name === 'zoomin' && state.zoom >= 4) ||
      (name === 'zoomout' && state.zoom <= 0);
    win.add(button, name);
  }
}

// The zoom changed: the buttons that can go no further are greyed.
export function showZoom() {
  if (small.win && small.win.desk) {
    fillMap();
    small.desk.touch();
  }
}

// Opens the small map's panel on a desk.
export function openSmallMap(desk) {
  small.desk = desk;
  small.drawnFor = '';
  small.win = new GameWindow({
    name: 'smallmap',
    w: 0,
    h: 0,
    panel: true,
    place: (w, h) => {
      const { x, y, w: wide, h: tall } = frameLayout(w, h).map;
      Object.assign(small.win, { x, y, w: wide, h: tall });
      fillMap();
    },
    paintPanel: paintMap,
    solid: (x, y) => y >= CUT || x >= CUT - y,
  });
  return desk.open(small.win);
}
