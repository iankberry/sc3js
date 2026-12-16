// Checks the news ticker and the adviser's window of the game page without a browser
// (game/news/newscast.js, game/advisers/adviser-layout.js; docs/ui/ADVISER-TICKER-NOTES.md).
//  1. Every invention has its adviser, its headline, heading and message in the game's tables,
//     read whole (the advisers' tables give a length four short in their index), and a line in
//     SC3TickerData.INI: priority 4, green, underlined, shown twice.
//  2. The pictures: each adviser's strip of five faces in the mood the message asks for, or the
//     plain one; each topic's picture 118 by 110 where the game has one.
//  3. The window as on film: where it opens on 1920 x 1080, the heading's width in MAIN10, the
//     film's message cut into the film's lines; every invention's words fit on the paper.
//  4. Which headline comes next, by the game's rules: a filler when nothing waits; an adviser's
//     headline twice with a filler between; five in a row at the most; priority 1 again and again;
//     the oldest pushed out of a full queue; too old for its queue, dropped; an old headline of
//     priority 4 before priority 3.
//  5. The names put into the words; a neighbour asked for where there is none.
//  6. The advisers' lists of topics (sim/advisers/advisers.js), by SIMADV.DLL's rules: a topic
//     filed again is kept, one that renews is filed afresh, a new topic takes its slot from
//     another; a plain topic not heard again is taken off with its headline; a kept one and an
//     invention lose their headline when their life is over and stay; one that renews goes; reading
//     a topic takes its headline off; a plain topic of some life read comes back on the ticker when
//     its life passes; 0xf9 names the garbage deal's neighbour and is worded again at every look.
//  7. The advisers' lines in SC3TickerData.INI: each has its headline, heading and message (twelve
//     in the later edition's tables), and the colours and priorities the notes give.
//  8. The advisers look at saved cities for two months: every one of the seven files something,
//     every topic posted has its words (and its line, where it has a headline), and the second
//     look posts fewer.
//  9. The lists in the city files (city/adviser-lists.js, city/directory.js): every file of the
//     game's has its seven, read to the last byte and packed back the same; a file written with
//     other topics has its list of records rewritten and every other record as it was; a city
//     opens with its unread topics on the ticker and without the read ones, and what it saves
//     is what it opens with.
// 10. The rules against the game's own: what each adviser says of the game's cities as they
//     open, beside the list the game saved in the file.
// The game's words are named by table and number, never quoted.
// usage: node checks/checkadvisers.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ADVISER_AT,
  ADVISER_PEOPLE,
  PLAIN_MOOD,
  adviserLines,
  adviserOpensAt,
  adviserTopic,
  facePicture,
  putNames,
} from '../src/game/advisers/adviser-layout.js';
import {
  ADVISOR_TICKER,
  NEWS_FILLERS,
  Newscast,
  TICKER_DATA,
  newsKey,
  newsStamp,
  readTickerData,
} from '../src/game/news/newscast.js';
import { UI_FILE, UiArt } from '../src/gameui/art.js';
import { Paint } from '../src/gameui/paint.js';
import { ADVISER_ORDER, readAdviserList } from '../src/city/adviser-lists.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { ADVISER_KEYS, INVENTION_LIFE, TOPIC, advising } from '../src/sim/advisers/advisers.js';
import { readInventions } from '../src/sim/advisers/inventions.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let failed = 0;
const check = checker('json', () => failed++);

const assets = loadAssets(GAME);
const art = new UiArt();
for (const folder of ['Apps/Res/Text/ENGLISH', 'Apps/Res/UI/Shared']) {
  for (const name of fs.readdirSync(path.join(GAME, folder))) {
    const file = 'game/' + folder + '/' + name;
    if (UiArt.wants(file)) {
      art.addFile(file, new Uint8Array(fs.readFileSync(path.join(GAME, folder, name))));
    }
  }
}
const paint = new Paint(art);
const ini = assets.ini;
const data = readTickerData(TICKER_DATA.map((name) => ini.get(name) || []));
const wrap = (font, text, wide) => paint.wrap(font, text, wide);
const heading = (n) => art.text('sc3stringsadvisorheading', n);
const message = (n) => art.text('sc3stringsadvisormessage', n);
const headline = (n) => art.text('sc3stringsadvisorticker', n);

