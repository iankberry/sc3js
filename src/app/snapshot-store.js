// The snapshots kept in the browser itself, where the game writes them into a folder of its own
// (Albums\<city>\ beside the game, a picture and two small files each: SC3U.exe's "Albums\",
// ".bmp", ".info", ".txt").  A page cannot write into a folder, so the game page keeps them in a
// small database of its own, apart from the cities' (app/city-library.js), with two tables:
// 'shots' what the View Snapshots window lists and shows of each (no picture, so the list is read
// quickly), 'pictures' the picture itself, a PNG, under the same number.
// game/snapshots/snapshot-window.js says how the page uses it; docs/ui/SNAPSHOTS-NOTES.md why.
//
//   a snapshot   { id, album, number, takenAt, w, h, info, description }
//     album        the album it is in: its city's name (game/snapshots/snapshot-layout.js, albumOf)
//     number       its number in the album, from 1, as the game numbers its files
//     takenAt      when it was taken, in thousandths of a second since 1970
//     w, h         the picture's size in pixels
//     info         { name, mayor, date, population, funds }: the city as it was, in words
//     description  the words the player wrote under it ('' for none)

const SNAPSHOT_STORE = 'sc3k-snapshots';

let snapshotStoreOpening = null;

// Opens the database, making its two tables the first time.
function openSnapshotStore() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('this browser keeps no databases for the page'));
      return;
    }
    const opening = indexedDB.open(SNAPSHOT_STORE, 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('shots', { keyPath: 'id', autoIncrement: true });
      opening.result.createObjectStore('pictures');
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
    opening.onblocked = () => reject(new Error('the database is held by another page'));
  });
}

// Runs `work(tables)` in one step over both tables and gives back what it returned once the step
// is safely written.  `tables` is { shots, pictures }.
async function inSnapshotStore(mode, work) {
  snapshotStoreOpening ||= openSnapshotStore();
  let db;
  try {
    db = await snapshotStoreOpening;
  } catch (error) {
    // tried again next time: a private window may open later in a way that keeps things
    snapshotStoreOpening = null;
    throw error;
  }
  return new Promise((resolve, reject) => {
    const step = db.transaction(['shots', 'pictures'], mode);
    const answer = work({
      shots: step.objectStore('shots'),
      pictures: step.objectStore('pictures'),
    });
    step.oncomplete = () => resolve(answer && 'result' in answer ? answer.result : answer);
    step.onerror = () => reject(step.error);
    step.onabort = () => reject(step.error || new Error('the step was given up'));
  });
}

// Every snapshot kept, without its picture, in no set order.  None where the browser keeps no
// databases for the page (some private windows).
export async function allSnapshots() {
  try {
    return await inSnapshotStore('readonly', ({ shots }) => shots.getAll());
  } catch (error) {
    console.warn('The snapshots cannot be read in this browser:', error);
    return [];
  }
}

// The picture of a snapshot, as a Blob (a PNG), or null where it is gone.
export async function snapshotPicture(id) {
  const picture = await inSnapshotStore('readonly', ({ pictures }) => pictures.get(id));
  return picture instanceof Blob
    ? picture
    : picture
      ? new Blob([picture], { type: 'image/png' })
      : null;
}

// Keeps a new snapshot with its picture, in one step.  Returns it as kept, with its number.
export async function putSnapshot(shot, picture) {
  const record = { ...shot };
  delete record.id;
  const id = await inSnapshotStore('readwrite', ({ shots, pictures }) => {
    const request = shots.put(record);
    request.onsuccess = () => pictures.put(picture, request.result);
    return request;
  });
  return { ...record, id };
}

// Writes a snapshot's record again (its description), leaving its picture alone.
export const updateSnapshot = (shot) =>
  inSnapshotStore('readwrite', ({ shots }) => {
    shots.put({ ...shot });
    return null;
  });

// Takes a snapshot and its picture out.
export const deleteSnapshot = (id) =>
  inSnapshotStore('readwrite', ({ shots, pictures }) => {
    shots.delete(id);
    pictures.delete(id);
    return null;
  });
