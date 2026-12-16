// The game page's own side of the game folder: its plain start and loading screens (for choosing
// the folder; the game's own opening screens take over as soon as their pictures are read:
// opening.js), choosing the folder, opening the one remembered, and reading from it what the page
// needs: what the game's interface is drawn from, then the game's data, as the viewer reads it.
// Opening and closing a city are here too.  The remembered folder is the viewer's too (app/folder-store.js),
// so it is chosen once; ui/folder.js says what a browser lets a page keep.
import { playSound, soundCity, soundFolder } from '../../app/audio.js';
import {
  askToRead,
  copyEntries,
  forget,
  inStore,
  listFolder,
  mayRead,
  picksHandles,
  remember,
  remembered,
  storeCopy,
} from '../../app/folder-store.js';
import { COPY_HOLDS, readByPages } from '../../app/game-files.js';
import { installerEntries, picksFileHandles } from '../../app/installer.js';
import { readInLanguage } from '../../app/language.js';
import {
  dataFiles,
  loadCity,
  readGame,
  servedFiles,
  showFromStart,
  startCity,
} from '../../app/loading.js';
import { CITY_RE, cache, state } from '../../app/state.js';
import { setClockSpeed } from '../../app/clock.js';
import { UiArt } from '../../gameui/art.js';
import { Paint } from '../../gameui/paint.js';
import { SOUND } from '../../sound/one-shots.js';
import { el } from '../elements.js';
import { hideFrame, showFrame } from '../frame/frame.js';
import { cityKept, library, listLibrary } from './library.js';
import { forgetRecords } from './load-window.js';
import { canOpen, closeOpening, openingNote, showMenu, showTitle } from '../start/opening.js';
import { closeQuery } from '../frame/query-window.js';
import { startDesk, ui } from '../screen.js';
import { offerZoneTags, zonesOnForCity } from '../frame/zone-tags-kept.js';

// the remembered folder that is waiting for a click before the browser lets it be read again
let waiting = null;

// whether the game was read from a copy kept in the browser before the page read all it reads now
let short = false;

// What was read of the game, for the Information page: how many files of each kind, and which
// the interface needs and did not find.
export const filesRead = { data: 0, ui: 0, cities: 0, missing: [], served: false };

const quoted = (name) => '“' + name + '”';

// What a click in the game's windows sounds like, by what the kit says was clicked (the desk's
// `heard`).  The numbers are the game's interface sounds (12 UiButtonClick, 146
// UiButtonClickSmall, 13 UiCheckboxClick, 56 CloseWindow in AUDIO.INI).  Where a window's own
// code was read, its controls say which (docs/sound/WINDOW-SOUNDS-NOTES.md); elsewhere the kind
// of control decides, an estimate.
const HEARD = {
  click: SOUND.buttonClick,
  small: SOUND.smallClick,
  tick: SOUND.tickBox,
  close: SOUND.closeWindow,
};

// ----- the screens -----

// Shows the start screen, with a line of news if there is any; over the open city it is where
// "Choose another folder" leads.
export function showStart(note = '') {
  el('loading').style.display = 'none';
  // over the open city, or over the game's menu
  const open = !!state.city || ui.opening;
  el('start').style.display = 'flex';
  el('start').classList.toggle('over', open);
  el('startnote').textContent = note;
  el('startnote').hidden = !note;
  el('reopen').hidden = !waiting;
  if (waiting) {
    el('reopen').textContent =
      'Open the ' +
      (isInstaller(waiting.handle) ? 'installer ' : 'folder ') +
      quoted(waiting.name) +
      ' again';
  }
  el('choose').classList.toggle('big', !waiting);
  el('choosetext').textContent = short
    ? 'Choose the game folder again'
    : waiting || open
      ? 'Choose another folder'
      : 'Choose the game folder';
  if (picksHandles()) {
    el('pickhelp').innerHTML =
      'Pick the <b>game</b> folder (the one that contains <b>Apps</b> and <b>Cities</b>). The ' +
      'browser will ask whether this page may view its files, and the page will open the same ' +
      'folder the next time.';
  }
  el('keeprow').hidden = picksHandles();
  el('back').hidden = !open;
  el('back').textContent = state.city ? 'Back to the city' : 'Back to the game';
  document.body.classList.add('starting');
}

