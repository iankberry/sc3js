// Writing the open city as a file: its bytes, with the record the game's Load window reads brought
// up to date (population, funds, date, names and map, formats/city-preview.js), and handing a file
// to the browser as a download.  Shared by every page; what a page says about it, and where the
// game page keeps its cities (game/files/library.js), is its own.
import { dateOf } from '../city/calendar.js';
import { previewPicture } from '../city/new-city.js';
import { PREVIEW_ENTRY, dayOfYear, pictureAt, writePreview } from '../formats/city-preview.js';
import { ZONE_RGB } from '../render/look.js';
import { keepAside } from './save-aside.js';
import { page, state } from './state.js';

// The colours of the record's map beyond the ground (ours, as the small map's): roads and rails,
// a building on land with no zone.  A zone is its own colour, brighter where it is built on.
const RECORD_ROAD = [40, 40, 44];

const RECORD_BUILT = [200, 200, 204];

// The figures of the open city as the Load window's record keeps them: { population, funds, day,
// year, mayor, name }, the day of the year from 1.
export function cityRecordFigures() {
  const city = state.city;
  const sim = state.sim;
  const ready = !!(sim && sim.ready);
  const population = ready ? (sim.shown === undefined ? sim.stats.pop : sim.shown) : 0;
  const day = ready ? sim.day : city.day;
  const date = day === null || day === undefined ? null : dateOf(day);
  // the names: City Options' if it renamed the city, else the record's, else the simulator's
  let names = city.renamed || null;
  if (!names) {
    const record = ownRecord(city);
    const figures = record ? readRecordFigures(record) : null;
    names = figures || city.choices || { name: state.name, mayor: '' };
  }
  return {
    population: Math.max(0, Math.round(population || 0)),
    funds: Math.round(city.funds || 0),
    day: date ? dayOfYear(date.m, date.d, date.y) : 1,
    year: date ? date.y : 0,
    mayor: names.mayor || '',
    name: names.name || state.name,
  };
}

// The Load window's record the city would write without being told otherwise: a new city's own
// (city/new-city.js), else the file's.  Null where the file has none.
function ownRecord(city) {
  if (city.previewRecord) {
    return city.previewRecord();
  }
  const entry = city.ixf.entries.find((one) => one.type === PREVIEW_ENTRY);
  return entry && entry.length >= 16 ? city.ixf.get(entry) : null;
}

// The figures of a record on its own (readPreview reads a whole file), or null where it has none.
function readRecordFigures(record) {
  const view = new DataView(record.buffer, record.byteOffset, record.byteLength);
  if (record.length < 44 || pictureAt(view, 16)) {
    return null;
  }
  const text = (at) => {
    const length = view.getUint32(at, true);
    return at + 4 + length <= record.length
      ? [String.fromCharCode(...record.subarray(at + 4, at + 4 + length)), at + 4 + length]
      : ['', record.length];
  };
  const [mayor, after] = text(36);
  const [name] = after + 4 <= record.length ? text(after) : [''];
  return { mayor, name };
}

// The record written anew for the open city, or null where its file keeps no figures in it (a
// terrain, a starter town: their record is a picture alone, left as it was).
function freshRecord(figures) {
  const city = state.city;
  const old = ownRecord(city);
  if (!old || !readRecordFigures(old)) {
    return null;
  }
  const editor = state.editor;
  const tint = (x, y) => {
    if (editor && editor.pieceAt(x, y)) {
      return RECORD_ROAD;
    }
    const zone = ZONE_RGB[city.zoneAt(x, y)];
    const built = editor && editor.buildingAt(x, y);
    if (zone) {
      return built ? zone.map((part) => Math.min(255, part + 70)) : zone;
    }
    return built ? RECORD_BUILT : null;
  };
  return writePreview(old.subarray(0, 16), figures, previewPicture(city, tint));
}

// The open city as the bytes of a file, everything the simulation keeps aside written into its
// records first.  Returns { bytes, figures }: figures as cityRecordFigures() gives them.  Throws
// where the city cannot be written.
export function cityFileBytes() {
  keepAside(state.city, state.sim);
  const figures = cityRecordFigures();
  const bytes = state.city.toFile({ preview: freshRecord(figures) });
  // the page keeps what it wants of a city it wrote (the game page: game/frame/zone-tags-kept.js)
  if (page.cityWritten) {
    page.cityWritten(state.city);
  }
  return { bytes, figures };
}

// Hands bytes to the browser as a file to keep under a name: it goes to the browser's downloads.
export function downloadFile(bytes, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

// Writes the open city as a file and hands it to the browser under the city's name with
// " (edited)" after it (the viewer's Save).  Returns { name, bytes }: the file's name and its
// size.  Throws where the city cannot be written.
export function saveCityFile() {
  const { bytes } = cityFileBytes();
  const name = state.name.replace(/ \(edited\)$/, '') + ' (edited).sc3';
  downloadFile(bytes, name);
  state.unsaved = false;
  return { name, bytes: bytes.length };
}

// A file name the computer takes for a city's name: the characters no file name may hold are
// left out.  Ends in `.sc3` unless another ending is given.
export function cityFileName(name, ending = 'sc3') {
  const plain = name.replace(/[\\/:*?"<>|]/g, '').trim() || 'City';
  return plain + '.' + ending;
}
