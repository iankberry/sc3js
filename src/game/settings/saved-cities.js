// The Saved cities page of our settings window: the cities kept in this browser (game/files/
// library.js), each with when it was saved and its record's figures, to open, export or delete;
// files from elsewhere brought in; and how much the browser holds for the page.  The game's Load
// City window lists the same cities in its folder of them; this page is the place to see them
// all at once and to tidy them.
import { libraryBytes } from '../../app/city-library.js';
import { pickFiles } from '../../app/pick-files.js';
import { cityFileName, downloadFile } from '../../app/save-file.js';
import { state } from '../../app/state.js';
import { el } from '../elements.js';
import { openListedCity } from '../files/file-commands.js';
import { deleteFromLibrary, exportEntry, importFiles, library } from '../files/library.js';
import { bytesWords, cityLine, zipName } from '../files/library-layout.js';
import { OTHER_FILE_ACCEPT } from '../files/load-layout.js';
import { makeZip } from '../../formats/zip.js';
import { ui } from '../screen.js';

// How long a Delete button waits for its second click, in thousandths of a second.
const DELETE_ASKS_MS = 4000;

// Closes our window (settings-window.js gives it, to keep the two modules apart).
let closeOurWindow = () => {};

// Whether the page is up: our settings window open at it.
const savedCitiesShown = () => !el('ours').hidden && !el('pagecities').hidden;

// Says what happened on the page's status line.
function sayOnCities(text) {
  el('citiesstatus').textContent = text;
}

// The place among state.cities of a city of the library, or -1 where it is not listed there.
const libraryPlace = (city) => state.cities.indexOf(library.entries.get(city.id));

// A city's row: its name, a line on it, and its buttons.
function keptCityRow(city) {
  const row = document.createElement('div');
  row.className = 'cityrow';
  row.dataset.id = String(city.id);
  const place = libraryPlace(city);
  const head = document.createElement('p');
  head.className = 'cityname';
  head.textContent = city.name;
  if (state.city && place >= 0 && place === state.cityIndex) {
    const tag = document.createElement('span');
    tag.className = 'citytag';
    tag.textContent = 'open now';
    head.append(' ', tag);
  }
  const line = document.createElement('p');
  line.className = 'hint';
  line.textContent = cityLine(city);
  const buttons = document.createElement('p');
  buttons.className = 'citybuttons';
  const open = document.createElement('button');
  open.textContent = 'Open';
  open.dataset.act = 'open';
  // opening needs the game's windows (its save question, its Loading box)
  open.disabled = place < 0 || !ui.desk;
  open.onclick = async () => {
    closeOurWindow();
    await openListedCity(place);
  };
  const exported = document.createElement('button');
  exported.textContent = 'Export';
  exported.dataset.act = 'export';
  exported.title = 'Save a copy as a file the game opens, to your downloads';
  exported.disabled = place < 0;
  exported.onclick = async () => {
    try {
      sayOnCities('Exported “' + (await exportEntry(state.cities[place])) + '” to your downloads.');
    } catch (error) {
      sayOnCities('“' + city.name + '” could not be exported: ' + error.message);
    }
  };
  const gone = document.createElement('button');
  gone.textContent = 'Delete';
  gone.dataset.act = 'delete';
  let asked = 0;
  // the first click asks, the second within a few seconds deletes
  gone.onclick = async () => {
    if (!asked) {
      gone.textContent = 'Delete for good?';
      gone.classList.add('danger');
      asked = setTimeout(() => {
        asked = 0;
        gone.textContent = 'Delete';
        gone.classList.remove('danger');
      }, DELETE_ASKS_MS);
      return;
    }
    clearTimeout(asked);
    try {
      await deleteFromLibrary(city.id);
      sayOnCities('Deleted “' + city.name + '”.');
    } catch (error) {
      sayOnCities('“' + city.name + '” could not be deleted: ' + error.message);
    }
    showSavedCities();
  };
  buttons.append(open, exported, gone);
  row.append(head, line, buttons);
  return row;
}

