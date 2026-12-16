// The game page given its folder, as it is when opened from a file and not served next to the
// game.  The page is opened without the lists of served files, in both the ways browsers allow
// (tests/folder.mjs says how each is stood in for):
//
//  1. A handle to the folder.  A folder with the game's data but without what the game's windows
//     are drawn from is refused with the reason; with those files added it opens the starter
//     town, the kit is there and a Query window opens; a reload opens the folder by itself; "Choose
//     another folder" in our settings window leads to the start screen over the city and back;
//     "Forget it" makes the next visit ask again.  With no city named in the address the folder
//     leads to the game's main menu instead; "Choose another folder" there offers the way back
//     to the game, and a reload opens the menu by itself.
//  2. The files only.  Without a copy a reload asks again; with the box ticked a copy is kept
//     that holds the interface's files too, a reload opens from it, and the viewer, opened in the
//     same browser, opens from the same copy without asking: the folder is chosen once.
//     A copy made before the page read all it reads now still opens, and the start screen says
//     to choose the folder again; chosen again, nothing more is said.
//
// usage: python3 serve.py, then node tests/game-folder.mjs [page]
// Functions of the page itself, used inside p.evaluate (the page is one script, so they are its
// globals).
/* global openQuery */
import { chromium } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const GAME = fs.realpathSync(fileURLToPath(new URL('../game', import.meta.url)));
const LIST = JSON.parse(fs.readFileSync(new URL('../game-files.json', import.meta.url), 'utf8'));
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const ROOT = 'http://localhost:8765/';
const UI_LIST = await (await fetch(ROOT + 'ui-files.json')).json();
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

// What the page shows: which screen, the start screen's words, the open city and its folder.
const seen = (p) =>
  p.evaluate(() => {
    const shown = (id) => {
      const el = document.getElementById(id);
      return !el.hidden && getComputedStyle(el).display !== 'none';
    };
    const text = (id) => (shown(id) ? document.getElementById(id).textContent.trim() : null);
    const s = window.sc3k;
    return {
      start: shown('start'),
      loading: shown('loading'),
      note: shown('start') ? text('startnote') : null,
      reopen: shown('start') ? text('reopen') : null,
      choose: shown('start') ? text('choosetext') : null,
      keeprow: shown('start') && shown('keeprow'),
      keep: document.getElementById('keep').checked,
      back: shown('start') && shown('back'),
      city: s.city ? s.name : null,
      cities: s.cities.length,
      folder: s.folder,
      desk: !!(window.sc3kui && window.sc3kui.desk),
    };
  });

// Waits until a city is open and the screens are away, or until the start screen is up.  If
// neither comes, says what the page shows before giving up.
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
      { timeout: 120000 },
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

// Copies files served next to the page into a folder of the page's private file system.
const fill = (p, list) =>
  p.evaluate(async (paths) => {
    const root = await navigator.storage.getDirectory();
    for (const path of paths) {
      const parts = path.split('/');
      const name = parts.pop();
      let dir = root;
      for (const part of parts) {
        dir = await dir.getDirectoryHandle(part, { create: true });
      }
      const data = await (await fetch(encodeURI(path))).arrayBuffer();
      const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await out.write(data);
      await out.close();
    }
    return paths.length;
  }, list);

// Opens our settings window at its Game files page and presses one of its buttons.
async function pressOurs(p, id) {
  await p.keyboard.press('Backquote');
  await p.waitForFunction(() => !document.getElementById('ours').hidden);
  await p.click('#tabfiles');
  await p.click('#' + id);
}

