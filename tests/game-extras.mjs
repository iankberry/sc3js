// The extras of the game page (COMPLETION-INVENTORY item 13): the credits and the game's
// languages.  The page is opened with no city named, on the main menu.
//  1. The credits.  A click on the maker's sign at the foot of the menu puts the menu away and
//     rolls the credits under the game's logo, at the game's pace; the logo is drawn where the
//     shell puts it; a click leads back to the menu, and so does Esc the second time.
//  2. A language.  Our settings window lists the seven languages, English chosen; choosing German
//     says the language comes in when the page opens again; opened again, the menu's buttons have
//     other words, every text table, font and the keys' names are read from German, and so are
//     the buildings' names; English again puts the English words back.
// usage: python3 serve.py, then node tests/game-extras.mjs [page]
/* global CREDITS_LOGO, creditsPlace, opening, settings */
import { chromium } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const b = await chromium.launch();
const context = await b.newContext({
  viewport: { width: 1024, height: 768 },
  deviceScaleFactor: 2,
});
const p = await context.newPage();
const errs = [];
p.on('console', (m) => {
  if (m.type() === 'error') {
    errs.push(m.text());
  }
});
p.on('pageerror', (e) => errs.push(String(e)));
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const menuUp = () =>
  p.waitForFunction(
    () => {
      const ui = window.sc3kui;
      const win = ui && ui.desk && ui.desk.find('opening');
      return win && ui.opening && win.controls.length === 8 && win.controls.every((c) => !c.hidden);
    },
    null,
    { timeout: 120000 },
  );
const stage = () => p.evaluate(() => opening.stage);
const buttonWords = () =>
  p.evaluate(() =>
    window.sc3kui.desk
      .find('opening')
      .controls.filter((c) => c.text)
      .map((c) => c.text),
  );
// the middle of a control of the menu, in the page's pixels
const middleOf = (name) =>
  p.evaluate((name) => {
    const win = window.sc3kui.desk.find('opening');
    const one = win.controls.find((c) => c.name === name);
    return [win.x + one.x + one.w / 2, win.y + one.y + one.h / 2];
  }, name);

await p.goto('http://localhost:8765/' + page_ + '?still');
await menuUp();
await frame();

// ----- 1. the credits -----
await p.mouse.click(...(await middleOf('sign')));
await frame();
check(
  (await stage()) === 'credits',
  'a click on the maker’s sign rolls the credits',
  await stage(),
);
const credits = await p.evaluate(() => ({
  rows: opening.credits.rows.length,
  line: opening.credits.line,
  rolled: opening.credits.roll.rolled,
  perMinute: opening.credits.perMinute,
  buttons: window.sc3kui.desk.find('opening').controls.filter((c) => !c.hidden).length,
}));
check(
  credits.rows === 280 && credits.line > 10 && credits.perMinute === 1500,
  '280 rows in the game’s font, 1500 pixels a minute (SC3Tune.ini)',
  credits,
);
await p.waitForTimeout(2000);
const rolled = await p.evaluate(() => opening.credits.roll.rolled);
check(rolled >= 40 && rolled <= 60, 'in two seconds the credits roll about 50 pixels', rolled);
// the logo: lit pixels inside its place, black beside it
const shot = await p.evaluate(() => {
  const canvas = document.querySelector('canvas');
  const g = canvas.getContext('2d');
  const by = canvas.width / window.innerWidth;
  const place = creditsPlace(window.sc3kui.desk.w, window.sc3kui.desk.h);
  const lit = (x, y, w, h) => {
    const data = g.getImageData(x * by, y * by, w * by, h * by).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      n += data[i] + data[i + 1] + data[i + 2] > 60 ? 1 : 0;
    }
    return n / (data.length / 4);
  };
  return {
    logo: lit(place.logo[0], place.logo[1], CREDITS_LOGO.w, CREDITS_LOGO.h),
    beside: lit(0, 0, place.logo[0] - 10, CREDITS_LOGO.h),
  };
});
check(shot.logo > 0.1 && shot.beside === 0, 'the logo is drawn in its place on black', shot);
await p.mouse.click(500, 400);
await frame();
check((await stage()) === 'menu', 'a click leads back to the menu', await stage());
await menuUp();
await p.mouse.click(...(await middleOf('sign')));
await frame();
await p.keyboard.press('Escape');
await frame();
check((await stage()) === 'menu', 'and so does Esc', await stage());
await menuUp();

// ----- 2. a language -----
const englishWords = await buttonWords();
const listed = await p.evaluate(() => ({
  options: [...document.getElementById('language').options].map((o) => o.value),
  chosen: document.getElementById('language').value,
}));
check(
  listed.options.length === 7 && listed.chosen === 'ENGLISH',
  'our settings window lists the seven languages, English chosen',
  listed,
);
await p.evaluate(() => {
  const select = document.getElementById('language');
  select.value = 'GERMAN';
  select.dispatchEvent(new Event('change'));
});
check(
  await p.evaluate(
    () => !document.getElementById('languagenote').hidden && settings.language === 'GERMAN',
  ),
  'choosing German is kept and says it comes in when the page opens again',
  null,
);
await p.reload();
await menuUp();
await frame();
const germanWords = await buttonWords();
check(
  germanWords.length === englishWords.length &&
    germanWords.filter((words, i) => words !== englishWords[i]).length >= 5,
  'opened again, the menu’s buttons have other words',
  [englishWords.length, germanWords.length],
);
const read = await p.evaluate(() => {
  const art = window.sc3kui.desk.paint.art;
  const tables = [...art.langOf].filter(([name]) => name.startsWith('text:'));
  return {
    tables: tables.length,
    german: tables.filter(([, lang]) => lang === 'german').length,
    keys: art.langOf.get('hotkeys'),
    note: document.getElementById('languagenote').hidden,
  };
});
check(
  read.tables > 20 && read.german === read.tables && read.keys === 'german' && read.note,
  'every text table and the keys’ names are read in German',
  read,
);
await p.waitForFunction(
  // the buildings' three name tables and the building windows' three, whose city lines are a
  // landmark's Place of Origin
  () => window.sc3k.assets && Object.keys(window.sc3k.assets.nameLang).length === 6,
  null,
  {
    timeout: 60000,
  },
);
const names = await p.evaluate(() => Object.values(window.sc3k.assets.nameLang));
check(
  names.every((lang) => lang === 'german'),
  'and the buildings’ names',
  names,
);
await p.evaluate(() => {
  const select = document.getElementById('language');
  select.value = 'ENGLISH';
  select.dispatchEvent(new Event('change'));
});
await p.reload();
await menuUp();
check(
  JSON.stringify(await buttonWords()) === JSON.stringify(englishWords),
  'English again puts the English words back',
  await buttonWords(),
);

check(errs.length === 0, 'no errors on the page', errs.slice(0, 5));
await b.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
