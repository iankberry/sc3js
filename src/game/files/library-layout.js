// The library of cities kept in the browser, as data and rules with no page in it, so the checks
// read it in Node: the folders it is listed as in the Load window, the names its rows show, which
// autosave is written over, when an autosave is due, and the names a city may be saved under.
// game/files/library.js uses these; docs/ui/CITY-LIBRARY-NOTES.md says which are the game's and
// which are ours.

// The folder the library is listed as under the game's Cities folder, and the folder of its
// autosaves inside it (our names: the game keeps every city in its folder on the disk).
export const LIBRARY_FOLDER = 'Saved in Browser';

const AUTOSAVE_FOLDER = 'Autosaves';

// How many autosaves are kept: a new one is written over the oldest.
export const AUTOSAVE_SLOTS = 5;

// An autosave is due once this many of the city's months have passed since the last ...
const AUTOSAVE_MONTHS = 3;

// ... or, with the clock stopped or slow, this long after a change (in thousandths of a second) ...
const AUTOSAVE_IDLE_MS = 5 * 60 * 1000;

// ... but never sooner than this after the last, however fast the clock runs.
const AUTOSAVE_LEAST_MS = 60 * 1000;

// The longest name a city is saved under (an estimate: the game's file names were not measured).
export const SAVE_NAME_MOST = 64;

