// The news ticker along the top of the information bar: headlines that run from right to left,
// each in its own colour, those a click does something for underlined; a click on an adviser's
// headline opens the adviser's window on it.  newscast.js chooses what comes next; this shows it
// (docs/ui/ADVISER-TICKER-NOTES.md):
//  - the game's ticker (cGZWinTextTicker) moves 2 pixels every 50 milliseconds (the film runs at
//    38 pixels a second, near enough the 40 this makes);
//  - it asks for the next headline once the last one is all in, and starts it 20 pixels after
//    the last one's end (22 to 24 on film); a headline begins 20 pixels beyond the right edge;
//  - the words are MAIN9, their capitals 5 below the black's top; the underline 10 below the
//    capitals' top, in the words' colour.
// It runs while things move (not under ?still, so that the tests' pictures stay as they are),
// whatever the clock is doing: an estimate, the film never pauses with the ticker in sight.
import { state } from '../../app/state.js';
import { FILE_KIND_ENTRY } from '../../formats/city-preview.js';
import { HotSpot } from '../../gameui/controls.js';
import { putNames } from '../advisers/adviser-layout.js';
import { cityNames, openAdviser } from '../advisers/adviser-window.js';
import {
  OPENED,
  PAUSED_LINE,
  TRIGGERED,
  birthdayHeadline,
  openingHeadlines,
  placedHeadline,
} from './headlines.js';
import { PETITION_TICKER, petitionTable } from '../advisers/petition-layout.js';
import {
  ADVISOR_TICKER,
  NEWS_FILLERS,
  NEWS_TRIGGERED,
  NEWS_TRIGGERED_MBE,
  Newscast,
  TICKER_DATA,
  newsKey,
  newsStamp,
  readTickerData,
} from './newscast.js';

// The ticker's pace and spacing, in its own pixels and milliseconds.
export const TICKER_RUN = { px: 2, ms: 50, gap: 20, capitals: 5, underline: 10 };

// The text tables the headlines are read from, by their group.
const HEADLINE_TABLE = {
  [ADVISOR_TICKER]: 'sc3stringsadvisorticker',
  [NEWS_FILLERS]: 'sc3stringsnewstickermessages',
  [NEWS_TRIGGERED]: 'sc3stringsnewstickertriggered',
  [NEWS_TRIGGERED_MBE]: 'sc3mbestringsnewstickertriggered',
};

// The Holidays' own headlines are numbered on in the same table, from 1000, in a file of their own.
const HOLIDAY_HEADLINES_TABLE = 'sc3holidaysstringsnewstickertriggered';
for (const [when, part] of [
  ['came', 'ticker'],
  ['yes', 'tickerx'],
  ['no', 'tickery'],
]) {
  HEADLINE_TABLE[PETITION_TICKER[when].plain] = petitionTable(part, false);
  HEADLINE_TABLE[PETITION_TICKER[when].holidays] = petitionTable(part, true);
}

// How many fillers are tried before the ticker gives up for now (a filler that names a neighbour
// in a city with none is passed over, as the game's routine refuses it).
const FILLER_TRIES = 8;

// The ticker as it stands: the newscast of the city on show, the headlines on the strip ({ text,
// colour, clickable, click, x, w }, x from the ticker's left edge), its width, when it last
// moved, and where the pointer is over it (-1: not over it).  `running` null follows the page
// (state.moving); the tests set it.
export const ticker = {
  news: null,
  sim: null,
  items: [],
  width: 0,
  last: 0,
  at: -1,
  running: null,
  // whether the headlines are on the strip over the bar (ticker-strip.js) and not in the layer
  onStrip: false,
  random: Math.random,
  paint: null,
  // the triggered headlines taken off as the clock runs again (game/news/headlines.js), and whether
  // the clock stood when last looked at (a city opens with it standing, as the game's does)
  kept: [],
  stood: true,
  // the words of headlines of tables beyond the game's own (a scenario's:
  // game/start/scenario-window.js sets it): (table, number, names) -> words, or ''
  wordsOf: null,
};

// A whole number below n, by the ticker's random.
const randomBelow = (n) => Math.min(n - 1, Math.floor(ticker.random() * n));

// Today as the newscast stamps it.
function today() {
  const sim = state.sim;
  return sim && sim.ready ? newsStamp(sim.date) : 0;
}

// The newscast of the city on show, made again when another city is opened (with the headlines
// of the topics the advisers filed as it opened: a new city's welcomes).
function newscast() {
  if (ticker.sim !== state.sim || !ticker.news) {
    ticker.sim = state.sim;
    const ini = state.assets && state.assets.ini;
    const files = TICKER_DATA.map((name) => (ini && ini.get(name)) || []);
    ticker.news = new Newscast(readTickerData(files), () => ticker.random());
    ticker.items = [];
    ticker.kept = [];
    ticker.stood = true;
    if (state.sim && state.sim.takeAdviceNews) {
      adviceNews(state.sim.takeAdviceNews());
    }
    if (state.sim) {
      openingNews(howOpened());
    }
  }
  return ticker.news;
}

