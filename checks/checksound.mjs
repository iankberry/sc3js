// Exercises the sound (formats/xa.js, formats/audio-table.js, sound/) without a browser and
// without ears: the engine is handed a list to write on in place of loudspeakers.
//  1. The decoder.  Every XA file of the game decodes to exactly the length its header gives and
//     never has to cut a sample to fit; nine of them, among them a mono and a stereo song, give
//     the samples ffmpeg gives (their checksums, made once: every file ffmpeg reads was held
//     against it sample by sample when the decoder was written, docs/sound/SOUND-NOTES.md).  A song
//     decoded ten seconds at a time is the song decoded whole.
//  2. The table.  AUDIO.INI is read into its sections; every file it names is in the folder or is
//     one of the thirteen it names in vain; every building's sound number in the game's occupant
//     tables has a line; 17 songs are in the list.
//  3. The music's rule.  Of 10,000 songs chosen none comes back within 11 songs, and once every
//     song has been heard each choice is among six; with five songs switched off the memory
//     shrinks to 8 as the code's does.  On a clock: a song starts as the city opens, the next 45
//     seconds after one ends, a disaster stops the song at once, a new one starts 3 seconds after
//     the disaster is over, and "next song" changes it at once.
//  4. Buildings.  In every city of the game, every tile is queried on the surface and in both
//     views of the underground: whatever answers, answers with a sound the table has and a file
//     that is in the folder.  A fire station answers with its bell, a road with the road tool's
//     sound, water with a wave, trees with the tree sound.  A landfill square piled with 16000 of
//     garbage or more is heard as the landfill, one with less is not; a road on such a square
//     answers with the trees' sound.  A fire station placed in Farmsville
//     gives its own sound and then the thud.  The school's season is September to June: silent
//     in July.
//  5. The engine.  Zooming makes no sound at the nearest zoom or the furthest; the loading loop
//     plays until the city is on screen; a fire stops the music; an earthquake's omens: the
//     animal by the game's comparison, the second stopping the song at 3/5 and silent at 2/5, the
//     third the tremor; the three volumes reach the output.
//  6. The steady loops.  Every city's tiles are counted by the kinds the engine hears; the most
//     built-up view of any city swells zoom 4/5's loop to full and it fades out at 5/5 and over
//     nature; the dripping plays in both views of the underground; a fire's loop follows the
//     game's rule for its loudness and stops after the fire; closing the city stops them all.
//  7. Buildings by chance.  The squares round the middle of the view; a school beside the view's
//     middle is heard about as often as its chance gives in October and never in July, 400
//     quieter at zoom 4/5, never at 3/5 or under 300, never over itself, never during a fire.
//  8. The ambience mix.  Every script the engine plays is read and every file its cells name is
//     in the folder.  The script player by hand: a looping cell that always plays starts on the
//     first beat of the second bar and plays on, sounds start only on a bar's first beat, never
//     more at once than the most, from the column the zoom picks, at the volume, pitch and place
//     the game's rule gives; a fade takes twenty steps.  The mix by hand: weights, thresholds, the
//     handing on of dropped shares and the rounding up to a quarter.  The nature script by the
//     city's scheme (the arctic wind, the desert's, the jungle's).  The engine in the most
//     built-up view: the mix's scripts by their shares at 4/5 and 5/5, silent at 3/5 where the
//     zoom's two scripts play, wind at 2/5 and 1/5, crime, no power, traffic, a fire silencing
//     the homes but not the shops, pipes and the subway under the ground, and silence when the
//     city is closed.
//  9. Vehicles.  Every vehicle's three sound numbers have a line in the table (but the subway
//     train's, a comment there too) and every file is in the folder.  The rules by hand: a siren
//     roll is on one time in five, half of those in each state; how loud an actor is heard by zoom,
//     view, window and height; a loop starts at 300 at most and moves 50 a tick.  The engine by
//     hand: a siren that is on is heard, swells in by 50 a tick to the ambience volume at 5/5 and
//     300 less at 4/5, follows its vehicle across the window, keeps to it while another is there,
//     dies away when it leaves the window, stops at once at 3/5 and when the vehicle goes; a siren
//     that is off is never heard; a train's sound dies away when it goes; a held-up car honks about
//     one time in nine of each five seconds, one of the eight horns, never at 4/5 with the ambience
//     at 40; nothing after the city is closed.  The street: in Farmsville on fire, the emergency
//     vehicles roll for their sirens as they set out and along the way, one in five on, and one
//     of them is heard.
// usage: node checks/checksound.mjs [game folder]  (default: game/ at the top of the
// repository)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { parseAudioTable, soundPath, tableFiles } from '../src/formats/audio-table.js';
import { parseTKB } from '../src/formats/tables.js';
import { XA_BLOCK, XaDecoder, decodeXa, xaHeader } from '../src/formats/xa.js';
import { parseFsc } from '../src/formats/fsc.js';
import { mulberry } from '../src/sim/random.js';
import { Sim } from '../src/sim/sim.js';
import { dayOf } from '../src/city/calendar.js';
import {
  LAND,
  LOOP,
  MIX,
  SCRIPTS,
  builtUp,
  chanceSquare,
  chanceVolume,
  countLand,
  disasterVolume,
  fireDisaster,
  tornadoDisaster,
  WHIRLPOOL_SOUND,
  QUAKE_SOUND,
  QUAKE_ALARMS,
  fireSeverity,
  ambienceKind,
  crimeTempo,
  mixRow,
  mixShares,
  mixVolume,
  natureScript,
  trafficDensity,
  unpoweredDensity,
  wokenSounds,
  zoomLoopVolume,
} from '../src/sound/ambience.js';
import { SOUND_VIEW, inSeason, ownSound, placeSounds, querySound } from '../src/sound/buildings.js';
import { SOUND_EVENT, SoundEngine, omenAnimal } from '../src/sound/engine.js';
import { MusicPlayer, SongList } from '../src/sound/music.js';
import { ScriptPlayer } from '../src/sound/script-player.js';
import { SOUND, laySound, linkSound, speedSound } from '../src/sound/one-shots.js';
import { toolOutcome, toolSoundEvents } from '../src/sound/tool-sounds.js';
import {
  ACTOR_KIND,
  ACTOR_START,
  ACTOR_STEP,
  HORNS,
  actorStep,
  actorVolume,
  sirenRoll,
} from '../src/sound/vehicles.js';
import { Motion } from '../src/motion/motion.js';
import { loadAssets } from './render-node.mjs';
import { overFiles } from './spread.mjs';
import { must } from './kit.mjs';

const root = process.argv[2] || GAME;
const SOUNDS = path.join(root, 'Apps/Res/Sound');

// every file of the Sound folder by its path from there, lower case
const onDisk = new Map();
const walkSounds = (folder) => {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      walkSounds(full);
    } else {
      onDisk.set(soundPath(path.relative(SOUNDS, full)), full);
    }
  }
};
walkSounds(SOUNDS);
const table = parseAudioTable(fs.readFileSync(onDisk.get('audio.ini'), 'latin1'));