// 1. the inventions' words and lines
// those there from the start (the coal plant, the pump...) have no message
const items = readInventions(assets)
  .advisers.flat()
  .filter((item) => item.advice);
check(items.length === 15, 'fifteen inventions with a message', items.length);
for (const item of items) {
  const line = data.get(newsKey(ADVISOR_TICKER, item.advice));
  check(
    !!ADVISER_PEOPLE[item.adviser] &&
      !!heading(item.advice) &&
      !!message(item.advice) &&
      !!headline(item.advice),
    item.name +
      ': the ' +
      item.adviser +
      ' adviser, with headline, heading and message ' +
      item.advice,
  );
  check(
    line &&
      line.priority === 4 &&
      line.colour === '#20ff2f' &&
      line.clickable &&
      line.repeats === 2,
    item.name + ': its headline is priority 4, green, underlined, shown twice',
    line,
  );
}
// read whole: the index's length is the text's, four short of the entry
check(
  paint.width('main10', heading(114)) === 119,
  'the incinerator heading is read whole: 119 wide in MAIN10, as on film (ink 118)',
  paint.width('main10', heading(114)),
);
const fillers = [...data.values()].filter((line) => line.priority === 7);
check(
  fillers.length === 247 &&
    fillers.every((line) => line.table === NEWS_FILLERS && line.colour === '#ffc61a') &&
    fillers.every((line) => !!art.text('sc3stringsnewstickermessages', line.number)),
  '247 fillers, orange, each with its words',
  fillers.length,
);

// 2. the pictures
for (const item of items) {
  const { mood, topic } = adviserTopic(ini, item.advice);
  const face = art.picture(UI_FILE.advisors, facePicture(item.adviser, mood));
  const plain = art.picture(UI_FILE.advisors, facePicture(item.adviser, PLAIN_MOOD));
  const strip = face || plain;
  check(
    strip && strip.w === ADVISER_AT.face[2] * ADVISER_AT.frames && strip.h === ADVISER_AT.face[3],
    item.name +
      ': the face in mood ' +
      mood +
      (face ? '' : ' (the plain one)') +
      ' is a strip of five',
    strip && [strip.w, strip.h],
  );
  const picture = topic && art.picture(topic.file, topic.number);
  check(
    item.advice === 272 ? !picture : picture && picture.w === 118 && picture.h === 110,
    item.name +
      (item.advice === 272
        ? ': no topic picture (the game has none for the highway)'
        : ': its topic picture is 118 by 110'),
    picture && [picture.w, picture.h],
  );
}
check(
  adviserTopic(ini, 114).mood === 2 && adviserTopic(ini, 100).mood === 1,
  'moods: incinerator 2, bus 1',
);

// 3. the window
{
  const at = adviserOpensAt(1920, 1080);
  check(
    at[0] === 768 && at[1] === 363,
    'with no place kept, the window first opens in the middle: (768, 363) on 1920 x 1080',
    at,
  );
  const lines = adviserLines(heading(114), message(114), wrap);
  const body = lines.filter((line) => line.font === 'main9');
  check(
    lines[0].font === 'main10' && lines[0].x === 13 && lines[0].capitals === 53,
    'the heading: MAIN10, ink from 13, capitals at 53',
  );
  check(
    body.length === 13 && body[0].capitals === 81 && body[0].x === 12,
    'the film message: thirteen lines from capitals at 81, ink from 12',
    body.map((line) => line.capitals),
  );
  // the film's paragraph break falls after the ninth line (the next begins at 81 + 10 * 14)
  check(
    body[9].capitals === 81 + 10 * 14,
    'the second paragraph begins where it does on film',
    body[9],
  );
  const widest = Math.max(...body.map((line) => paint.width('main9', line.text) - 1));
  check(widest === 233, 'the widest line has ink 233 wide, as on film', widest);
  for (const item of items) {
    const all = wrap('main9', message(item.advice), ADVISER_AT.wide).filter(Boolean).length;
    const shown = adviserLines(heading(item.advice), message(item.advice), wrap).length - 1;
    check(shown === all, item.name + ': all the message fits on the paper', [shown, all]);
  }
}

