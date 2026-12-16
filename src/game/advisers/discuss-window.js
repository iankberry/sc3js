// An adviser's Discuss window: the round question mark on an adviser's bar in the Ordinances
// window opens it on that adviser's ordinance briefings (SIMUI.DLL 0x10001761 posts 0x724a82d1
// with the adviser and 3).  Its drop-down chooses between the adviser's topics of news, their
// briefings and their ordinance briefings; a double click on a row opens it in the adviser's
// window (adviser-window.js), whose left arrow comes back here on the same list.  The adviser's
// face, which moves, and name on the plate at the right.  As the adviser's window, it does not
// hold the clock.  discuss-layout.js has the measures and the lists;
// docs/ui/ADVISER-DISCUSS-NOTES.md says what is the game's and what is an estimate.
import { setSetting, settings } from '../../app/settings.js';
import { state } from '../../app/state.js';
import { UI_FILE } from '../../gameui/art.js';
import { DropDown, Label, ListBox, Plate } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { ADVISER_CLASS } from '../../city/adviser-lists.js';
import { FILE_KIND_ENTRY } from '../../formats/city-preview.js';
import {
  ADVISER_AT,
  ADVISER_PEOPLE,
  PLAIN_MOOD,
  adviserTopic,
  facePicture,
  putNames,
} from './adviser-layout.js';
import { Face, cityNames, dropFace, followFace, openAdviser } from './adviser-window.js';
import {
  DISCUSS_AT,
  DISCUSS_LABEL,
  DISCUSS_MODES,
  DISCUSS_TITLE,
  HELP_TABLE,
  PAGE_TITLE,
  briefingsFor,
  discussMood,
  discussOpensAt,
  starterTown,
} from './discuss-layout.js';
import { openMeet, shutAdvisers } from './meet-window.js';
import { adviceNews } from '../news/ticker.js';

// The texts table of the window's own words, and of the topics' headings.
const DISCUSS_WINDOW_TABLE = 'sc3stringswindow';

const DISCUSS_HEADING_TABLE = 'sc3stringsadvisorheading';

// The adviser key of each number the game knows an adviser by (Ordinances.ini's, the classes').
const DISCUSS_WHO = new Map(Object.entries(ADVISER_CLASS).map(([who, id]) => [id >>> 0, who]));

// The adviser behind a number of the game's, or the key itself.
const discussWho = (adviser) =>
  typeof adviser === 'number' ? DISCUSS_WHO.get(adviser >>> 0) || '' : adviser;

// A name from the simulation's texts, trimmed (the HEA adviser's ends in a space).
const discussSimWords = (number) => {
  const texts = state.assets && state.assets.simText;
  return ((texts && texts.get(number)) || '').trim();
};

// What one of the three lists holds for an adviser now: [{ number, words }], the number being the
// topic's message or the briefing's page of help, the words what the row says.
function discussRows(art, who, mode) {
  const sim = state.sim;
  const names = cityNames();
  const put = (text) =>
    putNames(text || '', { ...names, neighbour: names.neighbour || 'a neighbor' }) || '';
  if (mode === 'news') {
    // the topics not yet read, in the order they were filed, by their headings
    const topics = sim && sim.adviserTopics ? sim.adviserTopics(who) : [];
    return topics
      .filter((topic) => !topic.read)
      .map((topic) => ({
        number: topic.advice,
        words: put(art.text(DISCUSS_HEADING_TABLE, topic.advice)),
      }));
  }
  const numbers =
    mode === 'briefings'
      ? briefingsFor(who, starterTown(state.city && state.city.ixf, FILE_KIND_ENTRY))
      : sim && sim.ordinanceBriefings
        ? sim.ordinanceBriefings(ADVISER_CLASS[who])
        : [];
  return numbers.map((number) => ({ number, words: put(art.text(HELP_TABLE.title, number)) }));
}

// The mood of an adviser's face now: by the moods of their topics not yet read (the Discuss
// window's face and the Meet window's small faces).
export function adviserMood(who) {
  const sim = state.sim;
  const ini = state.assets && state.assets.ini;
  const topics = sim && sim.adviserTopics ? sim.adviserTopics(who) : [];
  const moods = topics
    .filter((topic) => !topic.read)
    .map((topic) => adviserTopic(ini, topic.advice).mood);
  return discussMood(moods, PLAIN_MOOD);
}

// The face over the window, by the adviser's mood.
function discussFace(art, who) {
  const mood = adviserMood(who);
  const wanted = facePicture(who, mood);
  return {
    mood,
    number: art.picture(UI_FILE.advisors, wanted) ? wanted : facePicture(who, PLAIN_MOOD),
  };
}

