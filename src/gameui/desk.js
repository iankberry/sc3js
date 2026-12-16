// The game's windows on the screen: what a window is, the pile of open ones, drawing them into a
// layer that counts in the game's pixels, and handing the pointer to whatever is under it.  A page
// lays the layer over its picture in whole blocks of screen pixels and tells the desk where the
// pointer is in the layer's pixels (game/screen.js does both for the game page).
import { PictureButton } from './controls.js';
import { COLOUR, blankCanvas } from './paint.js';
import { PIECES } from './pieces.js';

// A window's frame, measured on the longplays (docs/ui/GAME-PAGE-NOTES.md): a white line along
// the top and left and a black one along the bottom and right; the clouds from edge to edge; the
// blue title plate 4 in from the top and sides and 31 tall, joined to a strip 8 wide down the left
// side; the title's words 8 in and 8 down; the X 31 from the right edge and 7 down; the tick 50
// from the right edge and 37 from the bottom.  A window may have a second plate along its bottom
// for its buttons (a message, the tips window), be without the strip (the Load City window, a
// message) or without the X (the tips window, the box that fills while a city is read), and have
// its tick somewhere else: each as measured for that window (docs/ui/OPENING-SCREENS-NOTES.md).
const PLATE_IN = 4;

const PLATE_BOTTOM = 34;

const STRIP_RIGHT = 11;

const TITLE_AT = [8, 8];

// Where the price's box goes from the pointer's hot spot (docs/ui/FRAME-NOTES.md).
const TAG_AT = [10, 45];

// The rows of a window by which it is dragged: its title plate.
const DRAG_ROWS = PLATE_BOTTOM + 1;

