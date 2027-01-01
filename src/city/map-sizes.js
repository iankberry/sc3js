// The sizes a map can have, in tiles along a side (every map is square).  The game makes four.
// The larger ones are maps made beyond the game, by a copy of it changed to allow them: the same
// file with a larger size, which the original game cannot open
// (docs/formats/BIG-MAPS-NOTES.md).

// the four sizes the game's New City window offers
export const GAME_SIZES = [64, 128, 192, 256];

// the sizes beyond the game: 512 to 1,024 tiles in steps of 128
export const BIG_SIZES = [512, 640, 768, 896, 1024];

// Whether a map can be `size` tiles a side.
export const isMapSize = (size) => GAME_SIZES.includes(size) || BIG_SIZES.includes(size);

// Whether a map of `size` tiles a side is larger than any the game makes.
export const isBigMap = (size) => size > GAME_SIZES[GAME_SIZES.length - 1];
