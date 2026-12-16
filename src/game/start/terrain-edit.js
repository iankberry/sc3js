// A new city from the New City Options window to the city itself: the game's "Loading..." box
// while the ground is made, then its Terrain Edit screen (the whole map at the smallest zoom with
// the panel at the right of the screen: the features and the three sliders that Re-Generate
// Terrain makes new ground from, the zoom and turn buttons, the six tools that shape the ground
// for nothing), and Accept this Terrain, which puts the frame up as for a city loaded.  Laid out as
// on film (new-city-layout.js; docs/ui/NEW-CITY-NOTES.md says what is estimated).
import { centreOn, changeView, setScene } from '../../app/view.js';
import { state } from '../../app/state.js';
import { soundCity } from '../../app/audio.js';
import { findTemplate, makeCity } from '../../city/new-city.js';
import { mergeReplacementSet } from '../../city/replacement-set.js';
import { FIRST_TERRAIN, generateTerrain } from '../../city/terrain-generator.js';
import { Control, Label, StripButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { COLOUR } from '../../gameui/paint.js';
import { openMadeCity } from '../files/folder.js';
import { showFrame } from '../frame/frame.js';
import {
  NEW_TABLE,
  TERRAIN_AT,
  TERRAIN_FILE,
  TERRAIN_TEXT,
  chosenSets,
  featuresOf,
  knobTop,
  knobValue,
} from './new-city-layout.js';
import { ARROW, showPointer } from '../pointers.js';
import { PROGRESS_TITLE, openProgress } from '../files/progress-box.js';
import { ui } from '../screen.js';
import { openTips } from './tips-window.js';
import { holding, takeTool, watchTool } from '../frame/tools.js';
import { settings } from '../../app/settings.js';

// The new city being made: the window's choices, the pattern file it is made from, the seed of
// its ground and the Terrain Edit screen's own choices: the features picked (each edge's coast
// and the middle's place in TERRAIN_AT.middles, null for the first terrain's lake and river)
// and the sliders.
export const making = {
  choice: null,
  template: null,
  seed: 0,
  pick: { coasts: {}, middle: null },
  hills: FIRST_TERRAIN.hills,
  water: FIRST_TERRAIN.water,
  trees: FIRST_TERRAIN.trees,
  win: null,
  // how many times the ground was made, for the tests
  made: 0,
};

// The patterns found so far, by the map's size.
const templates = new Map();

const terrainFrameDrawn = () =>
  new Promise((done) => {
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
  });

// A seed for the ground.  ?seed=n in the page's address gives the first ground's, for the tests.
function newSeed() {
  const asked = new URLSearchParams(location.search).get('seed');
  if (asked !== null && !making.made) {
    return Number(asked) >>> 0;
  }
  return Math.floor(Math.random() * 0x100000000) >>> 0;
}

// Makes the city from the choices and the ground's settings as they stand, and opens it.
function makeAndOpen() {
  const choice = making.choice;
  const features = featuresOf(making.pick, state.city ? state.rot : 0, FIRST_TERRAIN.features);
  const ground = generateTerrain({
    size: choice.size,
    seed: making.seed,
    hills: making.hills,
    water: making.water,
    trees: making.trees,
    features,
    difficulty: choice.difficulty,
  });
  const simText = state.assets && state.assets.simText;
  const city = makeCity(making.template, {
    ...choice,
    sets: chosenSets(choice),
    ground,
    words: simText ? (number) => simText.get(number) : null,
  });
  // the buildings chosen in the Building Replacement Manager of New City Options
  if (choice.replacementSet) {
    mergeReplacementSet(city.replacementSet, choice.replacementSet);
  }
  openMadeCity(city, choice.name);
  making.made++;
}

// Shows the whole of the map, in the middle of the screen, at the zoom and turn asked for.
function showWhole(zoom, rot) {
  state.zoom = zoom;
  state.rot = rot;
  setScene();
  centreOn(state.city.N / 2, state.city.N / 2);
}

// What the tick of the New City Options window does: "Loading..." while the pattern is read and
// the ground made, then the Terrain Edit screen.  `failed(message)` is told where no city can be
// made.
export async function startNewCity(desk, choice, failed) {
  const box = openProgress(desk, PROGRESS_TITLE.loading);
  box.set(0.15);
  showPointer('wait cursor');
  await terrainFrameDrawn();
  try {
    let template = templates.get(choice.size);
    if (!template) {
      template = await findTemplate(
        state.cities.filter((entry) => !entry.picked && !entry.library),
        choice.size,
      );
      if (template) {
        templates.set(choice.size, template);
      }
    }
    if (!template) {
      throw new Error(
        'a new city is made from one of the terrains in the game folder’s Cities/Terrains, and none was found',
      );
    }
    box.set(0.5);
    await terrainFrameDrawn();
    making.choice = choice;
    making.template = template;
    making.seed = newSeed();
    making.pick = { coasts: {}, middle: null };
    making.hills = FIRST_TERRAIN.hills;
    making.water = FIRST_TERRAIN.water;
    making.trees = FIRST_TERRAIN.trees;
    makeAndOpen();
  } catch (error) {
    console.error(error);
    box.close();
    showPointer(ARROW);
    failed('The new city could not be made: ' + error.message);
    return;
  }
  box.set(1);
  box.close();
  showPointer(ARROW);
  showWhole(0, 0);
  openTerrainEdit(desk);
}

// Re-Generate Terrain: new ground from the features and sliders as they stand, with a new seed.
// The view keeps its zoom and turn.
function regenerate() {
  making.seed = newSeed();
  const { zoom, rot } = state;
  makeAndOpen();
  state.editor.free = true;
  takeTool(0);
  showWhole(zoom, rot);
}

// Accept this Terrain: the panel goes, the tools cost money again, and the city is shown as a city
// just loaded is, with the frame round it and the game's tip.
function accept(desk) {
  closeTerrainEdit(desk);
  state.editor.free = state.free;
  setScene();
  centreOn(state.city.N / 2, state.city.N / 2);
  showFrame();
  soundCity();
  if (settings.tips) {
    openTips(desk);
  }
}

// ----- the panel -----

// The Pick Features picture: the middle's picture, a coast on each edge picked, and the outline of
// the part under the pointer.  Which part a point is on is read from the game's own picture of
// coloured parts (0x12).
class FeaturePicker extends Control {
  constructor(changed) {
    const f = TERRAIN_AT.features;
    super('features', f.x, f.y, f.w, f.h);
    this.live = true;
    this.over = null;
    this.changed = changed;
  }
  // 'middle', a side's name, or null for a point of the picture.
  partAt(x, y, art) {
    const hit = art.picture(TERRAIN_FILE, TERRAIN_AT.features.hit);
    const px = x - this.x;
    const py = y - this.y;
    if (!hit || px < 0 || py < 0 || px >= hit.w || py >= hit.h) {
      return null;
    }
    const pixel = hit.px[py * hit.w + px];
    if (pixel >>> 24 < 128) {
      return null;
    }
    const rgb = [pixel & 0xff, (pixel >>> 8) & 0xff, (pixel >>> 16) & 0xff];
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 64);
    if (near(rgb, [0, 0, 255])) {
      return 'middle';
    }
    const edge = TERRAIN_AT.edges.find((one) => near(rgb, one.colour));
    return edge ? edge.side : null;
  }
  has(x, y) {
    return super.has(x, y) && (!this.art || this.partAt(x, y, this.art) !== null);
  }
  draw(g, paint, look) {
    this.art = paint.art;
    const pick = making.pick;
    const middle = pick.middle === null ? 1 : pick.middle;
    const image = paint.image(TERRAIN_FILE, TERRAIN_AT.middles[middle].picture);
    if (image) {
      g.drawImage(image, this.x, this.y);
    }
    for (const edge of TERRAIN_AT.edges) {
      if (pick.coasts[edge.side]) {
        const coast = paint.image(TERRAIN_FILE, edge.coast);
        if (coast) {
          g.drawImage(coast, edge.x, edge.y);
        }
      }
    }
    if (look.hot && this.over) {
      const edge = TERRAIN_AT.edges.find((one) => one.side === this.over);
      const outline = edge
        ? { picture: edge.outline, x: edge.x, y: edge.y }
        : TERRAIN_AT.middleOutline;
      const image2 = paint.image(TERRAIN_FILE, outline.picture);
      if (image2) {
        g.drawImage(image2, outline.x, outline.y);
      }
    }
  }
  hover(x, y) {
    this.over = this.art ? this.partAt(x, y, this.art) : null;
  }
  press(x, y) {
    this.hover(x, y);
  }
  release(x, y, inside) {
    const part = inside && this.art ? this.partAt(x, y, this.art) : null;
    if (!part) {
      return;
    }
    const pick = making.pick;
    if (part === 'middle') {
      const now = pick.middle === null ? 1 : pick.middle;
      pick.middle = (now + 1) % TERRAIN_AT.middles.length;
    } else {
      pick.coasts[part] = !pick.coasts[part];
    }
    this.changed();
  }
  get value() {
    const pick = making.pick;
    return [
      pick.middle,
      ...TERRAIN_AT.edges.filter((e) => pick.coasts[e.side]).map((e) => e.side),
    ].join(',');
  }
}

