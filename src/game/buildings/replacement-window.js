// The game's Building Replacement window (Customize Your City): the Query window's Replace opens it
// for the building asked about.  At the left the user-made buildings whose lot is as wide as the
// building's, the one chosen drawn in the upper frame; Replace (the green arrow down) puts it in
// the lower frame, the building asked about, and Revert (the arrow up) takes it out again; the tick
// keeps what the lower frame shows for every building of that kind in the city, the X nothing.
// Where things go is replacement-layout.js; what was read and what is an estimate,
// docs/systems/CUSTOMIZE-NOTES.md.
import { spriteCanvas } from '../../app/draw.js';
import { cache, state } from '../../app/state.js';
import { setScene } from '../../app/view.js';
import { setReplacement } from '../../city/replacement-set.js';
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
import { COLOUR } from '../../gameui/paint.js';
import { PIECES } from '../../gameui/pieces.js';
import {
  DOG_EAR,
  INFO_TEXT,
  wrapWords,
  PICTURE_CREAM,
  REPLACEMENT_AT,
  REPLACEMENT_TABLE,
  REPLACEMENT_TEXT,
  boxPicture,
  replacementRows,
  boxMiddle,
  replacementTitle,
} from './replacement-layout.js';
import { openListEditor } from './list-editor-window.js';
import { ui } from '../screen.js';

// The building's occupant group (every replaceable building is under it).
const REPLACED_BUILDINGS = 0x57e;

const replacementWords = (number) => ui.desk.paint.art.text(REPLACEMENT_TABLE, number) || '';

// A building's picture in its 100 x 100 box, on cream (SIMUI.DLL 0x1005a806): the picture of its
// table in the middle, and with `dogEar` the turned-down corner at the top right, as the lower box
// shows a building that is replaced.  `pressed` and `released` are told when the pointer goes down
// on it and comes up again (the lower box shows the building as it was while it is held).
export class ReplacementPicture extends Control {
  constructor(box) {
    super('picture', box.x, box.y, box.w, box.h);
    this.box = box;
    this.picture = null;
    this.dogEar = false;
    this.pressed = null;
    this.released = null;
    this.live = true;
    this.quiet = true;
  }
  draw(g, paint) {
    g.fillStyle = PICTURE_CREAM;
    g.fillRect(this.x, this.y, this.w, this.h);
    const picture = this.picture;
    const sprite = picture && state.assets.sprite(picture.name);
    if (sprite) {
      const [x, y] = boxMiddle(this.box, picture.w, picture.h);
      g.imageSmoothingEnabled = false;
      g.drawImage(spriteCanvas(picture.name, sprite), x, y, picture.w, picture.h);
    }
    if (this.dogEar) {
      const ear = paint.image(UI_FILE.sys, DOG_EAR.number);
      if (ear) {
        g.drawImage(ear, this.x + this.w - DOG_EAR.w, this.y);
      }
    }
  }
  press() {
    if (this.pressed) {
      this.pressed();
    }
  }
  release() {
    if (this.released) {
      this.released();
    }
  }
  get words() {
    return this.picture ? this.picture.name : '';
  }
}

// A box of a building's words: Name, Architect and Size, the labels grey and the values in the
// ordinary blue (a screenshot of the window).
export class ReplacementInfo extends Control {
  constructor([x, y, w, h]) {
    super('info', x, y, w, h);
    this.rows = [];
  }
  draw(g, paint) {
    paint.sunk(g, this.x, this.y, this.w, this.h);
    // a value too long for the room left of the box's right edge (less INFO_TEXT.right) goes on
    // in lines under it and the rows after move down (ours; the game's own text runs
    // past the box, as one of its longer names would)
    const left = this.x + INFO_TEXT.x + INFO_TEXT.value;
    const room = this.x + this.w - INFO_TEXT.right - left;
    let y = this.y + INFO_TEXT.y;
    for (const [label, value] of this.rows) {
      paint.text(g, 'main9', replacementWords(label), this.x + INFO_TEXT.x, y, COLOUR.faint);
      for (const line of wrapWords(value, room, (text) => paint.width('main9', text))) {
        paint.text(g, 'main9', line, left, y, COLOUR.text);
        y += INFO_TEXT.pitch;
      }
    }
  }
  get words() {
    return this.rows.map(([label, value]) => replacementWords(label) + ' ' + value).join('\n');
  }
}

// The picture of the arrows and the two frames.
class ReplacementArrows extends Control {
  constructor() {
    const at = REPLACEMENT_AT.arrows;
    super('arrows', at.x, at.y, at.w, at.h);
  }
  draw(g, paint) {
    const image = paint.image(UI_FILE.sys, REPLACEMENT_AT.arrows.number);
    if (image) {
      g.drawImage(image, this.x, this.y);
    }
  }
}

