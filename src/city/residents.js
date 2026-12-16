// A city's residents by age as a saved city keeps them: for every age from 0 to 89 the share of the
// people who are that old, their education, their health and their life expectancy, with the grades
// of the schools, colleges and hospitals and the strikes in them.  docs/systems/RESIDENT-NOTES.md describes
// the object and the rules of the game it belongs to.

// The ages the game keeps: 0 to 89.
export const AGES = 90;

// The object's size in a saved city, and the two numbers it starts with.
const SIZE = 1986;
const STARTS = [2, 3000];

// Where its parts are, counted back from its end: three counts of staff, the four tables of one
// 32-bit float for each age, and before them 52 bytes of figures.
const STAFF = 12;
const TABLES = STAFF + 4 * 4 * AGES;
const FIGURES = TABLES + 52;

// The four tables, in the file's order.
const TABLE_NAMES = ['eq', 'hq', 'share', 'life'];

// Finds the residents object among a city's objects: marks[i] is where object i starts, and the
// object's bytes begin 8 further on.  Returns [at, end] of its bytes, or null.
export function findResidents(raw, view, marks) {
  for (let i = 0; i < marks.length; i++) {
    const at = marks[i] + 8;
    const end = i + 1 < marks.length ? marks[i + 1] : raw.length;
    if (
      end - at === SIZE &&
      view.getUint32(at, true) === STARTS[0] &&
      view.getUint32(at + 4, true) === STARTS[1]
    ) {
      return [at, end];
    }
  }
  return null;
}

// Reads the residents object between `at` and `end`:
//   { eq, hq, share, life, trend, grades, out, patients, pupils, students, room, staff }
// The first four are tables of one number for each age: the age's education, its health (what the
// hospitals have added up for it), the share of the people who are that old (the shares add up to
// 1) and its life expectancy in years.  `trend` is where the share of newborns is heading (0 up, 1
// down, 2 neither).  `grades` has the grades of the schools, the colleges and the hospitals, 0 to
// 4 with 4 the best.  `out` has the months each of the three has been on strike, or -1 for those at
// work.  `patients`, `pupils` (school age) and `students` (college age) are counts of people as the
// game last worked them out, `room` the desks, seats and beds and the people the museums and
// libraries serve, and `staff` the teachers, professors and doctors.
export function readResidents(raw, view, at, end) {
  const figures = end - FIGURES;
  const tables = end - TABLES;
  const out = { trend: raw[tables - 1] };
  TABLE_NAMES.forEach((name, n) => {
    const table = (out[name] = new Float32Array(AGES));
    for (let age = 0; age < AGES; age++) {
      table[age] = view.getFloat32(tables + 4 * (n * AGES + age), true);
    }
  });
  const months = (flag, counter) =>
    raw[figures + flag] ? view.getUint32(figures + counter, true) : -1;
  out.out = { school: months(0, 2), college: months(16, 17), health: months(1, 6) };
  out.grades = {
    school: raw[figures + 10],
    college: raw[figures + 21],
    hospital: raw[figures + 11],
  };
  out.patients = view.getUint32(figures + 12, true);
  out.pupils = view.getUint32(figures + 22, true);
  out.students = view.getUint32(figures + 26, true);
  // the desks, seats and beds, and the people the museums and libraries serve
  out.room = {
    school: view.getUint32(figures + 30, true),
    college: view.getUint32(figures + 34, true),
    hospital: view.getUint32(figures + 38, true),
    museum: view.getUint32(figures + 42, true),
    library: view.getUint32(figures + 46, true),
  };
  out.staff = {
    school: view.getUint32(end - 12, true),
    college: view.getUint32(end - 8, true),
    hospital: view.getUint32(end - 4, true),
  };
  return out;
}

// Writes residents back over the object they were read from (the same bytes, so the object keeps
// its size and everything else in it).  `room` may give the desks, seats, beds and the people the
// libraries and museums serve, which the game keeps beside them: { school, college, hospital,
// library, museum }.
export function writeResidents(raw, view, end, residents, room) {
  const figures = end - FIGURES;
  const tables = end - TABLES;
  TABLE_NAMES.forEach((name, n) => {
    for (let age = 0; age < AGES; age++) {
      view.setFloat32(tables + 4 * (n * AGES + age), residents[name][age], true);
    }
  });
  raw[tables - 1] = residents.trend;
  const months = (flag, counter, value) => {
    raw[figures + flag] = value >= 0 ? 1 : 0;
    view.setUint32(figures + counter, Math.max(0, value), true);
  };
  months(0, 2, residents.out.school);
  months(16, 17, residents.out.college);
  months(1, 6, residents.out.health);
  raw[figures + 10] = residents.grades.school;
  raw[figures + 21] = residents.grades.college;
  raw[figures + 11] = residents.grades.hospital;
  view.setUint32(figures + 12, residents.patients, true);
  view.setUint32(figures + 22, residents.pupils, true);
  view.setUint32(figures + 26, residents.students, true);
  if (room) {
    view.setUint32(figures + 30, room.school, true);
    view.setUint32(figures + 34, room.college, true);
    view.setUint32(figures + 38, room.hospital, true);
    view.setUint32(figures + 42, room.museum, true);
    view.setUint32(figures + 46, room.library, true);
  }
  view.setUint32(end - 12, residents.staff.school, true);
  view.setUint32(end - 8, residents.staff.college, true);
  view.setUint32(end - 4, residents.staff.hospital, true);
}
