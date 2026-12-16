// The game read out of its installer instead of an installed folder: GOG's setup_….exe (with its
// .bin files, if it came with any), for those who cannot run it, a Mac's owners above all.  Nothing
// is run: the installer's own records say where each file is in it, and formats/inno-setup.js
// unpacks the files the pages read (app/game-files.js), in memory.  Each page's start screen offers
// it beside the folder (game/files/folder.js, ui/folder.js).
import { readInstaller, unpackInstaller } from '../formats/inno-setup.js';
import { readByPages } from './game-files.js';

// Whether the browser has a window for picking files that hands over handles to keep (Chrome,
// Edge), as it has for folders.
export const picksFileHandles = () => typeof window.showOpenFilePicker === 'function';

// Which of a list of chosen files is the installer (its .exe): the parts come after it, in their
// order (setup_…-1.bin, setup_…-2.bin, …).  Returns them as { name, size, read(offset, length) },
// or null when no .exe was chosen.
export function installerParts(files) {
  const exe = files.find((file) => /\.exe$/i.test(file.name));
  if (!exe) {
    return null;
  }
  const number = (file) => parseInt((/-(\d+)\.bin$/i.exec(file.name) || [])[1], 10) || 0;
  const bins = files
    .filter((file) => /\.bin$/i.test(file.name))
    .sort((a, b) => number(a) - number(b));
  return [exe, ...bins].map((file) => ({
    name: file.name,
    size: file.size,
    read: async (offset, length) =>
      new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
  }));
}

// Reads the game's files out of an installer's chosen files.  `tell` is given a line of progress.
// Returns the files as the pages take a folder's, { path, read(), file }, each path under a folder
// named after the installer; or throws with a reason a player can read.
export async function installerEntries(files, tell) {
  const parts = installerParts(files);
  if (!parts) {
    throw new Error('Choose the installer’s .exe file (and its .bin files, if it has any).');
  }
  tell('Opening the installer ' + parts[0].name);
  const setup = await readInstaller(parts);
  const folder = parts[0].name.replace(/\.exe$/i, '');
  const entries = [];
  const megabytes = (n) => Math.round(n / 1e6);
  await unpackInstaller(
    setup,
    (path) => readByPages(folder + '/' + path),
    (path, bytes) => {
      entries.push({
        path: folder + '/' + path,
        read: async () =>
          bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
            ? bytes.buffer
            : bytes.slice().buffer,
        // the copy kept in the browser stores a Blob (app/folder-store.js), made only if asked for
        get file() {
          return new Blob([bytes]);
        },
      });
    },
    (done, of) =>
      tell('Unpacking the installer: ' + megabytes(done) + ' of ' + megabytes(of) + ' MB'),
  );
  return entries;
}
