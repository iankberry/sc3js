// The petitioner's window: what a click on a petitioner's green headline on the ticker opens.  The
// petition's heading on the plate; the petitioner's name and face at the left; their words on the
// paper at the right, with a scroll bar where they run long; under them "Take Action:" and the two
// round buttons (or, for a reward the City Planner gives without asking, "Dismiss Petitioner"),
// and "Impact Analysis:" with the bubble that asks the adviser.  The adviser's analysis and the
// petitioner's answer come on a note laid over the window, which holds the clock; the window
// itself does not (on film the date runs on with it up).  petition-layout.js has the measures,
// docs/ui/PETITIONS-NOTES.md where they come from.
//
// The petitioners are the simulation's (sim/city-hall/rewards.js: `sim.petitions`, `sim.answer`):
// one who comes puts a headline on the ticker; one sent away (the reward's test failed, a deal not
// answered by the next month) takes it off and shuts the window.
import { clock } from '../../app/clock.js';
import { setSetting, settings } from '../../app/settings.js';
import { state } from '../../app/state.js';
import { money } from '../../edit/tables.js';
import { UI_FILE } from '../../gameui/art.js';
import { Control, Label, Paper, PictureButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { COLOUR, plate } from '../../gameui/paint.js';
import { PIECES, SCROLL } from '../../gameui/pieces.js';
import { ADVISER_PEOPLE, PLAIN_MOOD, facePicture } from './adviser-layout.js';
import { cityNames } from './adviser-window.js';
import {
  NOTE_AT,
  NOTE_TITLE,
  PETITION_AT,
  PETITION_TICKER,
  PETITION_WORDS,
  TITLE_ROOM,
  centredCapitals,
  cutTitle,
  dealMarks,
  petitionLines,
  petitionOpensAt,
  petitionTable,
  petitionWords,
  petitionerFace,
  readPetitionerInfo,
} from './petition-layout.js';
import { openMeet, shutAdvisers } from './meet-window.js';
import { refreshToolbar } from '../frame/toolbar.js';
import { ui } from '../screen.js';
import { dropHeadline, postHeadline } from '../news/ticker.js';

const PETITION_WINDOW_TABLE = 'sc3stringswindow';

// How much of the title's room the left arrow back to the Meet window takes: the arrow is 24 left
// of the X (gameui/desk.js), so the title gives up as much.
const BACK_STEP = 24;

// The Holidays petitions are numbered from here (their words are in the Holidays tables).
const HOLIDAYS_FROM = 300;

// How often the headline of a petitioner still waiting comes back on the ticker, in days.  The
// game keeps those waiting in its Meet window (meet-window.js); whether it puts their headline up
// again was not read, and a headline a month is an estimate.
const HEADLINE_AGAIN_DAYS = 30;

// What the page keeps: the simulation it follows, the petitioners it has seen come (Map from the
// reward's kind to the day their headline was last put up), PetitionerExtraInfo.INI read once.
const petition = { sim: null, seen: new Map(), info: null };

// The face and the adviser of a petition: { face, adviser }.
function infoOf(number) {
  if (!petition.info) {
    petition.info = readPetitionerInfo(state.assets && state.assets.ini);
  }
  return petition.info.get(number) || { face: 0, adviser: null };
}

// What a petitioner comes with: a reward's or a deal's item, or, for the petitioners beyond them
// (sim/advisers/petitioners.js), { petition }.
function itemOf(sim, fam) {
  if (sim.petitionItem) {
    return sim.petitionItem(fam) || null;
  }
  return (sim.rewards && sim.rewards.get(fam)) || null;
}

// The reward or deal a petitioner waiting comes with, or null.
export function petitionerWaiting(fam) {
  const sim = state.sim;
  const asks = sim && sim.petitions ? sim.petitions.find((p) => p.fam === fam) : null;
  const item = asks ? itemOf(sim, fam) : null;
  return item ? { ...asks, item } : null;
}

// One part of a petition's words ('heading', 'message', 'button1'...), names put in.
export function petitionPart(art, part, item) {
  const number = item.petition;
  const text = art.text(petitionTable(part, number >= HOLIDAYS_FROM), number);
  const marks = item.deal ? dealMarks(item.deal, money) : null;
  return petitionWords(text, cityNames(), item.amount ? money(item.amount) : '', marks);
}

// The ticker's group for a petition's headline ('came', 'yes', 'no').
const tickerOf = (when, number) =>
  PETITION_TICKER[when][number >= HOLIDAYS_FROM ? 'holidays' : 'plain'];

// A picture in a sunken line drawn over its own edge (the faces of the window and of its notes;
// the scenario windows' faces too).
export class SunkPicture extends Control {
  constructor(x, y, w, h, file, number) {
    super('face', x, y, w, h);
    this.file = file;
    this.number = number;
  }
  draw(g, paint) {
    const { x, y, w, h } = this;
    const image = paint.image(this.file, this.number);
    if (image) {
      g.drawImage(image, 0, 0, w, h, x, y, w, h);
    }
    g.fillStyle = PETITION_AT.faceDark;
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y, 1, h);
    g.fillStyle = PETITION_AT.faceLight;
    g.fillRect(x, y + h - 1, w, 1);
    g.fillRect(x + w - 1, y, 1, h);
  }
}

