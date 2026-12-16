// The adviser's window: what a click on one of an adviser's headlines on the ticker opens.  The
// adviser's title on the plate; the heading and the message on the paper at the left; the
// topic's picture at the top right; the adviser's face, which moves, and name below it.  It does
// not hold the clock: on film the date runs on with it up.  adviser-layout.js has the measures.
import { setSetting, settings } from '../../app/settings.js';
import { readTopicNames } from '../../city/adviser-lists.js';
import { state } from '../../app/state.js';
import { paradeName } from '../../disasters/parade.js';
import { money } from '../../edit/tables.js';
import { UI_FILE } from '../../gameui/art.js';
import { Control, Label, Paper, PictureButton, Plate, StripButton } from '../../gameui/controls.js';
import { BUDGET_HELP, BUDGET_ORDINANCES } from '../city-hall/budget-layout.js';
import { GameWindow } from '../../gameui/desk.js';
import { COLOUR } from '../../gameui/paint.js';
import { SCROLL } from '../../gameui/pieces.js';
import { PAGE_AT, pageLines, pageMost } from './discuss-layout.js';
import { runCommand } from '../frame/tools.js';
import { shutAdvisers } from './meet-window.js';
import {
  ADVISER_PEOPLE,
  ADVISER_AT,
  FIRED_AT,
  FIRED_CHOICES,
  PLAIN_MOOD,
  adviserLines,
  adviserOpensAt,
  adviserTopic,
  facePicture,
  putNames,
  putTopicNames,
} from './adviser-layout.js';

// The text tables the window's words are in, and the table of its title and the names.
const ADVISOR_TABLE = { heading: 'sc3stringsadvisorheading', message: 'sc3stringsadvisormessage' };

const WINDOW_TABLE = 'sc3stringswindow';

// How long a face stays before the next: the film's face moves, but no frame of it was timed; a
// time drawn between these two, in milliseconds, is an estimate.
const FACE_STAYS = [400, 1200];

// The face: one of the five pictures of the adviser's strip, and the line drawn over its edge.
export class Face extends Control {
  constructor(file, number) {
    const [x, y, w, h] = ADVISER_AT.face;
    super('face', x, y, w, h);
    this.file = file;
    this.number = number;
    this.frame = 0;
  }
  draw(g, paint) {
    const { x, y, w, h } = this;
    const strip = paint.image(this.file, this.number);
    if (strip) {
      g.drawImage(strip, this.frame * w, 0, w, h, x, y, w, h);
    }
    g.fillStyle = ADVISER_AT.dark;
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y, 1, h);
    g.fillStyle = ADVISER_AT.light;
    g.fillRect(x, y + h - 1, w, 1);
    g.fillRect(x + w - 1, y, 1, h);
  }
}

// A picture drawn as it is, at a place.
class TopicPicture extends Control {
  constructor(x, y, file, number) {
    super('picture', x, y, 0, 0);
    this.file = file;
    this.number = number;
  }
  draw(g, paint) {
    const image = paint.image(this.file, this.number);
    if (image) {
      g.drawImage(image, this.x, this.y);
    }
  }
}

// The window on show and its face's clock.
const adviser = { win: null, next: 0 };

// The face's picture for a mood, or the plain one where the folder has none for it.
function faceFor(art, who, mood) {
  const wanted = facePicture(who, mood);
  return art.picture(UI_FILE.advisors, wanted) ? wanted : facePicture(who, PLAIN_MOOD);
}

// A neighbour's name for the words, one at random (an estimate: which one the game takes was not
// read), or '' where the city has none.
function anyNeighbour(random = Math.random) {
  const list = (state.city && state.city.neighbors && state.city.neighbors.list) || [];
  const named = list.filter((one) => one && one.name);
  return named.length ? named[Math.floor(random() * named.length)].name : '';
}

// The names the game puts into its words, for this city.
export function cityNames() {
  const choices = state.city ? state.city.choices : null;
  return {
    city: (choices && choices.name) || state.name || '',
    mayor: (choices && choices.mayor) || '',
    neighbour: anyNeighbour(),
    parade: paradeName(state.assets),
  };
}

// A topic's message with the names its topic keeps put in (the figures of a disaster's report:
// disasters/reports.js), where the adviser's list has the topic.
function topicWords(who, advice, text) {
  const sim = state.sim;
  const list = (sim && sim.topics && sim.topics[who]) || [];
  const topic = list.find((one) => one.advice === advice);
  return topic && topic.names ? putTopicNames(text, readTopicNames(topic.names), money) : text;
}

