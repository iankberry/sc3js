// The Query window in the game's look: what query/query.js says about a tile, laid out as the
// game lays it out (query-layout.js) and drawn with the kit.  It stays open and follows the
// clock, as the viewer's does.
import { spriteCanvas } from '../../app/draw.js';
import { state, underView } from '../../app/state.js';
import {
  Label,
  TitleField,
  PictureBox,
  PillButton,
  ScrollBar,
  TickBox,
} from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { COLOUR } from '../../gameui/paint.js';
import { queryAt } from '../../query/query.js';
import { HISTORICAL, isHistorical } from '../../sim/rules.js';
import { layoutQuery, queryPicture, queryPictures } from './query-layout.js';
import { openReplacement } from '../buildings/replacement-window.js';
import { NAME_MOST } from '../start/new-city-layout.js';
import { ui } from '../screen.js';

// The texts of the two controls at the window's bottom: Replace (SEStringsUI) and Make
// Historical (SC3StringsQuery).
const REPLACE_TEXT = 0x12c;

const HISTORICAL_TEXT = 0x30;

// Where the game opens the window on a 1920 x 1080 screen: at (830, 168), whatever its shape.
// That is one screen size; the rule here (130 left of the middle, a sixth of the way down what is
// left over 72) gives the same place there and is an estimate everywhere else.
const openAt = (desk) => [Math.round(desk.w / 2) - 130, Math.round((desk.h - 72) / 6)];

// The colours a row's value is drawn in.
const TONE = { '': COLOUR.text, bad: COLOUR.bad, faint: COLOUR.faint };

// The window while it is open, what it was last laid out from, and the first of its rows' lines
// shown (kept while the clock lays it out again, from the top for another tile).
const queryNow = { win: null, signature: '', top: 0 };

// Opens the Query window on a tile.
export function openQuery(x, y) {
  const desk = ui.desk;
  if (!desk) {
    return;
  }
  const at = queryNow.win ? [queryNow.win.x, queryNow.win.y] : openAt(desk);
  closeQuery();
  state.query = { x, y, under: underView() };
  queryNow.signature = '';
  queryNow.top = 0;
  queryNow.at = at;
  showQuery();
}

// Closes the Query window.
export function closeQuery() {
  const win = queryNow.win;
  queryNow.win = null;
  state.query = null;
  if (win && ui.desk) {
    ui.desk.close(win);
  }
}

// Lays the window out from what the simulation says now; again whenever that has changed.
export function showQuery() {
  const query = state.query;
  const sim = state.sim;
  const desk = ui.desk;
  const answer =
    query && sim && sim.ready && desk
      ? queryAt(sim, query.x, query.y, {
          underground: !!query.under,
          subway: query.under === 'subway',
        })
      : null;
  if (!answer) {
    closeQuery();
    return;
  }
  const signature = JSON.stringify([
    answer.name,
    answer.status,
    answer.rows,
    answer.picture,
    answer.building && answer.building.st,
  ]);
  if (signature === queryNow.signature) {
    return;
  }
  queryNow.signature = signature;
  const paint = desk.paint;
  const assets = state.assets;
  // the picture: the largest of the five zooms' that the window has room for
  const pictures = answer.picture ? queryPictures(assets, answer.picture) : [];
  const sprites = pictures.map((picture) => (picture ? assets.sprite(picture.name) : null));
  const sizes = sprites.map((sprite, zoom) =>
    sprite ? [sprite.w * pictures[zoom].scale, sprite.h * pictures[zoom].scale] : null,
  );
  const choice = queryPicture(sizes);
  const plan = layoutQuery(answer, choice ? choice.shape : 'plain', choice && sizes[choice.zoom], {
    wrap: (font, text, width) => paint.wrap(font, text, width),
  });
  const old = queryNow.win;
  const at = old ? [old.x, old.y] : queryNow.at || openAt(desk);
  // a name being typed over keeps the keys when the window is laid out again
  const typing =
    old && desk.focus && desk.focus.kind === 'name' && old.controls.includes(desk.focus);
  const chosen = typing && desk.focus.chosen;
  if (old) {
    desk.close(old);
  }
  const win = new GameWindow({
    name: 'query',
    w: plan.w,
    h: plan.h,
    title: answer.title,
    tick: true,
    close: () => {
      queryNow.win = null;
      state.query = null;
    },
  });
  win.shape = plan.shape;
  if (plan.picture) {
    win.add(
      new PictureBox(
        plan.picture.x,
        plan.picture.y,
        spriteCanvas(pictures[choice.zoom].name, sprites[choice.zoom]),
        pictures[choice.zoom].scale,
      ),
      'picture',
    );
  }
  // a building's name is a field: what is typed there is its name from then on, kept with the
  // city (city-records.js, NAMED); as many letters as the New City window's names take (an
  // estimate)
  const building = answer.building;
  const nameLines = plan.texts.filter((text) => text.name === 'name');
  if (building && nameLines.length) {
    const first = nameLines[0];
    const field = new TitleField(
      first.x,
      first.y,
      plan.nameWidth,
      answer.name,
      first.font,
      plan.namePitch,
      NAME_MOST,
      (text) => {
        building.name = text;
        state.unsaved = true;
        showQuery();
      },
    );
    win.add(field, 'name');
    if (typing) {
      desk.setFocus(field);
      field.chosen = chosen;
    }
  }
  // the rows' texts, each with the line it is on, for the scroll bar
  const scrolled = [];
  for (const text of plan.texts) {
    if (building && text.name === 'name') {
      continue;
    }
    const label = new Label(
      text.x,
      text.y,
      text.text,
      text.font,
      TONE[text.tone] || COLOUR.text,
    ).measure(paint);
    win.add(label, text.name);
    if (text.line !== undefined) {
      scrolled.push({ label, line: text.line, y: text.y });
    }
  }
  // more rows than the window holds: the game's scroll bar beside them, the rows shown a room's
  // worth at a time from the line scrolled to
  const rows = plan.rows;
  const show = (top) => {
    queryNow.top = top;
    for (const { label, line, y } of scrolled) {
      label.y = y - top * rows.pitch;
      label.hidden = line < top || line >= top + rows.fits;
    }
  };
  if (plan.bar) {
    const bar = new ScrollBar(
      rows.x,
      plan.bar.y,
      plan.bar.x,
      plan.bar.h,
      rows.lines,
      rows.fits,
      show,
    );
    win.add(bar, 'scroll');
    bar.scrollTo(queryNow.top);
    show(bar.top);
  } else {
    show(0);
  }
  const art = paint.art;
  if (plan.replace) {
    // Replace opens the Building Replacement window for the building (Customize Your City); what
    // it keeps renames the building here too
    win.add(
      new PillButton(plan.replace.x, plan.replace.y, art.text('sestringsui', REPLACE_TEXT), () =>
        openReplacement(building, (changed) => {
          if (changed) {
            showQuery();
          }
        }),
      ),
      'replace',
    );
  }
  if (plan.historical) {
    // Make Historical: the tick sets or clears the building's bit 0x200 (SIMGEOM.DLL 0x100245ca),
    // which the city file keeps
    win.add(
      new TickBox(
        plan.historical.x,
        plan.historical.y,
        assets.queryText.get(HISTORICAL_TEXT) || '',
        isHistorical(building),
        (on) => {
          building.st = (on ? building.st | HISTORICAL : building.st & ~HISTORICAL) >>> 0;
          state.unsaved = true;
        },
      ),
      'historical',
    );
  }
  // Enter puts the name down: the keys leave the field
  win.enter = () => desk.setFocus(null);
  queryNow.win = win;
  desk.open(win, at[0], at[1]);
}