// the cities, for part 4, which goes through them on every core
const cities = [];
const walkCities = (folder) => {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      walkCities(full);
    } else if (/\.(sc3|st3|snr)$/i.test(full)) {
      cities.push(full);
    }
  }
};
walkCities(path.join(root, 'Cities'));
const assets = loadAssets(root);
const start = (file) => {
  const city = new City(new Uint8Array(fs.readFileSync(file)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  return { city, editor, sim: new Sim(city, editor, { invented: true, seed: 7 }) };
};

// Queries every tile of a city in the three views: how many answered, by sound number, and the
// first tile that answered with a number the table lacks.
const queried = await overFiles(import.meta.url, cities, (file) => {
  const { city, sim } = start(file);
  const counts = {};
  let unknown = null;
  let buildings = 0;
  let voiced = 0;
  for (const view of [SOUND_VIEW.surface, SOUND_VIEW.subway, SOUND_VIEW.pipes]) {
    for (let y = 0; y < city.N; y++) {
      for (let x = 0; x < city.N; x++) {
        const number = querySound(sim, x, y, view);
        if (number) {
          counts[number] = (counts[number] || 0) + 1;
        }
        if (number && !unknown && !table.oneShots.has(number) && !table.sparse.has(number)) {
          unknown = [x, y, view, number];
        }
      }
    }
  }
  for (const building of city.buildings) {
    buildings++;
    if (ownSound(sim, building)) {
      voiced++;
    }
  }
  return { counts, unknown, buildings, voiced };
});

// ----- 1. the decoder -----
{
  // sha1 of the decoded samples as 16-bit little-endian, the channels taking turns
  const FFMPEG = {
    'sfx/interface/zmin.xa': '299da9debb30f650913f99f3a92f5a7812ab1b11',
    'sfx/interface/layroad.xa': '92cde9a23b9f011b4805243eec51c8d43696d05e',
    'sfx/interface/bldplop.xa': '6d9d09869de85b0dd6adfe5a1218981217c2756c',
    'sfx/buildings/firestn.xa': '1318cfc1a4b6abf594ac7ec6be667558dcb303a6',
    'sfx/buildings/school.xa': '2775ff8478ba1f2ed359d3ecdef3ec6d21d12a91',
    'sfx/vehicles/sirenf.xa': 'ec1310547cc64ee899e0c1f220cd05b53d900c7b',
    'music/3kj1m.xa': '69525afba0167afc01e2ba7833296491b4ef83d1',
    'music/3kd1.xa': '8826ca21ae1ae37f4d34b47bfb019a3427d7adb3',
    'music/3kse5.xa': '78223c5c0e46781b203f22d8a2a171a9efbde02a',
  };
  const sumOf = (samples) => {
    const channels = samples.length;
    const together = new Int16Array(samples[0].length * channels);
    for (let i = 0; i < samples[0].length; i++) {
      for (let channel = 0; channel < channels; channel++) {
        together[i * channels + channel] = samples[channel][i];
      }
    }
    return crypto.createHash('sha1').update(Buffer.from(together.buffer)).digest('hex');
  };
  let files = 0;
  let samples = 0;
  let stereo = 0;
  const notXa = [];
  for (const [name, full] of onDisk) {
    if (!name.endsWith('.xa')) {
      continue;
    }
    const bytes = new Uint8Array(fs.readFileSync(full));
    const header = xaHeader(bytes);
    if (!header) {
      notXa.push(name);
      continue;
    }
    const sound = decodeXa(bytes);
    files++;
    samples += header.samples * header.channels;
    stereo += header.channels === 2 ? 1 : 0;
    must(sound.samples[0].length === header.samples, name + ' decodes short of its header');
    must(sound.samples.length === header.channels, name + ' has the wrong channels');
    must(sound.clipped === 0, name + ' had samples cut to fit');
    must(header.rate === 22050, name + ' is not at 22,050 samples a second');
    if (FFMPEG[name]) {
      must(sumOf(sound.samples) === FFMPEG[name], name + ' does not give the samples ffmpeg gives');
    }
  }
  must(files === 813, 'expected 813 XA files, found ' + files);
  // the cheat's error sound is 8 bits and not ADPCM; nothing in the table asks for it
  must(notXa.join() === 'sfx/interface/cheaterror.xa', 'files that are not XA: ' + notXa);
  for (const name of Object.keys(FFMPEG)) {
    must(onDisk.has(name), name + ' is not in the folder');
  }
  // a song a piece at a time
  const song = new Uint8Array(fs.readFileSync(onDisk.get('music/3kd1.xa')));
  const whole = decodeXa(song);
  const decoder = new XaDecoder(song);
  const pieces = [[], []];
  let count = 0;
  while (!decoder.done) {
    const piece = decoder.decode(10 * decoder.rate);
    must(piece[0].length % XA_BLOCK === 0 || decoder.done, 'a piece is not whole blocks');
    piece.forEach((channel, i) => pieces[i].push(channel));
    count++;
  }
  const joined = pieces.map((list) => {
    const out = new Int16Array(list.reduce((sum, piece) => sum + piece.length, 0));
    let at = 0;
    for (const piece of list) {
      out.set(piece, at);
      at += piece.length;
    }
    return out;
  });
  must(sumOf(joined) === sumOf(whole.samples), 'a song in pieces is not the song whole');
  console.log(
    `1. ${files} XA files (${stereo} in stereo, ${(samples / 22050 / 60).toFixed(0)} minutes) decode to the length their headers give, none cut to fit; nine give ffmpeg's samples; a song in ${count} pieces is the song whole`,
  );
}

// ----- 2. the table -----
{
  const named = tableFiles(table);
  const missing = named.filter((file) => !onDisk.has(file)).sort();
  // named by the table and not on the disk: lines of an older build, and the two zoom loops the
  // code never starts
  const KNOWN_GAPS = [
    'sfx/buildings/church.xa',
    'sfx/buildings/cityhallg.xa',
    'sfx/buildings/firedisg.xa',
    'sfx/buildings/playgrdg.xa',
    'sfx/buildings/poldisg.xa',
    'sfx/interface/nwsalrm.xa',
    'sfx/interface/remwter.xa',
    'sfx/petitioners/boo.xa',
    'sfx/petitioners/cheer.xa',
    'sfx/petitioners/disapp1.xa',
    'sfx/petitioners/polite.xa',
    'sfx/zones/ambzoom3.wav',
    'sfx/zones/ambzoom5.wav',
  ];
  must(
    missing.join() === KNOWN_GAPS.join(),
    'files the table names and the folder lacks: ' + missing,
  );
  must(table.oneShots.size === 172, 'one-shot sounds: ' + table.oneShots.size);
  must(table.sparse.size === 147, 'building sounds: ' + table.sparse.size);
  must(table.options.get('MusicPlayerSongDelayMsec') === 45000, 'the song delay is not 45 s');
  must(
    table.oneShots.get(SOUND.dispatchFire).file === 'sfx/interface/disfire.xa',
    'dispatch sound',
  );
  must(
    table.sparse.get(0x10a).files[0].file === 'sfx/buildings/defense.xa',
    'the tab in the defense contractor line is not taken out',
  );
  const school = table.sparse.get(0x121);
  must(school.season.from.join() === '9,1' && school.season.to.join() === '6,1', 'school season');
  const songs = table.music.filter((song) => song.listed && song.enabled);
  must(songs.length === 17, 'songs in the list: ' + songs.length);
  must(table.music.length === 18, 'songs in the table: ' + table.music.length);
  // every sound a building's record names
  const numbers = new Map();
  let records = 0;
  for (const store of [assets.base, ...assets.sets.values(), assets.seasonal]) {
    for (const data of store.tkb.values()) {
      const sound = parseTKB(data).get(0x6f);
      records++;
      const number = (sound && sound[0] && sound[0][2]) || 0;
      if (number) {
        numbers.set(number, (numbers.get(number) || 0) + 1);
      }
    }
  }
  for (const number of numbers.keys()) {
    const line = table.sparse.get(number);
    must(line, 'no line for building sound 0x' + number.toString(16));
    must(onDisk.has(line.files[0].file), 'no file for building sound 0x' + number.toString(16));
  }
  const voiced = [...numbers.values()].reduce((sum, count) => sum + count, 0);
  console.log(
    `2. the table: ${table.oneShots.size} one-shot sounds, ${table.sparse.size} building sounds, ${songs.length} songs; ${named.length} files named, ${missing.length} not in the folder (known); ${voiced} of ${records} occupant records name one of ${numbers.size} building sounds, each with a line and a file`,
  );
}

// ----- 3. the music -----
{
  const list = new SongList(table.music, mulberry(11));
  must(list.playable().length === 17 && list.memory() === 11, 'the memory is not 11 of 17');
  const heard = [];
  const counts = new Map();
  let among = 0;
  for (let i = 0; i < 10000; i++) {
    // how many songs the choice is among, once all have been heard
    const old = list.songs.filter((song) => song.last !== null && list.count - song.last >= 11);
    if (i > 200) {
      must(old.length === 6, 'a choice among ' + old.length + ' songs');
      among++;
    }
    const song = list.next();
    must(!heard.slice(-11).includes(song.id), song.name + ' came back within 11 songs');
    heard.push(song.id);
    counts.set(song.id, (counts.get(song.id) || 0) + 1);
  }
  must(counts.size === 17, 'songs heard: ' + counts.size);
  must(Math.min(...counts.values()) > 400, 'a song was heard too seldom');
  must(!heard.includes(0x0f), 'the SimCity 2000 theme is not in the list');
  // five switched off: 12 left, a memory of 8
  const fewer = new SongList(table.music, mulberry(5));
  fewer.songs.slice(0, 5).forEach((song) => fewer.enable(song.id, false));
  must(fewer.playable().length === 12 && fewer.memory() === 8, 'the memory is not 8 of 12');
  const off = new Set(fewer.songs.slice(0, 5).map((song) => song.id));
  const short = [];
  for (let i = 0; i < 3000; i++) {
    const song = fewer.next();
    must(!off.has(song.id), 'a song that is switched off was chosen');
    must(!short.slice(-8).includes(song.id), song.name + ' came back within 8 songs');
    short.push(song.id);
  }
  // one song left plays again and again; none left, nothing
  const one = new SongList(table.music, mulberry(1));
  one.songs.slice(1).forEach((song) => one.enable(song.id, false));
  must(one.next() === one.next(), 'a single song does not repeat');
  one.enable(one.songs[0].id, false);
  must(one.next() === null, 'no songs, and one was chosen');

  // on a clock
  const player = new MusicPlayer(table, mulberry(3));
  must(player.tick(0, 0) === null, 'music outside a city');
  player.start(10);
  const first = player.tick(10, 0);
  must(first && first.play && !first.stop, 'no song as the city opens');
  must(player.tick(100, 0) === null, 'a playing song was disturbed');
  player.ended(300);
  must(player.tick(344.9, 0) === null, 'the next song came before 45 seconds');
  const second = player.tick(345, 0);
  must(second && second.play && second.play !== first.play, 'no new song after 45 seconds');
  // a disaster
  const stopped = player.tick(400, 1);
  must(stopped && stopped.stop && !stopped.play, 'a disaster did not stop the song');
  must(player.tick(450, 2) === null && player.state === 'held', 'music during a disaster');
  must(player.tick(500, 0) === null, 'a song the moment the disaster ended');
  must(player.tick(502.9, 0) === null, 'a song before three seconds had passed');
  const third = player.tick(503, 0);
  must(third && third.play && third.play !== second.play, 'no new song after the disaster');
  // a disaster in the quiet between songs holds the next one back
  player.ended(600);
  must(player.tick(610, 1) === null && player.state === 'held', 'the quiet was not held');
  must(player.tick(700, 0) === null && player.tick(703, 0).play, 'no song after it');
  // next song
  player.skip(800);
  const skipped = player.tick(800, 0);
  must(skipped && skipped.stop && skipped.play, '"next song" did not change the song');
  must(player.stop() === true && player.tick(900, 0) === null, 'music after the city closed');
  console.log(
    `3. the music: 10,000 songs chosen, none back within 11, each of ${among} choices among six, all 17 heard (${Math.min(...counts.values())} to ${Math.max(...counts.values())} times); with five off none back within 8; on a clock a song as the city opens, 45 s between songs, a disaster stops it and a new one starts 3 s after`,
  );
}

// ----- 4. buildings -----
{
  const total = {};
  let buildings = 0;
  let voiced = 0;
  queried.forEach((result, i) => {
    must(
      !result.unknown,
      path.basename(cities[i]) + ': a tile answers with a sound the table lacks ' + result.unknown,
    );
    for (const [number, count] of Object.entries(result.counts)) {
      total[number] = (total[number] || 0) + count;
    }
    buildings += result.buildings;
    voiced += result.voiced;
  });
  for (const number of Object.keys(total)) {
    const line = table.oneShots.get(+number) || table.sparse.get(+number).files[0];
    must(onDisk.has(line.file), 'sound ' + number + ' has no file in the folder');
  }
  for (const number of [
    SOUND.layRoad,
    SOUND.layRail,
    SOUND.queryPower,
    SOUND.queryWater,
    SOUND.queryTree,
    SOUND.queryResidential,
    SOUND.queryCommercial,
    SOUND.queryIndustrial,
    SOUND.queryAbandoned,
    SOUND.layPipe,
    SOUND.laySubway,
    0x100,
    0x181,
    0x121,
  ]) {
    must(total[number] > 0, 'no tile of any city answers with sound ' + number);
  }
  // one city by hand
  const farmsville = cities.find((file) => path.basename(file).startsWith('Farmsville'));
  const { city, editor, sim } = start(farmsville);
  const fileOf = (number) => (table.oneShots.get(number) || table.sparse.get(number).files[0]).file;
  // any city that has one, for the buildings Farmsville lacks (the European and the Asian sets of
  // buildings give the fire station a siren of their own)
  const anywhere = (word, ...files) => {
    for (const other of cities) {
      const town = start(other);
      const building = town.city.buildings.find((candidate) => {
        const record = assets.occupant(0x57e, candidate.id);
        return ((record && record.get(0x64)) || [''])[0] === word && (candidate.st & 255) === 1;
      });
      if (building) {
        const number = querySound(town.sim, building.x, building.y);
        must(files.includes(fileOf(number)), word + ' answers with ' + fileOf(number));
        return path.basename(other);
      }
    }
    throw new Error('no city has a ' + word);
  };
  const stationIn = anywhere(
    'Fire Station',
    'sfx/buildings/firestn.xa',
    'sfx/buildings/firestg.xa',
  );
  anywhere('School', 'sfx/buildings/school.xa');
  anywhere('City Zoo', 'sfx/buildings/zoo.xa');
  assets.use(city.sets);
  // a road, water, trees and bare ground in Farmsville
  const find = (test) => {
    for (let y = 0; y < city.N; y++) {
      for (let x = 0; x < city.N; x++) {
        if (test(x, y)) {
          return [x, y];
        }
      }
    }
    return null;
  };
  const bare = (x, y) =>
    !editor.buildingAt(x, y) && !editor.pieceAt(x, y) && city.treeIdAt(x, y) === null;
  const water = find((x, y) => bare(x, y) && editor.wet(x, y));
  const ground = find((x, y) => bare(x, y) && !editor.wet(x, y) && !city.zoneAt(x, y));
  const trees = find((x, y) => city.treeIdAt(x, y) !== null && !editor.pieceAt(x, y));
  must(querySound(sim, ...water) === SOUND.queryWater, 'water does not answer with its wave');
  must(querySound(sim, ...ground) === 0, 'bare ground answers');
  must(querySound(sim, ...trees) === SOUND.queryTree, 'trees do not answer with the tree sound');
  must(querySound(sim, -1, 0) === 0, 'a tile off the map answers');
  must(querySound(sim, ...water, SOUND_VIEW.pipes) === 0, 'water answers under the ground');
  // placing: a fire station and a house, each on open ground
  const item = (word) => editor.catalogue().find((entry) => entry.name === word);
  editor.free = true;
  const room = (entry) => find((x, y) => !editor.whyNotBuild(entry, x, y) && !city.zoneAt(x, y));
  const station = item('Fire Station');
  const at = room(station);
  must(placeSounds(sim, ...at).length === 0, 'placing on bare ground sounds');
  must(!editor.build(station, ...at), 'the fire station could not be placed');
  const placed = placeSounds(sim, ...at);
  must(
    placed.length === 2 && fileOf(placed[0]) === 'sfx/buildings/firestn.xa',
    'a fire station placed does not give its own sound first: ' + placed,
  );
  must(placed[1] === SOUND.plop, 'a fire station placed does not end with the thud');
  must(querySound(sim, at[0] + 1, at[1] + 1) === placed[0], 'any tile of it answers alike');
  // a road laid, then asked about
  const strip = find(
    (x, y) => x + 3 < city.N && [0, 1, 2, 3].every((i) => bare(x + i, y) && !editor.wet(x + i, y)),
  );
  const line = editor.lineTiles(strip[0], strip[1], strip[0] + 3, strip[1]);
  must(editor.layNet('road', line.tiles, line.alongX).ok, 'the road could not be laid');
  must(querySound(sim, ...strip) === SOUND.layRoad, 'a road does not answer with its sound');
  must(placeSounds(sim, ...strip).join() === String(SOUND.layRoad), 'a road placed');
  // seasons
  const school = table.sparse.get(0x121).season;
  must(!inSeason(school, { y: 2000, m: 7, d: 15 }), 'the school is heard in July');
  must(!inSeason(school, { y: 2000, m: 6, d: 1 }), 'the school is heard on 1 June');
  must(inSeason(school, { y: 2000, m: 5, d: 31 }), 'the school is silent on 31 May');
  must(inSeason(school, { y: 2000, m: 9, d: 1 }), 'the school is silent on 1 September');
  must(!inSeason(school, { y: 2000, m: 8, d: 31 }), 'the school is heard on 31 August');
  must(inSeason(school, { y: 2000, m: 1, d: 20 }), 'the school is silent in January');
  must(
    inSeason({ from: [3, 20], to: [3, 10] }, { y: 2000, m: 3, d: 5 }) &&
      !inSeason({ from: [3, 20], to: [3, 10] }, { y: 2000, m: 3, d: 15 }) &&
      !inSeason({ from: [3, 20], to: [3, 10] }, { y: 2000, m: 4, d: 1 }),
    'a season within one month that ends before it starts',
  );
  const coal = table.sparse.get(0x118).season;
  must(inSeason(coal, { y: 2000, m: 3, d: 1 }) && !inSeason(coal, { y: 2000, m: 8, d: 1 }), 'coal');
  must(inSeason(null, { y: 2000, m: 8, d: 1 }), 'no season is all year');
  // a landfill's square where garbage has piled up (16000 or more) is heard as the landfill, and
  // with no sound of its own answers Query with the trees' general sound (AUDIO.DLL 0x10011687);
  // one with less is neither
  let piled = null;
  let light = null;
  for (const file of cities) {
    if (piled && light) {
      break;
    }
    const town = start(file);
    for (let y = 0; y < town.city.N && !(piled && light); y++) {
      for (let x = 0; x < town.city.N; x++) {
        if (town.city.zoneAt(x, y) !== 17) {
          continue;
        }
        const lying = town.city.garbageWord(x, y) & 0x7fff;
        const heard = {
          file: path.basename(file),
          x,
          y,
          lying,
          kind: ambienceKind(town.sim, x, y),
        };
        if (lying >= 16000 && !piled) {
          piled = heard;
        } else if (lying < 16000 && !light && town.editor.buildingAt(x, y)) {
          light = heard;
        }
      }
    }
  }
  must(piled && piled.kind === LAND.landfill, 'a piled landfill square: ' + JSON.stringify(piled));
  must(
    light && light.kind !== LAND.landfill,
    'a landfill square with little: ' + JSON.stringify(light),
  );
  {
    // trees in Farmsville made a landfill square with garbage on it
    const town = start(farmsville);
    let at = null;
    for (let k = 0; k < town.city.N * town.city.N && !at; k++) {
      const x = k % town.city.N;
      const y = (k - x) / town.city.N;
      if (town.city.treeIdAt(x, y) !== null && !town.editor.buildingAt(x, y)) {
        at = [x, y];
      }
    }
    const before = querySound(town.sim, ...at);
    town.city.setZone(...at, 17);
    town.city.setGarbageWord(...at, 15999);
    const under = querySound(town.sim, ...at);
    town.city.setGarbageWord(...at, 16000);
    const over = querySound(town.sim, ...at);
    must(
      before === SOUND.queryTree && under === SOUND.queryTree && over === SOUND.queryTree,
      'trees on landfill: ' + [before, under, over],
    );
    // a road on landfill: the road tool's sound until the garbage piles up
    const road = (() => {
      for (let k = 0; k < town.city.N * town.city.N; k++) {
        const x = k % town.city.N;
        const y = (k - x) / town.city.N;
        if (querySound(town.sim, x, y) === SOUND.layRoad && !town.editor.buildingAt(x, y)) {
          return [x, y];
        }
      }
      return null;
    })();
    town.city.setZone(...road, 17);
    town.city.setGarbageWord(...road, 15999);
    const roadUnder = querySound(town.sim, ...road);
    town.city.setGarbageWord(...road, 16000);
    const roadOver = querySound(town.sim, ...road);
    must(
      roadUnder === SOUND.layRoad && roadOver === SOUND.queryTree,
      'a road on landfill: ' + [roadUnder, roadOver],
    );
  }
  const kinds = Object.keys(total).length;
  const answers = Object.values(total).reduce((sum, count) => sum + count, 0);
  console.log(
    `4. buildings: ${cities.length} cities queried tile by tile in three views, ${answers.toLocaleString('en')} answers with ${kinds} different sounds, each in the table and in the folder; ${voiced.toLocaleString('en')} of ${buildings.toLocaleString('en')} buildings have a sound of their own; a fire station (${stationIn}), a school and a zoo answer with theirs, a road, water and trees with the general ones, a road on a landfill square piled with garbage with the trees' (and the square heard as the landfill); a fire station placed gives its sound and the thud; the school is silent in July`,
  );
}

// ----- 5. the engine -----
{
  const out = [];
  const output = {
    play: (file, how) => out.push(['play', file, how.bus, how.volume]),
    loop: (file, how) => out.push(['loop', file, how.bus]),
    stopLoop: () => out.push(['loop end']),
    startSong: (song) => out.push(['song', song.file]),
    stopSong: () => out.push(['song stop']),
    setVolume: (bus, volume) => out.push(['volume', bus, volume]),
    hold: () => {},
    release: () => {},
  };
  const engine = new SoundEngine(table, output, mulberry(9));
  const last = () => out[out.length - 1];
  // the loading loop, then a city
  engine.tick(0);
  engine.event(SOUND_EVENT.loading);
  must(last().join() === 'loop,music/3kloop.wav,music', 'no loading loop: ' + last());
  must(onDisk.has('music/3kloop.wav'), 'the loading loop is not in the folder');
  const farmsville = cities.find((file) => path.basename(file).startsWith('Farmsville'));
  const { city, editor, sim } = start(farmsville);
  let view = SOUND_VIEW.surface;
  engine.cityMade(sim, () => view);
  engine.event(SOUND_EVENT.zoom, 3);
  engine.event(SOUND_EVENT.inCity);
  must(last().join() === 'loop end', 'the loop did not end with the city: ' + last());
  engine.tick(1);
  must(last()[0] === 'song' && engine.playing(), 'no song as the city opens');
  // tool sounds, by number
  engine.event(SOUND_EVENT.play, laySound('road'));
  must(last().join() === 'play,sfx/interface/layroad.xa,effects,1024', 'road: ' + last());
  must(laySound('rail', { bridge: true }) === SOUND.layBridge, 'a rail bridge');
  must(laySound('power', { bridge: true }) === SOUND.layPower, 'a power line over water');
  must(laySound('highway', { tunnel: true }) === SOUND.layTunnel, 'a highway tunnel');
  must(speedSound(0) === SOUND.pause && speedSound(3) === 27, 'the speeds');
  for (const number of [
    ...['road', 'rail', 'power', 'pipe', 'subway', 'highway'].map((tool) => laySound(tool)),
    ...['road', 'rail', 'pipe', 'power', 'subway'].map(linkSound),
    ...[0, 1, 2, 3, 4].map(speedSound),
    ...Object.values(SOUND),
  ]) {
    const sound = engine.sound(number);
    must(sound && onDisk.has(sound.file), 'sound ' + number + ' is not in the table or the folder');
  }
  // zoom: silent at the limits
  const before = out.length;
  engine.event(SOUND_EVENT.zoom, 5);
  engine.event(SOUND_EVENT.play, SOUND.zoomIn);
  engine.event(SOUND_EVENT.zoom, 1);
  engine.event(SOUND_EVENT.play, SOUND.zoomOut);
  must(out.length === before, 'a zoom sound at the nearest or the furthest zoom');
  engine.event(SOUND_EVENT.play, SOUND.zoomIn);
  must(last()[1] === 'sfx/interface/zmin.xa', 'no zoom sound: ' + last());
  // query and placing through the door
  editor.free = true;
  const station = editor.catalogue().find((entry) => entry.name === 'Fire Station');
  let at = null;
  for (let y = 0; y < city.N && !at; y++) {
    for (let x = 0; x < city.N && !at; x++) {
      if (!editor.whyNotBuild(station, x, y) && !city.zoneAt(x, y)) {
        at = [x, y];
      }
    }
  }
  editor.build(station, ...at);
  sim.survey();
  engine.event(SOUND_EVENT.placed, ...at);
  must(
    out
      .slice(-2)
      .map((line) => line[1])
      .join() === 'sfx/buildings/firestn.xa,sfx/interface/bldplop.xa',
    'placing a fire station: ' + out.slice(-2),
  );
  engine.event(SOUND_EVENT.queried, ...at);
  must(last()[1] === 'sfx/buildings/firestn.xa', 'querying the fire station: ' + last());
  const quiet = out.length;
  view = SOUND_VIEW.pipes;
  engine.event(SOUND_EVENT.queried, ...at);
  must(out.length === quiet, 'the fire station answers in the pipes view');
  view = SOUND_VIEW.surface;
  // a fire stops the music; a new song follows it
  const song = engine.playing();
  const fire = sim.startFire();
  must(fire, 'no fire could be started');
  engine.tick(20);
  must(last().join() === 'song stop' && !engine.playing(), 'the fire did not stop the music');
  sim.fires.length = 0;
  engine.tick(30);
  engine.tick(32.9);
  must(!engine.playing(), 'a song before three seconds after the fire');
  engine.tick(33);
  must(engine.playing() && engine.playing() !== song, 'no new song after the fire');
  // the song's end, the quiet, the next song, and "next song"
  engine.tick(300);
  engine.songEnded();
  engine.tick(344);
  must(!engine.playing(), 'a song in the quiet between songs');
  engine.tick(345);
  must(engine.playing(), 'no song 45 seconds after the last');
  const third = engine.playing();
  engine.nextSong();
  must(engine.playing() && engine.playing() !== third, '"next song" kept the song');
  // an earthquake's omens (AUDIO.DLL 0x1000a8f4): the animal by hand, the game's comparison of a
  // kind's part of the view with the best kind's share kept
  const shares = (pairs) => {
    const list = new Array(15).fill(0);
    for (const [kind, n] of pairs) {
      list[kind] = n;
    }
    return list;
  };
  const viewOf = (pairs) => ({ total: 100, counts: shares(pairs), busy: shares([]) });
  must(omenAnimal(null, null) === SOUND.omenNature, 'an omen with nothing counted');
  must(
    omenAnimal(
      {
        shares: shares([
          [2, 30],
          [3, 20],
        ]),
      },
      viewOf([
        [2, 40],
        [3, 50],
      ]),
    ) === SOUND.omenShops,
    'an omen: shops at 50 in 100 beat homes kept at a share of 30',
  );
  must(
    omenAnimal(
      {
        shares: shares([
          [2, 60],
          [3, 20],
        ]),
      },
      viewOf([
        [2, 40],
        [3, 50],
      ]),
    ) === SOUND.omenHomes,
    'an omen: homes kept at a share of 60 beat shops at 50 in 100 (the game compares the two)',
  );
  must(
    omenAnimal({ shares: shares([[4, 25]]) }, viewOf([[4, 30]])) === SOUND.omenShops &&
      omenAnimal({ shares: shares([[1, 25]]) }, viewOf([[1, 30]])) === SOUND.omenNature,
    'an omen: industry is the cat, nature the creak',
  );
  // through the engine: at 3/5 the second stops the song and an animal is heard, at 2/5 nothing;
  // the third is the tremor; the first is silent for the earthquake
  const omenFiles = [SOUND.omenNature, SOUND.omenHomes, SOUND.omenShops].map(
    (number) => engine.sound(number).file,
  );
  engine.event(SOUND_EVENT.zoom, 3);
  const songBefore = engine.playing();
  must(songBefore, 'no song before the omens');
  let mark = out.length;
  engine.event(SOUND_EVENT.premonition, QUAKE_SOUND, 1);
  must(out.length === mark && engine.playing() === songBefore, 'the first omen made a sound');
  engine.event(SOUND_EVENT.premonition, QUAKE_SOUND, 2);
  const omenOut = out.slice(mark);
  must(
    omenOut.length === 2 &&
      omenOut[0].join() === 'song stop' &&
      omenFiles.includes(omenOut[1][1]) &&
      !engine.playing(),
    'the second omen at 3/5: ' + JSON.stringify(omenOut),
  );
  engine.tick(345 + 44);
  must(!engine.playing(), 'a song before the quiet after the omen');
  engine.tick(345 + 45);
  must(engine.playing(), 'no song after the quiet that followed the omen');
  engine.event(SOUND_EVENT.zoom, 2);
  mark = out.length;
  engine.event(SOUND_EVENT.premonition, QUAKE_SOUND, 2);
  must(out.length === mark && engine.playing(), 'the second omen at 2/5 did something');
  engine.event(SOUND_EVENT.premonition, QUAKE_SOUND, 3);
  must(
    out.length === mark + 1 && last()[1] === engine.sound(SOUND.omenTremor).file,
    'the third omen is not the tremor: ' + last(),
  );
  // volumes
  engine.event(SOUND_EVENT.musicVolume, 512);
  must(last().join() === 'volume,music,512' && engine.volumes.music === 512, 'music volume');
  engine.event(SOUND_EVENT.effectsVolume, 5000);
  must(last().join() === 'volume,effects,1024', 'a volume over the top');
  // closing the city stops the song
  engine.event(SOUND_EVENT.cityClosed);
  must(last().join() === 'song stop' && !engine.city, 'closing the city');
  const said = engine.log.map((line) => line.what);
  must(said.includes('song') && said.includes('play') && said.includes('song stop'), 'the log');
  console.log(
    `5. the engine: the loading loop until the city is on screen, every tool's sound in the table and the folder, no zoom sound at the limits, placing and Query through the one door, a fire stops the music and a new song follows it, an earthquake's omens (the animal by the view, the song stopped, the tremor), the volumes reach the output; ${engine.log.length} lines in the log`,
  );
}

// A list in place of the loudspeakers, for parts 6 and 7: what was played and held, with a
// building's sound ended at once (or never, with `endless`).
const listOutput = (endless = false) => {
  const out = { played: [], held: new Map(), log: [] };
  out.play = (file, how) => {
    out.played.push({ file, ...how });
    if (!endless && how.ended) {
      how.ended();
    }
  };
  out.loop = () => {};
  out.stopLoop = () => {};
  out.startSong = () => {};
  out.stopSong = () => {};
  out.setVolume = () => {};
  out.hold = (key, file, how) => {
    if (!out.held.has(key)) {
      out.log.push(['hold', key, file]);
    }
    out.held.set(key, { file, ...how });
  };
  out.release = (key) => {
    out.log.push(['release', key]);
    out.held.delete(key);
  };
  return out;
};

// The tiles of a square of the map, as a view's list.
const squareTiles = (x0, y0, size, N) => {
  const tiles = [];
  for (let y = Math.max(0, y0); y < Math.min(N, y0 + size); y++) {
    for (let x = Math.max(0, x0); x < Math.min(N, x0 + size); x++) {
      tiles.push([x, y]);
    }
  }
  return tiles;
};

// ----- 5b. the held tool sounds -----
{
  // the table's switches
  const line = (number) => table.fading.get(number);
  must(
    line(17).autofade && line(20).autofade && !line(18).autofade && !line(19).autofade,
    'autofade: trees and water, not raise and lower',
  );
  must(
    [17, 18, 19, 20].every((n) => !line(n).ambience) && line(81).ambience,
    'the tools follow the effects volume, the zoom loop the ambience',
  );
  // what each tool sends, by hand (SIMDIRT.DLL 0x10001a5d, 0x10001cec; 0x10003220; SIMGEOM.DLL
  // 0x1000b47d, 0x1000b598)
  const sends = (tool, phase, outcome) =>
    toolSoundEvents(tool, phase, outcome)
      .map((e) => e.join(' '))
      .join(', ');
  const cases = [
    ['raise', 'step', 'done', '1 18 0, 6 18 1024, 5 18 1024'],
    ['raise', 'step', 'refused', '5 18 0'],
    ['raise', 'step', 'broke', '5 18 0'],
    ['raise', 'end', 'done', '1 18 0, 5 18 0'],
    ['lower', 'end', 'refused', '1 30 0, 5 19 0'],
    ['lower', 'end', 'broke', '1 32 0, 5 19 0'],
    ['water', 'step', 'done', '1 20 0'],
    ['water', 'end', 'done', '1 20 0'],
    ['water', 'end', 'refused', ''],
    ['water', 'end', 'broke', ''],
    ['trees', 'step', 'done', '1 17 0'],
    ['trees', 'step', 'refused', ''],
    ['trees', 'end', 'done', '1 17 0'],
    ['trees', 'end', 'idle', ''],
    ['trees', 'end', 'refused', '1 30 0'],
    ['trees', 'end', 'broke', '1 32 0'],
    ['level', 'end', 'done', ''],
  ];
  for (const [tool, phase, outcome, wanted] of cases) {
    const got = sends(tool, phase, outcome);
    must(got === wanted, `${tool} ${phase} ${outcome}: ${got} (wanted ${wanted})`);
  }
  const afford = (cost) => cost <= 100;
  must(
    toolOutcome({ why: 'x', cost: 200 }, null, afford) === 'broke' &&
      toolOutcome({ why: 'x', cost: 50 }, null, afford) === 'refused' &&
      toolOutcome({ why: '' }, { changed: true }, afford) === 'done' &&
      toolOutcome({ why: '' }, { changed: false }, afford) === 'idle',
    'the outcomes',
  );
  // the engine (AUDIO.DLL's fading sound, 0x10014ba6, 0x10014bfd, 0x10014c1b, 0x10014c6c), ten
  // ticks a second, the effects volume at full
  const out = listOutput();
  const engine = new SoundEngine(table, out, mulberry(4));
  let now = 0;
  engine.tick(now);
  const send = (tool, phase, outcome) => {
    for (const [number, a, b] of toolSoundEvents(tool, phase, outcome)) {
      engine.event(number, a, b);
    }
  };
  // ticks until the held loop is let go, and the loudest it was
  const untilGone = (key) => {
    let ticks = 0;
    let loudest = 0;
    while (out.held.has(key) || ticks === 0) {
      now += 0.1;
      engine.tick(now);
      ticks++;
      if (out.held.has(key)) {
        loudest = Math.max(loudest, out.held.get(key).volume);
      }
      if (ticks > 100) {
        break;
      }
    }
    return { ticks, loudest };
  };
  const plays = () => out.played.map((one) => one.file);
  // a click of Raise Terrain: the opening at full, the loop from 400 down 70 a tick: gone at the
  // sixth tick
  send('raise', 'end', 'done');
  must(plays().join() === 'sfx/interface/raizter.xa', 'a click of Raise: ' + plays());
  must(out.played[0].bus === 'effects' && out.played[0].volume === 1024, 'the opening at full');
  let gone = untilGone('held 18');
  must(gone.ticks === 6 && gone.loudest === 330, 'a click: the loop ' + JSON.stringify(gone));
  // a drag: the opening once, the loop at full at once and while the steps work
  out.played.length = 0;
  send('raise', 'step', 'done');
  now += 0.1;
  engine.tick(now);
  must(out.held.get('held 18').volume === 1024, 'a drag holds the loop at full at once');
  for (let i = 0; i < 20; i++) {
    send('raise', 'step', 'done');
    now += 0.1;
    engine.tick(now);
  }
  must(plays().length === 1 && out.held.get('held 18').volume === 1024, 'the opening once');
  // the button up where it works: the loop dies away from full, 70 a tick: 15 ticks
  send('raise', 'end', 'done');
  must(plays().length === 1, 'the button up played the opening again');
  gone = untilGone('held 18');
  must(gone.ticks === 15, 'the loop after a drag: ' + JSON.stringify(gone));
  // a refused step lets it die away; a step that works after that plays the opening again
  out.played.length = 0;
  send('lower', 'step', 'done');
  send('lower', 'step', 'refused');
  now += 0.1;
  engine.tick(now);
  must(out.held.get('held 19').volume === 954, 'a refused step: the loop on its way down');
  send('lower', 'step', 'done');
  must(plays().length === 2, 'a step after a refusal plays the opening again: ' + plays());
  send('lower', 'end', 'done');
  untilGone('held 19');
  // Place Water: its loop sinks by itself; a click is heard for about a second and a half
  out.played.length = 0;
  send('water', 'end', 'done');
  must(plays().join() === 'sfx/interface/laywter1.xa', 'water: ' + plays());
  gone = untilGone('held 20');
  must(
    gone.ticks === 15 && gone.loudest === 680,
    'a click of Place Water: the loop ' + JSON.stringify(gone),
  );
  // Plant Trees dragged: held while the steps come, gone soon after they stop
  out.played.length = 0;
  for (let i = 0; i < 30; i++) {
    send('trees', 'step', 'done');
    now += 0.1;
    engine.tick(now);
  }
  must(plays().length === 1 && out.held.has('held 17'), 'trees: the opening once, the loop held');
  gone = untilGone('held 17');
  must(gone.ticks <= 15, 'trees: the loop after the steps ' + JSON.stringify(gone));
  // at half the effects volume the loops are halved as the engine hands them out
  engine.event(SOUND_EVENT.effectsVolume, 512);
  send('raise', 'step', 'done');
  now += 0.1;
  engine.tick(now);
  must(out.held.get('held 18').volume === 1024, 'at half volume the bus does the halving');
  send('raise', 'end', 'done');
  gone = untilGone('held 18');
  must(gone.ticks === 8, 'at half volume the loop dies in 8 ticks: ' + JSON.stringify(gone));
  console.log(
    '5b. the held tool sounds: what Raise, Lower, Place Water and Plant Trees send at each step and where the button comes up; the opening once, the loop at full while a drag works, dying 70 a tick, by itself for water and trees',
  );
}

// the most built-up 24 by 24 square of any city, found in part 6 for parts 6 and 8
let densest = null;

// ----- 6. the steady loops -----
{
  // the rules by hand
  must(zoomLoopVolume(0) === 0 && zoomLoopVolume(10) === 0, 'the zoom loop below 11');
  must(zoomLoopVolume(11) === 512 && zoomLoopVolume(50) === 912, 'the zoom loop at 11 and 50');
  must(zoomLoopVolume(100) === 1024, 'the zoom loop at 100');
  const count = (homes, commerce, industry, total) => {
    const counts = new Array(15).fill(0);
    counts[LAND.homes] = homes;
    counts[LAND.commerce] = commerce;
    counts[LAND.industry] = industry;
    return { total, counts };
  };
  must(builtUp(count(10, 5, 0, 100)) === 30, 'built-up: 15 in 100 is 30');
  must(builtUp(count(1, 1, 1, 300)) === 0, 'built-up: shares are whole hundredths');
  must(builtUp(count(40, 30, 0, 100)) === 100, 'built-up: no more than 100');
  must(builtUp({ total: 0, counts: [] }) === 0, 'built-up of nothing');
  must(fireSeverity(1) === 5 && fireSeverity(20) === 100 && fireSeverity(40) === 100, 'severity');
  const loud = (severity, zoom, onScreen, ambience = 1024) =>
    disasterVolume({ severity, ambience, zoom, onScreen });
  must(loud(5, 4, true) === 634 && loud(100, 5, true) === 1023, 'a fire close by');
  must(loud(5, 4, false) === 512 && loud(100, 4, false) === 773, 'a fire off the screen');
  must(loud(100, 2, true) === 823 && loud(5, 1, true) === 512, 'a fire zoomed out');
  must(loud(50, 4, true, 600) === 480, 'a fire at a lower ambience volume');
  must(
    disasterVolume({ severity: 100, ambience: 1024, zoom: 5, onScreen: true, surface: false }) ===
      0,
    'a fire under the ground',
  );
  must(
    disasterVolume({ ambience: 800, zoom: 1, onScreen: false, surface: false, heard: 2 }) === 800 &&
      disasterVolume({ ambience: 800, zoom: 1, onScreen: false, surface: true, heard: 1 }) ===
        800 &&
      disasterVolume({ ambience: 800, zoom: 1, onScreen: false, surface: false, heard: 1 }) === 0,
    'a disaster heard as it is (the earthquake in every view, space junk on the surface)',
  );
  must(
    table.disasters.get(QUAKE_SOUND).fading === 97 && table.disasters.get(QUAKE_SOUND).heard === 2,
    'the earthquake holds sound 97 and is heard in every view',
  );
  for (const number of Object.values(QUAKE_ALARMS)) {
    must(
      onDisk.has(table.oneShots.get(number).file),
      'car alarm ' + number + ' is not in the folder',
    );
  }
  const twister = tornadoDisaster(assets);
  must(twister.sound === 60, 'the tornado disaster line: ' + JSON.stringify(twister));
  must(
    table.disasters.get(60).fading === 96 && table.disasters.get(WHIRLPOOL_SOUND).fading === 230,
    'the tornado holds sound 96 and the whirlpool 230',
  );
  const fireLine = fireDisaster(assets);
  must(
    fireLine.most === 20 && fireLine.sound === 62,
    'the fire disaster line: ' + JSON.stringify(fireLine),
  );
  must(table.disasters.get(62).fading === 98, 'the fire disaster holds sound 98');
  for (const number of [LOOP.zoom4, LOOP.underground, 98, 96, 230, 97]) {
    must(onDisk.has(table.fading.get(number).loop), 'loop ' + number + ' is not in the folder');
  }
  // every city counted by kind, the whole map as one view
  const kinds = new Array(15).fill(0);
  for (const file of cities) {
    const { city, sim } = start(file);
    const whole = countLand(sim, squareTiles(0, 0, city.N, city.N));
    whole.counts.forEach((n, kind) => (kinds[kind] += n));
    // the most built-up 24 by 24 square, for the engine below
    for (let y = 0; y + 24 <= city.N; y += 8) {
      for (let x = 0; x + 24 <= city.N; x += 8) {
        const built = builtUp(countLand(sim, squareTiles(x, y, 24, city.N)));
        if (!densest || built > densest.built) {
          densest = { file, x, y, built };
        }
      }
    }
  }
  for (const kind of [
    'nature',
    'homes',
    'commerce',
    'industry',
    'construction',
    'water',
    'building',
    'farm',
    'abandoned',
    'airport',
    'seaport',
    'landfill',
  ]) {
    must(kinds[LAND[kind]] > 0, 'no tile of the cities counts as ' + kind);
  }
  must(
    densest.built === 100,
    'no square of any city is fully built-up: ' + JSON.stringify(densest),
  );
  // a building's tiles all count as its kind
  const { city: dense, sim: denseSim } = start(densest.file);
  const house = dense.buildings.find(
    (b) => (b.st & 255) === 1 && ambienceKind(denseSim, b.x, b.y) === LAND.homes,
  );
  must(house, 'no house in ' + path.basename(densest.file));
  // the engine, looking at the most built-up square at zoom 4/5, then elsewhere
  const out = listOutput();
  const engine = new SoundEngine(table, out, mulberry(3));
  let view = SOUND_VIEW.surface;
  let looking = squareTiles(densest.x, densest.y, 24, dense.N);
  engine.cityMade(
    denseSim,
    () => view,
    () => ({ centre: looking[300], tiles: looking }),
  );
  engine.event(SOUND_EVENT.zoom, 4);
  engine.event(SOUND_EVENT.inCity);
  engine.event(SOUND_EVENT.ambienceVolume, 1024);
  engine.tick(0);
  engine.tick(0.1);
  const zoom4 = () => engine.background().held.find((held) => held.key === 'zoom4');
  must(
    zoom4() && zoom4().target === 1024 && zoom4().current === 70,
    'the zoom loop did not start: ' + JSON.stringify(engine.background().held),
  );
  must(out.held.get('zoom4').file === 'sfx/zones/ambzoom4.wav', 'the zoom loop file');
  must(out.held.get('zoom4').bus === 'ambience', 'the zoom loop is on the ambience volume');
  engine.tick(1.5);
  must(
    zoom4().current === 1024,
    'the zoom loop did not swell to full in 1.5 s: ' + zoom4().current,
  );
  // a lower ambience volume: the game's volume follows it, the bus does the rest
  engine.event(SOUND_EVENT.ambienceVolume, 512);
  engine.tick(3.5);
  must(
    zoom4().target === 512 && out.held.get('zoom4').volume === 1024,
    'the zoom loop at half the ambience volume',
  );
  engine.event(SOUND_EVENT.ambienceVolume, 1024);
  // zoom 5/5: the loop fades out and stops
  engine.event(SOUND_EVENT.zoom, 5);
  engine.tick(4);
  must(zoom4() && zoom4().target === 0, 'the zoom loop is wanted at 5/5');
  engine.tick(6);
  must(!zoom4() && !out.held.has('zoom4'), 'the zoom loop plays on at 5/5');
  must(
    out.log.some((line) => line.join() === 'release,zoom4'),
    'the zoom loop was not stopped',
  );
  // a view of nature at zoom 4/5: silent
  engine.event(SOUND_EVENT.zoom, 4);
  const empty = [];
  for (let y = 0; y < dense.N && empty.length < 400; y++) {
    for (let x = 0; x < dense.N && empty.length < 400; x++) {
      if (
        ambienceKind(denseSim, x, y) === LAND.water ||
        ambienceKind(denseSim, x, y) === LAND.nature
      ) {
        empty.push([x, y]);
      }
    }
  }
  looking = empty;
  engine.tick(8);
  must(!zoom4() && engine.background().built === 0, 'a view of nature has the zoom loop');
  // under the ground: the dripping, at the ambience volume (the game scales it twice)
  view = SOUND_VIEW.pipes;
  engine.tick(8.5);
  const under = () => engine.background().held.find((held) => held.key === 'underground');
  must(under() && under().target === 1024, 'no loop under the ground');
  engine.tick(10);
  must(out.held.get('underground').file === 'sfx/zones/subloop.wav', 'the underground loop file');
  engine.event(SOUND_EVENT.ambienceVolume, 512);
  must(
    under().target === 256,
    'the underground loop at half the ambience volume: ' + under().target,
  );
  engine.event(SOUND_EVENT.ambienceVolume, 1024);
  view = SOUND_VIEW.subway;
  engine.tick(11);
  must(under() && under().target === 1024, 'no loop in the subway view');
  view = SOUND_VIEW.surface;
  engine.tick(14);
  must(!under() && !out.held.has('underground'), 'the underground loop plays on the surface');
  // a fire: its loop while it burns, louder with more fires, quieter off the screen
  const fire = denseSim.startFire();
  must(fire, 'no fire could be started in ' + path.basename(densest.file));
  looking = squareTiles(fire.x - 10, fire.y - 10, 21, dense.N);
  engine.tick(15.5);
  const roar = () => engine.background().held.find((held) => held.key === 'fire');
  must(
    roar() && roar().target === 634 && out.held.get('fire').file === 'sfx/disasters/firelp1.wav',
    'the fire loop: ' + JSON.stringify(roar()),
  );
  looking = empty;
  engine.tick(17);
  must(roar().target === 512, 'the fire loop off the screen: ' + roar().target);
  view = SOUND_VIEW.pipes;
  engine.tick(18.5);
  must(!roar() || roar().target === 0, 'the fire loop under the ground');
  view = SOUND_VIEW.surface;
  denseSim.fires.length = 0;
  engine.tick(22);
  must(!roar() && !out.held.has('fire'), 'the fire loop plays on after the fire');
  // a tornado and a whirlpool in sight: each its own loop, three fifths of the ambience volume on
  // the screen (neither says how bad it is), half of it off the screen
  denseSim.tornadoes.push({ x: fire.x + 0.5, y: fire.y + 0.5, shown: true });
  denseSim.whirlpools.push({ x: 0.5, y: 0.5, shown: true });
  looking = squareTiles(fire.x - 10, fire.y - 10, 21, dense.N);
  // the engine looks every 1.1 s
  engine.tick(23.2);
  const loop = (key) => engine.background().held.find((held) => held.key === key);
  must(
    loop('tornado') &&
      loop('tornado').target === 614 &&
      loop('whirlpool') &&
      loop('whirlpool').target === 512,
    "the storms' loops: " + JSON.stringify([loop('tornado'), loop('whirlpool')]),
  );
  engine.tick(23.6);
  must(
    out.held.get('tornado').file === 'sfx/disasters/trnado.wav' &&
      out.held.get('whirlpool').file === 'sfx/disasters/whirloop.wav',
    "the storms' loop files",
  );
  denseSim.tornadoes.length = 0;
  denseSim.whirlpools.length = 0;
  // closing the city stops everything at once
  view = SOUND_VIEW.pipes;
  engine.tick(24);
  must(out.held.has('underground'), 'no loop under the ground before closing');
  engine.event(SOUND_EVENT.cityClosed);
  must(
    !out.held.size && !engine.background().held.length,
    'loops play on after the city is closed',
  );
  console.log(
    `6. the steady loops: ${cities.length} cities counted by kind (${kinds[LAND.homes].toLocaleString('en')} tiles of homes, ${kinds[LAND.commerce].toLocaleString('en')} of commerce, ${kinds[LAND.industry].toLocaleString('en')} of industry), the most built-up view (${path.basename(densest.file)}) swells zoom 4/5's loop to full in 1.5 s and it fades out at 5/5 and over nature; the dripping in both views under the ground; a fire's loop by the game's rule (634 close by, 512 off the screen, silent underground) and gone after the fire; a tornado's and a whirlpool's loops while they are in sight; closing the city stops them`,
  );
}

// ----- 7. buildings by chance -----
{
  const square4 = chanceSquare([50, 60], 4, 128);
  must(
    square4.x0 === 44 && square4.x1 === 56 && square4.y0 === 54 && square4.y1 === 66,
    'the square at 4/5',
  );
  const square5 = chanceSquare([1, 127], 5, 128);
  must(
    square5.x0 === 0 && square5.x1 === 4 && square5.y0 === 124 && square5.y1 === 128,
    'the square at 5/5 by the edge',
  );
  must(chanceSquare([50, 50], 3, 128) === null, 'a square at 3/5');
  must(chanceVolume(1024, 5) === 1024 && chanceVolume(1024, 4) === 624, 'the volumes by zoom');
  must(chanceVolume(700, 4) === 0 && chanceVolume(701, 4) === 301, 'quieter than 300 is silent');
  // a school, from any city that has one
  let found = null;
  for (const file of cities) {
    const town = start(file);
    const school = town.city.buildings.find(
      (b) => (b.st & 255) === 1 && ownSound(town.sim, b) === 0x121,
    );
    if (school) {
      found = { file, ...town, school };
      break;
    }
  }
  must(found, 'no city has a school');
  const { sim, school } = found;
  const at = [school.x, school.y];
  must(
    wokenSounds(sim, chanceSquare(at, 5, sim.city.N)).has(0x121),
    'the school is not woken beside it',
  );
  const line = table.sparse.get(0x121);
  // the engine, beside the school at 5/5, through two months of term and two of holiday
  const run = (month, seconds, zoom = 5, ambience = 1024) => {
    const out = listOutput();
    const engine = new SoundEngine(table, out, mulberry(11));
    sim.day = dayOf(2000, month, 10);
    engine.cityMade(
      sim,
      () => SOUND_VIEW.surface,
      () => ({ centre: at, tiles: [at] }),
    );
    engine.event(SOUND_EVENT.zoom, zoom);
    engine.event(SOUND_EVENT.inCity);
    engine.event(SOUND_EVENT.ambienceVolume, ambience);
    engine.tick(0);
    for (let t = 1; t <= seconds; t++) {
      engine.tick(t);
    }
    return {
      out,
      engine,
      school: out.played.filter((p) => line.files.some((f) => f.file === p.file)),
    };
  };
  const seconds = 4000;
  const term = run(10, seconds);
  const expected = line.files.reduce(
    (sum, f) => sum + (seconds * 10 * f.chance * 10000) / 4294967296,
    0,
  );
  must(
    Math.abs(term.school.length - expected) < 4 * Math.sqrt(expected) + 2,
    `the school played ${term.school.length} times in ${seconds} s, the rule gives ${expected.toFixed(1)}`,
  );
  must(
    term.school.every((p) => p.bus === 'ambience' && p.volume === 1024),
    'the school at 5/5 is not at the ambience volume',
  );
  must(
    term.engine.log.some((l) => l.what === 'chance' && l.number === 0x121),
    'no chance line in the log',
  );
  const july = run(7, 1000);
  must(july.school.length === 0, 'the school is heard in July');
  const zoomed = run(10, 1000, 4);
  must(
    zoomed.school.length > 0 && zoomed.school.every((p) => p.volume === 624),
    'the school at 4/5',
  );
  must(
    zoomed.engine.log.filter((l) => l.what === 'chance').every((l) => l.volume === 624),
    'the school at 4/5 is not 400 quieter',
  );
  const far = run(10, 1000, 3);
  must(far.out.played.length === 0, 'a building heard at 3/5');
  const quiet = run(10, 1000, 4, 700);
  must(quiet.out.played.length === 0, 'a building heard quieter than 300');
  // a sound that is still playing is not started over itself
  const endless = listOutput(true);
  const engine = new SoundEngine(table, endless, mulberry(5));
  sim.day = dayOf(2000, 10, 10);
  engine.cityMade(
    sim,
    () => SOUND_VIEW.surface,
    () => ({ centre: at, tiles: [at] }),
  );
  engine.event(SOUND_EVENT.zoom, 5);
  engine.event(SOUND_EVENT.inCity);
  engine.tick(0);
  for (let t = 1; t <= 50; t++) {
    engine.tick(t);
  }
  const starts = endless.played.filter((p) => p.file === line.files[0].file).length;
  must(starts <= 1, 'a building sound started over itself: ' + starts);
  // a fire puts every building to sleep
  const fire = sim.startFire();
  must(fire, 'no fire in the school city');
  engine.tick(52);
  must(engine.background().awake.length === 0, 'buildings are awake during a fire');
  sim.fires.length = 0;
  engine.tick(54);
  must(engine.background().awake.includes(0x121), 'the school is not woken after the fire');
  console.log(
    `7. buildings by chance: the squares round the middle of the view (6 tiles each way at 4/5, 3 at 5/5), a school (${path.basename(found.file)}) heard ${term.school.length} times in ${seconds} s of October where the rule gives ${expected.toFixed(1)}, never in July, 400 quieter at 4/5, never at 3/5 or under 300, never over itself, and not during a fire`,
  );
}
// A list in place of the loudspeakers that also plays the ambience scripts' voices: each voice
// that does not loop ends at once (it is free again on its next beat), a looping one plays on.
const voiceListOutput = () => {
  const out = listOutput();
  out.voices = [];
  out.looping = new Map();
  out.stopped = [];
  out.voice = (key, file, how) => {
    out.voices.push({ key, file, ...how, at: out.clock ? out.clock() : 0 });
    if (how.loop) {
      out.looping.set(key, { file, ...how });
    } else {
      how.ended();
    }
  };
  out.voiceVolume = (key, volume) => {
    if (out.looping.has(key)) {
      out.looping.get(key).volume = volume;
    }
  };
  out.voiceStop = (key) => {
    out.stopped.push(key);
    out.looping.delete(key);
  };
  return out;
};

// ----- 8. the ambience mix -----
// the one file a script names that is not in the folder: the seaport's lapping water, which is
// there as a .wav, so the game never plays it
const SCRIPT_GAP = 'sfx/zones/seaport/laploop.xa';
{
  // the scripts, and every file their cells name
  const texts = new Map();
  const scripts = {};
  let cells = 0;
  for (const [name, file] of Object.entries(SCRIPTS)) {
    must(onDisk.has(file), 'the script ' + file + ' is not in the folder');
    texts.set(file, fs.readFileSync(onDisk.get(file), 'latin1'));
    const script = parseFsc(texts.get(file), path.posix.dirname(file));
    must(script.cells.length === script.rows * script.columns, name + ': cells');
    for (const cell of script.cells) {
      if (cell) {
        cells++;
        must(
          onDisk.has(cell.file) || cell.file === SCRIPT_GAP,
          name + ' names ' + cell.file + ', not in the folder',
        );
      }
    }
    scripts[name] = script;
  }
  const homes = scripts.residential;
  must(
    homes.version === 7 &&
      homes.rows === 26 &&
      homes.columns === 2 &&
      homes.tempo === 116 &&
      homes.beatsPerBar === 4 &&
      homes.spanRows === 25 &&
      homes.spanColumns === 0 &&
      homes.fewest === 2 &&
      homes.most === 3,
    'the homes script: ' + JSON.stringify({ ...homes, cells: undefined }),
  );
  must(
    homes.cells[0] === null &&
      homes.cells[1].file === 'sfx/zones/residential/screendr.xa' &&
      homes.cells[1].chance === 7 &&
      homes.cells[1].randomPlace === 1,
    'the homes script, first row',
  );
  const water = scripts.water;
  must(
    water.version === 6 &&
      water.cells[0].file === 'sfx/zones/water/wave9.xa' &&
      water.cells[0].volume === 687 &&
      water.cells[0].pitchLow === -5 &&
      water.cells[0].chance === 8,
    'the water script (version 6, no stereo column)',
  );
  const farms = scripts.farms;
  must(
    JSON.stringify(farms.cells[4 * 2 + 1].exclusions) === '[[0,5],[0,6],[0,15],[1,5],[1,6],[1,15]]',
    'the third moo excludes the others and the herd',
  );
  const farmLoop = farms.cells[18 * 2];
  must(
    farmLoop.file === 'sfx/zones/agri/farmloop.xa' && farmLoop.looping && farmLoop.chance === 20,
    'the farm loop cell',
  );
  // the player by hand, on the farm script at zoom 4/5
  must(
    ScriptPlayer.place(0, 26, 25) === 25 && ScriptPlayer.place(1000, 26, 25) === 25,
    'a window as tall as the grid stays at its middle',
  );
  must(
    ScriptPlayer.place(0, 20, 3) === 3 &&
      ScriptPlayer.place(500, 20, 3) === 10 &&
      ScriptPlayer.place(1000, 20, 3) === 16,
    'a row kept far enough in for its window',
  );
  must(ScriptPlayer.place(1000, 2, 0) === 1 && ScriptPlayer.place(0, 2, 0) === 0, 'columns');
  const out = voiceListOutput();
  let player = null;
  const onBars = [];
  const voice = out.voice;
  out.voice = (key, file, how) => {
    onBars.push(player.barBeat);
    voice(key, file, how);
  };
  player = new ScriptPlayer(farms, 'farms', out, { random: mulberry(1) });
  out.clock = () => player.now;
  player.now = 0;
  player.play(1024);
  must(player.row === 18 && player.column === 0, 'the farm player starts at the top left');
  must(player.fewest() === 1 && player.most() === 4, 'the farm player: fewest and most');
  let most = 0;
  for (let t = 0; t <= 120000; t += 100) {
    player.tick(t);
    most = Math.max(most, player.voices.filter((v) => v && v.state).length);
  }
  const beat = 60000 / farms.tempo;
  must(
    out.voices[0].file === farmLoop.file && out.voices[0].loop && out.voices[0].at >= 2 * beat,
    'the farm loop is not the first sound, on the first beat of the second bar: ' +
      JSON.stringify(out.voices[0]),
  );
  must(
    out.voices.filter((v) => v.key === 'farms:36').length === 1 && out.looping.has('farms:36'),
    'the farm loop started more than once',
  );
  must(
    onBars.every((b) => b === 1),
    'a sound started off the first beat of a bar',
  );
  must(most <= 4, 'more than the most played at once: ' + most);
  const column0 = new Set(farms.cells.filter((c, i) => c && i % 2 === 0).map((c) => c.file));
  must(
    out.voices.length > 40 && out.voices.every((v) => column0.has(v.file)),
    'the farm player at 4/5 played from the other column: ' + out.voices.length,
  );
  for (const v of out.voices) {
    const cell = farms.cells[+v.key.split(':')[1]];
    const volume = Math.trunc((Math.trunc((cell.volume * 1024) / 1024) * farms.volume) / 1024);
    must(v.volume === volume && v.bus === 'ambience', 'a voice at the wrong volume');
    const low = 2 ** (Math.min(0, cell.pitchLow) / 12) - 1e-9;
    const high = 2 ** (Math.max(0, cell.pitchHigh) / 12) + 1e-9;
    must(v.rate >= low && v.rate <= high, 'a voice at the wrong pitch');
    must(
      [0, 0.8, -0.8].includes(v.pan) && (cell.randomPlace || v.pan === 0),
      'a voice in the wrong place',
    );
  }
  must(
    out.voices.some((v) => v.pan < 0) && out.voices.some((v) => v.pan > 0),
    'no voice was put to the side',
  );
  const pitched = out.voices.filter((v) => v.rate !== 1).length;
  must(pitched > 0, 'no voice was pitched');
  // the nearest zoom's column, a lower density and volume
  player.setColumn(1000);
  player.setDensity(50);
  must(player.column === 1 && player.most() === 2, 'the farm player at 5/5 and half density');
  player.setVolume(512);
  must(out.looping.get('farms:36').volume === 363, 'the loop at half volume');
  // the fade: twenty steps of a tenth of the time, then stopped
  player.fadeOut(2000, 0, true);
  player.tick(120000 + 3900);
  must(player.playing, 'the fade ended early');
  player.tick(120000 + 4300);
  must(
    !player.playing && out.stopped.includes('farms:36') && !out.looping.size,
    'the fade did not stop the player',
  );
  // a new tempo starts the clock again
  const crime = new ScriptPlayer(scripts.crime, 'crime', voiceListOutput(), {
    random: mulberry(2),
  });
  crime.now = 0;
  crime.play(1024);
  must(crime.tempo === 40, 'the crime script starts at its own tempo');
  crime.tick(1600);
  crime.setTempo(80);
  must(crime.tempo === 80 && crime.clockAt === 1600, 'a new tempo restarts the clock');

  // the mix by hand
  const counted = (pairs, total) => {
    const counts = new Array(15).fill(0);
    const busy = new Array(15).fill(0);
    for (const [kind, n, b] of pairs) {
      counts[kind] = n;
      busy[kind] = n * b;
    }
    return { total, counts, busy };
  };
  const only = mixShares(
    counted(
      [
        [LAND.homes, 60, 50],
        [LAND.nature, 40, 0],
      ],
      100,
    ),
  );
  must(only.shares[LAND.homes] === 100 && only.shares[LAND.nature] === 0, 'homes and nature');
  must(only.busy[LAND.homes] === 50, 'how busy the homes are');
  const two = mixShares(
    counted(
      [
        [LAND.homes, 30, 50],
        [LAND.commerce, 30, 100],
        [LAND.nature, 40, 0],
      ],
      100,
    ),
  );
  must(
    two.shares[LAND.homes] === 40 && two.shares[LAND.commerce] === 59,
    'homes, commerce and nature: ' + two.shares,
  );
  const quarter = mixShares(
    counted(
      [
        [LAND.homes, 13, 50],
        [LAND.water, 87, 50],
      ],
      100,
    ),
  );
  // homes 26, water 29: 47 and 52, the first rounded up to 50 (within 10 of it)
  must(
    quarter.shares[LAND.homes] === 50 && quarter.shares[LAND.water] === 52,
    'the rounding up to a quarter: ' + quarter.shares,
  );
  const building = mixShares(
    counted(
      [
        [LAND.construction, 10, 100],
        [LAND.homes, 50, 50],
        [LAND.nature, 40, 100],
      ],
      100,
    ),
  );
  must(
    building.shares[LAND.construction] === 80 && building.shares[LAND.homes] === 100,
    'construction keeps its plain share: ' + building.shares,
  );
  must(mixShares(counted([[LAND.construction, 10, 0]], 10)) === null, 'a mix of nothing shared');
  must(mixVolume(100, 1024) === 1024 && mixVolume(0, 1024) === 700, 'the mix volumes');
  must(mixVolume(50, 1024) === 862 && mixVolume(50, 512) === 431, 'the mix volume at half');
  const natureLine = MIX[LAND.nature];
  must(
    mixRow(natureLine, 0) === 1000 &&
      mixRow(natureLine, 10) === 500 &&
      mixRow(natureLine, 100) === 0,
    'the nature row',
  );
  must(mixRow(MIX[LAND.commerce], 50) === 500 && mixRow(MIX[LAND.water], 50) === null, 'rows');
  must(crimeTempo(40) === 65 && crimeTempo(0) === 0, 'the crime tempo');
  must(unpoweredDensity(30) === 60 && unpoweredDensity(70) === 100, 'the no-power density');
  must(trafficDensity(0) === 0 && trafficDensity(3) === 15 && trafficDensity(40) === 75, 'traffic');

  // the nature script of every city
  const natures = {};
  for (const file of cities) {
    const { sim } = start(file);
    natures[natureScript(sim)] = (natures[natureScript(sim)] || []).concat(path.basename(file));
  }
  must(
    natures.arctic && natures.arctic.includes('Mount Herrang.sc3'),
    'Mount Herrang is not arctic: ' + JSON.stringify(natures),
  );
  must(natures.desert && natures.jungle && natures.nature, 'a nature script no city has');

  // the engine in the most built-up view
  const { city: dense, sim: denseSim } = start(densest.file);
  const loud = voiceListOutput();
  const engine = new SoundEngine(table, loud, mulberry(9));
  engine.useScripts(texts);
  must(engine.scripts.size === Object.keys(SCRIPTS).length, 'scripts unread');
  loud.clock = () => engine.now;
  let view = SOUND_VIEW.surface;
  let looking = squareTiles(densest.x - 8, densest.y - 8, 40, dense.N);
  engine.cityMade(
    denseSim,
    () => view,
    () => ({ centre: looking[Math.floor(looking.length / 2)], tiles: looking }),
  );
  engine.event(SOUND_EVENT.zoom, 4);
  engine.event(SOUND_EVENT.inCity);
  engine.event(SOUND_EVENT.ambienceVolume, 1024);
  let now = 0;
  const run = (seconds) => {
    const end = now + seconds;
    while (now < end - 1e-9) {
      now += 0.1;
      engine.tick(now);
    }
  };
  run(20);
  const report = () => engine.background().scripts;
  const players = () => report().players;
  const playing = (name) => !!(players()[name] && players()[name].playing);
  const shares = report().mix;
  must(shares, 'no mix in the most built-up view');
  const heard = MIX.filter((line, i) => line.script && line.shared && shares[i] > 0);
  must(heard.length, 'no shared kind in the most built-up view: ' + shares);
  for (const line of heard) {
    const name = line.script === 'nature' ? report().nature : line.script;
    const state = players()[name];
    must(
      state && state.playing && state.density === shares[line.kind] && state.column === 0,
      'the ' + name + ' script at 4/5: ' + JSON.stringify(state),
    );
    must(
      state.volume === mixVolume(shares[line.kind], 1024),
      'the ' + name + ' script volume: ' + state.volume,
    );
  }
  const busiest = heard.reduce((a, b) => (shares[a.kind] >= shares[b.kind] ? a : b)).script;
  must(
    loud.voices.some((v) => v.key.startsWith(busiest + ':')),
    'nothing of the ' + busiest + ' script was heard',
  );
  must(
    loud.voices.every((v) => v.bus === 'ambience'),
    'a voice off the ambience volume',
  );
  const mixPlayers = MIX.filter((line) => line.script).map((line) =>
    line.script === 'nature' ? report().nature : line.script,
  );
  // 5/5: the last column
  engine.event(SOUND_EVENT.zoom, 5);
  run(2);
  must(players()[busiest].column === 1, 'the mix at 5/5 is not on its last column');
  // 3/5: the mix silent at once, the zoom's two scripts, every second tile counted
  engine.event(SOUND_EVENT.zoom, 3);
  run(1);
  must(
    mixPlayers.every((name) => !playing(name)),
    'the mix plays at 3/5: ' + mixPlayers.filter(playing),
  );
  must(playing('zoom3') && playing('zoom3city'), 'zoom 3/5 has not its two scripts');
  const people = denseSim.stats.pop;
  must(
    players().zoom3city.column === (people > 150000 ? 2 : people > 50000 ? 1 : 0) ||
      players().zoom3city.column === 0,
    'the city script column',
  );
  must(
    engine.count.total < looking.length / 3 && engine.count.total > looking.length / 5,
    'zoom 3/5 does not count every second tile: ' + engine.count.total,
  );
  run(2);
  must(
    players().zoom3city.column === (people > 150000 ? 2 : people > 50000 ? 1 : 0),
    'the city script column for ' + people + ' people: ' + players().zoom3city.column,
  );
  // 2/5 and 1/5: the wind, and zoom 3/5's scripts fade
  engine.event(SOUND_EVENT.zoom, 2);
  run(1.2);
  must(playing('wind') && players().wind.column === 1, 'the wind at 2/5');
  must(players().zoom3.fading, 'zoom 3/5 script not fading at 2/5');
  run(5);
  must(!playing('zoom3') && !playing('zoom3city'), 'zoom 3/5 scripts play on at 2/5');
  engine.event(SOUND_EVENT.zoom, 1);
  run(1.2);
  must(playing('wind') && players().wind.column === 0, 'the wind at 1/5');
  // back to 4/5: crime, no power and traffic
  engine.event(SOUND_EVENT.zoom, 4);
  run(1.2);
  const figures = report().figures;
  must(!players().wind.playing || players().wind.fading, 'the wind plays on at 4/5');
  must(figures.crime > 0, 'no crime in the most built-up view');
  must(
    playing('crime') && players().crime.tempo === crimeTempo(figures.crime),
    'the crime script: ' + JSON.stringify(players().crime),
  );
  must(figures.traffic > 0, 'no traffic in the most built-up view');
  const busy = trafficDensity(figures.traffic);
  must(
    playing('traffic') && players().traffic.tempo === busy && players().traffic.column === 1,
    'the traffic script: ' + JSON.stringify(players().traffic),
  );
  must(!playing('unpowered'), 'the no-power script plays with power');
  const power = denseSim.powered.slice();
  denseSim.powered.fill(0);
  run(1.2);
  must(
    playing('unpowered') &&
      players().unpowered.density === unpoweredDensity(report().figures.unpowered),
    'the no-power script: ' + JSON.stringify(players().unpowered),
  );
  denseSim.powered.set(power);
  run(6);
  must(!playing('unpowered'), 'the no-power script plays on with power back');
  // a fire: the homes fall silent, the shops play on
  const fire = denseSim.startFire();
  must(fire, 'no fire');
  run(1.2);
  const homesLine = heard.find((line) => line.script === 'residential');
  const shopsLine = heard.find((line) => line.script === 'commercial');
  must(!homesLine || players().residential.fading, 'the homes play on in a fire');
  must(!shopsLine || (playing('commercial') && !players().commercial.fading), 'shops in a fire');
  denseSim.fires.length = 0;
  run(6);
  must(!homesLine || playing('residential'), 'the homes are not back after the fire');
  // under the ground: the mix stops at once, pipes, then the subway
  looking = squareTiles(0, 0, dense.N, dense.N);
  view = SOUND_VIEW.pipes;
  run(1.2);
  must(
    mixPlayers.every((name) => !playing(name)),
    'the mix plays under the ground',
  );
  must(
    report().figures.under > 0 && playing('pipes') && players().pipes.density === 100,
    'the pipes script: ' + JSON.stringify(players().pipes),
  );
  view = SOUND_VIEW.subway;
  run(1.2);
  must(playing('subway') && players().pipes.fading, 'the subway script');
  // the ambience volume to nothing: everything fades
  engine.event(SOUND_EVENT.ambienceVolume, 0);
  run(6);
  must(!Object.values(players()).some((p) => p.playing), 'scripts play at no ambience volume');
  engine.event(SOUND_EVENT.ambienceVolume, 1024);
  view = SOUND_VIEW.surface;
  looking = squareTiles(densest.x - 8, densest.y - 8, 40, dense.N);
  run(3);
  must(playing(busiest), 'the mix is not back');
  // closing the city stops every script at once
  engine.event(SOUND_EVENT.cityClosed);
  must(
    !Object.values(players()).some((p) => p.playing || p.voices) && !loud.looping.size,
    'scripts play on after the city is closed',
  );
  const said = engine.log.map((line) => line.what);
  must(said.includes('script start') && said.includes('script stop'), 'the scripts in the log');
  console.log(
    `8. the ambience mix: ${Object.keys(SCRIPTS).length} scripts read (${cells} cells, every file in the folder); the player by hand (the farm loop on the first beat of the second bar and on for good, ${out.voices.length} sounds in two minutes, all on a bar's first beat, never more than 4 at once, from 4/5's column, ${pitched} pitched; a fade in twenty steps); the mix by hand; the nature script by the scheme (${natures.arctic.length} arctic, ${natures.desert.length} desert, ${natures.jungle.length} jungle, ${natures.nature.length} plain); the engine in ${path.basename(densest.file)}: ${heard.map((line) => line.script + ' ' + shares[line.kind]).join(', ')} at 4/5 and 5/5, silent at 3/5 with the zoom's two scripts, wind at 2/5 and 1/5, crime ${figures.crime} (tempo ${crimeTempo(figures.crime)}), traffic ${figures.traffic} (tempo ${busy}), no power when the power is cut, homes silent in a fire and shops not, pipes and the subway under the ground; ${loud.voices.length} sounds played`,
  );
}
// ----- 9. vehicles -----
{
  // every vehicle's sounds have a line, and every line's files are in the folder
  const records = [...assets.vehicleInfo.entries()];
  must(records.length > 60, 'the vehicles: ' + records.length);
  const missing = new Set();
  const used = new Set();
  for (const [, record] of records) {
    record.sounds.forEach((number) => {
      if (number) {
        used.add(number);
        if (!table.actors.has(number)) {
          missing.add(number);
        }
      }
    });
  }
  must([...missing].join() === '169', 'vehicle sounds without a line: ' + [...missing]);
  for (const actor of table.actors.values()) {
    for (const file of [actor.pass, ...actor.special].filter(Boolean)) {
      must(onDisk.has(file), 'a vehicle file is not in the folder: ' + file);
    }
  }
  for (const file of HORNS) {
    must(onDisk.has(file), 'a horn is not in the folder: ' + file);
  }
  const sirens = records
    .filter(([, record]) => record.emergency)
    .map(([type, record]) => type + ':' + record.sounds.join('/'));
  must(
    sirens.sort().join() === '28:0/114/114,41:0/114/130,43:0/113/113',
    'the emergency vehicles: ' + sirens,
  );
  must(
    table.actors.get(130).pass === 'sfx/vehicles/sirena.xa' && table.actors.get(150).kind === 2,
    'the ambulance and the train',
  );
  // the rules by hand
  const rnd = mulberry(17);
  const rolled = [0, 0, 0];
  for (let i = 0; i < 100000; i++) {
    rolled[sirenRoll(rnd)]++;
  }
  must(rolled[0] > 79000 && rolled[0] < 81000, 'the siren roll: ' + rolled);
  must(Math.abs(rolled[1] - rolled[2]) < 800, 'the two siren states: ' + rolled);
  const at = { inView: true, across: 0 };
  const hear = (where, kind, more) =>
    actorVolume(where, kind, { zoom: 5, surface: true, ambience: 1024, ...more });
  must(hear(at, 0) === 1024 && hear(at, 0, { zoom: 4 }) === 724, 'a siren at 5/5 and 4/5');
  must(hear(at, 0, { zoom: 3 }) === 0 && hear(at, 0, { surface: false }) === 0, '3/5, under');
  must(hear({ inView: false }, 0) === 0, 'out of the window');
  must(hear(at, 0, { zoom: 4, ambience: 200 }) === 0, 'never below nothing');
  must(
    hear({ inView: true, above: 99 }, ACTOR_KIND.flies) === 0 &&
      hear({ inView: true, above: 100 }, ACTOR_KIND.flies) === 1024,
    'an aircraft high enough',
  );
  const climb = [];
  for (let v = 0, i = 0; i < 20 && (i === 0 || v !== 1024); i++) {
    climb.push((v = actorStep(v, 1024)));
  }
  must(climb[0] === ACTOR_START + ACTOR_STEP && climb[1] === 400, 'swelling in: ' + climb);
  must(climb[climb.length - 1] === 1024 && climb.length === 15, 'to the top: ' + climb);
  must(actorStep(0, 200) === 200 && actorStep(400, 0) === 350, 'small and down');

  // the engine by hand, with vehicles of our own making
  const out = voiceListOutput();
  const pans = new Map();
  out.voiceVolume = (key, volume, how = {}) => {
    if (out.looping.has(key)) {
      out.looping.get(key).volume = volume;
      pans.set(key, how.pan);
    }
  };
  out.play = (file, how) => {
    out.played.push({ file, ...how });
    how.ended && how.ended();
  };
  const engine = new SoundEngine(table, out, mulberry(23));
  engine.event(SOUND_EVENT.ambienceVolume, 1024);
  const farmsville = cities.find((file) => path.basename(file).startsWith('Farmsville'));
  const { sim } = start(farmsville);
  let view = SOUND_VIEW.surface;
  let street = [];
  engine.cityMade(
    sim,
    () => view,
    null,
    () => street,
  );
  engine.event(SOUND_EVENT.zoom, 5);
  let clock = 0;
  engine.tick(clock);
  const run = (seconds) => {
    for (let i = Math.round(seconds * 10); i > 0; i--) {
      clock += 0.1;
      engine.tick(clock);
    }
  };
  const report = () => engine.vehicleReport();
  const actorOf = (number) => report().actors.find((a) => a.number === number);
  // a fire engine with its siren on, and one with it off
  const lit = { sounds: [0, 113, 113], ways: 0, held: 0, inView: true, across: -0.5 };
  const dark = { sounds: [0, 113, 113], ways: 0, held: 0, inView: true, across: 0.5 };
  lit.key = lit;
  dark.key = dark;
  engine.riders.set(dark, { sounds: dark.sounds, ways: 0, waiting: 0, siren: 0 });
  engine.riders.set(lit, { sounds: lit.sounds, ways: 0, waiting: 0, siren: 1 });
  street = [dark, lit];
  run(0.1);
  must(
    out.looping.has('vehicle:113') &&
      out.looping.get('vehicle:113').file === 'sfx/vehicles/sirenf.xa',
    'the siren',
  );
  must(actorOf(113).current === 350, 'the siren starts at 350: ' + JSON.stringify(actorOf(113)));
  run(0.1);
  must(actorOf(113).current === 400, 'swelling by 50: ' + actorOf(113).current);
  run(2);
  must(actorOf(113).current === 1024 && Math.abs(actorOf(113).pan + 0.4) < 1e-9, 'loud, left');
  lit.across = 0.25;
  run(0.1);
  must(
    Math.abs(pans.get('vehicle:113') - 0.2) < 1e-9,
    'it follows its vehicle: ' + pans.get('vehicle:113'),
  );
  engine.event(SOUND_EVENT.zoom, 4);
  run(2);
  must(actorOf(113).current === 724, 'at 4/5: ' + actorOf(113).current);
  // out of the window it dies away, by 50 a tick
  lit.inView = false;
  run(0.1);
  must(
    actorOf(113).current === 674 && !actorOf(113).tracked,
    'dying away: ' + JSON.stringify(actorOf(113)),
  );
  run(2);
  must(!out.looping.has('vehicle:113') && !actorOf(113), 'it stops once silent');
  // back in: it swells again; at 3/5 it stops at once
  lit.inView = true;
  engine.event(SOUND_EVENT.zoom, 5);
  run(1);
  must(actorOf(113).current === 800, 'back in: ' + JSON.stringify(actorOf(113)));
  engine.event(SOUND_EVENT.zoom, 3);
  run(0.1);
  must(!out.looping.has('vehicle:113') && !actorOf(113), 'at 3/5 it stops at once');
  // the vehicle goes: its siren stops at once
  engine.event(SOUND_EVENT.zoom, 5);
  run(1);
  must(actorOf(113) && actorOf(113).current === 800, 'back at 5/5');
  street = [dark];
  run(0.1);
  must(!out.looping.has('vehicle:113') && !engine.riders.has(lit), 'gone, the siren stops at once');
  run(3);
  must(!out.looping.has('vehicle:113'), 'a siren that is off is never heard');
  // one actor for a kind: a second fire engine with its siren on is not heard over the first
  const second = { sounds: [0, 113, 113], ways: 0, held: 0, inView: true, across: 0.9 };
  second.key = second;
  street = [lit, second];
  lit.inView = true;
  engine.riders.set(lit, { sounds: lit.sounds, ways: 0, waiting: 0, siren: 2 });
  engine.riders.set(second, { sounds: second.sounds, ways: 0, waiting: 0, siren: 1 });
  run(1);
  must(Math.abs(actorOf(113).pan - 0.2) < 1e-9, 'it keeps to the first: ' + actorOf(113).pan);
  // the first's siren goes off along the way: the actor lets it go and takes the second
  engine.riders.get(lit).siren = 0;
  engine.actorLetGo(engine.actor(113), lit);
  run(0.1);
  must(Math.abs(actorOf(113).pan - 0.72) < 1e-9, 'it takes the second: ' + actorOf(113).pan);
  // re-rolls along the way: every fourth way, an even chance
  const rollsBefore = report().rolls;
  second.ways = 4000;
  run(0.1);
  const rerolls = report().rolls - rollsBefore;
  must(rerolls > 440 && rerolls < 560, 'rolls along 4,000 ways: ' + rerolls);
  // a train: its sound dies away when it goes
  street = [];
  run(1);
  const train = { sounds: [150, 0, 0], ways: 0, held: 0, inView: true, across: 0 };
  train.key = train;
  street = [train];
  run(1);
  must(
    out.looping.has('vehicle:150') &&
      out.looping.get('vehicle:150').file === 'sfx/vehicles/train.xa',
    'the train',
  );
  must(
    engine.riders.get(train).siren === 0 && report().rolls === rollsBefore + rerolls,
    'no roll for a train',
  );
  street = [];
  run(0.1);
  must(
    actorOf(150) && actorOf(150).current === 750,
    'the train dies away: ' + JSON.stringify(actorOf(150)),
  );
  run(3);
  must(!out.looping.has('vehicle:150'), 'the train has stopped');
  // an aircraft is heard in the air, not on the ground; a ship is heard on the water
  street = [];
  run(3);
  const jet = { sounds: [132, 0, 0], ways: 0, held: 0, inView: true, across: 0, above: 0 };
  jet.key = jet;
  street = [jet];
  run(1);
  must(!out.looping.has('vehicle:132'), 'a jet heard on the ground');
  jet.above = 2560;
  run(1);
  must(
    out.looping.has('vehicle:132') &&
      out.looping.get('vehicle:132').file === 'sfx/vehicles/jetlp.xa',
    'a jet in the air',
  );
  const ship = { sounds: [153, 0, 0], ways: 0, held: 0, inView: true, across: 0 };
  ship.key = ship;
  street = [jet, ship];
  run(1);
  must(
    out.looping.has('vehicle:153') &&
      out.looping.get('vehicle:153').file === 'sfx/vehicles/ship.xa',
    'a ship',
  );
  street = [];
  run(5);
  // the subway train has no line: nothing
  const subway = { sounds: [169, 0, 0], ways: 0, held: 0, inView: true, across: 0 };
  subway.key = subway;
  street = [subway];
  run(1);
  must(!report().actors.length, 'the subway train is heard');
  // horns: a hundred cars held up for a minute
  street = [];
  run(0.1);
  const cars = [];
  for (let i = 0; i < 100; i++) {
    const car = { sounds: [0, 115 + (i % 11), 0], ways: 0, held: 1, inView: true, across: 0 };
    car.key = car;
    cars.push(car);
  }
  street = cars;
  const before = out.played.length;
  run(60);
  const honks = out.played.slice(before);
  // 100 cars x 12 waits x 1/3 x 1/3
  must(honks.length > 95 && honks.length < 175, 'honks in a minute: ' + honks.length);
  must(
    honks.every((h) => HORNS.includes(h.file) && h.volume === 1024),
    'the horns',
  );
  must(new Set(honks.map((h) => h.file)).size === 8, 'all eight horns');
  // one horn in two with the game's reverberation: EAX 1's stone corridor, mixed at 60/127
  const echoed = honks.filter((h) => h.echo);
  must(
    echoed.length > honks.length * 0.3 && echoed.length < honks.length * 0.7,
    'horns with the reverberation: ' + echoed.length + ' of ' + honks.length,
  );
  must(
    echoed.every(
      (h) =>
        h.echo.name === 'stone corridor' &&
        h.echo.decay === 2.697 &&
        Math.abs(h.echo.mix - 60 / 127) < 1e-9,
    ),
    'the reverberation: ' + JSON.stringify(echoed[0] && echoed[0].echo),
  );
  engine.event(SOUND_EVENT.ambienceVolume, 410);
  engine.event(SOUND_EVENT.zoom, 4);
  const quiet = out.played.length;
  run(30);
  must(out.played.length === quiet, 'honks at 4/5 at 40 of 100');
  engine.event(SOUND_EVENT.zoom, 5);
  run(30);
  must(out.played.length > quiet, 'no honks at 5/5 at 40 of 100');
  // under the ground no vehicle is heard
  view = SOUND_VIEW.pipes;
  street = [lit];
  engine.riders.set(lit, { sounds: lit.sounds, ways: 0, waiting: 0, siren: 1 });
  run(1);
  must(!out.looping.has('vehicle:113'), 'a siren under the ground');
  view = SOUND_VIEW.surface;
  // closing the city stops everything
  street = [lit];
  engine.riders.set(lit, { sounds: lit.sounds, ways: 0, waiting: 0, siren: 1 });
  run(1);
  must(out.looping.has('vehicle:113'), 'the siren before closing');
  engine.event(SOUND_EVENT.cityClosed);
  must(!out.looping.size && !report().riders, 'vehicles heard after the city is closed');
  const said = engine.log.map((line) => line.what);
  must(
    said.includes('vehicle') && said.includes('vehicle stop') && said.includes('honk'),
    'the log',
  );

  // the street: Farmsville on fire, the emergency vehicles out
  const town = start(farmsville);
  town.sim.disasters = true;
  town.sim.survey();
  const motion = new Motion(town.city, assets, town.editor, town.sim, { seed: 5 });
  const streetOut = voiceListOutput();
  const streetEngine = new SoundEngine(table, streetOut, mulberry(29));
  streetEngine.event(SOUND_EVENT.ambienceVolume, 1024);
  const N = town.city.N;
  const listed = () =>
    motion.cars
      .map((car) => ({ car, record: assets.vehicleInfo.get(car.type) }))
      .filter(({ record }) => record && record.sounds.some(Boolean))
      .map(({ car, record }) => ({
        key: car,
        sounds: record.sounds,
        ways: car.ways || 0,
        held: car.held || 0,
        inView: true,
        across: ((car.k % N) / N) * 2 - 1,
      }));
  streetEngine.cityMade(town.sim, () => SOUND_VIEW.surface, null, listed);
  streetEngine.event(SOUND_EVENT.zoom, 5);
  streetEngine.tick(0);
  let fires = 0;
  for (let i = 0; i < town.city.buildings.length && fires < 40; i += 7) {
    const building = town.city.buildings[i];
    if (town.sim.ignite(building.x, building.y, 0)) {
      fires++;
    }
  }
  must(fires >= 20 && town.sim.alarm, 'fires lit: ' + fires);
  let t = 0;
  let ways = 0;
  let held = 0;
  const heard = new Set();
  for (let i = 0; i < 600; i++) {
    motion.tick(0.1);
    t += 0.1;
    streetEngine.tick(t);
    for (const a of streetEngine.vehicleReport().actors) {
      heard.add(a.number);
    }
  }
  for (const car of motion.cars) {
    ways = Math.max(ways, car.ways || 0);
    held += car.held > 0 ? 1 : 0;
  }
  const street9 = streetEngine.vehicleReport();
  must(motion.rescueOn && street9.riders > 5, 'the emergency vehicles: ' + street9.riders);
  must(
    street9.rolls > street9.riders && Math.abs(street9.rolledOn / street9.rolls - 0.2) < 0.08,
    'their rolls: ' + street9.rolledOn + ' on of ' + street9.rolls,
  );
  must(
    [113, 114, 130].some((n) => heard.has(n)),
    'no siren heard: ' + [...heard],
  );
  must(ways > 4, 'the ways taken: ' + ways + ', held up now: ' + held);
  console.log(
    `9. vehicles: ${used.size} sound numbers in ${records.length} records, every one in the table but the subway train's, every file in the folder; the roll ${(rolled[0] / 1000).toFixed(1)} in 100 off; the engine by hand (a siren from 350 by 50 to 1,024 at 5/5 and 724 at 4/5, placed and following its vehicle, dying away out of the window, cut at 3/5 and when its vehicle goes, silent under the ground, one vehicle at a time, ${rerolls} rolls over 4,000 ways, a train dying away, the subway silent, ${honks.length} honks from 100 cars held a minute, none at 4/5 at 40 of 100); in Farmsville on fire ${street9.riders} emergency vehicles, ${street9.rolledOn} sirens on in ${street9.rolls} rolls, heard: ${[...heard].join(', ')}`,
  );
}
console.log('OK');
process.exit(0);
