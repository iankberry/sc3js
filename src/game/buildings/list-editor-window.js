// The game's Building List Editor (Customize Your City): Edit List in the Building Replacement
// Manager and in the Building Replacement window opens it, and puts the window it was opened from
// out of sight until it is put away (SIMUI.DLL 0x1001c5ad, 0x1006673b).  At the left the Active
// List, the user-made buildings on the game's list; at the right the building files of the
// game's Buildings folder, or of our Other Files folder, which our Open Other File fills from
// anywhere on the computer; between them the chosen one's picture and size.  Add puts the chosen
// file's building on the list (asking first when one of its name is there), Remove takes the
// chosen building off (asking first); the tick asks once more and then changes the list for
// every city, the X changes nothing.  Where things go is list-editor-layout.js; what was read and
// what is an estimate, docs/systems/CUSTOMIZE-NOTES.md.
import {
  OTHER_FOLDER,
  forgetOtherFiles,
  keepBuildingList,
  keptBuildingList,
  otherBuildingFiles,
  readBld,
  takeOtherFiles,
} from '../../app/building-list.js';
import { spriteCanvas } from '../../app/draw.js';
import { pickFiles } from '../../app/pick-files.js';
import { cache, state } from '../../app/state.js';
import { setScene } from '../../app/view.js';
import { pruneReplacementSet } from '../../city/replacement-set.js';
import { UI_FILE } from '../../gameui/art.js';
import {
  Control,
  DropDown,
  Label,
  ListBox,
  PictureButton,
  PillButton,
  StripButton,
} from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { SIGN, messageBox } from '../../gameui/message.js';
import { COLOUR } from '../../gameui/paint.js';
import { showNotice } from '../fullscreen.js';
import {
  EDITOR_AT,
  EDITOR_ICON,
  EDITOR_QUESTION,
  EDITOR_TEXT,
  OTHER_BUILDING_ACCEPT,
  QUESTION_TABLE,
  activeEntries,
  activeWords,
  addPlace,
  buildingFileRows,
  changedList,
  sizeWords,
} from './list-editor-layout.js';
import { OTHER_FILE_WORDS } from '../files/load-layout.js';
import { PICTURE_CREAM, REPLACEMENT_TABLE, boxMiddle, boxPicture } from './replacement-layout.js';
import { ui } from '../screen.js';

const editorWords = (number) => ui.desk.paint.art.text(REPLACEMENT_TABLE, number) || '';

const questionWords = (number) => ui.desk.paint.art.text(QUESTION_TABLE, number) || '';

// The game's message table: Yes 0x1b, No 0x1c, OK 0x19, Cancel 7.
const answerWords = (number) => ui.desk.paint.art.text('sc3stringsmessage', number) || '';

// The Look in folders: the game folder's Buildings folder, the one folder of the game's the page
// reads building files from (the game's list shows the drive and every folder down to it), and
// ours, the files from elsewhere that Open Other File brought in (app/building-list.js).
const FOLDER_WORDS = ['Buildings', OTHER_FOLDER];

// The chosen building's picture on cream (0x1002ab98): a picture of the list's building that fits
// the box in its middle, as the Building Replacement window has it; a building file's own picture
// (200 x 200) made to fit the box less a pixel all round.
class EditorPicture extends Control {
  constructor(box) {
    super('picture', box.x, box.y, box.w, box.h);
    this.box = box;
    // { name, w, h } of the asset library, or { file } with a .bld picture
    this.picture = null;
    this.canvas = null;
  }
  draw(g) {
    g.fillStyle = PICTURE_CREAM;
    g.fillRect(this.x, this.y, this.w, this.h);
    const picture = this.picture;
    if (!picture) {
      return;
    }
    g.imageSmoothingEnabled = false;
    if (picture.file) {
      if (!this.canvas || this.canvas.from !== picture.file) {
        this.canvas = fileCanvas(picture.file);
      }
      g.imageSmoothingEnabled = true;
      g.drawImage(this.canvas, this.x + 1, this.y + 1, this.w - 2, this.h - 2);
      g.imageSmoothingEnabled = false;
      return;
    }
    const sprite = state.assets.sprite(picture.name);
    if (sprite) {
      const [x, y] = boxMiddle(this.box, picture.w, picture.h);
      g.drawImage(spriteCanvas(picture.name, sprite), x, y, picture.w, picture.h);
    }
  }
  get words() {
    return this.picture ? (this.picture.file ? 'file' : this.picture.name) : '';
  }
}