export class GameWindow {
  // `name` is for the tests; `title` the words on the plate; `close` what the X (and Esc) does,
  // after the window is put away; `tick` true for a tick button at the bottom right that does the
  // same; `modal` true for a window that must be answered before anything under it can be used.
  //
  // A piece of the frame round the city (the toolbar, the information bar, the small map) is a
  // window too, with `panel` true: it has no body, plate or X of its own and draws itself with
  // `paintPanel(g, paint, desk)`; it stays where `place(deskW, deskH)` puts it on every change of
  // the screen's size, behind every ordinary window, and is not dragged.  `solid(x, y)` says
  // which of its points are its own where it is not a rectangle (the rest belong to the city).
  //
  // `strip` false leaves out the strip down the left side, and a number makes it end at that x
  // instead of STRIP_RIGHT (the Data Map window's holds its buttons); `foot` is the height of a
  // plate along the bottom (0 for none); `shuts` false leaves out the X; `tickAt` puts the tick at
  // a place of its own ([x, y]); `stays` true makes Esc leave the window alone.  `plates` are more
  // blue plates ([x, y, w, h] each) joined to the frame's (the petitioner's window has three);
  // `fixed` true keeps the window where it was opened (a note laid over another window).  `back` is
  // what the left arrow beside the X does, for a page that leads back to the one it was opened from
  // (the advisers' briefings); none without it.  `paintBody(g, paint)` draws a window that has a
  // picture of its own in place of the clouds, plates and title (the cheat box).
  constructor({
    name,
    w,
    h,
    title = '',
    close = null,
    tick = false,
    modal = false,
    panel = false,
    place = null,
    paintPanel = null,
    solid = null,
    strip = true,
    foot = 0,
    shuts = true,
    tickAt = null,
    stays = false,
    plates = [],
    fixed = false,
    back = null,
    paintBody = null,
  }) {
    this.name = name;
    this.x = 0;
    this.y = 0;
    this.w = w;
    this.h = h;
    this.title = title;
    this.close = close;
    this.modal = modal;
    this.panel = panel;
    this.place = place;
    this.paintPanel = paintPanel;
    this.solid = solid;
    this.strip = strip;
    this.foot = foot;
    this.stays = stays;
    this.plates = plates;
    this.fixed = fixed;
    this.paintBody = paintBody;
    this.controls = [];
    this.desk = null;
    // true keeps it on the desk out of sight and out of reach (the frame's pieces, hidden)
    this.hidden = false;
    // what Enter does while one of its fields has the keys, or null
    this.enter = null;
    const shut = () => this.shut();
    this.closeBox =
      panel || !shuts ? null : this.add(new PictureButton(w - 31, 7, 'close', shut), 'close');
    // the arrow stands against the X, as the game lines the plate's buttons up from its right end
    this.backBox =
      back && !panel ? this.add(new PictureButton(w - 31 - 24, 7, 'back', back), 'back') : null;
    // the game's windows sound the arrow with the small click (SIMUI.DLL 0x1000a202, 0x1000658d,
    // 0x10007c7a: event 17)
    if (this.backBox) {
      this.backBox.sound = 'small';
    }
    const [tickX, tickY] = tickAt || [w - 50, h - 37];
    this.tick = tick ? this.add(new PictureButton(tickX, tickY, 'ok', shut), 'ok') : null;
  }
  // Adds a control and returns it.
  add(control, name = '') {
    control.name = name || control.name;
    this.controls.push(control);
    return control;
  }
  // Takes out every control but the frame's own, for a window that is laid out again.
  clear() {
    this.controls = this.controls.filter(
      (c) => c === this.closeBox || c === this.tick || c === this.backBox,
    );
  }
  // Puts the window away, as its X does.
  shut() {
    if (this.desk) {
      this.desk.close(this);
    }
    if (this.close) {
      this.close();
    }
  }
  // The topmost live control at a point of the window, or null.  An open drop-down's rows come
  // before everything.
  controlAt(x, y) {
    const open = this.controls.find((c) => c.popup && !c.hidden && c.has(x, y));
    if (open) {
      return open;
    }
    for (let i = this.controls.length - 1; i >= 0; i--) {
      const control = this.controls[i];
      if (control.live && !control.hidden && control.has(x, y)) {
        return control;
      }
    }
    return null;
  }
  // Whether a point of the desk is on the window (or on the rows of a drop-down open in it).
  has(x, y) {
    const inX = x - this.x;
    const inY = y - this.y;
    return (
      (inX >= 0 &&
        inY >= 0 &&
        inX < this.w &&
        inY < this.h &&
        (!this.solid || this.solid(inX, inY))) ||
      this.controls.some((c) => c.popup && !c.hidden && c.has(inX, inY))
    );
  }
  draw(g, paint, desk) {
    const { w, h } = this;
    if (this.panel) {
      if (this.paintPanel) {
        this.paintPanel(g, paint, desk);
      }
      this.drawControls(g, paint, desk);
      return;
    }
    if (this.paintBody) {
      this.paintBody(g, paint);
      this.drawControls(g, paint, desk);
      return;
    }
    // the clouds, laid from the window's own corner
    const body = PIECES.body;
    const clouds = paint.image(body.file, body.number);
    for (let y = 0; y < h; y += body.h) {
      for (let x = 0; x < w; x += body.w) {
        const cw = Math.min(body.w, w - x);
        const ch = Math.min(body.h, h - y);
        if (clouds) {
          g.drawImage(clouds, 0, 0, cw, ch, x, y, cw, ch);
        }
      }
    }
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, 1);
    g.fillRect(0, 0, 1, h);
    g.fillStyle = '#000000';
    g.fillRect(0, h - 1, w, 1);
    g.fillRect(w - 1, 0, 1, h);
    // the plate, the strip and the plate along the bottom: their outline, then the blue inside
    const right = w - 1 - PLATE_IN;
    const bottom = h - 1 - PLATE_IN;
    const plates = [[PLATE_IN, PLATE_IN, right - PLATE_IN + 1, PLATE_BOTTOM - PLATE_IN + 1]];
    if (this.strip) {
      const stripRight = typeof this.strip === 'number' ? this.strip : STRIP_RIGHT;
      plates.push([PLATE_IN, PLATE_IN, stripRight - PLATE_IN + 1, bottom - PLATE_IN + 1]);
    }
    if (this.foot) {
      plates.push([PLATE_IN, bottom - this.foot + 1, right - PLATE_IN + 1, this.foot]);
    }
    plates.push(...this.plates);
    g.fillStyle = COLOUR.plateLine;
    for (const [x, y, wide, tall] of plates) {
      g.fillRect(x, y, wide, tall);
    }
    g.fillStyle = COLOUR.plate;
    for (const [x, y, wide, tall] of plates) {
      g.fillRect(x + 1, y + 1, wide - 2, tall - 2);
    }
    paint.text(g, 'title12', this.title, TITLE_AT[0], TITLE_AT[1], COLOUR.title);
    this.drawControls(g, paint, desk);
  }
  drawControls(g, paint, desk) {
    for (const control of this.controls) {
      if (!control.hidden) {
        control.draw(g, paint, { hot: desk.hot === control, held: desk.held === control });
      }
    }
    for (const control of this.controls) {
      if (control.drawPopup && !control.hidden) {
        control.drawPopup(g, paint);
      }
    }
  }
}

