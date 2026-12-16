// Runs the Node checks and the browser tests side by side, keeping as many cores busy as the
// computer has, slowest first, and says which passed. With --changed it runs only what the files
// changed since main can reach.
//
// usage: node run.mjs [checks | tests | all] [name ...] [options]
//
//   checks | tests | all     what to run (default all); a name picks one check or test and may
// leave
//                            out the "check" in front: sim, checksim, money
//   --changed [base]         only what the files changed since base can reach (default origin/main,
//                            or main): committed, staged, unstaged and new files all count
//   --jobs N, -j N           how many cores to keep busy (default: SC3K_JOBS if set, else every
//                            core the computer has)
//   --quiet, -q              print a line for each one that passes and the whole output only of
//                            those that fail
//   --list                   say what would run, on how many cores, and why, and stop
//   --release                the run before a release: sets SC3K_FULL=1, so checkscenarios plays
//                            every scenario to its end (about six game years) instead of two years;
//                            its times are kept apart, in tests/out/run-times-release.json
//
// Which checks a change reaches: each check is followed through its imports (the plain
// `import ... from './x.js'` that build.py allows) and runs when it, or any module it pulls in, was
// changed. The browser tests all load a built page (the viewer, or the game page for the tests
// named game-*), so any change to src, build.py, serve.py or game-files.json runs every one of
// them; otherwise a test runs when it, or a module it imports (tests/page.mjs), changed. A change
// to this file or to package.json runs everything.
//
// The pages are built (python3 build.py) before any browser test runs, and serve.py started
// if nothing answers on its port. Every output is kept in tests/out/logs/<name>.txt, and how
// long each took in tests/out/run-times.json, which the next run uses to start the slowest
// first.
//
// Most checks and tests keep one core busy. A check that goes through the game's cities with
// checks/spread.mjs can use several: it is given as many as it takes to end with the rest (see
// `share`), so that on a computer with many cores the run is not as long as its longest check.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(REPO, 'tests', 'out');
const LOGS = path.join(OUT, 'logs');
// A release run (--release) keeps its times apart, as its checkscenarios runs three times as long.
const timesFile = () =>
  path.join(OUT, process.env.SC3K_FULL === '1' ? 'run-times-release.json' : 'run-times.json');
const URL_ROOT = 'http://127.0.0.1:8765/';

// How long each takes in a full run on a 12-core machine, in seconds on one core (a
// check that spread over several cores counts each of them): the order of the first run, before
// run-times.json has anything better. One not named here is taken for 15 s.
const FIRST_GUESS = {
  checkscenarios: 607, // two game years
  checkgrading: 646,
  checkpower: 583,
  checkhighways: 416,
  checkbridges: 251,
  checksim: 225,
  checktunnels: 160,
  checkplaythrough: 136,
  checkyearend: 110,
  crews: 108,
  checktraffic: 91,
  storms: 87,
  checkmotion: 84,
  'game-library': 78,
  checkvalue: 75,
  checkpopulation: 65,
  'every-view': 63,
  checkwater: 61,
  engines: 56,
  checkinventions: 50,
  checkwaterpollution: 49,
  checksound: 48,
  'game-screen': 44,
  checkedit: 42,
};

// A release run's scenarios play to their ends.
const FULL_GUESS = { checkscenarios: 1000 };

// ----- what there is -----

// Every check and every browser test, as { kind, name, file, spreads }: `name` is the file's name
// without its ending, `spreads` whether it can keep several cores busy (a check that goes through
// its files with checks/spread.mjs).
function everything() {
  const found = (folder, kind, wanted) =>
    fs
      .readdirSync(path.join(REPO, folder))
      .filter(wanted)
      .map((file) => ({ kind, name: file.slice(0, -4), file: path.join(REPO, folder, file) }));
  const jobs = [
    ...found('checks', 'check', (file) => /^check.+\.mjs$/.test(file)),
    ...found(
      'tests',
      'test',
      (file) => file.endsWith('.mjs') && !['run-all.mjs', 'page.mjs'].includes(file),
    ),
  ];
  for (const job of jobs) {
    job.spreads = job.kind === 'check' && closure(job.file).has(SPREAD);
  }
  return jobs.sort((a, b) => a.name.localeCompare(b.name));
}

