// The sound of something a disaster blows up (event 200 at a tile): AUDIO.DLL 0x1000b48b, sent by
// the tornado as it wrecks what stands on a tile (SIMDSTR.DLL 0x10013c67) and by two others not
// built yet (0x10011e52, 0x1001b247).  docs/sound/SOUND-NOTES.md has the reading.
//
// No browser needed: the answer is a sound number, a volume and a place to the left or right.
import { ownSoundOf } from './buildings.js';

// The explosions by size (the table at 0x1002050c, 12 a size, drawn from at random): small,
// medium and big.
const BLASTS = [
  [103, 104, 105, 106, 107, 108],
  [109, 110, 111, 112],
  [134, 135],
];

// The power plants, by their own sound number (the bridge's 0x94; the plants' records carry
// these): coal, gas and oil get one of the two big blasts, nuclear, microwave and fusion the
// nuclear one (76).
const PLANT_BLAST = new Map([
  // coal
  [0x118, 'big'],
  // fusion
  [0x119, 'nuclear'],
  // gas
  [0x11a, 'big'],
  // no building of the game's carries this one
  [0x11b, 'big'],
  // microwave
  [0x11c, 'nuclear'],
  // nuclear
  [0x11d, 'nuclear'],
  // oil
  [0x11e, 'big'],
]);
const NUCLEAR_BLAST = 76;

// How tall a building is (the bridge's 0x88: occupant 0xe8, its storeys times 256): over 513 is a
// medium blast, over 2500 a big one.
const MEDIUM_OVER = 513;
const BIG_OVER = 2500;

// It is 300 quieter when the tile is off the screen.
const OFF_SCREEN = 300;

// The game keeps four voices for these and puts the small and medium ones at four places round the
// listener, (100, 0, 100), (100, 0, -100), (-100, 0, -100), (-100, 0, 100), in turn: two to the
// right, two to the left.  How far to one side that sounds is an estimate.
const BLAST_SIDE = 0.6;
export const BLAST_VOICES = 4;

// What blows up at tile x, y: { number, volume, pan } or null when nothing is heard.  `building`
// is what stood there (null for a road or other piece), `ambience` the ambience volume (0 to
// 1024), `onScreen` whether the tile is in view, `surface` whether the view is the surface,
// `slot` the voice it takes (0 to 3) and `random(n)` a whole number from 0 to n - 1.
export function blastSound({ assets, building, ambience, onScreen, surface, slot, random }) {
  if (!surface) {
    return null;
  }
  const volume = Math.max(0, ambience - (onScreen ? 0 : OFF_SCREEN));
  const plant = building ? PLANT_BLAST.get(ownSoundOf(assets, building)) : undefined;
  if (plant === 'nuclear') {
    return { number: NUCLEAR_BLAST, volume, pan: 0 };
  }
  if (plant === 'big') {
    return { number: random(2) ? BLASTS[2][0] : BLASTS[2][1], volume, pan: 0 };
  }
  const tall = building ? storeysOf(assets, building) * 256 : 256;
  const size = tall > BIG_OVER ? 2 : tall > MEDIUM_OVER ? 1 : 0;
  const list = BLASTS[size];
  // the table holds each size's sounds over and over to 12; the draw is from 12
  const number = list[random(12) % list.length];
  // the big ones play in the middle; the others go round the four places
  const pan = size === 2 ? 0 : slot < 2 ? BLAST_SIDE : -BLAST_SIDE;
  return { number, volume, pan };
}

// A building's storeys: the middle number of its property 0x66.
function storeysOf(assets, building) {
  const record = assets.occupant(0x57e, building.id);
  const size = record && record.get(0x66);
  return (size && size[1]) || 1;
}
