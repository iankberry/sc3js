// The controls of the game's windows, drawn from its own pictures: a label, a picture in its sunken
// box, the two kinds of button, the tick box, the radio button, the slider, the list with its
// scroll bar and the drop-down list; the paper words are set on, a field of words, the round
// button with words and the bar that fills.  A control has a rectangle inside its window, draws
// itself and answers the pointer; it knows nothing of cities.  docs/ui/GAME-PAGE-NOTES.md says
// where each measure comes from, and docs/ui/OPENING-SCREENS-NOTES.md for those of the load window,
// the messages and the tips.
import { COLOUR, plate } from './paint.js';
import { BUTTON, PIECES, SCROLL, TICK } from './pieces.js';

// What every control is: a rectangle in its window's own pixels and what the pointer does to it.
// `look` in draw() is { hot, held }: whether the pointer is over the control and whether it is
// pressed on it.
export class Control {
  constructor(kind, x, y, w, h) {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    // a name for the tests and for whoever lays the window out
    this.name = '';
    this.hidden = false;
    this.disabled = false;
    // whether the pointer does anything to it
    this.live = false;
    // the words of its tip, shown while the pointer is over it (desk.js), and which side of it
    // the tip goes: 'left' as the toolbar's, or 'above'
    this.tip = '';
    this.tipSide = 'left';
    // a control whose click makes a sound of its own (a speed of the clock, a zoom) is quiet: the
    // desk does not report its click to be heard (desk.js, `heard`)
    this.quiet = false;
    // what the desk reports its click as, where the window's own code says (desk.js, `heard`):
    // 'click', 'small', 'tick' or 'close'; undefined for the kit's choice by the kind of control
    this.sound = undefined;
  }
  // Whether a point of the window is on the control.
  has(x, y) {
    return x >= this.x && y >= this.y && x < this.x + this.w && y < this.y + this.h;
  }
  draw() {}
  press() {}
  drag() {}
  release() {}
  wheel() {}
  // The words on it, for the tests.
  get words() {
    return '';
  }
}

// Words in one of the game's fonts.  With `width` the words are cut into lines no wider than that;
// `align` 'right' ends them at x + width instead of starting them at x.
export class Label extends Control {
  constructor(x, y, text, font = 'main9', colour = COLOUR.text, width = 0, align = 'left') {
    super('label', x, y, width, 0);
    this.text = text;
    this.font = font;
    this.colour = colour;
    this.width = width;
    this.align = align;
    this.lines = null;
  }
  // Works the lines and the rectangle out, once the fonts are at hand.
  measure(paint) {
    const wrapped = this.width && this.align === 'left';
    this.lines = wrapped ? paint.wrap(this.font, this.text, this.width) : [this.text];
    this.w = this.width || paint.width(this.font, this.text);
    this.h = this.lines.length * paint.line(this.font);
    return this;
  }
  draw(g, paint) {
    if (!this.lines) {
      this.measure(paint);
    }
    this.lines.forEach((line, i) => {
      const x =
        this.align === 'right' ? this.x + this.width - paint.width(this.font, line) : this.x;
      paint.text(g, this.font, line, x, this.y + i * paint.line(this.font), this.colour);
    });
  }
  get words() {
    return this.text;
  }
}

// A plain plate in the title's blue with its lighter line round it, to lay under controls that are
// drawn on one (the slider).
export class Plate extends Control {
  constructor(x, y, w, h) {
    super('plate', x, y, w, h);
  }
  draw(g) {
    plate(g, this.x, this.y, this.w, this.h);
  }
}

// The paper words are set on in a message, the tips window and the box that fills while a city
// is read: flat, a dark line along its top and left and a light one along its bottom and right.
export class Paper extends Control {
  constructor(x, y, w, h) {
    super('paper', x, y, w, h);
  }
  draw(g, paint) {
    paint.paper(g, this.x, this.y, this.w, this.h);
  }
}

// A field with a line of words in it, as the Load City window's File Name: white, a grey line
// and inside it a dark one along its top and left, the grey again and a light line at its right,
// the light line along its bottom; the words 4 in and 3 down.  It shows what it is given; nothing
// is typed into it yet.
export class Field extends Control {
  constructor(x, y, w, h, text = '') {
    super('field', x, y, w, h);
    this.text = text;
  }
  draw(g, paint) {
    const { x, y, w, h } = this;
    g.fillStyle = COLOUR.field;
    g.fillRect(x, y, w, h);
    g.fillStyle = COLOUR.fieldLight;
    g.fillRect(x, y + h - 1, w, 1);
    g.fillRect(x + w - 1, y, 1, h);
    g.fillStyle = COLOUR.fieldGrey;
    g.fillRect(x, y, w - 1, 1);
    g.fillRect(x, y, 1, h - 1);
    g.fillRect(x + w - 2, y + 1, 1, h - 2);
    g.fillStyle = COLOUR.fieldDark;
    g.fillRect(x + 1, y + 1, w - 3, 1);
    g.fillRect(x + 1, y + 1, 1, h - 2);
    g.save();
    g.beginPath();
    g.rect(x + 2, y + 2, w - 4, h - 3);
    g.clip();
    paint.text(g, 'main9', this.text, x + 4, y + 3, COLOUR.text);
    g.restore();
  }
  get words() {
    return this.text;
  }
}

