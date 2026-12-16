// The Meet window: what the toolbar's Meet button (Ctrl + A) opens, and what every answer to a
// petitioner comes back to.  Under "Advisors:" the seven advisers' small faces, each a button that
// opens that adviser's Discuss window on their news; under "Petitioner Issues:" the headings of
// the petitioners waiting, a double click on one opening their window.  The Discuss and
// petitioner's windows opened from here have a left arrow that comes back.  As the advisers'
// other windows it does not hold the clock.  meet-layout.js has the measures;
// docs/ui/MEET-NOTES.md says what is the game's and what is an estimate.
import { setSetting, settings } from '../../app/settings.js';
import { state } from '../../app/state.js';
import { UI_FILE } from '../../gameui/art.js';
import { Control, Label, ListBox } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { ADVISER_AT, ADVISER_PEOPLE } from './adviser-layout.js';
import { adviserMood, openDiscuss } from './discuss-window.js';
import {
  MEET_AT,
  MEET_COMMAND,
  MEET_ORDER,
  MEET_WORDS,
  meetBand,
  meetFaceX,
  meetList,
  meetOpensAt,
  meetWidth,
  smallFace,
} from './meet-layout.js';
import { openPetition, petitionPart, petitionerWaiting } from './petition-window.js';
import { onCommand } from '../frame/tools.js';
import { ui } from '../screen.js';

const MEET_WINDOW_TABLE = 'sc3stringswindow';

// The advisers' windows, of which the game shows one at a time (SIMUI.DLL 0x100037f0 shuts the
// Meet, Discuss, adviser's and petitioner's windows before it opens one).
const ADVISER_WINDOWS = ['meet', 'discuss', 'adviser', 'petition'];

// Puts away the advisers' windows on show but those named in `keep` (as their X does, so that each
// keeps its place), and with the petitioner's window the note over it.
export function shutAdvisers(desk, ...keep) {
  if (!desk) {
    return;
  }
  for (const name of ADVISER_WINDOWS) {
    const win = keep.includes(name) ? null : desk.find(name);
    if (!win) {
      continue;
    }
    if (name === 'petition') {
      const note = desk.find('petitionNote');
      if (note) {
        desk.close(note);
      }
    }
    win.shut();
  }
}

// An adviser's small face: a button with a sunken line over its edge, as the faces of the
// advisers' windows have (film).
class FaceButton extends Control {
  constructor(x, y, number, click) {
    super('button', x, y, MEET_AT.faces.w, MEET_AT.faces.h);
    this.number = number;
    this.click = click;
    this.live = true;
  }
  draw(g, paint) {
    const { x, y, w, h } = this;
    const image = paint.image(UI_FILE.advisors, this.number);
    if (image) {
      g.drawImage(image, 0, 0, w, h, x, y, w, h);
    }
    g.fillStyle = ADVISER_AT.dark;
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y, 1, h);
    g.fillStyle = ADVISER_AT.light;
    g.fillRect(x, y + h - 1, w, 1);
    g.fillRect(x + w - 1, y, 1, h);
  }
  release(x, y, inside) {
    if (inside && this.click) {
      this.click();
    }
  }
}

// The small face to show for an adviser now: by the moods of their topics not yet read, as the
// Discuss window's face, the plain one where the art has none for that mood.
function meetFace(art, who) {
  const { face } = ADVISER_PEOPLE[who];
  const mood = adviserMood(who);
  const wanted = smallFace(face, mood);
  return { mood, number: art.picture(UI_FILE.advisors, wanted) ? wanted : smallFace(face, 3) };
}

// The petitioners waiting, in the order they came, with the heading each shows: [{ fam, words }].
function meetRows(art) {
  const sim = state.sim;
  const out = [];
  for (const { fam } of (sim && sim.petitions) || []) {
    const asks = petitionerWaiting(fam);
    if (asks && asks.item.petition) {
      out.push({ fam, words: petitionPart(art, 'heading', asks.item) });
    }
  }
  return out;
}

// Opens the Meet window, in place of whichever of the advisers' windows is up.  Returns it.
export function openMeet(desk) {
  if (!desk) {
    return null;
  }
  const art = desk.paint.art;
  const paint = desk.paint;
  shutAdvisers(desk, 'meet');
  const was = desk.find('meet');
  const w = meetWidth(MEET_ORDER.length);
  const win = new GameWindow({
    name: 'meet',
    w,
    h: MEET_AT.h,
    title: art.text(MEET_WINDOW_TABLE, MEET_WORDS.title) || 'Meet',
    strip: false,
    plates: [meetBand(w)],
    // put away by its X or Esc, its place is kept for the next time, as the game keeps it
    close: () => setSetting('meetAt', [Math.max(0, win.x), Math.max(0, win.y)]),
  });
  const heading = (key, [x, capitals]) =>
    win.add(
      new Label(x, capitals - paint.capTop('main9'), art.text(MEET_WINDOW_TABLE, MEET_WORDS[key])),
      key,
    );
  heading('advisors', MEET_AT.advisors);
  heading('issues', MEET_AT.issues);
  const moods = {};
  MEET_ORDER.forEach((who, place) => {
    const face = meetFace(art, who);
    moods[who] = face.mood;
    // the desk sounds the click, as on the game's other buttons
    const open = () => openDiscuss(desk, who, 'news', true);
    win.add(new FaceButton(meetFaceX(place), MEET_AT.faces.y, face.number, open), who);
  });
  const rows = meetRows(art);
  const list = new ListBox(
    ...meetList(w),
    rows.map((row) => row.words),
    -1,
    null,
  );
  list.topics = true;
  list.font = 'main9';
  list.twice = (index) => {
    const row = win.rows[index];
    if (row) {
      // the game plays the button's click (SIMUI.DLL 0x100042f7, list 0x62be5dd6)
      if (desk.heard) {
        desk.heard('click');
      }
      openPetition(desk, row.fam, true);
    }
  };
  win.add(list, 'list');
  // what is on show, for the tests
  Object.assign(win, { rows, moods });
  if (was) {
    desk.close(was);
    return desk.open(win, was.x, was.y);
  }
  return desk.open(win, ...(settings.meetAt || meetOpensAt(desk.w, desk.h, w)));
}

// Brings the window's list and faces up to date after a day, where it is on show and something
// changed (a petitioner came or went, an adviser's mood moved).  Returns true where it did.
export function refreshMeet(desk) {
  const win = desk && desk.find('meet');
  if (!win) {
    return false;
  }
  const art = desk.paint.art;
  const rows = meetRows(art);
  const same =
    rows.length === win.rows.length &&
    rows.every((row, index) => row.fam === win.rows[index].fam) &&
    MEET_ORDER.every((who) => adviserMood(who) === win.moods[who]);
  if (same) {
    return false;
  }
  const list = win.controls.find((c) => c.name === 'list');
  const chosen = list && list.chosen >= 0 ? win.rows[list.chosen] : null;
  const top = list ? list.top : 0;
  const fresh = openMeet(desk);
  const freshList = fresh.controls.find((c) => c.name === 'list');
  freshList.top = Math.min(top, Math.max(0, rows.length - freshList.fits));
  freshList.chosen = chosen ? rows.findIndex((row) => row.fam === chosen.fam) : -1;
  return true;
}

// The toolbar's Meet button and the key Ctrl + A (command 19) open the window.
export function wireMeet() {
  onCommand(MEET_COMMAND, 0, () => openMeet(ui.desk));
}