// The list: its rows 16 apart in MAIN10, as on a screenshot of the window (the code sets the list a
// font of its own, 0xe, through 0x1005af5c; which of the port's that is was not read: an estimate).
class ReplacementList extends ListBox {
  get row() {
    return 16;
  }
}

// What a user-made building and the building asked about show in a box.
export const userBuildingInfo = (one) => ({
  name: one.name,
  architect: one.architect,
  size: one.lot,
});

// Opens the window for a building of the city (one of the city's buildings, as the Query window
// has it).  `done(changed)` is called when it is put away.  Returns the window, or null.
export function openReplacement(building, done = null) {
  const desk = ui.desk;
  const assets = state.assets;
  const city = state.city;
  if (!desk || !assets || !city || !building || !assets.isReplaceable(building.id)) {
    return null;
  }
  const id = building.id >>> 0;
  const size = Math.max(building.w || 1, building.d || 1);
  const sized = (name) => {
    const sprite = assets.sprite(name);
    return sprite ? [sprite.w, sprite.h] : null;
  };
  // the building as it is in the game's files, and its user-made building now (null for none)
  const own = assets.ownOccupant(REPLACED_BUILDINGS, id);
  const ownKey = own && own.get(0x67);
  const ownInfo = { name: assets.ownName(REPLACED_BUILDINGS, id), architect: '', size };
  const ownPicture = boxPicture(assets, ownKey && ownKey[0], sized, REPLACEMENT_AT.lower);
  const before = assets.replacementOf(id);
  let list = assets.userBuildingsOf(size);
  // what the window holds: the list's choice and what the lower box shows in place of the building
  const now = { chosen: null, lower: before };
  const at = REPLACEMENT_AT;
  const win = new GameWindow({
    name: 'replacement',
    w: at.w,
    h: at.h,
    title: replacementTitle(replacementWords(REPLACEMENT_TEXT.title), size),
    modal: true,
    foot: at.foot[3],
    plates: at.plates,
    close: () => {
      if (done) {
        done(now.kept || false);
      }
    },
  });
  // the X and the tick sound as a tick box (SIMUI.DLL 0x1006673b: sound 13)
  win.closeBox.sound = 'tick';
  win.add(new ReplacementArrows(), 'arrows');
  const upper = win.add(new ReplacementPicture(at.upper), 'upper');
  const lower = win.add(new ReplacementPicture(at.lower), 'lower');
  const upperInfo = win.add(new ReplacementInfo(at.upperInfo), 'upperInfo');
  const lowerInfo = win.add(new ReplacementInfo(at.lowerInfo), 'lowerInfo');
  const queried = new Label(
    at.queried[0],
    at.queried[1],
    replacementWords(REPLACEMENT_TEXT.queried),
    'title12',
    COLOUR.title,
  );
  win.add(queried, 'queried');
  const replaceWords = win.add(
    new Label(0, at.replaceWordsY, replacementWords(REPLACEMENT_TEXT.replace), 'main10').measure(
      desk.paint,
    ),
    'replaceWords',
  );
  replaceWords.x = at.replaceWordsRight - replaceWords.w;
  const revertWords = win.add(
    new Label(...at.revertWords, replacementWords(REPLACEMENT_TEXT.revert), 'main10'),
    'revertWords',
  );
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
  // Replace (0x10066cae): the list's choice goes into the lower box; Revert (0x1006714e) takes it
  // out; each switches Revert on or off and greys its words with it
  const replace = win.add(
    arrow(at.replaceArrow, () => {
      if (now.chosen) {
        now.lower = now.chosen;
        show();
      }
    }),
    'replace',
  );
  replace.tip = replacementWords(REPLACEMENT_TEXT.replace);
  const revert = win.add(
    arrow(at.revertArrow, () => {
      now.lower = null;
      show();
    }),
    'revert',
  );
  revert.tip = replacementWords(REPLACEMENT_TEXT.revert);
  // the list, its first row chosen, or the building's user-made building if it has one
  // (0x10066d43)
  const listBox = win.add(
    new ReplacementList(...at.list, [], -1, (index) => {
      now.chosen = list[index] || null;
      show();
    }),
    'list',
  );
  listBox.font = 'main10';
  function fillList() {
    const first = Math.max(
      0,
      list.findIndex((one) => now.lower && one.number === now.lower.number),
    );
    now.chosen = list[first] || null;
    listBox.rows = list.map((one) => one.name);
    listBox.chosen = list.length ? first : -1;
    listBox.top = 0;
    listBox.show(first);
  }
  fillList();
  // Edit List opens the Building List Editor, this window out of sight until it goes
  // (0x1006673b); after its tick the list is filled again, and a building in the lower box that
  // was taken off the list is reverted (0x1006600a)
  const editList = new PillButton(0, 0, replacementWords(REPLACEMENT_TEXT.editList), () => {
    win.hidden = true;
    desk.touch();
    const opened = openListEditor(desk, [], (ticked) => {
      win.hidden = false;
      if (ticked) {
        list = assets.userBuildingsOf(size);
        if (now.lower && !assets.userBuildings.has(now.lower.number)) {
          now.lower = null;
        } else if (now.lower) {
          now.lower = assets.userBuildings.get(now.lower.number);
        }
        fillList();
        show();
      }
      desk.touch();
    });
    if (!opened) {
      win.hidden = false;
    }
  }).measure(desk.paint);
  editList.x = Math.trunc((at.arrows.x + 0x11 - editList.w) / 2);
  editList.y = at.list[1] + at.list[3] + at.editListDown;
  editList.sound = 'small';
  win.add(editList, 'editList');
  // the tick keeps what the lower box shows (SIMUI.DLL 0x1006673b closes with 1; the Query
  // window's code then asks SIMINIT.DLL to make the replacement)
  const tick = PIECES.ok;
  const ok = win.add(
    new PictureButton(
      at.tickRight - tick.w,
      Math.trunc((at.tickMiddle2 - tick.h) / 2),
      'ok',
      () => {
        now.kept = keepReplacement(id, now.lower);
        win.shut();
      },
    ),
    'ok',
  );
  ok.sound = 'tick';
  // while the pointer holds the lower box down it shows the building as it was; let go, it shows
  // the replacement again, with the words of the list's choice (0x10066892: the game's own way)
  lower.pressed = () => {
    if (now.lower) {
      now.peek = true;
      show();
    }
  };
  lower.released = () => {
    if (now.peek) {
      now.peek = false;
      show();
      lowerInfo.rows = replacementRows(now.chosen ? userBuildingInfo(now.chosen) : null);
      desk.touch();
    }
  };
  function show() {
    const chosen = now.chosen;
    upper.picture = chosen ? boxPicture(assets, chosen.table, sized, at.upper) : null;
    upperInfo.rows = replacementRows(chosen ? userBuildingInfo(chosen) : null);
    const shown = now.peek ? null : now.lower;
    lower.picture = shown ? boxPicture(assets, shown.table, sized, at.lower) : ownPicture;
    lower.dogEar = !!shown;
    lowerInfo.rows = replacementRows(shown ? userBuildingInfo(shown) : ownInfo);
    replace.disabled = !chosen;
    revert.disabled = !now.lower;
    replaceWords.colour = replace.disabled ? COLOUR.faint : COLOUR.text;
    revertWords.colour = revert.disabled ? COLOUR.faint : COLOUR.text;
    desk.touch();
  }
  show();
  // the game puts it in the middle of the screen
  return desk.open(
    win,
    Math.max(0, Math.trunc((desk.w - at.w) / 2)),
    Math.max(0, Math.trunc((desk.h - at.h) / 2)),
  );
}