const SPREAD = path.join(REPO, 'checks', 'spread.mjs');
const IMPORT = /^\s*import\s+(?:[^'"]*?\sfrom\s+)?['"](\.{1,2}\/[^'"]+)['"]/gm;
const reached = new Map();

// Every file a module pulls in through its relative imports, itself included.
function closure(file) {
  if (reached.has(file)) {
    return reached.get(file);
  }
  const files = new Set([file]);
  reached.set(file, files);
  if (!fs.existsSync(file)) {
    return files;
  }
  for (const match of fs.readFileSync(file, 'utf8').matchAll(IMPORT)) {
    for (const f of closure(path.resolve(path.dirname(file), match[1]))) {
      files.add(f);
    }
  }
  return files;
}

// ----- what changed -----

const git = (...args) =>
  execFileSync('git', args, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

// The files changed since `base` (committed on this branch, staged, unstaged or new), as absolute
// paths.
function changedFiles(base) {
  let from = base;
  if (!from) {
    from = ['origin/main', 'main'].find((ref) => {
      try {
        git('rev-parse', '--verify', '--quiet', ref);
        return true;
      } catch {
        return false;
      }
    });
  }
  if (!from) {
    throw new Error('no origin/main or main to compare with: give one, as --changed <ref>');
  }
  const mergeBase = git('merge-base', from, 'HEAD').trim();
  const names = [
    ...git('diff', '--name-only', mergeBase).split('\n'),
    ...git('ls-files', '--others', '--exclude-standard').split('\n'),
  ].filter(Boolean);
  return { from, files: [...new Set(names)].map((name) => path.join(REPO, name)) };
}

// What the changed files reach: [{ job, why }] where `why` names the first changed file that
// reaches it.
function reachedBy(changed, jobs) {
  const inRepo = (file) => path.relative(REPO, file);
  const everyRun = changed.find((file) => ['run.mjs', 'package.json'].includes(inRepo(file)));
  const pageInput = changed.find(
    (file) =>
      inRepo(file).startsWith('src' + path.sep) ||
      ['build.py', 'serve.py', 'game-files.json'].includes(inRepo(file)),
  );
  const picked = [];
  for (const job of jobs) {
    let why = everyRun;
    if (!why && job.kind === 'check') {
      const files = closure(job.file);
      why = changed.find((file) => files.has(file));
    }
    if (!why && job.kind === 'test') {
      const files = closure(job.file);
      why = pageInput || changed.find((file) => files.has(file));
    }
    if (why) {
      picked.push({ job, why: path.relative(REPO, why) });
    }
  }
  return picked;
}

// ----- running -----

const answers = async () => {
  try {
    return (await fetch(URL_ROOT)).ok;
  } catch {
    return false;
  }
};

// Starts serve.py unless something already answers; gives back the process to stop, or null.
async function startServer() {
  if (await answers()) {
    return null;
  }
  const server = spawn('python3', ['serve.py'], { cwd: REPO, stdio: 'ignore' });
  for (let tries = 0; tries < 50 && !(await answers()); tries++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return server;
}

// Runs one check or test to its end, on `cores` cores if it can spread its work, and gives back
// its output, exit code and seconds.
const runOne = (job, cores) =>
  new Promise((resolve) => {
    const start = performance.now();
    const env = job.spreads ? { ...process.env, SC3K_WIDTH: String(cores) } : process.env;
    const child = spawn(process.execPath, [job.file], { cwd: REPO, env });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (chunk) => (output += chunk));
    }
    child.on('close', (code) =>
      resolve({ output, code, seconds: (performance.now() - start) / 1000 }),
    );
  });

// The checks and tests that print a report to read rather than pass or fail: they count as passed
// if they run to the end (checkjoins and checkrules list how often the game's own pieces disagree
// with ours, which is never nought).
const REPORTS = new Set(['checkjoins', 'checkrules', 'drag-redraw', 'every-tool', 'every-view']);

// Whether a run failed. A check fails by its exit code. Most browser tests end with "all passed"
// or "<n> FAILED" and list the page's console errors; the reports above count as passed if they ran
// to the end without such errors.
function failed(job, { output, code }) {
  if (code !== 0) {
    return true;
  }
  if (job.kind === 'test') {
    return (
      /^FAIL/m.test(output) ||
      /\d+ FAILED/.test(output) ||
      /(^|console )errors \[.+\]/m.test(output)
    );
  }
  return false;
}

// How long a job is expected to take on `cores` cores, where `work` is its seconds on one: each
// further thread of a check that spreads reads the game's files for itself first, about 5 s.
const expected = (work, cores) => (work + 5 * (cores - 1)) / cores;

// The order jobs start in: the slowest first.
const slowestFirst = (jobs, work, given) =>
  [...jobs].sort((a, b) => expected(work(b), given.get(b)) - expected(work(a), given.get(a)));

// How long a run would take with these shares of the cores, by the rule `runAll` starts jobs by.
function lengthOf(jobs, cores, work, given) {
  const queue = slowestFirst(jobs, work, given);
  const running = [];
  let free = cores;
  let now = 0;
  for (;;) {
    while (queue.length && given.get(queue[0]) <= free) {
      const job = queue.shift();
      free -= given.get(job);
      running.push({ ends: now + expected(work(job), given.get(job)), cores: given.get(job) });
    }
    if (!running.length) {
      return now;
    }
    running.sort((a, b) => a.ends - b.ends);
    const first = running.shift();
    now = first.ends;
    free += first.cores;
  }
}

// How many cores each job is given, as a Map: one, except for a check that can spread its work. The
// run cannot end before its longest one-core job does, nor before all the work is done on all the
// cores. A check that spreads gets as many cores as it takes to end at three quarters of that: a
// check given one core too few makes the whole run as long as itself, while one that ends early
// only frees its cores for the other jobs sooner. Where that works out badly (a few wide checks
// that do not fit side by side and so wait for one another, on a computer with few cores), other
// aims than three quarters are tried and the one that gives the shortest run is taken.
// `work(job)` says how many seconds a job takes on one core: the seconds it took last time
// multiplied by the cores it had, in a run as busy as this one will be (a core shared with eleven
// other jobs does less than a core alone, so the time on the clock is the measure, not the
// processor's).
function share(jobs, cores, work) {
  const total = jobs.reduce((sum, job) => sum + work(job), 0);
  const longestOnOne = Math.max(0, ...jobs.filter((job) => !job.spreads).map(work));
  const end = Math.max(total / cores, longestOnOne, 1);
  let best = null;
  for (const aim of [0.75, 1, 1.25, 1.5, 2, 0.5, 0.375, 0.25]) {
    const given = new Map(
      jobs.map((job) => [
        job,
        job.spreads ? Math.min(cores, Math.max(1, Math.ceil(work(job) / (aim * end)))) : 1,
      ]),
    );
    const length = lengthOf(jobs, cores, work, given);
    // (an aim further down the list must be clearly better to be taken)
    if (!best || length < 0.95 * best.length) {
      best = { given, length };
    }
  }
  return best.given;
}

// The last run's times: { name: seconds on one core }, the first guess where there is none.
function lastTimes() {
  let times = {};
  try {
    times = JSON.parse(fs.readFileSync(timesFile(), 'utf8'));
  } catch {
    // no times yet: the first guess will do
  }
  const guess = process.env.SC3K_FULL === '1' ? { ...FIRST_GUESS, ...FULL_GUESS } : FIRST_GUESS;
  return { times, work: (job) => times[job.name] ?? guess[job.name] ?? 15 };
}

// Runs the jobs, keeping up to `width` cores busy, the slowest (by the last run's times) first,
// printing each one's output whole as it ends. Gives back [{ job, failed, seconds, cores }].
async function runAll(jobs, width, quiet) {
  const { times, work } = lastTimes();
  const given = share(jobs, width, work);
  const queue = slowestFirst(jobs, work, given);
  fs.mkdirSync(LOGS, { recursive: true });
  const results = [];
  let free = width;
  await new Promise((resolve) => {
    // Starts the next in line while there are cores for it. One that wants more cores than are
    // free waits for them, and those behind it wait too: a wide check is never left for last.
    const fill = () => {
      while (queue.length && given.get(queue[0]) <= free) {
        const job = queue.shift();
        const cores = given.get(job);
        free -= cores;
        runOne(job, cores).then((run) => {
          const bad = failed(job, run);
          fs.writeFileSync(path.join(LOGS, job.name + '.txt'), run.output);
          const head =
            `===== ${job.name} ${bad ? 'FAILED' : 'passed'} in ${run.seconds.toFixed(1)} s` +
            (cores > 1 ? ` on ${cores} cores` : '');
          if (quiet && !bad) {
            console.log(head);
          } else {
            console.log('\n' + head + ' =====\n' + run.output.trimEnd());
          }
          if (!bad) {
            // a failed run may stop early: its time would put it at the back next time
            times[job.name] = Math.round(run.seconds * cores * 10) / 10;
          }
          results.push({ job, failed: bad, seconds: run.seconds, cores });
          free += cores;
          fill();
        });
      }
      if (!queue.length && free === width) {
        resolve();
      }
    };
    fill();
  });
  fs.writeFileSync(timesFile(), JSON.stringify(times, null, 1) + '\n');
  return results;
}

// ----- the command line -----

async function main() {
  const args = process.argv.slice(2);
  let what = 'all';
  let base = null;
  let changedOnly = false;
  let width = Math.max(1, Math.floor(Number(process.env.SC3K_JOBS)) || os.availableParallelism());
  let quiet = false;
  let listOnly = false;
  const names = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (['checks', 'tests', 'all'].includes(arg)) {
      what = arg;
    } else if (arg === '--changed') {
      changedOnly = true;
      if (
        args[i + 1] &&
        !args[i + 1].startsWith('-') &&
        !['checks', 'tests', 'all'].includes(args[i + 1])
      ) {
        base = args[++i];
      }
    } else if (arg === '--jobs' || arg === '-j') {
      width = Math.max(1, Number(args[++i]) || 1);
    } else if (arg === '--quiet' || arg === '-q') {
      quiet = true;
    } else if (arg === '--list') {
      listOnly = true;
    } else if (arg === '--release') {
      process.env.SC3K_FULL = '1';
    } else if (arg.startsWith('-')) {
      throw new Error('unknown option ' + arg + ' (see the top of run.mjs)');
    } else {
      names.push(arg);
    }
  }

  let jobs = everything().filter(
    (job) => what === 'all' || (what === 'checks') === (job.kind === 'check'),
  );
  if (names.length) {
    const unknown = names.filter(
      (name) => !jobs.some((job) => job.name === name || job.name === 'check' + name),
    );
    if (unknown.length) {
      throw new Error('no check or test called ' + unknown.join(', '));
    }
    jobs = jobs.filter((job) =>
      names.some((name) => job.name === name || job.name === 'check' + name),
    );
  }

  const why = new Map();
  if (changedOnly) {
    const { from, files } = changedFiles(base);
    const picked = reachedBy(files, jobs);
    console.log(
      files.length +
        ' files changed since ' +
        from +
        '; ' +
        picked.length +
        ' of ' +
        jobs.length +
        ' reached',
    );
    for (const { job, why: file } of picked) {
      why.set(job, file);
    }
    jobs = picked.map(({ job }) => job);
  }
  if (listOnly || changedOnly) {
    const given = share(jobs, width, lastTimes().work);
    for (const job of jobs) {
      console.log(
        '  ' +
          job.kind.padEnd(6) +
          job.name.padEnd(18) +
          (given.get(job) > 1 ? '(on ' + given.get(job) + ' cores) ' : '') +
          (why.get(job) || ''),
      );
    }
  }
  if (listOnly || !jobs.length) {
    return;
  }

  const start = performance.now();
  let server = null;
  if (jobs.some((job) => job.kind === 'test')) {
    execFileSync('python3', ['build.py'], { cwd: REPO, stdio: 'inherit' });
    server = await startServer();
  }
  let results;
  try {
    results = await runAll(jobs, width, quiet);
  } finally {
    if (server) {
      server.kill();
    }
  }
  const bad = results.filter((result) => result.failed);
  console.log('\n' + '-'.repeat(40));
  for (const result of [...results].sort((a, b) => b.seconds - a.seconds)) {
    console.log(
      (result.failed ? 'FAILED ' : 'passed ') +
        result.job.name.padEnd(18) +
        result.seconds.toFixed(1).padStart(7) +
        ' s' +
        (result.cores > 1 ? '   (on ' + result.cores + ' cores)' : '') +
        (REPORTS.has(result.job.name) ? '   (a report: read it in tests/out/logs)' : ''),
    );
  }
  console.log(
    results.length -
      bad.length +
      ' of ' +
      results.length +
      ' passed in ' +
      ((performance.now() - start) / 1000).toFixed(0) +
      ' s, keeping up to ' +
      width +
      (width > 1 ? ' cores busy' : ' core busy'),
  );
  if (bad.length) {
    console.log('failed: ' + bad.map((result) => result.job.name).join(', '));
    process.exitCode = 1;
  }
}

await main();