export class Desk {
  // `paint` draws; `changed()` is called whenever the layer has to be drawn again.
  constructor(paint, changed) {
    this.paint = paint;
    this.changed = changed || (() => {});
    // the open windows, the one in front last
    this.windows = [];
    this.w = 0;
    this.h = 0;
    [this.layer, this.g] = blankCanvas(1, 1);
    this.stale = true;
    // the control under the pointer and the one it is pressed on; the window being dragged
    this.hot = null;
    this.held = null;
    this.heldIn = null;
    this.dragging = null;
    this.dragFrom = [0, 0];
    // how many times the layer was drawn, for the Information page and the tests
    this.drawn = 0;
    // the price that follows the pointer while a tool is in hand: { text, x, y } with the
    // pointer's place, or null; and the part of the screen it is kept inside ({ x, y, w, h }),
    // the whole of it where none is given
    this.tag = null;
    this.tagRoom = null;
    // the field the keys go to (a control with `typing`), or null
    this.focus = null;
    // a page that makes sound puts a function here: it is told 'click' when a button was
    // clicked, 'tick' for a tick box or a radio button, 'close' for a window's X, 'small' for the
    // left arrow beside it, or what a control's `sound` says; nothing for a control that is
    // `quiet`.  A window's code may tell it the same words itself.
    this.heard = null;
    // what the page draws over every window, (g, paint), or null
    this.mark = null;
  }
  // The tip on show: the words of the control under the pointer and where their box goes, or
  // null.  The box's right edge is 3 left of the control and it is centred on the control's
  // height (measured on the toolbar: docs/ui/FRAME-NOTES.md); a control may ask for it above
  // itself instead.
  tipShown() {
    const control = this.hot;
    const win = control && this.windows.find((one) => one.controls.includes(control));
    if (!win || !control.tip || this.held) {
      return null;
    }
    const [w, h] = this.paint.note(null, control.tip);
    const above = control.tipSide === 'above';
    const x = above ? win.x + control.x : win.x + control.x - 3 - w;
    const y = above
      ? win.y + control.y - 3 - h
      : win.y + control.y + Math.round((control.h - h) / 2);
    return {
      text: control.tip,
      x: Math.max(0, Math.min(this.w - w, x)),
      y: Math.max(0, Math.min(this.h - h, y)),
      w,
      h,
    };
  }
  // The price on show and where its box goes, or null: its top left corner 10 right of and 45
  // below the pointer, moved to the pointer's other side where it would leave its room.
  tagShown() {
    const tag = this.tag;
    if (!tag || !tag.text) {
      return null;
    }
    const room = this.tagRoom || { x: 0, y: 0, w: this.w, h: this.h };
    const [w, h] = this.paint.note(null, tag.text);
    let x = tag.x + TAG_AT[0];
    let y = tag.y + TAG_AT[1];
    if (x + w > room.x + room.w) {
      x = tag.x - TAG_AT[0] - w;
    }
    if (y + h > room.y + room.h) {
      y = tag.y - TAG_AT[0] - h;
    }
    return { text: tag.text, x: Math.max(room.x, x), y: Math.max(room.y, y), w, h };
  }
  // Sets the price beside the pointer, or takes it away with no words.
  setTag(text, x, y) {
    const now = text ? { text, x, y } : null;
    const was = this.tag;
    if ((was && now && was.text === text && was.x === x && was.y === y) || (!was && !now)) {
      return;
    }
    this.tag = now;
    this.touch();
  }
  // Says the layer must be drawn again.
  touch() {
    this.stale = true;
    this.changed();
  }
  // The size of the layer in the game's pixels; windows are moved to stay inside it.
  resize(w, h) {
    if (w === this.w && h === this.h) {
      return;
    }
    this.w = w;
    this.h = h;
    this.layer.width = Math.max(1, w);
    this.layer.height = Math.max(1, h);
    this.g.imageSmoothingEnabled = false;
    for (const win of this.windows) {
      this.keepInside(win);
    }
    this.touch();
  }
  // Keeps an ordinary window on the screen; a piece of the frame is put where it belongs.
  keepInside(win) {
    if (win.panel) {
      if (win.place) {
        win.place(this.w, this.h);
      }
      return;
    }
    win.x = Math.max(0, Math.min(this.w - win.w, win.x));
    win.y = Math.max(0, Math.min(this.h - win.h, win.y));
  }
  // Opens a window in front of the others: at (x, y), or in the middle of the screen.
  open(win, x, y) {
    this.close(win);
    win.desk = this;
    win.x = x === undefined ? Math.round((this.w - win.w) / 2) : x;
    win.y = y === undefined ? Math.round((this.h - win.h) / 2) : y;
    this.keepInside(win);
    if (win.panel) {
      // behind every ordinary window, in front of the pieces opened before it
      const first = this.windows.findIndex((other) => !other.panel);
      this.windows.splice(first < 0 ? this.windows.length : first, 0, win);
    } else {
      this.windows.push(win);
    }
    this.touch();
    return win;
  }
  // Takes a window off the screen (without doing what its X does).
  close(win) {
    const at = this.windows.indexOf(win);
    if (at < 0) {
      return;
    }
    this.windows.splice(at, 1);
    if (this.heldIn === win) {
      this.held = this.heldIn = null;
    }
    if (this.dragging === win) {
      this.dragging = null;
    }
    if (this.focus && win.controls.includes(this.focus)) {
      this.setFocus(null);
    }
    this.hot = null;
    this.touch();
  }
  // The open window of a name, or null.
  find(name) {
    return this.windows.find((win) => win.name === name) || null;
  }
  // The window in front.
  get front() {
    return this.windows[this.windows.length - 1] || null;
  }
  // The window a point of the layer is on, front first; under a window that must be answered
  // nothing else is reached.
  windowAt(x, y) {
    for (let i = this.windows.length - 1; i >= 0; i--) {
      const win = this.windows[i];
      if (win.hidden) {
        continue;
      }
      if (win.has(x, y)) {
        return win;
      }
      if (win.modal) {
        return null;
      }
    }
    return null;
  }
  // Whether the pointer at a point of the layer belongs to the windows and not to the city: on a
  // window, held on one, or anywhere while a window must be answered.
  takes(x, y) {
    return (
      !!this.held ||
      !!this.dragging ||
      !!this.windowAt(x, y) ||
      this.windows.some((win) => win.modal)
    );
  }
  // The layer, drawn again if anything changed.
  draw() {
    if (this.stale) {
      this.stale = false;
      this.drawn++;
      const g = this.g;
      g.clearRect(0, 0, this.w, this.h);
      for (const win of this.windows) {
        if (win.hidden) {
          continue;
        }
        g.save();
        g.translate(win.x, win.y);
        win.draw(g, this.paint, this);
        g.restore();
      }
      // over everything: a mark of the page's (the right button's anchor), the price beside the
      // pointer, then the tip
      if (this.mark) {
        this.mark(g, this.paint);
      }
      for (const note of [this.tagShown(), this.tipShown()]) {
        if (note) {
          this.paint.note(g, note.text, note.x, note.y);
        }
      }
    }
    return this.layer;
  }
  // Draws one part of the layer again ({ x, y, w, h } in its pixels) and leaves the rest as it is:
  // for something small that changes often (the ticker, an adviser's face).  Everything that
  // lies over that part is drawn again in it, in order.  Nothing to do while the whole layer is
  // to be drawn anyway.  The page draws the layer over the city on its next frame.
  touchPart(x, y, w, h) {
    if (this.stale || w <= 0 || h <= 0) {
      return;
    }
    const g = this.g;
    const meets = (a) => a.x < x + w && a.y < y + h && a.x + a.w > x && a.y + a.h > y;
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.clearRect(x, y, w, h);
    for (const win of this.windows) {
      if (meets(win)) {
        g.save();
        g.translate(win.x, win.y);
        win.draw(g, this.paint, this);
        g.restore();
      }
    }
    for (const note of [this.tagShown(), this.tipShown()]) {
      if (note && meets(note)) {
        this.paint.note(g, note.text, note.x, note.y);
      }
    }
    g.restore();
    this.parts = (this.parts || 0) + 1;
  }
  // The name of the pointer the control under the pointer asks for (one of the game's: the
  // ticker's hand over a headline that does something), or '' for the plain arrow.
  pointerName() {
    const control = this.hot;
    return control && !this.held && control.pointer ? control.pointer() : '';
  }
  // ----- the pointer, in the layer's pixels -----
  // Each returns whether the windows took it.
  pointerDown(x, y) {
    const win = this.windowAt(x, y);
    if (!win) {
      // a click beside an open drop-down shuts it
      const shut = this.shutDropDowns(null);
      return shut || this.windows.some((win) => win.modal);
    }
    if (win !== this.front && !win.panel) {
      this.windows.splice(this.windows.indexOf(win), 1);
      this.windows.push(win);
    }
    const inX = x - win.x;
    const inY = y - win.y;
    const control = win.controlAt(inX, inY);
    this.shutDropDowns(control);
    if (control && control.typing && !control.disabled) {
      this.setFocus(control);
    }
    if (control && !control.disabled) {
      this.held = control;
      this.heldIn = win;
      this.hot = control;
      control.press(inX, inY);
    } else if (!control && !win.panel && !win.fixed && inY < DRAG_ROWS && inX < win.w) {
      this.dragging = win;
      this.dragFrom = [inX, inY];
    }
    this.touch();
    return true;
  }
  pointerMove(x, y) {
    if (this.dragging) {
      this.dragging.x = x - this.dragFrom[0];
      this.dragging.y = y - this.dragFrom[1];
      this.keepInside(this.dragging);
      this.touch();
      return true;
    }
    const win = this.held ? this.heldIn : this.windowAt(x, y);
    const control = win ? win.controlAt(x - win.x, y - win.y) : null;
    if (this.held) {
      this.held.drag(x - win.x, y - win.y);
      this.hot = control === this.held ? control : null;
      this.touch();
      return true;
    }
    if (control && control.hover) {
      control.hover(x - win.x, y - win.y);
      this.touch();
    }
    if (control !== this.hot) {
      this.hot = control;
      this.touch();
    }
    return !!win || this.windows.some((win) => win.modal);
  }
  pointerUp(x, y) {
    if (this.dragging) {
      this.dragging = null;
      return true;
    }
    if (!this.held) {
      return !!this.windowAt(x, y);
    }
    const control = this.held;
    const win = this.heldIn;
    this.held = this.heldIn = null;
    const inX = x - win.x;
    const inY = y - win.y;
    const inside = control.has(inX, inY) && win.controlAt(inX, inY) === control;
    if (inside && this.heard && !control.disabled) {
      const what = this.soundOf(win, control);
      if (what) {
        this.heard(what);
      }
    }
    control.release(inX, inY, inside);
    const now = this.windowAt(x, y);
    this.hot = now ? now.controlAt(x - now.x, y - now.y) : null;
    this.touch();
    return true;
  }
  // The sound a click on a control of a window makes: its own, or the kit's choice by its kind (a
  // button 12, a tick box or radio 13, the X 56), or '' for none.
  soundOf(win, control) {
    if (control.quiet) {
      return '';
    }
    return control.sound !== undefined
      ? control.sound
      : control === win.closeBox
        ? 'close'
        : control.kind === 'tick' || control.kind === 'radio'
          ? 'tick'
          : control.click
            ? 'click'
            : '';
  }
  // The pointer left the page.
  pointerGone() {
    if (this.hot) {
      this.hot = null;
      this.touch();
    }
  }
  wheel(x, y, steps) {
    const win = this.windowAt(x, y);
    const control = win ? win.controlAt(x - win.x, y - win.y) : null;
    if (control) {
      control.wheel(steps);
      this.touch();
    }
    return !!win || this.windows.some((win) => win.modal);
  }
  // Shuts every open drop-down but `keep`.  Returns whether one was shut.
  shutDropDowns(keep) {
    let shut = false;
    for (const win of this.windows) {
      for (const control of win.controls) {
        if (control.open && control !== keep) {
          control.open = false;
          shut = true;
        }
      }
    }
    if (shut) {
      this.touch();
    }
    return shut;
  }
  // Gives the keys to a field (null for none).
  setFocus(control) {
    if (this.focus === control) {
      return;
    }
    if (this.focus) {
      this.focus.focused = false;
    }
    this.focus = control;
    if (control) {
      control.focused = true;
    }
    this.touch();
  }
  // A key pressed: the field that has the keys takes what it types, Tab goes to the next field of
  // its window (Shift the one before) and Enter does what the window's `enter(event)` says.  Esc is
  // left to escape().  Returns whether the windows took the key.
  key(event) {
    const field = this.focus;
    const win = field && this.windows.find((one) => one.controls.includes(field));
    if (!win || event.key === 'Escape') {
      return false;
    }
    if (event.key === 'Tab') {
      const fields = win.controls.filter((c) => c.typing && !c.hidden && !c.disabled);
      const at = fields.indexOf(field);
      const next = fields[(at + (event.shiftKey ? -1 : 1) + fields.length) % fields.length];
      this.setFocus(next);
      next.chosen = true;
      return true;
    }
    if (event.key === 'Enter' && !field.takesEnter) {
      if (win.enter) {
        win.enter(event);
      }
      return true;
    }
    if (field.key(event)) {
      this.touch();
      return true;
    }
    return false;
  }
  // Words pasted: the field that has the keys takes them.  Returns whether it did.
  paste(words) {
    const field = this.focus;
    const up = field && this.windows.some((one) => one.controls.includes(field));
    if (!up || !field.paste || !field.paste(words)) {
      return false;
    }
    this.touch();
    return true;
  }
  // Esc: puts the window in front away, as its X does.  Returns whether there was one.
  escape() {
    if (this.shutDropDowns(null)) {
      return true;
    }
    const win = this.front;
    if (!win || win.panel) {
      return false;
    }
    if (!win.stays) {
      win.shut();
    }
    return true;
  }
  // What is on the screen, for the tests: each window with its rectangle and its controls with
  // theirs (in the layer's pixels) and their words.
  tree() {
    return this.windows.map((win) => ({
      name: win.name,
      panel: win.panel || undefined,
      title: win.title,
      x: win.x,
      y: win.y,
      w: win.w,
      h: win.h,
      controls: win.controls
        .filter((control) => !control.hidden)
        .map((control) => ({
          kind: control.kind,
          name: control.name,
          x: win.x + control.x,
          y: win.y + control.y,
          w: control.w,
          h: control.h,
          words: control.words,
          disabled: control.disabled,
          on: control.on,
          value: control.value,
          chosen: control.chosen,
          focused: control.focused || undefined,
          colour: control.colour,
          tip: control.tip || undefined,
        })),
    }));
  }
}
