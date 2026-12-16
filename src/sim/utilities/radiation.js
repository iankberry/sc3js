// Power plants that are run too hard, and the radiation a nuclear one leaves when it melts down.
//
// The rules are the game's own, read from its code (Apps/SIMUTIL.DLL for the plants, SIMECO.DLL for
// where the radiation is kept, SIMSPR.DLL for the signs that mark it), with the numbers of
// Apps/Sys/SYS.PAK (SC3PowerLayer.ini).  docs/systems/RADIATION-NOTES.md has the addresses and says
// which parts are a reading and which are estimates.  In short:
//  - Each month each power plant is given its share of what its grid uses: its output times what
//    the grid uses over what the grid's plants make (grids.js).  A plant given more than it makes
//    is overworked, and counts the months it has been so in a row; a month within its output sets
//    the count back to nothing.  The game lets a grid with no neighbour connected in it draw up to
//    a tenth more than its plants make, so a grid short of power works its plants beyond their
//    output.
//  - Each month, before that, a plant draws a number from 18 to 29 (MinOverworkMonths and
//    MaxOverworkMonths); if it has been overworked for more months than that, it breaks down.
//    So none breaks before 19 months, and every one has by 30.
//  - A plant that breaks down explodes and is left as rubble.  A nuclear plant melts down: it too
//    is left as rubble, and the land round its first corner becomes radioactive, every tile within
//    10 tiles of it and 9 in 10 of those from 10 to 20 tiles off.
//  - A plant older than its life (sim.js span) is left as rubble that month, quietly; one marked
//    defunct neither wears out nor breaks down.
//  - The game keeps radiation for each square of 2 x 2 tiles, as the top bit of the square's
//    pollution number, so it is saved with the city.  Nothing in the game ever clears it.
//  - No zone grows on radioactive land, and a building in use there is abandoned at once and
//    never lived in again (developer.js); no port grows there either (ports.js).  The people's
//    aura counts -100 on every tile of a building in use there (aura.js).
import { mulberry } from '../random.js';
import { between } from '../../disasters/fire.js';
import { DESTROYED, OCCUPIED } from '../rules.js';

// The game's family of the nuclear power plant.
export const NUCLEAR = 12115;

// A plant's own figures (SIMUTIL 0x100077a6 reads them, 0x1000785c writes them): the months it has
// been overworked in a row, and the mark of a plant the game has given up on, which neither breaks
// down nor wears out any more.
export const OVERWORK_KEY = 0x2351faf8;

const DEFUNCT_KEY = 0x2351fafb;

// The top bit of a square's pollution number (SIMECO 0x10008f65 sets it, 0x10008db8 reads it).
export const RADIATION_BIT = 0x80000000;

// How far a meltdown reaches, in tiles: all of it out to SURE, then 9 in 10 of the tiles out to
// REACH (SIMUTIL 0x10009295; the disaster layer, SIMDSTR 0x10007815, has the same rule).
const REACH = 20;
const SURE = 10;
const RING_ROLL = 10;

// How many of the latest explosions are kept for the city view.
const BLASTS_KEPT = 8;

// The game's settings for the plants, with its defaults where the file has none.
function readPlants(assets) {
  const tune = new Map();
  let section = '';
  for (const line of assets.ini.get('sc3powerlayer.ini') || []) {
    const head = /^\s*\[(.*)\]/.exec(line);
    if (head) {
      section = head[1];
    } else if (section === 'MiscPowerPlantTunables') {
      const pair = /^\s*([^=]+)=\s*(-?\d+)/.exec(line);
      if (pair) {
        tune.set(pair[1].trim(), +pair[2]);
      }
    }
  }
  return {
    least: tune.has('MinOverworkMonths') ? tune.get('MinOverworkMonths') : 3,
    most: tune.has('MaxOverworkMonths') ? tune.get('MaxOverworkMonths') : 15,
  };
}

