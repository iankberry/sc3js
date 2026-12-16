// Sound in a page: the one module that touches Web Audio.  It finds the game's sound files in
// the chosen folder, reads and decodes each the first time it is wanted, plays what the sound
// engine (sound/engine.js) asks for through three volumes (music, effects, ambience) and a mute,
// and keeps those settings.  The window that shows them is each page's own: the viewer's Sound
// panel (ui/audio.js), the game page's settings window.  docs/sound/SOUND-NOTES.md describes it.
//
// A browser lets a page make sound only once it has been clicked or a key pressed in it.  Until
// then the audio's clock stands still, and with it the music: the first song starts at the first
// click.
import { canvas, page, state, underView } from './state.js';
import { parseAudioTable, soundPath } from '../formats/audio-table.js';
import { XaDecoder, decodeXa } from '../formats/xa.js';
import { IN_TUBE } from '../motion/rules.js';
import { SCRIPTS } from '../sound/ambience.js';
import { soundView } from '../sound/buildings.js';
import { SOUND_EVENT, SoundEngine } from '../sound/engine.js';
import { toolSoundEvents } from '../sound/tool-sounds.js';

// a file of the game's Sound folder, and its path from there
const SOUND_FOLDER = /(?:^|\/)apps\/res\/sound\/(.+)$/i;

// seconds of a song decoded at a time, and how far ahead of the playing the pieces are queued (a
// page in the background is woken only now and then)
const SONG_PIECE = 10;

const SONG_AHEAD = 40;

// decoded sounds kept; the least recently made goes first (the ambience scripts play from a few
// dozen files at once)
const BUFFERS_MOST = 192;

// how often the engine is let do what has come due, in milliseconds
const TICK_EVERY = 100;

// where the settings of the Sound window are kept from one visit to the next, once the player
// has changed one (the first build kept its own starting volumes under SOUND_SETTINGS_OLD at
// every visit, which would hold a browser to them: that is thrown away)
const SOUND_SETTINGS = 'sc3k-sound-settings';

const SOUND_SETTINGS_OLD = 'sc3k-sound';

// The Ambience slider once started at 80, which made the background louder than the music;
// settings kept without this mark that still have it at 80 are taken to have it where it started,
// and start it at the new place.  Settings kept since are marked with this.
const SETTINGS_SINCE = 2;

const AMBIENCE_OLD_START = 80;

// The Sound window's settings as they come: the three volumes from 0 to 100, and the mute; and
// those of the game's Preferences window that are the sound's: each of the three switched on or
// off, and the songs switched off in its music list (by their numbers in the sound table).
const SOUND_AS_IT_COMES = {
  music: 60,
  effects: 60,
  ambience: 40,
  muted: false,
  musicOn: true,
  effectsOn: true,
  ambienceOn: true,
  songsOff: [],
};

// Everything the page's sound has in hand.
const audio = {
  // sound is off where the page is opened still (the browser tests), unless it is asked for
  wanted: !/[?&]still\b/.test(location.search) || /[?&]sound\b/.test(location.search),
  // the game's sound files by their path from the Sound folder, lower case: { path, read() }
  files: new Map(),
  engine: null,
  context: null,
  // the three buses, each going to the mute as a Web Audio gain
  buses: null,
  // the three volumes as the engine last set them, 0 to 1024, and the gain of each sound playing
  levels: { music: 614, effects: 614, ambience: 410 },
  gains: new Set(),
  master: null,
  // file -> a promise of its decoded samples
  buffers: new Map(),
  // the song being played: { song, decoder, nextAt, endsAt, sources }
  song: null,
  // the loop of the loading screen: { source, stopped }
  loop: null,
  // the background's held loops by name: { file, source, gain, stopped }
  held: new Map(),
  // the reverberations made (echoInto), by their figures
  echoes: null,
  // the voices of the ambience scripts by key: { source, gain, stopped }
  voices: new Map(),
  // the tile in the middle of the view, as last told to the engine
  centre: null,
  // seconds added to the audio's clock (the browser test runs it forward)
  skew: 0,
  // the Sound window's settings: the three volumes from 0 to 100, the mute, and the sound's part
  // of the game's Preferences
  settings: { ...SOUND_AS_IT_COMES, songsOff: [] },
  shownSong: null,
  why: 'Choose the game folder to hear the game’s sound.',
};

