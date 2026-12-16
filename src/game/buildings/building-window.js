// The game's building windows: Select a Power Plant, Select A Water Building, Select a Waste
// Management Building, Select a Landmark Building and Rewards & Opportunities.  One window in
// five guises, as in the game: a list of what may be built, the chosen building's picture, its
// name, price and figure, and what the game says of it; the tick puts the building in hand.
// What is listed is building-lists.js, where things are is building-layout.js, and
// docs/ui/BUILDING-WINDOWS-NOTES.md says what was measured and what is an estimate.
import { clock } from '../../app/clock.js';
import { spriteCanvas } from '../../app/draw.js';
import { setSetting, settings } from '../../app/settings.js';
import { state } from '../../app/state.js';
import { Control, Label, PictureButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { COLOUR } from '../../gameui/paint.js';
import { SCROLL } from '../../gameui/pieces.js';
import {
  BUILDING_AT,
  BUILDING_BAR,
  BUILDING_FONT,
  buildingFits,
  buildingList,
  buildingOpensAt,
  buildingThumb,
  buildingZoom,
  cutName,
  picturePlace,
} from './building-layout.js';
import {
  BUILDING_COMMAND,
  BUILDING_TEXT,
  BUILDING_WINDOWS,
  buildingFacts,
  buildingPointer,
  buildingRows,
  buildingWindow,
  buildingWords,
  rowOpenedOn,
} from './building-lists.js';
import { queryPictures } from '../frame/query-layout.js';
import { ui } from '../screen.js';
import { onCommand, takeBuilding } from '../frame/tools.js';

// The window's own colours, from the film: the chosen row's bar (lighter than a file list's), a
// row that cannot be chosen (the game's code names this one), and the label over the list, which
// is also the colour of the lines of a landmark that stands already.
const BAR_COLOUR = '#5a59ff';

const ROW_GREY = '#7b82b5';

const LABEL_COLOUR = '#63658c';

// How soon a second click on a row must follow the first to stand for the tick, in milliseconds.
const SECOND_CLICK_WITHIN = 500;

// Our own words where the folder read has none of the windows' texts (a copy kept in the browser
// from before the page read them).
const OWN_TITLE = {
  power: 'Power plants',
  water: 'Water buildings',
  waste: 'Waste buildings',
  landmarks: 'Landmarks',
  rewards: 'Rewards',
};

// The strip down the window's left side and the band across it, in the title plate's blue with
// its lighter line round them, joined to the plate and to each other; and the same lighter line
// round the square the tick is drawn on.
class Bands extends Control {
  constructor() {
    super('bands', 0, 0, 0, 0);
  }
  draw(g) {
    const [bandTop, bandTall] = BUILDING_AT.band;
    const stripTall = BUILDING_AT.stripBottom - 33;
    const bandWide = BUILDING_AT.w - 8;
    g.fillStyle = COLOUR.plateLine;
    g.fillRect(4, 35, 8, stripTall);
    g.fillRect(4, bandTop, bandWide, bandTall);
    g.fillRect(...BUILDING_AT.tickLine);
    g.fillStyle = COLOUR.plate;
    g.fillRect(5, 34, 6, stripTall);
    g.fillRect(5, bandTop + 1, bandWide - 2, bandTall - 2);
  }
}

// The chosen building's picture in its sunken box.
class BuildingPicture extends Control {
  constructor() {
    super('picture', ...BUILDING_AT.box);
    this.image = null;
    this.scale = 1;
    this.at = [0, 0];
  }
  // Shows a picture (a canvas) drawn `scale` times over, or with null none.
  show(image, scale = 1) {
    this.image = image;
    this.scale = scale;
    this.at = image ? picturePlace(image.width * scale, image.height * scale) : [0, 0];
  }
  draw(g, paint) {
    paint.sunk(g, this.x, this.y, this.w, this.h);
    if (!this.image) {
      return;
    }
    g.save();
    g.beginPath();
    g.rect(this.x + 1, this.y + 1, this.w - 2, this.h - 2);
    g.clip();
    g.imageSmoothingEnabled = false;
    g.drawImage(
      this.image,
      this.at[0],
      this.at[1],
      this.image.width * this.scale,
      this.image.height * this.scale,
    );
    g.restore();
  }
  // For the tests: the picture's size as drawn and its place in the window.
  get value() {
    return this.image
      ? [this.image.width * this.scale, this.image.height * this.scale, ...this.at].join(' ')
      : '';
  }
}

// The list of buildings: rows of names in a sunken box, one of which may be chosen; where there
// are more rows than show, the box is wider and a scroll bar stands a little to its right.
// `rows` are { text, grey, dead }: grey for a row drawn faint, dead for one a click leaves alone.
// `pick(index)` is called at a click on a row and `twice(index)` at a second click soon after.
class BuildingList extends Control {
  constructor(shape, rows, chosen, pick, twice) {
    const [x, y, , h] = BUILDING_AT.list;
    super('list', x, y, shape.scrolls ? BUILDING_AT.bar[0] + BUILDING_BAR - x : shape.w, h);
    this.box = shape.w;
    this.scrolls = shape.scrolls;
    this.rows = rows;
    this.chosen = chosen;
    this.pick = pick;
    this.twice = twice;
    this.top = 0;
    this.live = true;
    // the row last clicked and when, for the second click
    this.clicked = -1;
    this.clickedAt = 0;
    // what of the scroll bar the pointer is pressed on: 'up', 'down', 'thumb' or ''
    this.grip = '';
    this.gripAt = 0;
  }
  // How many rows can be scrolled away.
  get most() {
    return Math.max(0, this.rows.length - buildingFits());
  }
  scrollTo(top) {
    this.top = Math.max(0, Math.min(this.most, top));
  }
  // Scrolls as little as brings a row into sight.
  show(index) {
    if (index < this.top) {
      this.scrollTo(index);
    } else if (index >= this.top + buildingFits()) {
      this.scrollTo(index - buildingFits() + 1);
    }
  }
  draw(g, paint, look) {
    const row = BUILDING_AT.row;
    paint.sunk(g, this.x, this.y, this.box, this.h);
    for (let i = 0; i < buildingFits() && this.top + i < this.rows.length; i++) {
      const index = this.top + i;
      const y = this.y + 1 + i * row;
      const picked = index === this.chosen;
      if (picked) {
        g.fillStyle = BAR_COLOUR;
        g.fillRect(this.x + 1, y, this.box - 2, row);
      }
      paint.text(
        g,
        BUILDING_FONT,
        this.rows[index].text,
        this.x + 1 + BUILDING_AT.rowIn,
        y,
        this.rows[index].grey ? ROW_GREY : picked ? COLOUR.chosenText : COLOUR.text,
      );
    }
    if (!this.scrolls) {
      return;
    }
    const [x, top] = BUILDING_AT.bar;
    const bottom = top + this.h - BUILDING_BAR;
    const held = look.held ? this.grip : '';
    for (let y = top + BUILDING_BAR; y < bottom; y += BUILDING_BAR) {
      paint.part(
        g,
        'scroll',
        SCROLL.track,
        0,
        0,
        BUILDING_BAR,
        Math.min(BUILDING_BAR, bottom - y),
        x,
        y,
      );
    }
    paint.piece(g, 'scroll', held === 'up' ? SCROLL.upPressed : SCROLL.up, x, top);
    paint.piece(g, 'scroll', held === 'down' ? SCROLL.downPressed : SCROLL.down, x, bottom);
    paint.piece(g, 'scroll', SCROLL.thumb, x, buildingThumb(this.top, this.most));
  }
  press(x, y) {
    this.grip = '';
    const [barX, barTop] = BUILDING_AT.bar;
    if (this.scrolls && x >= barX) {
      const thumb = buildingThumb(this.top, this.most);
      if (y < barTop + BUILDING_BAR) {
        this.grip = 'up';
        this.scrollTo(this.top - 1);
      } else if (y >= barTop + this.h - BUILDING_BAR) {
        this.grip = 'down';
        this.scrollTo(this.top + 1);
      } else if (y >= thumb && y < thumb + BUILDING_BAR) {
        this.grip = 'thumb';
        this.gripAt = y - thumb;
      } else {
        // a click on the track turns a page towards it
        this.scrollTo(this.top + (y < thumb ? -buildingFits() : buildingFits()));
      }
      return;
    }
    if (x >= this.x + this.box) {
      return;
    }
    const index = this.top + Math.floor((y - this.y - 1) / BUILDING_AT.row);
    const row = index >= this.top && index < this.top + buildingFits() ? this.rows[index] : null;
    if (!row || row.dead) {
      return;
    }
    const now = performance.now();
    const again = index === this.clicked && now - this.clickedAt < SECOND_CLICK_WITHIN;
    this.clicked = again ? -1 : index;
    this.clickedAt = now;
    this.chosen = index;
    if (again) {
      this.twice(index);
    } else {
      this.pick(index);
    }
  }
  drag(x, y) {
    if (this.grip !== 'thumb') {
      return;
    }
    const first = buildingThumb(0, this.most);
    const last = buildingThumb(this.most, this.most);
    const part = (y - this.gripAt - first) / Math.max(1, last - first);
    this.scrollTo(Math.round(part * this.most));
  }
  release() {
    this.grip = '';
  }
  wheel(steps) {
    this.scrollTo(this.top + steps);
  }
  // For the tests: the rows as shown, and which are faint, how far the list is scrolled and
  // whether it has its scroll bar.
  get words() {
    return this.rows.map((row) => row.text).join('\n');
  }
  get value() {
    return JSON.stringify({
      top: this.top,
      scrolls: this.scrolls,
      grey: this.rows.flatMap((row, index) => (row.grey ? [index] : [])),
    });
  }
}

// The picture of a catalogue entry for the window: { image, scale }, the largest of the city's
// five zooms' that fits the box, or null where the building has none.
function buildingPicture(item) {
  const assets = state.assets;
  const pictures = queryPictures(assets, { id: item.id, typ: item.typ });
  const sprites = pictures.map((picture) => (picture ? assets.sprite(picture.name) : null));
  const zoom = buildingZoom(
    sprites.map((sprite, at) =>
      sprite ? [sprite.w * pictures[at].scale, sprite.h * pictures[at].scale] : null,
    ),
  );
  return zoom < 0
    ? null
    : { image: spriteCanvas(pictures[zoom].name, sprites[zoom]), scale: pictures[zoom].scale };
}

// Opens one of the five windows by its kind ('power', 'water', 'waste', 'landmarks',
// 'rewards'); the one that is open is put away first.  Returns the window, or null where there
// is no city to build in.
function openBuildingWindow(kind) {
  const desk = ui.desk;
  const editor = state.editor;
  const spec = buildingWindow(kind);
  if (!desk || !editor || !spec) {
    return null;
  }
  const before = desk.find('buildings');
  if (before) {
    before.shut();
  }
  const paint = desk.paint;
  const art = paint.art;
  const sim = state.sim && state.sim.ready ? state.sim : null;
  const found = buildingRows(kind, editor, sim);
  const shape = buildingList(Math.max(1, found.length));
  const measure = (text) => paint.width(BUILDING_FONT, text);
  // the list's rows; with nothing to list, the game's line for that, which cannot be chosen
  const nothing = buildingWords(art, spec.none);
  const rows = found.length
    ? found.map((row) => ({ text: cutName(measure, row.item.name, shape.room), grey: row.placed }))
    : [{ text: cutName(measure, nothing, shape.room), grey: true, dead: true }];
  const win = new GameWindow({
    name: 'buildings',
    w: BUILDING_AT.w,
    h: BUILDING_AT.h,
    title: buildingWords(art, spec.title) || OWN_TITLE[kind],
    modal: true,
    strip: false,
    // put away by the tick, the X or Esc alike, the window's place and its row are kept for
    // the next time, in this city or another, as the game keeps them in its preferences
    close: () => {
      setSetting('buildingAt', [Math.max(0, win.x), Math.max(0, win.y)]);
      if (now.chosen >= 0) {
        setSetting('buildingRow', { ...settings.buildingRow, [kind]: now.chosen });
      }
    },
  });
  win.shows = kind;
  const picture = new BuildingPicture();
  const now = { chosen: rowOpenedOn(settings.buildingRow[kind], found.length) };
  // the tick, or a second click on a row: the chosen building is put in hand.  A landmark or a
  // reward is placed once and the tool put away; a plant or a pump stays in hand.
  const accept = () => {
    const row = found[now.chosen];
    if (!row || row.placed) {
      return;
    }
    win.shut();
    takeBuilding(
      row.item,
      buildingPointer(kind, row.item.fam),
      BUILDING_COMMAND,
      spec.param,
      kind === 'landmarks' || kind === 'rewards',
    );
  };
  let fill = null;
  const list = new BuildingList(
    shape,
    rows,
    now.chosen,
    (index) => {
      now.chosen = index;
      fill();
    },
    (index) => {
      now.chosen = index;
      fill();
      accept();
    },
  );
  list.show(Math.max(0, now.chosen));
  // lays the window out for the row chosen (none only with nothing to list)
  fill = () => {
    const row = found[now.chosen] || null;
    const facts = row ? buildingFacts(kind, row, art, state.assets, sim) : null;
    const made = row ? buildingPicture(row.item) : null;
    picture.show(made && made.image, made ? made.scale : 1);
    win.clear();
    win.add(new Bands(), 'bands');
    win.add(picture, 'picture');
    win.add(
      new Label(
        ...BUILDING_AT.label,
        buildingWords(art, BUILDING_TEXT.available),
        BUILDING_FONT,
        LABEL_COLOUR,
      ),
      'available',
    );
    win.add(list, 'list');
    const ink = facts && facts.placed ? LABEL_COLOUR : COLOUR.text;
    // with nothing to list the game's line for that is also set out whole, where a name goes
    const name = facts ? facts.name : found.length ? '' : nothing;
    win.add(new Label(...BUILDING_AT.name, name, BUILDING_FONT, ink), 'name');
    win.add(
      new Label(...BUILDING_AT.second, facts ? facts.second : '', BUILDING_FONT, ink),
      'second',
    );
    win.add(
      new Label(...BUILDING_AT.figure, facts ? facts.figure : '', BUILDING_FONT, ink),
      'figure',
    );
    const [wordsX, wordsY] = BUILDING_AT.words;
    if (facts && facts.placed) {
      // a landmark that stands already: the window's words for that, in the window's middle
      const x = Math.round((BUILDING_AT.w - measure(facts.words)) / 2);
      win.add(new Label(x, wordsY, facts.words, BUILDING_FONT, ink), 'words');
    } else {
      win.add(
        new Label(
          wordsX,
          wordsY,
          facts ? facts.words : '',
          BUILDING_FONT,
          ink,
          BUILDING_AT.wrap,
        ).measure(paint),
        'words',
      );
    }
    const tick = win.add(new PictureButton(...BUILDING_AT.tick, 'ok', accept), 'ok');
    tick.disabled = !found.length || !!(row && row.placed);
    desk.touch();
  };
  fill();
  const at = settings.buildingAt || buildingOpensAt(desk.w, desk.h);
  return desk.open(win, at[0], at[1]);
}

// Has the toolbar's five buttons (and their keys) open the windows, and the clock wait while one
// is up, as the game's does (it pauses the city without showing it paused).
export function wireBuildings() {
  const waitedBefore = clock.waits;
  clock.waits = () =>
    !!(waitedBefore && waitedBefore()) || !!(ui.desk && ui.desk.find('buildings'));
  for (const spec of BUILDING_WINDOWS) {
    onCommand(BUILDING_COMMAND, spec.param, () => openBuildingWindow(spec.kind));
  }
}