// How the city on show was opened, as the game's city keeps it: made by the New City window, or
// the number in its file's kind entry (3, a saved city, where it has none).
function howOpened() {
  if (state.openedNew) {
    return OPENED.made;
  }
  const ixf = state.city && state.city.ixf;
  const entry = ixf && ixf.entries.find((one) => one.type === FILE_KIND_ENTRY);
  const kind = entry && entry.length ? ixf.get(entry)[0] : 0;
  return kind || OPENED.saved;
}

// Puts a triggered headline on the ticker (`names`: the names its words take besides the city's),
// kept to be taken off as the clock runs again where `kept`.
function triggered(number, names = null, kept = false) {
  const put = ticker.news.add(TRIGGERED, number, today(), null, names);
  if (put && kept) {
    ticker.kept.push(number);
  }
  return put;
}

// What a city sends as it opens (SIMCITY 0x10006bfa): a new city's welcome, a saved city's
// waking up and "Simulation Paused".
function openingNews(opened) {
  const { kept, once } = openingHeadlines(opened, randomBelow);
  for (const number of once) {
    triggered(number);
  }
  for (const number of kept) {
    triggered(number, null, true);
  }
}

// Forgets the city's headlines (the city is closed): the next city's newscast starts afresh.
export function forgetNews() {
  ticker.news = null;
  ticker.sim = null;
  ticker.items = [];
  ticker.width = 0;
  ticker.at = -1;
  ticker.kept = [];
  ticker.stood = true;
}

// Follows the clock: as it stops, "Simulation Paused" where no kept line stands (SIMCITY
// 0x100056bb); as it runs again, every kept line comes off (0x10005773).  `stands` is whether the
// clock stands now.
export function pauseNews(stands) {
  if (!state.sim || !state.sim.ready) {
    return;
  }
  const cast = newscast();
  if (stands === ticker.stood) {
    return;
  }
  ticker.stood = stands;
  if (stands) {
    if (!ticker.kept.length) {
      triggered(PAUSED_LINE, null, true);
    }
    return;
  }
  for (const number of ticker.kept) {
    cast.remove(TRIGGERED, number);
  }
  ticker.kept = [];
}

// A building a tool has just put down (SIMGEOM 0x10008599): its headline, by its kind and how
// many of its kind the city has with it.  Returns the headline's number, or 0.
export function placedNews(fam, count, name) {
  if (!state.sim) {
    return 0;
  }
  newscast();
  const headline = placedHeadline(fam, count, randomBelow);
  if (!headline) {
    return 0;
  }
  triggered(headline.number, headline.landmark ? { landmark: name } : null);
  return headline.number;
}

// The turn of the year (SIMCITY 0x100054e7): the city's birthday, by the years since it was
// founded.  Returns the headline's number, or 0.
export function yearNews(year, founded) {
  const number = birthdayHeadline(year, founded);
  if (number && state.sim) {
    newscast();
    triggered(number);
  }
  return number;
}

// Puts the advisers' headlines on the ticker and takes those off whose topics went or were read:
// `news` is { posted, gone } (sim/advisers/advisers.js), each [{ adviser, advice }], `advice` the
// number of the headline, the heading and the message.  Returns how many were put on.
export function adviceNews(news) {
  const cast = newscast();
  let put = 0;
  for (const { advice } of news.gone || []) {
    cast.remove(ADVISOR_TICKER, advice);
  }
  const sim = state.sim;
  for (const { adviser, advice } of news.posted || []) {
    // a topic that names its own neighbour (0xf9) has it in its headline too
    const neighbour = sim && sim.topics ? sim.topicNeighbour(adviser, advice) : '';
    const names = neighbour ? { neighbour } : null;
    if (cast.add(ADVISOR_TICKER, advice, today(), { adviser, advice }, names)) {
      put++;
    }
  }
  return put;
}

// Puts one headline on the ticker (`click`: what a click on it does, { open(desk) }), or takes it
// off.  Returns whether the files have a line for it (add) or it was waiting (drop).
export const postHeadline = (table, number, click = null) =>
  newscast().add(table, number, today(), click);

export const dropHeadline = (table, number) => newscast().remove(table, number);

// Adds headline lines of the newscast's shape (a scenario's own, city/scenario.js) to the city's
// newscast, so that its headlines can be put on.
export function addHeadlineLines(lines) {
  const cast = newscast();
  for (const line of lines) {
    cast.data.set(newsKey(line.table, line.number), line);
  }
}

// Puts a headline on with the names its words take (`names`, kept with it till it is shown).
export const postNamedHeadline = (table, number, names) =>
  newscast().add(table, number, today(), null, names);

// Puts one headline on the ticker with words of its own in place of its line's (the cheat box's
// "simon says": SC3U 0x4214c9 sends the line's settings with the words typed).  Returns whether
// the files have a line for it.
export const postWords = (table, number, words) =>
  newscast().add(table, number, today(), null, { words });