// Puts the names into one text; a text that asks for a neighbour where there is none gets the
// words "a neighbor" (an estimate; the game drops such a text).  `own` is the neighbour the
// topic names itself (0xf9's garbage deal), if any.
function named(text, own = '') {
  const names = cityNames();
  return putNames(text, { ...names, neighbour: own || names.neighbour || 'a neighbor' });
}

// A page of help's words on their paper: the heading and the message laid out as a topic's, and
// where they run longer than the paper, a scroll bar inside its right side that moves them a line
// at a time (discuss-layout.js, PAGE_AT).  `paper` is where the paper is ([x, y, w, h]).
class PageWords extends Control {
  constructor(heading, message, paint, paper = ADVISER_AT.paper) {
    super('words', ...paper);
    const wrap = (font, text, wide) => paint.wrap(font, text, wide);
    let lines = pageLines(heading, message, wrap);
    this.scrolls = pageMost(lines, paper) > 0;
    if (this.scrolls) {
      lines = pageLines(heading, message, wrap, ADVISER_AT.wide - PAGE_AT.bar);
    }
    this.lines = lines;
    this.most = pageMost(lines, paper);
    this.top = 0;
    this.live = this.scrolls;
    this.grip = '';
    this.gripAt = 0;
    this.heading = heading;
    this.message = message;
  }
  get barX() {
    return this.x + this.w - PAGE_AT.bar;
  }
  get thumb() {
    const bar = PAGE_AT.bar;
    const track = this.h - 2 - 2 * bar;
    return this.y + 1 + bar + Math.round((this.top / Math.max(1, this.most)) * (track - bar));
  }
  scrollTo(top) {
    this.top = Math.max(0, Math.min(this.most, Math.round(top)));
  }
  draw(g, paint, look) {
    const { x, y, w, h } = this;
    paint.paper(g, x, y, w, h);
    g.save();
    g.beginPath();
    g.rect(x + 1, y + 1, w - 2, h - 2);
    g.clip();
    const lift = this.top * ADVISER_AT.line;
    for (const line of this.lines) {
      const top = line.capitals - lift - paint.capTop(line.font);
      if (top + ADVISER_AT.line <= y || top >= y + h) {
        continue;
      }
      // the heading in the game's navy, the message in black (as on film)
      const colour = line.font === 'main10' ? COLOUR.text : '#000000';
      paint.text(g, line.font, line.text, line.x, top, colour);
    }
    g.restore();
    if (!this.scrolls) {
      return;
    }
    const bar = PAGE_AT.bar;
    const bx = this.barX;
    const held = look.held ? this.grip : '';
    for (let at = y + 1 + bar; at < y + h - 1 - bar; at += bar) {
      const rest = Math.min(bar, y + h - 1 - bar - at);
      paint.part(g, 'scroll', SCROLL.track, 0, 0, bar, rest, bx, at);
    }
    paint.piece(g, 'scroll', held === 'up' ? SCROLL.upPressed : SCROLL.up, bx, y + 1);
    const downY = y + h - 1 - bar;
    paint.piece(g, 'scroll', held === 'down' ? SCROLL.downPressed : SCROLL.down, bx, downY);
    paint.piece(g, 'scroll', SCROLL.thumb, bx, this.thumb);
  }
  press(x, y) {
    this.grip = '';
    const bar = PAGE_AT.bar;
    if (!this.scrolls || x < this.barX) {
      return;
    }
    const thumb = this.thumb;
    if (y < this.y + 1 + bar) {
      this.grip = 'up';
      this.scrollTo(this.top - 1);
    } else if (y >= this.y + this.h - 1 - bar) {
      this.grip = 'down';
      this.scrollTo(this.top + 1);
    } else if (y >= thumb && y < thumb + bar) {
      this.grip = 'thumb';
      this.gripAt = y - thumb;
    } else {
      // a click on the track turns a page towards it (an estimate: what shows, less a line)
      const fits = Math.floor((this.h - 2) / ADVISER_AT.line) - 1;
      this.scrollTo(this.top + (y < thumb ? -fits : fits));
    }
  }
  drag(x, y) {
    if (this.grip !== 'thumb') {
      return;
    }
    const bar = PAGE_AT.bar;
    const track = this.h - 2 - 3 * bar;
    const part = (y - this.gripAt - (this.y + 1 + bar)) / Math.max(1, track);
    this.scrollTo(part * this.most);
  }
  release() {
    this.grip = '';
  }
  wheel(steps) {
    this.scrollTo(this.top + steps);
  }
  get words() {
    return this.lines.map((line) => line.text).join('\n');
  }
  get text() {
    return this.words;
  }
  get value() {
    return JSON.stringify({ top: this.top, most: this.most, scrolls: this.scrolls });
  }
}

