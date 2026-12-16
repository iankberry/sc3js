// The sounds of the four tools that hold a sound while they work: Raise and Lower Terrain and
// Place Water (SIMDIRT.DLL) and Plant Trees (SIMGEOM.DLL).  Each works at every move of the mouse
// with the button held and once more where the button comes up (game/frame/tools.js, REPEATS), and
// each sends the sound engine its own events as it does (docs/sound/SOUND-NOTES.md, "The held
// tool sounds"):
//
// - Raise and Lower Terrain, AUDIO.INI [Fading] 18 "UiTerrainRaise" and 19 "UiTerrainLower": a
//   step that works plays the sound (its opening if it was quiet) and puts its loop at its full
//   volume at once (events 1, 6 and 5: 0x10001cec, 0x1000248f); a step that is refused sends the
//   loop down to silence (event 5 with 0).  As the button comes up the sound plays once more if
//   the tool works there, or the error sound 30 or the no-money sound 32 if not, and the loop is
//   sent down to silence either way (0x10001a5d, 0x10002200).  Their loop never sinks by itself.
// - Place Water, 20 "UiLayWater": every step that works plays it (0x10003220, the same routine for
//   the move and the button coming up); a refusal makes no sound at all.
// - Plant Trees, 17 "UiLayTrees": every step of the move that works plays it (0x1000b598); as the
//   button comes up it plays if trees were planted there, and a refusal gives the error or the
//   no-money sound (0x1000b47d).
// The sounds of Place Water and Plant Trees are marked "autofade" in the table: where the loop is
// going sinks by itself a step each tick, so it dies away soon after the steps stop.
//
// Level Terrain is not here: it works once, where the button comes up, with the one-shot sound 15.

import { SOUND_EVENT } from './engine.js';
import { SOUND } from './one-shots.js';

// The held sound of each tool, by the tool's name on the pages.
export const HELD_TOOL_SOUND = {
  raise: SOUND.terrainRaise,
  lower: SOUND.terrainLower,
  water: SOUND.layWater,
  trees: SOUND.layTrees,
};

// The full volume, in 1024ths, as the tools hand it to the engine (0x400).
const HELD_FULL = 1024;

// The sound events a step of a tool in HELD_TOOL_SOUND sends, as [event, a, b] for the sound
// engine.  `phase` is 'step' (a move with the button held) or 'end' (the button coming up);
// `outcome` is 'done' (the tool works there), 'idle' (it works but nothing was planted: Plant
// Trees as the button comes up), 'refused' or 'broke' (no money).
export function toolSoundEvents(tool, phase, outcome) {
  const number = HELD_TOOL_SOUND[tool];
  if (!number) {
    return [];
  }
  const works = outcome === 'done' || outcome === 'idle';
  const refusal = outcome === 'broke' ? SOUND.noMoney : SOUND.error;
  const play = (what) => [SOUND_EVENT.play, what, 0];
  if (tool === 'raise' || tool === 'lower') {
    const quiet = [SOUND_EVENT.fadeTo, number, 0];
    if (phase === 'step') {
      return works
        ? [
            play(number),
            [SOUND_EVENT.fadeAt, number, HELD_FULL],
            [SOUND_EVENT.fadeTo, number, HELD_FULL],
          ]
        : [quiet];
    }
    return [works ? play(number) : play(refusal), quiet];
  }
  if (tool === 'water') {
    return works ? [play(number)] : [];
  }
  if (phase === 'step') {
    return works ? [play(number)] : [];
  }
  return outcome === 'done' ? [play(number)] : works ? [] : [play(refusal)];
}

// How a step of a tool came out, for toolSoundEvents: `preview` is what the tool showed (its
// `why` and `cost`), `done` what its commit gave, `afford(cost)` whether the city can pay.
export function toolOutcome(preview, done, afford) {
  if (preview && preview.why) {
    return preview.cost > 0 && !afford(preview.cost) ? 'broke' : 'refused';
  }
  return done && done.changed ? 'done' : 'idle';
}
