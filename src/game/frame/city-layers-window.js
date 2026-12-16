// The game's View City Layers window, opened by the small map's layers button: which kinds of
// thing stand above the ground (transportation, power lines, flora, zoned buildings, other
// buildings, zones), which of the two underground views (subways, water pipes), and which data map
// colours the city (City Layer Views).  One of the three headings is down and says which of the
// three the view shows; Apply makes it so, Default View sets the window back to the plain view
// above the ground, and the grid button switches the grid at once.  Where things go is
// data-map-layout.js; the colours on the city are app/data-maps.js and render/scene.js.
// docs/ui/DATA-MAPS-NOTES.md says what was read and what is an estimate.
import { CITY_LAYERS } from '../../app/data-maps.js';
import { state } from '../../app/state.js';
import { setScene } from '../../app/view.js';
import { UI_FILE } from '../../gameui/art.js';
import { COLOUR, plate } from '../../gameui/paint.js';
import { Control, PillButton, Radio, StripButton, TickBox } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { TICK } from '../../gameui/pieces.js';
import {
  DATA_MAP_TABLE,
  HEAD_COLOUR,
  LAYERS_AT,
  LAYERS_TEXT,
  LAYER_TICKS,
} from '../data/data-map-layout.js';
import { ui } from '../screen.js';

// The window's choices before Apply: which heading is down ('above', 'under' or 'layers'), the
// six switches, the underground view and the data map.  Taken from the view as it stands each
// time the window opens.
const layersNow = { win: null, at: null, mode: 'above', ticks: {}, under: 'pipes', layer: 'aura' };

const layersWords = (number) => (ui.desk ? ui.desk.paint.art.text(DATA_MAP_TABLE, number) : '');

// What the view shows now, as the window's choices.
function layersFromView() {
  layersNow.mode = state.under ? 'under' : state.cityLayer ? 'layers' : 'above';
  layersNow.ticks = { ...state.layers, zones: state.zones };
  layersNow.under = state.underKind === 'subway' ? 'subway' : 'pipes';
  layersNow.layer = state.cityLayer || layersNow.layer;
}

// The headings' words: their font and how far below the button's top line their capitals begin.
const HEAD_FONT = 'main9';

const HEAD_CAPS = 4;

// A heading: a button with words that stays down while its part of the window is the one shown.
class LayerHead extends Control {
  constructor(mode) {
    const head = LAYERS_AT.heads[mode];
    super('head', ...head.box);
    this.mode = mode;
    this.plate = head.plate;
    this.text = layersWords(head.words);
    this.live = true;
    // the game's sounds here (SIMUI.DLL 0x10040f37, through 0x10041083): a heading 12, a tick box
    // or radio 13, Apply and Default View 146 (event 53), the grid button 12, the tick and the X
    // 56 (event 52)
    this.sound = 'click';
  }
  draw(g, paint) {
    const [px, py, pw, ph] = this.plate;
    plate(g, px, py, pw, ph);
    const down = layersNow.mode === this.mode;
    const x = this.x;
    const y = this.y + (down ? 1 : 0);
    const { w, h } = this;
    // the two light lines above and to the left
    g.fillStyle = HEAD_COLOUR.light;
    g.fillRect(x - 2, y - 2, w + 2, 2);
    g.fillRect(x - 2, y - 2, 2, h + 2);
    // the shadow below and to the right, darkest next to the button: rows the button's width and
    // more from two left of it, columns its height and more from two above it (the film)
    const shadow = down ? HEAD_COLOUR.shadowDown : HEAD_COLOUR.shadow;
    shadow.forEach((colour, k) => {
      g.fillStyle = colour;
      g.fillRect(x + w + k, y - 2, 1, h + 2 + k);
      g.fillRect(x - 2, y + h + k, w + 2 + k + 1, 1);
    });
    g.fillStyle = HEAD_COLOUR.line;
    g.fillRect(x, y, w, h);
    g.fillStyle = down ? HEAD_COLOUR.faceDown : HEAD_COLOUR.face;
    g.fillRect(x + 1, y + 1, w - 2, h - 2);
    // the words in MAIN9 (the film: "Underground:" is 76 wide), in the middle across, their
    // capitals 4 below the top line of the button standing up; they stay put when it goes down
    const tx = x + Math.round((w - paint.width(HEAD_FONT, this.text)) / 2);
    paint.text(
      g,
      HEAD_FONT,
      this.text,
      tx,
      this.y + HEAD_CAPS - paint.capTop(HEAD_FONT),
      COLOUR.text,
    );
  }
  release(x, y, inside) {
    if (inside && layersNow.mode !== this.mode) {
      layersNow.mode = this.mode;
      layersFill(layersNow.win);
    }
  }
  get on() {
    return layersNow.mode === this.mode;
  }
  get words() {
    return this.text;
  }
}

// The tick boxes and radio buttons of this window write in SYSTEM9 (the film: "Transportation"
// is 67 wide).
class LayerTick extends TickBox {
  draw(g, paint, look) {
    if (!this.sized) {
      this.w = 15 + paint.width('system9', this.text);
      this.sized = true;
    }
    const frame =
      (this.disabled
        ? TICK.disabled
        : look.held && look.hot
          ? TICK.pressed
          : look.hot
            ? TICK.hover
            : TICK.plain) + (this.on ? 0 : 1);
    paint.piece(g, 'tick', frame, this.x, this.y);
    paint.text(
      g,
      'system9',
      this.text,
      this.x + 15,
      this.y,
      this.disabled ? COLOUR.faint : COLOUR.text,
    );
  }
  release(x, y, inside) {
    if (!this.disabled) {
      super.release(x, y, inside);
    }
  }
}

