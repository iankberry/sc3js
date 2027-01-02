// The game's New City Options window: the city's and the mayor's names, the difficulty, the start
// year, the map's size, the two switches, and the three choosers of the add-on sets with the
// picture of the city to be.  Laid out as on film (new-city-layout.js; docs/ui/NEW-CITY-NOTES.md
// says what is measured and what is estimated).  Its tick hands the choices on; its X goes back to
// the menu.
import { extensionOn } from '../../app/extensions.js';
import { state } from '../../app/state.js';
import {
  Control,
  EditField,
  Label,
  WordsBox,
  PictureButton,
  PillButton,
  Plate,
  Radio,
  Slider,
  StripButton,
  TickBox,
} from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { canvasOf } from '../../gameui/paint.js';
import { BIG_SIZES, isBigMap } from '../../city/map-sizes.js';
import { START_FUNDS } from '../../city/new-city.js';
import { emptyReplacementSet } from '../../city/replacement-set.js';
import {
  NAME_MOST,
  NEW_AT,
  NEW_DEFAULTS,
  NEW_TABLE,
  NEW_TEXT,
  SCHEMES,
  SCHEME_FILE,
  SCHEME_TABLE,
  SCHEME_TEXT,
  hugeWords,
  levelWords,
} from './new-city-layout.js';
import { openManager } from '../buildings/manager-window.js';
import { gameMoney } from '../frame/tools.js';

// The pictures of the preview as canvases, by their group in GAME_UI.DAT: { image }, or null
// where the folder lacks one.  A shadow (the group after the picture's) is
// the black the game lays under the picture, as strong as its picture says.
const schemePictures = new Map();

function schemePicture(group) {
  if (!schemePictures.has(group)) {
    const sprite = state.assets ? state.assets.sprite(group, 0) : null;
    let made = null;
    if (sprite) {
      const px = new Uint32Array(sprite.px.length);
      for (let i = 0; i < px.length; i++) {
        const pixel = sprite.px[i];
        const [r, g, b] = [pixel & 0xff, (pixel >>> 8) & 0xff, (pixel >>> 16) & 0xff];
        // a shadow is black; the magenta round a picture's edge is the game's see-through colour
        px[i] = sprite.alpha ? pixel & 0xff000000 : r > 160 && b > 160 && g < 110 ? 0 : pixel;
      }
      made = { image: canvasOf({ w: sprite.w, h: sprite.h, px }) };
    }
    schemePictures.set(group, made);
  }
  return schemePictures.get(group);
}

// The picture of the city to be: the chosen landscape's ground, then the right tree, the
// building and the left tree, each over its shadow, each with its anchor (NEW_AT.anchors) on its
// point.
class CityPreview extends Control {
  constructor(choice) {
    const { x, y, w, h } = NEW_AT.preview;
    super('preview', x, y, w, h);
    this.choice = choice;
  }
  draw(g) {
    const [px, py] = NEW_AT.place;
    const put = (group, [dx, dy], [ax, ay]) => {
      for (const one of [group + 1, group]) {
        const picture = schemePicture(one);
        if (picture) {
          g.drawImage(picture.image, px + dx - ax, py + dy - ay);
        }
      }
    };
    put(SCHEMES.landscape.preview[this.choice.landscape], [0, 0], NEW_AT.anchors.landscape);
    const tree = SCHEMES.trees.preview[this.choice.trees];
    const [right, left] = NEW_AT.treePoints;
    put(tree, right, NEW_AT.anchors.trees);
    put(SCHEMES.buildings.preview[this.choice.buildings], NEW_AT.building, NEW_AT.anchors.building);
    put(tree, left, NEW_AT.anchors.trees);
  }
  get value() {
    return [this.choice.landscape, this.choice.trees, this.choice.buildings].join(',');
  }
}

