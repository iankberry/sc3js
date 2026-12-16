// Spreads a check's work over the computer's cores, a file at a time. A check that goes through the
// game's cities one by one hands its files and the work for one file to `overFiles`, and gets back
// what the work gave for each file, in the files' order: the same answers as going through them
// one after another, in a fraction of the time.
//
// How: the check's own script is started again in several worker threads. Each runs the script from
// the top (reading the game's files as the check does) up to its call of `overFiles` or `start`,
// which in a worker never returns: there the thread takes the next file nobody has taken yet (the
// biggest first, from a counter the threads share), does the work and posts what it gave. So
// everything a check does above that call is done once in every thread and must only prepare (no
// printing, no tallies), and the work for a file must depend on nothing left by another file.
//
// How many threads: SC3K_WIDTH, which run.mjs sets to the share of the cores it gives the
// check; without it (the check run by hand) every core. With one, the work is done in the check's
// own thread and no other is started. Every thread reads the game's files for itself and keeps up
// to 0.7 GB, so there are never more threads than the computer has memory for.
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

// How many threads a check may keep busy: what it was given, or every core, but no more than one
// for each 1.5 GB of the computer's memory.
export const width = () =>
  Math.max(
    1,
    Math.min(
      Math.floor(Number(process.env.SC3K_WIDTH)) || os.availableParallelism(),
      Math.floor(os.totalmem() / (1.5 * 2 ** 30)),
    ),
  );

const size = (file) => {
  try {
    return fs.statSync(file).size;
  } catch {
    return 0;
  }
};

// In a worker thread: does the work for one file after another until none is left, then waits to
// be stopped. Never returns.
async function serve(files, perFile) {
  const { counter, order, count } = workerData.spread;
  if (files.length !== count) {
    throw new Error('a worker found ' + files.length + ' files where the check found ' + count);
  }
  const next = new Int32Array(counter);
  for (let at = Atomics.add(next, 0, 1); at < order.length; at = Atomics.add(next, 0, 1)) {
    const index = order[at];
    try {
      parentPort.postMessage({ index, result: await perFile(files[index]) });
    } catch (e) {
      parentPort.postMessage({ index, error: (e && e.stack) || String(e) });
    }
  }
  parentPort.on('message', () => {});
  return new Promise(() => {});
}

// Starts the work on `files` (paths) and gives back { results }, a function that waits for the
// work to end and gives what `perFile(file)` returned for each file, in the files' order. Between
// the two the check may do other work of its own, at the same time (with one thread, the work on
// the files is done when the results are asked for). `here` is the check's import.meta.url. What
// `perFile` returns must be plain data (numbers, strings, arrays, objects, Sets, Maps, typed
// arrays); if it throws for a file, `results` throws that.
export async function start(here, files, perFile) {
  if (!isMainThread && workerData && workerData.spread) {
    return serve(files, perFile);
  }
  const threads = Math.min(width(), files.length);
  if (threads < 2) {
    return {
      results: async () => {
        const results = [];
        for (const file of files) {
          results.push(await perFile(file));
        }
        return results;
      },
    };
  }
  const sizes = files.map(size);
  const spread = {
    counter: new SharedArrayBuffer(4),
    order: files.map((_, index) => index).sort((a, b) => sizes[b] - sizes[a]),
    count: files.length,
  };
  const results = new Array(files.length);
  const workers = [];
  const all = new Promise((resolve, reject) => {
    let left = files.length;
    for (let n = 0; n < threads; n++) {
      const worker = new Worker(new URL(here), {
        workerData: { spread },
        argv: process.argv.slice(2),
      });
      worker.on('message', ({ index, result, error }) => {
        if (error) {
          reject(new Error(error));
          return;
        }
        results[index] = result;
        if (--left === 0) {
          resolve(results);
        }
      });
      worker.on('error', reject);
      worker.on('exit', (code) => {
        if (left > 0) {
          reject(new Error('a worker thread of the check stopped early (code ' + code + ')'));
        }
      });
      workers.push(worker);
    }
  });
  // (a failure is kept for whoever asks for the results, not thrown into the air meanwhile)
  all.catch(() => {});
  return {
    results: async () => {
      try {
        return await all;
      } finally {
        await Promise.all(workers.map((worker) => worker.terminate()));
      }
    },
  };
}

// The work for each of `files`, spread over the cores: what `perFile(file)` returned for each, in
// the files' order. See `start`.
export async function overFiles(here, files, perFile) {
  return (await start(here, files, perFile)).results();
}

// Adds two tallies of one shape: numbers add up, lists follow one another, Sets and Maps and
// objects are joined (what both hold is added in turn). null or undefined gives way to the other.
function add(a, b) {
  if (a == null) {
    return b;
  }
  if (b == null) {
    return a;
  }
  if (typeof a === 'number' && typeof b === 'number') {
    return a + b;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.concat(b);
  }
  if (a instanceof Set && b instanceof Set) {
    return new Set([...a, ...b]);
  }
  if (a instanceof Map && b instanceof Map) {
    const both = new Map(a);
    for (const [key, value] of b) {
      both.set(key, add(both.get(key), value));
    }
    return both;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const both = { ...a };
    for (const [key, value] of Object.entries(b)) {
      both[key] = add(both[key], value);
    }
    return both;
  }
  throw new Error('cannot add up ' + typeof a + ' and ' + typeof b);
}

// The tallies of all the files as one, added up in the files' order (so a list reads as if the
// files had been gone through one after another). For anything that is not a sum (a greatest
// value, say) go through the list yourself.
export function sum(tallies) {
  return tallies.reduce(add, undefined);
}