// The words of a headline with the city's names put in, or null.  `names` are the names the
// headline was sent with: a landmark's, for "%LANDMARK%", or words of its own (postWords).
// "%YEAR%" is this year.
function headlineWords(art, table, number, names) {
  const name = HEADLINE_TABLE[table];
  let text = name ? art.text(name, number) : '';
  if (!name && ticker.wordsOf) {
    return ticker.wordsOf(table, number, names) || null;
  }
  if (!text && table === TRIGGERED) {
    text = art.text(HOLIDAY_HEADLINES_TABLE, number);
  }
  if (!text) {
    return null;
  }
  if (names && typeof names.words === 'string') {
    text = names.words;
  }
  if (!text) {
    return null;
  }
  const sim = state.sim;
  text = text
    .replace(/%LANDMARK%/g, (names && names.landmark) || '')
    .replace(/%YEAR%/g, sim && sim.ready ? String(sim.date.y) : '');
  const ours = cityNames();
  return putNames(text, names && names.neighbour ? { ...ours, neighbour: names.neighbour } : ours);
}

// Takes headlines from the newscast while the strip's last one is all in.
function fillTicker(paint) {
  const news = newscast();
  const art = paint.art;
  let tries = 0;
  for (;;) {
    const last = ticker.items[ticker.items.length - 1];
    const end = last ? last.x + last.w : -TICKER_RUN.gap;
    if (last && end > ticker.width) {
      return;
    }
    const message = news.next(today());
    const text = message && headlineWords(art, message.table, message.number, message.names);
    if (!text) {
      if (!message || ++tries >= FILLER_TRIES) {
        return;
      }
      continue;
    }
    const x = last ? end + TICKER_RUN.gap : ticker.width + TICKER_RUN.gap;
    ticker.items.push({
      text,
      colour: message.colour,
      clickable: message.clickable,
      click: message.click,
      x,
      w: paint.width('main9', text),
    });
  }
}

// Whether the ticker moves now.
export const running = () => (ticker.running === null ? state.moving : ticker.running);

// Moves the ticker on to `now` (milliseconds).  Returns whether it moved.
export function stepTicker(now, paint) {
  if (!running() || !ticker.width || !paint) {
    ticker.last = now;
    return false;
  }
  newscast();
  const steps = ticker.last ? Math.floor((now - ticker.last) / TICKER_RUN.ms) : 0;
  if (!ticker.last || steps <= 0) {
    if (!ticker.last) {
      ticker.last = now;
      fillTicker(paint);
    }
    return false;
  }
  // a long gap (the tab hidden) moves it no more than a screen's width
  const moved = Math.min(steps * TICKER_RUN.px, ticker.width + TICKER_RUN.gap);
  ticker.last += steps * TICKER_RUN.ms;
  for (const item of ticker.items) {
    item.x -= moved;
  }
  ticker.items = ticker.items.filter((item) => item.x + item.w > 0);
  fillTicker(paint);
  return true;
}

// Draws the headlines into the ticker's black ([x, y, w, h] of the bar).
export function paintTicker(g, paint, [x, y, w, h]) {
  ticker.width = w;
  ticker.paint = paint;
  if (!ticker.items.length || ticker.onStrip) {
    return;
  }
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const capitals = y + TICKER_RUN.capitals;
  for (const item of ticker.items) {
    if (item.x >= w || item.x + item.w <= 0) {
      continue;
    }
    paint.text(g, 'main9', item.text, x + item.x, capitals - paint.capTop('main9'), item.colour);
    if (item.clickable) {
      g.fillStyle = item.colour;
      g.fillRect(x + item.x, capitals + TICKER_RUN.underline, item.w - 1, 1);
    }
  }
  g.restore();
}

// The headline at a point of the ticker (x from its left edge), or null.
export const headlineAt = (x) =>
  ticker.items.find((item) => x >= item.x && x < item.x + item.w) || null;

// The ticker's spot on the bar: over a headline a click does something for, the game's hand; a
// click there does it.
export function tickerSpot(desk, [x, y, w, h]) {
  const spot = new HotSpot(x, y, w, h, (inX) => {
    const item = headlineAt(inX - x);
    if (item && item.click && item.click.adviser) {
      openAdviser(desk, item.click.adviser, item.click.advice);
      // the topic is read: its headline comes off the ticker (sim/advisers/advisers.js readTopic)
      if (state.sim && state.sim.readTopic) {
        adviceNews(state.sim.readTopic(item.click.adviser, item.click.advice));
      }
    } else if (item && item.click && item.click.open) {
      item.click.open(desk);
    }
  });
  spot.quiet = true;
  spot.hover = (inX) => {
    ticker.at = inX - x;
  };
  spot.pointer = () => {
    const item = ticker.at >= 0 ? headlineAt(ticker.at) : null;
    return item && item.clickable ? 'hand cursor' : '';
  };
  return spot;
}