// Keeps a building's replacement in the city: `one` the user-made building, or null for the
// building as it was.  Every building of the kind is drawn again.  Returns whether anything
// changed.
export function keepReplacement(id, one) {
  return keepReplacements([[id, one]]);
}

// Keeps several: [[occupant number, user-made building or null], ...] put into a set of
// replacements (the open city's when not given; New City's waiting set otherwise, which nothing
// draws yet).  The game asks SIMINIT.DLL for each (its scheme's slot 0xa4).  Returns whether
// anything changed.
export function keepReplacements(pairs, set = state.city && state.city.replacementSet) {
  const assets = state.assets;
  if (!set || !assets) {
    return false;
  }
  let changed = false;
  for (const [id, one] of pairs) {
    const before = set.replacements.get(id);
    const after = one ? one.number : undefined;
    if (before === after) {
      continue;
    }
    const listed = assets.replaceableList().get(id);
    setReplacement(set, id, one ? one.number : null, listed && listed.type);
    changed = true;
  }
  if (changed) {
    replacementsChanged(set);
  }
  return changed;
}

// After a change to a set of replacements: the open city's is drawn again in it and counts as
// changed.
export function replacementsChanged(set) {
  const city = state.city;
  if (!city || set !== city.replacementSet) {
    return;
  }
  state.assets.use(city.sets, city.replacements);
  state.scenes.clear();
  cache.scene = null;
  setScene();
  state.unsaved = true;
  state.dirty = true;
}