// A field the player types into, as the New City Options window's City Name and Mayor Name: a
// Field with the caret after its words while it has the keys (the desk gives them to the field
// last clicked: desk.js, `focus`).  Only the characters the game's fonts have are taken, and no
// more than `most` of them.  `change(text)` is called as the words change.
export class EditField extends Field {
  constructor(x, y, w, h, text = '', most = 0x7f, change = null) {
    super(x, y, w, h, text);
    this.kind = 'edit';
    this.most = most;
    this.change = change;
    this.live = true;
    this.typing = true;
    this.focused = false;
    // the words are all chosen, as the keys come to the field from the keyboard (its window
    // opening, Tab): the first key typed takes their place
    this.chosen = false;
  }
  draw(g, paint, look) {
    super.draw(g, paint, look);
    if (this.focused && this.chosen && this.text) {
      const w = Math.min(this.w - 6, paint.width('main9', this.text) + 1);
      g.fillStyle = COLOUR.chosen;
      g.fillRect(this.x + 3, this.y + 3, w, Math.min(this.h - 6, paint.line('main9')));
      g.save();
      g.beginPath();
      g.rect(this.x + 2, this.y + 2, this.w - 4, this.h - 3);
      g.clip();
      paint.text(g, 'main9', this.text, this.x + 4, this.y + 3, COLOUR.chosenText);
      g.restore();
    } else if (this.focused) {
      const x = Math.min(this.x + this.w - 3, this.x + 4 + paint.width('main9', this.text));
      g.fillStyle = COLOUR.text;
      g.fillRect(x, this.y + 3, 1, Math.min(this.h - 6, paint.line('main9')));
    }
  }
  // A key pressed while the field has the keys.  Returns whether the field took it.
  key(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return false;
    }
    let text = this.chosen ? '' : this.text;
    if (event.key === 'Backspace') {
      text = text.slice(0, -1);
    } else if (
      event.key.length === 1 &&
      event.key.charCodeAt(0) >= 32 &&
      event.key.charCodeAt(0) < 256
    ) {
      if (text.length >= this.most) {
        return true;
      }
      text += event.key;
    } else {
      return false;
    }
    this.chosen = false;
    if (text !== this.text) {
      this.text = text;
      if (this.change) {
        this.change(text);
      }
    }
    return true;
  }
  // Words pasted while the field has the keys (ours: the game's fields take no paste): they go
  // after the words, or in their place where they are all chosen, keeping only the characters a
  // key could type; a line break is a space, as the field has one line.  Returns whether the
  // field took any.
  paste(words) {
    const kept = this.keepPasted(String(words));
    if (!kept) {
      return false;
    }
    const text = ((this.chosen ? '' : this.text) + kept).slice(0, this.most);
    this.chosen = false;
    if (text !== this.text) {
      this.text = text;
      if (this.change) {
        this.change(text);
      }
    }
    return true;
  }
  keepPasted(words) {
    return words
      .replace(/\r\n?/g, '\n')
      .replace(/\n+$/, '')
      .replace(/[\n\t]/g, ' ')
      .replace(/[^\x20-\xff]/g, '');
  }
  // A click puts the caret after the words.
  press() {
    this.chosen = false;
  }
}

// A name the player may type over where it stands, as the Query window's building name: drawn as
// the window's words are (no frame), cut into lines no wider than `width`, the caret after the
// last while it has the keys.  It takes keys as an EditField does; `change(text)` follows them.
export class TitleField extends EditField {
  constructor(x, y, width, text = '', font = 'main10', pitch = 16, most = 0x7f, change = null) {
    super(x, y, width, pitch, text, most, change);
    this.kind = 'name';
    this.font = font;
    this.pitch = pitch;
  }
  lines(paint) {
    return this.text ? paint.wrap(this.font, this.text, this.w) : [''];
  }
  draw(g, paint) {
    const lines = this.lines(paint);
    this.h = lines.length * this.pitch;
    const chosen = this.focused && this.chosen && this.text;
    lines.forEach((line, i) => {
      const y = this.y + i * this.pitch;
      if (chosen) {
        g.fillStyle = COLOUR.chosen;
        g.fillRect(this.x - 1, y, paint.width(this.font, line) + 2, paint.line(this.font));
      }
      paint.text(g, this.font, line, this.x, y, chosen ? COLOUR.chosenText : COLOUR.text);
    });
    if (this.focused && !chosen) {
      const last = lines[lines.length - 1];
      const x = this.x + paint.width(this.font, last) + 1;
      g.fillStyle = COLOUR.text;
      g.fillRect(x, this.y + (lines.length - 1) * this.pitch, 1, paint.line(this.font));
    }
  }
}