// The scroll bar's pieces are squares of this size.
const WORDS_BAR = 16;

// The petition's words on their paper, which scroll where they do not all fit (the scenario
// windows' words and goals too: they draw their own rows and keep the bar).
export class PetitionWords extends Control {
  constructor(x, y, w, h, lines, fits, scrolls, words) {
    super('words', x, y, w, h);
    this.lines = lines;
    this.fits = fits;
    this.scrolls = scrolls;
    this.inset = words.inset;
    this.capitals = words.capitals;
    this.line = words.line;
    this.top = 0;
    this.live = scrolls;
    this.grip = '';
    this.gripAt = 0;
  }
  get barX() {
    return PETITION_AT.bar.x;
  }
  get thumb() {
    const track = this.h - 2 - 2 * WORDS_BAR;
    const most = Math.max(1, this.lines.length - this.fits);
    return [
      this.y + 1 + WORDS_BAR + Math.round((this.top / most) * (track - WORDS_BAR)),
      WORDS_BAR,
    ];
  }
  scrollTo(top) {
    this.top = Math.max(0, Math.min(Math.max(0, this.lines.length - this.fits), top));
  }
  draw(g, paint, look) {
    paint.paper(g, this.x, this.y, this.w, this.h);
    this.drawRows(g, paint);
    this.drawBar(g, paint, look);
  }
  drawRows(g, paint) {
    const lift = paint.capTop('main9');
    for (let i = 0; i < this.fits && this.top + i < this.lines.length; i++) {
      const y = this.y + this.capitals + i * this.line - lift;
      paint.text(g, 'main9', this.lines[this.top + i], this.x + this.inset, y, '#000000');
    }
  }
  drawBar(g, paint, look) {
    if (!this.scrolls) {
      return;
    }
    const x = this.barX;
    const held = look.held ? this.grip : '';
    for (let y = this.y + 1 + WORDS_BAR; y < this.y + this.h - 1 - WORDS_BAR; y += WORDS_BAR) {
      const rest = Math.min(WORDS_BAR, this.y + this.h - 1 - WORDS_BAR - y);
      paint.part(g, 'scroll', SCROLL.track, 0, 0, WORDS_BAR, rest, x, y);
    }
    paint.piece(g, 'scroll', held === 'up' ? SCROLL.upPressed : SCROLL.up, x, this.y + 1);
    const downY = this.y + this.h - 1 - WORDS_BAR;
    paint.piece(g, 'scroll', held === 'down' ? SCROLL.downPressed : SCROLL.down, x, downY);
    paint.piece(g, 'scroll', SCROLL.thumb, x, this.thumb[0]);
  }
  press(x, y) {
    this.grip = '';
    if (!this.scrolls || x < this.barX) {
      return;
    }
    const [thumbTop] = this.thumb;
    if (y < this.y + 1 + WORDS_BAR) {
      this.grip = 'up';
      this.scrollTo(this.top - 1);
    } else if (y >= this.y + this.h - 1 - WORDS_BAR) {
      this.grip = 'down';
      this.scrollTo(this.top + 1);
    } else if (y >= thumbTop && y < thumbTop + WORDS_BAR) {
      this.grip = 'thumb';
      this.gripAt = y - thumbTop;
    } else {
      this.scrollTo(this.top + (y < thumbTop ? -this.fits : this.fits));
    }
  }
  drag(x, y) {
    if (this.grip !== 'thumb') {
      return;
    }
    const track = this.h - 2 - 3 * WORDS_BAR;
    const most = Math.max(0, this.lines.length - this.fits);
    const part = (y - this.gripAt - (this.y + 1 + WORDS_BAR)) / Math.max(1, track);
    this.scrollTo(Math.round(part * most));
  }
  release() {
    this.grip = '';
  }
  wheel(steps) {
    this.scrollTo(this.top + steps);
  }
  get words() {
    return this.lines.join('\n');
  }
}

