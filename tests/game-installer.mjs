// The game page given the game's installer in place of its folder (app/installer.js), as it is
// when opened from a file and not served next to the game, in both the ways browsers allow
// (tests/folder.mjs says how each is stood in for):
//
//  1. The files only.  The installer's .exe put into the start screen's second file input opens
//     the starter town, its interface drawn from the installer's own pictures; a reload asks
//     again; with the box ticked a copy is kept and a reload opens from it, and our settings
//     window says the game is read from the installer.
//  2. A handle to the installer.  The browser's file window is stood in for by the installer
//     copied into the page's private file system; the handle is remembered and a reload opens the
//     installer by itself.
//  3. A file that is not an installer is refused with the reason.
//  4. The viewer takes the installer as well.
//
// The installer is not in the repository: it is the one named by SC3K_INSTALLER, or the first
// setup_simcity_3000*.exe in local/ or in ~/Downloads.  With none the test says so and passes.
//
// usage: python3 serve.py, then node tests/game-installer.mjs [page]
import { chromium } from './page.mjs';
import { findInstaller } from '../checks/kit.mjs';
import path from 'node:path';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const ROOT = 'http://localhost:8765/';

const INSTALLER = findInstaller();
if (!INSTALLER) {
  console.log('skipped: no installer (set SC3K_INSTALLER to the GOG setup_….exe)');
  process.exit(0);
}
const NAME = path.basename(INSTALLER);

let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const b = await chromium.launch();
const errs = [];

// A page in a browser of its own that is not handed the lists of served files.  `before` runs in
// the page ahead of the page's own script, on every load.
async function visitor(before) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('console', (m) => {
    // the lists of served files are refused on purpose
    if (m.type() === 'error' && !/404/.test(m.text())) {
      errs.push(m.text());
    }
  });
  p.on('pageerror', (e) => errs.push(String(e)));
  await ctx.route('**/*-files.json', (route) => route.fulfill({ status: 404, body: '' }));
  await p.addInitScript(before);
  await p.goto(ROOT + page_ + '?still&invented&city=Farmsville');
  return { ctx, p };
}

// What the page shows.
const seen = (p) =>
  p.evaluate(() => {
    const shown = (id) => {
      const el = document.getElementById(id);
      return !el.hidden && getComputedStyle(el).display !== 'none';
    };
    const s = window.sc3k;
    return {
      start: shown('start'),
      note: shown('start') ? document.getElementById('startnote').textContent.trim() : null,
      reopen: shown('start') && shown('reopen'),
      installer: shown('start') && shown('chooseinstaller'),
      keeprow: shown('start') && shown('keeprow'),
      city: s.city ? s.name : null,
      cities: s.cities.length,
      folder: s.folder,
      desk: !!(window.sc3kui && window.sc3kui.desk),
    };
  });

// Waits until a city is open and the screens are away, or until the start screen is up.
async function settled(p, kind) {
  try {
    await p.waitForFunction(
      (want) => {
        const s = window.sc3k;
        const start = getComputedStyle(document.getElementById('start')).display !== 'none';
        const loading = getComputedStyle(document.getElementById('loading')).display !== 'none';
        if (loading || !s) {
          return false;
        }
        return want === 'start' ? start : !start && s.scene && s.sim && s.folder;
      },
      kind,
      { timeout: 300000 },
    );
  } catch (error) {
    console.log(
      'FAIL waited for',
      kind,
      JSON.stringify(await seen(p)),
      await p.evaluate(() => document.getElementById('loadmsg').textContent),
      JSON.stringify(errs),
    );
    throw error;
  }
}