// 4. which headline comes next
{
  const today = newsStamp({ y: 1950, m: 1, d: 1 });
  let draws = 0;
  const news = () => new Newscast(data, () => (draws++ % 10) / 10);
  const isFiller = (m) => m && m.table === NEWS_FILLERS;
  let cast = news();
  check(isFiller(cast.next(today)), 'nothing waits: a filler');
  cast = news();
  cast.add(ADVISOR_TICKER, 114, today, { adviser: 'environment', advice: 114 });
  const seen = [];
  for (let i = 0; i < 6; i++) {
    const m = cast.next(today);
    seen.push(isFiller(m) ? 'filler' : m.number);
  }
  check(
    seen.join(' ') === '114 filler 114 filler filler filler',
    'an invention: shown, a filler, shown again, then gone',
    seen,
  );
  // six of priority 6 (the game's queue 5): five in a row, then a filler
  cast = news();
  const fives = [...data.values()].filter((l) => l.priority === 6).slice(0, 6);
  for (const line of fives) {
    cast.add(line.table, line.number, today);
  }
  const run = [];
  for (let i = 0; i < 7; i++) {
    run.push(isFiller(cast.next(today)) ? 'F' : 'h');
  }
  check(
    run.join('') === 'hhhhhFh',
    'five headlines in a row at the most, then a filler',
    run.join(''),
  );
  // priority 1, for ever: shown again even straight after itself
  const first = [...data.values()].find((l) => l.priority === 1 && l.repeats === 0);
  cast = news();
  cast.add(first.table, first.number, today);
  const again = [0, 1, 2, 3, 4, 5, 6].map(() => cast.next(today).number === first.number);
  check(again.every(Boolean), 'priority 1 for ever: shown every time');
  // a full queue loses its oldest
  cast = news();
  const four = [...data.values()].filter((l) => l.priority === 4).slice(0, 65);
  four.forEach((line) => cast.add(line.table, line.number, today));
  check(
    cast.queues[3].length === 64 && cast.queues[3][0].number === four[1].number,
    'a queue holds 64: the 65th pushes out the oldest',
  );
  // priority 3 lasts 90 days in its queue
  cast = news();
  const three = [...data.values()].find((l) => l.priority === 3);
  cast.add(three.table, three.number, today);
  check(
    isFiller(cast.next(today + 91)) && cast.waiting === 0,
    'priority 3 is dropped after 90 days',
  );
  // a priority 4 headline over 360 days old comes before priority 3
  cast = news();
  cast.add(ADVISOR_TICKER, 114, today);
  cast.add(three.table, three.number, today + 361);
  check(
    cast.next(today + 361).number === 114,
    'an old priority 4 headline comes before priority 3',
  );
  check(
    newsStamp({ y: 1950, m: 2, d: 1 }) - newsStamp({ y: 1950, m: 1, d: 1 }) === 30,
    'a month is 30 days',
  );
}

// 5. the names
{
  const names = { city: 'Here', mayor: 'Me', neighbour: 'There' };
  check(
    putNames('%YOURCITY% %YOURNAME% %ANYNEIGHBOR% %NEIGHBOR%', names) === 'Here Me There There',
    'the city, the mayor and a neighbour go into the words',
  );
  check(putNames('%ANYNEIGHBOR%', { ...names, neighbour: '' }) === null, 'no neighbour: no text');
  check(putNames('plain', { ...names, neighbour: '' }) === 'plain', 'a text without one is kept');
}