// The note laid over the window: a blue border round the clouds, no plate, no X; the tick under
// the face puts it away.
class PetitionNote extends GameWindow {
  draw(g, paint, desk) {
    const { w, h } = this;
    const b = NOTE_AT.border;
    g.fillStyle = COLOUR.plate;
    g.fillRect(0, 0, w, h);
    g.fillStyle = COLOUR.plateLine;
    g.fillRect(b, b, w - 2 * b, h - 2 * b);
    // the clouds inside the light line, laid from their own corner
    const body = PIECES.body;
    const clouds = paint.image(body.file, body.number);
    const [inX, inY, inW, inH] = [b + 1, b + 1, w - 2 * b - 2, h - 2 * b - 2];
    for (let y = 0; clouds && y < inH; y += body.h) {
      for (let x = 0; x < inW; x += body.w) {
        const cw = Math.min(body.w, inW - x);
        const ch = Math.min(body.h, inH - y);
        g.drawImage(clouds, 0, 0, cw, ch, inX + x, inY + y, cw, ch);
      }
    }
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, 1);
    g.fillRect(0, 0, 1, h);
    g.fillStyle = '#000000';
    g.fillRect(0, h - 1, w, 1);
    g.fillRect(w - 1, 0, 1, h);
    this.drawControls(g, paint, desk);
  }
}

// A blue square on the note, the tick in its middle.
class Square extends Control {
  draw(g) {
    plate(g, this.x, this.y, this.w, this.h);
  }
}

// Opens the note over the petition's window: `side` 'adviser' (the words on the left, the face on
// the right) or 'petitioner' (the other way round); `done()` when its tick puts it away.
function openNote(desk, win, { heading, text, file, number, side }, done) {
  const note = new PetitionNote({
    name: 'petitionNote',
    w: NOTE_AT.w,
    h: NOTE_AT.h,
    strip: false,
    shuts: false,
    modal: true,
    fixed: true,
    close: done,
  });
  const paint = desk.paint;
  const lift = paint.capTop('main9');
  const [headX, headCapitals] = NOTE_AT.heading;
  note.add(new Label(headX, headCapitals - lift, heading, 'main9', PETITION_AT.navy), 'heading');
  const faceX = side === 'adviser' ? NOTE_AT.right : NOTE_AT.left;
  const paperX = side === 'adviser' ? NOTE_AT.left : NOTE_AT.paperRight;
  const { paper, words } = NOTE_AT;
  note.add(new Paper(paperX, paper.y, paper.w, paper.h), 'paper');
  const lines = paint.wrap('main9', text || '', paper.w - words.room);
  const fits = Math.floor((paper.h - words.capitals) / words.line);
  lines.slice(0, fits).forEach((line, index) => {
    const y = paper.y + words.capitals + index * words.line - lift;
    note.add(new Label(paperX + words.inset, y, line, 'main9', '#000000'), 'line' + index);
  });
  const [faceW, faceH] = PETITION_AT.face.slice(2);
  note.add(new SunkPicture(faceX, NOTE_AT.faceY, faceW, faceH, file, number), 'face');
  const { square } = NOTE_AT;
  note.add(new Square('square', faceX, square.y, square.w, square.h), 'square');
  const [tickX, tickY] = NOTE_AT.tick;
  note.tick = note.add(
    new PictureButton(faceX + tickX, square.y + tickY, 'ok', () => note.shut()),
    'ok',
  );
  Object.assign(note, { heading, text, side, lines });
  return desk.open(note, win.x + NOTE_AT.x, win.y + NOTE_AT.y);
}

// Puts the window away, keeping its place for the next time, as the game keeps it.
function putPetitionAway(desk, win) {
  setSetting('petitionAt', [Math.max(0, win.x), Math.max(0, win.y)]);
  desk.close(win);
}

// Takes a petitioner's headline off the ticker and forgets them; shuts their window if it is up.
function sendAway(desk, fam, number) {
  petition.seen.delete(fam);
  if (number !== undefined) {
    dropHeadline(tickerOf('came', number), number);
  }
  const win = desk && desk.find('petition');
  if (win && win.fam === fam) {
    const note = desk.find('petitionNote');
    if (note) {
      desk.close(note);
    }
    putPetitionAway(desk, win);
  }
}