// One of the three sliders standing up: the kit's knob on the panel's own track, dragged between
// the top (the most) and the bottom.
class StandingSlider extends Control {
  constructor(index, key) {
    const s = TERRAIN_AT.sliders;
    super('slider', s.xs[index] - 9, s.top, s.w, s.bottom - s.top + s.w);
    this.key = key;
    this.live = true;
  }
  draw(g, paint) {
    paint.part(g, 'slider', 0, 60, 0, 20, 20, this.x, knobTop(making[this.key]));
  }
  press(x, y) {
    this.drag(x, y);
  }
  drag(x, y) {
    making[this.key] = knobValue(y - 10);
  }
  get value() {
    return making[this.key];
  }
}

// The compass, by the view's turn.
class Compass extends Control {
  constructor() {
    const c = TERRAIN_AT.compass;
    super('compass', c.x, c.y, 24, 29);
  }
  draw(g, paint) {
    const image = paint.image(TERRAIN_FILE, TERRAIN_AT.compass.pictures[state.rot & 3]);
    if (image) {
      g.drawImage(image, this.x, this.y);
    }
  }
  get value() {
    return state.rot;
  }
}

// Puts the Terrain Edit panel up at the right edge of the screen.
function openTerrainEdit(desk) {
  const art = desk.paint.art;
  const words = (number) => art.text(NEW_TABLE, number) || '';
  const A = TERRAIN_AT;
  const win = new GameWindow({
    name: 'terrainedit',
    w: A.w,
    h: A.h,
    panel: true,
    place: (w, h) => {
      win.x = w - A.w;
      win.y = Math.max(0, Math.floor((h - A.h) / 2));
    },
    paintPanel: (g, paint) => {
      const image = paint.image(TERRAIN_FILE, A.panel);
      if (image) {
        g.drawImage(image, 0, 0);
      }
      paint.text(g, 'title12', words(TERRAIN_TEXT.title), ...A.title, COLOUR.title);
      for (const [text, y] of [
        [words(TERRAIN_TEXT.pickFeatures), A.pickFeatures],
        [words(TERRAIN_TEXT.adjust), A.adjust],
      ]) {
        paint.text(
          g,
          'main9',
          text,
          Math.round((A.w - paint.width('main9', text)) / 2),
          y,
          COLOUR.text,
        );
      }
    },
  });
  const touch = () => desk.touch();
  // the window's sounds (SIMUI.DLL 0x100607ab, 0x100613d1): a feature picked and the two long
  // buttons 13; the small buttons and the tools nothing
  win.add(new FeaturePicker(touch), 'features').sound = 'tick';
  win.add(new Compass(), 'compass');
  // the game's words for a button's tip (SC3StringsGUI)
  const tipOf = (number) => art.text('sc3stringsgui', number) || '';
  const small = (name, [number, x, y, w, h, tip], click) => {
    const button = new StripButton(x, y, { file: TERRAIN_FILE, number, w, h }, click);
    button.quiet = true;
    button.tip = tipOf(tip);
    return win.add(button, name);
  };
  small('zoomin', A.zoomIn, () => changeView(state.zoom + 1, state.rot));
  small('zoomout', A.zoomOut, () => changeView(state.zoom - 1, state.rot));
  // the game's tips name the left button "Rotate Clockwise" and the right one "Rotate Counter
  // Clockwise", the other way from the small map's two, so they turn the other way from the small
  // map's (an estimate from the words: docs/ui/NEW-CITY-NOTES.md)
  small('turnleft', A.turnLeft, () => changeView(state.zoom, state.rot + 1));
  small('turnright', A.turnRight, () => changeView(state.zoom, state.rot - 1));
  ['hills', 'water', 'trees'].forEach((key, i) => win.add(new StandingSlider(i, key), key));
  // the two long buttons, with their words on them
  for (const [name, spec, click] of [
    ['regenerate', A.regenerate, regenerate],
    ['accept', A.accept, () => accept(desk)],
  ]) {
    win.add(
      new StripButton(
        spec.x,
        spec.y,
        { file: TERRAIN_FILE, number: spec.picture, w: spec.w, h: spec.h },
        click,
      ),
      name,
    ).sound = 'tick';
    const label = new Label(spec.x + 20, spec.y + 7, words(spec.text), 'title9', COLOUR.title, 96);
    win.add(label, name + 'words');
  }
  const tools = A.tools.map(([number, x, y, sends, tip]) => {
    const button = new StripButton(x, y, { file: TERRAIN_FILE, number, w: 41, h: 40 }, () => {
      takeTool(holding({ sends, param: 0 }) ? 0 : sends);
    });
    button.sends = sends;
    button.sound = '';
    button.tip = tipOf(tip);
    return win.add(button, 'tool' + number.toString(16));
  });
  const showHand = () => {
    for (const button of tools) {
      button.down = holding({ sends: button.sends, param: 0 });
    }
    desk.touch();
  };
  if (!watching) {
    watching = true;
    watchTool(() => {
      if (making.win && making.win.desk) {
        making.win.refresh();
      }
    });
  }
  win.refresh = showHand;
  showHand();
  making.win = win;
  ui.terrainEdit = true;
  state.editor.free = true;
  takeTool(0);
  desk.open(win);
  return win;
}

// whether the panel's tool buttons follow the tool in hand yet
let watching = false;

// Takes the panel down.
function closeTerrainEdit(desk) {
  if (making.win) {
    desk.close(making.win);
    making.win = null;
  }
  ui.terrainEdit = false;
  takeTool(0);
}