function hideScreens() {
  el('start').style.display = 'none';
  el('loading').style.display = 'none';
  document.body.classList.remove('starting');
}

function showLoading(text) {
  el('start').style.display = 'none';
  el('loading').style.display = 'flex';
  el('loadmsg').textContent = text;
}

// ----- reading the game -----

// Opens one of the folder's cities and shows it from the start; the opening screens go away.
// `prepare(city)` is handed on to loadCity (app/loading.js).
export async function openCity(index, prepare = null) {
  const entry = state.cities[index];
  if (!entry) {
    return;
  }
  closeQuery();
  // the ticker's opening headlines go by what the file says it is (game/news/headlines.js)
  state.openedNew = false;
  await loadCity(entry, prepare);
  // a city of the browser's library goes by its own name (an autosave's row says when it was
  // written as well)
  if (entry.library) {
    state.name = entry.library.name;
  }
  state.cityIndex = index;
  state.unsaved = false;
  cityKept();
  state.preview = null;
  setClockSpeed(0);
  showFromStart();
  if (ui.opening) {
    closeOpening();
  }
  showFrame();
  soundCity();
  // beyond the game: a city with clean industry or farm zones turns them on; a city back from the
  // game without them is offered them back
  zonesOnForCity();
  offerZoneTags();
}

// Opens a city made by the page (the New City Options window's) under its name, with the clock
// stopped; the opening screens go away.  The frame is not put up: the Terrain Edit screen comes
// first (terrain-edit.js).
export function openMadeCity(city, name) {
  closeQuery();
  // the ticker welcomes a new city (game/news/headlines.js)
  state.openedNew = true;
  startCity(city, name);
  state.cityIndex = -1;
  // a city never saved has changes to lose
  state.unsaved = true;
  cityKept();
  state.preview = null;
  setClockSpeed(0);
  if (ui.opening) {
    closeOpening();
  }
}

// Closes the open city: nothing of it is drawn, run or heard any more.
export function closeCity() {
  closeQuery();
  hideFrame();
  state.speed = 0;
  state.city = null;
  state.sim = null;
  state.motion = null;
  state.editor = null;
  state.scene = null;
  state.scenes.clear();
  cache.scene = null;
  state.cityIndex = -1;
  state.unsaved = false;
  state.preview = null;
  state.query = null;
  state.dirty = true;
}

// The city the page's address asks for (?city=Farmsville), as its place in the list of cities, or
// -1: the page then goes straight into that city with no opening screens, for the tests and for
// whoever wants to.
function cityAsked() {
  const asked = new URLSearchParams(location.search).get('city');
  if (!asked) {
    return -1;
  }
  const name = asked.toLowerCase();
  return state.cities.findIndex(
    (city) => city.path.split('/').pop().replace(CITY_RE, '').toLowerCase() === name,
  );
}

