// The viewer's Sound window: the three volumes, the mute, the next song, the line about the song
// playing and the line that says why there is no sound.  The sound itself is app/audio.js.
import { nextSong, setSound, soundNow, soundSettings, startSound } from '../app/audio.js';
import { $ } from './state.js';

// the song's line as last written
let shownSong = null;

// Writes the song's name in the Sound window when it has changed.
function showSong() {
  const now = soundNow();
  const key = now.song || (now.held ? 'held' : '');
  if (key === shownSong) {
    return;
  }
  shownSong = key;
  $('song').textContent = now.song
    ? 'Playing “' + now.song + '”'
    : now.held
      ? 'The music has stopped for the disaster.'
      : 'Between songs.';
}

// Fills the Sound window: the sliders as they are set, the song, and a line when there is no
// sound and why.
export function showSound() {
  const settings = soundSettings();
  const now = soundNow();
  for (const bus of ['music', 'effects', 'ambience']) {
    $('vol' + bus).value = settings[bus];
  }
  $('mute').checked = settings.muted;
  $('nextsong').disabled = !now.on;
  $('songrow').hidden = !now.on;
  $('soundnote').textContent = !now.on
    ? now.why
    : now.waiting
      ? 'The browser lets the sound start once the page has been clicked.'
      : '';
  $('soundnote').hidden = !$('soundnote').textContent;
  shownSong = null;
  showSong();
}

// The sound says something may have changed: the song's line always, the rest when asked.
export function soundShown(all) {
  if (all) {
    showSound();
  } else {
    showSong();
  }
}

// Connects the Sound window's controls and starts the sound's clock.
export function wireSound() {
  startSound();
  for (const bus of ['music', 'effects', 'ambience']) {
    $('vol' + bus).oninput = (event) => setSound(bus, event.target.value);
  }
  $('mute').onchange = (event) => {
    setSound('muted', event.target.checked);
    event.target.blur();
  };
  $('nextsong').onclick = (event) => {
    nextSong();
    event.target.blur();
  };
  showSound();
}
