// The game's View Snapshots window (SC3U.exe, cSC3WinGraphicsViewer): the snapshots of an album
// one at a time in a viewfinder, the two arrows that go round them, the count, Delete and Zoom
// In; the albums down the right (one for each city that has snapshots) and the city's record as
// it was when the snapshot was taken; the words the player writes under it.  Zoom In shows the
// snapshot at its own size in a larger window, dragged about where it is larger still, and Back
// puts the window as it was; a double click on the picture does either.  The snapshots are kept
// in the browser (app/snapshot-store.js), where the game writes them into its Albums folder; ours,
// not the game's, is Export..., which hands the snapshot on show to the browser as a PNG file.
// Where things go is snapshot-layout.js's; docs/ui/SNAPSHOTS-NOTES.md says what was read and what
// is an estimate.
import { playSound } from '../../app/audio.js';
import { downloadFile } from '../../app/save-file.js';
import { setSetting, settings } from '../../app/settings.js';
import {
  allSnapshots,
  deleteSnapshot,
  snapshotPicture,
  updateSnapshot,
} from '../../app/snapshot-store.js';
import { state } from '../../app/state.js';
import { UI_FILE } from '../../gameui/art.js';
import { Control, Label, ListBox, PillButton, StripButton, WordsBox } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { SIGN, messageBox } from '../../gameui/message.js';
import { COLOUR } from '../../gameui/paint.js';
import { cityRecordFigures } from '../../app/save-file.js';
import { ui } from '../screen.js';
import {
  SNAPSHOT_COMMAND,
  SNAPSHOT_SIZES,
  SNAPSHOT_SOUND,
  SNAPSHOT_TABLE,
  SNAPSHOT_TEXT,
  SNAPSHOT_VIEW,
  VIEWER_AT,
  albumNames,
  albumOf,
  albumShots,
  countWords,
  fitInto,
  infoLines,
  nextShot,
  previousShot,
  showAtOwnSize,
  snapshotFileName,
  viewerOpensAt,
} from './snapshot-layout.js';
import { openTaker, whenSnapshotKept } from './snapshot-taker.js';
import { onCommand } from '../frame/tools.js';

// How soon a second click on the picture must follow the first to zoom (the game's 500
// thousandths: cWinBMPViewGVExtra::GZOnMouseDownL, 0x0042a90e).
const SNAPSHOT_TWICE = 500;

// The window while it is up: its controls that change, every snapshot kept (without pictures),
// the album and the snapshot on show, whether the picture is at its own size, the pictures
// decoded so far, and the snapshot last shown in each album (the game opens an album on it again:
// SetInitialFile 0x0042f0cc).  `ready` is the step that fills it, for the tests.
const viewer = {
  win: null,
  parts: null,
  shots: [],
  album: '',
  at: 0,
  big: false,
  pictures: new Map(),
  lastShown: new Map(),
  changedWords: false,
  ready: null,
};

const shotText = (number) => (ui.desk ? ui.desk.paint.art.text(SNAPSHOT_TABLE, number) : '');

// The snapshots of the album on show, in order.
const albumNow = () => albumShots(viewer.shots, viewer.album);

// The snapshot on show, or null.
const current = () => albumNow()[viewer.at] || null;

// The band under the picture: the game's blue strip, cut at the picture's right edge.
class Band extends Control {
  constructor() {
    super('band', ...VIEWER_AT.band);
  }
  draw(g, paint) {
    const image = paint.image(UI_FILE.sys, VIEWER_AT.bandArt);
    if (image) {
      g.drawImage(image, 0, 0, this.w, this.h, this.x, this.y, this.w, this.h);
    }
  }
}

// The count on the band, in the middle of its box.
class Count extends Control {
  constructor() {
    super('count', ...VIEWER_AT.count);
    this.text = countWords(0, 0);
  }
  draw(g, paint) {
    const x = this.x + Math.round((this.w - paint.width('main9', this.text)) / 2);
    const y = this.y + Math.round((this.h - paint.line('main9')) / 2);
    paint.text(g, 'main9', this.text, x, y, COLOUR.text);
  }
  get words() {
    return this.text;
  }
}

// The line round the description (the kit's outline in colour 0x15, SC3U 0x0042b714), under the
// field the words are typed into.
class Outline extends Control {
  constructor() {
    super('outline', ...VIEWER_AT.description);
  }
  draw(g) {
    g.fillStyle = COLOUR.dark;
    g.fillRect(this.x, this.y, this.w, 1);
    g.fillRect(this.x, this.y + this.h - 1, this.w, 1);
    g.fillRect(this.x, this.y, 1, this.h);
    g.fillRect(this.x + this.w - 1, this.y, 1, this.h);
  }
}

