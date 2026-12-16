// Checks the Public Safety adviser's reports on disasters and warnings of them without a browser
// (disasters/reports.js, docs/ui/ADVISER-TOPICS-NOTES.md "Disaster reports"):
//  1. The words: every report's heading and message is in the game's tables (the toxic cloud's
//     and space junk's in the later edition's), the reports that give figures ask for %X% and %Y%,
//     and the names a topic keeps are packed and read back as the game's files keep them (the
//     fire's report in A Better Betterfeld and Seoul: %X% a number, 1, and %Y% a sum of money).
//  2. A tornado let go: the report by what the advisers kept of the siren (none 0x90, heeded
//     0x8f, not believed 0xec), filed only where it destroyed something, with %X% the things it
//     destroyed and %Y% what they cost, both what the disasters' count for the relief went up by.
//  3. The other kinds: the UFO (0xea none), the toxic cloud (0x191 none; nothing after a siren not
//     heeded), space junk (0x19b, 0x19a heeded), the whirlpool (0x194), the earthquake by its
//     class and the ordinance, the riot (0x96, only with no police there), the fire (0x9a, only
//     under the adviser's FIRE_COVERAGE_CUTOFF of fire cover, %X% 1).
//  4. The siren with an emergency on and the clock held already: heeded, kept by the advisers as
//     heeded (4), the relief's larger share earned; the hold goes on.
//  5. The Safety rules' end: the toxic cloud's warning (0x193) and space junk's (0x199) are filed
//     whatever the city's size, by the disaster layer's likelihoods.
//  6. The adviser window's words: the figures put in, money as the game writes it.
// The game's words are named by table and number, never quoted.
// usage: node checks/checkreports.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { packTopicNames, readTopicNames } from '../src/city/adviser-lists.js';
import { SIREN } from '../src/disasters/wreck.js';
import { Editor } from '../src/edit/editor.js';
import { money } from '../src/edit/tables.js';
import { putTopicNames } from '../src/game/advisers/adviser-layout.js';
import { UiArt } from '../src/gameui/art.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker, cityFiles } from './kit.mjs';

const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failed = 0;
const check = checker('columns', () => failed++);
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|snr)$/i);
const named = (word) => files.find((f) => path.basename(f).startsWith(word));
const open = (word, seed = 7) => {
  const city = new City(new Uint8Array(fs.readFileSync(named(word))));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed });
  sim.survey();
  return { city, editor, sim };
};
const art = new UiArt();
const TEXT = 'Apps/Res/Text/ENGLISH';
for (const name of fs.readdirSync(path.join(root, TEXT))) {
  const file = 'game/' + TEXT + '/' + name;
  if (UiArt.wants(file)) {
    art.addFile(file, new Uint8Array(fs.readFileSync(path.join(root, TEXT, name))));
  }
}
const heading = (n) => art.text('sc3stringsadvisorheading', n);
const message = (n) => art.text('sc3stringsadvisormessage', n);

// One tick of the disasters as the game page runs it (app/disasters.js): the red headlines and the
// reports as emergencies are let go, then what the advisers say of the siren as a hold is let go.
const tick = (sim) => {
  const held = sim.clockHeld();
  sim.riotTick();
  sim.fireTick();
  sim.tornadoTick();
  sim.whirlTick();
  sim.quakeTick();
  sim.locustTick();
  sim.toxicTick();
  sim.ufoTick();
  sim.junkTick();
  const over = sim.sirenClock();
  sim.unitsHome();
  sim.reliefCheck();
  sim.stormClock();
  const alerts = sim.alertTick();
  const said = over || (held && !sim.clockHeld() ? sim.sirenWords() : null);
  return { reports: alerts.reports, said };
};
// Ticks until `done(sim)`; returns the reports filed meanwhile.
const until = (sim, done, most = 20000) => {
  const reports = [];
  for (let n = 0; n < most && !done(sim); n++) {
    reports.push(...tick(sim).reports);
  }
  reports.push(...tick(sim).reports);
  return reports;
};
// The Safety adviser's topic of a number, or null.
const topicOf = (sim, advice) => sim.topics.safety.find((one) => one.advice === advice) || null;
const marksOf = (topic) =>
  Object.fromEntries(readTopicNames(topic && topic.names).map((one) => [one.name, one]));
// Brings a storm into sight with the menu's warning-free start.
const inSight = (sim, list) => until(sim, () => list.some((one) => one.shown), 2000);