// The mayor's answer: yes or no to a petitioner who asks, or sends away one who brings a gift.  A
// yes or a no puts the petitioner's answer on a note and its headline on the ticker; the window
// goes when the note does.
function answer(desk, win, yes) {
  const { fam, item, gift } = win;
  const art = desk.paint.art;
  const answered = state.sim && state.sim.answer(fam, yes);
  sendAway(null, fam, item.petition);
  refreshToolbar();
  // whatever the answer, the game then opens the Meet window (SIMUI.DLL 0x10007dcc, 0x10007eb4,
  // 0x10007cd3 post 0x724a82d0): after the petitioner's note, where there is one (film)
  const meet = () => {
    putPetitionAway(desk, win);
    openMeet(desk);
  };
  if (!answered || gift) {
    meet();
    return;
  }
  postHeadline(tickerOf(yes ? 'yes' : 'no', item.petition), item.petition);
  const info = infoOf(item.petition);
  openNote(
    desk,
    win,
    {
      heading: petitionPart(art, 'name', item),
      text: petitionPart(art, yes ? 'reaction1' : 'reaction2', item),
      file: UI_FILE.advisors,
      number: petitionerFace(info.face),
      side: 'petitioner',
    },
    meet,
  );
}

// An adviser's full title, from the simulation's texts (SC3StringsSim), or ''.
function noteTitle(who) {
  const texts = state.assets && state.assets.simText;
  return ((texts && texts.get(NOTE_TITLE[who])) || '').trim();
}

// Opens the adviser's Impact Analysis over the window.
function impact(desk, win) {
  const art = desk.paint.art;
  const who = infoOf(win.item.petition).adviser;
  const known = who && ADVISER_PEOPLE[who];
  if (!known) {
    return null;
  }
  return openNote(
    desk,
    win,
    {
      heading: noteTitle(who) || art.text(PETITION_WINDOW_TABLE, known.title) || '',
      text: petitionPart(art, 'advice', win.item),
      file: UI_FILE.advisors,
      number: facePicture(who, PLAIN_MOOD),
      side: 'adviser',
    },
    () => {},
  );
}