// A taller field the player types several lines into, as the City Options window's description:
// the field's frame, the words cut into lines no wider than the field, the caret after the last.
// Enter starts a new line.  The longest a description may be is an estimate.
export class WordsBox extends EditField {
  constructor(x, y, w, h, text = '', change = null) {
    super(x, y, w, h, text, 1023, change);
    this.kind = 'words';
    // Enter is a new line here, not the window's tick (desk.js, key)
    this.takesEnter = true;
  }
  draw(g, paint) {
    const { x, y, w, h } = this;
    const text = this.text;
    this.text = '';
    Field.prototype.draw.call(this, g, paint);
    this.text = text;
    const line = paint.line('main9');
    const lines = text
      .split('\n')
      .flatMap((part) => (part ? paint.wrap('main9', part, w - 8) : ['']));
    g.save();
    g.beginPath();
    g.rect(x + 2, y + 2, w - 4, h - 3);
    g.clip();
    // the last lines show when there are more than fit
    const fit = Math.max(1, Math.floor((h - 6) / line));
    const shown = lines.slice(-fit);
    shown.forEach((words, i) =>
      paint.text(g, 'main9', words, x + 4, y + 3 + i * line, COLOUR.text),
    );
    if (this.focused) {
      const last = shown[shown.length - 1] || '';
      const at = Math.min(x + w - 3, x + 4 + paint.width('main9', last));
      g.fillStyle = COLOUR.text;
      g.fillRect(at, y + 3 + (shown.length - 1) * line, 1, line);
    }
    g.restore();
  }
  key(event) {
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (this.text.length < this.most) {
        this.text += '\n';
        if (this.change) {
          this.change(this.text);
        }
      }
      return true;
    }
    this.chosen = false;
    return super.key(event);
  }
  // pasted line breaks stay, as Enter's do here
  keepPasted(words) {
    return words
      .replace(/\r\n?/g, '\n')
      .replace(/\t/g, ' ')
      .replace(/[^\n\x20-\xff]/g, '');
  }
}

// The bar that fills while a city is read or written: a trough with a dark line along its top
// and left and a white one along its bottom and right, and the red inside it as far as `part`
// (0 to 1) of the way.
export class ProgressBar extends Control {
  constructor(x, y, w, h) {
    super('progress', x, y, w, h);
    this.part = 0;
  }
  draw(g) {
    const { x, y, w, h } = this;
    g.fillStyle = COLOUR.paperDark;
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y, 1, h);
    g.fillStyle = '#ffffff';
    g.fillRect(x + 1, y + h - 1, w - 1, 1);
    g.fillRect(x + w - 1, y + 1, 1, h - 1);
    g.fillStyle = COLOUR.bar;
    g.fillRect(x + 1, y + 1, Math.round((w - 2) * Math.max(0, Math.min(1, this.part))), h - 2);
  }
  get value() {
    return this.part;
  }
}

// A picture in a box sunk into the window, as the game's Query window has it: the box's line at
// the top and the left, the picture, then a pixel of the box's face and its line at the bottom
// and the right.  `image` is a canvas, drawn `scale` times over with its pixels kept whole; the
// box is three larger each way than the picture as drawn.
export class PictureBox extends Control {
  constructor(x, y, image, scale = 1) {
    super('picture', x, y, image.width * scale + 3, image.height * scale + 3);
    this.image = image;
  }
  draw(g, paint) {
    paint.sunk(g, this.x, this.y, this.w, this.h);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.image, this.x + 1, this.y + 1, this.w - 3, this.h - 3);
  }
}

// A button that is a picture with the game's four states: the X of a window, its tick, a toolbar
// button.  `piece` names it in pieces.js.
export class PictureButton extends Control {
  constructor(x, y, piece, click) {
    super('button', x, y, PIECES[piece].w, PIECES[piece].h);
    this.piece = piece;
    this.click = click;
    this.live = true;
  }
  draw(g, paint, look) {
    const frame = this.disabled
      ? BUTTON.disabled
      : look.held && look.hot
        ? BUTTON.pressed
        : look.hot
          ? BUTTON.hover
          : BUTTON.normal;
    paint.piece(g, this.piece, frame, this.x, this.y);
  }
  release(x, y, inside) {
    if (inside && this.click) {
      this.click();
    }
  }
}

// A button cut from any picture of the game's that holds the four states side by side (BUTTON's
// order): a toolbar button, the small map's zoom.  `strip` is { file, number, w, h } with w and h
// one state's size.  `down` keeps it looking pressed, as the tool in hand's button does.
export class StripButton extends Control {
  constructor(x, y, strip, click) {
    super('button', x, y, strip.w, strip.h);
    this.strip = strip;
    this.click = click;
    this.live = true;
    this.down = false;
  }
  draw(g, paint, look) {
    const frame = this.disabled
      ? BUTTON.disabled
      : (look.held && look.hot) || this.down
        ? BUTTON.pressed
        : look.hot
          ? BUTTON.hover
          : BUTTON.normal;
    const image = paint.image(this.strip.file, this.strip.number);
    if (image) {
      g.drawImage(image, frame * this.w, 0, this.w, this.h, this.x, this.y, this.w, this.h);
    }
  }
  release(x, y, inside) {
    if (inside && this.click) {
      this.click();
    }
  }
  get on() {
    return this.down;
  }
}