// ----- 1. the words -----
{
  const figured = [0x8c, 0x8f, 0x90, 0x93, 0x96, 0xbe, 0xc0, 0xc1, 0xc3, 0xea, 0xeb, 0xec];
  const later = [0x191, 0x192, 0x19a, 0x19b];
  const all = [...figured, ...later, 0x8d, 0x9a, 0x194, 0x193, 0x199];
  check(
    all.every((n) => heading(n) && message(n)),
    'every report and warning has its heading and message',
    all.filter((n) => !heading(n) || !message(n)).map((n) => n.toString(16)),
  );
  check(
    later.every((n) => !art.texts.get('sc3stringsadvisormessage').get(n)),
    "the toxic cloud's and space junk's are only in the later edition's tables",
  );
  check(
    [...figured, ...later].every((n) => /%X%/.test(message(n)) && /%Y%/.test(message(n))),
    'the reports with figures ask for %X% and %Y%',
    [...figured, ...later].filter((n) => !/%X%/.test(message(n))).map((n) => n.toString(16)),
  );
  const names = [
    { kind: 2, name: '%X%', first: 0, second: 0, value: 1178 },
    { kind: 3, name: '%Y%', first: 0, second: 0, value: 66053 },
  ];
  const packed = packTopicNames(names);
  check(
    packed.count === 2 &&
      packed.bytes.length === 46 &&
      JSON.stringify(readTopicNames(packed)) === JSON.stringify(names),
    'names packed are read back the same (20 bytes and the mark each)',
    packed,
  );
  const kept = [];
  for (const word of ['A Better Betterfeld', 'Seoul, Korea']) {
    const city = new City(new Uint8Array(fs.readFileSync(named(word))));
    const topic = city.adviserLists.safety.topics.find((one) => one.advice === 0x9a);
    const marks = marksOf(topic);
    kept.push([word, marks['%X%'] && marks['%X%'].value, marks['%Y%'] && marks['%Y%'].value]);
    check(
      topic &&
        marks['%X%'].kind === 2 &&
        marks['%X%'].value === 1 &&
        marks['%Y%'].kind === 3 &&
        JSON.stringify(packTopicNames(readTopicNames(topic.names)).bytes) ===
          JSON.stringify(topic.names.bytes),
      word + ": the game's fire report keeps %X% a number, 1, and %Y% money",
      kept[kept.length - 1],
    );
  }
}

// ----- 2. a tornado -----
// a tornado from the menu in a built-up city, run till it goes; the siren as `siren` says
const tornadoRun = (siren) => {
  const { sim } = open('Madrid', 11);
  if (siren === 'unheeded') {
    // three false alarms in a row, each hold let go: the people stop listening
    for (let n = 0; n < 3; n++) {
      sim.soundSiren();
      sim.alarm = null;
    }
  }
  const tornado = sim.startTornado(false);
  inSight(sim, sim.tornadoes);
  if (siren) {
    sim.soundSiren();
  }
  // what the disasters' count for the relief went up by meanwhile (it is paid and cleared as the
  // last is let go)
  let damage = 0;
  const counted = sim.wreckCounted.bind(sim);
  sim.wreckCounted = (cost) => {
    damage += cost;
    counted(cost);
  };
  const reports = until(sim, () => !sim.tornadoes.length);
  return { sim, tornado, reports, damage };
};
{
  const plain = tornadoRun(null);
  const { sim, tornado, reports } = plain;
  const topic = topicOf(sim, 0x90);
  const marks = marksOf(topic);
  check(tornado.lost > 0 && tornado.cost > 0, 'a tornado in Madrid destroys things, at a cost', [
    tornado.lost,
    tornado.cost,
    tornado.wrecked,
  ]);
  check(
    tornado.lost === tornado.wrecked.buildings + tornado.wrecked.pieces,
    'its count is every building and piece it wrecked',
    [tornado.lost, tornado.wrecked],
  );
  check(
    reports.length === 1 &&
      reports[0].advice === 0x90 &&
      topic &&
      topic.renew &&
      topic.keep &&
      topic.life === 6 &&
      sim.adviceNews.posted.some((one) => one.adviser === 'safety' && one.advice === 0x90),
    'let go without a siren: report 0x90, a renewing topic of life 6, its headline posted',
    reports,
  );
  check(
    marks['%X%'] &&
      marks['%X%'].value === tornado.lost &&
      marks['%Y%'].value === tornado.cost &&
      tornado.cost === plain.damage,
    "%X% and %Y% are the tornado's count and cost, what the relief counted too",
    [marks, plain.damage],
  );
  check(sim.sirenState === SIREN.none, 'no siren: the advisers keep none', sim.sirenState);
  const warned = tornadoRun('heeded');
  check(
    warned.reports.length === 1 && warned.reports[0].advice === 0x8f,
    'the siren heeded while it was out: report 0x8f',
    warned.reports,
  );
  check(
    warned.sim.sirenState === SIREN.none,
    'the siren is forgotten as the hold is let go, after the report',
    warned.sim.sirenState,
  );
  const ignored = tornadoRun('unheeded');
  check(
    ignored.reports.length === 1 && ignored.reports[0].advice === 0xec,
    'the siren after three false alarms: report 0xec',
    ignored.reports,
  );
  // a tornado that destroys nothing files nothing
  const { sim: calm } = open('Madrid', 11);
  const none = calm.startTornado(false);
  inSight(calm, calm.tornadoes);
  calm.wreckTile = () => null;
  const quiet = until(calm, () => !calm.tornadoes.length);
  check(
    !quiet.length && !none.lost && !topicOf(calm, 0x90),
    'one that destroys nothing files no report',
    quiet,
  );
}