// Opens the window of the petitioner with this reward or deal (the window on show already is laid
// out again, where it stands).  `fromMeet` true, as the Meet window opens it, gives it the left
// arrow beside the X, which goes back there (SIMUI.DLL 0x10003742 passes the flag on; the arrow,
// 0x42b7c355, posts 0x724a82d0).  Returns it, or null where nobody with it waits any more.
export function openPetition(desk, fam, fromMeet = false) {
  const asks = petitionerWaiting(fam);
  if (!asks) {
    return null;
  }
  const { item, kind } = asks;
  const art = desk.paint.art;
  const paint = desk.paint;
  // a petitioner who asks nothing (a gift, or a petition with no buttons in the game's words) has
  // the one button that sends them away
  const gift = kind === 'gift' || (kind === 'petition' && !petitionPart(art, 'button1', item));
  const was = desk.find('petition');
  // the game shows one of the advisers' windows at a time (SIMUI.DLL 0x100037f0)
  shutAdvisers(desk, 'petition');
  const heading = petitionPart(art, 'heading', item);
  // the arrow stands against the X and takes its width from the title's room
  const room = TITLE_ROOM - (fromMeet ? BACK_STEP : 0);
  const win = new GameWindow({
    name: 'petition',
    w: PETITION_AT.w,
    h: PETITION_AT.h,
    title: cutTitle(heading, (text) => paint.width('title12', text), room),
    back: fromMeet ? () => openMeet(desk) : null,
    plates: gift ? PETITION_AT.plates.gift : PETITION_AT.plates.asks,
    // put away by its X or Esc, its place is kept for the next time
    close: () => setSetting('petitionAt', [Math.max(0, win.x), Math.max(0, win.y)]),
  });
  const lift = paint.capTop('main9');
  const name = petitionPart(art, 'name', item);
  const [nameX, nameCapitals] = PETITION_AT.name;
  win.add(new Label(nameX, nameCapitals - lift, name, 'main9', PETITION_AT.navy), 'name');
  const info = infoOf(item.petition);
  const [faceX, faceY, faceW, faceH] = PETITION_AT.face;
  win.add(
    new SunkPicture(faceX, faceY, faceW, faceH, UI_FILE.advisors, petitionerFace(info.face)),
    'face',
  );
  const message = petitionPart(art, 'message', item);
  const { lines, fits, scrolls, tall } = petitionLines(message, !gift, (text, wide) =>
    paint.wrap('main9', text, wide),
  );
  const { paper } = PETITION_AT;
  win.add(
    new PetitionWords(paper.x, paper.y, paper.w, tall, lines, fits, scrolls, PETITION_AT.words),
    'words',
  );
  const { bulbWords, onPlate, navy } = PETITION_AT;
  const bulbs = gift ? PETITION_AT.bulbs.gift : PETITION_AT.bulbs.asks;
  if (gift) {
    const [x, y] = bulbs[0];
    win.add(new PictureButton(x, y, 'bulb', () => answer(desk, win, true)), 'dismiss');
    const [dismissX, boxY, , boxH] = PETITION_AT.dismiss;
    const boxX = dismissX + PETITION_AT.boxIn;
    const said = (art.text(PETITION_WINDOW_TABLE, PETITION_WORDS.dismiss) || '').split(' ');
    const first = centredCapitals(boxY, boxH, said.length);
    said.forEach((word, index) => {
      const at = first + index * PETITION_AT.words.line - lift;
      win.add(new Label(boxX, at, word, 'main9', navy), 'dismiss' + (index + 1));
    });
  } else {
    const [takeX, takeCapitals] = PETITION_AT.takeAction;
    const take = art.text(PETITION_WINDOW_TABLE, PETITION_WORDS.takeAction) || '';
    win.add(new Label(takeX, takeCapitals - lift, take, 'main9', onPlate), 'takeAction');
    ['button1', 'button2'].forEach((part, index) => {
      const [x, y] = bulbs[index];
      const yes = index === 0;
      win.add(new PictureButton(x, y, 'bulb', () => answer(desk, win, yes)), yes ? 'yes' : 'no');
      const said = petitionPart(art, part, item) || (yes ? 'Accept' : 'Reject');
      const at = y + bulbWords.capitals - lift;
      win.add(new Label(bulbWords.x, at, said, 'main9', navy), part);
    });
    const [impactX, boxY, , boxH] = PETITION_AT.impact;
    const boxX = impactX + PETITION_AT.boxIn;
    const said = (art.text(PETITION_WINDOW_TABLE, PETITION_WORDS.impact) || '').split(' ');
    const first = centredCapitals(boxY, boxH, said.length);
    said.forEach((word, index) => {
      const at = first + index * PETITION_AT.words.line - lift;
      win.add(new Label(boxX, at, word, 'main9', onPlate), 'impact' + (index + 1));
    });
    const [bubbleX, bubbleY] = PETITION_AT.bubble;
    const ask = () => impact(desk, win);
    const bubble = win.add(new PictureButton(bubbleX, bubbleY, 'bubble', ask), 'impact');
    bubble.disabled = !(info.adviser && ADVISER_PEOPLE[info.adviser]);
  }
  // what is on show, for the tests
  Object.assign(win, {
    fam,
    item,
    kind,
    gift,
    heading,
    petitioner: name,
    message,
    lines,
    info,
    fromMeet,
  });
  if (was) {
    const note = desk.find('petitionNote');
    if (note) {
      desk.close(note);
    }
    desk.close(was);
    return desk.open(win, was.x, was.y);
  }
  return desk.open(win, ...(settings.petitionAt || petitionOpensAt(desk.w, desk.h)));
}

// Follows the simulation's petitioners after a day: one who came puts their headline on the
// ticker (and again each month while they wait); one who went takes it off.  `came` is the day's
// list (sim.step's `petitions`), which the queue holds too.  Returns how many headlines went up.
export function petitionNews(desk) {
  const sim = state.sim;
  if (!sim || !sim.petitions) {
    return 0;
  }
  if (petition.sim !== sim) {
    petition.sim = sim;
    petition.seen = new Map();
    petition.info = null;
  }
  const now = sim.day;
  let put = 0;
  const there = new Set();
  for (const { fam } of sim.petitions) {
    there.add(fam);
    const item = itemOf(sim, fam);
    if (!item || !item.petition) {
      continue;
    }
    const last = petition.seen.get(fam);
    if (last !== undefined && now - last < HEADLINE_AGAIN_DAYS) {
      continue;
    }
    const table = tickerOf('came', item.petition);
    dropHeadline(table, item.petition);
    if (postHeadline(table, item.petition, { open: (on) => openPetition(on, fam) })) {
      put++;
    }
    petition.seen.set(fam, now);
  }
  for (const fam of [...petition.seen.keys()]) {
    if (!there.has(fam)) {
      const item =
        typeof fam === 'string' ? { petition: parseInt(fam.slice(1), 10) } : sim.rewards.get(fam);
      sendAway(desk, fam, item ? item.petition : undefined);
    }
  }
  return put;
}

// The note over the window holds the clock, as on film; the window does not.
export function wirePetitions() {
  const waitedBefore = clock.waits;
  clock.waits = () =>
    !!(waitedBefore && waitedBefore()) || !!(ui.desk && ui.desk.find('petitionNote'));
}
