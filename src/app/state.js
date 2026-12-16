// What a page of the game holds while it runs, shared by every page built on this engine (the
// viewer in ui/, the game's own interface in game/): the one object that says which city is open,
// how it is being looked at and what the pointer is doing, the canvas the city is drawn on, and
// the list of things a page does about what the shared code only knows has happened.

// The canvas the city is drawn on: in every page it is the element with the id `view`.
export const canvas = document.getElementById('view');

export const ctx = canvas.getContext('2d');

export const state = {
  // the game folder in use: { name, kept } with kept 'handle', 'copy' or null (see folder.js)
  folder: null,
  assets: null,
  cities: [],
  // the game folder's building files (.bld), for the Building List Editor (app/building-list.js)
  buildingFiles: [],
  city: null,
  scene: null,
  zoom: 2,
  rot: 0,
  cam: { x: 0, y: 0 },
  dirty: true,
  visible: [],
  scenes: new Map(),
  name: '',
  zones: true,
  under: false,
  // which of the game's two views of the underground: 'pipes' or 'subway'
  underKind: 'pipes',
  grid: true,
  // what stands above the ground, each kind on or off (the game's View City Layers window)
  layers: { transport: true, power: true, flora: true, zoned: true, other: true },
  // the data map laid over the city (the window's City Layer Views), '' for none
  cityLayer: '',
  // which pollution the pollution map shows: 'air', 'water' or 'garbage'
  pollutionKind: 'air',
  // the data map the small map shows in place of the city (the Data Map window's Use As Map):
  // { map, kind }, or null
  mapShown: null,
  editor: null,
  sim: null,
  motion: null,
  // whether the city on show was made by the game page's New City window rather than read from a
  // file (the ticker welcomes a new city: game/news/headlines.js)
  openedNew: false,
  moving: !/[?&]still\b/.test(location.search),
  // ?invented: everything the game invents with the years may be built from the start, as with
  // the game's own switches for power, water and garbage buildings (sim/advisers/inventions.js,
  // inventAll; the tests use it to build in an early city)
  invented: /[?&]invented\b/.test(location.search),
  speed: 0,
  tool: 'look',
  zoneCode: 1,
  // beyond the game (app/extensions.js): the tag the zone tool lays with its zone, null (the
  // game's way) to leave tags as they are
  zoneTag: null,
  // what the Subway tool lays: 0 the tube, else the kind number of one of its two stations
  subwayKind: 0,
  // what the Highway tool lays: 0 the highway, 1 an on-ramp
  highwayKind: 0,
  item: null,
  hover: null,
  stroke: null,
  preview: null,
  unsaved: false,
  cityIndex: -1,
  free: false,
  disasters: true,
  // which of the port's pieces beyond the game are on (app/extensions.js): none but where a page
  // turns them on from its settings; the simulation of each city holds this object
  extensions: {},
  query: null,
  qb: null,
};

export const cache = { img: null, scene: null, x: 0, y: 0, w: 0, h: 0, px: null, own: null };

// the frame with everything that moves drawn on it
export const anim = {
  img: null,
  px: null,
  last: 0,
  drawn: 0,
  stale: false,
  surveyed: 0,
  shown: 0,
  parts: new WeakMap(),
  // the moving parts of buildings held still (the game's Preferences, "Other Animations" off):
  // each shows its script's picture at the start, kept apart from where the moving ones are
  partsStill: false,
  stillParts: new WeakMap(),
};

export const CITY_RE = /\.(sc3|st3|sct|snr)$/i;

// Which view of the underground is on: 'pipes', 'subway', or '' on the surface.
export const underView = () => (state.under ? state.underKind : '');

// What a page does about things the shared code only knows have happened.  The shared code calls
// these and never touches a page's own controls; each page puts its own functions here before
// anything runs (ui/main.js for the viewer, game/main.js for the game's interface).  Left as they
// are, they do nothing.
export const page = {
  // The size of the canvas in its own pixels.  The viewer's is its size on the page in CSS
  // pixels; the game's interface counts in whole blocks of screen pixels (game/screen.js).
  canvasSize: () => [canvas.clientWidth, canvas.clientHeight],
  // The city and what moves on it have just been drawn: a page draws what lies over them.
  drawOver() {},
  // One of the game's numbered sounds, and one of the events its sound engine answers
  // (sound/engine.js).  app/audio.js plays them.
  playSound() {},
  soundEvent() {},
  // What a Sound window says may have changed (app/audio.js): the song at each tick, and with
  // `all` anything else.
  soundShown() {},
  // A city was just written by cityFileBytes (app/save-file.js), for a page that keeps something
  // of it besides the file (the game page: game/frame/zone-tags-kept.js).  Null where none does.
  cityWritten: null,
  // The zoom or the rotation changed and the view is in place again.
  viewChanged() {},
  // Runs the fires, riots and storms for the seconds since the last frame and returns true when
  // something was wrecked (app/disasters.js does the work; a page says what it shows of it).
  runDisasters: () => false,
  // A jump of days at the fastest speed is about to begin running ahead of being shown
  // (app/clock.js): a page keeps what it shows of the city as it is until daysRan.
  jumpBegins() {},
  // A day of the simulation ran: `result` is what Sim.step() gave, `frame` the record of this
  // frame's days, or this jump's at the fastest speed ({ days, fire, riot, plant, now }), on which
  // a page may keep notes of its own.
  dayRan() {},
  // The days of this frame (or this jump) have run and are shown (at least one): `frame` as above.
  daysRan() {},
  // The city's picture was made again because the city changed.
  pictureRemade() {},
};
