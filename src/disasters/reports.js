// The Public Safety adviser's report on a disaster that is over ("Report On Tornado Damage": "%X%
// buildings were damaged or destroyed, at a cost of %Y%").
//
// The advisers file it as the disaster is let go from their list of emergencies (SIMADV.DLL
// 0x100136db, alerts.js alertTick), by the disaster's kind (its class's +0x20), with words picked
// by what they kept of the last warning siren (+0x13c, wreck.js sirenState).  Most kinds file only
// where the disaster destroyed something (its +0x30, the count); the earthquake's words go by its
// class and by the Earthquake Preparedness ordinance, the riot's and the fire's only where the
// police or the fire department did not cover the place.  Each is filed as a topic that renews
// (0x1001da74), and two names go into its words (0x10013a9c): %X% the count (a number) and %Y%
// what it cost (a sum of money), the disaster's +0x30 and +0x34.
//
// What each counts (SIMDSTR.DLL): the tornado, the UFO, the earthquake, space junk and the
// whirlpool one for each thing they destroy and what the layer gives as its demolition cost
// (year-end.js wreckCounted, by wreck.js wreckingBy), space junk one more for each fire it sets;
// the toxic cloud one for each thing a drop lands on, destroyed or not (toxic.js toxicRain); the
// fire 1 (its +0x30 is whether its +0x38 is set: the game's files keep 1 in the fire's report
// even where it cost nothing, A Better Betterfeld.SNR), and what it burnt; the riot nothing (its
// count is set only as it is made), its cost five a tick it rages (riot.js).
import { packTopicNames } from '../city/adviser-lists.js';
import { TOPIC } from '../sim/advisers/advisers.js';
import { SIREN } from './wreck.js';

// The Public Safety adviser's slots for the riot's and the earthquake's reports.
const RIOT_SLOT = 0x83277afd;
const QUAKE_SLOT = 0x8330844f;

// The report on each kind by what the advisers kept of the siren (SIREN): the topic, or none
// where the kind files nothing after such a siren.
const REPORT_BY_SIREN = {
  // Report On Tornado Damage: not warned, warned but no longer believed, warned in time
  tornado: { [SIREN.none]: 0x90, [SIREN.unheeded]: 0xec, [SIREN.heeded]: 0x8f },
  // Report On Alien Attack / Report On UFO Attack, the same three
  ufo: { [SIREN.none]: 0xea, [SIREN.unheeded]: 0xeb, [SIREN.heeded]: 0x93 },
  // Report On Toxic Cloud Damage (the later edition's): not warned, warned in time
  toxic: { [SIREN.none]: 0x191, [SIREN.heeded]: 0x192 },
};

// The earthquake's report by its class (1 to 3: SIMDSTR.DLL 0x10002846), without the ordinance
// and with it.
const QUAKE_REPORTS = { 1: [0x8c, 0x8d], 2: [0xc0, 0xc1], 3: [0xbe, 0xc3] };

// The riot's report (no police there), the fire's (the fire department did not cover it), the
// whirlpool's, and space junk's (warned in time, or not).
const RIOT_REPORT_ADVICE = 0x96;
const FIRE_REPORT_ADVICE = 0x9a;
const WHIRLPOOL_REPORT_ADVICE = 0x194;
const JUNK_REPORT_ADVICE = { warned: 0x19a, not: 0x19b };

// Methods of Sim (see ../sim/sim.js).
export const reporting = {
  // Files the report on an emergency let go (alerts.js): `id` the emergency (a disaster's object,
  // or 'fires'), `entry` what the advisers' list kept of it ({ kind, x, y } for the fires: where
  // they began).  Returns { advice, lost, cost } as filed, or null for none.
  disasterReport(id, entry) {
    if (!this.topics || !this.topics.safety) {
      return null;
    }
    const report = this.reportFor(id, entry);
    if (!report) {
      return null;
    }
    const { advice, slot, life, lost, cost } = report;
    this.fileTopic('safety', advice, slot, life, TOPIC.renewing);
    const topic = this.topics.safety.find((one) => one.advice === advice);
    if (topic) {
      topic.names = packTopicNames([
        { kind: 2, name: '%X%', value: lost },
        { kind: 3, name: '%Y%', value: cost },
      ]);
    }
    return { advice, lost, cost };
  },

  // The report an emergency let go calls for: { advice, slot, life, lost, cost }, or null.
  reportFor(id, entry) {
    const siren = this.sirenState || SIREN.none;
    const counted = (thing) => ({
      lost: (thing && thing.lost) || 0,
      cost: (thing && thing.cost) || 0,
    });
    switch (entry.kind) {
      case 'tornado':
      case 'ufo':
      case 'toxic': {
        const { lost, cost } = counted(id);
        const advice = REPORT_BY_SIREN[entry.kind][siren];
        if (!lost || !advice) {
          return null;
        }
        return { advice, slot: 0, life: entry.kind === 'tornado' ? 6 : 8, lost, cost };
      }
      case 'whirlpool':
      case 'junk': {
        const { lost, cost } = counted(id);
        if (!lost) {
          return null;
        }
        const advice =
          entry.kind === 'whirlpool'
            ? WHIRLPOOL_REPORT_ADVICE
            : siren === SIREN.heeded
              ? JUNK_REPORT_ADVICE.warned
              : JUNK_REPORT_ADVICE.not;
        return { advice, slot: 0, life: 8, lost, cost };
      }
      case 'quake': {
        const { lost, cost } = counted(id);
        const pair = QUAKE_REPORTS[id.kind];
        if (!lost || !pair) {
          return null;
        }
        const prepared = this.enacted ? !!this.enacted('quake') : false;
        return { advice: pair[prepared ? 1 : 0], slot: QUAKE_SLOT, life: 12, lost, cost };
      }
      case 'riot': {
        // the last riot, where the police had no cover at all (the police layer's +0x34)
        const left = [...this.alertList.values()].some((other) => other.kind === 'riot');
        if (left || Math.trunc(this.policeAt(Math.floor(id.x), Math.floor(id.y))) !== 0) {
          return null;
        }
        return {
          advice: RIOT_REPORT_ADVICE,
          slot: RIOT_SLOT,
          life: 6,
          lost: 0,
          cost: id.cost || 0,
        };
      }
      case 'building':
      case 'brush': {
        // the fires, where they began had less fire cover than the adviser's FIRE_COVERAGE_CUTOFF
        const tally = this.fireTally || { lost: 0, cost: 0 };
        const cutoff = this.adviceSettings['advisor-publicsafety.ini'].FIRE_COVERAGE_CUTOFF;
        if (entry.x === undefined || this.protection(entry.x, entry.y) >= cutoff) {
          return null;
        }
        return {
          advice: FIRE_REPORT_ADVICE,
          slot: 0,
          life: 6,
          lost: 1,
          cost: tally.cost,
        };
      }
      default:
        return null;
    }
  },
};
