// The Building List of Customize Your City as the Building List Editor leaves it, kept in the
// browser.  The game keeps its list in one file of its own folder (Apps/BARender/BAT.DAT), which
// the editor's tick writes again; a page may not write the game's files, so what the editor
// changes is kept here instead: the numbers of BAT.DAT's buildings taken off the list, and the
// .bld files put on it: of the game's Buildings folder, or from elsewhere on the computer
// through the editor's Open Other File (ours), whose bytes the browser keeps
// (app/building-store.js).  Every city and both pages see the same list, as every city of the
// game sees BAT.DAT.  The buildings put on it are read again from their files each time the game
// is read (assets/made-buildings.js makes their pictures).
import { parseBld } from '../formats/bld.js';
import {
  forgetStoredBuildings,
  storeBuildingBytes,
  storedBuildingBytes,
  storedBuildingNames,
} from './building-store.js';

const LIST_KEY = 'sc3k-building-list';

// The game folder's own Buildings folder, where the editor looks first (SIMUI.DLL 0x10029cfb: the
// folder above the game's program, and "Buildings").
export const BUILDINGS_FOLDER = /(?:^|\/)buildings\/[^/]+\.bld$/i;

// The folder of ours the files from elsewhere are listed in (the editor's Look in list), and so
// the start of their paths on the kept list: "Other Files/Tower.bld".  A file there is known by
// its name alone, as the browser gives it.
export const OTHER_FOLDER = 'Other Files';
const OTHER_PATH = /^Other Files\/([^/]+)$/;

export const isOtherPath = (path) => OTHER_PATH.test(path);

// The files from elsewhere given to the page since it was opened, by name: their bytes (an
// ArrayBuffer).  Kept here as well as in the browser's database, which some browsers lack.
const pickedFiles = new Map();

// A file of the Other Files folder as the page's files are: { path, read() }.
function otherFile(name) {
  return {
    path: OTHER_FOLDER + '/' + name,
    read: async () => {
      const bytes = pickedFiles.get(name) || (await storedBuildingBytes(name));
      if (!bytes) {
        throw new Error('this building file is no longer kept in this browser');
      }
      return bytes;
    },
  };
}

// The files of the Other Files folder: those kept in the browser and those given since the page
// was opened.
export async function otherBuildingFiles() {
  const names = new Set([...(await storedBuildingNames()), ...pickedFiles.keys()]);
  return [...names].map(otherFile);
}

// Takes building files picked in the browser's file window into the Other Files folder, each
// kept in the browser by its name (over one of the same name).  A file that is not a building
// file is not taken.  Returns { files, refused }: the files taken as the page's files are, and
// the names of those refused.
export async function takeOtherFiles(picked) {
  const files = [];
  const refused = [];
  for (const one of picked) {
    let bld;
    let bytes;
    try {
      bytes = await one.arrayBuffer();
      bld = parseBld(new Uint8Array(bytes), false);
    } catch {
      bld = null;
    }
    if (!bld || !bld.name || !bld.lot) {
      refused.push(one.name);
      continue;
    }
    pickedFiles.set(one.name, bytes);
    await storeBuildingBytes(one.name, bytes);
    files.push(otherFile(one.name));
  }
  return { files, refused };
}

// Forgets the files from elsewhere kept in the browser that the kept list no longer has on it
// (those given since the page was opened stay listed until it is shut).
export function forgetOtherFiles(list) {
  const keep = new Set();
  for (const one of list.added) {
    const name = one.path.match(OTHER_PATH);
    if (name) {
      keep.add(name[1]);
    }
  }
  return forgetStoredBuildings(keep);
}

// What is kept: { added: [{ path, number }], removed: [number] }, both empty when nothing is.
export function keptBuildingList() {
  try {
    const kept = JSON.parse(globalThis.localStorage.getItem(LIST_KEY) || 'null');
    if (kept && Array.isArray(kept.added) && Array.isArray(kept.removed)) {
      return kept;
    }
  } catch {
    // nothing kept, or no storage (the checks run without one)
  }
  return { added: [], removed: [] };
}

export function keepBuildingList(list) {
  try {
    if (!list.added.length && !list.removed.length) {
      globalThis.localStorage.removeItem(LIST_KEY);
    } else {
      globalThis.localStorage.setItem(LIST_KEY, JSON.stringify(list));
    }
    return true;
  } catch {
    return false;
  }
}

// A file of the page's list by its path, the case aside (a folder picked again may spell it
// otherwise).
export const fileByPath = (files, path) => {
  const wanted = path.toLowerCase();
  return files.find((file) => file.path.toLowerCase() === wanted) || null;
};

// Reads a .bld of the page's list: what formats/bld.js reads, or null.
export async function readBld(file) {
  try {
    return parseBld(new Uint8Array(await file.read()));
  } catch (error) {
    console.warn(file.path, error);
    return null;
  }
}

// Puts the kept list in use in the asset library: BAT.DAT's buildings less those taken off, and
// the buildings put on it, each drawn from its file (a file no longer there is left out).
// `files` is the page's list of the game's files.  Returns the buildings put on the list.
export async function useKeptBuildingList(assets, files, list = keptBuildingList()) {
  const made = [];
  for (const one of list.added) {
    const other = one.path.match(OTHER_PATH);
    const file = other ? otherFile(other[1]) : fileByPath(files, one.path);
    const bld = file && (await readBld(file));
    const building = bld && assets.madeBuilding(bld, file.path);
    if (building) {
      made.push(building);
    }
  }
  assets.useBuildingList(list.removed, made);
  return made;
}

// The .bld files among the page's files: those of the game's Buildings folder, which the editor
// lists (app/loading.js keeps them as state.buildingFiles).
export const buildingFilesOf = (files) =>
  files.filter((file) => BUILDINGS_FOLDER.test(file.path.replace(/\\/g, '/')));