// The picture in its viewfinder: fitted into the small window's room, or at its own size in the
// large window, where a drag moves it about.  A double click goes from one to the other.
class SnapshotPicture extends Control {
  constructor() {
    super('picture', ...VIEWER_AT.frame);
    this.live = true;
    this.pan = [0, 0];
    this.grab = null;
    this.clickedAt = -Infinity;
    // what is drawn where, for the tests
    this.drawn = null;
  }
  // Fits the control to the window's size.
  place(big) {
    [this.x, this.y, this.w, this.h] = big ? VIEWER_AT.bigFrame : VIEWER_AT.frame;
    this.pan = [0, 0];
  }
  draw(g, paint) {
    const art = paint.image(UI_FILE.sys, viewer.big ? VIEWER_AT.bigFrameArt : VIEWER_AT.frameArt);
    if (art) {
      g.drawImage(art, this.x, this.y);
    }
    this.drawn = null;
    const shot = current();
    const image = shot ? viewer.pictures.get(shot.id) : null;
    if (!image || !image.width) {
      return;
    }
    g.save();
    g.imageSmoothingEnabled = false;
    if (viewer.big) {
      const room = VIEWER_AT.big;
      const part = showAtOwnSize(room, image.width, image.height, this.pan);
      this.pan = part.pan;
      g.drawImage(image, ...part.from, part.w, part.h, ...part.to, part.w, part.h);
      this.drawn = { x: part.to[0], y: part.to[1], w: part.w, h: part.h, from: part.from };
    } else {
      const box = fitInto(VIEWER_AT.fit, image.width, image.height);
      g.drawImage(image, ...box);
      this.drawn = { x: box[0], y: box[1], w: box[2], h: box[3], from: [0, 0] };
    }
    g.restore();
  }
  press(x, y) {
    const now = performance.now();
    if (now - this.clickedAt < SNAPSHOT_TWICE && current()) {
      this.clickedAt = -Infinity;
      this.grab = null;
      zoom(!viewer.big);
      return;
    }
    this.clickedAt = now;
    this.grab = viewer.big ? { x, y, pan: [...this.pan] } : null;
  }
  drag(x, y) {
    if (this.grab) {
      // the picture moves with the pointer: what was under it stays under it
      this.pan = [this.grab.pan[0] - (x - this.grab.x), this.grab.pan[1] - (y - this.grab.y)];
    }
  }
  release() {
    this.grab = null;
  }
  get value() {
    return JSON.stringify(this.drawn);
  }
}

// A button of the window: quiet for the desk, as it makes the game's own click (on_button_activated
// plays 13 whatever the button: 0x0042c370).
function button(control, name, win) {
  const click = control.click;
  control.click = (...args) => {
    playSound(SNAPSHOT_SOUND.button);
    click(...args);
  };
  control.quiet = true;
  return win.add(control, name);
}

// Writes the description of the snapshot on show, if it was changed (SaveDescriptionOfFile, which
// the game does as it leaves a snapshot).
function keepWords() {
  const shot = current();
  const field = viewer.parts && viewer.parts.description;
  if (!viewer.changedWords || !shot || !field) {
    return;
  }
  viewer.changedWords = false;
  shot.description = field.text;
  updateSnapshot(shot).catch((error) => console.warn('The description was not kept:', error));
}

// Decodes a snapshot's picture, once, and has the window drawn again when it is ready.
async function loadPicture(shot) {
  if (!shot || viewer.pictures.has(shot.id)) {
    return;
  }
  viewer.pictures.set(shot.id, null);
  try {
    const blob = await snapshotPicture(shot.id);
    const image = blob ? await createImageBitmap(blob) : null;
    viewer.pictures.set(shot.id, image);
  } catch (error) {
    console.warn('A snapshot could not be read:', error);
  }
  if (viewer.win && viewer.win.desk) {
    viewer.win.desk.touch();
  }
}

// Shows the album and snapshot chosen: the count, the arrows and Delete, the record and the
// description follow.
function showShot() {
  const parts = viewer.parts;
  if (!parts) {
    return;
  }
  const albums = albumNames(viewer.shots);
  const list = albumNow();
  viewer.at = Math.max(0, Math.min(list.length - 1, viewer.at));
  const shot = current();
  if (shot) {
    viewer.lastShown.set(viewer.album, shot.id);
  }
  parts.albums.rows = albums;
  parts.albums.chosen = albums.indexOf(viewer.album);
  if (parts.albums.chosen >= 0) {
    parts.albums.show(parts.albums.chosen);
  }
  parts.count.text = countWords(viewer.at, list.length);
  parts.previous.disabled = parts.next.disabled = list.length < 2;
  parts.delete.disabled = parts.export.disabled = parts.zoomIn.disabled = !shot;
  parts.description.disabled = !shot;
  parts.description.text = shot ? shot.description || '' : '';
  parts.description.chosen = false;
  viewer.changedWords = false;
  const lines = shot ? infoLines(shotText, shot.info || {}) : [];
  parts.info.forEach((label, i) => {
    label.text = lines[i] || '';
    label.lines = null;
  });
  parts.picture.pan = [0, 0];
  loadPicture(shot);
  if (viewer.win && viewer.win.desk) {
    viewer.win.desk.touch();
  }
}