// A building file's picture as a canvas.
function fileCanvas(picture) {
  const canvas = document.createElement('canvas');
  canvas.width = picture.w;
  canvas.height = picture.h;
  canvas
    .getContext('2d')
    .putImageData(
      new ImageData(
        new Uint8ClampedArray(picture.px.buffer, picture.px.byteOffset, picture.w * picture.h * 4),
        picture.w,
        picture.h,
      ),
      0,
      0,
    );
  canvas.from = picture;
  return canvas;
}

// The sunken frame round the picture (the class 0x4303e5b6 the window makes, its style 0x22).
class EditorFrame extends Control {
  constructor([x, y, w, h]) {
    super('frame', x, y, w, h);
  }
  draw(g, paint) {
    paint.sunk(g, this.x, this.y, this.w, this.h);
  }
}

// The Active List: rows 16 apart in MAIN10, as the Building Replacement window's (an estimate:
// the code gives both lists the font 0xe, whose letters on a screenshot are the Replacement
// window's).
class ActiveList extends ListBox {
  get row() {
    return 16;
  }
}

// Add: the arrow pointing at the Active List with its word on it, white in the middle (the code
// gives it the font 0xd; TITLE12 is an estimate from a screenshot).
class AddArrow extends StripButton {
  constructor(at, text, click) {
    super(at.x, at.y, { file: UI_FILE.sys, number: at.number, w: at.w, h: at.h }, click);
    this.text = text;
  }
  draw(g, paint, look) {
    super.draw(g, paint, look);
    const pressed = !this.disabled && look.held && look.hot ? 1 : 0;
    const w = paint.width('title12', this.text);
    const x = this.x + Math.trunc((this.w - w) / 2) + pressed;
    const y = this.y + Math.trunc((this.h - paint.line('title12')) / 2) + pressed;
    paint.text(g, 'title12', this.text, x, y, this.disabled ? COLOUR.off : '#ffffff');
  }
  get words() {
    return this.text;
  }
}

