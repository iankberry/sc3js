// The sound engine: the one door the rest of the viewer knocks on, as the game's has one
// (AUDIO.DLL: a single method taking an event number and a few numbers,
// docs/sound/SOUND-FORMATS-NOTES.md).  The tools, the view and the windows say what happened; the
// rules for what is then heard are here and in the modules beside this one.
//
// The engine makes no sound itself.  It is handed an output with
//   play(file, { bus, volume, echo })   play a file once; `echo`, where given, is a reverberation
//                                 to add ({ volume, decay, damping, mix }: ./vehicles.js, the horn)
//   loop(file, { bus, volume })   repeat a file until stopLoop()
//   stopLoop()
//   startSong(song)               play a song of the table's music list from its start
//   stopSong()
//   setVolume(bus, volume)
//   hold(key, file, { bus, volume })   start a held loop under a name of its own, or change its
//                                      volume when it is already playing
//   release(key)                       stop a held loop
//   voice(key, file, { bus, volume, rate, pan, loop, ended }), voiceVolume(key, volume, { pan }),
//   voiceStop(key)                     the voices of the ambience scripts (./script-player.js) and
//                                      of the vehicles (./vehicles.js)
// where a bus is 'music', 'effects' or 'ambience' and volumes run from 0 to 1024 as in the game's
// table.  play() may be given `ended`, a function to call once the sound has finished (or at once
// when it was not played).  In the page that is Web Audio (app/audio.js); the checks hand it a
// list to write on.
// Everything the engine starts is also written to its own log, which is what the browser test
// reads in place of ears.
import {
  FADE_STEP,
  LOOP,
  builtUp,
  chanceNow,
  chanceSquare,
  chanceVolume,
  countLand,
  disasterVolume,
  everySecondTile,
  fireDisaster,
  riotDisaster,
  tornadoDisaster,
  WHIRLPOOL_SOUND,
  LAND,
  QUAKE_SOUND,
  LOCUST_SOUND,
  LOCUST_EAT_SOUND,
  TOXIC_SOUND,
  UFO_SOUND,
  JUNK_SOUND,
  TOXIC_RAIN_SOUND,
  QUAKE_ALARMS,
  fireSeverity,
  wokenSounds,
  zoomLoopVolume,
} from './ambience.js';
import { BLAST_VOICES, blastSound } from './blasts.js';
import { SOUND_VIEW, inSeason, placeSounds, querySound } from './buildings.js';
import { scriptPlaying } from './engine-scripts.js';
import { MusicPlayer } from './music.js';
import { SOUND } from './one-shots.js';
import { vehicleSounding } from './vehicles.js';
import { extend } from '../util/extend.js';

// The riots raging, each as a place: a riot is a disaster under way once it rages.
const ragingRiots = (sim) =>
  (sim.riots || [])
    .filter((riot) => riot.state === 'raging')
    .map((riot) => ({ x: riot.x + (riot.w || 1) / 2, y: riot.y + (riot.d || 1) / 2, shown: true }));

// The swarms of locusts out (or, with `eating`, those eating a field), each as a place.
const swarmsHeard = (sim, eating = false) =>
  sim
    .swarmsOut()
    .filter((swarm) => !eating || swarm.stage === 'eat')
    .map((swarm) => ({ x: swarm.x, y: swarm.y, shown: true, inSight: swarm.inSight }));

// The toxic clouds out (or, with `raining`, those of a cloud that rains), each as a place.
const cloudsHeard = (sim, raining = false) =>
  (sim.toxics || [])
    .filter((toxic) => toxic.shown && (!raining || toxic.raining))
    .flatMap((toxic) => toxic.clouds.map((c) => ({ x: c.x, y: c.y, shown: true })));

// The saucers of a UFO out, each as a place, in sight where it is drawn (motion/paint.js).
const saucersHeard = (sim) =>
  (sim.saucersOut ? sim.saucersOut() : [])
    .filter((saucer) => saucer.fade > 0)
    .map((saucer) => ({ x: saucer.x, y: saucer.y, shown: true, inSight: saucer.inSight }));

// Space junk falling: heard over the whole surface view, as the ambience is (AUDIO.INI 237 is heard
// 1), so where it falls does not matter.
const junksHeard = (sim) =>
  (sim.junks || []).filter((junk) => junk.shown).map(() => ({ shown: true, inSight: true }));