// 6. the lists of topics
{
  const fresh = () => {
    const one = { editor: { assets }, city: {}, ...advising };
    one.startAdvisers(1);
    return one;
  };
  const advices = (one, who) => one.topics[who].map((topic) => topic.advice).join(' ');
  const said = (news) => news.map((item) => item.advice).join(' ');
  let one = fresh();
  check(
    ADVISER_KEYS.every((who) => !one.topics[who].length),
    'a city whose file has no lists starts with no topics',
  );
  one = { editor: { assets }, city: {}, ...advising };
  one.startAdvisers(1, true);
  check(
    said(one.takeAdviceNews().posted) === '270 271 280 296',
    'a new city: the Utilities, City Planner, Transportation and Budget advisers greet it',
    said(one.adviceNews.posted),
  );
  // a city read from a file (0x1001d251): the unread topics are posted again, the read ones are
  // left out, and a topic with a slot takes the place of the one before it in that slot
  const topic = (advice, more = {}) => ({
    advice,
    handle: 0,
    slot: 0,
    invention: false,
    life: 0,
    age: 0,
    read: false,
    keep: false,
    renew: false,
    heard: false,
    names: null,
    ...more,
  });
  const lists = Object.fromEntries(ADVISER_ORDER.map((who) => [who, { topics: [] }]));
  lists.finance.topics = [
    topic(0x44, { slot: 7 }),
    topic(0x47, { read: true }),
    topic(0x45, { slot: 7 }),
    topic(0x49),
    topic(0x49),
  ];
  lists.utilities.topics = [topic(31, { invention: true, keep: true, life: 24, age: 5 })];
  one = { editor: { assets }, city: { adviserLists: lists }, ...advising };
  one.startAdvisers(1, true);
  const opening = one.takeAdviceNews();
  check(
    advices(one, 'finance') === '69 73' &&
      advices(one, 'utilities') === '31' &&
      one.topics.utilities[0].age === 5 &&
      said(opening.posted) === '31 69 73' &&
      said(opening.gone) === '68',
    'a city with lists: its unread topics posted again, one to a slot, no greeting',
    [advices(one, 'finance'), advices(one, 'utilities'), opening],
  );
  const kept = one.topicsToSave();
  check(
    kept.finance.length === 2 &&
      kept.finance[0].advice === 0x45 &&
      kept.finance[0].slot === 7 &&
      kept.finance[0].handle > 0 &&
      kept.utilities[0].invention &&
      kept.utilities[0].life === 24 &&
      ADVISER_ORDER.every((who) => Array.isArray(kept[who])),
    'and given back for the file, each headline with a handle',
    kept.finance,
  );
  one = fresh();
  check(one.fileTopic('finance', 0x44, 7), 'a topic filed');
  check(!one.fileTopic('finance', 0x44, 7), 'filed again: kept, not filed afresh');
  let news = one.takeAdviceNews();
  check(said(news.posted) === '68' && !news.gone.length, 'its headline posted once');
  one.fileTopic('finance', 0x45, 7);
  news = one.takeAdviceNews();
  check(
    advices(one, 'finance') === '69' && said(news.gone) === '68' && said(news.posted) === '69',
    'a new topic of the same slot takes the old one off, and its headline',
    news,
  );
  one.fileTopic('safety', 0x11d, 0, 8, TOPIC.renewing);
  one.takeAdviceNews();
  check(one.fileTopic('safety', 0x11d, 0, 8, TOPIC.renewing), 'a renewing topic is filed afresh');
  news = one.takeAdviceNews();
  check(said(news.gone) === '285' && said(news.posted) === '285', 'its headline taken and posted');

  one = fresh();
  one.fileTopic('health', 0x68);
  one.fileTopic('health', 0x6c, 0, 3, TOPIC.lasting);
  one.topicUpkeep('health');
  check(advices(one, 'health') === '104 108', 'the look that filed them keeps them');
  one.takeAdviceNews();
  one.fileTopic('health', 0x6c, 0, 3, TOPIC.lasting);
  one.topicUpkeep('health');
  news = one.takeAdviceNews();
  check(
    advices(one, 'health') === '108' && said(news.gone) === '104',
    'not heard at the next look: a plain topic goes, with its headline',
  );
  // read, a topic of some life comes back on the ticker once its life has passed again
  news = one.readTopic('health', 0x6c);
  check(said(news.gone) === '108' && one.topics.health[0].read, 'read: its headline is taken off');
  const back = [];
  for (let look = 0; look < 4; look++) {
    one.fileTopic('health', 0x6c, 0, 3, TOPIC.lasting);
    one.topicUpkeep('health');
    back.push(said(one.takeAdviceNews().posted) || '-');
  }
  check(back.join(' ') === '- - 108 -', 'and posted again on the third look after', back);
  one.fileTopic('health', 0x68);
  check(one.readTopic('health', 0x68).gone.length === 0, 'a plain topic of no life read stays on');

  check(
    INVENTION_LIFE.utilities === 24 &&
      INVENTION_LIFE.environment === 24 &&
      INVENTION_LIFE.transportation === 120,
    'an invention lives 24 looks with Utilities and Environment, 120 with Transportation',
  );
  one = fresh();
  one.fileTopic('utilities', 31, 0, INVENTION_LIFE.utilities, TOPIC.invention);
  one.takeAdviceNews();
  let looks = 0;
  while (one.topics.utilities[0].on && looks < 200) {
    one.topicUpkeep('utilities');
    looks++;
  }
  news = one.takeAdviceNews();
  check(
    looks === INVENTION_LIFE.utilities + 1 &&
      said(news.gone) === '31' &&
      one.hasTopic('utilities', 31),
    'an invention: its headline taken off after its life of 24 looks; the topic stays, read',
    looks,
  );
  // the renewing kind is kept too (0x1001da74 sets both): once its life is over it loses its
  // headline and stays, until filed again, afresh
  one.fileTopic('utilities', 0xb, 0, 2, TOPIC.renewing);
  for (let look = 0; look < 3; look++) {
    one.topicUpkeep('utilities');
  }
  news = one.takeAdviceNews();
  check(
    one.hasTopic('utilities', 0xb) && said(news.gone) === '11',
    'a renewing topic loses its headline once its life is over, and stays',
    news,
  );
  one.fileTopic('utilities', 0xb, 0, 2, TOPIC.renewing);
  check(said(one.takeAdviceNews().posted) === '11', 'filed again, it is posted afresh');
  one.fileTopic('transportation', 100, 0, INVENTION_LIFE.transportation, TOPIC.invention);
  one.takeAdviceNews();
  check(
    one.dropTopic('transportation', 100) && said(one.takeAdviceNews().gone) === '100',
    'a topic taken back (the bus stop built): its headline goes',
  );
  // one of two topics chosen at random (power use critical: 0xf or 9, 0x1001a0bc) is asked about
  // with 0x1001da48, which hears it again: the one chosen stays, its headline stays up
  one = fresh();
  const pick = (who) => {
    if (!one.touchTopic(who, 0xf) && !one.touchTopic(who, 9)) {
      one.fileTopic(who, 9, 0x62a49a83);
    }
    one.topicUpkeep(who);
  };
  pick('utilities');
  one.takeAdviceNews();
  for (let look = 0; look < 3; look++) {
    pick('utilities');
  }
  news = one.takeAdviceNews();
  check(
    advices(one, 'utilities') === '9' && news.posted.length === 0 && news.gone.length === 0,
    'a topic asked about again is heard: kept by the look, its headline not taken and re-posted',
    news,
  );
  check(!one.touchTopic('utilities', 0xf), 'a topic not listed is not heard');
  one.fileTopic('safety', 0x11d, 0, 8, TOPIC.renewing);
  one.takeAdviceNews();
  check(
    !one.touchTopic('safety', 0x11d) &&
      !one.hasTopic('safety', 0x11d) &&
      said(one.takeAdviceNews().gone) === '285',
    'a renewing topic asked about is taken back (0x100015e1)',
  );
  // the garbage deal's neighbour in 0xf9's words (0x10010d59): named at every look, and its
  // headline taken off and put on again with the name
  one = {
    editor: { assets },
    city: { neighbors: { list: [{ name: 'Ayton' }, { name: 'Beeby' }] } },
  };
  Object.assign(one, advising);
  one.startAdvisers(1);
  one.fileTopic('environment', 0xf9, 0x8338651b);
  one.nameTopicNeighbour('environment', 0xf9, 1);
  news = one.takeAdviceNews();
  const saving = one.topicsToSave().environment.find((topic) => topic.advice === 0xf9);
  check(
    said(news.posted) === '249' &&
      !news.gone.length &&
      one.topicNeighbour('environment', 0xf9) === 'Beeby' &&
      !!saving &&
      !!saving.names &&
      saving.names.count === 1,
    "0xf9 filed: posted once, naming the deal's neighbour, kept with the topic for the file",
    news,
  );
  one.topicUpkeep('environment');
  one.takeAdviceNews();
  one.fileTopic('environment', 0xf9, 0x8338651b);
  one.nameTopicNeighbour('environment', 0xf9, 1);
  news = one.takeAdviceNews();
  const words = putNames(art.text('sc3stringsadvisormessage', 0xf9) || '', {
    city: 'Here',
    mayor: 'Me',
    neighbour: one.topicNeighbour('environment', 0xf9),
  });
  check(
    said(news.gone) === '249' && said(news.posted) === '249' && /Beeby/.test(words || ''),
    'the next look: its headline off and on again; the words name the neighbour',
    news,
  );
  check(
    one.topicNeighbour('environment', 0xfa) === '',
    'a topic with no neighbour of its own: none',
  );
}

