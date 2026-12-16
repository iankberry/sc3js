// The news ticker's rules: which headline comes next (docs/ui/ADVISER-TICKER-NOTES.md).  Pure: no
// page, no drawing; ticker.js shows what these choose.
//
// The game keeps a line for every headline it can show in SC3TickerData.INI (with
// SC3HolidaysTickerData.INI and GoldTickerData.INI, the three files SC3Newscast.INI lists):
//   0xTABLE,0xNUMBER=priority,red,green,blue,f5,f6,f7,clickable,repeats
// the text table and the text's number, then the headline's priority (1 to 7), its colour, three
// figures the game reads past (tiEnum, SC3U.exe 0x422664), whether a click on it does something
// (it is then underlined) and how many times it is shown (0: until it is taken away).  Priority 7
// is the filler: the 247 orange headlines of SC3StringsNewstickerMessages, one drawn at random
// whenever nothing else is due.
//
// cSC3Newscast keeps a queue for each of priorities 1 to 6, 64 long at the most (a 65th pushes out
// the oldest), each headline stamped with the day it came ((year * 12 + month) * 30 + day).  Which
// comes next (GetNextMessage, 0x421e2b), the queues by the game's own numbers (priority - 1):
//   0  the oldest still under 1080 days old, even if it was the last one shown;
//   1  the oldest under 1080 days, unless it was the last one shown;
//   3  the oldest under 1080 days, if it is over 360 days old and not the last one shown;
//   2  the oldest under 90 days, unless it was the last one shown;
//   then, while fewer than five headlines have run since the last filler: queue 3's oldest if any
//   in it is under 360 days old, then 4 (under 1080 days), then 5 (under 270 days), each unless
//   it was the last one shown;
//   else a filler, and the count of five starts again.
// Headlines too old for their queue are dropped from its front as it is looked at.  A headline
// shown is taken off its queue's front and put at its back again while it has showings left.

// The tables the invention headlines and the fillers are in (the groups of their IXF files).
export const ADVISOR_TICKER = 0xc25b11c3;

export const NEWS_FILLERS = 0xc2498f0e;

// The tables of the ticker's own headlines the game sends as things happen (the disasters' among
// them): SC3StringsNewstickerTriggered and the later edition's SC3MBEStringsNewstickerTriggered.
export const NEWS_TRIGGERED = 0x42c1ed2d;

export const NEWS_TRIGGERED_MBE = 0x547ba060;

// The files of headline lines, in the order SC3Newscast.INI lists them: a later line for the
// same headline takes the place of an earlier one.
export const TICKER_DATA = ['sc3tickerdata.ini', 'sc3holidaystickerdata.ini', 'goldtickerdata.ini'];

// The filler's priority, and the most a queue holds.
const FILLER_PRIORITY = 7;

const NEWS_QUEUE_MOST = 64;

// How many headlines run before a filler must come.
const NEWS_RUN_MOST = 5;

// A headline's key: its table and its number.
export const newsKey = (table, number) => table + ':' + number;

// The day a headline is stamped with, as the game counts it (GetTimeStamp): twelve months of
// thirty days.  `date` is { y, m, d }, m from 1.
export const newsStamp = ({ y, m, d }) => (y * 12 + (m - 1)) * 30 + d;

// Reads the headline lines: Map from newsKey to { table, number, priority, colour, clickable,
// repeats }, colour as '#rrggbb'.
export function readTickerData(files) {
  const data = new Map();
  const hex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  for (const lines of files) {
    for (const line of lines || []) {
      const match = line.match(/^\s*0x([0-9a-f]+)\s*,\s*0x([0-9a-f]+)\s*=\s*([\d,\s]+)/i);
      if (!match) {
        continue;
      }
      const f = match[3].split(',').map((n) => parseInt(n, 10));
      if (f.length < 9 || f.some(isNaN)) {
        continue;
      }
      const table = parseInt(match[1], 16) >>> 0;
      const number = parseInt(match[2], 16) >>> 0;
      data.set(newsKey(table, number), {
        table,
        number,
        priority: f[0],
        colour: '#' + hex(f[1]) + hex(f[2]) + hex(f[3]),
        clickable: f[7] !== 0,
        repeats: f[8],
      });
    }
  }
  return data;
}

