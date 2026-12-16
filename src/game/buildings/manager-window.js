// The game's Building Replacement Manager (Customize Your City): the Select button beside
// "User-Made Buildings:" in New City Options and City Options opens it.  At the top left the
// user-made buildings of the lot size chosen, the one chosen drawn in the box beside the list with
// its words; along the middle the Building Set, every replaceable building of the kind and size
// the filters under it choose, the current one in the frame; Replace (the green arrow down) puts
// the list's building in place of the current one, Revert (the arrow up) takes it out again.  The
// tick keeps every change for the city, the X none (SIMUI.DLL 0x1001b3fa, 0x1001b38d).  Clear Set
// empties the city's set at once, after the game's question; Import Set adds the set of a city
// file chosen in the game's city file window, at once.  Where things go is manager-layout.js; what
// was read and what is an estimate, docs/systems/CUSTOMIZE-NOTES.md.
import { spriteCanvas } from '../../app/draw.js';
import { state } from '../../app/state.js';
import {
  clearReplacementSet,
  mergeReplacementSet,
  replacementSetOfFile,
} from '../../city/replacement-set.js';
import { UI_FILE } from '../../gameui/art.js';
import {
  Control,
  Label,
  ListBox,
  PictureButton,
  PillButton,
  StripButton,
} from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { SIGN, messageBox } from '../../gameui/message.js';
import { COLOUR } from '../../gameui/paint.js';
import { PIECES } from '../../gameui/pieces.js';
import { openListEditor } from './list-editor-window.js';
import { openLoadWindow } from '../files/load-window.js';
import {
  FILTER_SIDE,
  KIND_FILTERS,
  MANAGER_AT,
  MANAGER_KEPT,
  MANAGER_TEXT,
  SIZE_FILTERS,
  SET_STRIP,
  cellX,
  setCountWords,
  filteredEntries,
  replaceableEntries,
  scrollOf,
  scrollStep,
  stripPlaces,
} from './manager-layout.js';
import {
  DOG_EAR,
  PICTURE_CREAM,
  REPLACEMENT_TABLE,
  boxMiddle,
  boxPicture,
  lotWords,
  replacementRows,
} from './replacement-layout.js';
import {
  ReplacementInfo,
  ReplacementPicture,
  keepReplacements,
  replacementsChanged,
  userBuildingInfo,
} from './replacement-window.js';
import { ui } from '../screen.js';

const managerWords = (number) => ui.desk.paint.art.text(REPLACEMENT_TABLE, number) || '';

// The size a picture of the asset library is drawn at, or null.
const sized = (name) => {
  const sprite = state.assets.sprite(name);
  return sprite ? [sprite.w, sprite.h] : null;
};

// A picture of SYS.IXF where the window's code puts it: the frame over the strip.
class ManagerFrame extends Control {
  constructor(at) {
    super('frame', at.x, at.y, at.w, at.h);
    this.number = at.number;
  }
  draw(g, paint) {
    const image = paint.image(UI_FILE.sys, this.number);
    if (image) {
      g.drawImage(image, this.x, this.y);
    }
  }
}

// The list: rows 16 apart in MAIN10, as the Building Replacement window's (an estimate there too).
class ManagerList extends ListBox {
  get row() {
    return 16;
  }
}

