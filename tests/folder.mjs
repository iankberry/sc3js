// The game folder is remembered from one visit to the next, and can be changed.  The page is
// opened without the list of served files, so it has to be given a folder, in both the ways
// browsers allow:
//
//  1. Chrome's way, a handle to the folder.  No test can work the browser's own folder window, so
//     the window is stood in for by a folder in the page's private file system holding the game's
//     files; the handle to it is kept and found again exactly as a real folder's is.  The browser's
//     answer to "may this still be read?" is stood in for too, to go down each road: yes (the
//     folder opens by itself), ask (one click on the start screen), no.
//  2. Firefox's way, the files only: the real game folder is put into the page's file input, with
//     and without the box that keeps a copy in the browser.
//
// usage: python3 serve.py, then node tests/folder.mjs [page] [output dir]
import { chromium } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const GAME = fs.realpathSync(fileURLToPath(new URL('../game', import.meta.url)));
const LIST = JSON.parse(fs.readFileSync(new URL('../game-files.json', import.meta.url), 'utf8'));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
const URL_ = 'http://localhost:8765/' + page_ + '?game&still&invented';
fs.mkdirSync(S + '/shots', { recursive: true });
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const b = await chromium.launch();
const errs = [];

// A page in a browser of its own that is not handed the list of served files.  `before` runs in
// the page ahead of the page's own script, on every load.
async function visitor(before) {
  const ctx = await b.newContext({ viewport: { width: 1496, height: 821 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('console', (m) => {
    // the list of served files is refused on purpose
    if (m.type() === 'error' && !/404/.test(m.text())) {
      errs.push(m.text());
    }
  });
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.route('**/game-files.json', (route) => route.fulfill({ status: 404, body: '' }));
  await p.addInitScript(before);
  await p.goto(URL_);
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
      bar: shown('bar'),
      loading: shown('loading'),
      note: shown('start') ? text('startnote') : null,
      using: shown('start') ? text('using') : null,
      reopen: shown('start') ? text('reopen') : null,
      choose: shown('start') ? text('choosetext') : null,
      keeprow: shown('start') && shown('keeprow'),
      keep: document.getElementById('keep').checked,
      back: shown('start') && shown('back'),
      change: shown('bar') && shown('changefolder'),
      city: s.city ? s.name : null,
      cities: s.cities.length,
      folder: s.folder,
    };
  });

// Waits until a city is open and the bar is back (or until the start screen says something).
const settled = (p, kind) =>
  p.waitForFunction(
    (want) => {
      const s = window.sc3k;
      const start = getComputedStyle(document.getElementById('start')).display !== 'none';
      const loading = getComputedStyle(document.getElementById('loading')).display !== 'none';
      if (loading) {
        return false;
      }
      return want === 'start' ? start : !start && s.scene && s.editor && s.folder;
    },
    kind,
    { timeout: 180000 },
  );

// ----- 1. a handle to the folder -----
{
  const { ctx, p } = await visitor(() => {
    // the folder window: hands over the folder named in localStorage out of the page's private
    // file system
    window.showDirectoryPicker = async () => {
      window.picked = (window.picked || 0) + 1;
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle(localStorage.getItem('pick') || 'game');
    };
    // the browser's answer about a handle taken out of the store, when the test wants one
    const said = localStorage.getItem('permission');
    if (said) {
      FileSystemHandle.prototype.queryPermission = async () => 'prompt';
      FileSystemHandle.prototype.requestPermission = async () => {
        window.asked = (window.asked || 0) + 1;
        return said;
      };
    }
  });
  await settled(p, 'start');
  let v = await seen(p);
  check(
    v.start && !v.bar && v.choose === 'Choose the game folder' && !v.reopen && !v.back,
    'a first visit shows the start screen with one button',
    v,
  );
  check(!v.keeprow, 'where the browser hands over a folder, no copy is offered', v);

  // the game's files and a folder that is not the game, in the private file system
  const filled = await p.evaluate(async (list) => {
    const root = await navigator.storage.getDirectory();
    let bytes = 0;
    for (const path of list) {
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
      bytes += data.byteLength;
    }
    const other = await root.getDirectoryHandle('holiday snaps', { create: true });
    await (await (await other.getFileHandle('a.txt', { create: true })).createWritable()).close();
    return bytes;
  }, LIST);
  console.log('     the stand-in folder holds', LIST.length, 'files,', filled, 'bytes');

  await p.click('#choose');
  await settled(p, 'city');
  v = await seen(p);
  check(
    v.city === 'Farmsville' && v.bar && !v.start && v.cities > 5,
    'choosing the folder opens Farmsville',
    v,
  );
  check(
    v.folder && v.folder.name === 'game' && v.folder.kept === 'handle' && v.change,
    'the folder is remembered by its handle and the bar has "Change folder"',
    v,
  );
  await p.screenshot({ path: S + '/shots/folder-open.png' });

  await p.reload();
  await settled(p, 'city');
  v = await seen(p);
  const picked = await p.evaluate(() => window.picked || 0);
  check(
    v.city === 'Farmsville' && v.folder.kept === 'handle' && picked === 0,
    'after a reload the folder opens by itself, with no folder window',
    { v, picked },
  );

  // "Change folder": the start screen over the city, and back
  await p.click('#changefolder');
  v = await seen(p);
  check(
    v.start &&
      !v.bar &&
      v.back &&
      v.choose === 'Choose another folder' &&
      /read from the folder .game.\.$/.test(v.using || ''),
    '"Change folder" shows the start screen over the city and names the folder in use',
    v,
  );
  await p.screenshot({ path: S + '/shots/folder-change.png' });
  await p.click('#back');
  v = await seen(p);
  check(!v.start && v.bar && v.city === 'Farmsville', '"Back to the city" puts it away again', v);

  // a folder that is not the game: said on the start screen, the city and the old folder kept
  await p.evaluate(() => localStorage.setItem('pick', 'holiday snaps'));
  await p.click('#changefolder');
  await p.click('#choose');
  await p.waitForFunction(() => !document.getElementById('startnote').hidden);
  v = await seen(p);
  check(
    v.start && /does not contain the game data/.test(v.note || '') && v.back,
    'a folder without the game is refused on the start screen',
    v,
  );
  check(
    v.city === 'Farmsville' && v.folder.name === 'game',
    'and the open city and its folder stay as they were',
    v,
  );
  await p.reload();
  await settled(p, 'city');
  v = await seen(p);
  check(
    v.city === 'Farmsville' && v.folder.name === 'game',
    'the folder remembered is still the game',
    v,
  );

  // the browser wants to be asked again: one click on the start screen
  await p.evaluate(() => localStorage.setItem('permission', 'granted'));
  await p.reload();
  await p.waitForFunction(() => !document.getElementById('reopen').hidden);
  v = await seen(p);
  check(
    v.start &&
      !v.city &&
      /^Open the folder .game. again$/.test(v.reopen || '') &&
      v.choose === 'Choose another folder',
    'when the browser wants asking again, the start screen offers the remembered folder',
    v,
  );
  await p.screenshot({ path: S + '/shots/folder-reopen.png' });
  await p.click('#reopen');
  await settled(p, 'city');
  v = await seen(p);
  const asked = await p.evaluate(() => [window.asked || 0, window.picked || 0]);
  check(
    v.city === 'Farmsville' && v.folder.kept === 'handle' && asked[0] === 1 && asked[1] === 0,
    'one click asks the browser once and opens the folder, with no folder window',
    { v, asked },
  );

  // the browser says no
  await p.evaluate(() => localStorage.setItem('permission', 'denied'));
  await p.reload();
  await p.waitForFunction(() => !document.getElementById('reopen').hidden);
  await p.click('#reopen');
  await p.waitForFunction(() => !document.getElementById('startnote').hidden);
  v = await seen(p);
  check(
    v.start && !v.city && /did not let the folder/.test(v.note || '') && v.reopen,
    'when the browser says no, the start screen says so and still offers both buttons',
    v,
  );

  // the folder has gone
  await p.evaluate(async () => {
    localStorage.removeItem('permission');
    await (await navigator.storage.getDirectory()).removeEntry('game', { recursive: true });
  });
  await p.reload();
  await p.waitForFunction(() => !document.getElementById('startnote').hidden);
  v = await seen(p);
  check(
    v.start && !v.city && /could not be read/.test(v.note || ''),
    'a remembered folder that has gone is said to be gone',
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
    v.city === 'Farmsville' && v.folder.name === 'game' && v.folder.kept === null && v.change,
    'choosing the folder opens Farmsville and keeps nothing',
    v,
  );
  await p.reload();
  await settled(p, 'start');
  v = await seen(p);
  check(v.start && !v.city && !v.keep, 'without a copy a reload asks for the folder again', v);

  // the box ticked after the folder was chosen: the files of this visit are kept
  await p.setInputFiles('#folder', GAME);
  await settled(p, 'city');
  await p.click('#changefolder');
  await p.check('#keep');
  await p.waitForFunction(
    () => /^A copy is kept/.test(document.getElementById('startnote').textContent),
    null,
    { timeout: 120000 },
  );
  v = await seen(p);
  check(
    v.start && v.keep && v.folder.kept === 'copy' && v.city === 'Farmsville',
    'ticking the box with a city open keeps a copy of the files chosen',
    v,
  );
  await p.reload();
  await settled(p, 'city');
  v = await seen(p);
  check(
    v.city === 'Farmsville' && v.folder.kept === 'copy' && v.cities > 5,
    'after a reload the page opens from the copy by itself',
    v,
  );
  await p.click('#changefolder');
  v = await seen(p);
  check(
    v.start && v.keep && v.back && /copy of the folder .game. kept in this browser/.test(v.using),
    '"Change folder" says the game is read from the copy',
    v,
  );
  await p.screenshot({ path: S + '/shots/folder-copy.png' });

  // clearing the box throws the copy away
  await p.uncheck('#keep');
  await p.waitForFunction(() =>
    /thrown away/.test(document.getElementById('startnote').textContent),
  );
  await p.reload();
  await settled(p, 'start');
  v = await seen(p);
  check(v.start && !v.city && !v.keep, 'clearing the box throws the copy away', v);

  // the box ticked before the folder is chosen: the copy is made while the page loads
  await p.check('#keep');
  await p.setInputFiles('#folder', GAME);
  await settled(p, 'city');
  v = await seen(p);
  check(
    v.city === 'Farmsville' && v.folder.kept === 'copy',
    'with the box ticked a copy is kept',
    v,
  );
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
    kept.length > 150 &&
      kept.every((path) => /^game\/(Apps|Cities|Buildings)\//.test(path)) &&
      kept.some((path) => /Farmsville\.sc3$/.test(path)),
    'the copy holds the game data the page reads, the cities and the building files, and nothing else',
    kept.length,
  );
  await ctx.close();
}

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