// How many tornadoes, whirlpools, earthquakes, plagues, toxic clouds, UFOs, space junk and raging
// riots are out: each is a disaster under way.
const stormsOut = (sim) =>
  (sim.tornadoes || []).filter((t) => t.shown).length +
  (sim.whirlpools || []).filter((w) => w.shown).length +
  (sim.quakes || []).filter((q) => q.shown).length +
  (sim.plagues || []).filter((p) => p.shown).length +
  (sim.toxics || []).filter((t) => t.shown).length +
  (sim.ufos || []).filter((u) => u.shown).length +
  (sim.junks || []).filter((j) => j.shown).length +
  ragingRiots(sim).length;

// The car alarms play after an earthquake only where the engine's figure at 0x9d8 is over 10
// (AUDIO.DLL 0x10014063).  Which figure that is was not read; here it is how built-up the view
// is (an estimate).
const QUAKE_ALARMS_OVER = 10;

// the tornado's line of the table's [Disaster] section (60), whose first omen stops the music
const TORNADO_SOUND = 60;

// The animal of an earthquake's second omen (AUDIO.DLL 0x1000a92b): the kind of land that wins
// (see SoundEngine.premonition), and its sound.  `mix` is the mix's shares (mixShares) and `count`
// the land counted (countLand); either may be null.
export function omenAnimal(mix, count) {
  let best = 0;
  let kind = 0;
  if (mix && count && count.total) {
    for (let i = 0; i < mix.shares.length; i++) {
      const part = count.counts[i] ? Math.trunc((count.counts[i] * 100) / count.total) : 0;
      if (part > best) {
        best = mix.shares[i];
        kind = i;
      }
    }
  }
  if (kind === LAND.homes) {
    return SOUND.omenHomes;
  }
  return kind === LAND.commerce || kind === LAND.industry ? SOUND.omenShops : SOUND.omenNature;
}

// The game's event numbers that the viewer sends (docs/sound/SOUND-FORMATS-NOTES.md lists the
// rest).
export const SOUND_EVENT = {
  // play sound number a once; a held sound (a line of the table's [Fading] section) starts, or is
  // kept going, at its full volume
  play: 1,
  // a held sound a: its loop goes, a step each tick, to b in 1024ths of its full volume (the
  // game's event 5, which hands the sound two numbers, the first always 0 and left out here)
  fadeTo: 5,
  // a held sound a: its loop is at b in 1024ths of its full volume at once (the game's event 6)
  fadeAt: 6,
  // what stands at tile a, b blew up
  blewUp: 200,
  // something was placed at tile a, b
  placed: 202,
  // tile a, b was queried
  queried: 203,
  // an omen before a disaster (kDisasterPremonition): the disaster's sound and which omen, 1 to 3
  premonition: 218,
  // the three volumes, 0 to 1024
  musicVolume: 1002,
  effectsVolume: 1003,
  ambienceVolume: 1004,
  // a city was closed
  cityClosed: 1039,
  // the game is loading; a city is on the screen
  loading: 1042,
  inCity: 1043,
  // the tile the view is centred on, how it is turned (0 to 3) and the zoom (1 furthest to 5)
  viewAt: 3000,
  viewTurned: 3001,
  zoom: 3002,
};

// the loop of the menus and the loading screen; the game's code names it, not its table
const LOADING_LOOP = 'music/3kloop.wav';

// lines the log keeps
const LOG_MOST = 400;

const VOLUME_FULL = 1024;

// A held sound's loop starts from 400/1024 of its full volume as its opening plays (0x10014ba6);
// the loops the tools hold are kept in the engine's held loops under this name and their number.
const HELD_OPENS = 400;

const HELD_KEY = 'held ';

// The engine's own tick, in seconds: ten a second, as AUDIO.DLL lets every sound do its work.
const STEP = 0.1;

// It looks at the city again every eleventh tick, and at once after the view has moved, zoomed,
// turned or gone under the ground if four ticks have passed since the last look, otherwise as
// soon as they have (0x10009928).
const LOOK_EVERY = 11;

const LOOK_SOONEST = 4;

// the most ticks made up at once when the page has been asleep; beyond that the time is skipped
const STEPS_MOST = 100;

// how long a building's sound is taken to be playing when the output never says it has ended
const VOICE_LONGEST = 60;