// How loud a sound handed over at a volume of 0 to 1024 on a bus is, as a gain: the game's mixer
// (GZSOUNDD.DLL 0x10005bdc) scales the volume by its group's volume, which is the bus's slider, and
// gives DirectSound 4000 / 1024 hundredths of a decibel for each step above -40 dB, and silence
// at 0.  So a sound at half of full is 20 dB down, not 6.
const gainOf = (volume, bus) => {
  const share = (Math.max(0, Math.min(1024, volume)) * audio.levels[bus]) / (1024 * 1024);
  return share > 0 ? 10 ** (-2 * (1 - share)) : 0;
};

// Gives a sound's gain node its loudness, and keeps it so that a slider that moves while it plays
// changes it too (the game sets the volume of each of its group's sounds again).
function setGain(gain, bus, volume, glide = false) {
  gain.level = { bus, volume };
  audio.gains.add(gain);
  if (glide) {
    gain.gain.setTargetAtTime(gainOf(volume, bus), audio.context.currentTime, 0.03);
  } else {
    gain.gain.value = gainOf(volume, bus);
  }
}

// The audio's clock in seconds, which the engine runs on.  It stands still until the page has
// been clicked.
const soundTime = () => (audio.context ? audio.context.currentTime : 0) + audio.skew;

// ----- the output the engine plays through -----

// Makes the audio context and its volumes.  The context runs at the rate of the game's sound, so
// that the pieces of a song join to the sample; where a browser will not have that it runs at
// its own.
function makeContext() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) {
    audio.why = 'This browser has no Web Audio, so there is no sound.';
    return;
  }
  try {
    audio.context = new Context({ sampleRate: 22050, latencyHint: 'interactive' });
  } catch {
    audio.context = new Context();
  }
  const context = audio.context;
  audio.master = context.createGain();
  audio.master.connect(context.destination);
  audio.buses = {};
  for (const bus of ['music', 'effects', 'ambience']) {
    audio.buses[bus] = context.createGain();
    audio.buses[bus].connect(audio.master);
  }
  applySettings();
}

// Asks the browser to let the sound run; it agrees once the page has been clicked.
function wakeAudio() {
  const context = audio.context;
  if (context && context.state === 'suspended') {
    context.resume().catch(() => {});
  }
}

// The decoded samples of a sound file as a promise of an AudioBuffer, or of null when the file is
// not in the folder or cannot be read.  XA is decoded here; WAV by the browser.
function bufferOf(file) {
  let made = audio.buffers.get(file);
  if (made) {
    return made;
  }
  const entry = audio.files.get(file);
  const context = audio.context;
  made = !entry
    ? Promise.resolve(null)
    : entry
        .read()
        .then((data) => {
          const bytes = new Uint8Array(data);
          if (!file.endsWith('.xa')) {
            return context.decodeAudioData(bytes.buffer);
          }
          const sound = decodeXa(bytes);
          return pieceBuffer(sound.samples, sound.rate);
        })
        .catch((error) => {
          console.warn('The sound ' + file + ' could not be read:', error);
          return null;
        });
  audio.buffers.set(file, made);
  if (audio.buffers.size > BUFFERS_MOST) {
    audio.buffers.delete(audio.buffers.keys().next().value);
  }
  return made;
}

// An AudioBuffer of 16-bit samples, one list for each channel.
function pieceBuffer(samples, rate) {
  const buffer = audio.context.createBuffer(samples.length, Math.max(1, samples[0].length), rate);
  samples.forEach((channel, i) => {
    const out = buffer.getChannelData(i);
    for (let k = 0; k < channel.length; k++) {
      out[k] = channel[k] / 32768;
    }
  });
  return buffer;
}

