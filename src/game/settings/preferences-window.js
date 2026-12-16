// The game's Preferences window, opened from the main menu and from the Settings menu of a city:
// what moves on the screen and at which zooms, the sound and its music, the tips and going to a
// disaster.  Laid out by the game's own numbers (preferences-layout.js); what was read where and
// what is an estimate is in docs/ui/PREFERENCES-NOTES.md.
//
// As in the game, the sound changes as its controls move and goes back to how it was when the
// window is put away by its X or Esc; the tick keeps it and every other choice.  The game's
// "Screen Resolution" row means nothing in a browser and is left out (the size of things is set
// in our own settings window).  "Enable 3D Sounds" is offered by the game only where the computer
// has the hardware for it, which a browser does not tell, so it stays switched off.
import { previewSong, restoreSound, setSound, soundSettings, soundSongs } from '../../app/audio.js';
import { clock } from '../../app/clock.js';
import { setSetting, settings } from '../../app/settings.js';
import { anim, state } from '../../app/state.js';
import {
  Control,
  Label,
  PictureButton,
  Plate,
  Radio,
  Slider,
  StripButton,
  TickBox,
} from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { COLOUR } from '../../gameui/paint.js';
import { SCROLL, TICK } from '../../gameui/pieces.js';
import { UI_FILE } from '../../gameui/art.js';
import {
  AUTOSAVE_WORDS,
  PREFS_AT,
  PREFS_OURS,
  PREFS_TABLE,
  PREFS_TEXT,
  drawnFrom,
  listShows,
  percentOf,
  radioValue,
  sliderOf,
  songRows,
} from './preferences-layout.js';
import { onMenu } from '../start/opening.js';
import { ui } from '../screen.js';
import { onCommand } from '../frame/tools.js';

// The Settings menu's Preferences sends this number (MenuItem.INI, 0x10009001 "Prefs").
const PREFERENCES_COMMAND = 0xc3001401;

// The colour of the headings (SIMUI 0x1005844a: 0x79, 0x7d, 0xb5, as the screen's 16 bits show
// it) and of the preview's words (the colour named 0x62e56a2e, set up by SC3U.exe 0x0040efd8).
const HEADING = COLOUR.faint;

// The play and stop buttons of the preview (SYS.IXF, 4 states of 24 x 25 side by side).
const PREVIEW_PLAY = { file: UI_FILE.sys, number: 0x82fab6d2, w: 24, h: 25 };

const PREVIEW_STOP = { file: UI_FILE.sys, number: 0x22fab6de, w: 24, h: 25 };

// The picture of the volume's steps over the sliders.
const VOLUME_STEPS = { file: UI_FILE.other, number: 1 };

// The scroll bar's pieces are squares of this size.
const LIST_BAR = 16;

// One of the window's boxes: sunk and lavender, or a blue plate with its lighter line round it.
class Box extends Control {
  constructor(x, y, w, h, blue) {
    super('box', x, y, w, h);
    this.blue = blue;
  }
  draw(g, paint) {
    if (this.blue) {
      Plate.prototype.draw.call(this, g);
    } else {
      paint.sunk(g, this.x, this.y, this.w, this.h);
    }
  }
}

// A picture of the game's files drawn whole.
class Picture extends Control {
  constructor(x, y, spec) {
    super('picture', x, y, 0, 0);
    this.spec = spec;
  }
  draw(g, paint) {
    const image = paint.image(this.spec.file, this.spec.number);
    if (image) {
      this.w = image.width;
      this.h = image.height;
      g.drawImage(image, this.x, this.y);
    }
  }
}