// One of the strip's arrows: a step on press, and again every 300 ms while it is held
// (0x10019451 lets a held arrow step no sooner than that).  It makes no sound of its own (the
// strip's code asks for none).
class StripArrow extends StripButton {
  constructor(x, y, number, step) {
    super(x, y, { file: UI_FILE.sys, number, w: SET_STRIP.arrowW, h: SET_STRIP.arrowH }, null);
    this.step = step;
    this.stepped = null;
    this.timer = null;
    this.quiet = true;
  }
  press() {
    this.go();
    this.stop();
    if (typeof setInterval === 'function') {
      this.timer = setInterval(() => this.go(), SET_STRIP.repeatMs);
    }
  }
  release() {
    this.stop();
  }
  go() {
    if (this.stepped && !this.disabled) {
      this.stepped(this.step);
    }
  }
  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

// The Building Set (0x10018d4a): its two panels, and the row of pictures scrolling so that the
// current one stands under the frame's lower box.  A picture is the building's own, or its
// user-made building's on cream with the dog-ear at its top right.
class BuildingStrip extends Control {
  constructor(places) {
    super('strip', places.x, places.y, places.w, places.h);
    this.places = places;
    // [{ entry, one }]: the entries the filters let through and each one's user-made building
    this.cells = [];
    this.current = 0;
    this.scroll = 0;
    this.pictures = new Map();
    this.rolling = false;
  }
  setCells(cells, current) {
    this.cells = cells;
    this.current = cells.length ? Math.max(0, Math.min(cells.length - 1, current)) : 0;
    this.scroll = scrollOf(this.current);
  }
  // Moves the current one by `step` within the row (0x10018aec keeps it inside); the row rolls
  // there.  Returns whether it moved.
  move(step) {
    if (!this.cells.length) {
      return false;
    }
    const next = Math.max(0, Math.min(this.cells.length - 1, this.current + step));
    if (next === this.current) {
      return false;
    }
    this.current = next;
    this.roll();
    return true;
  }
  // The row rolls half the way to its place at each drawing (0x10018b30).
  roll() {
    const desk = ui.desk;
    if (this.rolling || !desk) {
      return;
    }
    this.rolling = true;
    const frame = () => {
      const target = scrollOf(this.current);
      this.scroll = scrollStep(this.scroll, target);
      desk.touch();
      if (this.scroll !== target && typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(frame);
      } else {
        this.scroll = target;
        this.rolling = false;
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(frame);
    } else {
      frame();
    }
  }
  // The picture of a table that fits the 100 x 100 box.
  pictureOf(table) {
    if (!table) {
      return null;
    }
    const key = table.join(':');
    if (!this.pictures.has(key)) {
      const box = { x: 0, y: 0, w: SET_STRIP.cell, h: SET_STRIP.cell };
      this.pictures.set(key, boxPicture(state.assets, table, sized, box));
    }
    return this.pictures.get(key);
  }
  draw(g, paint) {
    const { row, column } = this.places;
    const panelW = this.w - column.w;
    bevel(g, this.x, this.y, panelW, this.h, SET_STRIP.dark, true, true);
    bevel(g, this.x + 12, this.y + 11, panelW - 24, this.h - 22, SET_STRIP.dark, false, false);
    bevel(g, column.x, column.y, column.w, column.h, SET_STRIP.light, true, true);
    g.save();
    g.beginPath();
    g.rect(row.x, row.y, row.w, row.h);
    g.clip();
    const y = this.places.cellY;
    this.cells.forEach((cell, index) => {
      const x = cellX(this.places, index, this.scroll);
      if (x + SET_STRIP.cell < row.x || x > row.x + row.w) {
        return;
      }
      g.fillStyle = PICTURE_CREAM;
      g.fillRect(x, y, SET_STRIP.cell, SET_STRIP.cell);
      const picture = this.pictureOf(cell.one ? cell.one.table : cell.entry.table);
      const sprite = picture && state.assets.sprite(picture.name);
      if (sprite) {
        const box = { x, y, w: SET_STRIP.cell, h: SET_STRIP.cell };
        const [px, py] = boxMiddle(box, picture.w, picture.h);
        g.imageSmoothingEnabled = false;
        g.drawImage(spriteCanvas(picture.name, sprite), px, py, picture.w, picture.h);
      }
      if (cell.one) {
        const ear = paint.image(UI_FILE.sys, DOG_EAR.number);
        if (ear) {
          g.drawImage(ear, x + SET_STRIP.cell - DOG_EAR.w, y);
        }
      }
    });
    g.restore();
  }
  get words() {
    return this.cells
      .map((cell, index) => (index === this.current ? '> ' : '') + nameOfCell(cell))
      .join('\n');
  }
}

// A cell's name for the tests: the building's, as the city shows it with its user-made building.
const nameOfCell = (cell) =>
  cell.one ? cell.one.name : state.assets.ownName(0x57e, cell.entry.id) || String(cell.entry.id);

// A panel of the strip (0x10018fd6): two lines round it, the outer light along the top and left
// and dark along the bottom and right when raised (the other way round when sunk), the inner a
// shade nearer the middle, and the fill.  `colours` are the class's five: outer dark, outer light,
// inner dark, inner light, fill.
function bevel(g, x, y, w, h, colours, raised, fill) {
  const [outerDark, outerLight, innerDark, innerLight, face] = colours;
  const line = (colour, x0, y0, x1, y1) => {
    g.fillStyle = colour;
    g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) + 1, Math.abs(y1 - y0) + 1);
  };
  const r = x + w - 1;
  const b = y + h - 1;
  if (fill) {
    g.fillStyle = face;
    g.fillRect(x + 2, y + 2, w - 4, h - 4);
  }
  const lowOuter = raised ? outerDark : outerLight;
  const highOuter = raised ? outerLight : outerDark;
  const lowInner = raised ? innerDark : innerLight;
  const highInner = raised ? innerLight : innerDark;
  line(lowOuter, r, y, r, b);
  line(lowOuter, x, b, r, b);
  line(highOuter, x, y, r - 1, y);
  line(highOuter, x, y, x, b - 1);
  line(lowInner, r - 1, y + 1, r - 1, b - 1);
  line(lowInner, x + 1, b - 1, r - 1, b - 1);
  line(highInner, x + 1, y + 1, r - 2, y + 1);
  line(highInner, x + 1, y + 1, x + 1, b - 2);
}