// Opens the window of an adviser ('utilities', 'environment', 'transportation'...) on one of
// their topics (`advice`: the number of its heading, its message, its headline).  The window on
// show already is laid out again with the new topic, where it stands.  `words` ({ heading,
// message }) puts other words on the paper than the topic's, with the plain face and no picture:
// a page of the game's help, as the Budget window's question marks open (budget-window.js); such
// a page scrolls where it is longer than the paper.  `page` is what the Discuss window's pages
// add (discuss-window.js): { title } another title, { back } what the left arrow beside the X
// does, { bare } true to leave out the topic picture's paper (the game makes it only for a topic
// that has a picture), { review } true for the Review Ordinances plate and its button.  `page.fired`
// lays it out as the game does when it throws the mayor out (adviser-layout.js FIRED_AT): a
// shorter paper, no X, Esc does nothing, and three round buttons, Load City, Start New City and
// Exit SimCity 3000, each calling `page.fired(what)` ('load', 'new' or 'exit').
export function openAdviser(desk, who, advice, words = null, page = {}) {
  const art = desk.paint.art;
  const known = ADVISER_PEOPLE[who];
  if (!known) {
    return null;
  }
  // the game shows one of the advisers' windows at a time (SIMUI.DLL 0x100037f0); this one stands
  // where the Discuss window stood, where it replaces it
  shutAdvisers(desk, 'adviser', 'discuss');
  const discussing = desk.find('discuss');
  const stood = discussing ? [discussing.x, discussing.y] : null;
  if (discussing) {
    discussing.shut();
  }
  const was = desk.find('adviser');
  const fired = page.fired || null;
  const paper = fired ? FIRED_AT.paper : ADVISER_AT.paper;
  const win = new GameWindow({
    name: 'adviser',
    w: ADVISER_AT.w,
    h: ADVISER_AT.h,
    title: page.title || art.text(WINDOW_TABLE, known.title),
    strip: false,
    plates: page.review ? [PAGE_AT.plate] : fired ? [FIRED_AT.plate] : [],
    back: page.back || null,
    shuts: !fired,
    stays: !!fired,
    // put away by its X or Esc, its place is kept for the next time, as the game keeps it
    close: () => {
      setSetting('adviserAt', [Math.max(0, win.x), Math.max(0, win.y)]);
      adviser.win = null;
    },
  });
  const { mood, topic } = words
    ? { mood: PLAIN_MOOD, topic: null }
    : adviserTopic(state.assets && state.assets.ini, advice);
  const own = !words && state.sim && state.sim.topics ? state.sim.topicNeighbour(who, advice) : '';
  const heading = named(
    (words ? words.heading : art.text(ADVISOR_TABLE.heading, advice)) || '',
    own,
  );
  const message = named(
    words ? words.message : topicWords(who, advice, art.text(ADVISOR_TABLE.message, advice) || ''),
    own,
  );
  if (words || fired) {
    // the words of the window that throws the mayor out run longer than its shorter paper: they
    // scroll, as the game's box of words does (ADVISER-DISCUSS-NOTES.md)
    win.add(new PageWords(heading, message, desk.paint, paper), 'paper');
  } else {
    win.add(new Paper(...paper), 'paper');
    const lines = adviserLines(heading, message, (font, text, wide) =>
      desk.paint.wrap(font, text, wide),
    );
    lines.forEach(({ text, font, x, capitals }, index) => {
      // the heading in the game's navy, the message in black (as on film)
      const colour = font === 'main10' ? undefined : '#000000';
      win.add(new Label(x, capitals - desk.paint.capTop(font), text, font, colour), 'line' + index);
    });
  }
  // the topic's picture on its paper, only for a topic that has a picture: the game makes the box
  // (0x62be500b) for a topic's page alone, and only then (ADVISER-DISCUSS-NOTES.md)
  if (topic && !page.bare) {
    win.add(new Paper(...ADVISER_AT.topic), 'topicPaper');
    const [x, y] = ADVISER_AT.topic;
    win.add(new TopicPicture(x + 1, y + 1, topic.file, topic.number), 'topic');
  }
  if (page.review) {
    addReview(desk, win);
  }
  if (fired) {
    addFiredChoices(desk, win, fired);
  }
  win.add(new Plate(...ADVISER_AT.plate), 'plate');
  const face = win.add(new Face(UI_FILE.advisors, faceFor(art, who, mood)), 'face');
  const [nameX, nameCapitals] = ADVISER_AT.name;
  (art.text(WINDOW_TABLE, known.name) || '').split(' ').forEach((word, index) => {
    const y = nameCapitals - desk.paint.capTop('main9') + index * ADVISER_AT.line;
    win.add(new Label(nameX, y, word), 'name' + (index + 1));
  });
  // what is on show, for the tests
  Object.assign(win, {
    adviser: who,
    advice,
    heading,
    message,
    face,
    mood,
    page: page.page || 0,
    fired: !!fired,
  });
  adviser.win = win;
  adviser.next = 0;
  if (was) {
    desk.close(was);
    return desk.open(win, was.x, was.y);
  }
  // a page opened from the Discuss window takes its place
  return desk.open(win, ...(stood || settings.adviserAt || adviserOpensAt(desk.w, desk.h)));
}

