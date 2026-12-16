// What many checks share: finding the game's city files, stopping at a broken rule, and printing
// "ok" or "FAIL" for each thing a check tests while it counts the failures.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Every file under `folder` whose name matches `pattern`, in the order the folders list them,
// each folder's own files and sub-folders as they come (no sorting).
export function cityFiles(folder, pattern = /\.(sc3|st3|sct|snr)$/i) {
  const found = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) {
        walk(p);
      } else if (pattern.test(p)) {
        found.push(p);
      }
    }
  };
  walk(folder);
  return found;
}

// Stops the check with `what` as its error unless `ok`.
export const must = (ok, what) => {
  if (!ok) {
    throw new Error(what);
  }
};

// A check's line for one thing it tests: `check(ok, what, got)` prints it, and calls `failed`
// when `ok` is false (the check keeps its own count and exits by it). `got` is printed only for
// a failure. The three ways the checks print it:
//   'columns'  "ok   what " / "FAIL what <got as JSON>", by console.log's spaces
//   'json'     "ok   what" / "FAIL what <got as JSON>"; nothing after `what` when `got` is undefined
//   'plain'    the same with `got` as it is
export function checker(style, failed) {
  return (ok, what, got) => {
    if (!ok) {
      failed();
    }
    if (style === 'columns') {
      console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
    } else {
      const shown = style === 'json' ? JSON.stringify(got) : got;
      console.log((ok ? 'ok   ' : 'FAIL ') + what + (ok || got === undefined ? '' : ' ' + shown));
    }
  };
}

// The game's installer, for the checks and tests that read the game out of it: the file named by
// SC3K_INSTALLER, or the first setup_simcity_3000*.exe in local/ at the top of the repository or
// in ~/Downloads; null when there is none.  It is never in the repository.
export function findInstaller() {
  if (process.env.SC3K_INSTALLER) {
    return process.env.SC3K_INSTALLER;
  }
  const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
  for (const dir of [path.join(repo, 'local'), path.join(os.homedir(), 'Downloads')]) {
    try {
      const name = fs.readdirSync(dir).find((n) => /^setup_simcity_3000.*\.exe$/i.test(n));
      if (name) {
        return path.join(dir, name);
      }
    } catch {
      // no such folder
    }
  }
  return null;
}

// A file on disk as an installer's part (formats/inno-setup.js): { name, size, read(offset,
// length) }.
export function filePart(file) {
  const fd = fs.openSync(file, 'r');
  const size = fs.fstatSync(fd).size;
  return {
    name: path.basename(file),
    size,
    read: async (offset, length) => {
      const n = Math.max(0, Math.min(length, size - offset));
      const bytes = Buffer.alloc(n);
      fs.readSync(fd, bytes, 0, n, offset);
      return new Uint8Array(bytes.buffer, bytes.byteOffset, n);
    },
  };
}