// Goes to another album, on the snapshot last shown in it (else its first).
function chooseAlbum(album) {
  keepWords();
  viewer.album = album;
  const last = viewer.lastShown.get(album);
  const at = albumNow().findIndex((shot) => shot.id === last);
  viewer.at = Math.max(0, at);
  showShot();
}

// Goes round the album's snapshots.
function step(forward) {
  keepWords();
  const of = albumNow().length;
  viewer.at = forward ? nextShot(viewer.at, of) : previousShot(viewer.at, of);
  showShot();
}

// Takes the snapshot on show out of the browser, and goes to the next (the game asks nothing
// first; it says so only where the file will not go, SEStringsUI 0xca).
async function deleteShown() {
  const shot = current();
  if (!shot) {
    return;
  }
  viewer.changedWords = false;
  try {
    await deleteSnapshot(shot.id);
  } catch (error) {
    console.warn('The snapshot could not be deleted:', error);
    if (ui.desk) {
      messageBox(ui.desk, {
        title: shotText(SNAPSHOT_TEXT.view),
        text: shotText(SNAPSHOT_TEXT.cannotDelete),
        sign: SIGN.error,
        buttons: ['OK'],
      });
    }
    return;
  }
  viewer.shots = viewer.shots.filter((one) => one.id !== shot.id);
  viewer.pictures.delete(shot.id);
  // an album with nothing left in it is no longer listed
  if (!albumNow().length) {
    viewer.album = albumNames(viewer.shots)[0] || '';
    viewer.at = 0;
  }
  if (viewer.big && !current()) {
    zoom(false);
  }
  showShot();
}

// Hands the snapshot on show to the browser as a PNG file (ours).
async function exportShown() {
  const shot = current();
  if (!shot) {
    return;
  }
  const blob = await snapshotPicture(shot.id);
  if (blob) {
    downloadFile(blob, snapshotFileName(shot));
  }
}

// The picture at its own size in the larger window, or fitted into the window as it opened
// (SetSizeInOut 0x0042a9be and the window's answer 0x0042c1a6).  Only Back, the X and the title
// stay above the large picture.
function zoom(big) {
  const win = viewer.win;
  if (!win || viewer.big === big || (big && !current())) {
    return;
  }
  keepWords();
  viewer.big = big;
  win.w = big ? VIEWER_AT.bigW : VIEWER_AT.w;
  win.h = big ? VIEWER_AT.bigH : VIEWER_AT.h;
  if (win.closeBox) {
    win.closeBox.x = win.w - 31;
  }
  for (const control of win.controls) {
    if (control === win.closeBox || control === viewer.parts.picture) {
      continue;
    }
    control.hidden = control === viewer.parts.back ? !big : big;
  }
  if (win.desk && win.desk.focus === viewer.parts.description && big) {
    win.desk.setFocus(null);
  }
  viewer.parts.picture.place(big);
  if (win.desk) {
    win.desk.keepInside(win);
    win.desk.touch();
  }
}

// Reads the snapshots kept and fills the window: the open city's album if it has any (the game
// goes to the album of the city: GoToAlbumForCurrentCity 0x0042ced2), else the first.
async function fillViewer() {
  viewer.shots = await allSnapshots();
  const albums = albumNames(viewer.shots);
  const own = state.city ? albumOf(cityRecordFigures().name) : '';
  const album = albums.includes(viewer.album)
    ? viewer.album
    : albums.includes(own)
      ? own
      : albums[0] || '';
  viewer.album = '';
  chooseAlbum(album);
}