// A part of the list under a heading: the saved cities, or the autosaves.
function listPart(heading, cities, about) {
  const part = document.createElement('section');
  const title = document.createElement('h3');
  title.textContent = heading;
  part.append(title);
  if (about) {
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = about;
    part.append(hint);
  }
  part.append(...cities.map(keptCityRow));
  return part;
}

// The line on how much the browser holds: the cities, and everything the page keeps (a copy of
// the game among it), and whether the browser has said it will keep them when short of room.
async function showStorageLine(cities) {
  const own = cities.reduce((sum, city) => sum + (city.size || 0), 0);
  let words = cities.length ? 'The cities here take ' + bytesWords(own) + '.' : '';
  try {
    const { usage } = await navigator.storage.estimate();
    const kept = await navigator.storage.persisted();
    words +=
      ' Everything the page keeps in this browser takes ' +
      bytesWords(usage) +
      '. ' +
      (kept
        ? 'The browser has said it will keep it when short of room.'
        : 'The browser may clear it when short of room; export a city to be sure of it.');
  } catch {
    // a browser without the storage figures says only what the cities take
  }
  if (savedCitiesShown()) {
    el('storageline').textContent = words.trim();
  }
}

// Fills the page from the library as the page knows it.
export function showSavedCities() {
  const lists = el('citylists');
  const note = el('citiesnote');
  el('importcities').disabled = !library.works || !library.listed;
  el('exportall').disabled =
    !library.works || !library.listed || !library.cities.some((city) => !city.auto);
  if (!library.listed) {
    note.textContent = 'The cities kept in this browser are listed here once the game’s files are read.';
    lists.replaceChildren();
    el('storageline').textContent = '';
    return;
  }
  if (!library.works) {
    note.textContent =
      'This browser keeps no cities for the page (a private window?): Save puts the city in your downloads instead.';
    lists.replaceChildren();
    el('storageline').textContent = '';
    return;
  }
  const newest = (a, b) => b.savedAt - a.savedAt;
  const saved = library.cities.filter((city) => !city.auto).sort(newest);
  const autos = library.cities.filter((city) => city.auto).sort(newest);
  note.textContent = saved.length || autos.length ? '' : 'No city is kept in this browser yet. Save a city, or bring in city files.';
  const parts = [];
  if (saved.length) {
    parts.push(listPart('Saved', saved));
  }
  if (autos.length) {
    parts.push(
      listPart('Autosaves', autos, 'The newest five; the game’s Preferences turn them on and off.'),
    );
  }
  lists.replaceChildren(...parts);
  showStorageLine(library.cities);
}

// Hands the browser one zip of every saved city (not the autosaves), each under its file's name.
// Returns how many went in.
async function exportAllCities() {
  const saved = library.cities.filter((city) => !city.auto);
  const files = [];
  for (const city of saved) {
    files.push({
      name: cityFileName(city.name, city.ending),
      bytes: new Uint8Array(await libraryBytes(city.id)),
      at: city.savedAt,
    });
  }
  downloadFile(makeZip(files), zipName());
  return files.length;
}

// Connects the page's own buttons.  `close` closes our window.
export function wireSavedCities(close) {
  closeOurWindow = close;
  el('exportall').onclick = async () => {
    try {
      const count = await exportAllCities();
      sayOnCities(
        'Exported ' + (count === 1 ? 'one city' : count + ' cities') + ' in one zip to your downloads.',
      );
    } catch (error) {
      sayOnCities('The cities could not be exported: ' + error.message);
    }
  };
  el('importcities').onclick = () =>
    pickFiles('importcities-files', OTHER_FILE_ACCEPT, true, async (files) => {
      const failed = [];
      const places = await importFiles(files, (file, error) =>
        failed.push('“' + file.name + '”: ' + error.message),
      );
      sayOnCities(
        (places.length === 1
          ? 'Brought in one city.'
          : places.length
            ? 'Brought in ' + places.length + ' cities.'
            : '') + (failed.length ? ' Not kept: ' + failed.join('; ') : ''),
      );
      if (savedCitiesShown()) {
        showSavedCities();
      }
    });
}