// Opens the window on a desk.  `start(choice)` is called with the choices when the tick is
// clicked, after the window is put away: { name, mayor, difficulty (1 to 3), year, size,
// disasters, autoBudget, landscape, trees, buildings } (the last three the place of the choice
// in its chooser).  `back()` is called when it is shut with its X.  Returns the window.
//
// The game builds its City Options window with the same routine in another mode (SIMUI
// 0x1005b826, docs/ui/PREFERENCES-NOTES.md): `cityOptions` { name, mayor, description, disasters,
// autoBudget, landscape, trees, buildings } opens it so, with the open city's choices, no
// difficulty, start date or size, and the city's description where the difficulty would be; the
// choice handed on then has `description` and none of the three.
//
// `mode` 'starter' or 'terrain' opens it as the game does once a starter town or a real city's
// terrain is picked (its modes 2 and 3, SIMUI.DLL 0x1005b826): the difficulty in both, the start
// date for a terrain only, never the size (the file has its own); the names start as New City's.
// Its set choosers are shown, but what they choose is lost when the file loads (city/new-city.js
// applyStartChoices).
export function openNewCityWindow(desk, start, back = null, cityOptions = null, mode = 'new') {
  const art = desk.paint.art;
  const words = (number) => art.text(NEW_TABLE, number) || '';
  const scheme = (number) => art.text(SCHEME_TABLE, number) || '';
  const choice = cityOptions
    ? { ...cityOptions }
    : { ...NEW_DEFAULTS, name: words(NEW_TEXT.newCity), mayor: words(NEW_TEXT.mayor) };
  const titles = {
    new: NEW_TEXT.title,
    starter: NEW_TEXT.starterOptions,
    terrain: NEW_TEXT.terrainOptions,
  };
  const win = new GameWindow({
    name: cityOptions ? 'cityoptions' : mode === 'new' ? 'newcity' : mode + 'options',
    w: NEW_AT.w,
    h: NEW_AT.h,
    title: words(cityOptions ? NEW_TEXT.cityOptions : titles[mode] || NEW_TEXT.title),
    close: back,
    modal: true,
    strip: false,
    foot: NEW_AT.foot,
  });
  NEW_AT.plates.forEach((plate, i) => win.add(new Plate(...plate), 'plate' + (i + 1)));
  win.add(new Label(...NEW_AT.cityName, words(NEW_TEXT.cityName)), 'citynamelabel');
  const cityField = win.add(
    new EditField(...NEW_AT.cityField, choice.name, NAME_MOST, (text) => {
      choice.name = text;
    }),
    'cityname',
  );
  win.add(new Label(...NEW_AT.mayorName, words(NEW_TEXT.mayorName)), 'mayornamelabel');
  win.add(
    new EditField(...NEW_AT.mayorField, choice.mayor, NAME_MOST, (text) => {
      choice.mayor = text;
    }),
    'mayorname',
  );
  if (cityOptions) {
    addDescription(win, scheme(SCHEME_TEXT.description), choice);
  } else {
    // the builder's flags (SIMUI.DLL 0x1005b842 to 0x1005b862): the difficulty in modes 1 to 3,
    // the start date in 1 and 3, the size in 1 alone
    addNewCityChoices(win, desk, words, choice, {
      date: mode === 'new' || mode === 'terrain',
      size: mode === 'new',
    });
  }
  // the window's sounds (SIMUI.DLL 0x1005bb2e, 0x1005e3a1): a radio's change 13, the picture
  // strips and Select 146, the tick and the X 13; the two tick boxes play nothing
  const disasters = win.add(
    new TickBox(...NEW_AT.disasters, words(NEW_TEXT.disasters), choice.disasters, (on) => {
      choice.disasters = on;
    }),
    'disasters',
  );
  const autoBudget = win.add(
    new TickBox(...NEW_AT.autoBudget, words(NEW_TEXT.autoBudget), choice.autoBudget, (on) => {
      choice.autoBudget = on;
    }),
    'autobudget',
  );
  disasters.sound = autoBudget.sound = '';
  addChoosers(win, desk, scheme, choice, !!cityOptions);
  const accept = () => {
    if (!desk.windows.includes(win)) {
      return;
    }
    desk.close(win);
    start({
      ...choice,
      name: choice.name.trim() || (cityOptions ? cityOptions.name : words(NEW_TEXT.newCity)),
      mayor: choice.mayor.trim(),
    });
  };
  win.add(new PictureButton(...NEW_AT.ok, 'ok', accept), 'ok').sound = 'tick';
  if (win.closeBox) {
    win.closeBox.sound = 'tick';
  }
  win.enter = accept;
  desk.open(win, Math.floor((desk.w - NEW_AT.w) / 2), Math.floor((desk.h - NEW_AT.h) / 2));
  desk.setFocus(cityField);
  cityField.chosen = true;
  return win;
}

// The City Options window's description of the city, where the New City window has its
// difficulty: the label, and under it a box of words 190 by 144 (SIMUI 0x1005d44c, 0x1005b287).
function addDescription(win, label, choice) {
  win.add(new Label(...NEW_AT.difficulty, label), 'descriptionlabel');
  win.add(
    new WordsBox(...NEW_AT.description, choice.description || '', (text) => {
      choice.description = text;
    }),
    'description',
  );
}

