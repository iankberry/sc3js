// What a city file says of itself before it is opened: the record the game's Load City window
// reads for its small map and its figures.  Found in the files themselves and checked against the
// window on film (docs/ui/OPENING-SCREENS-NOTES.md, "The record a city file shows").  A plain ES
// module: it runs in a browser and in Node.
//
//   entry 0x43598384   four bytes: what the file is (3 a city or a scenario, 4 a terrain, 5 a
//                      starter town)
//   entry 0x62f42635   16 bytes of head (a version, 0, a build number, 0); then, in a city or a
//                      scenario, the population, the funds, 0, the day of the year (1 on 1
//                      January) and the year, each 32 bits, and the mayor's and the city's names,
//                      each its length in 32 bits and its letters; then a picture laid out as the
//                      interface's are (formats/ui-picture.js): the coloured map, a pixel a tile,
//                      or in a starter town a view of the town 162 by 152
import { IXF, isIXF } from './ixf.js';
import { decodeUiPicture } from './ui-picture.js';

export const FILE_KIND_ENTRY = 0x43598384;

export const PREVIEW_ENTRY = 0x62f42635;

// What a file is, by the number in its kind entry.
export const FILE_KIND = { city: 3, terrain: 4, starter: 5 };

// A day of the year (1 on 1 January) of a year as [month, day], both from 1: Berlin's record says
// day 40 of 2067 and the game's window 2/9.  The game's year has leap years (its date routine is
// the usual one, SIMCITY.DLL 0x10009511, and the Load window's library has its own copy at
// 0x10024ad3): Farmsville's day 137 of 1904 is 5/16, the day the city opens on.
export function monthAndDay(dayOfYear, year) {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let left = Math.max(0, Math.min(leap ? 365 : 364, dayOfYear - 1));
  let month = 0;
  while (left >= days[month]) {
    left -= days[month];
    month++;
  }
  return [month + 1, left + 1];
}

// Whether a picture's header begins at a place of the record: its first number 2, its size given
// twice alike, and one of the two 16-bit formats.
export function pictureAt(view, at) {
  if (at + 24 > view.byteLength || view.getUint32(at, true) !== 2) {
    return false;
  }
  const format = view.getUint32(at + 16, true);
  return (
    view.getUint32(at + 4, true) === view.getUint32(at + 20, true) && (format === 5 || format === 7)
  );
}

// Reads the record of a city file's bytes: { kind, figures, picture }, where figures is null or
// { population, funds, day, year, mayor, name } and picture null or { w, h, px } (px 0xAABBGGRR).
// Returns null for bytes that are no file of the game's or carry no record.
export function readPreview(bytes) {
  if (!isIXF(bytes)) {
    return null;
  }
  const ixf = new IXF(bytes);
  const record = ixf.entries.find((entry) => entry.type === PREVIEW_ENTRY);
  if (!record || record.length < 16) {
    return null;
  }
  const kindEntry = ixf.entries.find((entry) => entry.type === FILE_KIND_ENTRY);
  const kind = kindEntry && kindEntry.length ? ixf.get(kindEntry)[0] : 0;
  const data = ixf.get(record);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let at = 16;
  let figures = null;
  if (!pictureAt(view, at) && at + 28 <= data.length) {
    const numbers = [0, 4, 12, 16].map((plus) => view.getInt32(at + plus, true));
    at += 20;
    const letters = () => {
      const length = at + 4 <= data.length ? view.getUint32(at, true) : 0;
      at += 4;
      if (at + length > data.length) {
        at = data.length;
        return '';
      }
      let text = '';
      for (let i = 0; i < length; i++) {
        text += String.fromCharCode(data[at + i]);
      }
      at += length;
      return text;
    };
    const mayor = letters();
    const name = letters();
    figures = {
      population: numbers[0] >>> 0,
      funds: numbers[1],
      day: numbers[2],
      year: numbers[3],
      mayor,
      name,
    };
  }
  let picture = null;
  if (pictureAt(view, at)) {
    try {
      picture = decodeUiPicture(data.subarray(at));
    } catch {
      // a record cut short: the figures without the map
    }
  }
  return { kind, figures, picture };
}

// The day of the year (1 on 1 January) of a month and day (both from 1) of a year: monthAndDay
// the other way round.
export function dayOfYear(month, day, year) {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let total = day;
  for (let m = 0; m < month - 1; m++) {
    total += days[m];
  }
  return total;
}

// A city's record written anew, laid out as readPreview reads it: `head` (its 16 bytes), the
// figures ({ population, funds, day, year, mayor, name }) and `picture` (the bytes of the map in
// the interface's layout, or nothing).
export function writePreview(head, figures, picture = new Uint8Array(0)) {
  const letters = (text) => Uint8Array.from(text, (ch) => ch.charCodeAt(0) & 255);
  const mayor = letters(figures.mayor);
  const name = letters(figures.name);
  const out = new Uint8Array(16 + 20 + 4 + mayor.length + 4 + name.length + picture.length);
  const view = new DataView(out.buffer);
  out.set(head.subarray(0, 16));
  [figures.population, figures.funds, 0, figures.day, figures.year].forEach((value, i) => {
    view.setUint32(16 + 4 * i, value >>> 0, true);
  });
  let at = 36;
  for (const text of [mayor, name]) {
    view.setUint32(at, text.length, true);
    out.set(text, at + 4);
    at += 4 + text.length;
  }
  out.set(picture, at);
  return out;
}
