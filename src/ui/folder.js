// The game folder: choosing it, remembering it from one visit to the next, and changing it.
//
// A page is never told where a chosen folder is, so there is no path to write down.  What can be
// kept depends on the browser:
//
//  - Chrome and Edge hand over a handle to the folder (showDirectoryPicker).  The handle goes into
//    the page's own store in the browser (IndexedDB) and comes out again after a reload.  The right
//    to read through it is the browser's to keep.  It lasts while the browser stays open, so a
//    reload opens the folder by itself; once the browser has been closed it has lapsed, and one
//    click on "Open the folder again" and the browser's "Allow" bring it back.  (Chrome can offer
//    "Allow on every visit" there, after which it does not lapse; Chromium 158 does not offer it to
//    a page opened as a file.)
//  - Firefox and Safari hand over the files and nothing else (<input webkitdirectory>), and a
//    file cannot be read again after a reload.  There the page can keep a copy of the files it
//    reads in the same store, if the box on the start screen is ticked.
//
// Nothing here runs when the page is served next to the game's files (serve.py): then there is
// no folder to choose.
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
} from '../app/folder-store.js';
import { COPY_HOLDS, readByPages } from '../app/game-files.js';
import { installerEntries, picksFileHandles } from '../app/installer.js';
import { state } from '../app/state.js';
import { leaveOk } from './controls.js';
import { describe, loadEntries } from './loading.js';
import { $ } from './state.js';

// the remembered folder that is waiting for a click before the browser lets it be read again
let waiting = null;

// the files last chosen where the browser hands over files, so that ticking the box afterwards
// can still keep them
let chosen = null;

// A folder's name as the page shows it.
const quoted = (name) => '“' + name + '”';

// ----- the start screen -----

// Shows the start screen, with a line of news if there is any.  It is the first thing the page
// shows, what it goes back to when a folder cannot be read, and, laid over the open city, where
// "Change folder" leads.
function showStart(note = '') {
  $('loading').style.display = 'none';
  $('bar').style.display = 'none';
  const open = !!state.city;
  $('start').style.display = 'flex';
  $('start').classList.toggle('over', open);
  $('startnote').textContent = note;
  $('startnote').hidden = !note;
  const using = open && state.folder;
  $('using').hidden = !using;
  if (using) {
    const what = /\.exe$/i.test(state.folder.name) ? 'installer ' : 'folder ';
    $('using').textContent =
      state.folder.kept === 'copy'
        ? 'The game is read from the copy of the ' +
          what +
          quoted(state.folder.name) +
          ' kept in this browser.'
        : 'The game is read from the ' + what + quoted(state.folder.name) + '.';
  }
  // a remembered folder the browser wants a click for comes first, and choosing another second
  $('reopen').hidden = !waiting;
  if (waiting) {
    $('reopen').textContent =
      'Open the ' +
      (isInstaller(waiting.handle) ? 'installer ' : 'folder ') +
      quoted(waiting.name) +
      ' again';
  }
  $('choose').classList.toggle('big', !waiting);
  $('choosetext').textContent =
    waiting || open ? 'Choose another folder' : 'Choose the game folder';
  if (picksHandles()) {
    $('pickhelp').innerHTML =
      'Pick the <b>game</b> folder (the one that contains <b>Apps</b> and <b>Cities</b>). The ' +
      'browser will ask whether this page may view its files, and the page will open the same ' +
      'folder the next time.';
  }
  $('keeprow').hidden = picksHandles();
  $('back').hidden = !open;
}

// Puts the start screen away and the open city's bar back.
function backToCity() {
  $('start').style.display = 'none';
  $('bar').style.display = 'flex';
}

// Shows the loading screen with a line of text.
function showLoading(text) {
  $('start').style.display = 'none';
  $('bar').style.display = 'none';
  $('loading').style.display = 'flex';
  $('loadmsg').textContent = text;
}

// ----- reading the game -----