// A part of a panel's own picture that answers the pointer: a root button of the toolbar, pause,
// one of the speed lights.  It draws nothing itself unless `paintIt(g, paint, look)` is given.
// `pressed()` is called as the button goes down, `click()` as it comes up inside.
export class HotSpot extends Control {
  constructor(x, y, w, h, click, paintIt = null) {
    super('spot', x, y, w, h);
    this.click = click;
    this.paintIt = paintIt;
    this.pressed = null;
    this.dragged = null;
    this.live = true;
    this.lit = false;
  }
  draw(g, paint, look) {
    if (this.paintIt) {
      this.paintIt(g, paint, look);
    }
  }
  press(x, y) {
    if (this.pressed) {
      this.pressed(x, y);
    }
  }
  drag(x, y) {
    if (this.dragged) {
      this.dragged(x, y);
    }
  }
  release(x, y, inside) {
    if (inside && this.click) {
      this.click(x, y);
    }
  }
  get on() {
    return this.lit;
  }
}

// How much wider than its words a pill button's plate is, and where the words go on it (measured
// on the Query window's Replace: 48 of words on a plate of 73, the words 10 in and 5 down).
const PILL_PAD = 25;

const PILL_TEXT = [10, 5];

// The pill's picture is cut in three: its left end, a column that is repeated, and its right end
// with the shadow.
const PILL_LEFT = 26;

const PILL_RIGHT = 27;

// A message's buttons are all this wide at the least, their words in the middle of the face
// (which ends 7 short of the picture, the rest being its shadow) and 6 down.
export const PILL_WIDE = 98;

const PILL_SHADOW = 7;

// A button with words on it, on its blue plate.  It is as wide as its words need, the words at
// its left; with `wide` it is that wide at the least and its words are in the middle, as the
// buttons of a message are.
export class PillButton extends Control {
  constructor(x, y, text, click, wide = 0) {
    super('pill', x, y, 54, 33);
    this.text = text;
    this.click = click;
    this.wide = wide;
    this.live = true;
    this.sized = false;
  }
  measure(paint) {
    const needs = paint.width('title9', this.text) + PILL_PAD;
    this.w = Math.max(54, this.wide, needs);
    this.sized = true;
    return this;
  }
  draw(g, paint, look) {
    if (!this.sized) {
      this.measure(paint);
    }
    const down = look.held && look.hot && !this.disabled;
    const frame = this.disabled
      ? BUTTON.disabled
      : down
        ? BUTTON.pressed
        : look.hot
          ? BUTTON.hover
          : BUTTON.normal;
    const middle = this.w - PILL_LEFT - PILL_RIGHT;
    paint.part(g, 'pill', frame, 0, 0, PILL_LEFT, 33, this.x, this.y);
    paint.part(g, 'pill', frame, PILL_LEFT, 0, 1, 33, this.x + PILL_LEFT, this.y, middle, 33);
    paint.part(
      g,
      'pill',
      frame,
      54 - PILL_RIGHT,
      0,
      PILL_RIGHT,
      33,
      this.x + this.w - PILL_RIGHT,
      this.y,
    );
    const textX = this.wide
      ? Math.round((this.w - PILL_SHADOW - paint.width('title9', this.text)) / 2)
      : PILL_TEXT[0];
    paint.text(
      g,
      'title9',
      this.text,
      this.x + textX + (down ? 1 : 0),
      this.y + PILL_TEXT[1] + (this.wide ? 1 : 0) + (down ? 1 : 0),
      this.disabled ? COLOUR.off : COLOUR.text,
    );
  }
  release(x, y, inside) {
    if (inside && this.click) {
      this.click();
    }
  }
  get words() {
    return this.text;
  }
}

// The round button's picture is cut in three: an end of this width at each side and the column
// after the left end, which is repeated.
const ROUND_END = 14;

const ROUND_TEXT_DOWN = 9;

// A round button with words on it in the plain font, as the tips window's Next Tip: pieced from
// the two ends of the round button with an arrow, the words in its middle.
export class RoundButton extends Control {
  constructor(x, y, w, text, click) {
    super('round', x, y, w, PIECES.round.h);
    this.text = text;
    this.click = click;
    this.live = true;
  }
  draw(g, paint, look) {
    const down = look.held && look.hot && !this.disabled;
    const frame = this.disabled
      ? BUTTON.disabled
      : down
        ? BUTTON.pressed
        : look.hot
          ? BUTTON.hover
          : BUTTON.normal;
    const { w: pieceW, h } = PIECES.round;
    const middle = this.w - 2 * ROUND_END;
    paint.part(g, 'round', frame, 0, 0, ROUND_END, h, this.x, this.y);
    paint.part(g, 'round', frame, ROUND_END, 0, 1, h, this.x + ROUND_END, this.y, middle, h);
    paint.part(
      g,
      'round',
      frame,
      pieceW - ROUND_END,
      0,
      ROUND_END,
      h,
      this.x + this.w - ROUND_END,
      this.y,
    );
    paint.text(
      g,
      'main9',
      this.text,
      this.x + Math.round((this.w - paint.width('main9', this.text)) / 2) + (down ? 1 : 0),
      this.y + ROUND_TEXT_DOWN + (down ? 1 : 0),
      this.disabled ? COLOUR.off : COLOUR.text,
    );
  }
  release(x, y, inside) {
    if (inside && this.click) {
      this.click();
    }
  }
  get words() {
    return this.text;
  }
}