// Opens one row of a list in the adviser's window: a topic as the ticker opens it (it is then
// read), a briefing or an ordinance briefing as the game's page of help.  The window's left arrow
// opens this window again on the same list (with its own arrow back to the Meet window where it
// came from there).
function openDiscussRow(desk, who, mode, number, fromMeet = false) {
  const art = desk.paint.art;
  const back = () => openDiscuss(desk, who, mode, fromMeet);
  if (mode === 'news') {
    const win = openAdviser(desk, who, number, null, { back });
    if (state.sim && state.sim.readTopic) {
      adviceNews(state.sim.readTopic(who, number));
    }
    return win;
  }
  const titles = PAGE_TITLE[who] || {};
  return openAdviser(
    desk,
    who,
    0,
    {
      heading: art.text(HELP_TABLE.title, number) || '',
      message: art.text(HELP_TABLE.text, number) || '',
    },
    {
      title: art.text(DISCUSS_WINDOW_TABLE, titles[mode]) || '',
      back,
      bare: true,
      review: mode === 'ordinances',
      page: number,
    },
  );
}

// Opens an adviser's Discuss window on one of its lists ('news', 'briefings', 'ordinances'), in
// place of whichever of the advisers' windows is up (the game shows one at a time: SIMUI.DLL
// 0x100037f0).  `adviser` is the adviser's key or the number the game knows them by.  `fromMeet`
// true, as the Meet window's faces open it, gives it the left arrow beside the X, which goes back
// there (SIMUI.DLL 0x10004405's faces post 0x724a82d1 with a flag the window keeps; its arrow,
// 0x42b7c355, posts 0x724a82d0).  Returns the window, or null.
export function openDiscuss(desk, adviser, mode = 'ordinances', fromMeet = false) {
  const who = discussWho(adviser);
  const known = ADVISER_PEOPLE[who];
  const chosen = DISCUSS_MODES.findIndex((one) => one.key === mode);
  if (!desk || !known || chosen < 0) {
    return null;
  }
  const art = desk.paint.art;
  const paint = desk.paint;
  // where it stands: where the one it replaces stood, else where it was last left
  const before = desk.find('discuss') || desk.find('adviser');
  const at = before ? [before.x, before.y] : settings.discussAt || discussOpensAt(desk.w, desk.h);
  if (before) {
    before.shut();
  }
  shutAdvisers(desk, 'discuss', 'adviser');
  const win = new GameWindow({
    name: 'discuss',
    w: DISCUSS_AT.w,
    h: DISCUSS_AT.h,
    title: discussSimWords(DISCUSS_TITLE[who]) || art.text(DISCUSS_WINDOW_TABLE, known.title),
    strip: false,
    back: fromMeet ? () => openMeet(desk) : null,
    // put away by its X or Esc, its place is kept for the next time, as the game keeps it
    close: () => {
      setSetting('discussAt', [Math.max(0, win.x), Math.max(0, win.y)]);
      dropFace(win);
    },
  });
  const words = art.text(DISCUSS_WINDOW_TABLE, DISCUSS_LABEL) || 'Discuss:';
  const [labelX, labelY] = DISCUSS_AT.label;
  win.add(new Label(labelX, labelY, words, 'main9'), 'label');
  const { gap, right, y: comboY, h: comboH } = DISCUSS_AT.combo;
  const comboX = labelX + paint.width('main9', words) + gap;
  const modes = DISCUSS_MODES.map((one) => art.text(DISCUSS_WINDOW_TABLE, one.words) || one.key);
  let rows = discussRows(art, who, mode);
  const list = new ListBox(
    ...DISCUSS_AT.list,
    rows.map((row) => row.words),
    -1,
    null,
  );
  list.font = 'main9';
  list.topics = true;
  list.twice = (index) => {
    const row = rows[index];
    if (row) {
      // the game plays the small click (SIMUI.DLL 0x100052fc, list 0x62be5df5)
      if (desk.heard) {
        desk.heard('small');
      }
      openDiscussRow(desk, who, win.mode, row.number, fromMeet);
    }
  };
  const combo = new DropDown(comboX, comboY, right - comboX, modes, chosen, (index) => {
    win.mode = DISCUSS_MODES[index].key;
    rows = discussRows(art, who, win.mode);
    list.rows = rows.map((row) => row.words);
    list.chosen = -1;
    list.top = 0;
    win.numbers = rows.map((row) => row.number);
  });
  combo.h = comboH;
  win.add(list, 'list');
  win.add(new Plate(...ADVISER_AT.plate), 'plate');
  const face = discussFace(art, who);
  win.face = win.add(new Face(UI_FILE.advisors, face.number), 'face');
  const [nameX, nameCapitals] = ADVISER_AT.name;
  (art.text(DISCUSS_WINDOW_TABLE, known.name) || '').split(' ').forEach((word, index) => {
    const y = nameCapitals - paint.capTop('main9') + index * ADVISER_AT.line;
    win.add(new Label(nameX, y, word), 'name' + (index + 1));
  });
  // the drop-down last, so that its open rows lie over the list
  win.add(combo, 'mode');
  // what is on show, for the tests
  Object.assign(win, {
    adviser: who,
    mode,
    mood: face.mood,
    numbers: rows.map((row) => row.number),
    fromMeet,
  });
  followFace(win);
  return desk.open(win, at[0], at[1]);
}