// 7. the advisers' headlines
{
  const lines = [...data.values()].filter((line) => line.table === ADVISOR_TICKER);
  const bare = lines.filter((line) => !heading(line.number) || !message(line.number));
  check(lines.length === 212, '212 adviser lines in the ticker files', lines.length);
  const later = lines.filter((line) => line.number >= 0x191 && line.number <= 0x19d);
  check(
    !bare.length &&
      later.length === 12 &&
      later.every(
        (line) =>
          !art.texts.get('sc3stringsadvisorheading').get(line.number) &&
          !!art.texts.get('sc3mbestringsadvisorheading').get(line.number),
      ),
    "every one has its heading and message; twelve, 0x191 to 0x19d, in the later edition's tables",
    { bare: bare.map((line) => line.number), later: later.map((line) => line.number) },
  );
  const missing = lines.filter((line) => !headline(line.number));
  check(!missing.length, 'all 212 have their headline too', missing);
  // the figures the notes give are of the first edition's 200
  const worded = lines.filter((line) => !later.includes(line));
  const count = (test) => worded.filter(test).length;
  const green = (line) => line.colour === '#20ff2f' && line.clickable;
  check(
    count((line) => line.priority === 3 && green(line)) === 162 &&
      count((line) => line.priority === 4 && green(line)) === 18 &&
      count((line) => line.priority === 2 && line.repeats === 3) === 18 &&
      count((line) => line.priority === 1 && line.repeats === 0) === 2,
    'priority 3 green 162, priority 4 green 18, priority 2 shown three times 18, ' +
      'priority 1 for ever 2',
  );
}