// The frame of a tick box or a radio button for how it stands.
const tickFrame = (control, on, look) =>
  (control.disabled
    ? TICK.disabled
    : look.held && look.hot
      ? TICK.pressed
      : look.hot
        ? TICK.hover
        : TICK.plain) + (on ? 0 : 1);

// A tick box with its words to the right (the words 15 right of the box and a pixel above it, as
// on the Query window's Make Historical).  `change(on)` is called when it is clicked.
export class TickBox extends Control {
  constructor(x, y, text, on, change) {
    super('tick', x, y, 13, 13);
    this.text = text;
    this.on = on;
    this.change = change;
    this.live = true;
    // the words' font (the Graphs page's are SYSTEM9)
    this.font = 'main9';
    this.sized = false;
  }
  draw(g, paint, look) {
    if (!this.sized) {
      this.w = 15 + paint.width(this.font, this.text);
      this.sized = true;
    }
    paint.piece(g, 'tick', tickFrame(this, this.on, look), this.x, this.y);
    paint.text(
      g,
      this.font,
      this.text,
      this.x + 15,
      this.y - 1,
      this.disabled ? COLOUR.faint : COLOUR.text,
    );
  }
  release(x, y, inside) {
    if (inside) {
      this.on = !this.on;
      if (this.change) {
        this.change(this.on);
      }
    }
  }
  get words() {
    return this.text;
  }
}

// One of a set of radio buttons.  `set` is an object the buttons of one set share: { value } and,
// if wanted, change(value).
export class Radio extends Control {
  constructor(x, y, text, set, value) {
    super('radio', x, y, 12, 12);
    this.text = text;
    this.set = set;
    this.value = value;
    this.live = true;
    // the words' font (the Graphs page's are SYSTEM9)
    this.font = 'main9';
    this.sized = false;
  }
  draw(g, paint, look) {
    if (!this.sized) {
      this.w = 15 + paint.width(this.font, this.text);
      this.sized = true;
    }
    paint.piece(g, 'radio', tickFrame(this, this.set.value === this.value, look), this.x, this.y);
    paint.text(
      g,
      this.font,
      this.text,
      this.x + 15,
      this.y - 1,
      this.disabled ? COLOUR.faint : COLOUR.text,
    );
  }
  release(x, y, inside) {
    if (inside && this.set.value !== this.value) {
      this.set.value = this.value;
      if (this.set.change) {
        this.set.change(this.value);
      }
    }
  }
  get words() {
    return this.text;
  }
}

// The slider's knob is this wide and tall; the rest of its picture is the track.
const KNOB = 20;

// A slider lying down, on its blue plate: a knob that is dragged along a track between `min` and
// `max` in whole steps.  `change(value)` is called as it moves.
export class Slider extends Control {
  constructor(x, y, w, min, max, value, change) {
    super('slider', x, y, Math.max(w, 2 * KNOB), KNOB);
    this.min = min;
    this.max = max;
    this.value = value;
    this.change = change;
    this.live = true;
  }
  // Where the knob's left edge is.
  get knob() {
    const run = this.w - KNOB;
    return this.x + Math.round(((this.value - this.min) / (this.max - this.min || 1)) * run);
  }
  draw(g, paint) {
    paint.part(g, 'slider', 0, 0, 0, 1, KNOB, this.x, this.y);
    paint.part(g, 'slider', 0, 1, 0, 1, KNOB, this.x + 1, this.y, this.w - 2, KNOB);
    paint.part(g, 'slider', 0, 59, 0, 1, KNOB, this.x + this.w - 1, this.y);
    paint.part(g, 'slider', 0, 60, 0, KNOB, KNOB, this.knob, this.y);
  }
  press(x) {
    this.drag(x);
  }
  drag(x) {
    const run = this.w - KNOB;
    const part = Math.max(0, Math.min(1, (x - this.x - KNOB / 2) / run));
    const value = this.min + Math.round(part * (this.max - this.min));
    if (value !== this.value && !this.disabled) {
      this.value = value;
      if (this.change) {
        this.change(value);
      }
    }
  }
}

// A list's row is this tall and its words this far in and down (sc3kre's UI_STYLE.md: rows of 18
// in SYSTEM9).
const ROW = 18;

const ROW_TEXT = [4, 2];

// A list of files (the game's load and save windows) is white, its rows 17 tall in the font that
// has the small pictures of a folder and a city among its letters: the picture 3 in, the name 24
// in, neither moved down (docs/ui/OPENING-SCREENS-NOTES.md, "Load Saved City").
const FILE_ROW = 17;

const FILE_FONT = 'systemloadsave';

const FILE_ICON_IN = 3;

const FILE_TEXT_IN = 24;