// A reverberation made to the game's figures (sound/vehicles.js, the horn's sound effect: EAX 1's
// volume, decay and damping, and the sound's mix), one for each set of figures, sent to `bus`.
// The tail is noise dying away over the decay time (to a thousandth, as reverberation times are
// measured), its high part faster by the damping (an estimate of what EAX does with it).
function echoInto(echo, bus) {
  const key = [echo.volume, echo.decay, echo.damping, echo.mix, bus].join();
  if (!audio.echoes) {
    audio.echoes = new Map();
  }
  if (!audio.echoes.has(key)) {
    const context = audio.context;
    const rate = context.sampleRate;
    const length = Math.ceil(echo.decay * rate);
    const tail = context.createBuffer(2, length, rate);
    for (let c = 0; c < 2; c++) {
      const out = tail.getChannelData(c);
      let low = 0;
      for (let i = 0; i < length; i++) {
        const t = i / rate;
        const noise = Math.random() * 2 - 1;
        low += 0.2 * (noise - low);
        const lowPart = low * Math.pow(10, (-3 * t) / echo.decay);
        const highPart = (noise - low) * Math.pow(10, (-3 * t) / (echo.decay * echo.damping));
        out[i] = lowPart + highPart;
      }
    }
    const convolver = context.createConvolver();
    convolver.buffer = tail;
    const wet = context.createGain();
    wet.gain.value = echo.volume * echo.mix;
    convolver.connect(wet);
    wet.connect(audio.buses[bus]);
    audio.echoes.set(key, convolver);
  }
  return audio.echoes.get(key);
}

// Starts a buffer on a bus at a volume of 0 to 1024, at the audio's time `at` (now if left out),
// with a reverberation where `echo` gives one.
function startBuffer(buffer, bus, volume, at, loop = false, echo = null) {
  const context = audio.context;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = loop;
  const gain = context.createGain();
  setGain(gain, bus, volume);
  source.connect(gain);
  gain.connect(audio.buses[bus]);
  if (echo) {
    gain.connect(echoInto(echo, bus));
  }
  source.addEventListener('ended', () => audio.gains.delete(gain));
  source.start(at || 0);
  return source;
}

// Decodes and queues the pieces of the song that fall within the next stretch of time.
function pumpSong() {
  const playing = audio.song;
  const context = audio.context;
  if (!playing || !playing.decoder) {
    return;
  }
  const decoder = playing.decoder;
  while (!decoder.done && playing.nextAt < context.currentTime + SONG_AHEAD) {
    const samples = decoder.decode(SONG_PIECE * decoder.rate);
    if (!samples[0].length) {
      break;
    }
    const buffer = pieceBuffer(samples, decoder.rate);
    const source = startBuffer(buffer, 'music', 1024, playing.nextAt);
    playing.sources.add(source);
    source.onended = () => playing.sources.delete(source);
    playing.nextAt += buffer.duration;
  }
}

// Takes a voice of an ambience script off its bus.
function unplug(voice) {
  voice.gain.disconnect();
  audio.gains.delete(voice.gain);
  if (voice.panner) {
    voice.panner.disconnect();
  }
}

