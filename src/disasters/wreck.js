// What the disasters leave, and the clock they hold: a building put in a ruined state, a network
// piece torn away, a building taken off the map, and whether a tornado or a whirlpool is out.
// Used by fire.js, riot.js, tornado.js, whirlpool.js and earthquake.js.
import { HEAP } from '../edit/tables.js';
import { parseIni } from '../formats/settings.js';
import { DESTROYED } from '../sim/rules.js';

// A disaster's figures in SimTune.INI [Tunables]: `table` gives each a key there and the value the
// game's code falls back on.  Returns the figures by name, and `found`, how many the file had.
export function readTunables(assets, table) {
  const tune = parseIni(assets.ini.get('simtune.ini') || []).Tunables;
  const read = { found: 0 };
  for (const name in table) {
    const [key, fallback] = table[name];
    // the file writes some keys with capitals (0x2486090E)
    const v = tune && (tune.get(key) ?? tune.get(key.toUpperCase().replace('0X', '0x')));
    const n = v === undefined ? NaN : parseInt(v, 10);
    if (!isNaN(n)) {
      read.found++;
    }
    read[name] = isNaN(n) ? fallback : n;
  }
  return read;
}

// The settings section of SC3DisasterLayer.ini, by name.
export const disasterIni = (assets) => parseIni(assets.ini.get('sc3disasterlayer.ini') || []);

// The states a ruin is in: "Destroyed" (8), what a tornado leaves, and "Fire Damaged" (16).
const RUIN_STATES = [DESTROYED, 16];

// The warning siren (SIMDSTR.DLL 0x100076a2): false alarms in a row it is still heeded after (the
// count is tested against 2 after it goes up), and what the advisers say after one
// (SIMADV.DLL 0x1001406d): the adviser's headline, and the first of the ticker's three.
const SIREN_HEEDED = 2;
const SIREN_ADVICE = 0xed;
const SIREN_NEWS = 0x263;
const SIREN_NEWS_COUNT = 3;

// What the advisers keep of the last siren (SIMADV.DLL 0x10014015, adviser + 0x13c): nothing (0, as
// at the start and after a hold the siren had a part in is let go), a false alarm heeded (1) or
// not (2), an emergency's siren not heeded (3) or heeded (4).
export const SIREN = { none: 0, falseHeeded: 1, falseUnheeded: 2, unheeded: 3, heeded: 4 };