// The music list: a row for each song with its tick box and its name; the name chosen for the
// preview on a blue bar; a scroll bar at the right.  `rows` are { id, name, on }; `chosen` is the
// row the preview plays.  A click on a tick switches the song; a click on a name chooses it.
class MusicList extends Control {
  constructor(rows, chosen, change) {
    const { box } = PREFS_AT.list;
    super('music', box[0], box[1], PREFS_AT.list.bar[0] + LIST_BAR - box[0], box[3]);
    this.rows = rows;
    this.chosen = Math.min(chosen, rows.length - 1);
    this.change = change;
    this.top = listShows(rows.length, this.chosen - PREFS_AT.list.rows + 1).from;
    this.live = true;
    this.grip = '';
    this.gripAt = 0;
  }
  // The thumb's top on the track, in the window's pixels.
  get thumb() {
    const [, y, , h] = PREFS_AT.list.bar;
    const { most } = listShows(this.rows.length, 0);
    const track = h - 3 * LIST_BAR;
    return y + LIST_BAR + Math.round((most ? this.top / most : 0) * track);
  }
  scrollTo(top) {
    this.top = listShows(this.rows.length, top).from;
  }
  draw(g, paint, look) {
    const list = PREFS_AT.list;
    paint.sunk(g, ...list.box);
    const { from, to } = listShows(this.rows.length, this.top);
    for (let index = from; index < to; index++) {
      const row = this.rows[index];
      const y = list.top + (index - from) * list.row;
      const frame = (this.disabled ? TICK.disabled : TICK.plain) + (row.on ? 0 : 1);
      paint.piece(g, 'tick', frame, list.tickX, y);
      const picked = index === this.chosen && !this.disabled;
      if (picked) {
        g.fillStyle = COLOUR.chosen;
        g.fillRect(list.nameX, y, list.nameWide, paint.line('main9'));
      }
      const ink = this.disabled ? COLOUR.faint : picked ? COLOUR.chosenText : COLOUR.text;
      paint.text(g, 'main9', row.name, list.nameX, y, ink);
    }
    // the scroll bar, its arrows pressed while held
    const [x, y, , h] = list.bar;
    const held = look.held ? this.grip : '';
    for (let at = y + LIST_BAR; at < y + h - LIST_BAR; at += LIST_BAR) {
      paint.part(
        g,
        'scroll',
        SCROLL.track,
        0,
        0,
        LIST_BAR,
        Math.min(LIST_BAR, y + h - LIST_BAR - at),
        x,
        at,
      );
    }
    paint.piece(g, 'scroll', held === 'up' ? SCROLL.upPressed : SCROLL.up, x, y);
    paint.piece(
      g,
      'scroll',
      held === 'down' ? SCROLL.downPressed : SCROLL.down,
      x,
      y + h - LIST_BAR,
    );
    if (listShows(this.rows.length, 0).most) {
      paint.piece(g, 'scroll', SCROLL.thumb, x, this.thumb);
    }
  }
  press(x, y) {
    this.grip = '';
    if (this.disabled) {
      return;
    }
    const list = PREFS_AT.list;
    const [barX, barY, , barH] = list.bar;
    if (x >= barX) {
      const thumb = this.thumb;
      if (y < barY + LIST_BAR) {
        this.grip = 'up';
        this.scrollTo(this.top - 1);
      } else if (y >= barY + barH - LIST_BAR) {
        this.grip = 'down';
        this.scrollTo(this.top + 1);
      } else if (y >= thumb && y < thumb + LIST_BAR) {
        this.grip = 'thumb';
        this.gripAt = y - thumb;
      } else {
        this.scrollTo(this.top + (y < thumb ? -list.rows : list.rows));
      }
      return;
    }
    const at = Math.floor((y - list.top) / list.row);
    const index = this.top + at;
    if (at < 0 || at >= list.rows || index >= this.rows.length) {
      return;
    }
    if (x >= list.tickX && x < list.tickX + 13) {
      this.rows[index].on = !this.rows[index].on;
      this.change('tick', index);
    } else if (x >= list.nameX) {
      this.chosen = index;
      this.change('choose', index);
    }
  }
  drag(x, y) {
    if (this.grip !== 'thumb') {
      return;
    }
    const [, barY, , barH] = PREFS_AT.list.bar;
    const { most } = listShows(this.rows.length, 0);
    const part = (y - this.gripAt - (barY + LIST_BAR)) / Math.max(1, barH - 3 * LIST_BAR);
    this.scrollTo(Math.round(part * most));
  }
  release() {
    this.grip = '';
  }
  wheel(steps) {
    if (!this.disabled) {
      this.scrollTo(this.top + steps);
    }
  }
  get words() {
    return this.rows.map((row) => (row.on ? '[x] ' : '[ ] ') + row.name).join('\n');
  }
}