// The advisers' lists (the Meet window's petitioners, the Discuss window's topics) are one kind of
// list of the game's (class 0x28100bb, SIMUI.DLL 0x1000490c and 0x10005acc, the same flags): on
// paper, a row every 14, each with a small arrow pointing at its words.  Measured on film (the
// Meet window, Longplay #1 part 1, 5:55): the arrow 4 in and the words 15 in from the box's left
// edge, the tops of both 3 below the row's, the arrow 5 wide and 9 tall.  A second click opens a
// row (the game sends 0x28100bf only for a second click on the same row: SC3U.exe 0x434421).
const TOPIC_ROW = 14;

const TOPIC_ARROW = { x: 4, y: 3, h: 9 };

const TOPIC_TEXT_IN = 15;

const TOPIC_CAPITALS = 3;

// The small arrow of an adviser's list: a triangle pointing right, widest across its middle row.
function topicArrow(g, x, y, colour) {
  g.fillStyle = colour;
  const half = (TOPIC_ARROW.h - 1) / 2;
  for (let row = 0; row < TOPIC_ARROW.h; row++) {
    g.fillRect(x, y + row, half + 1 - Math.abs(row - half), 1);
  }
}

// How soon a second click on a row must follow the first to open it, in milliseconds.
const TWICE_WITHIN = 500;

// The scroll bar's pieces are squares of this size.
const BAR = 16;

// A scroll bar standing up at (x, y), `h` tall: the up arrow at its top, the down arrow at its
// bottom, the track between and the thumb on it at `thumbY`; `held` names the arrow pressed.
function paintScrollBar(g, paint, x, y, h, thumbY, { held }) {
  for (let at = y + BAR; at < y + h - BAR; at += BAR) {
    const rest = Math.min(BAR, y + h - BAR - at);
    paint.part(g, 'scroll', SCROLL.track, 0, 0, BAR, rest, x, at);
  }
  paint.piece(g, 'scroll', held === 'up' ? SCROLL.upPressed : SCROLL.up, x, y);
  paint.piece(g, 'scroll', held === 'down' ? SCROLL.downPressed : SCROLL.down, x, y + h - BAR);
  paint.piece(g, 'scroll', SCROLL.thumb, x, thumbY);
}

// One row of a list of files: its small picture (a character of the font) and its name.
function fileRow(g, paint, x, y, icon, text, colour) {
  if (icon) {
    paint.text(g, FILE_FONT, String.fromCharCode(icon), x + FILE_ICON_IN, y, colour);
  }
  paint.text(g, FILE_FONT, text, x + FILE_TEXT_IN, y, colour);
}