export class SoundEngine {
  // `table` is AUDIO.INI read by parseAudioTable; `output` is described above; `random` returns
  // 0 to 1.
  constructor(table, output, random = Math.random) {
    this.table = table;
    this.output = output;
    this.music = new MusicPlayer(table, random);
    this.random = random;
    this.volumes = { music: VOLUME_FULL, effects: VOLUME_FULL, ambience: VOLUME_FULL };
    // the open city as { sim, view() }, view() giving a SOUND_VIEW; null outside a city
    this.city = null;
    this.zoom = 3;
    this.turned = 0;
    this.centre = [0, 0];
    this.loading = false;
    // seconds, as the last tick() was given them
    this.now = 0;
    this.log = [];
    // the table's options for the background (docs/sound/AMBIENCE-NOTES.md quotes them)
    const option = (name, value) =>
      Number.isFinite(table.options.get(name)) ? table.options.get(name) : value;
    this.options = {
      zoomLoopVolume: option('ZoomLoopVol', 1024),
      chanceMultiplier: option('BuildingRandMultiplier', 10000),
      chanceAttenuation: option('BuildingsInAmbienceAttenuation', 400),
      chanceMinZoom: option('BuildingsInAmbienceMinZoom', 4),
      mixQuietest: option('AmbienceMinimumFadedVolume', 700),
      trafficMultiplier: option('TrafficDensityMultiplier', 5),
      trafficLeast: option('TrafficDensityMin', 1),
    };
    // the time of the engine's next tick; ticks since the last look; whether the view has
    // changed since it
    this.stepAt = null;
    this.sinceLook = LOOK_EVERY;
    this.lookWanted = true;
    this.lastView = SOUND_VIEW.surface;
    // the held loops by name: { file, target, current, on }, volumes in the game's 0 to 1024
    this.held = new Map();
    // the building sounds woken by the last look, and the files of theirs playing (number:file
    // -> when it started)
    this.awake = new Set();
    this.voices = new Map();
    // what the last look found: the view counted by kind and how built-up it is
    this.count = null;
    this.built = 0;
    this.fire = fireDisaster(null);
    this.tornado = tornadoDisaster(null);
    this.riot = riotDisaster(null);
    // the ambience scripts (./engine-scripts.js): parsed scripts by name, their players, the
    // nature script the city has, the last mix and the figures the last look found
    this.scripts = new Map();
    this.players = new Map();
    this.nature = '';
    this.mix = null;
    this.figures = { crime: 0, unpowered: 0, traffic: 0, under: 0 };
    // the vehicles (./vehicles.js): an actor for each sound number, made when first asked for,
    // and what the engine keeps of each vehicle in the street, by its key
    this.actors = null;
    this.riders = new Map();
  }
  // Adds a line to the log: { at, what, ... }.
  note(what, more = {}) {
    this.log.push({ at: this.now, what, ...more });
    if (this.log.length > LOG_MOST) {
      this.log.splice(0, this.log.length - LOG_MOST);
    }
  }
  // A city has been opened.  `sim` is its simulation and `view` a function giving the view it is
  // looked at in (SOUND_VIEW); the game hands its engine a bridge to the city in the same way.
  //   `look`, if given, says what is in view: { centre: [x, y], tiles: [[x, y], ...] }, the
  // tile in the middle of the view and every tile whose ground shows in it.
  //   `vehicles`, if given, lists the vehicles in the street that carry a sound (each as
  // ./vehicles.js's vehicleTick takes it), as the game's street simulation tells its engine.
  cityMade(sim, view = () => SOUND_VIEW.surface, look = null, vehicles = null) {
    this.city = { sim, view, look, vehicles };
    this.fire = fireDisaster(sim && sim.editor ? sim.editor.assets : null);
    this.tornado = tornadoDisaster(sim && sim.editor ? sim.editor.assets : null);
    this.riot = riotDisaster(sim && sim.editor ? sim.editor.assets : null);
    this.lookWanted = true;
  }
  // What the table has under a sound number: { file, volume, name } of what a single playing of
  // it is, or null.  A building's sound is its line's first file; a held sound (planting trees)
  // is its opening sound.
  sound(number) {
    const table = this.table;
    const once = table.oneShots.get(number);
    if (once) {
      return once.file ? { file: once.file, volume: once.volume, name: once.name } : null;
    }
    const building = table.sparse.get(number);
    if (building && building.files.length) {
      const first = building.files[0];
      // a file's own volume is taken as a part in a hundred of its line's (an estimate; every
      // line of the table has 100)
      return {
        file: first.file,
        volume: Math.round((building.volume * first.volume) / 100),
        name: building.name,
      };
    }
    // a disaster's line with a file of its own, as the UFO's suck (75) has
    const disaster = table.disasters.get(number);
    if (disaster && disaster.file) {
      return { file: disaster.file, volume: disaster.volume, name: disaster.name };
    }
    const held = table.fading.get(number);
    if (held && (held.start || held.loop)) {
      return { file: held.start || held.loop, volume: held.volume, name: held.name };
    }
    return null;
  }
  // Plays sound `number` once at the effects volume.  Returns whether the table had it.
  playOnce(number) {
    const sound = this.sound(number);
    if (!sound) {
      this.note('missing', { number });
      return false;
    }
    this.note('play', { number, name: sound.name, file: sound.file, volume: sound.volume });
    this.output.play(sound.file, { bus: 'effects', volume: sound.volume });
    return true;
  }
  // Takes an event: its number and up to two numbers with it.
  event(number, a = 0, b = 0) {
    switch (number) {
      case SOUND_EVENT.play:
        // no zoom sound at the nearest zoom or the furthest (0x10008dea)
        if ((a === SOUND.zoomIn && this.zoom > 4) || (a === SOUND.zoomOut && this.zoom === 1)) {
          return;
        }
        if (this.table.fading.has(a)) {
          this.heldPlay(a);
        } else {
          this.playOnce(a);
        }
        return;
      case SOUND_EVENT.fadeTo:
        this.heldLevel(a, b, 'target');
        return;
      case SOUND_EVENT.fadeAt:
        this.heldLevel(a, b, 'current');
        return;
      case SOUND_EVENT.blewUp:
        this.blowUp(a, b);
        return;
      case SOUND_EVENT.placed:
        if (this.city) {
          for (const sound of placeSounds(this.city.sim, a, b, this.city.view())) {
            this.playOnce(sound);
          }
        }
        return;
      case SOUND_EVENT.queried:
        if (this.city) {
          const sound = querySound(this.city.sim, a, b, this.city.view());
          if (sound) {
            this.playOnce(sound);
          }
        }
        return;
      case SOUND_EVENT.premonition:
        this.premonition(a, b);
        return;
      case SOUND_EVENT.musicVolume:
        this.setVolume('music', a);
        return;
      case SOUND_EVENT.effectsVolume:
        this.setVolume('effects', a);
        return;
      case SOUND_EVENT.ambienceVolume:
        // a new ambience volume runs the look straight away (0x10009890 from the handler)
        this.setVolume('ambience', a);
        if (this.city) {
          this.look();
        }
        return;
      case SOUND_EVENT.loading:
        // the 23 second loop of the menus plays while the game's files are read
        if (!this.loading) {
          this.loading = true;
          this.note('loop', { file: LOADING_LOOP });
          this.output.loop(LOADING_LOOP, { bus: 'music', volume: VOLUME_FULL });
        }
        return;
      case SOUND_EVENT.inCity:
        if (this.loading) {
          this.loading = false;
          this.note('loop end');
          this.output.stopLoop();
        }
        // a song starts as the city opens
        this.music.start(this.now);
        return;
      case SOUND_EVENT.cityClosed:
        this.city = null;
        this.silence();
        if (this.music.stop()) {
          this.note('song stop', { why: 'city closed' });
          this.output.stopSong();
        }
        return;
      case SOUND_EVENT.viewAt:
        if (a !== this.centre[0] || b !== this.centre[1]) {
          this.centre = [a, b];
          this.lookWanted = true;
        }
        return;
      case SOUND_EVENT.viewTurned:
        this.turned = a;
        this.lookWanted = true;
        return;
      case SOUND_EVENT.zoom:
        this.zoom = a;
        this.lookWanted = true;
        return;
      default:
    }
  }
  // An omen before a disaster (AUDIO.DLL 0x1000a8f4, the game's event 218): `sound` is the
  // disaster's sound and `which` the omen, 1 to 3.  Only the earthquake sends them (SIMDSTR.DLL
  // 0x100029fe, one with each of its first three warnings).
  //   - The second, at zoom 3/5 or nearer: the song stops, as the music options' Stop does (the
  //     next comes after the usual quiet), and an animal is heard by the land the mix last counted
  //     (a dog for homes, a cat for shops or industry, a statue's creak for anything else).  The
  //     land is the first kind of the mix's fifteen whose part of the tiles in view is above the
  //     best so far, where the best is kept as that kind's share of the mix: the game compares the
  //     one with the other (+0x1c against +0x20), and so does this.  With nothing counted (under
  //     the ground, or no city) the first kind wins, and the creak is heard.
  //   - The third, with the earthquake's sound: the tremor.
  //   - The first does something only for the tornado's sound (it stops the music), which no
  //     disaster sends.
  premonition(sound, which) {
    if (which === 1 && sound === TORNADO_SOUND) {
      this.stopSong();
      return;
    }
    if (which === 2 && this.zoom >= 3) {
      this.stopSong();
      this.playOnce(omenAnimal(this.mix, this.mixCount));
      return;
    }
    if (which === 3 && sound === QUAKE_SOUND) {
      this.playOnce(SOUND.omenTremor);
    }
  }
  // A disaster blew up what stood at tile x, y (0x1000b48b): an explosion by what it was, at the
  // ambience volume, in one of four voices in turn.
  blowUp(x, y) {
    const city = this.city;
    const sim = city && city.sim;
    if (!sim || !sim.ready) {
      return;
    }
    const seen = city.look ? city.look() : null;
    this.blasts = ((this.blasts || 0) + 1) % BLAST_VOICES;
    const blast = blastSound({
      assets: sim.editor.assets,
      building: sim.editor.buildingAt(x, y),
      ambience: this.volumes.ambience,
      onScreen: !!seen && seen.tiles.some(([tx, ty]) => tx === x && ty === y),
      surface: city.view() === SOUND_VIEW.surface,
      slot: this.blasts,
      random: (n) => Math.min(n - 1, Math.floor(this.random() * n)),
    });
    const sound = blast && blast.volume ? this.sound(blast.number) : null;
    if (!sound) {
      return;
    }
    this.note('blast', { x, y, number: blast.number, file: sound.file, volume: blast.volume });
    this.output.voice('blast' + this.blasts, sound.file, {
      bus: 'ambience',
      volume: this.onAmbience(blast.volume),
      pan: blast.pan,
    });
  }
  // Sets one of the three volumes, 0 to 1024.
  setVolume(bus, volume) {
    this.volumes[bus] = Math.max(0, Math.min(VOLUME_FULL, Math.round(volume)));
    this.output.setVolume(bus, this.volumes[bus]);
  }
  // The audio says the song it was playing has reached its end.
  songEnded() {
    if (this.music.state === 'playing') {
      this.note('song end', { name: this.music.song.name });
      this.music.ended(this.now);
    }
  }
  // Goes to another song at once.
  nextSong() {
    this.music.skip(this.now);
    this.tick(this.now);
  }
  // Plays a song of the list at once (the game's preview of a score in its Preferences).
  playSong(id) {
    const song = this.music.list.songs.find((one) => one.id === id);
    if (song) {
      this.music.choose(this.now, song);
      this.tick(this.now);
    }
  }
  // Stops the song at once; the next comes after the usual quiet.
  stopSong() {
    this.music.halt(this.now);
    this.tick(this.now);
  }
  // The song that is playing, or null.
  playing() {
    return this.music.state === 'playing' ? this.music.song : null;
  }
  // Lets the engine do what has come due.  `now` is the time in seconds on a clock that only goes
  // forward.  The background has its ticks, ten a second; the music follows the disasters under
  // way in the city: in the viewer, its fires and the tornadoes and whirlpools in sight.
  tick(now) {
    if (this.stepAt === null || now < this.stepAt - 1) {
      this.stepAt = now;
    }
    let steps = 0;
    while (this.stepAt + STEP <= now + 1e-9 && steps < STEPS_MOST) {
      this.stepAt += STEP;
      this.now = this.stepAt;
      this.step();
      steps++;
    }
    if (steps === STEPS_MOST) {
      this.stepAt = now;
    }
    this.now = now;
    const sim = this.city && this.city.sim;
    const disasters = sim && sim.ready ? sim.fires.length + stormsOut(sim) : 0;
    const act = this.music.tick(now, disasters);
    if (!act) {
      return;
    }
    if (act.stop) {
      this.note('song stop', { why: disasters ? 'disaster' : 'skipped' });
      this.output.stopSong();
    }
    if (act.play) {
      this.note('song', { name: act.play.name, file: act.play.file });
      this.output.startSong(act.play);
    }
  }
  // One tick of the background: a look when one is due, the held loops a step nearer their
  // volumes, and a draw for each woken building.
  step() {
    this.sinceLook++;
    const city = this.city;
    if (city && city.sim && city.sim.ready && city.view() !== this.lastView) {
      this.lookWanted = true;
    }
    if (this.sinceLook >= LOOK_EVERY || (this.lookWanted && this.sinceLook >= LOOK_SOONEST)) {
      this.look();
    }
    this.fade();
    this.chance();
    this.tickScripts();
    this.tickVehicles();
  }
  // A volume of the game's that has the ambience volume in it, as a volume on the ambience bus
  // (whose own gain is the ambience volume): the game scales each background sound by the
  // ambience volume as it starts it, the page's audio scales the whole bus.
  onAmbience(volume) {
    const ambience = this.volumes.ambience;
    return ambience ? Math.min(VOLUME_FULL, Math.round((volume * VOLUME_FULL) / ambience)) : 0;
  }
  // The same for a volume of the game's that has the effects volume in it.
  onEffects(volume) {
    const effects = this.volumes.effects;
    return effects ? Math.min(VOLUME_FULL, Math.round((volume * VOLUME_FULL) / effects)) : 0;
  }
  // A held sound played (AUDIO.DLL's fading sound, vtable 0x10021230, played through slot 0x24 at
  // 0x10014ba6): a sound that was going nowhere plays its opening once at its full volume and its
  // loop starts from 400/1024 of it; either way the loop is then going to its full volume.  Its
  // full volume is the effects volume, or the ambience volume where the table says so
  // (0x10014d45).  The tools that hold a sound play it at each step that works (Raise and Lower
  // Terrain, Place Water, Plant Trees; game/frame/tools.js).
  heldPlay(number) {
    const line = this.table.fading.get(number);
    const bus = line.ambience ? 'ambience' : 'effects';
    const full = this.volumes[bus];
    const key = HELD_KEY + number;
    let held = this.held.get(key);
    if (!held || !held.target) {
      if (line.start) {
        this.note('play', { number, name: line.name, file: line.start, volume: VOLUME_FULL });
        this.output.play(line.start, { bus, volume: VOLUME_FULL });
      }
      if (!held && line.loop) {
        held = { file: line.loop, target: 0, current: 0, on: false, bus, autofade: line.autofade };
        this.held.set(key, held);
      }
      if (held) {
        held.current = Math.trunc((full * HELD_OPENS) / VOLUME_FULL);
      }
    }
    if (held && held.target !== full) {
      held.target = full;
      this.note('loop to', { key, file: held.file, volume: full });
    }
  }
  // Where a held sound's loop is going (`what` 'target', slot 0x38 at 0x10014bfd) or where it is
  // now ('current', slot 0x3c at 0x10014c1b), as `part` in 1024ths of its full volume.  A sound
  // that is not playing is left alone.
  heldLevel(number, part, what) {
    const line = this.table.fading.get(number);
    const held = line ? this.held.get(HELD_KEY + number) : null;
    if (!held) {
      return;
    }
    const level = Math.trunc((this.volumes[held.bus] * part) / VOLUME_FULL);
    if (held[what] !== level) {
      held[what] = level;
      this.note(what === 'target' ? 'loop to' : 'loop at', {
        key: HELD_KEY + number,
        volume: level,
      });
    }
  }
  // The file a line of the table's [Fading] section loops.
  loopFile(number) {
    const line = this.table.fading.get(number);
    return line ? line.loop : '';
  }
  // Sets where a held loop's volume is going, in the game's 0 to 1024: `volume` is what the game
  // hands the held sound, which scales it by the ambience volume (each of these loops is marked
  // to follow it in the table).
  aim(key, file, volume) {
    const target = Math.round((this.volumes.ambience * volume) / VOLUME_FULL);
    let held = this.held.get(key);
    if (!held) {
      if (!target || !file) {
        return;
      }
      held = { file, target: 0, current: 0, on: false };
      this.held.set(key, held);
    }
    if (held.target !== target) {
      held.target = target;
      this.note('loop to', { key, file: held.file, volume: target });
    }
  }
  // Moves each held loop's volume a step toward where it is going (0x10014c6c): it starts as soon
  // as it is above silence and stops once it is back to silence with nowhere else to go.
  fade() {
    for (const [key, held] of this.held) {
      // a sound marked to fade by itself sinks where it is going first (0x10014c6c)
      if (held.autofade && held.target) {
        held.target = Math.max(0, held.target - FADE_STEP);
      }
      if (held.current < held.target) {
        held.current = Math.min(held.target, held.current + FADE_STEP);
      } else if (held.current > held.target) {
        held.current = Math.max(held.target, held.current - FADE_STEP);
      } else if (held.current && held.on) {
        continue;
      }
      if (held.current) {
        if (!held.on) {
          held.on = true;
          this.note('loop start', { key, file: held.file });
        }
        this.output.hold(key, held.file, {
          bus: held.bus || 'ambience',
          volume:
            held.bus === 'effects' ? this.onEffects(held.current) : this.onAmbience(held.current),
        });
      } else if (held.on) {
        held.on = false;
        this.note('loop stop', { key });
        this.output.release(key);
      }
      if (!held.on && !held.target) {
        this.held.delete(key);
      }
    }
  }
  // Stops every background sound at once, as the game does when a city is closed.
  silence() {
    for (const [key, held] of this.held) {
      if (held.on) {
        this.note('loop stop', { key });
        this.output.release(key);
      }
    }
    this.held.clear();
    this.stopScripts();
    this.stopVehicles();
    this.awake = new Set();
    this.voices.clear();
    this.count = null;
    this.built = 0;
  }
  // Looks at the city (0x10009890): counts the view by kind, sets the steady loops' volumes and
  // wakes the buildings near the middle of the view.
  //   - Zoom 4/5's loop, on the surface only, follows how built-up the view is.
  //   - The loop under the ground plays at the ambience volume in either view of it.
  //   - A fire's loop plays while anything burns, louder the more fires (SIMDSTR.DLL tells the
  //     engine how bad), quieter when none is on the screen and when zoomed out, silent under the
  //     ground.  That the game takes a new look at its loudness each second is an estimate: it
  //     does when the fires change, the screen moves on or off them and the ambience volume is
  //     set.
  //   - Every building sound is put to sleep, and those of the buildings near the middle of the
  //     view woken again: at zoom 4/5 and 5/5, on the surface, while nothing burns.
  look() {
    this.sinceLook = 0;
    this.lookWanted = false;
    const city = this.city;
    const sim = city && city.sim;
    const ready = !!(sim && sim.ready);
    const view = ready ? city.view() : SOUND_VIEW.surface;
    this.lastView = view;
    const surface = view === SOUND_VIEW.surface;
    const seen = ready && city.look ? city.look() : null;
    if (seen) {
      this.centre = seen.centre;
    }
    const fires = ready ? sim.fires.length : 0;
    // what is under way: the buildings are not heard by chance and some scripts fall silent
    const under = fires + (ready ? stormsOut(sim) : 0);
    this.awake =
      ready && surface && !under
        ? wokenSounds(
            sim,
            chanceSquare(this.centre, this.zoom, sim.city.N, this.options.chanceMinZoom),
          )
        : new Set();
    // at zoom 3/5 the game counts every second tile each way
    this.count =
      ready && surface && this.zoom >= 3 && seen
        ? countLand(sim, this.zoom === 3 ? everySecondTile(seen.tiles) : seen.tiles)
        : null;
    this.built = this.count ? builtUp(this.count) : 0;
    const on = ready && this.volumes.ambience > 0;
    const zoomLoop =
      on && surface && this.zoom === 4
        ? zoomLoopVolume(this.built, this.options.zoomLoopVolume)
        : 0;
    this.aim('zoom4', this.loopFile(LOOP.zoom4), zoomLoop);
    this.aim(
      'underground',
      this.loopFile(LOOP.underground),
      on && !surface ? this.volumes.ambience : 0,
    );
    let fireLoop = 0;
    const N = ready ? sim.city.N : 0;
    const inView = new Set(on && under && seen ? seen.tiles.map(([x, y]) => y * N + x) : []);
    if (on && fires) {
      fireLoop = disasterVolume({
        severity: fireSeverity(fires, this.fire.most),
        ambience: this.volumes.ambience,
        zoom: this.zoom,
        onScreen: sim.fires.some((fire) => inView.has(fire.y * N + fire.x)),
        surface,
      });
    }
    const disaster = this.table.disasters.get(this.fire.sound);
    this.aim('fire', disaster ? this.loopFile(disaster.fading) : '', fireLoop);
    // the tornadoes' and the whirlpools' loops while one is in sight (SIMDSTR.DLL 0x10012fb2,
    // 0x1001d21a), louder with one on the screen (0x10012fd5, 0x1001d56b); neither says how bad
    const storms = [
      ['tornado', this.tornado.sound, ready ? sim.tornadoes || [] : []],
      ['whirlpool', WHIRLPOOL_SOUND, ready ? sim.whirlpools || [] : []],
      ['earthquake', QUAKE_SOUND, ready ? sim.quakes || [] : []],
      ['riot', this.riot.sound, ready ? ragingRiots(sim) : []],
      ['locusts', LOCUST_SOUND, ready && sim.swarmsOut ? swarmsHeard(sim) : []],
      ['locustsEat', LOCUST_EAT_SOUND, ready && sim.swarmsOut ? swarmsHeard(sim, true) : []],
      ['toxic', TOXIC_SOUND, ready ? cloudsHeard(sim) : []],
      ['toxicRain', TOXIC_RAIN_SOUND, ready ? cloudsHeard(sim, true) : []],
      ['ufo', UFO_SOUND, ready ? saucersHeard(sim) : []],
      ['junk', JUNK_SOUND, ready ? junksHeard(sim) : []],
    ];
    for (const [key, number, all] of storms) {
      const out = all.filter((storm) => storm.shown);
      const line = this.table.disasters.get(number);
      const volume =
        on && out.length && line
          ? disasterVolume({
              severity: 0,
              ambience: this.volumes.ambience,
              zoom: this.zoom,
              // a swarm high up is in sight where it is drawn (motion/paint.js)
              onScreen: out.some((storm) =>
                storm.inSight === undefined
                  ? inView.has(Math.floor(storm.y) * N + Math.floor(storm.x))
                  : storm.inSight,
              ),
              surface,
              heard: line.heard,
            })
          : 0;
      this.aim(key, line ? this.loopFile(line.fading) : '', volume);
    }
    // a parade's music, its config's (AUDIO.INI [Disaster] 247 to 249 and 255), while any of its
    // street is on the screen: the parade turns it on with its first float (SIMDSTR.DLL
    // 0x10021838, message (1, music)) and on and off as its floats come into view and leave it
    // (message (5, music, on)); its own file loops, as the table gives it no other
    const run = ready && sim.parade ? sim.parade.running : null;
    const music = run ? this.table.disasters.get(run.sound) : null;
    const marching = !!(on && music && music.file && [...run.closed].some((k) => inView.has(k)));
    this.aim(
      'parade',
      music ? music.file : '',
      marching
        ? disasterVolume({
            severity: 0,
            ambience: this.volumes.ambience,
            zoom: this.zoom,
            onScreen: true,
            surface,
            heard: music.heard,
          })
        : 0,
    );
    // an earthquake over: the car alarms, by zoom
    const quaking = ready && (sim.quakes || []).some((q) => q.shown);
    if (
      this.quaking &&
      !quaking &&
      on &&
      QUAKE_ALARMS[this.zoom] &&
      this.built > QUAKE_ALARMS_OVER
    ) {
      this.playOnce(QUAKE_ALARMS[this.zoom]);
    }
    this.quaking = quaking;
    this.lookScripts({ ready, view, surface, seen, count: this.count, fires: under });
  }
  // Ten times a second, each file of each woken building's sound may play, if it is in season and
  // not playing already (0x100143c8).
  chance() {
    for (const [key, since] of this.voices) {
      if (this.now - since > VOICE_LONGEST) {
        this.voices.delete(key);
      }
    }
    const sim = this.city && this.city.sim;
    if (!this.awake.size || !sim || !sim.ready) {
      return;
    }
    const date = sim.date;
    const options = this.options;
    for (const number of this.awake) {
      const line = this.table.sparse.get(number);
      if (!line || !inSeason(line.season, date)) {
        continue;
      }
      line.files.forEach((file, i) => {
        const key = number + ':' + i;
        if (!chanceNow(file.chance, options.chanceMultiplier, this.random)) {
          return;
        }
        if (this.voices.has(key)) {
          return;
        }
        const volume = chanceVolume(this.volumes.ambience, this.zoom, options.chanceAttenuation);
        if (!volume || !file.file) {
          return;
        }
        this.voices.set(key, this.now);
        this.note('chance', { number, name: line.name, file: file.file, volume });
        this.output.play(file.file, {
          bus: 'ambience',
          volume: this.onAmbience(volume),
          ended: () => this.voices.delete(key),
        });
      });
    }
  }
  // What the background is doing, for the tests: how built-up the last look found the view, the
  // held loops, the woken building sounds.
  background() {
    return {
      built: this.built,
      counts: this.count ? this.count.counts.slice() : null,
      total: this.count ? this.count.total : 0,
      held: [...this.held].map(([key, held]) => ({
        key,
        file: held.file,
        target: held.target,
        current: held.current,
      })),
      awake: [...this.awake],
      playing: [...this.voices.keys()],
      scripts: this.scriptReport(),
      vehicles: this.vehicleReport(),
    };
  }
}

extend(SoundEngine, scriptPlaying, vehicleSounding);