// The characters no name may hold, as no file name on the computer may (the game says a name is
// not valid: SC3StringsMessage 0x27).
const NOT_IN_NAMES = /[\\/:*?"<>|]/;

// The words of the window and the questions that are ours, the game having no library.  Words
// drawn in the game's windows use plain quotes: its fonts have no curly ones.
export const LIBRARY_WORDS = {
  export: 'Export...',
  exportOpen: 'Export to File...',
  delete: 'Delete...',
  deleteQuestion: 'Delete "%s" from this browser? This cannot be undone.',
  resumeTitle: 'Autosave',
  resume: 'Resume "%s", autosaved %t?',
  resumeYes: 'Resume',
  resumeNo: 'Not Now',
  savedNotice: 'Saved “%s” in this browser.',
  exported: 'Exported “%s” to your downloads.',
  noLibrary:
    'This browser keeps no cities for the page (a private window?), so the city goes to your ' +
    'downloads instead.',
};

// The path a city of the library has among the game folder's cities (state.cities), so that the
// Load window lists it in a folder under Cities as it lists the folder's own: the library's
// folder, or the autosaves' inside it.  `label` is what its row shows.
export function libraryPath(city, label = rowLabel(city)) {
  const folder = city.auto ? LIBRARY_FOLDER + '/' + AUTOSAVE_FOLDER : LIBRARY_FOLDER;
  return 'Cities/' + folder + '/' + label + '.' + (city.ending || 'sc3');
}

// What a city's row says: its name, and an autosave's when it was written too ("Farmsville, Dec 5
// 3:14 PM"), so that rows of one city are told apart.  `now` is today, for the tests.
export function rowLabel(city, now = Date.now()) {
  if (!city.auto) {
    return city.name;
  }
  return city.name.replace(/\//g, '-') + ', ' + whenWords(city.savedAt, now);
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

// A moment as a row says it: the time of day, after the day and month where it was not today, and
// the year where it was not this year.
export function whenWords(at, now = Date.now()) {
  const then = new Date(at);
  const today = new Date(now);
  const hours = then.getHours();
  const time =
    (hours % 12 || 12) +
    ':' +
    String(then.getMinutes()).padStart(2, '0') +
    (hours < 12 ? ' AM' : ' PM');
  if (then.toDateString() === today.toDateString()) {
    return time;
  }
  const day = SHORT_MONTHS[then.getMonth()] + ' ' + then.getDate();
  return (
    (then.getFullYear() === today.getFullYear() ? day : day + ' ' + then.getFullYear()) + ' ' + time
  );
}

// How long ago a moment was, in words ("just now", "2 minutes ago", "3 hours ago", "4 days ago").
export function agoWords(at, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  const said = (count, unit) => count + ' ' + unit + (count === 1 ? '' : 's') + ' ago';
  if (seconds < 45) {
    return 'just now';
  }
  if (seconds < 3600) {
    return said(Math.max(1, Math.round(seconds / 60)), 'minute');
  }
  if (seconds < 86400) {
    return said(Math.round(seconds / 3600), 'hour');
  }
  return said(Math.round(seconds / 86400), 'day');
}

// A size in bytes in words: "640 bytes", "312 KB", "1.4 MB", "2.25 GB" (a KB is 1,024 bytes).
export function bytesWords(bytes) {
  const units = ['KB', 'MB', 'GB'];
  if (bytes < 1024) {
    return bytes + ' bytes';
  }
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  const digits = size < 10 ? 2 : size < 100 ? 1 : 0;
  return Number(size.toFixed(digits)).toLocaleString('en-US') + ' ' + units[unit];
}

// The name of the zip every saved city is exported in: "SC3JS cities 2026-12-14.zip", by the
// computer's own date.  `now` is today, for the tests.
export function zipName(now = Date.now()) {
  const day = new Date(now);
  const two = (n) => String(n).padStart(2, '0');
  return (
    'SC3JS cities ' +
    day.getFullYear() +
    '-' +
    two(day.getMonth() + 1) +
    '-' +
    two(day.getDate()) +
    '.zip'
  );
}

// What our settings window's Saved cities page says of a city of the library under its name: when
// it was saved, then the year, population and funds its record has (left out where it has none),
// and the file's size.  `now` is today, for the tests.
export function cityLine(city, now = Date.now()) {
  const figures = city.figures;
  const parts = ['saved ' + whenWords(city.savedAt, now)];
  if (figures) {
    parts.push(
      String(figures.year),
      'population ' + figures.population.toLocaleString('en-US'),
      '§' + figures.funds.toLocaleString('en-US'),
    );
  }
  if (city.size) {
    parts.push(bytesWords(city.size));
  }
  return parts.join(' · ');
}

// The autosave to write over (its number), or null for a new one while fewer than
// AUTOSAVE_SLOTS are kept: the oldest, but never `keep` (the autosave the open city was opened
// from, which stays until another is older).  `cities` is the library's.
export function autosaveSlot(cities, keep = null) {
  const autos = cities.filter((city) => city.auto).sort((a, b) => a.savedAt - b.savedAt);
  if (autos.length < AUTOSAVE_SLOTS) {
    return null;
  }
  const oldest = autos.find((city) => city.id !== keep);
  return oldest ? oldest.id : null;
}

// The autosaves past the newest AUTOSAVE_SLOTS (from an earlier rule), to take out.
export function autosavesOver(cities) {
  return cities
    .filter((city) => city.auto)
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(AUTOSAVE_SLOTS)
    .map((city) => city.id);
}

// Whether an autosave is due.  `last` is { at, month } of the last (written or started from: the
// city opened), `now` { at, month, changed }: the time, the city's month counted from year 0 and
// whether anything changed since.  `hidden` is a page being put away or closed: then any change
// is saved at once.
export function autosaveDue(last, now, hidden = false) {
  if (!now.changed) {
    return false;
  }
  if (hidden) {
    return true;
  }
  const waited = now.at - last.at;
  if (waited < AUTOSAVE_LEAST_MS) {
    return false;
  }
  return now.month - last.month >= AUTOSAVE_MONTHS || waited >= AUTOSAVE_IDLE_MS;
}

// The autosave to offer when the page opens, or null: the newest, if it is newer than every city
// saved under its name since (a city saved after it holds what it held).
export function autosaveToOffer(cities) {
  const autos = cities.filter((city) => city.auto).sort((a, b) => b.savedAt - a.savedAt);
  const newest = autos[0];
  if (!newest) {
    return null;
  }
  const later = cities.some(
    (city) =>
      !city.auto &&
      city.savedAt >= newest.savedAt &&
      (city.id === newest.from || sameName(city.name, newest.name)),
  );
  return later ? null : newest;
}

// Whether two names are one for the library (as the Mac's disk takes file names: case aside).
export const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Why a name cannot be saved under, or '' where it can: empty, or holding a character no file
// name may.
export function nameFault(name) {
  const plain = name.trim();
  if (!plain) {
    return 'empty';
  }
  if (NOT_IN_NAMES.test(plain) || plain.length > SAVE_NAME_MOST) {
    return 'invalid';
  }
  return '';
}

// A name for a city brought in from elsewhere: its file's name without its ending, numbered
// "(2)", "(3)" ... after it where the library has a saved city of that name already.
export function freeName(name, cities) {
  const taken = (one) => cities.some((city) => !city.auto && sameName(city.name, one));
  if (!taken(name)) {
    return name;
  }
  let n = 2;
  while (taken(name + ' (' + n + ')')) {
    n++;
  }
  return name + ' (' + n + ')';
}

// A file's name as a library name and ending: "Farmsville (edited).sc3" is "Farmsville (edited)"
// and "sc3".
export function splitFileName(fileName) {
  const match = /^(.*)\.(sc3|st3|sct|snr)$/i.exec(fileName);
  const name = (match ? match[1] : fileName).replace(/[\\/:*?"<>|]/g, '').trim() || 'City';
  return { name: name.slice(0, SAVE_NAME_MOST), ending: match ? match[2].toLowerCase() : 'sc3' };
}
