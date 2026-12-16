// The page's store in the browser, where the game folder is remembered from one visit to the next,
// and looking through a folder.  Shared by every page, so the folder is chosen once; ui/folder.js
// says what can be kept in which browser, and has the viewer's start screen (game/files/folder.js
// has the game page's).

// the page's store in the browser: 'settings' holds the remembered folder under the key 'folder',
// 'files' the copy of the game's files, each under its path
const STORE_NAME = 'sc3k-viewer';

// a folder with more files than this is not the game folder (the whole game has about 3,500), and
// looking through it would only keep the page busy
const MOST_FILES = 30000;

// the store, once it has been opened
let storeOpening = null;

// Whether this browser hands over a folder that can be kept (Chrome, Edge) or only its files.
export const picksHandles = () => typeof window.showDirectoryPicker === 'function';

// Opens the store, making its two tables the first time.
function openStore() {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(STORE_NAME, 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('settings');
      opening.result.createObjectStore('files');
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
}

// Does one thing to one table of the store and gives back its answer once it is safely done.
// `work` is handed the table and returns the request it made.
export async function inStore(table, mode, work) {
  storeOpening ||= openStore();
  const store = await storeOpening;
  return new Promise((resolve, reject) => {
    const step = store.transaction(table, mode);
    const request = work(step.objectStore(table));
    step.oncomplete = () => resolve(request.result);
    step.onerror = () => reject(step.error);
    step.onabort = () => reject(step.error);
  });
}

// Whether the browser lets a remembered folder be read without asking (it may want to be asked
// again after the page was closed).
export async function mayRead(handle) {
  let permission = 'prompt';
  try {
    permission = await handle.queryPermission({ mode: 'read' });
  } catch (error) {
    console.warn(error);
  }
  return permission === 'granted';
}

// Asks the browser, straight from a click, to let a remembered folder be read again: whether it
// did.
export async function askToRead(handle) {
  let answer = 'denied';
  try {
    answer = await handle.requestPermission({ mode: 'read' });
  } catch (error) {
    console.error(error);
  }
  return answer === 'granted';
}

// The remembered folder: { name, handle } where the browser gives handles, { name, files, holds }
// for a copy kept in the store (`holds` is missing from a copy made before it was written down),
// or nothing.
export async function remembered() {
  try {
    return (await inStore('settings', 'readonly', (settings) => settings.get('folder'))) || null;
  } catch (error) {
    // a browser that keeps nothing for this page (a private window, storage switched off)
    console.warn('The game folder cannot be remembered here:', error);
    return null;
  }
}

// Writes down which folder to open next time.
export const remember = (record) =>
  inStore('settings', 'readwrite', (settings) => settings.put(record, 'folder'));

// Forgets the folder and throws away any copy of its files.
export async function forget() {
  await inStore('settings', 'readwrite', (settings) => settings.delete('folder'));
  await inStore('files', 'readwrite', (files) => files.clear());
}

// How many bytes the copy of the game's files kept in the store takes (0 where none is kept).
export async function copyBytes() {
  const files = await inStore('files', 'readonly', (table) => table.getAll());
  return files.reduce((sum, file) => sum + (file.size || file.byteLength || 0), 0);
}

// Lists every file in a folder and the folders inside it as { path, read() }, the path starting
// with the folder's own name, as the paths of files chosen through <input webkitdirectory> do.
export async function listFolder(folder, path, found) {
  for await (const [name, handle] of folder.entries()) {
    const inside = path + '/' + name;
    if (handle.kind === 'directory') {
      await listFolder(handle, inside, found);
    } else if (found.length >= MOST_FILES) {
      throw new RangeError('too many files');
    } else {
      found.push({ path: inside, read: async () => (await handle.getFile()).arrayBuffer() });
    }
  }
}

// Copies files of the game into the store and remembers them as the folder to open next time.
// `wanted` is the entries to keep, each { path, file }; `tell` is given a line of progress;
// `holds` says which set of the game's files the copy is (app/game-files.js, COPY_HOLDS).
// Returns whether the copy was kept.
export async function storeCopy(wanted, name, tell, holds) {
  try {
    await forget();
    let done = 0;
    for (const entry of wanted) {
      tell('Keeping a copy in this browser ' + ++done + ' / ' + wanted.length);
      await inStore('files', 'readwrite', (table) => table.put(entry.file, entry.path));
    }
    // written last, so that a copy cut short is never taken for a whole one
    await remember({ name, files: wanted.length, holds });
    return true;
  } catch (error) {
    console.warn('The copy of the game’s files could not be kept:', error);
    try {
      await forget();
    } catch {
      // nothing more to be done about it
    }
    return false;
  }
}

// The files of the copy kept in the store as { path, read() }, or null when the copy is not
// whole (`saved` is what remembered() gave).
export async function copyEntries(saved) {
  let paths = [];
  try {
    paths = await inStore('files', 'readonly', (files) => files.getAllKeys());
  } catch (error) {
    console.error(error);
  }
  if (paths.length !== saved.files) {
    return null;
  }
  return paths.map((path) => ({
    path,
    read: async () =>
      (await inStore('files', 'readonly', (files) => files.get(path))).arrayBuffer(),
  }));
}
