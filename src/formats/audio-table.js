// AUDIO.INI (Apps/Res/Sound), the game's table of every sound: text in sections, each line a
// number, a name and the values its section gives it.  The number is what the rest of the game
// uses.  docs/sound/SOUND-FORMATS-NOTES.md lists the sections.
//
// A file is named as the table names it, made plain: forward slashes, lower case, no stray tabs
// ("sfx/interface/zmin.xa"), counted from the Sound folder.

// Which of two lines with the same number is taken where each is for one part of the world (the
// last value of some lines: 1 North America, 2 everywhere else, 0 or none both).  North America's,
// as the viewer takes the English texts.
const TABLE_LOCALE = 1;

// A file name as this module gives it.
export const soundPath = (name) =>
  name
    .replace(/[\t\r\n]/g, '')
    .trim()
    .replace(/\\/g, '/')
    .toLowerCase();

// Splits a line's values at the commas outside quotes: quoted texts without their quotes, the rest
// as written.
function tableValues(text) {
  const values = [];
  const each = /\s*(?:"([^"]*)"|([^,]*))\s*(?:,|$)/y;
  while (each.lastIndex < text.length) {
    const found = each.exec(text);
    if (!found) {
      break;
    }
    values.push(found[1] !== undefined ? found[1] : found[2].trim());
  }
  return values;
}

// A date range as a building's line writes it, "0901-0601" (1 September to 1 June), as
// { from: [month, day], to: [month, day] }; null for "0", which is all year.
function tableSeason(text) {
  const found = /^(\d\d)(\d\d)-(\d\d)(\d\d)$/.exec(text);
  return found ? { from: [+found[1], +found[2]], to: [+found[3], +found[4]] } : null;
}

// Reads AUDIO.INI from its text:
//   options   Map of the [Options] settings, numbers as numbers
//   oneShots  Map number -> { number, name, volume, file }             a sound played once
//   fading    Map number -> { number, name, volume, autofade, ambience, start, loop }
//                                                    a held sound: an opening sound and a loop,
//                                                    either ''
//   disasters Map number -> { number, name, volume, heard, file, fading }
//   actors    Map number -> { number, name, volume, kind, pass, special }   a vehicle's sounds
//   sparse    Map number -> { number, name, volume, season, files: [{ file, volume, chance }] }
//                                                                      a building's sound
//   music     [{ id, name, file, listed, enabled }]                    the songs, in the table's
//                                                                      order
// Volumes run from 0 to 1024.  A line that starts with ';' is a comment.
export function parseAudioTable(text) {
  const table = {
    options: new Map(),
    oneShots: new Map(),
    fading: new Map(),
    disasters: new Map(),
    actors: new Map(),
    sparse: new Map(),
    music: [],
  };
  let section = '';
  // puts a line in its map unless one for this part of the world is there already
  const put = (map, entry, locale) => {
    const had = map.get(entry.number);
    if (!had || (locale === TABLE_LOCALE && had.locale !== TABLE_LOCALE)) {
      map.set(entry.number, { ...entry, locale });
    }
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(';')) {
      continue;
    }
    const head = /^\[(.+)\]$/.exec(line);
    if (head) {
      section = head[1].toLowerCase();
      continue;
    }
    const split = line.indexOf('=');
    if (split < 0) {
      continue;
    }
    const key = line.slice(0, split).trim();
    const values = tableValues(line.slice(split + 1));
    if (section === 'options') {
      const value = values[0] || '';
      table.options.set(key, /^-?\d+$/.test(value) ? +value : value);
      continue;
    }
    const number = Number(key);
    if (!Number.isFinite(number)) {
      continue;
    }
    const name = values[0];
    const volume = +values[2];
    if (section === '1shotsfx') {
      // name, priority, volume, four switches, file, and for some the part of the world
      put(
        table.oneShots,
        { number, name, volume, file: soundPath(values[7] || '') },
        +values[8] || 0,
      );
    } else if (section === 'fading') {
      // name, priority, volume, four switches, opening sound, loop.  Two of the switches matter:
      // "autofade" (where the loop is going sinks a step each tick, so that it dies away unless
      // it is played again) and "UseAmbienceVol" (its full volume is the ambience volume, not
      // the effects volume): AUDIO.DLL 0x10003a1e reads each as on only when it is 1.
      put(
        table.fading,
        {
          number,
          name,
          volume,
          autofade: +values[4] === 1,
          ambience: +values[5] === 1,
          start: soundPath(values[7] || ''),
          loop: soundPath(values[8] || ''),
        },
        0,
      );
    } else if (section === 'disaster') {
      // name, priority, volume, how it is heard, a switch, file, its fading sound
      put(
        table.disasters,
        {
          number,
          name,
          volume,
          heard: +values[3] || 0,
          file: soundPath(values[5] || ''),
          fading: +values[6] || 0,
        },
        0,
      );
    } else if (section === 'actor') {
      // name, priority, volume, part of the world, kind, a switch, passing sound, two specials
      put(
        table.actors,
        {
          number,
          name,
          volume,
          kind: +values[4] || 0,
          pass: soundPath(values[6] || ''),
          special: [soundPath(values[7] || ''), soundPath(values[8] || '')],
        },
        +values[3] || 0,
      );
    } else if (section === 'sparse') {
      // name, priority, volume, how many files, a switch, the season, then for each file its
      // name, its volume and the number its chance of playing by itself is worked out from
      const files = [];
      for (let i = 6; i + 2 < values.length; i += 3) {
        files.push({ file: soundPath(values[i]), volume: +values[i + 1], chance: +values[i + 2] });
      }
      put(table.sparse, { number, name, volume, season: tableSeason(values[5] || ''), files }, 0);
    } else if (section === 'music') {
      // name, kind, file, a demo's file, a switch, in the list of songs, a switch, switched on
      table.music.push({
        id: number,
        name,
        file: soundPath(values[2] || ''),
        listed: values[5] === '1',
        enabled: values[7] === '1',
      });
    }
  }
  return table;
}

// Every file the table names, each once.
export function tableFiles(table) {
  const files = new Set();
  for (const entry of table.oneShots.values()) {
    files.add(entry.file);
  }
  for (const entry of table.fading.values()) {
    files.add(entry.start);
    files.add(entry.loop);
  }
  for (const entry of table.disasters.values()) {
    files.add(entry.file);
  }
  for (const entry of table.actors.values()) {
    files.add(entry.pass);
    entry.special.forEach((file) => files.add(file));
  }
  for (const entry of table.sparse.values()) {
    entry.files.forEach((sound) => files.add(sound.file));
  }
  for (const song of table.music) {
    files.add(song.file);
  }
  files.delete('');
  return [...files];
}