// ----- 3. the other kinds -----
{
  // the UFO
  const { sim } = open('Madrid', 5);
  const ufo = sim.startUfo(false);
  const reports = until(sim, () => !sim.ufos.length);
  check(
    ufo.lost > 0
      ? reports.length === 1 && reports[0].advice === 0xea && reports[0].lost === ufo.lost
      : !reports.length,
    'the UFO: report 0xea where it destroyed something (none where it did not)',
    [ufo.lost, ufo.cost, reports],
  );
}
{
  // the toxic cloud, without a siren and after one not heeded
  const run = (unheeded) => {
    const { sim } = open('Madrid', 5);
    if (unheeded) {
      for (let n = 0; n < 3; n++) {
        sim.soundSiren();
        sim.alarm = null;
      }
    }
    const toxic = sim.startToxicCloud(false, 5);
    inSight(sim, sim.toxics);
    if (unheeded) {
      sim.soundSiren();
    }
    return { toxic, reports: until(sim, () => !sim.toxics.length), sim };
  };
  const plain = run(false);
  check(
    plain.toxic.lost > 0 &&
      plain.reports.length === 1 &&
      plain.reports[0].advice === 0x191 &&
      plain.reports[0].lost === plain.toxic.lost &&
      plain.toxic.lost >= plain.toxic.wrecked + plain.toxic.abandoned,
    'the toxic cloud: report 0x191, counting all its drops landed on (as many as it wrecked and ' +
      'emptied, or more)',
    [plain.toxic.lost, plain.toxic.wrecked, plain.toxic.abandoned, plain.reports],
  );
  const ignored = run(true);
  check(
    ignored.toxic.lost > 0 && !ignored.reports.length && !topicOf(ignored.sim, 0x191),
    'after a siren not heeded, the toxic cloud files nothing',
    ignored.reports,
  );
}
{
  // space junk, without a siren and heeded
  const run = (heeded) => {
    const { sim } = open('Madrid', 3);
    const junk = sim.startJunk(false, 0.9);
    if (heeded) {
      until(sim, () => sim.emergencyOn(), 2000);
      sim.soundSiren();
    }
    return { junk, reports: until(sim, () => !sim.junks.length) };
  };
  const plain = run(false);
  const warned = run(true);
  check(
    (plain.junk.lost > 0
      ? plain.reports.length === 1 && plain.reports[0].advice === 0x19b
      : !plain.reports.length) &&
      (warned.junk.lost > 0
        ? warned.reports.length === 1 && warned.reports[0].advice === 0x19a
        : !warned.reports.length),
    'space junk: 0x19b without the siren, 0x19a heeded',
    [plain.junk.lost, plain.reports, warned.junk.lost, warned.reports],
  );
}
{
  // a whirlpool in a city with a seaport (it swallows ships' piers and the like)
  let shown = null;
  for (const word of ['Liverpool', 'Seoul', 'London', 'Sacramento', 'Madison']) {
    const { sim } = open(word, 9);
    const whirl = sim.startWhirlpool(false);
    if (!whirl) {
      continue;
    }
    const reports = until(sim, () => !sim.whirlpools.length);
    check(
      whirl.lost > 0
        ? reports.length === 1 && reports[0].advice === 0x194 && reports[0].lost === whirl.lost
        : !reports.length,
      word + ': the whirlpool files 0x194 only where it swallowed something',
      [whirl.lost, reports],
    );
    shown = shown || (whirl.lost > 0 ? word : null);
  }
  check(true, 'a whirlpool that swallowed something: ' + (shown || 'none in these cities'));
}
{
  // the earthquake: by its class, and the ordinance
  for (const prepared of [false, true]) {
    const { sim } = open('Madrid', prepared ? 13 : 17);
    sim.enacted = (key) => prepared && key === 'quake';
    const quake = sim.startQuake(false);
    const reports = until(sim, () => !sim.quakes.length);
    const want = { 1: [0x8c, 0x8d], 2: [0xc0, 0xc1], 3: [0xbe, 0xc3] }[quake.kind][
      prepared ? 1 : 0
    ];
    const topic = topicOf(sim, want);
    check(
      quake.lost > 0
        ? reports.length === 1 &&
            reports[0].advice === want &&
            topic.slot === 0x8330844f &&
            topic.life === 12
        : !reports.length,
      'an earthquake of class ' +
        quake.kind +
        (prepared ? ' with' : ' without') +
        ' the ordinance: report 0x' +
        want.toString(16),
      [quake.lost, quake.cost, reports],
    );
  }
}
{
  // the riot: reported only where the police had no cover at all (Farmsville's police reach the
  // riot; then the same riot with the cover taken away)
  const run = (bare) => {
    const { sim } = open('Farmsville', 5);
    if (bare) {
      sim.policeAt = () => 0;
    }
    const riot = sim.startRiot(false);
    const covered = sim.policeAt(Math.floor(riot.x), Math.floor(riot.y));
    return { riot, covered, reports: until(sim, () => !sim.riots.length) };
  };
  const policed = run(false);
  const bare = run(true);
  check(
    policed.covered > 0 && policed.riot.cost > 0 && !policed.reports.length,
    'a riot the police reach: no report',
    [policed.covered, policed.riot.cost],
  );
  check(
    bare.reports.length === 1 &&
      bare.reports[0].advice === 0x96 &&
      bare.reports[0].lost === 0 &&
      bare.reports[0].cost === bare.riot.cost &&
      bare.riot.cost > 0,
    'one with no police there: 0x96, %X% 0 (as the game counts), %Y% its cost',
    bare.reports,
  );
}
{
  // a fire, under the adviser's cover cut-off and over it
  const run = (cover) => {
    const { sim } = open('Madrid', 5);
    sim.protection = () => cover;
    sim.startFire();
    const reports = until(sim, () => !sim.fires.length);
    return { sim, reports };
  };
  const bare = run(0);
  const topic = topicOf(bare.sim, 0x9a);
  const marks = marksOf(topic);
  check(
    bare.reports.length === 1 && bare.reports[0].advice === 0x9a && marks['%X%'].value === 1,
    'a fire with no cover: report 0x9a, %X% 1',
    bare.reports,
  );
  const covered = run(30);
  check(!covered.reports.length, 'a fire with the cut-off of cover (30): no report');
}