// Reads the game from a list of { path, read() } and opens a city, or goes back to the start
// screen saying why not.  `beforeOpen`, if given, runs once the files are read, while the loading
// screen is still up.  Returns whether the game was loaded.
async function loadGame(entries, beforeOpen) {
  try {
    if (await loadEntries(entries, beforeOpen)) {
      return true;
    }
    showStart(
      'That folder does not contain the game data. Choose the folder that holds “Apps” and “Cities”.',
    );
  } catch (error) {
    console.error(error);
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
  state.folder = { name: handle.name, kept: 'handle' };
  try {
    await inStore('files', 'readwrite', (files) => files.clear());
    await remember({ name: handle.name, handle });
  } catch (error) {
    console.warn(error);
    state.folder.kept = null;
    describe('This browser would not remember the folder');
  }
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
  if (leaveOk()) {
    await openFolder(handle);
  }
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
// `beforeOpen` is handed on to loadGame.  Returns { name, entries } when the game is loaded, or
// null having said why not.
async function openInstaller(files, beforeOpen) {
  if (!files.length) {
    return null;
  }
  showLoading('Opening the installer');
  let entries;
  try {
    entries = await installerEntries(files, (text) => {
      $('loadmsg').textContent = text;
    });
  } catch (error) {
    // the reason is the player's to read: most often a file that is not the installer
    console.warn(error);
    showStart('The installer could not be read. ' + error.message);
    return null;
  }
  const name = files.find((file) => /\.exe$/i.test(file.name)).name;
  if (!(await loadGame(entries, beforeOpen && ((tell) => beforeOpen(entries, name, tell))))) {
    return null;
  }
  waiting = null;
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
  state.folder = { name: opened.name, kept: 'handle' };
  try {
    await inStore('files', 'readwrite', (table) => table.clear());
    await remember({
      name: opened.name,
      handle: exe,
      parts: handles.filter((handle) => handle !== exe),
    });
  } catch (error) {
    console.warn(error);
    state.folder.kept = null;
    describe('This browser would not remember the installer');
  }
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
  if (leaveOk()) {
    await openInstallerHandles(handles);
  }
}

// Reads the game out of an installer's files chosen through <input type=file> (Firefox, Safari),
// and keeps a copy of what was read if the box is ticked.
async function useInstaller(files) {
  if (!files.length || !leaveOk()) {
    return;
  }
  let kept = null;
  const keep = $('keep').checked
    ? async (entries, name, tell) => {
        kept = await keepCopy(entries, name, tell);
      }
    : null;
  const opened = await openInstaller(files, keep);
  if (opened) {
    await afterChosen(opened.entries, opened.name, keep, kept);
  }
}

// ----- where the browser hands over files only -----

// Reads the game from the files of a folder chosen through <input webkitdirectory>, and keeps a
// copy of them if the box is ticked.
async function useFiles(files) {
  if (!files.length || !leaveOk()) {
    return;
  }
  const entries = files.map((file) => ({
    path: (file.webkitRelativePath || file.name).replace(/\\/g, '/'),
    read: () => file.arrayBuffer(),
    file,
  }));
  const name = entries[0].path.split('/')[0];
  let kept = null;
  const keep = $('keep').checked
    ? async (tell) => {
        kept = await keepCopy(entries, name, tell);
      }
    : null;
  if (!(await loadGame(entries, keep))) {
    return;
  }
  await afterChosen(entries, name, keep, kept);
}

// Once the game is read from files the browser handed over: says whether a copy was kept, or
// forgets any copy of an earlier folder.
async function afterChosen(entries, name, keep, kept) {
  chosen = { name, entries };
  state.folder = { name, kept: kept ? 'copy' : null };
  if (keep && !kept) {
    $('keep').checked = false;
    describe('This browser would not keep a copy of the game’s files');
  }
  if (!keep) {
    // nothing of an earlier folder is left behind to be opened next time
    try {
      await forget();
    } catch (error) {
      console.warn(error);
    }
  }
}

// Copies the files the pages read (the game's data, its sound, the cities and what the game's own
// interface is drawn from, so that the copy serves the game page too) into the store and remembers
// them as the folder to open next time.  `tell` is given a line of progress.  Returns whether the
// copy was kept.
function keepCopy(entries, name, tell) {
  return storeCopy(
    entries.filter((entry) => readByPages(entry.path)),
    name,
    tell,
    COPY_HOLDS,
  );
}

// Reads the game from the copy kept in the store.
async function openCopy(saved) {
  showLoading('Reading game data');
  const entries = await copyEntries(saved);
  if (!entries || !(await loadGame(entries))) {
    showStart('The copy of the game’s files kept in this browser is gone. Choose the folder.');
    return;
  }
  state.folder = { name: saved.name, kept: 'copy' };
  $('keep').checked = true;
}

// The box "Keep a copy" was ticked or cleared: clearing throws the copy away at once; ticking keeps
// the files chosen in this visit, or waits for the next folder chosen if there are none.
async function keepChanged() {
  const box = $('keep');
  if (!box.checked) {
    try {
      await forget();
    } catch (error) {
      console.warn(error);
    }
    if (state.folder) {
      state.folder.kept = null;
    }
    showStart(state.city ? 'The copy kept in this browser has been thrown away.' : '');
    return;
  }
  if (!chosen || !state.city) {
    return;
  }
  box.disabled = true;
  const kept = await keepCopy(chosen.entries, chosen.name, (text) => showStart(text));
  box.disabled = false;
  box.checked = kept;
  state.folder.kept = kept ? 'copy' : null;
  showStart(
    kept
      ? 'A copy is kept. The page will open without asking for the folder.'
      : 'This browser would not keep a copy of the game’s files.',
  );
}

// ----- the page's side -----

// Connects the start screen's buttons and the bar's "Change folder".
export function wireFolder() {
  const input = $('folder');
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
  const installer = $('installer');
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
  $('reopen').onclick = reopenWaiting;
  // the box says whether a copy is kept, whatever the browser remembers of the form from before
  $('keep').checked = false;
  $('keep').onchange = keepChanged;
  $('back').onclick = backToCity;
  $('changefolder').onclick = (event) => {
    event.target.blur();
    showStart();
  };
  showStart();
}

// Opens the folder remembered from an earlier visit, if there is one: at once where the browser
// still lets it be read (or the page kept a copy), after a click on the start screen where the
// browser wants to be asked again.
export async function reopenFolder() {
  const saved = await remembered();
  if (!saved) {
    return;
  }
  if (!saved.handle) {
    await openCopy(saved);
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