// Each queue's look, by the game's queue number: the most days old a headline in it may be, and
// whether the last one shown may be shown again straight away.
const NEWS_QUEUES = [
  { oldest: 1080, again: true },
  { oldest: 1080, again: false },
  { oldest: 90, again: false },
  { oldest: 1080, again: false },
  { oldest: 1080, again: false },
  { oldest: 270, again: false },
];

// Queue 3's line between old and young headlines.
const NEWS_YOUNG = 360;

export class Newscast {
  // `data` from readTickerData; `random()` gives a number in [0, 1) for the fillers.
  constructor(data, random = Math.random) {
    this.data = data;
    this.random = random;
    this.queues = NEWS_QUEUES.map(() => []);
    this.fillers = [...data.values()].filter((line) => line.priority === FILLER_PRIORITY);
    this.last = '';
    this.run = 0;
  }
  // Puts a headline in its queue, stamped `today` (newsStamp).  `click` is what a click on it
  // does, kept with it; `names` the names its words take besides the city's ({ landmark, year }, or the neighbour an adviser's topic names: { neighbour }).
  // Returns false where the files have no line for it or it is a filler.
  add(table, number, today, click = null, names = null) {
    const line = this.data.get(newsKey(table, number));
    if (!line || line.priority < 1 || line.priority >= FILLER_PRIORITY) {
      return false;
    }
    const queue = this.queues[line.priority - 1];
    if (queue.length >= NEWS_QUEUE_MOST) {
      queue.shift();
    }
    queue.push({
      key: newsKey(table, number),
      table,
      number,
      colour: line.colour,
      clickable: line.clickable || !!click,
      click,
      names,
      stamp: today,
      left: line.repeats,
    });
    return true;
  }
  // Takes a headline off its queue (an adviser took the topic back, or it was read: SIMADV.DLL
  // 0x10013fe4).  Returns whether it was waiting.
  remove(table, number) {
    const key = newsKey(table, number);
    let found = false;
    for (const queue of this.queues) {
      for (let at = queue.length - 1; at >= 0; at--) {
        if (queue[at].key === key) {
          queue.splice(at, 1);
          found = true;
        }
      }
    }
    return found;
  }
  // How many headlines wait, fillers aside.
  get waiting() {
    return this.queues.reduce((sum, queue) => sum + queue.length, 0);
  }
  // Drops the headlines at a queue's front that are too old for it.
  trim(index, today) {
    const queue = this.queues[index];
    while (queue.length && today - queue[0].stamp > NEWS_QUEUES[index].oldest) {
      queue.shift();
    }
    return queue;
  }
  // The headline to show next: { table, number, colour, clickable, click, names }, a filler where
  // nothing else is due (null only where the files have no fillers).
  next(today) {
    const fresh = (index) => {
      const queue = this.trim(index, today);
      const front = queue[0];
      return front && (NEWS_QUEUES[index].again || front.key !== this.last) ? index : -1;
    };
    let from = fresh(0);
    if (from < 0) {
      from = fresh(1);
    }
    if (from < 0) {
      const at = fresh(3);
      from = at >= 0 && today - this.queues[3][0].stamp > NEWS_YOUNG ? at : -1;
    }
    if (from < 0) {
      from = fresh(2);
    }
    if (from < 0 && this.run < NEWS_RUN_MOST) {
      const young = this.queues[3].some((item) => today - item.stamp < NEWS_YOUNG);
      from = young ? fresh(3) : -1;
      if (from < 0) {
        from = fresh(4);
      }
      if (from < 0) {
        from = fresh(5);
      }
    }
    if (from >= 0) {
      return this.show(from);
    }
    this.run = 0;
    if (!this.fillers.length) {
      return null;
    }
    const line = this.fillers[Math.floor(this.random() * this.fillers.length)];
    this.last = newsKey(line.table, line.number);
    return {
      table: line.table,
      number: line.number,
      colour: line.colour,
      clickable: line.clickable,
      click: null,
      names: null,
    };
  }
  // Takes the headline at a queue's front to show: it goes to the back again while it has
  // showings left (0 at the start: for ever).
  show(index) {
    const queue = this.queues[index];
    const item = queue.shift();
    this.last = item.key;
    this.run++;
    if (item.left === 0) {
      queue.push(item);
    } else if (--item.left > 0) {
      queue.push(item);
    }
    const { table, number, colour, clickable, click, names } = item;
    return { table, number, colour, clickable, click, names };
  }
}