// 8. the advisers at work on saved cities
{
  const files = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const p = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(p);
      } else if (/\.sc3$/i.test(p)) {
        files.push(p);
      }
    }
  };
  walk(path.join(GAME, 'Cities'));
  const known = new Set(
    [...data.values()].filter((line) => line.table === ADVISOR_TICKER).map((line) => line.number),
  );
  for (const word of ['Berlin', 'Farmsville', 'Craterville']) {
    const file = files.find((p) => path.basename(p).startsWith(word));
    if (!file) {
      check(false, word + ': the city is in the game folder');
      continue;
    }
    const city = new City(new Uint8Array(fs.readFileSync(file)));
    assets.use(city.sets);
    const editor = new Editor(city, assets);
    editor.free = true;
    const sim = new Sim(city, editor, { seed: 7 });
    const months = [];
    for (let day = 0; day < 65 && months.length < 2; day++) {
      const out = sim.step();
      if (out.advice) {
        months.push(out.advice);
      }
    }
    const [first, second] = months;
    const posted = first ? first.posted : [];
    const who = new Set(posted.map((item) => item.adviser));
    check(
      ADVISER_KEYS.every((one) => who.has(one)),
      word + ': all seven advisers file something at the first look (' + posted.length + ')',
      [...who],
    );
    // a few topics have words and no headline (0x6c, 0x131, 0x132...): the game files them, and
    // they show in the adviser's list only
    const all = months.flatMap((month) => month.posted);
    const unknown = all.filter(
      (item) =>
        !heading(item.advice) ||
        !message(item.advice) ||
        known.has(item.advice) !== !!headline(item.advice),
    );
    check(!unknown.length, word + ': every topic posted has its words', unknown);
    // a look that changed nothing returns nothing
    const again = second ? second.posted.length : 0;
    check(again < posted.length, word + ': the second look posts fewer (' + again + ')');
  }
}

