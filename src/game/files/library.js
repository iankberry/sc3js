// The game page's library of cities kept in the browser (app/city-library.js holds them), beyond
// the game: a page cannot write into the game folder, so Save keeps the city here, Save As under
// a name of the player's, and the open city is autosaved now and then and when the page is put
// away or closed.  The library is listed in the game's Load window as a folder under Cities
// (game/files/load-window.js), with its autosaves in a folder inside it; a city can be exported
// from it as a file the game opens, and files from elsewhere brought into it.  On opening, the page
// offers the newest autosave where nothing was saved after it.  docs/ui/CITY-LIBRARY-NOTES.md says
// what is ours and why; game/files/library-layout.js has the rules.
import {
  deleteLibraryCity,
  keepLibrary,
  libraryBeyond,
  libraryBytes,
  libraryCities,
  libraryWorks,
  putLibraryCity,
} from '../../app/city-library.js';
import { cityFileBytes, cityFileName, downloadFile } from '../../app/save-file.js';
import { settings } from '../../app/settings.js';
import { state } from '../../app/state.js';
import { dateOf } from '../../city/calendar.js';
import { readPreview } from '../../formats/city-preview.js';
import {
  autosaveDue,
  autosaveSlot,
  autosaveToOffer,
  autosavesOver,
  freeName,
  libraryPath,
  sameName,
  splitFileName,
} from './library-layout.js';
import { cityEdits } from '../frame/tools.js';

// How often the page looks whether an autosave is due, in thousandths of a second.
const AUTOSAVE_LOOK_MS = 15000;

// The library as the page knows it: whether this browser keeps it, its cities (no bytes), and the
// place among state.cities of each city's entry, by its number.
export const library = { works: false, cities: [], entries: new Map(), listed: false };

// The autosaves' side: the last one ({ at, month }, or when the city was opened or saved), what
// the city was then (a signature of its day, edits and funds), and one being written.
const auto = { last: { at: 0, month: 0 }, signature: '', busy: null, timer: 0 };

// ----- the library among the game folder's cities -----

// Puts a city of the library among state.cities as the Load window lists it, or brings its entry
// up to date.  Returns its place there.
function showInList(city) {
  let entry = library.entries.get(city.id);
  if (!entry) {
    entry = { path: '', read: null, library: city };
    state.cities.push(entry);
    library.entries.set(city.id, entry);
  }
  entry.library = city;
  entry.path = libraryPath(city);
  entry.read = () => libraryBytes(city.id);
  entry.beyond = () => libraryBeyond(city.id);
  return state.cities.indexOf(entry);
}

// Keeps a city written into the library in the page's list of it.
function keptCity(city) {
  const at = library.cities.findIndex((one) => one.id === city.id);
  if (at >= 0) {
    library.cities[at] = city;
  } else {
    library.cities.push(city);
  }
  return showInList(city);
}

// Takes a city out of the page's list: its entry stays in state.cities (the places of the others
// must not move) but is no longer listed.
function droppedCity(id) {
  library.cities = library.cities.filter((city) => city.id !== id);
  const entry = library.entries.get(id);
  if (entry) {
    entry.gone = true;
    library.entries.delete(id);
  }
}

// Reads the library and lists its cities among state.cities, once the game folder's are read.
// Autosaves beyond the number kept are taken out.
export async function listLibrary() {
  library.works = await libraryWorks();
  library.listed = true;
  if (!library.works) {
    return;
  }
  let cities = [];
  try {
    cities = await libraryCities();
    for (const id of autosavesOver(cities)) {
      await deleteLibraryCity(id);
    }
  } catch (error) {
    console.warn('The cities kept in this browser could not be read:', error);
  }
  const over = new Set(autosavesOver(cities));
  library.cities = cities.filter((city) => !over.has(city.id));
  library.entries.clear();
  for (const city of library.cities) {
    showInList(city);
  }
}

// The rows' words again (an autosave's says when it was written, and "today" moves on).
export function relabelLibrary() {
  for (const city of library.cities) {
    showInList(city);
  }
}

// ----- saving -----

// The saved city of the library the open city belongs to, or null: the one it was opened from,
// or, opened from an autosave, the one that autosave was made from (if it is still kept).
export function savedHome() {
  const entry = state.cities[state.cityIndex];
  const city = entry && !entry.gone ? entry.library : null;
  if (!city) {
    return null;
  }
  const id = city.auto ? city.from : city.id;
  return library.cities.find((one) => one.id === id && !one.auto) || null;
}

// The saved city of the library with a name, or null.
export const savedNamed = (name) =>
  library.cities.find((city) => !city.auto && sameName(city.name, name)) || null;

// The open city's month counted from year 0, for the autosaves.
function monthNow() {
  const sim = state.sim;
  const day = sim && sim.ready ? sim.day : state.city ? state.city.day : null;
  const date = day === null || day === undefined ? null : dateOf(day);
  return date ? date.y * 12 + date.m : 0;
}

// What the open city is now, to tell whether it has changed since.
function signatureNow() {
  const sim = state.sim;
  const city = state.city;
  // the simulation's day once it runs, the city's before (the two agree as it starts)
  const day = sim && sim.ready ? sim.day : city ? city.day : '';
  return [day, cityEdits(), city ? city.funds : ''].join();
}