// The New City window's own choices: the difficulty, the start date and the map's size (`shown`
// says which of the last two the mode has).
function addNewCityChoices(win, desk, words, choice, shown = { date: true, size: true }) {
  // the difficulty, with the money each starts with (hard's is borrowed)
  win.add(new Label(...NEW_AT.difficulty, words(NEW_TEXT.difficulty)), 'difficultylabel');
  const level = {
    value: choice.difficulty,
    change: (value) => {
      choice.difficulty = value;
    },
  };
  [NEW_TEXT.easy, NEW_TEXT.medium, NEW_TEXT.hard].forEach((text, i) => {
    const money = gameMoney(START_FUNDS[i + 1]);
    win.add(
      new Radio(...NEW_AT.levels[i], levelWords(words(text), money), level, i + 1),
      'level' + (i + 1),
    );
  });
  if (!shown.date) {
    return;
  }
  win.add(new Label(...NEW_AT.startDate, words(NEW_TEXT.startDate)), 'startdatelabel');
  const year = {
    value: choice.year,
    change: (value) => {
      choice.year = value;
    },
  };
  [1900, 1950, 2000].forEach((value, i) => {
    win.add(
      new Radio(...NEW_AT.years[i], words(NEW_TEXT.years[i]).trim(), year, value),
      'year' + value,
    );
  });
  if (!shown.size) {
    return;
  }
  win.add(new Label(...NEW_AT.citySize, words(NEW_TEXT.citySize)), 'citysizelabel');
  const size = {
    value: choice.size,
    change: (value) => {
      choice.size = value;
    },
  };
  [64, 128, 192, 256].forEach((value, i) => {
    win.add(new Radio(...NEW_AT.sizes[i], words(NEW_TEXT.sizes[i]), size, value), 'size' + value);
  });
  if (extensionOn('bigmaps')) {
    addHugeSize(win, desk, size);
  }
}

// Beyond the game: a fifth size, Huge, for a map larger than the game makes, and a slider that
// picks its side among those such maps have (city/map-sizes.js).  The slider shows only while
// Huge is chosen.  `size` is the set the four sizes' radio buttons share.
function addHugeSize(win, desk, size) {
  const first = BIG_SIZES[0];
  const huge = win.add(new Radio(...NEW_AT.huge, hugeWords(first), size, first), 'sizehuge');
  const slider = win.add(
    new Slider(...NEW_AT.hugeSlider, 0, BIG_SIZES.length - 1, 0, (step) => {
      huge.value = BIG_SIZES[step];
      huge.text = hugeWords(huge.value);
      huge.sized = false;
      size.value = huge.value;
      size.change(huge.value);
    }),
    'hugesize',
  );
  slider.hidden = true;
  const chosen = size.change;
  size.change = (value) => {
    chosen(value);
    slider.hidden = !isBigMap(value);
    desk.touch();
  };
}

// The three choosers of the add-on sets, the picture of what they choose and the buildings of the
// player's own.
function addChoosers(win, desk, scheme, choice, running) {
  // the choosers and the picture of what they choose
  const preview = new CityPreview(choice);
  for (const kind of ['landscape', 'trees', 'buildings']) {
    const spec = SCHEMES[kind];
    win.add(new Label(...NEW_AT[kind], scheme(SCHEME_TEXT[kind])), kind + 'label');
    const buttons = spec.pictures.map((number, i) => {
      const button = new StripButton(
        spec.x + i * spec.step,
        spec.y,
        { file: SCHEME_FILE, number, w: spec.w, h: spec.h },
        () => {
          choice[kind] = i;
          buttons.forEach((other, k) => {
            other.down = k === i;
          });
          desk.touch();
        },
      );
      button.down = i === choice[kind];
      button.sound = 'small';
      return win.add(button, kind + (i + 1));
    });
  }
  win.add(preview, 'preview');
  // the buildings of the player's own: Select opens the Building Replacement Manager
  // (SIMUI.DLL 0x1005e3a1, its button 0x2552485a), on the open city's set in City Options and on
  // the set the new city will get in New City Options
  win.add(new Label(...NEW_AT.userMade, scheme(SCHEME_TEXT.userMade)), 'usermadelabel');
  win.add(new Plate(...NEW_AT.selectPlate), 'selectplate');
  const select = win.add(
    new PillButton(...NEW_AT.select, scheme(SCHEME_TEXT.select), () => {
      if (running && state.city) {
        openManager(desk, { set: state.city.replacementSet });
        return;
      }
      if (!choice.replacementSet) {
        choice.replacementSet = emptyReplacementSet();
      }
      openManager(desk, { set: choice.replacementSet });
    }),
    'select',
  );
  select.sound = 'small';
}