// ----- 1. the files only -----
{
  const { ctx, p } = await visitor(() => {
    window.showDirectoryPicker = undefined;
    window.showOpenFilePicker = undefined;
  });
  await settled(p, 'start');
  let v = await seen(p);
  check(
    v.start && v.installer && v.keeprow,
    'the start screen offers the installer beside the folder',
    v,
  );
  const began = Date.now();
  // what the loading screen said, to see that it counts the megabytes
  await p.evaluate(() => {
    window.said = [];
    new MutationObserver(() =>
      window.said.push(document.getElementById('loadmsg').textContent),
    ).observe(document.getElementById('loadmsg'), {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  await p.setInputFiles('#installer', INSTALLER);
  await settled(p, 'city');
  const seconds = Math.round((Date.now() - began) / 1000);
  v = await seen(p);
  check(
    v.city === 'Farmsville' &&
      v.cities >= 10 &&
      v.desk &&
      v.folder.name === NAME &&
      v.folder.kept === null,
    'the installer opens Farmsville, its windows drawn from the installer’s pictures, and keeps nothing',
    v,
  );
  const said = await p.evaluate(() => window.said);
  check(
    said.some((line) => /^Unpacking the installer: \d+ of \d+ MB$/.test(line)),
    'the loading screen counts the megabytes unpacked',
    said.slice(0, 5),
  );
  console.log('     read out of the installer in', seconds, 's');
  const query = await p.evaluate(() => {
    const building = window.sc3k.city.buildings[0];
    window.openQuery(building.x, building.y);
    const desk = window.sc3kui.desk;
    desk.draw();
    const win = desk.tree().find((w) => w.name === 'query');
    return win ? [win.w, win.h, win.controls.length] : null;
  });
  check(query && query[0] >= 308 && query[2] > 3, 'a Query window opens', query);

  await p.reload();
  await settled(p, 'start');
  v = await seen(p);
  check(v.start && !v.city, 'without a copy a reload asks again', v);

  await p.check('#keep');
  await p.setInputFiles('#installer', INSTALLER);
  await settled(p, 'city');
  await p.waitForFunction(() => window.sc3k.folder.kept === 'copy', null, { timeout: 300000 });
  await p.reload();
  await settled(p, 'city');
  v = await seen(p);
  check(
    v.city === 'Farmsville' && v.folder.kept === 'copy' && v.folder.name === NAME && v.desk,
    'with the box ticked a copy is kept and a reload opens from it',
    v,
  );
  await p.keyboard.press('Backquote');
  await p.waitForFunction(() => !document.getElementById('ours').hidden);
  const line = await p.evaluate(() => document.getElementById('folderline').textContent);
  check(
    line.startsWith('The game is read from the copy of the installer “' + NAME + '”'),
    'our settings window says the game is read from the installer',
    line,
  );
  await ctx.close();
}

// ----- 2. a handle to the installer -----
{
  const { ctx, p } = await visitor(() => {
    // the file window: hands over the installer out of the page's private file system
    window.showOpenFilePicker = async () => {
      window.picked = (window.picked || 0) + 1;
      const root = await navigator.storage.getDirectory();
      return [await root.getFileHandle(window.installerName)];
    };
  });
  await settled(p, 'start');
  // the installer copied into the page's private file system, through a file input of its own
  await p.evaluate(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.id = 'stand-in';
    document.body.append(input);
  });
  await p.setInputFiles('#stand-in', INSTALLER);
  await p.evaluate(async () => {
    const file = document.getElementById('stand-in').files[0];
    const root = await navigator.storage.getDirectory();
    const out = await (await root.getFileHandle(file.name, { create: true })).createWritable();
    await file.stream().pipeTo(out);
  });
  await p.addInitScript((name) => {
    window.installerName = name;
  }, NAME);
  await p.evaluate((name) => {
    window.installerName = name;
  }, NAME);
  await p.click('#chooseinstaller');
  await settled(p, 'city');
  let v = await seen(p);
  check(
    v.city === 'Farmsville' && v.folder.name === NAME && v.folder.kept === 'handle',
    'picked with the browser’s file window, the installer opens Farmsville and is remembered by its handle',
    v,
  );
  await p.reload();
  await settled(p, 'city');
  v = await seen(p);
  const picked = await p.evaluate(() => window.picked || 0);
  check(
    v.city === 'Farmsville' && v.folder.kept === 'handle' && picked === 0,
    'a reload opens the remembered installer by itself',
    { v, picked },
  );
  await ctx.close();
}

// ----- 3. not an installer -----
{
  const { ctx, p } = await visitor(() => {
    window.showDirectoryPicker = undefined;
    window.showOpenFilePicker = undefined;
  });
  await settled(p, 'start');
  await p.setInputFiles('#installer', {
    name: 'setup.exe',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('MZ' + ' '.repeat(4000)),
  });
  await p.waitForFunction(() => !document.getElementById('startnote').hidden);
  const v = await seen(p);
  check(
    v.start && !v.city && /not an Inno Setup installer/.test(v.note || ''),
    'a file that is not an installer is refused, with the reason',
    v,
  );
  await ctx.close();
}

// ----- 4. the viewer -----
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(String(e)));
  await ctx.route('**/*-files.json', (route) => route.fulfill({ status: 404, body: '' }));
  await p.addInitScript(() => {
    window.showDirectoryPicker = undefined;
    window.showOpenFilePicker = undefined;
  });
  await p.goto(ROOT + 'SC3JS-Viewer.html?game&still&invented');
  await p.waitForFunction(
    () => getComputedStyle(document.getElementById('start')).display !== 'none',
  );
  await p.setInputFiles('#installer', INSTALLER);
  await p.waitForFunction(
    () =>
      window.sc3k &&
      window.sc3k.city &&
      getComputedStyle(document.getElementById('bar')).display !== 'none',
    null,
    { timeout: 300000 },
  );
  const v = await p.evaluate(() => ({ city: window.sc3k.name, folder: window.sc3k.folder }));
  check(
    /Farmsville/.test(v.city) && v.folder.name === NAME,
    'the viewer opens Farmsville out of the installer too',
    v,
  );
  await ctx.close();
}

check(errs.length === 0, 'no errors on the pages', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