// Opens the window.  `target.set` is the set of replacements the window works on (the open city's
// for City Options; New City's waiting set, which goes on the city when it is made).  `done(kept)`
// is called when the window is put away, `kept` true after its tick.  Returns the window, or null.
export function openManager(desk, target, done = null) {
  const assets = state.assets;
  if (!desk || !assets || !target || !target.set) {
    return null;
  }
  const at = MANAGER_AT;
  const set = target.set;
  const all = replaceableEntries(assets);
  // what the window holds: each entry's user-made building as the window has it (changes kept
  // only by the tick), the list of the size chosen and its choice
  const now = new Map(all.map((entry) => [entry.id, userBuilding(set.replacements.get(entry.id))]));
  const kept = MANAGER_KEPT;
  const view = { list: [], chosen: null, shown: [] };
  const win = new GameWindow({
    name: 'manager',
    w: at.w,
    h: at.h,
    title: managerWords(MANAGER_TEXT.title),
    modal: true,
    foot: at.foot,
    plates: at.plates,
    close: () => {
      for (const arrow of arrows) {
        arrow.stop();
      }
      if (done) {
        done(!!view.kept);
      }
    },
  });
  // the X and the tick sound as a tick box (0x1001c5ad: sound 13)
  win.closeBox.sound = 'tick';
  const places = stripPlaces();
  const strip = win.add(new BuildingStrip(places), 'strip');
  win.add(new ManagerFrame(at.frame), 'frame');
  const upper = win.add(new ReplacementPicture(at.upper), 'upper');
  const info = win.add(new ReplacementInfo(at.info), 'info');
  // the list and Edit List, which opens the Building List Editor
  const listBox = win.add(
    new ManagerList(...at.list, [], -1, (index) => {
      view.chosen = view.list[index] || null;
      kept.chosen = view.chosen ? view.chosen.number : null;
      showChoice();
    }),
    'list',
  );
  listBox.font = 'main10';
  const editList = new PillButton(0, at.editListY, managerWords(MANAGER_TEXT.editList), () =>
    editBuildingList(),
  ).measure(desk.paint);
  editList.x = Math.trunc((at.editListMiddle2 - editList.w) / 2);
  editList.sound = 'small';
  win.add(editList, 'editList');
  // Replace and Revert with their words
  const arrow = (one, click) => {
    const button = new StripButton(
      one.x,
      one.y,
      { file: UI_FILE.sys, number: one.number, w: one.w, h: one.h },
      click,
    );
    button.sound = 'small';
    return button;
  };
  const replace = win.add(
    arrow(at.replaceArrow, () => {
      const cell = view.shown[strip.current];
      if (cell && view.chosen && view.chosen.lot === cell.entry.lot) {
        cell.one = view.chosen;
        now.set(cell.entry.id, view.chosen);
        showButtons();
      }
    }),
    'replace',
  );
  replace.tip = managerWords(MANAGER_TEXT.replace);
  const revert = win.add(
    arrow(at.revertArrow, () => {
      const cell = view.shown[strip.current];
      if (cell) {
        cell.one = null;
        now.set(cell.entry.id, null);
        showButtons();
      }
    }),
    'revert',
  );
  revert.tip = managerWords(MANAGER_TEXT.revert);
  const replaceWords = win.add(
    new Label(0, at.replaceWordsY, managerWords(MANAGER_TEXT.replace), 'main10').measure(
      desk.paint,
    ),
    'replaceWords',
  );
  replaceWords.x = at.replaceWordsRight - replaceWords.w;
  const revertWords = win.add(
    new Label(...at.revertWords, managerWords(MANAGER_TEXT.revert), 'main10'),
    'revertWords',
  );
  // "Size:" and the size under the frame
  const sizeLabel = win.add(new Label(0, at.sizeY, '', 'main9'), 'size');
  // the strip's arrows
  const arrows = places.arrows.map((one) => {
    const button = win.add(new StripArrow(one.x, one.y, one.number, one.step), one.name);
    button.stepped = (step) => {
      if (strip.move(step)) {
        kept.current = view.shown[strip.current].entry.id;
        showButtons();
      }
    };
    return button;
  });
  // "Filters:", the count, and the two rows of filters
  const frameBottom = at.frame.y + at.frame.h;
  const filtersLabel = win.add(
    new Label(
      at.filtersX,
      frameBottom - at.filtersUp,
      managerWords(MANAGER_TEXT.filters),
      'main9',
    ).measure(desk.paint),
    'filters',
  );
  const count = win.add(
    new Label(filtersLabel.x + filtersLabel.w + 4, filtersLabel.y, '', 'main9'),
    'count',
  );
  const filterY = filtersLabel.y + filtersLabel.h;
  const kindButtons = KIND_FILTERS.map((number, i) => {
    const button = new StripButton(
      at.filtersX + i * FILTER_SIDE,
      filterY,
      { file: UI_FILE.sys, number, w: FILTER_SIDE, h: FILTER_SIDE },
      () => {
        if (kept.kind !== i) {
          kept.kind = i;
          fillStrip();
        }
        showFilters();
      },
    );
    button.sound = 'small';
    return win.add(button, 'kind' + (i + 1));
  });
  const sizesX = at.filtersX + KIND_FILTERS.length * FILTER_SIDE + at.filterGap;
  const sizeButtons = SIZE_FILTERS.map((number, i) => {
    const button = new StripButton(
      sizesX + i * FILTER_SIDE,
      filterY,
      { file: UI_FILE.sys, number, w: FILTER_SIDE, h: FILTER_SIDE },
      () => {
        if (kept.size !== i + 1) {
          kept.size = i + 1;
          fillStrip();
          fillList();
        }
        showFilters();
      },
    );
    button.sound = 'small';
    return win.add(button, 'size' + (i + 1));
  });
  // Import Set and Clear Set, as wide as the wider, one above the other at the right
  const importSet = new PillButton(0, 0, managerWords(MANAGER_TEXT.importSet), () =>
    importFrom(),
  ).measure(desk.paint);
  const clearSet = new PillButton(0, 0, managerWords(MANAGER_TEXT.clearSet), () =>
    askClear(),
  ).measure(desk.paint);
  const wide = Math.max(importSet.w, clearSet.w);
  importSet.w = clearSet.w = wide;
  const gap = Math.trunc((at.buttonsRoom - clearSet.h - importSet.h - frameBottom) / 2);
  clearSet.x = importSet.x = at.buttonsRight - wide;
  clearSet.y = at.buttonsBottom - gap - clearSet.h;
  importSet.y = clearSet.y - gap - importSet.h;
  importSet.sound = clearSet.sound = 'small';
  win.add(importSet, 'importSet');
  win.add(clearSet, 'clearSet');
  // the tick keeps the window's changes (0x1001b38d: every entry whose building differs from the
  // city's)
  const tick = PIECES.ok;
  const ok = win.add(
    new PictureButton(
      at.tickRight - tick.w,
      Math.trunc((at.tickMiddle2 - tick.h) / 2),
      'ok',
      () => {
        const changes = [];
        for (const entry of all) {
          const one = now.get(entry.id);
          const before = userBuilding(set.replacements.get(entry.id));
          if ((one && one.number) !== (before && before.number)) {
            changes.push([entry.id, one]);
          }
        }
        keepReplacements(changes, set);
        view.kept = true;
        win.shut();
      },
    ),
    'ok',
  );
  ok.sound = 'tick';

  // The strip: the entries the filters let through, the current one the one shown last time
  // where it is still there (0x1001d1b7), else the first.
  function fillStrip() {
    const shown = filteredEntries(all, kept.kind, kept.size);
    view.shown = shown.map((entry) => ({ entry, one: now.get(entry.id) }));
    const was = view.shown.findIndex((cell) => cell.entry.id === kept.current);
    strip.setCells(view.shown, Math.max(0, was));
    kept.current = view.shown.length ? view.shown[strip.current].entry.id : null;
    count.text = setCountWords(managerWords(MANAGER_TEXT.count), shown.length, all.length);
    count.lines = null;
    sizeLabel.text = managerWords(MANAGER_TEXT.size) + lotWords(kept.size);
    sizeLabel.measure(desk.paint);
    sizeLabel.x = Math.trunc((at.sizeLeft + at.sizeRight - sizeLabel.w) / 2);
    showButtons();
  }
  // The list: the user-made buildings of the size chosen (SIMINIT.DLL's list, slot 0xa0), the one
  // chosen last time where it is there (0x1001d036), else the first.
  function fillList() {
    view.list = assets.userBuildingsOf(kept.size);
    let index = view.list.findIndex((one) => one.number === kept.chosen);
    if (index < 0 && view.list.length) {
      index = 0;
    }
    listBox.rows = view.list.map((one) => one.name);
    listBox.chosen = index;
    listBox.top = 0;
    if (index >= 0) {
      listBox.show(index);
    }
    view.chosen = index >= 0 ? view.list[index] : null;
    kept.chosen = view.chosen ? view.chosen.number : null;
    showChoice();
  }
  function showChoice() {
    const chosen = view.chosen;
    upper.picture = chosen ? boxPicture(assets, chosen.table, sized, at.upper) : null;
    info.rows = replacementRows(chosen ? userBuildingInfo(chosen) : null);
    showButtons();
  }
  // Replace is live when the list has a choice and the strip a current building of its lot;
  // Revert when the current one is replaced (0x1001bb56); each greys its words with it.
  function showButtons() {
    const cell = view.shown[strip.current];
    replace.disabled = !(cell && view.chosen && view.chosen.lot === cell.entry.lot);
    revert.disabled = !(cell && cell.one);
    replaceWords.colour = replace.disabled ? COLOUR.faint : COLOUR.text;
    revertWords.colour = revert.disabled ? COLOUR.faint : COLOUR.text;
    desk.touch();
  }
  function showFilters() {
    kindButtons.forEach((button, i) => {
      button.down = i === kept.kind;
    });
    sizeButtons.forEach((button, i) => {
      button.down = i + 1 === kept.size;
    });
    desk.touch();
  }
  // After the set changed under the window (Clear Set, Import Set): every entry as the set has it
  // now (0x1001bdc3 asks each building again).
  function fromSet() {
    for (const entry of all) {
      now.set(entry.id, userBuilding(set.replacements.get(entry.id)));
    }
    for (const cell of view.shown) {
      cell.one = now.get(cell.entry.id);
    }
    showButtons();
  }
  // Edit List: the Building List Editor, this window out of sight until it goes (0x1001c5ad);
  // after its tick the list is filled again and every building of the set and of the strip
  // looked up again, those taken off the list gone (0x1001b513).
  function editBuildingList() {
    win.hidden = true;
    desk.touch();
    const opened = openListEditor(desk, [set], (ticked) => {
      win.hidden = false;
      if (ticked) {
        for (const entry of all) {
          const one = now.get(entry.id);
          now.set(entry.id, userBuilding(one ? one.number : null));
        }
        for (const cell of view.shown) {
          cell.one = now.get(cell.entry.id);
        }
        fillList();
      }
      desk.touch();
    });
    if (!opened) {
      win.hidden = false;
    }
  }
  // Clear Set: the game's question, and on Yes the set emptied at once (0x1001b5e2).
  function askClear() {
    messageBox(desk, {
      title: managerWords(MANAGER_TEXT.clearTitle),
      text: managerWords(MANAGER_TEXT.clearQuestion),
      sign: SIGN.question,
      buttons: [messageWords(0x1b), messageWords(0x1c)],
      answer: (index) => {
        if (index !== 0) {
          return;
        }
        clearReplacementSet(set);
        replacementsChanged(set);
        fromSet();
      },
    });
  }
  // Import Set: the game's city file window under its own title; the set of the city chosen is
  // added to this one at once (0x1001bdc3, SIMINIT.DLL 0x100057f9).
  function importFrom() {
    openLoadWindow(
      desk,
      'city',
      async (index) => {
        const entry = state.cities[index];
        if (!entry) {
          return;
        }
        try {
          const other = replacementSetOfFile(new Uint8Array(await entry.read()));
          if (mergeReplacementSet(set, other, (number) => assets.userBuildings.has(number))) {
            replacementsChanged(set);
          }
          fromSet();
        } catch (error) {
          console.error(error);
        }
      },
      { title: managerWords(MANAGER_TEXT.importTitle) },
    );
  }

  fillStrip();
  fillList();
  showFilters();
  // the game puts it in the middle of the screen (the end of 0x1001c95c)
  return desk.open(
    win,
    Math.max(0, Math.trunc((desk.w - at.w) / 2)),
    Math.max(0, Math.trunc((desk.h - at.h) / 2)),
  );
}

// The words of the game's message table (Yes 0x1b, No 0x1c).
const messageWords = (number) => ui.desk.paint.art.text('sc3stringsmessage', number) || '';

// The user-made building a number names, or null.
const userBuilding = (number) =>
  (number !== undefined && number !== null && state.assets.userBuildings.get(number)) || null;