// Reads the game from a list of { path, read() }: what the interface is drawn from first, so that
// the game's title picture shows while its data is read; then the main menu comes up.  Returns ''
// when the game is loaded, or the reason it is not.
async function loadFiles(files) {
  const want = dataFiles(files);
  if (!want.length) {
    return 'That folder does not contain the game data. Choose the folder that holds “Apps” and “Cities”.';
  }
  const pictures = files.filter((file) => UiArt.wants(file.path) && readInLanguage(file.path));
  const all = want.length + pictures.length;
  const reading = (n) => 'Reading game data ' + n + ' / ' + all;
  showLoading('Reading game data');
  // the game's sound is found first, so that its loop plays while the rest is read
  await soundFolder(files);
  const art = new UiArt();
  let n = 0;
  for (const file of pictures) {
    el('loadmsg').textContent = reading(++n);
    art.addFile(file.path, new Uint8Array(await file.read()));
  }
  filesRead.ui = art.files;
  filesRead.missing = art.missing;
  if (!art.ready) {
    return (
      'The game’s data is there, but not what its windows are drawn from: ' +
      art.missing.join(', ') +
      ' not found.'
    );
  }
  // a city open from another folder is closed before its desk goes
  if (state.city) {
    closeCity();
  }
  forgetRecords();
  startDesk(new Paint(art));
  ui.desk.heard = (what) => playSound(HEARD[what]);
  const titled = canOpen();
  if (titled) {
    hideScreens();
    showTitle();
  }
  await readGame(files, want, (count) => {
    el('loadmsg').textContent = reading(n + count);
    if (titled) {
      openingNote(reading(n + count));
    }
  });
  filesRead.data = want.length;
  filesRead.cities = state.cities.length;
  // the cities kept in the browser, listed after the folder's (game/files/library.js)
  await listLibrary();
  if (!state.cities.length) {
    if (titled) {
      closeOpening();
    }
    return 'That folder has the game’s data but no cities (the “Cities” folder).';
  }
  const asked = cityAsked();
  if (asked >= 0 || !titled) {
    // straight into a city: the one asked for, or the starter town the viewer opens where the
    // folder's copy has no opening screens
    const starter = state.cities.findIndex((city) => /farmsville/i.test(city.path));
    await openCity(asked >= 0 ? asked : Math.max(0, starter));
    hideScreens();
    return '';
  }
  openingNote();
  showMenu();
  // the newest autosave, where nothing was saved after it (file-commands.js asks)
  if (library.offer) {
    library.offer();
  }
  return '';
}

// Reads the game, going back to the start screen with the reason when it cannot be read.
// Returns whether it was loaded.
async function loadGame(files) {
  try {
    const why = await loadFiles(files);
    if (!why) {
      return true;
    }
    showStart(why);
  } catch (error) {
    console.error(error);
    // the title picture may be up already: nothing can follow it
    if (ui.opening) {
      closeOpening();
    }
    showStart('The game data could not be read: ' + error.message);
  }
  return false;
}

// Whether a remembered handle is an installer's .exe rather than a folder.
const isInstaller = (handle) => handle.kind === 'file';

// Reads the game through a folder's handle and, if it is the game, remembers the handle.  An
// installer's handle (with its .bin files' as `parts`) is read as an installer.
async function openFolder(handle, parts = []) {
  if (isInstaller(handle)) {
    await openInstallerHandles([handle, ...parts]);
    return;
  }
  showLoading('Looking through the folder ' + quoted(handle.name));
  const found = [];
  try {
    await listFolder(handle, handle.name, found);
  } catch (error) {
    console.warn(error);
    showStart(
      error instanceof RangeError
        ? 'The folder ' + quoted(handle.name) + ' holds far more files than the game has.'
        : 'The folder ' +
            quoted(handle.name) +
            ' could not be read. It may have been moved or renamed; choose it again.',
    );
    return;
  }
  if (!(await loadGame(found))) {
    return;
  }
  waiting = null;
  // the folder is said to be in use once it is remembered (or could not be), not before: a
  // reload straight after would otherwise find nothing kept
  let kept = 'handle';
  try {
    await inStore('files', 'readwrite', (files) => files.clear());
    await remember({ name: handle.name, handle });
  } catch (error) {
    console.warn(error);
    kept = null;
  }
  state.folder = { name: handle.name, kept };
}

// Asks for the folder with the browser's folder window (Chrome, Edge).
async function pickFolder() {
  let handle;
  try {
    handle = await window.showDirectoryPicker({ id: 'sc3k-game', mode: 'read' });
  } catch (error) {
    // AbortError: the window was closed without a folder being chosen
    if (error.name !== 'AbortError') {
      console.error(error);
      showStart('The browser would not open that folder: ' + error.message);
    }
    return;
  }
  await openFolder(handle);
}

