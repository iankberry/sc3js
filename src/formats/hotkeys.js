// The game's keyboard shortcuts: Apps/Res/Hotkeys/<language>.IXF, text, a line a shortcut:
//
//   ctrl alt shift key = 583838163 command 0 0
//
// Three flags (1 where the key is held with it), a Windows key number (65 to 90 the letters, 49
// to 53 the digits, 97 to 101 the number pad's, 112 to 123 F1 to F12 ...), then a command
// number from 1 to 115 that the city view turns into what a toolbar button sends or into a move
// of the view (game/keys.js has the list, read from SIMSPR.DLL 0x10049a80).  Which flag is which
// follows from the commands: 1 0 0 S saves, 0 1 0 F4 leaves the game.  The file's first entry is
// the city view's list; the second, a shorter one, is not used here.  A plain ES module: it runs
// in a browser and in Node.

// The number each of the file's entries carries as its kind, and the city view's as its group.
export const HOTKEY_ENTRY = 0xa2e3d56d;

export const HOTKEY_CITY_VIEW = 1;

// Reads one entry's text into [{ ctrl, alt, shift, key, command }].
export function parseHotkeys(text) {
  const keys = [];
  for (const line of text.split(/\r?\n/)) {
    const found = /^\s*([01])\s+([01])\s+([01])\s+(\d+)\s*=\s*\d+\s+(\d+)/.exec(line);
    if (found) {
      keys.push({
        ctrl: found[1] === '1',
        alt: found[2] === '1',
        shift: found[3] === '1',
        key: +found[4],
        command: +found[5],
      });
    }
  }
  return keys;
}
