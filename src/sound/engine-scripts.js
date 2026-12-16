// Methods of SoundEngine (see ./engine.js): the ambience scripts.  At each look the
// engine sets every script's volume, row, column, density and tempo from what is in view, and
// ten times a second lets each script player take its beats (AUDIO.DLL: the look at 0x10009890
// and the mix at 0x1000a995).  docs/sound/AMBIENCE-NOTES.md has the reading.
//   - The mix, at zoom 4/5 and 5/5 on the surface: each kind of land in view has a share, and
//     its script plays with as many sounds as the share says, louder the bigger it is, at the row
//     for how busy its tiles are and the column for the zoom.  At zoom 3/5 the mix's scripts are
//     silent (they still count the view, for the two scripts of that zoom).
//   - Wind at the two furthest zooms; at zoom 3/5 its own script and the city's (with a column
//     for the population, as loud as zoom 4/5's loop would be).
//   - Crime and want of power at zoom 4/5 and 5/5: crime beats faster the more of it there is,
//     the hum of no power is fuller the more of the view is dark.
//   - Traffic at zoom 3/5 and nearer: busier and faster the more traffic is in view.
//   - Pipes and the subway, each in its own view under the ground, while any of it is in view.
import { parseFsc } from '../formats/fsc.js';
import {
  MIX,
  SCRIPTS,
  crimeAndPower,
  crimeTempo,
  mixRow,
  mixShares,
  mixVolume,
  natureScript,
  trafficDensity,
  trafficFigure,
  undergroundShare,
  unpoweredDensity,
  zoomLoopVolume,
} from './ambience.js';
import { SOUND_VIEW } from './buildings.js';
import { ScriptPlayer } from './script-player.js';

// how long a script takes to fade out when the view no longer has it, in milliseconds (the game
// gives 2,000; its fade takes about twice that, see ScriptPlayer.fadeOut)
const FADE_TIME = 2000;

// the populations from which zoom 3/5's city script is put at its middle and its last column
const CITY_MIDDLE = 50000;

const CITY_BIG = 150000;

// A column of 0 to 1000 for the zoom: the first at 4/5, the last at 5/5 (and the middle between
// for scripts of three columns at 3/5, 4/5 and 5/5).
const nearColumn = (zoom) => (zoom === 5 ? 1000 : 0);