// Asks the browser, straight from a click, to let the remembered folder (or installer) be read
// again.
async function reopenWaiting() {
  const { handle, name, parts = [] } = waiting;
  let allowed = await askToRead(handle);
  for (const part of parts) {
    allowed = allowed && (await askToRead(part));
  }
  if (allowed) {
    await openFolder(handle, parts);
  } else {
    showStart(
      'The browser did not let the ' +
        (isInstaller(handle) ? 'installer ' : 'folder ') +
        quoted(name) +
        ' be read. Try again, or choose it.',
    );
  }
}

// ----- the installer -----

// Reads the game out of an installer's chosen files (its .exe, and its .bin files if it has any).
// Returns the installer's name when the game is loaded, or null having said why not.
async function openInstaller(files) {
  if (!files.length) {
    return null;
  }
  showLoading('Opening the installer');
  let entries;
  try {
    entries = await installerEntries(files, (text) => {
      el('loadmsg').textContent = text;
    });
  } catch (error) {
    // the reason is the player's to read: most often a file that is not the installer
    console.warn(error);
    showStart('The installer could not be read. ' + error.message);
    return null;
  }
  const name = files.find((file) => /\.exe$/i.test(file.name)).name;
  if (!(await loadGame(entries))) {
    return null;
  }
  waiting = null;
  short = false;
  return { name, entries };
}

// Reads the game out of an installer through its handles (Chrome, Edge) and remembers them, as a
// folder's handle is.
async function openInstallerHandles(handles) {
  let files;
  try {
    files = await Promise.all(handles.map((handle) => handle.getFile()));
  } catch (error) {
    console.warn(error);
    showStart(
      'The installer ' +
        quoted(handles[0].name) +
        ' could not be read. It may have been moved or renamed; choose it again.',
    );
    return;
  }
  const opened = await openInstaller(files);
  if (!opened) {
    return;
  }
  const exe = handles.find((handle) => /\.exe$/i.test(handle.name));
  let kept = 'handle';
  try {
    await inStore('files', 'readwrite', (table) => table.clear());
    await remember({
      name: opened.name,
      handle: exe,
      parts: handles.filter((handle) => handle !== exe),
    });
  } catch (error) {
    console.warn(error);
    kept = null;
  }
  state.folder = { name: opened.name, kept };
}

// Asks for the installer with the browser's file window (Chrome, Edge), which hands over handles.
async function pickInstaller() {
  let handles;
  try {
    handles = await window.showOpenFilePicker({
      id: 'sc3k-installer',
      multiple: true,
      types: [
        {
          description: 'The game’s installer',
          accept: { 'application/octet-stream': ['.exe', '.bin'] },
        },
      ],
    });
  } catch (error) {
    if (error.name !== 'AbortError') {
      console.error(error);
      showStart('The browser would not open that file: ' + error.message);
    }
    return;
  }
  await openInstallerHandles(handles);
}

// Reads the game out of an installer's files chosen through <input type=file> (Firefox, Safari),
// and keeps a copy of what was read if the box is ticked.
async function useInstaller(files) {
  const opened = await openInstaller(files);
  if (opened) {
    await keepOrForget(opened.entries, opened.name);
  }
}

// Reads the game from the files of a folder chosen through <input webkitdirectory> (Firefox,
// Safari), and keeps a copy of them if the box is ticked.
async function useFiles(files) {
  if (!files.length) {
    return;
  }
  const entries = files.map((file) => ({
    path: (file.webkitRelativePath || file.name).replace(/\\/g, '/'),
    read: () => file.arrayBuffer(),
    file,
  }));
  const name = entries[0].path.split('/')[0];
  if (!(await loadGame(entries))) {
    return;
  }
  short = false;
  await keepOrForget(entries, name);
}