// ----- 1. a handle to the folder -----
{
  const { ctx, p } = await visitor(() => {
    // the folder window: hands over the game's folder out of the page's private file system
    window.showDirectoryPicker = async () => {
      window.picked = (window.picked || 0) + 1;
      return (await navigator.storage.getDirectory()).getDirectoryHandle('game');
    };
  });
  await settled(p, 'start');
  let v = await seen(p);
  check(
    v.start && v.choose === 'Choose the game folder' && !v.reopen && !v.back && !v.keeprow,
    'a first visit shows the start screen with one button and offers no copy',
    v,
  );

  // the game's data without the interface's files
  await fill(p, LIST);
  await p.click('#choose');
  await p.waitForFunction(() => !document.getElementById('startnote').hidden, null, {
    timeout: 180000,
  });
  v = await seen(p);
  check(
    v.start && /not what its windows are drawn from/.test(v.note || '') && !v.desk,
    'a folder with the game’s data but not its interface’s files is refused, with the reason',
    v,
  );

  await fill(p, UI_LIST);
  console.log('     the stand-in folder holds', LIST.length + UI_LIST.length, 'files');
  await p.click('#choose');
  await settled(p, 'city');
  v = await seen(p);
  check(
    v.city === 'Farmsville' && !v.start && v.cities > 5 && v.desk,
    'with them the folder opens Farmsville and the kit is there',
    v,
  );
  check(
    v.folder && v.folder.name === 'game' && v.folder.kept === 'handle',
    'the folder is remembered by its handle',
    v,
  );
  const query = await p.evaluate(() => {
    const building = window.sc3k.city.buildings[0];
    openQuery(building.x, building.y);
    const desk = window.sc3kui.desk;
    desk.draw();
    const win = desk.tree().find((w) => w.name === 'query');
    return win ? [win.w, win.h, win.controls.length] : null;
  });
  check(
    query && query[0] >= 308 && query[2] > 3,
    'a Query window opens, drawn from the folder’s own pictures and letters',
    query,
  );

  await p.reload();
  await settled(p, 'city');
  v = await seen(p);
  const picked = await p.evaluate(() => window.picked || 0);
  check(
    v.city === 'Farmsville' && v.folder.kept === 'handle' && picked === 0 && v.desk,
    'after a reload the folder opens by itself, with no folder window',
    { v, picked },
  );

  await pressOurs(p, 'changefolder');
  v = await seen(p);
  const ours = await p.evaluate(() => !document.getElementById('ours').hidden);
  check(
    v.start && v.back && v.choose === 'Choose another folder' && !ours,
    '"Choose another folder" in our window shows the start screen over the city',
    { v, ours },
  );
  await p.click('#back');
  v = await seen(p);
  check(!v.start && v.city === 'Farmsville', '"Back to the city" puts it away again', v);

  await pressOurs(p, 'forgetfolder');
  await p.waitForFunction(() =>
    /forgotten/.test(document.getElementById('folderline').textContent),
  );
  await p.reload();
  await settled(p, 'start');
  v = await seen(p);
  check(v.start && !v.city && !v.reopen, 'forgotten, the folder is asked for again', v);

  // with no city named in the address, as a player opens the page: the game's main menu
  const menuUp = () =>
    p.waitForFunction(
      () => {
        const ui = window.sc3kui;
        const win = ui && ui.desk && ui.desk.find('opening');
        const start = getComputedStyle(document.getElementById('start')).display !== 'none';
        // the folder is named once it is remembered, a moment after the menu is up
        return !start && win && ui.opening && win.controls.length === 8 && window.sc3k.folder;
      },
      null,
      { timeout: 120000 },
    );
  await p.goto(ROOT + page_ + '?still');
  await settled(p, 'start');
  await p.click('#choose');
  await menuUp();
  v = await seen(p);
  check(
    !v.start && !v.city && v.desk && v.cities > 5 && v.folder.kept === 'handle',
    'with no city named the folder leads to the game’s main menu, no city open',
    v,
  );
  await pressOurs(p, 'changefolder');
  v = await seen(p);
  const backWords = await p.evaluate(() => document.getElementById('back').textContent);
  check(
    v.start && v.back && v.choose === 'Choose another folder' && backWords === 'Back to the game',
    '"Choose another folder" shows the start screen over the menu, with "Back to the game"',
    { v, backWords },
  );
  await p.click('#back');
  await menuUp();
  v = await seen(p);
  check(!v.start && !v.city, 'which puts it away again, the menu still up', v);
  await p.reload();
  await menuUp();
  v = await seen(p);
  check(
    !v.start && !v.city && v.folder.kept === 'handle',
    'after a reload the folder opens by itself on the menu',
    v,
  );
  await ctx.close();
}

