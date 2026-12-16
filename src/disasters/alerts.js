// The red headlines of an emergency under way ("WEATHER ALERT!  Whirlpool Off The Coast Of ...",
// "FIRE!!!", "TORNADO!!!!"): when they go on the ticker and when they come off it.
//
// They are not the disasters' own.  The advisers keep a list of the emergencies the disaster layer
// has registered (SIMADV.DLL: told of each at 0x100132a6, added at 0x100132ce, let go at
// 0x100136db).  As one is added, the list puts up its kind's headline (0x10013eeb), drawn at random
// from the kind's few, unless an emergency of the same kind already has one up: they share it.  As
// one is let go and no other of its kind is left, its headline is taken down (0x10013fe4).  The
// ticker's files give each of these headlines priority 1 and no count of showings (SC3TickerData.INI,
// GoldTickerData.INI: "1,255,0,0,255,0,255,1,0"), so it runs over and over until it is taken down.
// A click on one goes to the next emergency of its kind (0x10013ba0).
//
// Kinds by the key the list keeps them under, in its order of tests; a whirlpool and space junk
// share a key in the game's code (0x64fb51e0), so they share one headline too.
import { between } from './fire.js';
import { mulberry } from '../sim/random.js';

// [table, first, how many] of each kind's headlines ('base' SC3StringsNewstickerTriggered, 'mbe'
// SC3MBEStringsNewstickerTriggered: assets.tickerText).  A fire on a building has four, one in
// brush or trees two (0x10013416: what stands at the fire's tile).
const ALERTS = {
  0x236ba814: ['base', 0x27c, 4], // FIRE!!! on a building
  0x036ba829: ['base', 0x280, 2], // FIRE!!! in brush
  0xa36ba86a: ['base', 0x24b, 3], // EARTHQUAKE!!!
  0x236ba83c: ['base', 0x26c, 3], // RIOTS!!!
  0x636ba85d: ['base', 0x234, 3], // ALIENS!!
  0x036ba84e: ['base', 0x25d, 3], // TORNADO!!!
  0xe47f6914: ['mbe', 0x67, 3], // toxic cloud
  0x64fb51e0: ['mbe', 0x73, 3], // WEATHER ALERT! whirlpool (and space junk's 0x8d, 2)
  0x04fb51ff: ['mbe', 0x7e, 3], // locusts
};

// Space junk's headlines, under the whirlpool's key (0x10013325).
const JUNK_ALERT = ['mbe', 0x8d, 2];

// The key of each kind of emergency.
const ALERT_KEY = {
  building: 0x236ba814,
  brush: 0x036ba829,
  quake: 0xa36ba86a,
  riot: 0x236ba83c,
  ufo: 0x636ba85d,
  tornado: 0x036ba84e,
  toxic: 0xe47f6914,
  whirlpool: 0x64fb51e0,
  junk: 0x64fb51e0,
  locusts: 0x04fb51ff,
  parade: 0xc4c90997,
};

// Methods of Sim (see ./sim.js).
export const alerting = {
  startAlerts(seed) {
    this.alertRnd = mulberry(seed >>> 0);
    // the advisers' list: Map from the emergency (its object, or 'fires') to { key, news }
    this.alertList = new Map();
  },

  // The emergencies registered now, in the order the Emergency menu's Go To goes through them:
  // [{ id, key, kind }].  The fires are one emergency, at the first that burns (wreck.js
  // emergencies); its kind is what stood where it began.
  alertsNow() {
    const now = [];
    if (this.fires.length) {
      const kept = this.alertList && this.alertList.get('fires');
      const kind = kept ? kept.kind : this.fires[0].building ? 'building' : 'brush';
      now.push({ id: 'fires', key: ALERT_KEY[kind], kind });
    }
    for (const riot of this.riots) {
      if (riot.state === 'raging') {
        now.push({ id: riot, key: ALERT_KEY.riot, kind: 'riot' });
      }
    }
    const shown = (list, kind) => {
      for (const storm of list || []) {
        if (storm.shown) {
          now.push({ id: storm, key: ALERT_KEY[kind], kind });
        }
      }
    };
    shown(this.tornadoes, 'tornado');
    shown(this.whirlpools, 'whirlpool');
    shown(this.quakes, 'quake');
    shown(this.toxics, 'toxic');
    shown(this.plagues, 'locusts');
    shown(this.ufos, 'ufo');
    shown(this.junks, 'junk');
    // a parade marching: in the list for Go To, with no red headline of the list's (it puts up
    // its own: parade.js)
    if (this.paradeOn && this.paradeOn()) {
      now.push({ id: this.parade.running, key: ALERT_KEY.parade, kind: 'parade' });
    }
    return now;
  },

  // Brings the advisers' list up to the emergencies of now.  Returns { posted, dropped, reports }:
  // posted and dropped each [[table, number, key]] as the disasters' news (with the kind's key,
  // for a click on it), the headlines to put on the ticker and to take off; reports the Public
  // Safety adviser's reports filed on emergencies let go (reports.js), [{ advice, lost, cost }].
  // The fires' own count starts again with each outbreak.
  alertTick() {
    if (!this.alertList) {
      this.startAlerts(1);
    }
    const posted = [];
    const dropped = [];
    const reports = [];
    const now = this.alertsNow();
    const ids = new Set(now.map((one) => one.id));
    // let go first: an emergency gone takes its kind's headline with it when it was the last, and
    // the Public Safety adviser reports on it
    for (const [id, entry] of [...this.alertList]) {
      if (ids.has(id)) {
        continue;
      }
      this.alertList.delete(id);
      const left = [...this.alertList.values()].some((other) => other.key === entry.key);
      if (!left && entry.news) {
        dropped.push(entry.news);
      }
      const report = this.disasterReport(id, entry);
      if (report) {
        reports.push(report);
      }
      if (id === 'fires') {
        this.fireTally = null;
      }
    }
    for (const one of now) {
      if (this.alertList.has(one.id)) {
        continue;
      }
      const shared = [...this.alertList.values()].find((other) => other.key === one.key);
      let news = shared ? shared.news : null;
      if (!news && one.kind !== 'parade') {
        const [table, first, count] = one.kind === 'junk' ? JUNK_ALERT : ALERTS[one.key];
        news = [table, first + between(this.alertRnd, 0, count), one.key];
        posted.push(news);
      }
      const entry = { key: one.key, kind: one.kind, news };
      if (one.id === 'fires') {
        // where the fires began, for the report (reports.js)
        entry.x = this.fires[0].x;
        entry.y = this.fires[0].y;
      }
      this.alertList.set(one.id, entry);
    }
    return { posted, dropped, reports };
  },
};