// 9. the lists in the city files
{
  const files = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const p = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(p);
      } else if (/\.(sc3|st3|snr|sct)$/i.test(p)) {
        files.push(p);
      }
    }
  };
  walk(GAME);
  const records = (city) => {
    const end = city.view.getUint32(4, true);
    const sorted = [...city.directory].sort((a, b) => a.offset - b.offset);
    return sorted.map((entry, k) => ({
      entry,
      bytes: city.raw.subarray(entry.offset, k + 1 < sorted.length ? sorted[k + 1].offset : end),
    }));
  };
  const hex = (bytes) => Buffer.from(bytes).toString('hex');
  const bad = { lists: [], shape: [], same: [], changed: [] };
  for (const file of files) {
    const name = path.basename(file);
    const bytes = new Uint8Array(fs.readFileSync(file));
    const city = new City(bytes);
    if (!city.directory || !city.adviserLists || Object.keys(city.adviserLists).length !== 7) {
      bad.lists.push(name);
      continue;
    }
    // the same seven found by their shape alone, in the game's order
    const byShape = city.marks.filter((mark, k) =>
      readAdviserList(
        city.raw,
        city.view,
        mark,
        k + 1 < city.marks.length ? city.marks[k + 1] : city.raw.length,
      ),
    );
    if (
      byShape.length !== 7 ||
      !ADVISER_ORDER.every((who, k) => city.adviserLists[who].start === byShape[k])
    ) {
      bad.shape.push(name);
    }
    // written with the topics it has, the data is the same to the byte
    city.adviserTopics = Object.fromEntries(
      ADVISER_ORDER.map((who) => [who, city.adviserLists[who].topics]),
    );
    const out = city.serialize();
    if (out.length !== city.raw.length || !out.every((byte, k) => byte === city.raw[k])) {
      bad.same.push(name);
    }
    // written with other topics: the list of records leads to them, and every record but the
    // advisers' is as it was
    const before = new Map(
      records(city).map((one) => [
        one.entry.type + ':' + one.entry.group + ':' + one.entry.instance,
        hex(one.bytes),
      ]),
    );
    const other = new City(bytes);
    other.adviserTopics = {
      finance: [
        {
          advice: 0x44,
          handle: 5,
          slot: 0xc2ebe5e9,
          invention: false,
          life: 0,
          age: 0,
          heard: true,
        },
      ],
      utilities: [
        { advice: 31, handle: 0, slot: 0, invention: true, life: 24, age: 3, keep: true },
      ],
    };
    const back = new City(bytes, other.serialize());
    const lists = back.adviserLists;
    const ok =
      back.directory &&
      back.directory.length === city.directory.length &&
      lists &&
      lists.finance.topics.length === 1 &&
      lists.finance.topics[0].slot === 0xc2ebe5e9 &&
      lists.finance.topics[0].heard &&
      lists.utilities.topics.length === 1 &&
      lists.utilities.topics[0].invention &&
      lists.utilities.topics[0].age === 3 &&
      lists.health.topics.length === city.adviserLists.health.topics.length &&
      records(back).every(
        (one) =>
          one.entry.type === 0x013dee82 ||
          before.get(one.entry.type + ':' + one.entry.group + ':' + one.entry.instance) ===
            hex(one.bytes),
      );
    if (!ok) {
      bad.changed.push(name);
    }
  }
  check(files.length >= 59, 'the game folder has its 59 city files', files.length);
  check(
    !bad.lists.length,
    'every one has its list of records and seven lists of topics',
    bad.lists,
  );
  check(!bad.shape.length, 'the seven are the objects that read as lists, in order', bad.shape);
  check(
    !bad.same.length,
    'written back with its topics, the data is the same to the byte',
    bad.same,
  );
  check(
    !bad.changed.length,
    'written with other topics: read back, every other record as it was',
    bad.changed,
  );
}