// A list of rows of words in a sunken box, one of which is chosen, with a scroll bar down its
// right side when there are more rows than fit.  `pick(index)` is called when a row is clicked.
// With `files` true it is a list of files: `icons` then holds each row's small picture, and
// `twice(index)` is called at a second click on a row.
export class ListBox extends Control {
  constructor(x, y, w, h, rows, chosen, pick) {
    super('list', x, y, w, h);
    this.rows = rows;
    this.chosen = chosen;
    this.pick = pick;
    this.top = 0;
    this.live = true;
    this.files = false;
    // true for the look of the advisers' lists (TOPIC_ROW)
    this.topics = false;
    this.icons = [];
    this.twice = null;
    // the rows' letters (the advisers' Discuss list is in MAIN9)
    this.font = 'system9';
    // the row last clicked and when, for the second click
    this.clicked = -1;
    this.clickedAt = 0;
    // what of the scroll bar the pointer is pressed on: 'up', 'down', 'thumb' or ''
    this.grip = '';
    this.gripAt = 0;
  }
  // How tall a row is.
  get row() {
    return this.files ? FILE_ROW : this.topics ? TOPIC_ROW : ROW;
  }
  // How many rows show at once.
  get fits() {
    return Math.floor((this.h - 2) / this.row);
  }
  get scrolls() {
    return this.rows.length > this.fits;
  }
  // The thumb's top and height on the track, in the window's pixels.
  get thumb() {
    const track = this.h - 2 - 2 * BAR;
    const most = Math.max(1, this.rows.length - this.fits);
    return [this.y + 1 + BAR + Math.round((this.top / most) * (track - BAR)), BAR];
  }
  scrollTo(top) {
    this.top = Math.max(0, Math.min(Math.max(0, this.rows.length - this.fits), top));
  }
  // Scrolls as little as brings a row into sight.
  show(index) {
    if (index < this.top) {
      this.scrollTo(index);
    } else if (index >= this.top + this.fits) {
      this.scrollTo(index - this.fits + 1);
    }
  }
  draw(g, paint, look) {
    const row = this.row;
    if (this.files) {
      // white, with a line along its top and left only
      paint.sunk(g, this.x, this.y, this.w, this.h, COLOUR.field, COLOUR.fieldGrey, COLOUR.field);
    } else if (this.topics) {
      paint.paper(g, this.x, this.y, this.w, this.h);
    } else {
      paint.sunk(g, this.x, this.y, this.w, this.h);
    }
    const wide = this.w - 2 - (this.scrolls ? BAR : 0);
    for (let i = 0; i < this.fits && this.top + i < this.rows.length; i++) {
      const index = this.top + i;
      const y = this.y + 1 + i * row;
      const picked = index === this.chosen;
      if (picked) {
        g.fillStyle = COLOUR.chosen;
        g.fillRect(this.x + 1, y, wide, row);
      }
      if (this.files) {
        const colour = picked ? COLOUR.chosenText : '#000000';
        fileRow(g, paint, this.x + 1, y, this.icons[index], this.rows[index], colour);
      } else if (this.topics) {
        const colour = picked ? COLOUR.chosenText : COLOUR.text;
        const top = this.y + i * row;
        topicArrow(g, this.x + TOPIC_ARROW.x, top + TOPIC_ARROW.y, colour);
        const capitals = top + TOPIC_CAPITALS - paint.capTop(this.font);
        paint.text(g, this.font, this.rows[index], this.x + TOPIC_TEXT_IN, capitals, colour);
      } else {
        paint.text(
          g,
          this.font,
          this.rows[index],
          this.x + 1 + ROW_TEXT[0],
          y + ROW_TEXT[1],
          picked ? COLOUR.chosenText : COLOUR.text,
        );
      }
    }
    if (!this.scrolls) {
      return;
    }
    paintScrollBar(g, paint, this.x + this.w - 1 - BAR, this.y + 1, this.h - 2, this.thumb[0], {
      held: look.held ? this.grip : '',
    });
  }
  press(x, y) {
    this.grip = '';
    if (this.scrolls && x >= this.x + this.w - 1 - BAR) {
      const [thumbTop] = this.thumb;
      if (y < this.y + 1 + BAR) {
        this.grip = 'up';
        this.scrollTo(this.top - 1);
      } else if (y >= this.y + this.h - 1 - BAR) {
        this.grip = 'down';
        this.scrollTo(this.top + 1);
      } else if (y >= thumbTop && y < thumbTop + BAR) {
        this.grip = 'thumb';
        this.gripAt = y - thumbTop;
      } else {
        // a click on the track turns a page towards it
        this.scrollTo(this.top + (y < thumbTop ? -this.fits : this.fits));
      }
      return;
    }
    const index = this.top + Math.floor((y - this.y - 1) / this.row);
    if (index >= 0 && index < this.rows.length && index < this.top + this.fits) {
      const now = performance.now();
      const again = index === this.clicked && now - this.clickedAt < TWICE_WITHIN;
      this.clicked = again ? -1 : index;
      this.clickedAt = now;
      this.chosen = index;
      if (again && this.twice) {
        this.twice(index);
      } else if (this.pick) {
        this.pick(index);
      }
    }
  }
  drag(x, y) {
    if (this.grip !== 'thumb') {
      return;
    }
    const track = this.h - 2 - 3 * BAR;
    const most = Math.max(0, this.rows.length - this.fits);
    const part = (y - this.gripAt - (this.y + 1 + BAR)) / Math.max(1, track);
    this.scrollTo(Math.round(part * most));
  }
  release() {
    this.grip = '';
  }
  wheel(steps) {
    this.scrollTo(this.top + steps);
  }
  get words() {
    return this.rows.join('\n');
  }
}

// A scroll bar alone, for a window whose own things scroll (the Query window's rows): it stands
// up at (barX, y), BAR wide and `h` tall, and the rectangle it answers the pointer in reaches left
// to `x` so that the wheel scrolls over what it scrolls too (a press there does nothing).  There
// are `lines` lines, `fits` shown at once; `top` is the first shown, and `change(top)` is called
// when it moves: an arrow moves it a line, a press on the track a page, the thumb where it is
// dragged, the wheel its steps.
export class ScrollBar extends Control {
  constructor(x, y, barX, h, lines, fits, change) {
    super('scroll', x, y, barX + BAR - x, h);
    this.barX = barX;
    this.lines = lines;
    this.fits = fits;
    this.change = change;
    this.top = 0;
    this.live = true;
    this.grip = '';
    this.gripAt = 0;
  }
  get most() {
    return Math.max(0, this.lines - this.fits);
  }
  // The thumb's top on the track, in the window's pixels: under the up arrow at the first line,
  // over the down arrow at the last (the film shows it at the first only).
  get thumb() {
    const travel = this.h - 3 * BAR;
    return this.y + BAR + Math.round((this.top / Math.max(1, this.most)) * travel);
  }
  scrollTo(top) {
    const now = Math.max(0, Math.min(this.most, Math.round(top)));
    if (now !== this.top) {
      this.top = now;
      if (this.change) {
        this.change(now);
      }
    }
  }
  draw(g, paint, look) {
    paintScrollBar(g, paint, this.barX, this.y, this.h, this.thumb, {
      held: look.held ? this.grip : '',
    });
  }
  press(x, y) {
    this.grip = '';
    if (x < this.barX) {
      return;
    }
    const thumb = this.thumb;
    if (y < this.y + BAR) {
      this.grip = 'up';
      this.scrollTo(this.top - 1);
    } else if (y >= this.y + this.h - BAR) {
      this.grip = 'down';
      this.scrollTo(this.top + 1);
    } else if (y >= thumb && y < thumb + BAR) {
      this.grip = 'thumb';
      this.gripAt = y - thumb;
    } else {
      this.scrollTo(this.top + (y < thumb ? -this.fits : this.fits));
    }
  }
  drag(x, y) {
    if (this.grip !== 'thumb') {
      return;
    }
    const travel = this.h - 3 * BAR;
    const part = (y - this.gripAt - (this.y + BAR)) / Math.max(1, travel);
    this.scrollTo(part * this.most);
  }
  release() {
    this.grip = '';
  }
  wheel(steps) {
    this.scrollTo(this.top + steps);
  }
}