const soundOutput = {
  // Plays a file once.  Before the page has been clicked nothing is played: sounds do not wait
  // in a queue to go off together later.
  play(file, { bus, volume, ended, echo }) {
    const done = ended || (() => {});
    const context = audio.context;
    if (!context || context.state !== 'running') {
      done();
      return;
    }
    bufferOf(file).then((buffer) => {
      if (buffer && context.state === 'running') {
        startBuffer(buffer, bus, volume, 0, false, echo).onended = done;
      } else {
        done();
      }
    });
  },
  // Starts a held loop under its name, or changes its volume.  The volume glides to its new
  // value over the tenth of a second the engine takes between steps.
  hold(key, file, { bus, volume }) {
    const context = audio.context;
    if (!context) {
      return;
    }
    let held = audio.held.get(key);
    if (held && held.file !== file) {
      this.release(key);
      held = null;
    }
    if (held) {
      setGain(held.gain, bus, volume, true);
      return;
    }
    const gain = context.createGain();
    setGain(gain, bus, volume);
    gain.connect(audio.buses[bus]);
    held = { file, source: null, gain, stopped: false };
    audio.held.set(key, held);
    bufferOf(file).then((buffer) => {
      if (buffer && !held.stopped) {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        source.start(0);
        held.source = source;
      }
    });
  },
  release(key) {
    const held = audio.held.get(key);
    audio.held.delete(key);
    if (held) {
      held.stopped = true;
      if (held.source) {
        held.source.stop();
      }
      held.gain.disconnect();
      audio.gains.delete(held.gain);
    }
  },
  // Plays a cell of an ambience script under its key: at a speed (which sets its pitch), panned
  // -1 (left) to 1 (right), once or round and round.  `ended` is called when it has finished, been
  // stopped or could not be played.
  voice(key, file, { bus, volume, rate = 1, pan = 0, loop = false, ended }) {
    const done = ended || (() => {});
    this.voiceStop(key);
    const context = audio.context;
    if (!context || context.state !== 'running') {
      done();
      return;
    }
    const voice = { source: null, gain: context.createGain(), stopped: false, done };
    setGain(voice.gain, bus, volume);
    if (context.createStereoPanner) {
      const panner = context.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      panner.connect(audio.buses[bus]);
      voice.gain.connect(panner);
      voice.panner = panner;
    } else {
      voice.gain.connect(audio.buses[bus]);
    }
    audio.voices.set(key, voice);
    bufferOf(file).then((buffer) => {
      if (!buffer || voice.stopped || context.state !== 'running') {
        if (audio.voices.get(key) === voice) {
          audio.voices.delete(key);
          unplug(voice);
        }
        if (!voice.stopped) {
          done();
        }
        return;
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      source.playbackRate.value = rate;
      source.connect(voice.gain);
      source.onended = () => {
        if (audio.voices.get(key) === voice) {
          audio.voices.delete(key);
        }
        unplug(voice);
        done();
      };
      source.start(0);
      voice.source = source;
    });
  },
  // Changes a voice's volume, and its place when `pan` is given, gliding over a few hundredths of
  // a second.
  voiceVolume(key, volume, { pan } = {}) {
    const voice = audio.voices.get(key);
    if (voice && audio.context) {
      setGain(voice.gain, voice.gain.level.bus, volume, true);
      if (voice.panner && Number.isFinite(pan)) {
        voice.panner.pan.setTargetAtTime(
          Math.max(-1, Math.min(1, pan)),
          audio.context.currentTime,
          0.03,
        );
      }
    }
  },
  // Stops a voice at once.
  voiceStop(key) {
    const voice = audio.voices.get(key);
    audio.voices.delete(key);
    if (!voice) {
      return;
    }
    voice.stopped = true;
    if (voice.source) {
      voice.source.onended = null;
      voice.source.stop();
    }
    unplug(voice);
    voice.done();
  },
  // Repeats a file until stopLoop().
  loop(file, { bus, volume }) {
    this.stopLoop();
    if (!audio.context) {
      return;
    }
    const loop = (audio.loop = { source: null, stopped: false });
    bufferOf(file).then((buffer) => {
      if (buffer && !loop.stopped) {
        loop.source = startBuffer(buffer, bus, volume, 0, true);
      }
    });
  },
  stopLoop() {
    const loop = audio.loop;
    audio.loop = null;
    if (loop) {
      loop.stopped = true;
      if (loop.source) {
        loop.source.stop();
      }
    }
  },
  // Plays a song from its start, a piece at a time.  The engine is told when it has ended
  // (tickSound).
  startSong(song) {
    this.stopSong();
    const entry = audio.files.get(song.file);
    const context = audio.context;
    if (!entry || !context) {
      return;
    }
    const playing = (audio.song = {
      song,
      decoder: null,
      nextAt: 0,
      endsAt: Infinity,
      sources: new Set(),
    });
    entry
      .read()
      .then((data) => {
        if (audio.song !== playing) {
          return;
        }
        playing.decoder = new XaDecoder(new Uint8Array(data));
        playing.nextAt = context.currentTime + 0.05;
        playing.endsAt = soundTime() + 0.05 + playing.decoder.samples / playing.decoder.rate;
        pumpSong();
      })
      .catch((error) => {
        console.warn('The song ' + song.file + ' could not be read:', error);
        if (audio.song === playing) {
          playing.endsAt = soundTime();
        }
      });
  },
  stopSong() {
    const playing = audio.song;
    audio.song = null;
    if (playing) {
      for (const source of playing.sources) {
        source.onended = null;
        source.stop();
      }
    }
  },
  // A volume of the engine's, 0 to 1024: the Sound window's sliders are these.
  setVolume(bus, volume) {
    audio.levels[bus] = Math.max(0, Math.min(1024, volume));
    for (const gain of audio.gains) {
      if (gain.level.bus === bus) {
        setGain(gain, bus, gain.level.volume, true);
      }
    }
  },
};

// ----- the engine's clock -----

// Lets the engine do what has come due, keeps the song's pieces coming, tells the engine when the
// song has ended and lets the page keep its Sound window's line about it true.  Runs ten times a
// second, as the engine's own tick does, so that the ambience scripts start their sounds on their
// beats; on in the background a browser slows it to once a second.
function tickSound() {
  const engine = audio.engine;
  if (!engine) {
    return;
  }
  const now = soundTime();
  const playing = audio.song;
  if (playing && now >= playing.endsAt) {
    soundOutput.stopSong();
    engine.now = playing.endsAt;
    engine.songEnded();
  }
  tellCentre();
  engine.tick(now);
  pumpSong();
  page.soundShown();
}

// The tile in the middle of the view, or null when no city is on the screen.
function viewCentre() {
  const scene = state.scene;
  if (!scene || !state.city) {
    return null;
  }
  const x = state.cam.x + canvas.width / 2;
  const y = state.cam.y + canvas.height / 2;
  const picked = scene.pickTile(x, y);
  if (picked) {
    return [picked[0], picked[1]];
  }
  const N = state.city.N;
  const [u, v] = scene.screenToTile(x, y);
  const inside = (value) => Math.max(0, Math.min(N - 1, Math.round(value)));
  return [inside(u), inside(v)];
}

// Tells the engine where the view is when it has moved (the game's event 3000).
function tellCentre() {
  const centre = viewCentre();
  if (centre && (!audio.centre || centre[0] !== audio.centre[0] || centre[1] !== audio.centre[1])) {
    audio.centre = centre;
    audio.engine.event(SOUND_EVENT.viewAt, centre[0], centre[1]);
  }
}

// What is in view, for the engine's look: the tile in the middle and every tile whose ground is
// drawn inside the window.  The game tests a tile against a box and a diamond round the middle
// of the view (AUDIO.DLL 0x100097b2), its own way of asking the same; here the tile's place on
// the screen is asked directly.
function viewLook() {
  const scene = state.scene;
  const centre = viewCentre();
  if (!scene || !centre) {
    return null;
  }
  const N = state.city.N;
  const width = canvas.width;
  const height = canvas.height;
  const { x: left, y: top } = state.cam;
  // the box of map tiles the window's corners fall on, wide enough for hills
  let x0 = N;
  let y0 = N;
  let x1 = 0;
  let y1 = 0;
  for (const [px, py] of [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ]) {
    const [u, v] = scene.screenToTile(left + px, top + py);
    x0 = Math.min(x0, u);
    y0 = Math.min(y0, v);
    x1 = Math.max(x1, u);
    y1 = Math.max(y1, v);
  }
  const margin = 12;
  const from = (value) => Math.max(0, Math.floor(value) - margin);
  const to = (value) => Math.min(N - 1, Math.ceil(value) + margin);
  const tiles = [];
  for (let y = from(y0); y <= to(y1); y++) {
    for (let x = from(x0); x <= to(x1); x++) {
      const [px, py] = scene.tileToScreen(x, y);
      if (px >= left && px < left + width && py >= top && py < top + height) {
        tiles.push([x, y]);
      }
    }
  }
  return { centre, tiles };
}

// The vehicles in the street that carry a sound, for the engine (sound/vehicles.js), as the
// game's street simulation tells its engine about each: its three sound numbers (the vehicle's
// record, VATTRIB), how many ways it has taken, how long it has been held up, and whether it is
// inside the window and how far to the side, -1 at the left edge to 1 at the right.  Vehicles in a
// tunnel or in the subway are not in the window.  Cars are drawn from zoom 3/5 in; further out none
// is in the window.
function vehicleList() {
  const motion = state.motion;
  const scene = state.scene;
  if (!motion || !scene) {
    return [];
  }
  const info = state.assets.vehicleInfo;
  const width = canvas.width;
  const height = canvas.height;
  const { x: left, y: top } = state.cam;
  const drawn = scene.zoom >= 3 && !scene.options.underground;
  const spot = { x: 0, y: 0, dx: 0, dy: 0, lift: 0, rise: 0 };
  const list = [];
  for (const car of motion.cars) {
    const record = info.get(car.type);
    const sounds = record && record.sounds;
    if (!sounds || !(sounds[0] || sounds[1] || sounds[2])) {
      continue;
    }
    let inView = false;
    let across = 0;
    if (drawn && car.rail !== IN_TUBE && !(car.under > 0)) {
      motion.where(car, spot);
      const [sx, sy] = scene.point(spot.x, spot.y, motion.level(car.k, spot.x, spot.y, spot.lift));
      inView = sx >= left && sx < left + width && sy >= top && sy < top + height;
      across = (sx - left - width / 2) / (width / 2);
    }
    list.push({
      key: car,
      sounds,
      ways: car.ways || 0,
      held: car.held || 0,
      inView,
      across,
    });
  }
  // the planes, ships, boats and helicopters (motion/craft.js), drawn from zoom 2/5 in; an
  // aircraft's height above the ground goes to the engine in the game's units, taken as 256 to a
  // step of land as a tile is 256 (the helicopter's 0x1400 is read as 20 steps, motion/rules.js)
  const craftDrawn = scene.zoom >= 2 && !scene.options.underground;
  for (const craft of motion.craftHeard ? motion.craftHeard() : []) {
    let inView = false;
    let across = 0;
    const above = Math.max(0, craft.h - craft.ground);
    if (craftDrawn) {
      const [sx, gy] = scene.point(craft.x, craft.y, craft.ground);
      const sy = gy - above * scene.heightStep;
      inView = sx >= left && sx < left + width && sy >= top && sy < top + height;
      across = (sx - left - width / 2) / (width / 2);
    }
    list.push({
      key: craft.key,
      sounds: craft.sounds,
      ways: 0,
      held: 0,
      inView,
      across,
      above: Math.round(above * CRAFT_UNITS),
    });
  }
  return list;
}

// the game's units of height in a step of land, for an aircraft's height (an estimate)
const CRAFT_UNITS = 256;

// Runs the engine's clock forward by a number of seconds, a second at a time, as if they had
// passed: the browser test's way to a song's end and through the quiet after it.
export function skipSound(seconds) {
  for (let left = seconds; left > 0; left -= 1) {
    audio.skew += Math.min(1, left);
    tickSound();
  }
}

// ----- the page's side -----

// Tells the engine something happened (SOUND_EVENT, sound/engine.js): the one call the tools, the
// view and the windows make.  Nothing happens where the game folder had no sound.
export function soundEvent(number, a = 0, b = 0) {
  if (audio.engine) {
    audio.engine.event(number, a, b);
  }
}

// Plays one of the game's numbered sounds once (sound/one-shots.js); 0 plays nothing.
export function playSound(number) {
  if (number) {
    soundEvent(SOUND_EVENT.play, number);
  }
}

// Sends the sound events of one step of a tool that holds its sound (sound/tool-sounds.js):
// `phase` 'step' or 'end', `outcome` as toolOutcome gives it.
export function toolSounds(tool, phase, outcome) {
  for (const [number, a, b] of toolSoundEvents(tool, phase, outcome)) {
    soundEvent(number, a, b);
  }
}

// The texts of the ambience scripts in the folder, by their paths (sound/ambience.js, SCRIPTS).
async function readScripts() {
  const texts = new Map();
  for (const path of Object.values(SCRIPTS)) {
    const entry = audio.files.get(path);
    if (!entry) {
      continue;
    }
    try {
      texts.set(path, new TextDecoder('latin1').decode(await entry.read()));
    } catch (error) {
      console.warn('The ambience script ' + path + ' could not be read:', error);
    }
  }
  return texts;
}

// Looks through the files of a game folder ({ path, read() } each) for its sound, reads the
// table of sounds and starts the loop of the loading screen.  Called as a folder is opened,
// before its other files are read.
export async function soundFolder(files) {
  soundOutput.stopSong();
  soundOutput.stopLoop();
  for (const key of [...audio.held.keys()]) {
    soundOutput.release(key);
  }
  for (const key of [...audio.voices.keys()]) {
    soundOutput.voiceStop(key);
  }
  audio.engine = null;
  audio.files = new Map();
  audio.buffers = new Map();
  if (!audio.wanted) {
    audio.why = 'Sound is switched off for this page (it was opened with ?still).';
    page.soundShown(true);
    return;
  }
  for (const file of files) {
    const inside = SOUND_FOLDER.exec(file.path.replace(/\\/g, '/'));
    if (inside) {
      audio.files.set(soundPath(inside[1]), file);
    }
  }
  const table = audio.files.get('audio.ini');
  if (!table) {
    audio.why = audio.files.size
      ? 'The game’s table of sounds (Apps/Res/Sound/AUDIO.INI) was not in the folder.'
      : 'The game’s sounds (Apps/Res/Sound) were not in the folder, so there is no sound. A copy of the game’s files kept in this browser before sound was added has none: choose the folder again.';
    page.soundShown(true);
    return;
  }
  try {
    const bytes = new Uint8Array(await table.read());
    let text = '';
    for (let i = 0; i < bytes.length; i++) {
      text += String.fromCharCode(bytes[i]);
    }
    if (!audio.context) {
      makeContext();
    }
    if (!audio.context) {
      page.soundShown(true);
      return;
    }
    const engine = new SoundEngine(parseAudioTable(text), soundOutput);
    engine.useScripts(await readScripts());
    audio.engine = engine;
    audio.why = '';
    applySettings();
    audio.engine.now = soundTime();
    audio.engine.event(SOUND_EVENT.loading);
  } catch (error) {
    console.warn('The game’s sound could not be set up:', error);
    audio.why = 'The game’s sound could not be set up: ' + error.message;
  }
  page.soundShown(true);
}

// A city has been opened: the engine is told about it, the loading loop ends and a song starts.
export function soundCity() {
  const engine = audio.engine;
  if (!engine) {
    return;
  }
  engine.now = soundTime();
  engine.event(SOUND_EVENT.cityClosed);
  if (state.sim && state.sim.ready) {
    engine.cityMade(state.sim, () => soundView(underView()), viewLook, vehicleList);
  }
  audio.centre = null;
  engine.event(SOUND_EVENT.zoom, state.zoom + 1);
  engine.event(SOUND_EVENT.inCity);
  tickSound();
}

// The city has been closed and the game's menu is up again: the city's sound and its song stop
// and the loop of the menus plays.
export function soundMenu() {
  const engine = audio.engine;
  if (!engine) {
    return;
  }
  engine.now = soundTime();
  engine.event(SOUND_EVENT.cityClosed);
  engine.event(SOUND_EVENT.loading);
}

// ----- the settings -----

// Reads the settings kept from an earlier visit.
function loadSettings() {
  try {
    localStorage.removeItem(SOUND_SETTINGS_OLD);
    const kept = JSON.parse(localStorage.getItem(SOUND_SETTINGS) || 'null');
    const old = kept && kept.since !== SETTINGS_SINCE && kept.ambience === AMBIENCE_OLD_START;
    for (const key of ['music', 'effects', 'ambience']) {
      if (kept && Number.isFinite(kept[key]) && !(old && key === 'ambience')) {
        audio.settings[key] = Math.max(0, Math.min(100, kept[key]));
      }
    }
    audio.settings.muted = !!(kept && kept.muted);
    for (const key of ['musicOn', 'effectsOn', 'ambienceOn']) {
      audio.settings[key] = !kept || kept[key] !== false;
    }
    audio.settings.songsOff =
      kept && Array.isArray(kept.songsOff) ? kept.songsOff.filter(Number.isInteger) : [];
  } catch {
    // a browser that keeps nothing for this page: the settings last for the visit
  }
}

// Puts the settings to work: the three volumes go to the engine as the game's own
// volume events, the mute to the audio itself.  With `keep`, they are kept for the next visit:
// only what the player has set is, so that a browser nobody set anything in follows the page's
// own starting volumes when those change.
function applySettings(keep = false) {
  const settings = audio.settings;
  if (audio.master) {
    audio.master.gain.value = settings.muted ? 0 : 1;
  }
  if (audio.engine) {
    // a part switched off in the game's Preferences is heard at nought
    const level = (bus) => (settings[bus + 'On'] ? (settings[bus] * 1024) / 100 : 0);
    audio.engine.event(SOUND_EVENT.musicVolume, level('music'));
    audio.engine.event(SOUND_EVENT.effectsVolume, level('effects'));
    audio.engine.event(SOUND_EVENT.ambienceVolume, level('ambience'));
    for (const song of audio.engine.music.list.songs) {
      audio.engine.music.list.enable(song.id, !settings.songsOff.includes(song.id));
    }
  }
  if (!keep) {
    return;
  }
  try {
    localStorage.setItem(SOUND_SETTINGS, JSON.stringify({ ...settings, since: SETTINGS_SINCE }));
  } catch {
    // not kept
  }
}

// ----- for a page's own Sound window -----

// The settings as they stand: the three volumes from 0 to 100 and the mute.
export const soundSettings = () => ({ ...audio.settings, songsOff: [...audio.settings.songsOff] });

// Sets one of them ('music', 'effects', 'ambience' or 'muted'; or one of the game's Preferences:
// 'musicOn', 'effectsOn', 'ambienceOn', 'songsOff'), puts it to work and keeps it.
export function setSound(key, value) {
  if (key === 'songsOff') {
    audio.settings.songsOff = value.filter(Number.isInteger);
  } else {
    audio.settings[key] =
      key === 'muted' || key.endsWith('On') ? !!value : Math.max(0, Math.min(100, +value));
  }
  applySettings(true);
  page.soundShown(true);
}

// Puts back settings as soundSettings() gave them (the game's Preferences window, closed without
// its tick, takes back what it changed of the sound).
export function restoreSound(kept) {
  Object.assign(audio.settings, kept, { songsOff: [...kept.songsOff] });
  applySettings(true);
  page.soundShown(true);
}

// The songs of the game's list, in the table's order, as { id, name, listed } (none before the
// sound is set up).
export const soundSongs = () =>
  audio.engine
    ? audio.engine.music.list.songs.map(({ id, name }) => ({ id, name, listed: true }))
    : [];

// Plays a song of the list at once, the game's preview of a score; with no id, stops the song.
export function previewSong(id) {
  if (!audio.engine) {
    return;
  }
  audio.engine.now = soundTime();
  if (id === undefined) {
    audio.engine.stopSong();
  } else {
    audio.engine.playSong(id);
  }
  tickSound();
}

// Puts the settings back to how they come, and forgets what was kept.
export function resetSound() {
  Object.assign(audio.settings, SOUND_AS_IT_COMES, { songsOff: [] });
  applySettings();
  try {
    localStorage.removeItem(SOUND_SETTINGS);
  } catch {
    // nothing was kept
  }
  page.soundShown(true);
}

// Goes on to the next song.
export function nextSong() {
  if (audio.engine) {
    audio.engine.now = soundTime();
    audio.engine.nextSong();
    tickSound();
  }
}

// What a Sound window says: whether there is sound, why not, whether the browser is still
// waiting for a click, the song playing (or null), and whether the music is held for a disaster.
export function soundNow() {
  const engine = audio.engine;
  const song = engine ? engine.playing() : null;
  return {
    on: !!engine,
    why: audio.why,
    waiting: !!engine && audio.context.state !== 'running',
    song: song ? song.name : null,
    held: !!engine && engine.music.state === 'held',
  };
}

// Reads the kept settings, wakes the audio at the first click or key, and starts the engine's
// clock.  A page calls it once as it starts.  page.soundShown() is called at each tick, for the
// song's line, and page.soundShown(true) when anything else a Sound window says may have changed.
export function startSound() {
  loadSettings();
  for (const kind of ['pointerdown', 'keydown']) {
    window.addEventListener(
      kind,
      () => {
        wakeAudio();
        // the line about clicking goes once the sound runs
        setTimeout(() => page.soundShown(true), 300);
      },
      true,
    );
  }
  setInterval(tickSound, TICK_EVERY);
}

// What the browser test reads in place of ears: the engine's log of what it started, and how the
// audio stands.
export function soundState() {
  const engine = audio.engine;
  return {
    on: !!engine,
    why: audio.why,
    files: audio.files.size,
    running: !!audio.context && audio.context.state === 'running',
    now: soundTime(),
    log: engine ? engine.log.slice() : [],
    song: engine && engine.playing() ? engine.playing().name : null,
    music: engine ? engine.music.state : 'off',
    volumes: engine ? { ...engine.volumes } : null,
    muted: audio.settings.muted,
    queued: audio.song ? audio.song.sources.size : 0,
    background: engine ? engine.background() : null,
    held: [...audio.held.keys()],
    // each held loop's gain as it stands, by name
    heldGain: Object.fromEntries([...audio.held].map(([key, held]) => [key, held.gain.gain.value])),
    voices: [...audio.voices.keys()],
  };
}