// ----- 4. the siren with an emergency on -----
{
  const { sim } = open('Farmsville');
  sim.startFire();
  const alarm = sim.alarm;
  const heard = sim.soundSiren();
  check(
    heard.heeded &&
      !heard.held &&
      heard.real &&
      sim.alarm === alarm &&
      alarm.siren &&
      sim.warned &&
      sim.sirenState === SIREN.heeded,
    'heeded with the clock held for a fire: the hold goes on, the relief earned, kept as heeded',
    [heard, sim.sirenState, sim.warned],
  );
  const again = sim.soundSiren();
  check(
    again.heeded && !again.held && sim.sirenState === SIREN.heeded && !sim.falseAlarms,
    'sounded again while it is on, it changes nothing',
    again,
  );
}

// ----- 5. the warnings -----
{
  const { sim } = open('Farmsville');
  const pop = sim.population ? sim.population() : 0;
  sim.toxicScore = () => sim.toxicSettings.threshold + 1;
  sim.toxicMonths = Math.trunc(sim.toxicSettings.gap * 0.8);
  sim.startJunk(false, 0.5);
  sim.adviserMonth();
  check(
    !!topicOf(sim, 0x193) && topicOf(sim, 0x193).slot === 0xd9fddf6d,
    "the toxic cloud's warning (0x193) at four fifths of the months due, over the threshold",
    pop,
  );
  check(
    !!topicOf(sim, 0x199) && topicOf(sim, 0x199).slot === 0x1a4a387f,
    "space junk's warning (0x199) while junk is under way",
  );
  const { sim: early } = open('Farmsville');
  early.toxicScore = () => early.toxicSettings.threshold + 1;
  early.toxicMonths = Math.trunc(early.toxicSettings.gap * 0.8) - 1;
  early.adviserMonth();
  check(
    !topicOf(early, 0x193) && !topicOf(early, 0x199),
    'a month sooner, and with no junk, neither',
  );
}

// ----- 6. the window's words -----
{
  const text = message(0x90);
  const names = readTopicNames(
    packTopicNames([
      { kind: 2, name: '%X%', value: 1234 },
      { kind: 3, name: '%Y%', value: 56789 },
    ]),
  );
  const out = putTopicNames(text, names, money);
  check(
    !/%X%|%Y%/.test(out) && out.includes('1,234') && out.includes('$56,789'),
    "the figures go into the words, the cost as the game's money ($ is its simoleon)",
  );
}

console.log(failed ? failed + ' FAILED' : 'all passed');
process.exit(failed ? 1 : 0);
