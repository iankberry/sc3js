// The building files from elsewhere on the computer that the Building List Editor's Open Other
// File brings in, kept in the browser itself.  The game's editor browses any folder of the
// computer and its renderer draws the file into BAT.DAT at once, so the game never reads the
// file again; the port draws the buildings on the list from their files each time the game is
// read (app/building-list.js), and a page cannot open a file of the computer again by its path,
// so it keeps the bytes of each file it is given, by the file's name, in a small database of its
// own, apart from the cities' (app/city-library.js) and the snapshots' (app/snapshot-store.js).
// One table, 'files': the bytes of a file (an ArrayBuffer) under its name ("Tower.bld").
// Everything here fails quietly where the browser keeps no databases: the files are then the
// page's until it is shut (app/building-list.js keeps them for that long in any case).

const BUILDING_STORE = 'sc3k-building-files';

let buildingStoreOpening = null;

// Opens the database, making its table the first time.
function openBuildingStore() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('this browser keeps no databases for the page'));
      return;
    }
    const opening = indexedDB.open(BUILDING_STORE, 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('files');
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
    opening.onblocked = () => reject(new Error('the database is held by another page'));
  });
}

// Runs `work(files)` in one step and gives back what it returned once the step is safely
// written.
async function inBuildingStore(mode, work) {
  buildingStoreOpening ||= openBuildingStore();
  let db;
  try {
    db = await buildingStoreOpening;
  } catch (error) {
    buildingStoreOpening = null;
    throw error;
  }
  return new Promise((resolve, reject) => {
    const step = db.transaction(['files'], mode);
    const answer = work(step.objectStore('files'));
    step.oncomplete = () => resolve(answer && 'result' in answer ? answer.result : answer);
    step.onerror = () => reject(step.error);
    step.onabort = () => reject(step.error || new Error('the step was given up'));
  });
}

// The names of the files kept, or none where nothing can be kept.
export async function storedBuildingNames() {
  try {
    return (await inBuildingStore('readonly', (files) => files.getAllKeys())).map(String);
  } catch {
    return [];
  }
}

// The bytes of a file kept, as an ArrayBuffer, or null.
export async function storedBuildingBytes(name) {
  try {
    return (await inBuildingStore('readonly', (files) => files.get(name))) || null;
  } catch {
    return null;
  }
}

// Keeps a file's bytes under its name, over any of that name.  Returns whether they are kept.
export async function storeBuildingBytes(name, bytes) {
  try {
    await inBuildingStore('readwrite', (files) => files.put(bytes, name));
    return true;
  } catch (error) {
    console.warn('The building file cannot be kept in this browser:', error);
    return false;
  }
}

// Forgets every file kept whose name is not in `keep`.
export async function forgetStoredBuildings(keep) {
  const names = await storedBuildingNames();
  const gone = names.filter((name) => !keep.has(name));
  if (!gone.length) {
    return;
  }
  try {
    await inBuildingStore('readwrite', (files) => {
      for (const name of gone) {
        files.delete(name);
      }
      return null;
    });
  } catch (error) {
    console.warn('The building files kept could not be forgotten:', error);
  }
}