// What is kept of the open city beyond its file, for the library: the reasons its zones are empty
// or abandoned for (the game saves none, so a city opened in it says "Lack of chocolate sprinkles"
// of every building abandoned before; the port keeps them with the cities the page saves).  Null
// where there is nothing to keep.
function beyondNow() {
  const sim = state.sim;
  const why = sim && sim.ready && sim.whyKept ? sim.whyKept() : null;
  return why ? { why } : null;
}

// A city was opened or saved: the next autosave counts from now.
export function cityKept() {
  auto.last = { at: Date.now(), month: monthNow() };
  auto.signature = signatureNow();
}

// Saves the open city into the library under a name, over the saved city of that name if there
// is one, or over the saved city numbered `into` (the city's own, renamed in City Options: it is
// kept under its new name).  The open city is then that one (Save writes over it).  Returns the
// city as written.  Throws where it cannot be written.
export async function saveToLibrary(name, into = null) {
  // the browser is asked to keep the library the first time the player keeps a city in it (where
  // a browser asks the player, it is then about something they just did)
  keepLibrary();
  const signature = signatureNow();
  const { bytes, figures } = cityFileBytes();
  const over = into === null ? savedNamed(name) : { id: into };
  const city = await putLibraryCity(
    {
      id: over ? over.id : undefined,
      name: name.trim(),
      ending: 'sc3',
      auto: false,
      savedAt: Date.now(),
      figures,
      from: null,
    },
    bytes,
    beyondNow(),
  );
  state.cityIndex = keptCity(city);
  state.name = city.name;
  state.unsaved = false;
  auto.last = { at: Date.now(), month: monthNow() };
  auto.signature = signature;
  return city;
}

// ----- autosaves -----

// Writes an autosave of the open city if one is due (`hidden`: the page is being put away or
// closed, when any change is saved).  Returns the autosave written, or null.
export async function autosave(hidden = false) {
  if (!settings.autosave || !library.works || !state.city || !state.sim || !state.sim.ready) {
    return null;
  }
  if (auto.busy) {
    return auto.busy;
  }
  const signature = signatureNow();
  const now = { at: Date.now(), month: monthNow(), changed: signature !== auto.signature };
  if (!autosaveDue(auto.last, now, hidden)) {
    return null;
  }
  const writing = (async () => {
    try {
      const { bytes, figures } = cityFileBytes();
      const home = savedHome();
      const open = state.cities[state.cityIndex];
      const slot = autosaveSlot(library.cities, open && open.library ? open.library.id : null);
      const city = await putLibraryCity(
        {
          id: slot === null ? undefined : slot,
          name: state.name,
          ending: 'sc3',
          auto: true,
          savedAt: now.at,
          figures,
          from: home ? home.id : null,
        },
        bytes,
        beyondNow(),
      );
      keptCity(city);
      auto.last = { at: now.at, month: now.month };
      auto.signature = signature;
      return city;
    } catch (error) {
      console.warn('The city could not be autosaved:', error);
      return null;
    }
  })();
  auto.busy = writing;
  const city = await writing;
  auto.busy = null;
  return city;
}

// Looks for a due autosave now and then, and saves when the page is hidden (another tab, the
// window shrunk) or is going away (closed, reloaded).
export function watchAutosaves() {
  clearInterval(auto.timer);
  auto.timer = setInterval(() => autosave(false), AUTOSAVE_LOOK_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      autosave(true);
    }
  });
  window.addEventListener('pagehide', () => autosave(true));
}

// The autosave to offer as the page opens, as its place among state.cities and the city, or null.
export function resumeOffer() {
  const city = library.works ? autosaveToOffer(library.cities) : null;
  const entry = city ? library.entries.get(city.id) : null;
  return entry ? { index: state.cities.indexOf(entry), city } : null;
}

// ----- export, import and delete -----

// Hands a city of the list to the browser as a file: its bytes as kept (a file of the game
// folder's, or of the library).  Returns the file's name.
export async function exportEntry(entry) {
  const bytes = new Uint8Array(await entry.read());
  const own = entry.library;
  const name = own
    ? cityFileName(own.name, own.ending)
    : entry.path.replace(/\\/g, '/').split('/').pop();
  downloadFile(bytes, name);
  return name;
}

// Hands the open city to the browser as a file, as it stands now.  Returns the file's name.
export function exportOpenCity() {
  const { bytes } = cityFileBytes();
  const name = cityFileName(state.name);
  downloadFile(bytes, name);
  return name;
}

// Brings files from elsewhere on the computer into the library, each under its file's name
// (numbered where a saved city has that name).  Returns the places among state.cities of those
// kept; a file that cannot be kept is told to `failed(file, error)`.
export async function importFiles(files, failed = () => {}) {
  keepLibrary();
  const places = [];
  for (const file of files) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let figures = null;
      try {
        const record = readPreview(bytes);
        figures = record ? record.figures : null;
      } catch {
        // a file whose record does not read is kept all the same; the game will judge it
      }
      const { name, ending } = splitFileName(file.name);
      const city = await putLibraryCity(
        {
          name: freeName(name, library.cities),
          ending,
          auto: false,
          savedAt: Date.now(),
          figures,
          from: null,
        },
        bytes,
      );
      places.push(keptCity(city));
    } catch (error) {
      console.warn(error);
      failed(file, error);
    }
  }
  return places;
}

// Takes a city out of the library.  The open city stays open; if it was that one, Save asks for a
// name again.
export async function deleteFromLibrary(id) {
  const open = state.cities[state.cityIndex];
  await deleteLibraryCity(id);
  droppedCity(id);
  if (open && open.gone) {
    state.cityIndex = -1;
  }
}