// ----- 2. the files only -----
{
  const { ctx, p } = await visitor(() => {
    window.showDirectoryPicker = undefined;
  });
  await settled(p, 'start');
  let v = await seen(p);
  check(
    v.start && v.keeprow && !v.keep,
    'where the browser hands over files, a copy is offered',
    v,
  );

  await p.setInputFiles('#folder', GAME);
  await settled(p, 'city');
  v = await seen(p);
  check(
    v.city === 'Farmsville' && v.folder.name === 'game' && v.folder.kept === null && v.desk,
    'choosing the folder opens Farmsville and keeps nothing',
    v,
  );
  await p.reload();
  await settled(p, 'start');
  v = await seen(p);
  check(v.start && !v.city, 'without a copy a reload asks for the folder again', v);

  await p.check('#keep');
  await p.setInputFiles('#folder', GAME);
  await settled(p, 'city');
  await p.waitForFunction(() => window.sc3k.folder.kept === 'copy', null, { timeout: 180000 });
  const kept = await p.evaluate(
    () =>
      new Promise((resolve) => {
        const opening = indexedDB.open('sc3k-viewer');
        opening.onsuccess = () => {
          const files = opening.result.transaction('files').objectStore('files').getAllKeys();
          files.onsuccess = () => resolve(files.result);
        };
      }),
  );
  check(
    kept.every((path) => /^game\/(Apps|Cities|Buildings)\//.test(path)) &&
      kept.some((path) => /Farmsville\.sc3$/.test(path)) &&
      kept.some((path) => /\/UI\/Shared\/[^/]+\.ixf$/i.test(path)) &&
      kept.some((path) => /\.fbf$/i.test(path)) &&
      kept.some((path) => /^game\/Buildings\/[^/]+\.bld$/i.test(path)),
    'with the box ticked a copy is kept, the interface’s pictures and fonts and the building files in it',
    kept.length,
  );
  await p.reload();
  await settled(p, 'city');
  v = await seen(p);
  check(
    v.city === 'Farmsville' && v.folder.kept === 'copy' && v.desk,
    'after a reload the page opens from the copy by itself',
    v,
  );

  // our window's Game files page says how much the copy takes and offers to delete it
  await p.keyboard.press('Backquote');
  await p.click('#tabfiles');
  await p.waitForFunction(() =>
    /MB in this browser/.test(document.getElementById('copyline').textContent),
  );
  const copyLine = await p.evaluate(() => [
    document.getElementById('copyline').textContent,
    document.getElementById('forgetfolder').textContent,
  ]);
  check(
    /^The copy takes [\d.,]+ MB in this browser\./.test(copyLine[0]) &&
      copyLine[1] === 'Delete the copy',
    'our window’s Game files page says what the copy takes, and its button deletes the copy',
    copyLine,
  );
  await p.keyboard.press('Escape');

  // the viewer in the same browser: the same copy, nothing asked
  const viewer = await ctx.newPage();
  viewer.on('pageerror', (e) => errs.push(String(e)));
  await viewer.goto(ROOT + 'SC3JS-Viewer.html?game&still&invented');
  await viewer.waitForFunction(
    () => window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.folder,
    null,
    { timeout: 180000 },
  );
  const there = await viewer.evaluate(() => [window.sc3k.name, window.sc3k.folder]);
  check(
    there[0] === 'Farmsville' && there[1].kept === 'copy',
    'the viewer opens from the same copy without asking: the folder is chosen once',
    there,
  );
  await viewer.close();

  // a copy made by an earlier page, before the building windows' texts were read: the tables
  // are not in it and nothing says what it holds
  await p.evaluate(
    () =>
      new Promise((resolve) => {
        const opening = indexedDB.open('sc3k-viewer');
        opening.onsuccess = () => {
          const step = opening.result.transaction(['files', 'settings'], 'readwrite');
          const files = step.objectStore('files');
          const settings = step.objectStore('settings');
          files.getAllKeys().onsuccess = (event) => {
            const paths = event.target.result;
            const gone = paths.filter((path) => /bldcatalog/i.test(path));
            for (const path of gone) {
              files.delete(path);
            }
            settings.get('folder').onsuccess = (got) => {
              const { name } = got.target.result;
              settings.put({ name, files: paths.length - gone.length }, 'folder');
            };
          };
          step.oncomplete = resolve;
        };
      }),
  );
  await p.reload();
  // the start screen with its line of news, not the one the page shows before it has looked
  await p.waitForFunction(
    () => {
      const note = document.getElementById('startnote');
      return (
        getComputedStyle(document.getElementById('start')).display !== 'none' &&
        !note.hidden &&
        !!window.sc3k.city
      );
    },
    null,
    { timeout: 120000 },
  );
  v = await seen(p);
  check(
    v.city === 'Farmsville' &&
      v.folder.kept === 'copy' &&
      /made before this page read/.test(v.note || '') &&
      v.choose === 'Choose the game folder again' &&
      v.back,
    'a copy made before the page read all it reads now still opens, and the start screen says to choose the folder again',
    v,
  );
  // chosen again, the copy is whole and nothing more is said
  await p.check('#keep');
  await p.setInputFiles('#folder', GAME);
  await settled(p, 'city');
  await p.waitForFunction(() => window.sc3k.folder.kept === 'copy', null, { timeout: 180000 });
  await p.reload();
  await settled(p, 'city');
  v = await seen(p);
  check(
    v.city === 'Farmsville' && v.folder.kept === 'copy' && !v.start,
    'chosen again, the new copy opens with nothing said',
    v,
  );
  await ctx.close();
}

check(errs.length === 0, 'no errors on the pages', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
