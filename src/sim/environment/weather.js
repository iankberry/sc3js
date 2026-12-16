// SimCity 3000 Unlimited - the weather layer: the city's season and the state of its weather,
// which the city view takes to show its clouds and the rain under one of them (the view's part is
// not here: ui/ draws it).  No browser needed.  docs/systems/WEATHER-NOTES.md has every address.
//
// The layer is SIMMISC.DLL's class at 0x10041000, the city's +0xf8 (SIMCITY.DLL 0x100063e9; its
// getter is the city's slot 0x1a4).  Its turn (0x1001b4bb) is in the scheduler's monthly list, the
// same list as the budget's month (0x10007d88) and the water's (SIMUTIL 0x1000e8c4): the layer
// hands it the list number 4 (0x1001b3b8), as they do.  It also has a turn as the city begins
// (its slot 0x2c, which SIMCITY.DLL calls for every layer at 0x10006d95).  At each turn:
//
//   - a stopwatch of real time (QueryPerformanceCounter, in whole seconds: 0x1002f9e4) gives the
//     seconds since the last turn, and starts again;
//   - the date is read; the month is turned half a year where the city's place is south of the
//     equator (0x1001b6f4), and the season is (month - 1) / 3: 0 January to March, 1 April to June,
//     2 July to September, 3 October to December (0x1001b6e7);
//   - when the season is the one of the last turn, nothing more happens.  When it has changed: if
//     the last turn was less than 16 seconds ago, the weather is put at 0 (and only sent when it
//     was not 0 already); otherwise it is 2 in winter (season 0), 1 in spring (season 1) and 0 in
//     summer and autumn (0x1001b525 to 0x1001b685);
//   - three temperatures are drawn for the season (0x1001b7ce).  Nothing in the game reads them
//     (no other module asks the layer for them, and the layer's slots past 0x88 are _purecall),
//     so they are not kept here.
//
// The state goes to every part of the game as message 0xf2ed2a04 with a second figure that is
// never changed from 0 (0x1001b733).  The city view (SIMSPR.DLL 0x1002b526) only asks whether it is
// 0: so 1 and 2 are kept here as the game has them, and the view treats them alike.
//
// The place on the globe is two figures, 130 and 37 (0x1001ba5c), never saved and set by nothing
// found, so every city is north of the equator.  The layer keeps nothing in the city file (its
// save and load slots, 0x20 and 0x28, do nothing): a city opens with no weather, and the season is
// read afresh.
//
// The 16 seconds are real time, so the rule is only felt when a month goes by in less: at the
// game's speeds a month takes 20 seconds at the fastest (app/clock.js), so in play a change of
// season brings its weather; a city run flat out (the checks, a paused-then-caught-up page) has
// none.

// 16 whole seconds of real time between two turns (0x1001b525: cmp [esi+0x78], 0x10)
export const WEATHER_GAP_MS = 16000;

// The city's place on the globe (0x1001b1e6, 0x1001ba5c): the second figure below nothing would
// be south of the equator (0x1001b6db).
export const WEATHER_PLACE = [130, 37];

// The weather's states as the layer sends them.
export const WEATHER_NONE = 0;
export const WEATHER_SPRING = 1;
export const WEATHER_WINTER = 2;

// The season of a month, 1 to 12, at a place north (false) or south (true) of the equator: 0 to 3
// (0x1001b6e7, 0x1001b6f4; C's division rounds towards nought, so the turned month 0 is season 0).
export function weatherSeason(month, south) {
  const m = south ? (month + 6) % 12 : month;
  return Math.trunc((m - 1) / 3);
}

// The weather a season brings when the month took long enough (0x1001b65f).
export function seasonWeather(season) {
  return season === 0 ? WEATHER_WINTER : season === 1 ? WEATHER_SPRING : WEATHER_NONE;
}

const realNow = () =>
  typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

export const weathering = {
  // The layer as the city begins: no weather, the season of today, the stopwatch started.
  // `clock` gives real time in milliseconds (the checks pass their own).
  startWeather(clock = realNow) {
    this.weatherClock = clock;
    this.weather = {
      state: WEATHER_NONE,
      second: 0,
      season: -1,
      place: WEATHER_PLACE.slice(),
      sent: 0,
    };
    this.weatherSince = null;
    this.weatherTurn();
  },
  // Whether the city is south of the equator (0x1001b6db).
  south() {
    return this.weather.place[1] < 0;
  },
  // The layer's turn (0x1001b4bb), each month and once as the city begins.  Returns the new state
  // when it was sent (the message 0xf2ed2a04), else undefined.
  weatherTurn() {
    const now = this.weatherClock();
    // whole seconds since the last turn; a stopwatch not yet started gives none (0x1002f9e4)
    const seconds = this.weatherSince === null ? 0 : Math.floor((now - this.weatherSince) / 1000);
    this.weatherSince = now;
    const season = weatherSeason(this.date.m, this.south());
    const w = this.weather;
    if (season === w.season) {
      return undefined;
    }
    w.season = season;
    if (seconds * 1000 < WEATHER_GAP_MS) {
      // only sent when there was weather to take away (0x1001b52f)
      return w.state !== WEATHER_NONE ? this.sendWeather(WEATHER_NONE) : undefined;
    }
    return this.sendWeather(seasonWeather(season));
  },
  // The message 0xf2ed2a04 (0x1001b733): the state is kept and goes to the view.  It is sent even
  // when it does not change.
  sendWeather(state) {
    this.weather.state = state;
    // how many times it was sent, for the view to roll its own dice on each (motion/sky.js)
    this.weather.sent = (this.weather.sent || 0) + 1;
    return state;
  },
};