// Where the browser hands over files only: keeps a copy of the files the pages read if the box is
// ticked, or forgets any copy of an earlier folder.
async function keepOrForget(entries, name) {
  state.folder = { name, kept: null };
  try {
    if (el('keep').checked) {
      showLoading('Keeping a copy in this browser');
      const kept = await storeCopy(
        entries.filter((entry) => readByPages(entry.path)),
        name,
        (text) => {
          el('loadmsg').textContent = text;
        },
        COPY_HOLDS,
      );
      state.folder.kept = kept ? 'copy' : null;
      el('keep').checked = kept;
      hideScreens();
    } else {
      // nothing of an earlier folder is left behind to be opened next time
      await forget();
    }
  } catch (error) {
    console.warn(error);
    hideScreens();
  }
}

// Forgets the remembered folder and any copy of it; the open city stays.
export async function forgetFolder() {
  try {
    await forget();
  } catch (error) {
    console.warn(error);
  }
  waiting = null;
  if (state.folder) {
    state.folder.kept = null;
  }
  el('keep').checked = false;
}

// ----- the page's side -----

// Connects the start screen's buttons.
export function wireFolder() {
  const input = el('folder');
  // where the browser has a folder window of its own, that is used instead of the file input's
  input.onclick = (event) => {
    if (picksHandles()) {
      event.preventDefault();
      pickFolder();
    }
  };
  input.onchange = () => {
    // emptying the input empties its list, so the files are taken out first
    const files = [...input.files];
    input.value = '';
    useFiles(files);
  };
  const installer = el('installer');
  installer.onclick = (event) => {
    if (picksFileHandles()) {
      event.preventDefault();
      pickInstaller();
    }
  };
  installer.onchange = () => {
    const files = [...installer.files];
    installer.value = '';
    useInstaller(files);
  };
  el('reopen').onclick = reopenWaiting;
  el('keep').checked = false;
  el('back').onclick = hideScreens;
  showStart();
}

// Where the game comes from: the files served next to the page if there are any (serve.py),
// otherwise the folder remembered from an earlier visit (the viewer's too), otherwise the folder
// chosen on the start screen.
export async function findGame() {
  if (location.protocol.startsWith('http')) {
    try {
      const list = await servedFiles(['ui-files.json']);
      if (list && (await loadGame(list))) {
        filesRead.served = true;
        return;
      }
    } catch (error) {
      console.warn(error);
    }
  }
  const saved = await remembered();
  if (!saved) {
    return;
  }
  if (!saved.handle) {
    showLoading('Reading game data');
    const entries = await copyEntries(saved);
    if (!entries) {
      showStart('The copy of the game’s files kept in this browser is gone. Choose the folder.');
    } else if (await loadGame(entries)) {
      state.folder = { name: saved.name, kept: 'copy' };
      el('keep').checked = true;
      if ((saved.holds || 0) < COPY_HOLDS) {
        // a copy from before the page read all it reads now: the game runs, with our own words
        // where the game's are not in the copy, and the start screen says how to mend it
        short = true;
        showStart(
          'The copy of the game kept in this browser was made before this page read some of the ' +
            'game’s files, so some of the game’s own words are missing from its newer windows. ' +
            'Choose the game folder once more and the new copy will hold them.',
        );
      }
    } else if (!ui.desk) {
      // a copy the viewer made before it kept the interface's files
      showStart(
        'The copy of the game kept in this browser does not hold what the game’s windows are ' +
          'drawn from. Choose the game folder once more, and the new copy will.',
      );
    }
    return;
  }
  const parts = saved.parts || [];
  let allowed = await mayRead(saved.handle);
  for (const part of parts) {
    allowed = allowed && (await mayRead(part));
  }
  if (allowed) {
    await openFolder(saved.handle, parts);
  } else {
    waiting = saved;
    showStart();
  }
}