// Methods of Sim (see ./sim.js).
export const wrecking = {
  // Puts a building in a ruined state (rules.js DESTROYED, fire.js BURNT).  The building keeps its
  // record; the state is written into the record the file gave it, so the city is saved as the game
  // would save it, and the game draws the ruin of its size (SC3BuildingLayer.ini).  What it was
  // worth goes on what the disasters destroyed, for the relief (year-end.js), unless `counted` is
  // false: a power plant that breaks down is the utilities' (SIMUTIL.DLL), not a disaster's.
  ruin(building, state, counted = true) {
    this.afterDisaster();
    if (counted && !this.ruined(building)) {
      this.wrecked(building);
    }
    const st = ((building.st & ~255) | state) >>> 0;
    if (building.recordStart !== undefined) {
      this.city.view.setUint32(building.recordStart + building.stAt, st, true);
    }
    building.st = st;
    // a station that is gone protects nothing
    if (this.svc && this.svc.stations.has(building)) {
      this.svc = null;
    }
  },

  // Does `work` with what it destroys counted against the disaster `by` ({ lost, cost }: how
  // many things, and what they cost, as each of the game's disasters keeps them for the Public
  // Safety adviser's report: reports.js).  Returns what `work` returns.
  wreckingBy(by, work) {
    const was = this.wrecker;
    this.wrecker = by;
    try {
      return work();
    } finally {
      this.wrecker = was;
    }
  },

  // Whether a building is a ruin already, or a heap on a landfill, which nothing wrecks.
  ruined(building) {
    return building.fam === HEAP || RUIN_STATES.includes(building.st & 255);
  },

  // Time does not run backwards, and power, water and people are worked out afresh at the next day
  // or when survey() is called.
  afterDisaster() {
    this.editor.undoStack.length = 0;
    this.editor.redoStack.length = 0;
    this.seen = -1;
    this.folk = null;
  },

  // Wrecks what stands on a tile, as the game's disasters destroy an occupant: a building is left
  // "Destroyed"; a network piece is torn away, at no cost to the city.  Returns 'building',
  // 'piece' or null.
  wreckTile(x, y) {
    const editor = this.editor;
    if (!editor.inside(x, y)) {
      return null;
    }
    const building = editor.buildingAt(x, y);
    if (building) {
      if (this.ruined(building)) {
        return null;
      }
      this.ruin(building, DESTROYED);
      return 'building';
    }
    const piece = editor.pieceAt(x, y);
    if (piece) {
      this.afterDisaster();
      if (this.clearFree([[x, y]])) {
        this.wreckedPiece(piece.id);
        return 'piece';
      }
    }
    return null;
  },

  // Takes a building off the map altogether, with the network pieces under it, at no cost; what it
  // was worth goes on what the disasters destroyed (year-end.js).
  sweepAway(building) {
    this.afterDisaster();
    if (!this.ruined(building)) {
      this.wrecked(building);
    }
    const tiles = [];
    for (let j = 0; j < (building.d || 1); j++) {
      for (let i = 0; i < (building.w || 1); i++) {
        tiles.push([building.x + i, building.y + j]);
      }
    }
    return this.clearFree(tiles) > 0;
  },

  // The bulldozer, for nothing.
  clearFree(tiles) {
    const editor = this.editor;
    const free = editor.free;
    editor.free = true;
    try {
      return editor.bulldoze(tiles);
    } finally {
      editor.free = free;
      editor.undoStack.length = 0;
      editor.redoStack.length = 0;
    }
  },

  // Whether a tornado, a whirlpool or an earthquake is out where it can be seen: the game holds
  // the clock for it.
  stormy() {
    return (
      (this.tornadoes || []).some((t) => t.shown) ||
      (this.whirlpools || []).some((w) => w.shown) ||
      (this.quakes || []).some((q) => q.shown) ||
      (this.plagues || []).some((p) => p.shown) ||
      (this.toxics || []).some((t) => t.shown) ||
      (this.ufos || []).some((u) => u.shown) ||
      (this.junks || []).some((j) => j.shown)
    );
  },

  // ----- the Emergency menu -----
  // Whether the game has an emergency on: something burns, a riot rages, or a storm is in sight.
  // The disaster layer counts the emergencies it has registered (SIMDSTR.DLL [layer + 0x24],
  // registered at 0x10007e6e as a disaster begins, let go at 0x10007ff0 as it ends): while one is,
  // the Emergency menu's Go To Disaster, Dispatch Firefighters and Dispatch Police can be used
  // (0x100096c9, 0x1000971a, 0x100097bc), and fire and police units are taken (0x10008126,
  // 0x10008143).  When each disaster registers is the port's: as it holds the clock.
  emergencyOn() {
    return this.fires.length > 0 || this.raging() || this.stormy();
  },

  // Whether Go To Disaster has somewhere to go: an emergency, or a parade marching (its class is
  // registered with the disaster manager as the disasters are, 0x10021838, but sends no units).
  goToOn() {
    return this.emergencyOn() || this.paradeOn();
  },

  // Where each emergency under way is, as points to go to ({ x, y, lift, key } in tiles, `lift` in
  // steps of land for a swarm or a saucer high up, `key` the kind's in the advisers' list:
  // alerts.js), in the order they came: what the Emergency menu's Go To Disaster goes through, one
  // at a click (SIMADV.DLL 0x10013c50).  The fires are one emergency, at the first that burns.
  emergencies() {
    const points = [];
    const middle = (thing) => ({
      x: thing.x + (thing.w || 1) / 2,
      y: thing.y + (thing.d || 1) / 2,
    });
    for (const { id, key, kind } of this.alertsNow()) {
      let point;
      if (kind === 'building' || kind === 'brush') {
        point = middle(this.fires[0]);
      } else if (kind === 'riot') {
        point = middle(id);
      } else if (kind === 'parade') {
        point = this.paradePoint();
      } else if (kind === 'locusts' || kind === 'ufo') {
        const mover = kind === 'ufo' ? id.saucers && id.saucers[0] : id.swarms && id.swarms[0];
        point = mover ? { x: mover.x, y: mover.y, lift: mover.lift || 0 } : null;
      } else if (kind === 'junk') {
        const piece = id.pieces[id.pieces.length - 1];
        point = piece ? { x: piece.tx, y: piece.ty } : null;
      } else {
        point = { x: id.x, y: id.y };
      }
      if (point) {
        points.push({ ...point, key });
      }
    }
    return points;
  },

  // The fire and police units go home once no emergency is left (and the police units only once
  // no riot is left either): a unit sent during a storm has nothing more to stand by for.
  unitsHome() {
    if (this.emergencyOn()) {
      return;
    }
    this.crews.length = 0;
    if (!this.riots.length) {
      this.squads.length = 0;
    }
  },

  // The Emergency menu's Activate Warning Siren (SC3U.exe 0x412b23 posts 0x8373d754; SIMDSTR.DLL
  // 0x100076a2 takes it).  The siren sounds every time.  Unless it is on already (the disaster
  // layer's own flag, + 0xa4: on from a heeded siren until the hold it had a part in is let go),
  // it is either heeded or it has cried wolf: a siren with no emergency on is a false alarm,
  // counted, and after the second in a row the people no longer heed it (more than SIREN_HEEDED);
  // one sounded for a real emergency starts the count again (after the test, so a real one is
  // unheeded too straight after three false alarms).  A heeded siren holds the clock as for a
  // disaster, for its MaxEmergencyDuration or until the emergency is over; with the clock held
  // for an emergency already, that hold goes on and is the siren's too.  Every siren that is not
  // on already tells the advisers what came of it (message 0x3417e94: emergency or not, heeded or
  // not), which they keep (SIMADV.DLL 0x10014015, + 0x13c: `sirenState`) for the words of the
  // disaster's report (reports.js) and of the hold's end (sirenWords).  Returns { held, real,
  // heeded }, `held` true where the siren began a hold.
  soundSiren() {
    const real = this.emergencyOn();
    if (this.alarm && this.alarm.siren) {
      return { held: false, real, heeded: true };
    }
    if (!real) {
      this.falseAlarms = (this.falseAlarms || 0) + 1;
    }
    const heeded = (this.falseAlarms || 0) <= SIREN_HEEDED;
    if (real) {
      this.falseAlarms = 0;
    }
    // heeded in an emergency, it earns the larger share of relief (year-end.js)
    if (real && heeded) {
      this.sirenWarned();
    }
    this.sirenState = real
      ? heeded
        ? SIREN.heeded
        : SIREN.unheeded
      : heeded
        ? SIREN.falseHeeded
        : SIREN.falseUnheeded;
    if (!heeded) {
      return { held: false, real, heeded };
    }
    if (this.alarm) {
      this.alarm.siren = true;
      return { held: false, real, heeded };
    }
    this.alarm = { ticks: 0, siren: true };
    return { held: true, real, heeded };
  },

  // A tick of the clock the siren holds with no emergency on: let go after the game's longest
  // hold (SIMDSTR.DLL 0x100082b1).  Returns the advisers' words for its end (sirenWords), or null.
  sirenClock() {
    const alarm = this.alarm;
    if (!alarm || !alarm.siren || this.emergencyOn()) {
      return null;
    }
    if (++alarm.ticks > this.holdTicks()) {
      this.alarm = null;
      return this.sirenWords();
    }
    return null;
  },

  // What the advisers say as a hold the siren had a part in is let go (SIMADV.DLL 0x1001406d, on
  // 0x23417ec0): after a false alarm that was heeded, the adviser's headline "Sims Disgruntled By
  // False Alarms..." (Sc3StringsAdvisorTicker 0xed); after one that was not, one of three of the
  // ticker's own (SC3StringsNewstickerTriggered 0x263 to 0x265, drawn at random).  Returns
  // [file, number] as the disasters' news, or null; either way the advisers forget the siren
  // (its state back to 0), so it is said only once.
  sirenWords() {
    const heard = this.sirenState || 0;
    this.sirenState = 0;
    if (heard === SIREN.falseHeeded) {
      return ['advisor', SIREN_ADVICE];
    }
    if (heard === SIREN.falseUnheeded) {
      return ['base', SIREN_NEWS + Math.floor(this.fireRnd() * SIREN_NEWS_COUNT)];
    }
    return null;
  },

  // Whether a storm runs whatever the player has done with the clock: one in sight, or one from
  // the Disasters menu on its way.  The game's storms are its sprites, which move in real time,
  // paused or not (longplay 1: whirlpools turn and drift while the game is paused).  A plague of
  // locusts and a toxic cloud are taken to run so too (an estimate; longplay 1 shows the toxic cloud
  // drifting while paused).  A riot from
  // the menu gathers in the player's own time as well (an estimate: the game's riot counts its ticks in the disaster manager, which was not
  // read for a paused game; without this a riot picked while paused never comes).
  stormsRunning() {
    const on = (storm) => storm.shown || storm.menu;
    return (
      (this.tornadoes || []).some(on) ||
      (this.whirlpools || []).some(on) ||
      (this.quakes || []).some(on) ||
      (this.plagues || []).some(on) ||
      (this.toxics || []).some(on) ||
      (this.ufos || []).some(on) ||
      (this.junks || []).some(on) ||
      (this.riots || []).some((riot) => !riot.self)
    );
  },

  // The clock the storms hold (fire.js holds it for fires, riot.js for riots): held as one comes
  // into sight.  While one is out and nothing burns, the storms count the time held, and let the
  // clock go when the game's longest hold is over; the last storm to go lets it go (stormGone)
  // unless something burns or riots.
  holdClock() {
    if (!this.alarm) {
      this.alarm = { ticks: 0 };
    }
  },
  stormClock() {
    if (!this.alarm || this.fires.length || !this.stormy()) {
      return;
    }
    if (++this.alarm.ticks > this.holdTicks()) {
      this.alarm = null;
    }
  },
  stormGone() {
    if (this.alarm && !this.fires.length && !this.raging() && !this.stormy()) {
      this.alarm = null;
    }
  },
};
