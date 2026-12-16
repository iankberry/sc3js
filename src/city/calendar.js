// The city's calendar.  A saved city keeps its date as one number, the Julian day number
// astronomers use; these turn that number into a year, month and day of the ordinary calendar and
// back.

// Julian day number -> { y, m, d } in the Gregorian calendar
export function dateOf(day) {
  const a = day + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    y: 100 * b + d - 4800 + Math.floor(m / 10),
    m: m + 3 - 12 * Math.floor(m / 10),
    d: e - Math.floor((153 * m + 2) / 5) + 1,
  };
}

// A year, month and day of the Gregorian calendar -> Julian day number
export function dayOf(year, month, day) {
  const a = Math.floor((14 - month) / 12);
  const years = year + 4800 - a;
  const months = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * months + 2) / 5) +
    365 * years +
    Math.floor(years / 4) -
    Math.floor(years / 100) +
    Math.floor(years / 400) -
    32045
  );
}
