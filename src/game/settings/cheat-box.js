// The cheat box: Ctrl + Alt + Shift + C (the key's command 40) opens a line to type a cheat into
// at the top of the city view, beside our gear.  The box is SC3U.EXE's (class 0x4410c2fc, made at
// 0x4283e4; SIMSPR.DLL 0x10049d93 opens it into the city view at the view's own corner, as it
// gives no place; ours moves it clear of the gear, `cheatBoxAt`): one picture behind a field from
// (4, 4) to (308, 24), the window 8 wider and higher than the field.  Enter hands the line to the
// cheat manager (0x428576): an empty line shuts the box; a line no cheat matches leaves it open
// with the line as typed; a cheat shuts it, unless Shift or Ctrl is held, which empties the line
// and keeps the box for the next.  Esc shuts it.  Words may be pasted into the line (ours).
// What each cheat does is sim/city-hall/cheats.js's; docs/ui/CHEATS-NOTES.md has the rest.
import { state } from '../../app/state.js';
import { cityChanged } from '../../app/tool-preview.js';
import { EditField } from '../../gameui/controls.js';
import { UI_FILE } from '../../gameui/art.js';
import { GameWindow } from '../../gameui/desk.js';
import { cheatHeadline, matchCheat } from '../../sim/city-hall/cheats.js';
import { cellAt, deskAt, ui } from '../screen.js';
import { postHeadline, postWords } from '../news/ticker.js';

// The box's measures (SC3U 0x428462): the field's rectangle, and the window round it.
const CHEAT_BOX = { field: [4, 4, 0x130, 0x14], w: 0x138, h: 0x1c };

// The picture behind the field (SC3U 0x428417: picture 0xc2bf4643 of the dialogs' file) and the
// width of the edge of it that shows round the field.
const CHEAT_PICTURE = 0xc2bf4643;
const CHEAT_EDGE = 4;

// The most letters the field takes (an estimate: the game's field was not followed that far).
const CHEAT_MOST = 0x7f;

// Where the box opens: the game's place is the view's corner, under our gear, so it opens beside
// the gear instead, this far to its right, at the top (ours).  At the corner where the
// gear is not on the page.
const CHEAT_GEAR_GAP = 8;
function cheatBoxAt() {
  const gear = typeof document === 'undefined' ? null : document.getElementById('gear');
  const box = gear && gear.getBoundingClientRect();
  if (!box || !box.width || !box.height) {
    return [0, 0];
  }
  const [right] = deskAt(...cellAt({ clientX: box.right - 0.5, clientY: box.top }));
  return [right + 1 + CHEAT_GEAR_GAP, 0];
}

// Draws the box: the picture's edges round it, stretched along the sides, its corners as they are
// (the game draws the picture to the window's size; only these edges show round the field).
function paintCheatBox(g, paint, w, h) {
  const image = paint.image(UI_FILE.dialogs, CHEAT_PICTURE);
  if (!image) {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    return;
  }
  const e = CHEAT_EDGE;
  const iw = image.width;
  const ih = image.height;
  const part = (sx, sy, sw, sh, dx, dy, dw, dh) =>
    dw > 0 && dh > 0 && g.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
  part(e, e, iw - 2 * e, ih - 2 * e, e, e, w - 2 * e, h - 2 * e);
  part(0, 0, e, e, 0, 0, e, e);
  part(iw - e, 0, e, e, w - e, 0, e, e);
  part(0, ih - e, e, e, 0, h - e, e, e);
  part(iw - e, ih - e, e, e, w - e, h - e, e, e);
  part(e, 0, iw - 2 * e, e, e, 0, w - 2 * e, e);
  part(e, ih - e, iw - 2 * e, e, e, h - e, w - 2 * e, e);
  part(0, e, e, ih - 2 * e, 0, e, e, h - 2 * e);
  part(iw - e, e, e, ih - 2 * e, w - e, e, e, h - 2 * e);
}

// Does what a typed line's cheat does: to the city (sim/city-hall/cheats.js), or to the ticker.
// Returns the cheat, or null where none matched.  Our list of cheats (cheat-list.js) types its
// lines here too.
export function typeCheat(line) {
  const found = matchCheat(line);
  if (!found) {
    return null;
  }
  const { cheat } = found;
  const news = cheatHeadline(cheat, line);
  if (news) {
    if (news.words !== null) {
      postWords(news.table, news.number, news.words);
    } else {
      postHeadline(news.table, news.number);
    }
    return cheat;
  }
  const sim = state.sim;
  if (sim && sim.useCheat) {
    const changed = sim.useCheat(cheat, line);
    if (changed.ground || changed.salt) {
      cityChanged();
    }
  }
  return cheat;
}

// Opens the box, or gives its field the keys again where it is up already.  Returns the window.
export function openCheatBox(desk = ui.desk) {
  if (!desk || !state.city) {
    return null;
  }
  const open = desk.find('cheats');
  if (open) {
    desk.setFocus(open.controls.find((c) => c.kind === 'edit'));
    return open;
  }
  const { w, h } = CHEAT_BOX;
  const win = new GameWindow({
    name: 'cheats',
    w,
    h,
    shuts: false,
    strip: false,
    paintBody: (g, paint) => paintCheatBox(g, paint, w, h),
  });
  const field = win.add(new EditField(...CHEAT_BOX.field, '', CHEAT_MOST), 'line');
  win.enter = (event) => {
    const line = field.text;
    if (!line) {
      win.shut();
      return;
    }
    if (!typeCheat(line)) {
      return;
    }
    if (event && (event.shiftKey || event.ctrlKey)) {
      field.text = '';
      desk.touch();
      return;
    }
    win.shut();
  };
  desk.open(win, ...cheatBoxAt());
  desk.setFocus(field);
  return win;
}