// 10. the rules against the game's own lists
{
  const files = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const p = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(p);
      } else if (/\.sc3$/i.test(p)) {
        files.push(p);
      }
    }
  };
  walk(path.join(GAME, 'Cities'));
  // What the rules say of a city as it opens, with nothing on the lists, beside what the game
  // left on them: a plain topic of the game's the rules do not file, or a topic of the rules'
  // the game's list does not have.  (Inventions and topics with names in their words are the
  // game's history, not the rules'.)
  const differing = {};
  const agreeing = {};
  const whole = [];
  let cities = 0;
  let saved = 0;
  for (const file of files.sort()) {
    const city = new City(new Uint8Array(fs.readFileSync(file)));
    assets.use(city.sets);
    const editor = new Editor(city, assets);
    editor.free = true;
    const sim = new Sim(city, editor, { seed: 7 });
    if (!sim.ready || !city.adviserLists || sim.population() <= 0) {
      continue;
    }
    cities++;
    // the city opens with what the file had unread
    const unread = ADVISER_KEYS.reduce(
      (sum, who) => sum + city.adviserLists[who].topics.filter((topic) => !topic.read).length,
      0,
    );
    saved += unread > 0 ? 1 : 0;
    for (const who of ADVISER_KEYS) {
      sim.topics[who] = [];
    }
    sim.adviserRules();
    let off = 0;
    for (const who of ADVISER_KEYS) {
      const rules = city.adviserLists[who].topics.filter(
        (topic) => !topic.invention && !topic.names,
      );
      const game = new Set(rules.map((topic) => topic.advice));
      const plain = rules.filter((topic) => !topic.keep).map((topic) => topic.advice);
      const port = new Set(sim.topics[who].map((topic) => topic.advice));
      const apart =
        plain.filter((advice) => !port.has(advice)).length +
        [...port].filter((advice) => !game.has(advice)).length;
      differing[who] = (differing[who] || 0) + apart;
      agreeing[who] = (agreeing[who] || 0) + [...port].filter((advice) => game.has(advice)).length;
      off += apart;
    }
    if (!off) {
      whole.push(path.basename(file).split(/[,.]/)[0]);
    }
  }
  const total = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
  check(cities >= 13 && saved === cities, 'thirteen cities of the game with people and lists', [
    cities,
    saved,
  ]);
  check(
    total(agreeing) >= 245,
    'the rules file ' + total(agreeing) + ' topics the game has on its lists',
    agreeing,
  );
  check(
    !differing.environment,
    'the Environment adviser says of every city what the game did',
    differing,
  );
  check(
    total(differing) <= 21,
    total(differing) + ' topics differ, at margins the notes list (21 or fewer)',
    differing,
  );
  check(
    ['Europolis', 'Liverpool', 'Moscow', 'Sacramento', 'Seoul'].every((name) =>
      whole.includes(name),
    ),
    'five cities agree in whole: ' + whole.join(', '),
  );
}

console.log(failed ? failed + ' FAILED' : 'all passed');
process.exit(failed ? 1 : 0);