// Has the face of another of the advisers' windows (the Discuss window) move as this window's
// does, until that window is put away.
export function followFace(win) {
  adviser.win = win;
  adviser.next = 0;
}

// Stops moving a window's face, where it is the one moving.
export function dropFace(win) {
  if (adviser.win === win) {
    adviser.win = null;
  }
}

// The Review Ordinances plate's words and the Budget's book under them, which opens the
// Ordinances window as the Budget's does (SIMUI.DLL 0x10008d40 posts 0x724a82d7); the page stays.
function addReview(desk, win) {
  const art = desk.paint.art;
  const [px, py, pw] = PAGE_AT.plate;
  // the words' box is as wide as the plate: they take two lines, each centred
  const words = art.text(WINDOW_TABLE, PAGE_AT.review) || 'Review Ordinances';
  desk.paint.wrap('main9', words, pw).forEach((line, index) => {
    const x = px + Math.floor((pw - desk.paint.width('main9', line)) / 2);
    const y = py + PAGE_AT.reviewDown + index * desk.paint.line('main9');
    win.add(new Label(x, y, line, 'main9'), 'review' + (index + 1));
  });
  const book = PAGE_AT.book;
  const strip = { file: UI_FILE.gonzo, number: book.number, w: book.w, h: book.h };
  const bx = px + Math.floor((pw - book.w) / 2);
  const button = new StripButton(bx, book.bottom - book.h, strip, () =>
    runCommand(BUDGET_ORDINANCES, 0),
  );
  win.add(button, 'reviewOrdinances');
}

// The three ways out of the window that throws the mayor out: a round button each and its words
// beside it (adviser-layout.js FIRED_AT, FIRED_CHOICES).  The window goes, then the choice is made.
function addFiredChoices(desk, win, choose) {
  const art = desk.paint.art;
  const lift = desk.paint.capTop('main9');
  FIRED_CHOICES.forEach(({ what, text, fallback }, index) => {
    const [x, y] = FIRED_AT.bulbs[index];
    const go = () => {
      win.shut();
      choose(what);
    };
    win.add(new PictureButton(x, y, 'bulb', go), what);
    const words = art.text(...text) || fallback;
    win.add(
      new Label(FIRED_AT.wordsX, y + FIRED_AT.capitals - lift, words, 'main9', FIRED_AT.navy),
      what + 'Words',
    );
  });
}

// Moves the face on, when its time has come (`now` in milliseconds); `random()` picks the next
// picture and how long it stays.  Returns the part of the desk to draw again, or null.
export function moveFace(now, random = Math.random) {
  const win = adviser.win;
  if (!win || !win.desk) {
    return null;
  }
  if (!adviser.next) {
    adviser.next = now + FACE_STAYS[0] + random() * (FACE_STAYS[1] - FACE_STAYS[0]);
    return null;
  }
  if (now < adviser.next) {
    return null;
  }
  const face = win.face;
  let frame = Math.floor(random() * (ADVISER_AT.frames - 1));
  if (frame >= face.frame) {
    frame++;
  }
  face.frame = frame;
  adviser.next = now + FACE_STAYS[0] + random() * (FACE_STAYS[1] - FACE_STAYS[0]);
  return { x: win.x + face.x, y: win.y + face.y, w: face.w, h: face.h };
}

// Opens the financial adviser on one of the game's pages of help (SC3StringsAdvisorHelp, its title
// in SC3StringsAdvisorHelpTitles), as SIMUI 0x724a82de does for the Budget's, the Loans' and the
// Business Deals' question marks: 0xbbc neighbour deals, 0xbbd business deals, 0xbbe loans.
export function adviserHelp(desk, number) {
  const art = desk.paint.art;
  return openAdviser(desk, 'finance', 0, {
    heading: art.text(BUDGET_HELP.title, number) || '',
    message: art.text(BUDGET_HELP.text, number) || '',
  });
}