// Opens the window, or brings it to the front where it is open already.  Returns it, or null where
// there is no desk.
function openSnapshots() {
  const desk = ui.desk;
  if (!desk) {
    return null;
  }
  const before = desk.find('snapshots');
  if (before) {
    desk.open(before, before.x, before.y);
    return before;
  }
  const win = new GameWindow({
    name: 'snapshots',
    w: VIEWER_AT.w,
    h: VIEWER_AT.h,
    title: shotText(SNAPSHOT_TEXT.view),
    modal: true,
    strip: false,
    // no X: the game's Back lies where an X would (0x0042affa makes none)
    shuts: false,
    tick: true,
    tickAt: VIEWER_AT.ok,
    // its place is kept for the next time, as the game keeps it (save_window_settings_to_prefs)
    close: () => {
      keepWords();
      if (!viewer.big) {
        setSetting('snapshotAt', [Math.max(0, win.x), Math.max(0, win.y)]);
      }
      viewer.win = viewer.parts = null;
      viewer.big = false;
      viewer.pictures.clear();
    },
  });
  const [lx, ly] = VIEWER_AT.albumsLabel;
  win.add(new Label(lx + 2, ly + 3, shotText(SNAPSHOT_TEXT.albums)), 'albumsLabel');
  win.add(new Band(), 'band');
  const count = win.add(new Count(), 'count');
  const arrows = VIEWER_AT.arrows;
  const strip = (number, w, h) => ({ file: UI_FILE.sys, number, w, h });
  const previous = button(
    new StripButton(...VIEWER_AT.previous, strip(arrows.previous, arrows.w, arrows.h), () =>
      step(false),
    ),
    'previous',
    win,
  );
  const next = button(
    new StripButton(...VIEWER_AT.next, strip(arrows.next, arrows.w, arrows.h), () => step(true)),
    'next',
    win,
  );
  const [dx, dy, dw] = VIEWER_AT.delete;
  const remove = button(
    new PillButton(dx, dy, shotText(SNAPSHOT_TEXT.delete), () => deleteShown(), dw),
    'delete',
    win,
  );
  const small = VIEWER_AT.smallButtons;
  const zoomIn = button(
    new StripButton(...VIEWER_AT.zoomIn, strip(small.zoomIn, small.w, small.h), () => zoom(true)),
    'zoomIn',
    win,
  );
  zoomIn.tip = shotText(SNAPSHOT_TEXT.zoomIn);
  zoomIn.tipSide = 'above';
  const back = button(
    new StripButton(...VIEWER_AT.back, strip(small.back, small.w, small.h), () => zoom(false)),
    'back',
    win,
  );
  back.tip = shotText(SNAPSHOT_TEXT.back);
  back.tipSide = 'above';
  back.hidden = true;
  const [ix, iy, iw] = VIEWER_AT.info;
  const line = desk.paint.line('main9');
  const info = SNAPSHOT_TEXT.info.map((number, i) =>
    win.add(new Label(ix, iy + i * line, '', 'main9', COLOUR.text, iw), 'info' + (i + 1)),
  );
  win.add(new Outline(), 'outline');
  const [ox, oy, ow, oh] = VIEWER_AT.description;
  const description = win.add(
    new WordsBox(ox + 1, oy + 1, ow - 2, oh - 2, '', () => {
      viewer.changedWords = true;
    }),
    'description',
  );
  description.most = VIEWER_AT.descriptionMost;
  const albums = win.add(
    new ListBox(...VIEWER_AT.albums, [], -1, (index) => {
      const name = albums.rows[index];
      if (name !== undefined && name !== viewer.album) {
        playSound(SNAPSHOT_SOUND.button);
        chooseAlbum(name);
      }
    }),
    'albums',
  );
  const exported = win.add(
    new PillButton(...VIEWER_AT.export, 'Export...', () => exportShown()),
    'export',
  );
  // the viewfinder lies over everything else, as the game makes it last
  const picture = win.add(new SnapshotPicture(), 'picture');
  viewer.win = win;
  viewer.big = false;
  viewer.parts = {
    count,
    previous,
    next,
    delete: remove,
    zoomIn,
    back,
    info,
    description,
    albums,
    export: exported,
    picture,
  };
  // the tick and the X stay on top
  win.controls = win.controls.filter((c) => c !== win.tick && c !== win.closeBox);
  if (win.tick) {
    win.controls.push(win.tick);
  }
  if (win.closeBox) {
    win.controls.push(win.closeBox);
  }
  const at = settings.snapshotAt || viewerOpensAt(desk.w, desk.h);
  desk.open(win, at[0], at[1]);
  viewer.ready = fillViewer();
  return win;
}

// What the window shows, for the tests: the album, the place in it, the snapshots of it and
// whether the picture is at its own size.
export function snapshotsNow() {
  return {
    album: viewer.album,
    at: viewer.at,
    shots: albumNow().map((shot) => ({ ...shot })),
    albums: albumNames(viewer.shots),
    big: viewer.big,
    pictureReady: !!(current() && viewer.pictures.get(current().id)),
  };
}

// Waits for the window to be filled, for the tests.
export const snapshotsReady = () => viewer.ready || Promise.resolve();

// Has the toolbar's View Snapshots button open the window, and its Take Snapshot list put the
// frame up at the size picked.  A snapshot taken is the one the album opens on next.
export function wireSnapshots() {
  onCommand(SNAPSHOT_COMMAND, SNAPSHOT_VIEW, () => openSnapshots());
  for (const size of SNAPSHOT_SIZES) {
    onCommand(SNAPSHOT_COMMAND, size, () => openTaker(size));
  }
  whenSnapshotKept((shot) => {
    viewer.lastShown.set(shot.album, shot.id);
  });
}