// A drop-down list: a field with the chosen row's words and an arrow, which opens the rows under
// it.  `change(index)` is called when a row is chosen.  While it is open `popup` is the rectangle
// of its rows, which lies over whatever is under the field.  With `files` true it is the load and
// save windows' list of folders: white, a pixel taller, each row with its small picture
// (`icons`).
export class DropDown extends Control {
  constructor(x, y, w, rows, chosen, change) {
    super('dropdown', x, y, w, ROW);
    this.rows = rows;
    this.chosen = chosen;
    this.change = change;
    this.open = false;
    this.live = true;
    this.over = -1;
    this.files = false;
    // true for the look of the advisers' lists (TOPIC_ROW)
    this.topics = false;
    this.icons = [];
  }
  // Makes it the load and save windows' list of folders.
  forFiles(icons) {
    this.files = true;
    this.icons = icons;
    this.h = FILE_ROW + 2;
    return this;
  }
  get row() {
    return this.files ? FILE_ROW : this.topics ? TOPIC_ROW : ROW;
  }
  get popup() {
    return this.open
      ? { x: this.x, y: this.y + this.h, w: this.w, h: this.rows.length * this.row + 2 }
      : null;
  }
  has(x, y) {
    const popup = this.popup;
    return (
      super.has(x, y) ||
      (!!popup && x >= popup.x && y >= popup.y && x < popup.x + popup.w && y < popup.y + popup.h)
    );
  }
  // The row of the open list under a point, or -1.
  rowAt(x, y) {
    const popup = this.popup;
    if (!popup || x < popup.x || x >= popup.x + popup.w) {
      return -1;
    }
    const index = Math.floor((y - popup.y - 1) / this.row);
    return index >= 0 && index < this.rows.length ? index : -1;
  }
  draw(g, paint, look) {
    if (this.files) {
      paint.sunk(g, this.x, this.y, this.w, this.h, COLOUR.field, COLOUR.fieldGrey, COLOUR.field);
      fileRow(
        g,
        paint,
        this.x,
        this.y + 1,
        this.icons[this.chosen],
        this.rows[this.chosen] || '',
        '#000000',
      );
    } else {
      paint.sunk(g, this.x, this.y, this.w, this.h);
      paint.text(
        g,
        'system9',
        this.rows[this.chosen] || '',
        this.x + 1 + ROW_TEXT[0],
        this.y + ROW_TEXT[1],
        this.disabled ? COLOUR.faint : COLOUR.text,
      );
    }
    const frame = this.disabled
      ? BUTTON.disabled
      : this.open || (look.held && look.hot)
        ? BUTTON.pressed
        : look.hot
          ? BUTTON.hover
          : BUTTON.normal;
    paint.piece(g, 'drop', frame, this.x + this.w - 1 - BAR, this.y + 1);
  }
  // The open list, drawn after everything else in the window so that it lies on top.
  drawPopup(g, paint) {
    const popup = this.popup;
    if (!popup) {
      return;
    }
    const row = this.row;
    if (this.files) {
      paint.sunk(g, popup.x, popup.y, popup.w, popup.h, COLOUR.field, '#000000', '#000000');
    } else {
      paint.sunk(g, popup.x, popup.y, popup.w, popup.h);
    }
    this.rows.forEach((words, i) => {
      const y = popup.y + 1 + i * row;
      const lit = i === (this.over >= 0 ? this.over : this.chosen);
      if (lit) {
        g.fillStyle = COLOUR.chosen;
        g.fillRect(popup.x + 1, y, popup.w - 2, row);
      }
      if (this.files) {
        fileRow(g, paint, popup.x, y, this.icons[i], words, lit ? COLOUR.chosenText : '#000000');
      } else {
        paint.text(
          g,
          'system9',
          words,
          popup.x + 1 + ROW_TEXT[0],
          y + ROW_TEXT[1],
          lit ? COLOUR.chosenText : COLOUR.text,
        );
      }
    });
  }
  hover(x, y) {
    this.over = this.rowAt(x, y);
  }
  release(x, y, inside) {
    const row = this.rowAt(x, y);
    if (row >= 0) {
      this.open = false;
      this.over = -1;
      if (row !== this.chosen) {
        this.chosen = row;
        if (this.change) {
          this.change(row);
        }
      }
    } else if (inside) {
      this.open = !this.open;
      this.over = -1;
    }
  }
  get words() {
    return this.rows.join('\n');
  }
}
