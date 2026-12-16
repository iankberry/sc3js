// The cities kept in the browser itself: the game page's library of saved cities and its
// autosaves (game/files/library.js says how the page uses it; docs/ui/CITY-LIBRARY-NOTES.md why).
// A small database of its own, apart from the remembered game folder's (app/folder-store.js), with
// two tables: 'cities' holds what the Load window lists of each city (no bytes, so the list is
// read quickly), 'files' its file's bytes under the same number and, under 'beyond-' and the
// number, what the page keeps of the city that the game's file has no place for (an object, or
// nothing: game/files/library.js says what goes in it).
//
//   a city      { id, name, ending, auto, savedAt, figures, size, from }
//     name      the name it is listed and saved under (the file's name without its ending)
//     ending    the file's ending ('sc3', or the ending of a file brought in from elsewhere)
//     auto      an autosave (game/files/library-layout.js keeps so many and writes over the oldest)
//     savedAt   when it was written, in thousandths of a second since 1970
//     figures   { population, funds, day, year, mayor, name } as the file's record has them
//     size      the file's size in bytes
//     from      an autosave's: the number of the saved city it was autosaved from, or null

const LIBRARY_NAME = 'sc3k-cities';

let libraryOpening = null;

// Opens the database, making its two tables the first time.
function openLibrary() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('this browser keeps no databases for the page'));
      return;
    }
    const opening = indexedDB.open(LIBRARY_NAME, 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('cities', { keyPath: 'id', autoIncrement: true });
      opening.result.createObjectStore('files');
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
    opening.onblocked = () => reject(new Error('the database is held by another page'));
  });
}

// Runs `work(tables)` in one step over both tables and gives back what it returned once the step
// is safely written.  `tables` is { cities, files }.
async function inLibrary(mode, work) {
  libraryOpening ||= openLibrary();
  let db;
  try {
    db = await libraryOpening;
  } catch (error) {
    // tried again next time: a private window may open later in a way that keeps things
    libraryOpening = null;
    throw error;
  }
  return new Promise((resolve, reject) => {
    const step = db.transaction(['cities', 'files'], mode);
    const answer = work({ cities: step.objectStore('cities'), files: step.objectStore('files') });
    step.oncomplete = () => resolve(answer && 'result' in answer ? answer.result : answer);
    step.onerror = () => reject(step.error);
    step.onabort = () => reject(step.error || new Error('the step was given up'));
  });
}

// Whether the library can be used in this browser (it cannot in some private windows).
export async function libraryWorks() {
  try {
    await inLibrary('readonly', ({ cities }) => cities.count());
    return true;
  } catch (error) {
    console.warn('The cities cannot be kept in this browser:', error);
    return false;
  }
}

// Every city of the library, without its bytes, in no set order.
export const libraryCities = () => inLibrary('readonly', ({ cities }) => cities.getAll());

// The bytes of a city of the library, as an ArrayBuffer.  Throws where they are gone.
export async function libraryBytes(id) {
  const bytes = await inLibrary('readonly', ({ files }) => files.get(id));
  if (!bytes) {
    throw new Error('that city is no longer kept in this browser');
  }
  return bytes instanceof ArrayBuffer ? bytes : await new Blob([bytes]).arrayBuffer();
}

// The key of what is kept of a city beyond its file.
const beyondKey = (id) => 'beyond-' + id;

// What the library keeps of a city beyond its file (putLibraryCity's `beyond`), or null.
export async function libraryBeyond(id) {
  return (await inLibrary('readonly', ({ files }) => files.get(beyondKey(id)))) || null;
}

// Writes a city into the library with its bytes, in one step: a new one when `city.id` is
// missing, else over the one with that number.  `beyond` is what the page keeps of it that the
// file has no place for (an object the browser can store), or null for nothing.  Returns the city
// as written, with its number.
export async function putLibraryCity(city, bytes, beyond = null) {
  const record = { ...city };
  if (record.id === undefined || record.id === null) {
    delete record.id;
  }
  const copy = bytes.slice().buffer;
  record.size = copy.byteLength;
  const id = await inLibrary('readwrite', ({ cities, files }) => {
    const request = cities.put(record);
    request.onsuccess = () => {
      files.put(copy, request.result);
      if (beyond) {
        files.put(beyond, beyondKey(request.result));
      } else {
        files.delete(beyondKey(request.result));
      }
    };
    return request;
  });
  return { ...record, id };
}

// Takes a city out of the library.
export const deleteLibraryCity = (id) =>
  inLibrary('readwrite', ({ cities, files }) => {
    cities.delete(id);
    files.delete(id);
    files.delete(beyondKey(id));
    return null;
  });

// Asks the browser once to keep the library when it is short of room (and, in Safari, after a
// while unvisited).  Returns whether it says it will; a browser may say no without asking anyone.
let persistAsked = null;
export function keepLibrary() {
  if (!persistAsked) {
    persistAsked =
      typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist
        ? navigator.storage.persist().catch(() => false)
        : Promise.resolve(false);
  }
  return persistAsked;
}