class LayerRadio extends Radio {
  draw(g, paint, look) {
    if (!this.sized) {
      this.w = 15 + paint.width('system9', this.text);
      this.sized = true;
    }
    const on = this.set.value === this.value;
    const frame =
      (this.disabled
        ? TICK.disabled
        : look.held && look.hot
          ? TICK.pressed
          : look.hot
            ? TICK.hover
            : TICK.plain) + (on ? 0 : 1);
    paint.piece(g, 'radio', frame, this.x, this.y);
    paint.text(
      g,
      'system9',
      this.text,
      this.x + 15,
      this.y,
      this.disabled ? COLOUR.faint : COLOUR.text,
    );
  }
  release(x, y, inside) {
    if (!this.disabled) {
      super.release(x, y, inside);
    }
  }
}

// Makes the window's choices the view's.
function applyLayers() {
  const ticks = layersNow.ticks;
  state.layers = {
    transport: ticks.transport,
    power: ticks.power,
    flora: ticks.flora,
    zoned: ticks.zoned,
    other: ticks.other,
  };
  state.zones = ticks.zones;
  state.under = layersNow.mode === 'under';
  if (state.under) {
    state.underKind = layersNow.under;
  }
  state.cityLayer = layersNow.mode === 'layers' ? layersNow.layer : '';
  if (state.city) {
    setScene();
  }
}

// Sets the window back to the plain view (the manual, p. 41: Default View, then Apply).
function defaultLayers() {
  layersNow.mode = 'above';
  layersNow.ticks = {
    transport: true,
    power: true,
    flora: true,
    zoned: true,
    other: true,
    zones: true,
  };
  layersFill(layersNow.win);
}

// Lays the window out from its choices.
function layersFill(win) {
  if (!win) {
    return;
  }
  const at = LAYERS_AT;
  win.clear();
  for (const mode of ['above', 'under', 'layers']) {
    win.add(new LayerHead(mode), 'head-' + mode);
  }
  LAYER_TICKS.forEach((name, k) => {
    const tick = new LayerTick(
      at.ticks.x,
      at.ticks.y + at.ticks.step * k,
      layersWords(LAYERS_TEXT.ticks[k]),
      layersNow.ticks[name],
      (on) => {
        layersNow.ticks[name] = on;
      },
    );
    tick.disabled = layersNow.mode !== 'above';
    win.add(tick, 'tick-' + name);
  });
  const underSet = { value: layersNow.under, change: (v) => (layersNow.under = v) };
  ['subway', 'pipes'].forEach((kind, k) => {
    const radio = new LayerRadio(
      at.underRadios.x,
      at.underRadios.y + at.underRadios.step * k,
      layersWords(LAYERS_TEXT.under[k]),
      underSet,
      kind,
    );
    radio.disabled = layersNow.mode !== 'under';
    win.add(radio, 'under-' + kind);
  });
  const layerSet = { value: layersNow.layer, change: (v) => (layersNow.layer = v) };
  CITY_LAYERS.forEach((layer, k) => {
    const radio = new LayerRadio(
      at.layerRadios.x,
      at.layerRadios.y + at.layerRadios.step * k,
      layersWords(LAYERS_TEXT.layers[k]),
      layerSet,
      layer,
    );
    radio.disabled = layersNow.mode !== 'layers';
    win.add(radio, 'layer-' + layer);
  });
  win.add(
    new PillButton(...at.apply, layersWords(LAYERS_TEXT.apply), applyLayers, at.pillWide),
    'apply',
  ).sound = 'small';
  win.add(
    new PillButton(...at.defaults, layersWords(LAYERS_TEXT.defaults), defaultLayers, at.pillWide),
    'defaults',
  ).sound = 'small';
  const grid = win.add(
    new StripButton(
      at.grid.x,
      at.grid.y,
      { file: UI_FILE.frame, number: at.grid.picture, w: at.grid.w, h: at.grid.h },
      () => {
        state.grid = !state.grid;
        grid.down = state.grid;
        if (state.city) {
          setScene();
        }
      },
    ),
    'grid',
  );
  grid.down = state.grid;
  if (ui.desk) {
    ui.desk.touch();
  }
}

// Opens the window, or brings it to the front where it is open already.
export function openCityLayers() {
  const desk = ui.desk;
  if (!desk || !state.city) {
    return null;
  }
  layersFromView();
  const before = desk.find('citylayers');
  if (before) {
    desk.open(before, before.x, before.y);
    layersFill(before);
    return before;
  }
  const win = new GameWindow({
    name: 'citylayers',
    w: LAYERS_AT.w,
    h: LAYERS_AT.h,
    title: layersWords(LAYERS_TEXT.title),
    strip: false,
    foot: LAYERS_AT.foot,
    tick: true,
    tickAt: LAYERS_AT.tickAt,
    close: () => {
      layersNow.at = [win.x, win.y];
      layersNow.win = null;
    },
  });
  win.tick.sound = 'close';
  layersNow.win = win;
  layersFill(win);
  // the film's place at 1920 x 1080, (32, 32): the game's rectangle (SIMUI 0x100411cc)
  const at = layersNow.at || [32, 32];
  return desk.open(win, at[0], at[1]);
}

// What the window holds, for the tests.
export const cityLayersKept = () => ({
  open: !!layersNow.win,
  mode: layersNow.mode,
  layer: layersNow.layer,
  under: layersNow.under,
  ticks: { ...layersNow.ticks },
});
