// Where a saved city keeps the police's and the fire service's strike (SIMSERV.DLL: the police
// layer's save 0x1000e581 and the fire layer's 0x1000a619; the strike's day 0x1000fa07, its
// chance 0x1000edf4 and 0x1000af08).  docs/systems/SERVICES-NOTES.md has the rule.
//
// One record of 34 bytes each, type 0x206c6e7c, under the police layer's class 0x00abf2ec and the
// fire layer's 0xa0f42214, instance 0, in every city of the game's:
//
//   u8       a byte of the layer's own
//   u32 u32  two numbers of the layer's own
//   u8       on strike (1) or not (0)
//   u32      the days the strike has lasted: set to 0 when one starts, counted up each day while it
//            lasts and left as it was when it ends (Berlin's police keep 801 after theirs)
//   u32 x 5  five numbers of the layer's own
//
// The other numbers are written back as the file had them.

const STRIKE_TYPE = 0x206c6e7c;

const STRIKE_GROUP = { police: 0x00abf2ec, fire: 0xa0f42214 };

const STRIKE_SIZE = 34;

const STRIKE_ON_AT = 9;

const STRIKE_DAYS_AT = 10;

// The places of the two records in the data: { police: offset, fire: offset }, a department left
// out where the data has no such record.
export function findStrikeRecords(directory, listStart) {
  const out = {};
  if (!directory) {
    return out;
  }
  for (const dept of Object.keys(STRIKE_GROUP)) {
    const entry = directory.find(
      (one) => one.type === STRIKE_TYPE && one.group >>> 0 === STRIKE_GROUP[dept],
    );
    if (!entry) {
      continue;
    }
    let end = listStart;
    for (const other of directory) {
      if (other.offset > entry.offset && other.offset < end) {
        end = other.offset;
      }
    }
    if (end - entry.offset === STRIKE_SIZE) {
      out[dept] = entry.offset;
    }
  }
  return out;
}

// The strikes the file keeps: { police: { on, days }, fire: { on, days } }, a department left out
// where the file keeps none.
export function readStrikes(raw, view, places) {
  const out = {};
  for (const dept of Object.keys(places)) {
    out[dept] = {
      on: raw[places[dept] + STRIKE_ON_AT] !== 0,
      days: view.getUint32(places[dept] + STRIKE_DAYS_AT, true),
    };
  }
  return out;
}

// Writes the strikes into the records, in place: `strikes` { police: days or undefined, fire: ...
// } (the days of a strike that is on).  A department not on strike keeps the days the file had.
export function writeStrikes(raw, view, places, strikes) {
  for (const dept of Object.keys(places)) {
    const days = strikes[dept];
    raw[places[dept] + STRIKE_ON_AT] = days === undefined ? 0 : 1;
    if (days !== undefined) {
      view.setUint32(places[dept] + STRIKE_DAYS_AT, Math.max(0, Math.round(days)) >>> 0, true);
    }
  }
}
