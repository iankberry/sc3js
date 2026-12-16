// A scenario in progress as a city file keeps it: the scenario layer's own record (SCENARIO.DLL
// writes it at 0x10009c3d and reads it back at 0x10008e4f), entry type 0xc3de4d66 (the
// scenario's header's type), group 0, number 0x206c6e7c.  The game writes it only while a
// scenario runs; a city file that carries a scenario's header and no such record starts the
// scenario afresh when it is opened, one with the record carries on from it (0x10007ed0), and an
// .SNR file is always a fresh start.  docs/systems/SCENARIO-NOTES.md, "Saving a scenario in
// progress".
//
// The record, in the order the game writes it (the figures little-endian):
//   u32  minutes             the scenario's minute count (layer +0x58)
//   u32  start month, u32 start year     the date it began on (+0x5c, +0x60)
//   i32 x 512                the script's variables (+0x70)
//   four lists (daily, weekly, monthly, yearly: +0x870, +0x87c, +0x888, +0x894), each a u32
//        count and a key a routine
//   u32  count of the routines being walked (+0x8a0; 1, the main routine, between days), then
//        for the first only: i32 its place less one (the loader moves on one) and its key
//   u32  presenter, u32 mood, u32 adviser (+0x8b0, +0x8b4, +0x8b8)
//   u32  goal count, then a goal: u32 its number, a byte met, u32 table, u32 string
//   u32  rank count, i32 the rank reached (-1 while it runs: +0x8d8), then a rank: u32 its number,
//        u32 table, u32 string
//   key  the results' words, key the greeting's and Scenario Status's words (+0x8dc, +0x8e0):
//        a text's key is { 0x2026960b, table, string }, all three 0 where there are none
//   byte whether the player may change the speed (+0x9a9)
// A key is the three words of a resource key as the game holds one: its number, its type and its
// group (the record's own key is { 0x206c6e7c, 0xc3de4d66, 0 }); a routine's is
// { 0x23dfae5f, 0x23dfae8c, its group }.  **Estimates:** the stream's own sizes (a key as those
// twelve bytes in that order, a true-or-false as one byte) are in the game's file code, which was
// not read; no file the game saved in a scenario was at hand.

import { SCRIPT_VARIABLES } from '../sim/scenario/scenario-script.js';
import { ROUTINE_CLASS, SCENARIO_ENTRY } from './scenario.js';

// Where the record is: { type, group, number } of its entry.
export const STATE_ENTRY = { type: SCENARIO_ENTRY.header, group: 0, number: 0x206c6e7c };

// The number a text's key carries (the scenario's text tables' strings: 0x10015540).
const TEXT_KEY = 0x2026960b;

// Writes the record for `state` (ScenarioScript.saveState): Uint8Array.
export function packScenarioState(state) {
  const words = [];
  const u32 = (n) => words.push({ n: n >>> 0, size: 4 });
  const byte = (n) => words.push({ n: n ? 1 : 0, size: 1 });
  const key = (number, type, group) => {
    u32(number);
    u32(type);
    u32(group);
  };
  const routine = (group) => key(ROUTINE_CLASS, SCENARIO_ENTRY.routine, group);
  const text = (t) => (t ? key(TEXT_KEY, t.table, t.number) : key(0, 0, 0));
  u32(state.minutes);
  u32(state.start.m);
  u32(state.start.y);
  for (let k = 0; k < SCRIPT_VARIABLES; k++) {
    u32(state.vars[k] | 0);
  }
  for (let period = 0; period < 4; period++) {
    const list = state.lists[period] || [];
    u32(list.length);
    list.forEach(routine);
  }
  u32(1);
  u32(state.at - 1);
  routine(state.main);
  u32(state.presenter.id);
  u32(state.mood);
  u32(state.presenter.adviser ? 1 : 0);
  u32(state.goals.length);
  for (const goal of state.goals) {
    u32(goal.goal);
    byte(goal.met);
    u32(goal.table);
    u32(goal.number);
  }
  u32(state.ranks.length);
  u32(state.over ? state.over : -1);
  for (const rank of state.ranks) {
    u32(rank.rank);
    u32(rank.table);
    u32(rank.number);
  }
  text(state.results);
  text(state.dialog);
  byte(state.free);
  const size = words.reduce((sum, w) => sum + w.size, 0);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let at = 0;
  for (const w of words) {
    if (w.size === 4) {
      view.setUint32(at, w.n, true);
    } else {
      out[at] = w.n;
    }
    at += w.size;
  }
  return out;
}

// Reads the record back from its bytes: the state as ScenarioScript.saveState gives it, or null
// where the bytes end too soon or a key is not one this reads.
export function unpackScenarioState(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  let short = false;
  const u32 = () => {
    if (at + 4 > bytes.length) {
      short = true;
      return 0;
    }
    const n = view.getUint32(at, true);
    at += 4;
    return n;
  };
  const i32 = () => u32() | 0;
  const byte = () => {
    if (at + 1 > bytes.length) {
      short = true;
      return 0;
    }
    return bytes[at++];
  };
  let strange = false;
  const routine = () => {
    const number = u32();
    const type = u32();
    const group = u32();
    if (number !== ROUTINE_CLASS || type !== SCENARIO_ENTRY.routine) {
      strange = true;
    }
    return group;
  };
  const text = () => {
    const number = u32();
    const table = u32();
    const string = u32();
    if (!number && !table && !string) {
      return null;
    }
    if (number !== TEXT_KEY) {
      strange = true;
    }
    return { table, number: string };
  };
  const minutes = u32();
  const m = u32();
  const state = { minutes, start: { y: u32(), m } };
  state.vars = new Int32Array(SCRIPT_VARIABLES);
  for (let k = 0; k < SCRIPT_VARIABLES; k++) {
    state.vars[k] = i32();
  }
  state.lists = [];
  for (let period = 0; period < 4; period++) {
    const list = [];
    for (let n = u32(); n > 0 && !short; n--) {
      list.push(routine());
    }
    state.lists.push(list);
  }
  // the routines being walked: the game writes how many and the first alone
  const walking = u32();
  state.at = 0;
  state.main = -1;
  if (walking > 0) {
    state.at = i32() + 1;
    state.main = routine();
  }
  state.presenter = { id: u32() };
  state.mood = i32();
  state.presenter.adviser = u32() === 1;
  state.goals = [];
  for (let n = u32(); n > 0 && !short; n--) {
    const goal = i32();
    const met = byte();
    state.goals.push({ goal, met, table: u32(), number: i32() });
  }
  state.ranks = [];
  const ranks = u32();
  const over = i32();
  state.over = over > 0 ? over : 0;
  for (let n = ranks; n > 0 && !short; n--) {
    state.ranks.push({ rank: i32(), table: u32(), number: i32() });
  }
  state.results = text();
  state.dialog = text();
  state.free = byte() !== 0;
  return short || strange ? null : state;
}

// The record's entry in a city file (formats/ixf.js IXF), or null.
export const stateEntryOf = (ixf) =>
  ixf.entries.find(
    (entry) =>
      entry.type === STATE_ENTRY.type &&
      entry.group === STATE_ENTRY.group &&
      entry.number === STATE_ENTRY.number,
  ) || null;

// The scenario in progress a city file keeps, or null where it keeps none.
export function readScenarioState(ixf) {
  const entry = stateEntryOf(ixf);
  return entry ? unpackScenarioState(ixf.get(entry)) : null;
}