// Methods of Sim (see ./sim.js).
export const radiating = {
  startPlants(seed) {
    this.plantSettings = readPlants(this.editor.assets);
    this.plantRnd = mulberry(seed >>> 0);
    // plants that have broken down since the city was opened, and squares made radioactive
    this.brokenDown = { exploded: 0, meltdowns: 0, squares: 0, wornOut: 0 };
    this.wornOut = [];
    // the latest plants to blow up, for the city view to draw: { x, y, meltdown }
    this.blasts = [];
  },

  // ----- radiation -----
  // Whether the tile is radioactive (the square of 2 x 2 tiles it is in).
  radioactive(x, y) {
    if (x < 0 || y < 0 || x >= this.N || y >= this.N) {
      return false;
    }
    return (this.city.pollutionWord(x >> 1, y >> 1) & RADIATION_BIT) !== 0;
  },
  // Makes a tile's square radioactive.  Returns whether it was not already.
  irradiateTile(x, y) {
    if (this.radioactive(x, y)) {
      return false;
    }
    const sx = x >> 1;
    const sy = y >> 1;
    this.city.setPollutionWord(sx, sy, (this.city.pollutionWord(sx, sy) | RADIATION_BIT) >>> 0);
    this.radiationMark = (this.radiationMark || 0) + 1;
    return true;
  },
  // A meltdown's radiation round tile (x, y): every tile within SURE, 9 in 10 of those out to
  // REACH, the distance rounded to the nearest whole tile.  Returns the squares made radioactive.
  irradiate(x0, y0) {
    const rnd = this.plantRnd;
    let squares = 0;
    for (let x = Math.max(0, x0 - REACH); x <= Math.min(this.N - 1, x0 + REACH); x++) {
      for (let y = Math.max(0, y0 - REACH); y <= Math.min(this.N - 1, y0 + REACH); y++) {
        const d = Math.round(Math.hypot(x - x0, y - y0));
        if (d > REACH) {
          continue;
        }
        // the game skips the tile when its draw of 0 to 9 plus half the distance comes to no more
        // than half the distance: a draw of 0
        if (d > SURE && Math.floor(rnd() * RING_ROLL) === 0) {
          continue;
        }
        if (this.irradiateTile(x, y)) {
          squares++;
        }
      }
    }
    this.brokenDown.squares += squares;
    return squares;
  },
  // The radioactive squares, as the tile of each that the game marks: [x, y] pairs.
  radiationSquares() {
    const out = [];
    const half = this.N >> 1;
    for (let sy = 0; sy < half; sy++) {
      for (let sx = 0; sx < half; sx++) {
        if (this.city.pollutionWord(sx, sy) & RADIATION_BIT) {
          out.push([sx * 2, sy * 2]);
        }
      }
    }
    return out;
  },

  // ----- the plants -----
  // The month of the city's power plants (SIMUTIL 0x10004c1f, then each plant's 0x10007afb):
  // one past the end of its life is left as rubble (wornOut); any other draws whether it breaks
  // down, then counts another month overworked or starts again.  Returns the plants that broke
  // down, [{ building, meltdown }], each left as rubble; those worn out are in this.wornOut.
  plantsMonth() {
    const out = [];
    this.wornOut = [];
    const { least, most } = this.plantSettings;
    for (const building of this.city.buildings.slice()) {
      if (!this.tuning.power.has(building.fam) || (building.st & 255) !== OCCUPIED) {
        continue;
      }
      const props = building.props;
      const defunct = !!(props && props.get(DEFUNCT_KEY));
      if (!defunct && this.pastLife(building)) {
        this.wearOut(building);
        continue;
      }
      const months = (props && props.get(OVERWORK_KEY)) || 0;
      if (!defunct && between(this.plantRnd, least, most) < months) {
        out.push(this.breakDown(building));
        continue;
      }
      // what it is given is its share of what its grid uses (grids.js)
      const next = this.overworkedPlant(building) ? Math.min(0xffff, months + 1) : 0;
      if (next !== months) {
        this.city.setProp(building, OVERWORK_KEY, next);
      }
    }
    return out;
  },
  // Whether a plant has lived beyond its life (SIMUTIL 0x10007b16: its age in months more than its
  // life).
  pastLife(building) {
    const range = this.span(building);
    const age = this.age(building);
    return !!range && age !== null && Math.floor(age * 12) > range.life;
  },
  // A plant at the end of its life is left as rubble, without an explosion, a sound or a word in
  // the news (SIMUTIL 0x1000690c: the same rubble as a breakdown leaves, 0x10006dec).
  wearOut(building) {
    this.ruin(building, DESTROYED, false);
    this.brokenDown.wornOut = (this.brokenDown.wornOut || 0) + 1;
    this.wornOut.push(building);
    return building;
  },
  // A plant breaks down: it explodes and is left as rubble (SIMUTIL 0x10006c67; wreck.js ruin), and a nuclear
  // one melts down and spreads its radiation round its first corner (0x10009295).
  breakDown(building) {
    this.ruin(building, DESTROYED, false);
    const meltdown = building.fam === NUCLEAR;
    this.blasts.push({ x: building.x, y: building.y, meltdown });
    if (this.blasts.length > BLASTS_KEPT) {
      this.blasts.shift();
    }
    if (meltdown) {
      this.brokenDown.meltdowns++;
      this.irradiate(building.x, building.y);
    } else {
      this.brokenDown.exploded++;
    }
    return { building, meltdown };
  },
};
