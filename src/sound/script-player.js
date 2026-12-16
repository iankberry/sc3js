// The game's player of ambience scripts (formats/fsc.js): it walks a grid of small sounds in time
// with a beat, picking now and then a cell near the row and column it has been put at and playing
// it at the start of the next bar.  Rows are what the engine sets by how busy the view is,
// columns by the zoom (AUDIO.DLL: the player's class at 0x1000cb23, its beat at 0x1000d418, the
// pick at 0x1000da02 with its score at 0x1000d82a, a cell's voice at 0x1000f6e9).
// docs/sound/AMBIENCE-NOTES.md has the reading.
//
// The player is handed an output with
//   voice(key, file, { bus, volume, rate, pan, loop, ended })   play a cell's file under a key
//   voiceVolume(key, volume)                                     change a playing voice's volume
//   voiceStop(key)                                               stop it
// where `rate` is the speed (1 as recorded), `pan` -1 (left) to 1 (right), and `ended` is called
// once the file has finished (or at once when it could not be played).  Volumes are the game's 0
// to 1024, put through `level` first (the engine takes the ambience volume out of them, as the
// page's ambience bus has it in).

// What a cell's voice is doing (the game's numbers).
const VOICE = { idle: 0, loading: 1, waiting: 2, playing: 4 };

// How likely a cell is to be picked when its chance is not 20, out of the 32,768 numbers the game's
// random numbers run to, for all the cells in the window between them (0x10026918).
const CHANCE_TABLE = [
  0, 600, 1500, 3000, 7500, 12000, 15000, 18000, 21000, 25500, 32767, 36000, 45000, 58000, 67500,
  90000, 120000, 210000, 300000, 40000000, 40000000,
];

// a cell with the highest chance is picked whenever it is free, before any other
const ALWAYS = 20;

const SCORE_ALWAYS = 100;

// the cells in the window taken when there are none (0x1000d82a)
const CELLS_WHEN_NONE = 10;

// how far to the side a sound put left or right is heard: the game puts it a step to the side of
// the listener and lets DirectSound pan it; how far that pans is an estimate
const PAN_SIDE = 0.8;

// the most beats played at once when the page has been asleep; beyond that the beat is skipped on
const BEATS_MOST = 16;

// a fade's steps: twenty of them, one every tenth of the time it is given (0x1000e089)
const FADE_STEPS = 20;

const FADE_TICKS = 10;