// Opens the window.  `sets` are the sets of replacements to take the buildings taken off out of
// besides the open city's (New City's waiting set).  `done(ticked)` is called when it is put away,
// `ticked` true after its tick.  Returns the window, or null.
export function openListEditor(desk, sets = [], done = null) {
  const assets = state.assets;
  if (!desk || !assets) {
    return null;
  }
  const at = EDITOR_AT;
  // what the window holds: the Active List's rows ({ number, name, lot, one } for a building on
  // the list, { ..., added, bld, path } for one put on here), the numbers taken off, the Look in
  // rows and the files read, and which list has the choice
  const rows = activeEntries(assets.userBuildings);
  const taken = new Set();
  let files = buildingFileRows(state.buildingFiles || []);
  const read = new Map();
  const view = { side: '', ticked: false, folder: 0 };
  const win = new GameWindow({
    name: 'listEditor',
    w: at.w,
    h: at.h,
    title: editorWords(EDITOR_TEXT.title),
    modal: true,
    foot: at.foot,
    close: () => {
      if (done) {
        done(view.ticked);
      }
    },
  });
  win.add(
    new Label(at.activeLabel[0], at.activeLabel[1], editorWords(EDITOR_TEXT.active), 'main10'),
    'activeLabel',
  );
  const active = win.add(
    new ActiveList(...at.active, rows.map(activeWords), -1, (index) => pickActive(index)),
    'active',
  );
  active.font = 'main10';
  win.add(new EditorFrame(at.frame), 'frame');
  const picture = win.add(new EditorPicture(at.picture), 'picture');
  const size = win.add(new Label(at.size[0], at.size[1], '', 'main10'), 'size');
  const add = win.add(new AddArrow(at.add, editorWords(EDITOR_TEXT.add), () => addChosen()), 'add');
  add.sound = 'small';
  const remove = win.add(
    new PillButton(
      0,
      at.removeY,
      editorWords(EDITOR_TEXT.remove),
      () => removeChosen(),
      at.removeW,
    ).measure(desk.paint),
    'remove',
  );
  remove.w = at.removeW;
  remove.x = at.removeMiddle[0] + Math.trunc((at.removeMiddle[1] - remove.w) / 2);
  remove.sound = 'small';
  win.add(
    new Label(at.lookInLabel[0], at.lookInLabel[1], editorWords(EDITOR_TEXT.lookIn), 'main10'),
    'lookInLabel',
  );
  const folders = win.add(
    new DropDown(...at.folders, FOLDER_WORDS, 0, (index) => showFolder(index)).forFiles(
      FOLDER_WORDS.map(() => EDITOR_ICON.folder),
    ),
    'folders',
  );
  const fileList = new ListBox(
    ...at.files,
    files.map((row) => row.name),
    -1,
    (index) => pickFile(index),
  );
  fileList.files = true;
  fileList.icons = files.map(() => EDITOR_ICON.building);
  win.add(fileList, 'files');
  // beyond the game: building files from anywhere on the computer, into Other Files
  win.add(
    new PillButton(...at.other, OTHER_FILE_WORDS, () => openOther()).measure(desk.paint),
    'other',
  );
  // the tick (0x1002a7dc): the list changed for good after the game's question, or nothing to
  // change
  const ok = win.add(new PictureButton(at.tick[0], at.tick[1], 'ok', () => tickChosen()), 'ok');
  ok.sound = 'small';

  // A row of the Active List chosen: its picture and size; Remove on, Add off, and the Look in
  // list without a choice (0x100284e2, 0x10028cb3).
  function pickActive(index) {
    view.side = 'active';
    fileList.chosen = -1;
    active.chosen = index;
    add.disabled = true;
    const row = rows[index];
    remove.disabled = !row;
    showBuilding(row ? row.lot : 0, row ? rowPicture(row) : null);
  }
  // A file of the Look in list chosen: it is read, then its picture and size shown and Add on;
  // Remove off, and the Active List without a choice (0x100281c2, 0x10028c02).
  async function pickFile(index) {
    view.side = 'files';
    active.chosen = -1;
    fileList.chosen = index;
    remove.disabled = true;
    add.disabled = true;
    showBuilding(0, null);
    const row = files[index];
    if (!row) {
      return;
    }
    const bld = await fileBuilding(row);
    if (fileList.chosen !== index || files[index] !== row || view.side !== 'files' || !bld) {
      return;
    }
    add.disabled = false;
    showBuilding(bld.lot, bld.picture ? { file: bld.picture } : null);
  }
  async function fileBuilding(row) {
    if (!read.has(row.path)) {
      read.set(row.path, await readBld(row.file));
    }
    return read.get(row.path);
  }
  // A folder of the Look in list chosen: its files listed, none chosen (`path` chosen if given).
  async function showFolder(index, path = null) {
    view.folder = index;
    folders.chosen = index;
    const shown = index ? await otherBuildingFiles() : state.buildingFiles || [];
    if (view.folder !== index) {
      return;
    }
    files = buildingFileRows(shown);
    fileList.rows = files.map((row) => row.name);
    fileList.icons = files.map(() => EDITOR_ICON.building);
    fileList.chosen = -1;
    fileList.scrollTo(0);
    if (view.side === 'files') {
      add.disabled = true;
      showBuilding(0, null);
    }
    const at = path ? files.findIndex((row) => row.path === path) : -1;
    if (at >= 0) {
      fileList.show(at);
      pickFile(at);
    }
    desk.touch();
  }
  // Our Open Other File: the browser's file window; the building files picked are kept in the
  // browser under Other Files, which is shown with the first of them chosen.
  function openOther() {
    pickFiles('otherbuilding', OTHER_BUILDING_ACCEPT, true, async (picked) => {
      const { files: taken, refused } = await takeOtherFiles(picked);
      if (desk.find('listEditor') !== win) {
        return;
      }
      for (const file of taken) {
        read.delete(file.path);
      }
      if (refused.length) {
        showNotice('Not a building file: ' + refused.join(', '));
      }
      if (taken.length) {
        showFolder(1, taken[0].path);
      }
    });
  }
  function rowPicture(row) {
    if (row.added) {
      return row.bld.picture ? { file: row.bld.picture } : null;
    }
    const sized = (name) => {
      const sprite = assets.sprite(name);
      return sprite ? [sprite.w, sprite.h] : null;
    };
    return boxPicture(assets, row.one.table, sized, at.picture);
  }
  function showBuilding(lot, shown) {
    picture.picture = shown;
    size.text = lot ? sizeWords(editorWords(EDITOR_TEXT.size), lot) : '';
    size.measure(desk.paint);
    size.x = at.size[0] + Math.trunc((at.size[2] - size.w) / 2);
    desk.touch();
  }
  function showRows() {
    active.rows = rows.map(activeWords);
    active.scrollTo(active.top);
  }
  // Add (0x10028673): the chosen file's building into its place by name, after the game's
  // question when one of its name is there (Yes takes that one off).
  function addChosen() {
    const row = files[fileList.chosen];
    const bld = row && read.get(row.path);
    if (!bld) {
      return;
    }
    const place = addPlace(rows, bld.name);
    const put = () => {
      if (place.same) {
        takeOff(place.index);
      }
      rows.splice(place.index, 0, {
        number: bld.number >>> 0,
        name: bld.name,
        lot: bld.lot,
        added: true,
        bld,
        path: row.path,
      });
      showRows();
      active.show(place.index);
      desk.touch();
    };
    if (!place.same) {
      put();
      return;
    }
    ask(EDITOR_QUESTION.sameTitle, EDITOR_QUESTION.same, [0x1b, 0x1c], (answer) => {
      if (answer === 0) {
        put();
      }
    });
  }
  // Remove (0x10028b15): the chosen building off the list after the game's question; the row
  // that takes its place is chosen.
  function removeChosen() {
    const index = active.chosen;
    if (!rows[index]) {
      return;
    }
    ask(EDITOR_QUESTION.removeTitle, EDITOR_QUESTION.remove, [0x1b, 0x1c], (answer) => {
      if (answer !== 0 || !rows[index]) {
        return;
      }
      takeOff(index);
      showRows();
      if (rows.length) {
        pickActive(Math.min(index, rows.length - 1));
        active.show(active.chosen);
      } else {
        active.chosen = -1;
        remove.disabled = true;
        showBuilding(0, null);
      }
    });
  }
  function takeOff(index) {
    const [row] = rows.splice(index, 1);
    if (row && !row.added) {
      taken.add(row.number);
    }
  }
  // The tick: with nothing changed the window goes; otherwise the game's question, and on OK the
  // list is changed for good (SIMINIT.DLL 0x10006c35 through the scheme's slot 0x90) and the
  // window goes; on Cancel it stays.
  function tickChosen() {
    const put = rows.filter((row) => row.added);
    if (!taken.size && !put.length) {
      view.ticked = true;
      win.shut();
      return;
    }
    ask(EDITOR_QUESTION.changeTitle, EDITOR_QUESTION.change, [0x19, 7], (answer) => {
      if (answer !== 0) {
        return;
      }
      changeList(put);
      view.ticked = true;
      win.shut();
    });
  }
  function changeList(put) {
    const list = changedList(keptBuildingList(), taken, put, new Set(assets.batBuildings.keys()));
    keepBuildingList(list);
    forgetOtherFiles(list).catch((error) => console.warn(error));
    const made = [];
    for (const one of list.added) {
      const now = [...assets.userBuildings.values()].find(
        (other) => other.path === one.path && other.number === one.number,
      );
      const fresh = put.find((row) => row.path === one.path && row.number === one.number);
      const building = fresh ? assets.madeBuilding(fresh.bld, fresh.path) : now;
      if (building) {
        made.push(building);
      }
    }
    assets.useBuildingList(list.removed, made);
    // the pairs whose building is gone are taken out of the city's set and the others given
    const has = (number) => assets.userBuildings.has(number);
    const city = state.city;
    let cityChanged = false;
    if (city && city.replacementSet) {
      cityChanged = pruneReplacementSet(city.replacementSet, has) > 0;
    }
    for (const set of sets) {
      if (set && (!city || set !== city.replacementSet)) {
        pruneReplacementSet(set, has);
      }
    }
    if (city) {
      assets.use(city.sets, city.replacements);
      state.scenes.clear();
      cache.scene = null;
      setScene();
      state.dirty = true;
      if (cityChanged) {
        state.unsaved = true;
      }
    }
  }
  function ask(title, words, buttons, answer) {
    messageBox(desk, {
      title: questionWords(title),
      text: questionWords(words),
      sign: SIGN.question,
      buttons: buttons.map(answerWords),
      answer,
    });
  }

  // the first row of the Active List chosen, or of Look in when the list is empty (0x10028c64,
  // 0x10028d15)
  add.disabled = true;
  remove.disabled = true;
  if (rows.length) {
    pickActive(0);
  } else if (files.length) {
    pickFile(0);
  }
  // the game puts it in the middle of the screen (the end of 0x1002ae96)
  return desk.open(
    win,
    Math.max(0, Math.trunc((desk.w - at.w) / 2)),
    Math.max(0, Math.trunc((desk.h - at.h) / 2)),
  );
}
