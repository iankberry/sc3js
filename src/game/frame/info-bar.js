// The information bar along the bottom of the screen and the demand meter at its right end: the
// news ticker (ticker.js), the city's name, its population, the
// funds and the date, pause and play, the four lights of the clock's speeds, and the three bars of
// demand with their letters R, C and I.  Where everything goes is measured (frame-layout.js,
// docs/ui/FRAME-NOTES.md).
import { playSound } from '../../app/audio.js';
import { clock, setClockSpeed } from '../../app/clock.js';
import { cityFigures } from '../../app/figures.js';
import { state } from '../../app/state.js';
import { UI_FILE } from '../../gameui/art.js';
import { HotSpot, StripButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { SIGN, messageBox } from '../../gameui/message.js';
import { SOUND, speedSound } from '../../sound/one-shots.js';
import { BAR_FILL, BAR_PIECE, frameLayout } from './frame-layout.js';
import { hideStrip, showStrip } from '../news/ticker-strip.js';
import {
  TICKER_RUN,
  forgetNews,
  paintTicker,
  running,
  stepTicker,
  ticker,
  tickerSpot,
} from '../news/ticker.js';
import { gameMoney, takeQuery } from './tools.js';

// The bar's lit pictures (02F78C6D_MainUI.ixf): pause and play, each also in the yellow it turns
// under the pointer (an estimate: the film does not show what the yellow is for), one picture of
// the four lights
// for each speed, the small light that shows while the clock is paused, and the Query button's four
// states.
const LIT = {
  pause: 0x52fb06e0,
  pauseHot: 0x52fb06e1,
  play: 0x52fb06e2,
  playHot: 0x52fb06e3,
  lights: 0x52fb06e4,
  paused: 0x52fb06e9,
  query: 0x52fb06ea,
  news: 0x52fb06f0,
};

// Where the globe button is on the meter's panel (it fits the panel's own drawing there).  The
// texts call it "News" (SC3StringsGUI 0x14), but the game makes it Visit SimCity Exchange: button
// 0x7d1 with the tip SEStringsUI 0x190 (SIMUI.DLL 0x10064fd9 to 0x10065093).
const NEWS_AT = [7, 0];

// What the globe button says and asks, in SEStringsUI: its tip and the message's title, the
// message, and its two answers' words (SC3StringsMessage OK and Cancel).
const EXCHANGE = { table: 'sestringsui', title: 0x190, text: 0x1f9 };

// Where the game sends the browser: its address with the language put in for %LANGUAGE% (SC3U.exe
// 0x414068, 0x413ac3).  The language's spelling there is an estimate; the site has long gone.
const EXCHANGE_ADDRESS = 'http://www.simcity.com/english/exchange/';

// The sizes of pause, play and one light, and where the small paused light sits in the lights.
const PAUSE = [22, 22];

const PLAY = [26, 22];

const LIGHT = [12, 23];

const PAUSED_AT = [4, 5];

// The bar's words: the game's navy, in its small font.
const INK = '#31347b';

const FONT = 'main9';

// The texts of SC3StringsGUI the bar uses: "Pop:", the tips of pause and play, the names of the
// four speeds, which follow one another, and the Query button's tip.
const TEXT = { pop: 0x40, pause: 0x64, play: 0x65, speed: 0x66, query: 0x3c };

// The meter's letters between its two sets of tracks: SC3StringsGUI 0x41, 0x42 and 0x43 ("R",
// "C", "I", next to "Pop:"), in the bar's navy and small font, each letter's cell at its left
// edge on the panel and the tops of the capitals at row 52.  Measured on film (Longplay #1, parts
// 3, 10 and 20, the panel at (1719, 992)): the letters' ink there is MAIN9's R, C and I to the
// pixel.  The game's rule for where they go was not read; these are the places on film.
const LETTERS = { texts: [0x41, 0x42, 0x43], at: [3, 13, 25], top: 52 };

// The demand meter (docs/ui/FRAME-NOTES.md): its picture, and for residential, commercial and
// industrial the left edge of a track 5 wide and its colour.  A bar above nothing grows up from
// row 50, one below it down from row 62, 16 rows at the most.
const METER = {
  picture: 0x42fb77f6,
  tracks: [
    ['r', 5, '#14ba24'],
    ['c', 14, '#0000c7'],
    ['i', 23, '#c0c41d'],
  ],
  w: 5,
  up: 50,
  down: 62,
  rows: 16,
};

const frame = { desk: null, bar: null, meter: null, layout: null };

// Whether the player may change the clock's speed.  A scenario's Set Scenario Speed takes it away
// with its second number 0 and gives it back with 1 (SCENARIO.DLL 0x1000a448 posts 0x54e23ee9
// with that number; SIMUI.DLL 0x10025a39 and 0x10026144, the speed controls, switch themselves off,
// window flag 2, while it is 0, and stay off over a new game's start).  The scripts take it away
// for their opening messages and give it back after; Criminalville never does.
const speedChoice = { free: true };

// Whether the player may change the speed now (a scenario may hold it).
export const speedFree = () => speedChoice.free;

// Gives the player the speed controls, or takes them away (pause, play, the lights, the keys).
export function freeSpeed(free) {
  speedChoice.free = free !== false;
  if (frame.bar) {
    for (const control of frame.bar.controls) {
      if (/^(pause|play|speed\d)$/.test(control.name)) {
        control.disabled = !speedChoice.free;
      }
    }
  }
  if (frame.desk) {
    frame.desk.touch();
  }
}

// The player's choice of a speed (the bar, the keys, our settings window), which a scenario may
// have taken away.
export function askSpeed(speed, resumed = false) {
  if (speedChoice.free) {
    chooseSpeed(speed, resumed);
  }
}

// Sets the clock's speed and shows it everywhere it is shown, with the game's sound for it where
// the speed changes: the pause sound, a speed's own, and the play sound when the clock is started
// again at the speed it had (`resumed`: the play button and the pause key).
export function chooseSpeed(speed, resumed = false) {
  const was = state.speed;
  setClockSpeed(speed);
  if (state.speed !== was) {
    playSound(resumed && state.speed ? SOUND.play : speedSound(state.speed));
  }
  if (frame.desk) {
    frame.desk.touch();
  }
}

// The simulation's population as the game counts it, on the first of each month.
const population = () => {
  const sim = state.sim;
  return sim && sim.ready ? (sim.shown === undefined ? sim.stats.pop : sim.shown) : 0;
};

// The population and demand the bar showed as a jump's days began to run ahead of it at the
// fastest speed (app/clock.js): they stay until the jump is shown, as the date does.
let held = null;
export function holdBar() {
  const sim = state.sim;
  held = { pop: population(), bars: { r: 0, c: 0, i: 0, ...(sim && sim.ready && sim.bars) } };
}

// What the bar says, for the tests and for knowing when to draw it again.
export function barNow() {
  const city = cityFigures();
  const sim = state.sim;
  const art = frame.desk ? frame.desk.paint.art : null;
  const kept = clock.ahead && held;
  const bars = kept ? held.bars : sim && sim.ready && sim.bars ? sim.bars : { r: 0, c: 0, i: 0 };
  return {
    name: city ? city.name : '',
    pop:
      (art ? art.text('sc3stringsgui', TEXT.pop) : '') +
      ' ' +
      (kept ? held.pop : population()).toLocaleString('en-US'),
    funds: city ? gameMoney(city.funds) : '',
    date: city ? city.date : '',
    speed: state.speed,
    held: !!(city && city.held),
    // how many rows each bar of the meter shows, below nothing as a number below it
    demand: METER.tracks.map(([kind]) => Math.round(bars[kind] * METER.rows)),
    // the meter's letters
    letters: art ? LETTERS.texts.map((number) => art.text('sc3stringsgui', number)).join('') : '',
  };
}

// Words centred between two columns of the bar, the tops of their capitals at `top`.
function centred(g, paint, text, [left, right, top]) {
  const w = paint.width(FONT, text) - 1;
  const x = left + Math.max(0, Math.round((right - left - w) / 2));
  paint.text(g, FONT, text, x, top - paint.capTop(FONT), INK);
}

function paintBar(g, paint) {
  const { kind, fills, h } = frame.layout.bar;
  const fill = paint.image(BAR_FILL.file, BAR_FILL.number);
  if (fill) {
    for (const x of fills) {
      g.drawImage(fill, 0, 0, BAR_FILL.w, h, x, 0, BAR_FILL.w, h);
    }
  }
  const piece = paint.image(kind.file, BAR_PIECE);
  if (piece) {
    g.drawImage(piece, 0, 0);
  }
  paintTicker(g, paint, kind.ticker);
  const now = barNow();
  centred(g, paint, now.name, kind.name);
  centred(g, paint, now.pop, kind.pop);
  centred(g, paint, now.funds, kind.funds);
  centred(g, paint, now.date, kind.date);
  const lit = (number, [x, y]) => {
    const image = paint.image(UI_FILE.frame, number);
    if (image) {
      g.drawImage(image, x, y);
    }
  };
  if (!now.speed) {
    lit(LIT.pause, kind.pause);
    lit(LIT.paused, [kind.lights[0] + PAUSED_AT[0], kind.lights[1] + PAUSED_AT[1]]);
  } else {
    lit(LIT.play, kind.play);
    // while a disaster holds the clock the game's lights are grey: the bar's own drawing
    if (!now.held) {
      lit(LIT.lights + now.speed - 1, kind.lights);
    }
  }
}

// The bar's controls: pause, play, a light for each speed, Query.
function fillBar() {
  const win = frame.bar;
  const { kind } = frame.layout.bar;
  const art = frame.desk.paint.art;
  const tip = (spot, number) => {
    spot.tip = art.text('sc3stringsgui', number);
    spot.tipSide = 'above';
    return spot;
  };
  win.controls = [];
  win.add(tickerSpot(frame.desk, kind.ticker), 'ticker');
  // under the pointer each turns yellow
  const hot =
    (number, [x, y]) =>
    (g, paint, look) => {
      const image = look.hot && speedChoice.free ? paint.image(UI_FILE.frame, number) : null;
      if (image) {
        g.drawImage(image, x, y);
      }
    };
  // pause, play and the lights make the clock's own sounds (chooseSpeed), not a button's click
  const pause = new HotSpot(...kind.pause, ...PAUSE, () => askSpeed(0));
  pause.quiet = true;
  pause.disabled = !speedChoice.free;
  pause.paintIt = hot(LIT.pauseHot, kind.pause);
  win.add(tip(pause, TEXT.pause), 'pause');
  const play = new HotSpot(...kind.play, ...PLAY, () => askSpeed(clock.resume, true));
  play.paintIt = hot(LIT.playHot, kind.play);
  play.quiet = true;
  play.disabled = !speedChoice.free;
  win.add(tip(play, TEXT.play), 'play');
  for (let speed = 1; speed <= 4; speed++) {
    const x = kind.lights[0] + (speed - 1) * LIGHT[0];
    const light = new HotSpot(x, kind.lights[1], ...LIGHT, () => askSpeed(speed));
    light.quiet = true;
    light.disabled = !speedChoice.free;
    win.add(tip(light, TEXT.speed + speed - 1), 'speed' + speed);
  }
  // the round question mark is the game's Query tool (its manual's "Query Tool", its tip, and
  // SIMUI.DLL 0x10026973): a click puts away whatever is in hand and takes Query up.  It is a
  // push button: on film it is never shown down while Query is the tool.
  const query = new StripButton(
    ...kind.query,
    { file: UI_FILE.frame, number: LIT.query, w: 40, h: 39 },
    takeQuery,
  );
  win.add(tip(query, TEXT.query), 'query');
}

function paintMeter(g, paint) {
  const image = paint.image(UI_FILE.frame, METER.picture);
  if (image) {
    g.drawImage(image, 0, 0);
  }
  LETTERS.texts.forEach((number, index) => {
    const text = paint.art.text('sc3stringsgui', number);
    paint.text(g, FONT, text, LETTERS.at[index], LETTERS.top - paint.capTop(FONT), INK);
  });
  barNow().demand.forEach((rows, index) => {
    const [, x, colour] = METER.tracks[index];
    g.fillStyle = colour;
    if (rows > 0) {
      g.fillRect(x, METER.up - rows + 1, METER.w, rows);
    } else if (rows < 0) {
      g.fillRect(x, METER.down, METER.w, -rows);
    } else {
      g.fillRect(x, METER.up, METER.w, 1);
    }
  });
}

// Moves the ticker on to `now` (milliseconds).  While it runs its headlines are shown on the strip
// over the bar, which the browser moves (ticker-strip.js); where the strip cannot show them they
// are drawn in the ticker's part of the layer, again where they moved.  The page calls it before
// each frame's windows are laid over the city.
export function runTicker(now) {
  const desk = frame.desk;
  if (!desk || !frame.layout || !desk.windows.includes(frame.bar)) {
    if (hideStrip()) {
      ticker.onStrip = false;
    }
    return;
  }
  const moved = stepTicker(now, desk.paint);
  const rect = frame.layout.bar.kind.ticker;
  const was = ticker.onStrip;
  if (running()) {
    ticker.onStrip = showStrip(ticker, TICKER_RUN, desk.paint, frame.bar, rect);
  } else {
    hideStrip();
    ticker.onStrip = false;
  }
  if ((moved && !ticker.onStrip) || was !== ticker.onStrip) {
    const [x, y, w, h] = rect;
    desk.touchPart(frame.bar.x + x, frame.bar.y + y, w, h);
  }
}

// Stops the ticker as the city closes: the strip over the bar is taken away (the browser would
// otherwise go on moving it over the opening screens until its tape ran out, since nothing runs
// the ticker there) and the city's headlines go with it.
export function stopTicker() {
  hideStrip();
  ticker.onStrip = false;
  forgetNews();
}

// The globe button: the game says it will open the browser on SimCity.com, and on OK does
// (SIMUI.DLL 0x10065387: the message box answers 0x5301814a for OK; it then asks again only where
// the computer seems not to be on the internet, 0x1fa, which a page is).  Here the address opens
// in a new tab.  Returns the message box.
function visitExchange(desk) {
  const art = desk.paint.art;
  const words = (table, number) => art.text(table, number);
  return messageBox(desk, {
    title: words(EXCHANGE.table, EXCHANGE.title),
    text: words(EXCHANGE.table, EXCHANGE.text),
    sign: SIGN.note,
    buttons: [words('sc3stringsmessage', 0x19), words('sc3stringsmessage', 7)],
    answer: (index) => {
      if (index === 0) {
        window.open(EXCHANGE_ADDRESS, '_blank', 'noopener');
      }
    },
    room: frameLayout(desk.w, desk.h).city,
  });
}

// Opens the bar and the meter on a desk.
export function openBar(desk) {
  frame.desk = desk;
  frame.bar = new GameWindow({
    name: 'infobar',
    w: 0,
    h: 0,
    panel: true,
    place: (w, h) => {
      frame.layout = frameLayout(w, h);
      const { x, y, w: wide, h: tall } = frame.layout.bar;
      Object.assign(frame.bar, { x, y, w: wide, h: tall });
      fillBar();
    },
    paintPanel: paintBar,
  });
  frame.meter = new GameWindow({
    name: 'demand',
    w: 0,
    h: 0,
    panel: true,
    place: (w, h) => {
      const { x, y, w: wide, h: tall } = frameLayout(w, h).meter;
      Object.assign(frame.meter, { x, y, w: wide, h: tall });
    },
    paintPanel: paintMeter,
  });
  // the globe button at the meter's top: Visit SimCity Exchange
  const strip = { file: UI_FILE.frame, number: LIT.news, w: 33, h: 30 };
  const news = new StripButton(...NEWS_AT, strip, () => visitExchange(desk));
  news.tip = desk.paint.art.text(EXCHANGE.table, EXCHANGE.title);
  frame.meter.add(news, 'news');
  desk.open(frame.bar);
  desk.open(frame.meter);
}