export const scriptPlaying = {
  // Hands the engine the ambience scripts: a Map from the path of a script (SCRIPTS) to its text.
  // A script that is missing or cannot be read is left silent.
  useScripts(texts) {
    this.scripts = new Map();
    for (const [name, path] of Object.entries(SCRIPTS)) {
      const text = texts.get(path);
      if (!text) {
        continue;
      }
      try {
        this.scripts.set(name, parseFsc(text, path.slice(0, path.lastIndexOf('/'))));
      } catch (error) {
        this.note('script unreadable', { name, error: error.message });
      }
    }
  },
  // The player of a script, made the first time it is wanted; null when the engine has no such
  // script or its output cannot play voices.
  player(name) {
    let player = this.players.get(name);
    if (player) {
      return player;
    }
    const script = this.scripts.get(name);
    if (!script || typeof this.output.voice !== 'function') {
      return null;
    }
    player = new ScriptPlayer(script, name, this.output, {
      random: this.random,
      level: (volume) => this.onAmbience(volume),
    });
    player.now = this.now * 1000;
    this.players.set(name, player);
    return player;
  },
  // Sets a script's volume and starts it if it is not playing (the game's method 0x64).
  scriptPlay(name, volume) {
    const player = this.player(name);
    if (!player) {
      return null;
    }
    const was = player.playing;
    player.now = this.now * 1000;
    player.play(volume);
    if (!was) {
      this.note('script start', { name, volume });
    }
    return player;
  },
  // Fades a script out (and so stops it), if it plays.
  scriptFade(name) {
    const player = this.players.get(name);
    if (player && player.playing && !player.fading) {
      player.fadeOut(FADE_TIME, 0, true);
      this.note('script fade', { name });
    }
  },
  // Stops a script at once, if it plays.
  scriptStop(name) {
    const player = this.players.get(name);
    if (player && player.playing) {
      player.stop();
      this.note('script stop', { name });
    }
  },
  // Lets every script player take what has come due; one that has faded out is logged as stopped.
  tickScripts() {
    const now = this.now * 1000;
    for (const [name, player] of this.players) {
      const was = player.playing;
      player.tick(now);
      if (was && !player.playing) {
        this.note('script stop', { name });
      }
    }
  },
  // Stops every script at once, as when a city is closed.
  stopScripts() {
    for (const name of this.players.keys()) {
      this.scriptStop(name);
    }
    this.mix = null;
    this.mixCount = null;
    this.nature = '';
  },
  // The scripts' part of a look.  `seen` is what is in view, `count` the view counted by kind (at
  // zoom 3/5, every second tile), `surface` whether the view is above the ground.
  lookScripts({ ready, view, surface, seen, count, fires }) {
    const sim = ready ? this.city.sim : null;
    const zoom = this.zoom;
    const ambience = this.volumes.ambience;
    const tiles = seen ? seen.tiles : [];
    this.lookMix(sim, surface, count, fires);
    // wind at the two furthest zooms
    if (ready && surface && ambience > 0 && zoom <= 2) {
      const wind = this.scriptPlay('wind', ambience);
      if (wind) {
        wind.setColumn(zoom === 1 ? 0 : 500);
      }
    } else {
      this.scriptFade('wind');
    }
    // zoom 3/5's two scripts
    if (ready && surface && ambience > 0 && zoom === 3) {
      this.scriptPlay('zoom3', ambience);
      const loud = zoomLoopVolume(this.built, this.options.zoomLoopVolume);
      const city = this.player('zoom3city');
      if (loud && city) {
        const people = (sim.stats && sim.stats.pop) || 0;
        city.setColumn(people > CITY_BIG ? 1000 : people > CITY_MIDDLE ? 500 : 0);
        this.scriptPlay('zoom3city', Math.min(1024, Math.trunc((ambience * loud) / 1024)));
      } else {
        this.scriptStop('zoom3city');
      }
    } else {
      this.scriptFade('zoom3');
      this.scriptFade('zoom3city');
    }
    // crime and want of power, near
    this.figures = { crime: 0, unpowered: 0, traffic: 0, under: 0 };
    if (ready && surface && ambience > 0 && zoom >= 4) {
      const found = crimeAndPower(sim, tiles);
      this.figures.crime = found.crime;
      this.figures.unpowered = found.unpowered;
      const tempo = crimeTempo(found.crime);
      if (tempo) {
        const crime = this.scriptPlay('crime', ambience);
        if (crime) {
          crime.setTempo(tempo);
          crime.setColumn(zoom === 4 ? 0 : 1000);
        }
      } else {
        this.scriptStop('crime');
      }
      if (found.unpowered) {
        const dark = this.player('unpowered');
        if (dark) {
          dark.setDensity(unpoweredDensity(found.unpowered));
          this.scriptPlay('unpowered', ambience);
          dark.setColumn(zoom === 4 ? 0 : 1000);
        }
      } else {
        this.scriptFade('unpowered');
      }
    } else {
      this.scriptFade('crime');
      this.scriptFade('unpowered');
    }
    // traffic
    const figure = ready && surface && zoom >= 3 ? trafficFigure(sim, tiles) : 0;
    this.figures.traffic = figure;
    const busy = trafficDensity(figure, this.options.trafficMultiplier, this.options.trafficLeast);
    if (busy && ambience > 0) {
      const traffic = this.scriptPlay('traffic', ambience);
      if (traffic) {
        traffic.setTempo(busy);
        traffic.setRow(Math.trunc((busy * 1000) / 75));
        traffic.setColumn(zoom === 5 ? 1000 : zoom === 4 ? 500 : 0);
      }
    } else {
      this.scriptFade('traffic');
    }
    // under the ground
    for (const [name, inView] of [
      ['pipes', SOUND_VIEW.pipes],
      ['subway', SOUND_VIEW.subway],
    ]) {
      const share = ready && view === inView ? undergroundShare(sim, tiles, name === 'subway') : 0;
      if (share) {
        this.figures.under = share;
      }
      if (share && ambience > 0) {
        const player = this.scriptPlay(name, ambience);
        if (player) {
          // the grid has one column, so this moves nothing (the game's own call)
          player.setColumn(share * 10);
        }
      } else {
        this.scriptFade(name);
      }
    }
  },
  // The mix (0x1000a995).
  lookMix(sim, surface, count, fires) {
    const zoom = this.zoom;
    if (!sim || !surface || zoom < 3 || !count) {
      // anywhere else the mix's scripts stop at once
      for (const line of MIX) {
        if (line.script) {
          this.scriptStop(this.mixScript(line));
        }
      }
      this.mix = null;
      this.mixCount = null;
      return;
    }
    const nature = natureScript(sim);
    if (nature !== this.nature) {
      if (this.nature) {
        this.scriptStop(this.nature);
      }
      this.nature = nature;
    }
    if (!count.total) {
      this.mix = null;
      this.mixCount = null;
      return;
    }
    const mix = mixShares(count);
    this.mix = mix;
    this.mixCount = mix ? count : null;
    if (!mix) {
      return;
    }
    const ambience = this.volumes.ambience;
    MIX.forEach((line, i) => {
      if (!line.script) {
        return;
      }
      const name = this.mixScript(line);
      if (zoom === 3) {
        this.scriptStop(name);
        return;
      }
      const share = mix.shares[i];
      const muted = !line.inDisaster && fires > 0;
      if (!share || !ambience || muted) {
        this.scriptFade(name);
        return;
      }
      const player = this.player(name);
      if (!player) {
        return;
      }
      player.setDensity(share);
      const row = mixRow(line, mix.busy[i]);
      if (row !== null) {
        player.setRow(row);
      }
      this.scriptPlay(name, ambience);
      player.setColumn(nearColumn(zoom));
      player.setVolume(mixVolume(share, player.volume, this.options.mixQuietest));
    });
  },
  // The name of the script a line of the mix plays.
  mixScript(line) {
    return line.script === 'nature' ? this.nature || 'nature' : line.script;
  },
  // What the scripts are doing, for the tests.
  scriptReport() {
    const players = {};
    for (const [name, player] of this.players) {
      players[name] = player.report();
    }
    return {
      loaded: [...this.scripts.keys()],
      nature: this.nature,
      mix: this.mix ? this.mix.shares.slice() : null,
      busy: this.mix ? this.mix.busy.slice() : null,
      figures: { ...this.figures },
      players,
    };
  },
};