export class ScriptPlayer {
  // `script` is a parsed .fsc, `name` the key its voices are played under (name:cell), `random`
  // returns 0 to 1, `level` turns the game's volume into the output's.
  constructor(script, name, output, { random = Math.random, level = (v) => v, bus = 'ambience' }) {
    this.script = script;
    this.name = name;
    this.output = output;
    this.random = random;
    this.level = level;
    this.bus = bus;
    this.volume = script.volume;
    this.density = 100;
    this.row = 1;
    this.column = 1;
    this.tempo = script.tempo;
    this.playing = false;
    // a fade under way: { step, every, nextAt, target, stop }
    this.fading = null;
    // the beat the clock started from, the beat of the bar (1 to beats a bar), the beat count and
    // the time in milliseconds the clock started at
    this.base = 0;
    this.barBeat = 0;
    this.beat = 0;
    this.clockAt = 0;
    this.now = 0;
    // how many cells are in the window round the row and column, and how many could play at once
    // (a cell of group 0 each, a group once)
    this.cellsInWindow = 0;
    this.distinct = 0;
    this.voices = script.cells.map((cell) =>
      cell ? { cell, state: VOICE.idle, done: false } : null,
    );
    // files played, for the tests
    this.played = [];
    this.recount();
  }
  // A random number of the game's, 0 to 32,767.
  rand() {
    return Math.floor(this.random() * 32768);
  }
  // The voice of the cell at a row and column, or null.
  voiceAt(row, column) {
    return this.voices[row * this.script.columns + column];
  }
  // The window of rows and columns the player picks from: the row and column it is at and the
  // script's span each way, kept on the grid.
  rowMin() {
    return Math.max(0, this.row - this.script.spanRows);
  }
  rowMax() {
    return Math.min(this.script.rows - 1, this.row + this.script.spanRows);
  }
  columnMin() {
    return Math.max(0, this.column - this.script.spanColumns);
  }
  columnMax() {
    return Math.min(this.script.columns - 1, this.column + this.script.spanColumns);
  }
  // Counts the window's cells again after a move (0x1000e3d4).
  recount() {
    const groups = new Set();
    this.cellsInWindow = 0;
    this.distinct = 0;
    for (let row = this.rowMin(); row <= this.rowMax(); row++) {
      for (let column = this.columnMin(); column <= this.columnMax(); column++) {
        const voice = this.voiceAt(row, column);
        if (!voice) {
          continue;
        }
        this.cellsInWindow++;
        const group = voice.cell.group;
        if (!group || !groups.has(group)) {
          groups.add(group);
          this.distinct++;
        }
      }
    }
  }
  // Where a place of 0 to 1000 along `size` rows or columns falls, kept far enough in that the
  // window round it is on the grid where it can be (0x1000e370, 0x1000e308).
  static place(position, size, span) {
    let index = Math.trunc((size * position) / 1000);
    if (index >= size - span) {
      index = size - span - 1;
    }
    if (index < span) {
      index = span;
    }
    return Math.max(0, Math.min(size - 1, index));
  }
  // Puts the player at a row, 0 to 1000 of the rows (the game's method 0x2c).
  setRow(position) {
    this.row = ScriptPlayer.place(position, this.script.rows, this.script.spanRows);
    this.recount();
  }
  // Puts the player at a column, 0 to 1000 of the columns (0x30).
  setColumn(position) {
    this.column = ScriptPlayer.place(position, this.script.columns, this.script.spanColumns);
    this.recount();
  }
  // How many cells play at once, in hundredths of the script's numbers (0x38); not capped.
  setDensity(density) {
    this.density = density;
  }
  // The fewest cells playing before the player picks twice in a beat: the script's fewest by the
  // density, more the further right and down it is, never more than could play (0x1000e5f5).
  fewest() {
    const s = this.script;
    const more =
      Math.trunc(((this.column + 1) * s.moreByColumn) / Math.max(1, s.columns - 1)) +
      Math.trunc(((this.row + 1) * s.moreByRow) / Math.max(1, s.rows - 1));
    return Math.min(this.distinct, Math.trunc((s.fewest * this.density) / 100) + more);
  }
  // The most cells playing at once (0x1000e64c).
  most() {
    return Math.trunc((this.script.most * this.density) / 100);
  }
  // The volume a cell's voice plays at: its own, the player's and the script's (0x1000fc8e).
  voiceVolume(cell) {
    return Math.trunc((Math.trunc((cell.volume * this.volume) / 1024) * this.script.volume) / 1024);
  }
  // Sets the player's volume, 0 to 1024, and the volume of every voice playing (0x24, 0x6c).
  setVolume(volume) {
    this.volume = volume;
    this.voices.forEach((voice, i) => {
      if (voice && voice.state === VOICE.playing) {
        this.output.voiceVolume(this.key(i), this.level(this.voiceVolume(voice.cell)));
      }
    });
  }
  // A voice's key for the output.
  key(index) {
    return this.name + ':' + index;
  }
  // Starts the player if it is not playing: its tempo back to the script's, the beat to the end
  // of a bar, the clock started and the window at the top left (0x18).  A fade is called off.
  start() {
    this.fading = null;
    if (this.playing) {
      return;
    }
    const perBar = this.script.beatsPerBar;
    this.tempo = this.script.tempo;
    this.base = perBar > 2 ? perBar - 1 : perBar;
    this.barBeat = this.base;
    this.beat = this.base;
    this.clockAt = this.now;
    this.setColumn(0);
    this.setRow(0);
    this.playing = true;
  }
  // Sets the volume and starts (0x64), as the engine does at each look.
  play(volume) {
    this.setVolume(volume);
    this.start();
  }
  // A new tempo, in beats a minute, while playing: the clock starts again from the beat of the
  // bar it is at (0x70).
  setTempo(tempo) {
    if (!this.playing || tempo === this.tempo) {
      return;
    }
    this.tempo = tempo;
    this.clockAt = this.now;
    this.beat = this.base + this.barBeat;
  }
  // Stops at once: every voice silenced (0x20, 0x84).
  stop() {
    this.fading = null;
    this.voices.forEach((voice, i) => {
      if (voice && voice.state !== VOICE.idle) {
        if (voice.state === VOICE.playing) {
          this.output.voiceStop(this.key(i));
        }
        voice.state = VOICE.idle;
      }
    });
    this.playing = false;
  }
  // Fades the volume down to `target` in twenty steps, one every tenth of `time` milliseconds, and
  // stops once there if `stopThen` (0x28).  Nothing happens when not playing, already fading,
  // silent or not above the target.  (A step is at least 1: the game's would be 0 for a volume
  // within 20 of the target and the fade would never end.)
  fadeOut(time, target = 0, stopThen = true) {
    if (!this.playing || this.fading || !this.volume || target >= this.volume) {
      return;
    }
    const step = Math.min(-1, Math.trunc((target - this.volume) / FADE_STEPS));
    const every = time / FADE_TICKS;
    this.fading = { step, every, nextAt: this.now + every, target, stop: stopThen };
  }
  // The time from the clock's start at which a beat falls (0x1000e251).
  beatTime(beat) {
    return this.tempo ? ((beat - this.base) * 60000) / this.tempo : Infinity;
  }
  // Lets the player do what has come due by `now`, in milliseconds.
  tick(now) {
    this.now = now;
    while (this.fading && now >= this.fading.nextAt) {
      const fade = this.fading;
      fade.nextAt += fade.every;
      const volume = Math.max(0, this.volume + fade.step);
      this.setVolume(volume);
      if (volume <= fade.target) {
        this.fading = null;
        if (fade.stop) {
          this.stop();
        }
      }
    }
    if (!this.playing) {
      return;
    }
    let beats = 0;
    while (now - this.clockAt >= this.beatTime(this.beat)) {
      if (beats === BEATS_MOST) {
        // too far behind: carry on from now
        this.clockAt = now - this.beatTime(this.beat);
        break;
      }
      this.onBeat();
      beats++;
    }
  }
  // One beat (0x1000d418).  Near the end of each bar, while fewer than the most cells play, a cell
  // is picked and started, twice if fewer than the fewest play; then every voice takes the beat.
  onBeat() {
    const perBar = this.script.beatsPerBar;
    const active = this.voices.filter((voice) => voice && voice.state !== VOICE.idle).length;
    const most = this.most();
    if (
      (this.barBeat === perBar - 1 || this.barBeat === perBar - 6) &&
      this.density > 0 &&
      active < most &&
      !this.fading
    ) {
      const fewest = this.fewest();
      for (let pick = 0; pick < 2; pick++) {
        if (pick === 1 && active >= most) {
          break;
        }
        let found = this.find();
        if (found < 0 && active < fewest) {
          found = this.find();
        }
        if (found >= 0) {
          const voice = this.voices[found];
          voice.state = VOICE.loading;
          voice.done = false;
        }
      }
    }
    this.voices.forEach((voice, i) => {
      if (voice) {
        this.voiceBeat(voice, i);
      }
    });
    this.barBeat = this.barBeat >= perBar ? 1 : this.barBeat + 1;
    this.beat++;
  }
  // A voice's beat (0x1000f6e9): a cell picked is ready by the next beat and starts on the first
  // beat of a bar; one that does not loop is free again on the beat after it has finished.  A
  // looping one plays on until the player stops.
  voiceBeat(voice, index) {
    switch (voice.state) {
      case VOICE.loading:
        voice.state = VOICE.waiting;
        return;
      case VOICE.waiting:
        if (this.barBeat === 1) {
          this.startVoice(voice, index);
        }
        return;
      case VOICE.playing:
        if (!voice.cell.looping && voice.done) {
          voice.state = VOICE.idle;
        }
        return;
      default:
    }
  }
  // Plays a cell: at a pitch picked between its lowest and highest, at its volume, and at a place
  // picked by a coin when the cell asks for one (0x1000f83b, 0x1000fcca).
  startVoice(voice, index) {
    const cell = voice.cell;
    voice.state = VOICE.playing;
    voice.done = false;
    let rate = 1;
    if ((cell.pitchLow || cell.pitchHigh) && cell.pitchLow <= cell.pitchHigh) {
      const semitones = cell.pitchLow + (this.rand() % (cell.pitchHigh - cell.pitchLow + 1));
      rate = 2 ** (semitones / 12);
    }
    let pan = 0;
    if (cell.randomPlace && cell.leftRight === 512 && cell.frontBack === 512) {
      const side = this.rand() & 3;
      pan = side === 2 ? -PAN_SIDE : side === 3 ? PAN_SIDE : 0;
    }
    const volume = this.voiceVolume(cell);
    this.played.push(cell.file);
    if (this.played.length > 50) {
      this.played.shift();
    }
    this.output.voice(this.key(index), cell.file, {
      bus: this.bus,
      volume: this.level(volume),
      rate,
      pan,
      loop: !!cell.looping,
      ended: () => {
        voice.done = true;
      },
    });
  }
  // A cell's score for the pick (0x1000d82a): 0 when it cannot play now (empty, playing, a cell of
  // its group or one it excludes playing, no chance); 100 for a cell that always plays; otherwise 1
  // or 0 by a draw against its chance shared among the window's cells.
  score(row, column) {
    const voice = this.voiceAt(row, column);
    if (!voice || voice.state !== VOICE.idle) {
      return 0;
    }
    const cell = voice.cell;
    if (
      cell.group &&
      this.voices.some((other) => other && other.state && other.cell.group === cell.group)
    ) {
      return 0;
    }
    for (const [c, r] of cell.exclusions) {
      const other = r >= 0 && c >= 0 && c < this.script.columns ? this.voiceAt(r, c) : null;
      if (other && other.state) {
        return 0;
      }
    }
    if (!cell.chance) {
      return 0;
    }
    if (cell.chance >= ALWAYS) {
      return SCORE_ALWAYS;
    }
    const share = Math.trunc(CHANCE_TABLE[cell.chance] / (this.cellsInWindow || CELLS_WHEN_NONE));
    return this.rand() < share ? 1 : 0;
  }
  // Picks a cell to play (0x1000da02): from a place drawn within the window it scores every cell
  // of the window, row by row to the bottom and then from the top, and takes the first with the
  // best score.  Returns the cell's index, or -1.
  find() {
    const s = this.script;
    const r = this.rand();
    const rowMin = this.rowMin();
    const rowMax = this.rowMax();
    const columnMin = this.columnMin();
    const columnMax = this.columnMax();
    const keep = (value, low, high) => Math.max(low, Math.min(high, value));
    const rowFrom = keep(
      this.row - s.spanRows + (((r >> 8) & 255) % (2 * s.spanRows + 1)),
      rowMin,
      rowMax,
    );
    const columnFrom = keep(
      this.column - s.spanColumns + ((r & 255) % (2 * s.spanColumns + 1)),
      columnMin,
      columnMax,
    );
    let best = 0;
    let found = -1;
    const rows = [];
    for (let row = rowFrom; row <= rowMax; row++) {
      rows.push(row);
    }
    for (let row = rowMin; row < rowFrom; row++) {
      rows.push(row);
    }
    const columns = [];
    for (let column = columnFrom; column <= columnMax; column++) {
      columns.push(column);
    }
    for (let column = columnMin; column < columnFrom; column++) {
      columns.push(column);
    }
    for (const row of rows) {
      for (const column of columns) {
        const score = this.score(row, column);
        if (score > best) {
          best = score;
          found = row * s.columns + column;
        }
      }
    }
    return found;
  }
  // How the player stands, for the tests.
  report() {
    return {
      playing: this.playing,
      volume: this.volume,
      density: this.density,
      row: this.row,
      column: this.column,
      tempo: this.tempo,
      fading: !!this.fading,
      voices: this.voices.filter((voice) => voice && voice.state === VOICE.playing).length,
    };
  }
}