// The window's words, by name in PREFS_TEXT.
const prefsWords = (art, name) => art.text(PREFS_TABLE, PREFS_TEXT[name]) || '';

// Puts the stored choices to work on the page: at which zooms cars and people are drawn, and
// whether the moving parts of buildings move.  Cheap enough to run at every frame.
export function keepPreferences() {
  if (state.motion) {
    const cars = drawnFrom(settings.traffic);
    const people = drawnFrom(settings.sims);
    const now = state.motion.drawnFrom;
    if (!now || now.cars !== cars || now.people !== people) {
      state.motion.drawnFrom = { cars, people };
      state.dirty = true;
    }
  }
  if (anim.partsStill === settings.animations) {
    anim.partsStill = !settings.animations;
    state.dirty = true;
  }
  // the pieces a blast throws go with the other animations (motion/blast-pieces.js; an estimate)
  if (state.motion) {
    state.motion.piecesOff = !settings.animations;
  }
}

// Opens the window over whatever is on the screen.
export function openPreferences(desk = ui.desk) {
  if (!desk) {
    return null;
  }
  const already = desk.find('preferences');
  if (already) {
    return already;
  }
  const art = desk.paint.art;
  const words = (name) => prefsWords(art, name);
  // what the sound was as the window opened, to go back to
  const soundBefore = soundSettings();
  const chosen = {
    traffic: radioValue('traffic', settings.traffic),
    sims: radioValue('sims', settings.sims),
    animations: radioValue('animations', settings.animations),
    tips: settings.tips,
    goToDisasters: settings.goToDisasters,
    autosave: settings.autosave,
  };
  let kept = false;
  const win = new GameWindow({
    name: 'preferences',
    w: PREFS_AT.w,
    h: PREFS_AT.h,
    title: words('title'),
    strip: false,
    modal: true,
    // its X and Esc: the sound goes back to how it was, nothing else is kept
    close: () => {
      if (!kept) {
        restoreSound(soundBefore);
      }
      previewStop();
    },
  });
  for (const [x, y, w, h] of PREFS_AT.lavender) {
    win.add(new Box(x, y, w, h, false));
  }
  for (const [x, y, w, h] of PREFS_AT.blue) {
    win.add(new Box(x, y, w, h, true));
  }
  for (const [text, x, y] of PREFS_AT.labels) {
    win.add(new Label(x, y, words(text), 'main9', HEADING), text);
  }
  // the three groups of radio buttons; a choice is kept by the tick only
  for (const [setting, x, y, options] of PREFS_AT.radios) {
    const set = { value: chosen[setting], change: (value) => (chosen[setting] = value) };
    options.forEach(([value, text], i) => {
      const radio = new Radio(
        x + PREFS_AT.radioIn[0],
        y + PREFS_AT.radioIn[1] + i * PREFS_AT.radioRow,
        words(text),
        set,
        value,
      );
      // the game's sounds here (SIMUI.DLL 0x10055e07, 0x10058f14): a radio group's change 146, a
      // tick box, the tick and the X 13, the music's play and stop 146, the sliders nothing
      radio.sound = 'small';
      win.add(radio, setting + ':' + text);
    });
  }
  // the sound: three parts switched on or off with a volume each, heard as they change
  const sound = soundSettings();
  const playStop = [];
  let music = null;
  const musicShown = () => {
    const off = !soundSettings().musicOn;
    if (music) {
      music.disabled = off;
    }
    for (const button of playStop) {
      button.disabled = off;
    }
    desk.touch();
  };
  for (const [setting, text, x, y] of PREFS_AT.ticks) {
    const isSound = setting.endsWith('On');
    const on = isSound ? sound[setting] : setting === 'sound3d' ? false : chosen[setting];
    const tick = new TickBox(x, y + PREFS_AT.tickDown, words(text), on, (value) => {
      if (isSound) {
        setSound(setting, value);
        if (setting === 'musicOn') {
          if (!value) {
            previewStop();
          }
          musicShown();
        }
      } else {
        chosen[setting] = value;
      }
    });
    tick.disabled = setting === 'sound3d';
    win.add(tick, setting);
  }
  // beyond the game: autosaves into the browser's library (kept by the tick, as the game's own)
  win.add(
    new TickBox(
      PREFS_OURS.autosave[0],
      PREFS_OURS.autosave[1] + PREFS_AT.tickDown,
      AUTOSAVE_WORDS,
      chosen.autosave,
      (value) => {
        chosen.autosave = value;
      },
    ),
    'autosave',
  );
  win.add(new Picture(...PREFS_AT.steps, VOLUME_STEPS), 'steps');
  for (const [bus, x, y] of PREFS_AT.sliders) {
    win.add(
      new Slider(x, y, PREFS_AT.sliderWide, 0, 1024, sliderOf(sound[bus]), (value) =>
        setSound(bus, percentOf(value)),
      ),
      'volume:' + bus,
    );
  }
  // the music list and its preview
  const rows = songRows(soundSongs(), sound.songsOff);
  music = win.add(
    new MusicList(rows, Math.min(settings.musicRow, Math.max(0, rows.length - 1)), (what, i) => {
      if (what === 'tick') {
        setSound(
          'songsOff',
          rows.filter((row) => !row.on).map((row) => row.id),
        );
      } else {
        setSetting('musicRow', i);
      }
      desk.touch();
    }),
    'musiclist',
  );
  win.add(new Label(...PREFS_AT.preview, words('preview'), 'main9', COLOUR.text), 'preview');
  playStop.push(
    win.add(
      new StripButton(...PREFS_AT.play, PREVIEW_PLAY, () => {
        const row = rows[music.chosen];
        if (row) {
          previewing = true;
          previewSong(row.id);
        }
      }),
      'play',
    ),
    win.add(new StripButton(...PREFS_AT.stop, PREVIEW_STOP, previewStop), 'stop'),
  );
  for (const button of playStop) {
    button.sound = 'small';
  }
  musicShown();
  // the tick keeps every choice
  win.add(
    new PictureButton(...PREFS_AT.ok, 'ok', () => {
      kept = true;
      for (const name of ['traffic', 'sims', 'animations', 'tips', 'goToDisasters', 'autosave']) {
        setSetting(name, chosen[name]);
      }
      win.shut();
      keepPreferences();
    }),
    'ok',
  ).sound = 'tick';
  if (win.closeBox) {
    win.closeBox.sound = 'tick';
  }
  return desk.open(win);
}

// A song chosen for the preview stops when the window goes.
let previewing = false;

function previewStop() {
  if (previewing) {
    previewSong();
  }
  previewing = false;
}

// Has the main menu's Preferences and the Settings menu's open the window, and the city wait
// while it is up, as the game's does.
export function wirePreferences() {
  onMenu('preferences', () => openPreferences());
  onCommand(PREFERENCES_COMMAND, 0, () => openPreferences());
  const waitedBefore = clock.waits;
  clock.waits = () =>
    !!(waitedBefore && waitedBefore()) || !!(ui.desk && ui.desk.find('preferences'));
}
