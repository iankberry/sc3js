// The game's music: which song comes next, the quiet between songs, and the stop for a disaster.
// Read from AUDIO.DLL and held against the longplay's own sound (docs/sound/SOUND-NOTES.md, Music).
// Nothing here makes a sound: MusicPlayer says when a song should start or stop, and the page's
// audio module (app/audio.js) plays it and says when it has ended.

// seconds of quiet after a song, and before a new song once a disaster is over, where AUDIO.INI
// does not say (its MusicPlayerSongDelayMsec and MusicStartDelayAfterStop do)
const SONG_GAP = 45;

const AFTER_DISASTER = 3;

// The songs that play in a city and the choice of the next one (AUDIO.DLL 0x10010556).  Every song
// remembers when it was last played, counted in songs.  With n songs switched on, the next is
// drawn by chance from those not among the last floor(2n / 3) played: 11 of 17, so each draw is
// among six.  Where no song is that old, it is drawn from the ones played longest ago.
export class SongList {
  // `songs` is the table's music list; only songs in the game's list of songs are kept.  `random`
  // returns 0 to 1.
  constructor(songs, random = Math.random) {
    this.songs = songs
      .filter((song) => song.listed)
      .map((song) => ({ ...song, on: song.enabled, last: null }));
    this.random = random;
    // songs chosen so far
    this.count = 0;
  }
  // The songs switched on.
  playable() {
    return this.songs.filter((song) => song.on);
  }
  // How many of the last songs played cannot come next.
  memory() {
    return Math.floor((this.playable().length * 2) / 3);
  }
  // Switches a song on or off, by its number in the table, as the game's music options do.
  // Fewer songs shorten the memory with them.
  enable(id, on) {
    for (const song of this.songs) {
      if (song.id === id) {
        song.on = on;
      }
    }
  }
  // Chooses the next song and remembers it as played; null when every song is switched off.
  next() {
    const songs = this.playable();
    if (!songs.length) {
      return null;
    }
    const memory = this.memory();
    // songs chosen since this one: 0 for the last song played
    const age = (song) => (song.last === null ? Infinity : this.count - song.last);
    let from = songs.filter((song) => age(song) >= memory);
    if (!from.length) {
      const oldest = Math.max(...songs.map(age));
      from = songs.filter((song) => age(song) === oldest);
    }
    const song = from[Math.min(from.length - 1, Math.floor(this.random() * from.length))];
    this.count++;
    song.last = this.count;
    return song;
  }
}

// The music in a city, as a clock would drive it.  A song plays to its end; 45 seconds later the
// next one starts.  A disaster stops the song at once; when no disaster is left and three seconds
// have passed, a new song is chosen (the old one is not taken up again).  The player's own pause
// does not touch the music.
//
// Times are seconds on any clock that only goes forward.  tick() returns what the audio should do
// now: null, or { stop: true } to stop the song, { play: song } to start one, or both.
export class MusicPlayer {
  // `table` is the sound table (formats/audio-table.js); `random` returns 0 to 1.
  constructor(table, random = Math.random) {
    this.list = new SongList(table.music, random);
    const option = (name, fallback) => {
      const value = table.options.get(name);
      return typeof value === 'number' ? value / 1000 : fallback;
    };
    this.gap = option('MusicPlayerSongDelayMsec', SONG_GAP);
    this.afterDisaster = option('MusicStartDelayAfterStop', AFTER_DISASTER);
    // 'off' outside a city, 'playing', 'waiting' for the time in `until`, 'held' by a disaster
    this.state = 'off';
    this.until = 0;
    this.song = null;
    // a song was skipped and has still to be stopped
    this.skipped = false;
    // the song playing was chosen in the Preferences window outside a city
    this.outside = false;
  }
  // A city has opened: a song starts with it.
  start(now) {
    this.skipped = this.state === 'playing';
    this.outside = false;
    this.state = 'waiting';
    this.until = now;
    this.song = null;
  }
  // The city was closed.  Returns true when a song was playing and has to be stopped.
  stop() {
    const playing = this.state === 'playing';
    this.outside = false;
    this.state = 'off';
    this.song = null;
    return playing;
  }
  // The audio says the song has played to its end.
  ended(now) {
    if (this.state === 'playing' && this.outside) {
      this.state = 'off';
      this.outside = false;
      this.song = null;
    } else if (this.state === 'playing') {
      this.state = 'waiting';
      this.until = now + this.gap;
      this.song = null;
    }
  }
  // Goes to the next song at once (the game's music options have a button for it).  The audio is
  // told through the next tick().
  skip(now) {
    if (this.state === 'playing' || this.state === 'waiting') {
      this.skipped = this.state === 'playing';
      this.state = 'waiting';
      this.until = now;
      this.song = null;
    }
  }
  // Plays a chosen song at once, whatever was playing (the game's preview of a score).  Outside a
  // city the music is off again when the song ends or is stopped.
  choose(now, song) {
    this.skipped = this.state === 'playing';
    if (this.state === 'off') {
      this.outside = true;
    }
    this.state = 'chosen';
    this.song = song;
  }
  // Stops the song at once; in a city the next comes after the usual quiet.
  halt(now) {
    if (this.state === 'playing' || this.state === 'chosen') {
      this.skipped = this.state === 'playing';
      this.song = null;
      this.state = this.outside ? 'off' : 'waiting';
      this.outside = false;
      this.until = now + this.gap;
    }
  }
  // What the audio should do at `now`, with `disasters` under way in the city.
  tick(now, disasters) {
    if (this.state === 'chosen') {
      const stop = this.skipped;
      this.skipped = false;
      this.state = 'playing';
      this.song.last = ++this.list.count;
      return stop ? { stop: true, play: this.song } : { play: this.song };
    }
    if (this.state === 'off') {
      const stop = this.skipped;
      this.skipped = false;
      return stop ? { stop: true } : null;
    }
    if (this.outside) {
      // a song chosen on the menus plays to its end, disasters or not
      return null;
    }
    const stop = this.skipped;
    this.skipped = false;
    if (disasters > 0) {
      const playing = this.state === 'playing' || stop;
      this.state = 'held';
      this.song = null;
      return playing ? { stop: true } : null;
    }
    if (this.state === 'held') {
      this.state = 'waiting';
      this.until = now + this.afterDisaster;
    }
    if (this.state === 'waiting' && now >= this.until) {
      const song = this.list.next();
      if (!song) {
        return stop ? { stop: true } : null;
      }
      this.state = 'playing';
      this.song = song;
      return stop ? { stop: true, play: song } : { play: song };
    }
    return stop ? { stop: true } : null;
  }
}
