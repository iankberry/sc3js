// Beyond the game (app/extensions.js, 'zones'): turning the zones on for a city that has them, and
// a copy of each city's clean industry and farm zones kept in the browser, to put them back after the city was saved in SimCity 3000.  The game's save
// writes the city into a new file and drops the record the port keeps them in
// (city/extension-overlay.js; docs/systems/EXTENSIONS-NOTES.md), so a city that comes back from
// the game opens as plain industry.  Each time the page writes a city with tags, the record is
// kept here under the city's name and size; when a city opens with no record of ours and a copy
// is kept for it, the page asks whether to put the zones back, on the tiles that are still
// industrial zones that take them.
import { extensionOn, setExtension } from '../../app/extensions.js';
import { state } from '../../app/state.js';
import { setScene } from '../../app/view.js';
import { anyTag, packOverlay, readOverlay } from '../../city/extension-overlay.js';
import { SIGN, messageBox } from '../../gameui/message.js';
import { ui } from '../screen.js';

// The key the copies are kept under in the browser's local storage, and how many cities' copies
// are kept at most (the least recently written go first).
const KEPT_KEY = 'sc3k-zone-tags';
const KEPT_MOST = 16;

// The name a city's copy is kept under: the city's own name (the game's City Options) or the
// page's name for it, and the map's size.
const keptName = (city, name = state.name) =>
  ((city.choices && city.choices.name) || name) + '|' + city.N;

// Every copy kept: { [name]: { at, data } } with data the record as base64.
function readKept() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT_KEY) || '{}');
    return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : {};
  } catch {
    return {};
  }
}

// Writes the copies, the oldest let go until the browser takes them.
function writeKept(kept) {
  const names = Object.keys(kept).sort((a, b) => kept[b].at - kept[a].at);
  for (let n = Math.min(names.length, KEPT_MOST); n >= 0; n--) {
    const some = Object.fromEntries(names.slice(0, n).map((name) => [name, kept[name]]));
    try {
      localStorage.setItem(KEPT_KEY, JSON.stringify(some));
      return;
    } catch {
      // too much for the browser's store: one fewer
    }
  }
}

const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

// After the page wrote a city: its tags are kept, or its copy is let go where it has none left.
export function keepZoneTags(city, name = state.name) {
  const kept = readKept();
  const key = keptName(city, name);
  if (anyTag(city)) {
    const record = packOverlay(city);
    let text = '';
    for (let at = 0; at < record.length; at += 0x8000) {
      text += String.fromCharCode(...record.subarray(at, at + 0x8000));
    }
    kept[key] = { at: Date.now(), data: btoa(text) };
  } else if (kept[key]) {
    delete kept[key];
  } else {
    return;
  }
  writeKept(kept);
}

// The tags kept for a city that opened without our record, as readOverlay gives them, with
// `count` the tiles they would go back on; null where there is nothing to put back.
function keptZoneTags(city, name = state.name) {
  if (!city.overlay || city.overlay.status !== 'none') {
    return null;
  }
  const one = readKept()[keptName(city, name)];
  if (!one || typeof one.data !== 'string') {
    return null;
  }
  let bytes;
  try {
    bytes = fromBase64(one.data);
  } catch {
    return null;
  }
  const read = readOverlay(bytes, city);
  if (read.status === 'unreadable') {
    return null;
  }
  const count = read.tags.reduce((n, tag) => n + (tag ? 1 : 0), 0);
  return count ? { ...read, count } : null;
}

// Forgets the copy kept for a city.
function forgetZoneTags(city, name = state.name) {
  const kept = readKept();
  const key = keptName(city, name);
  if (kept[key]) {
    delete kept[key];
    writeKept(kept);
  }
}

// When a city opens on the game page with clean industry or farm zones in its own record and the
// extension is off: the extension is switched on, as though from our settings window, so that the
// zones grow as they were laid and the tools to lay more are on the toolbar, and a note says so.
// Returns whether it switched it on.
export function zonesOnForCity() {
  const city = state.city;
  if (!city || extensionOn('zones') || !anyTag(city)) {
    return false;
  }
  setExtension('zones', true);
  if (ui.desk) {
    messageBox(ui.desk, {
      title: 'Clean Industry and Farm Zones',
      text:
        'This city has clean industry or farm zones, which SC3JS adds beyond the game, so they ' +
        'have been turned on. They can be turned off again under Beyond the game in the SC3JS ' +
        'settings.',
      sign: SIGN.note,
      tick: true,
    });
  }
  return true;
}

// When a city opens on the game page: where the extension is on, the city has no record of ours
// and a copy is kept for it, asks whether to put the zones back.  Put Them Back lays the copy's
// tags on the tiles that are still industrial zones taking them; Leave Them forgets the copy.
export function offerZoneTags() {
  const city = state.city;
  if (!city || !ui.desk || !extensionOn('zones')) {
    return false;
  }
  const kept = keptZoneTags(city);
  if (!kept) {
    return false;
  }
  const tiles = kept.count === 1 ? 'tile' : 'tiles';
  messageBox(ui.desk, {
    title: 'Clean Industry and Farm Zones',
    text:
      'This city was last saved without its clean industry and farm zones, as SimCity 3000 saves ' +
      'a city. This browser kept them when the city was saved here, and ' +
      kept.count.toLocaleString('en-US') +
      ' ' +
      tiles +
      ' of them are still industrial zones. Put them back?',
    sign: SIGN.question,
    buttons: ['Put Them Back', 'Leave Them'],
    answer: (index) => {
      if (state.city !== city) {
        return;
      }
      if (index === 0) {
        city.zoneTags.set(kept.tags);
        state.unsaved = true;
        state.scenes.clear();
        setScene();
      } else if (index === 1) {
        forgetZoneTags(city);
      }
    },
  });
  return true;
}
