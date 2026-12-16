// What every browser test starts with: Playwright's Chromium (the one installed beside the tests,
// found from this folder), and a page that keeps the console's errors and the page's own.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');

// Keeps every console error and every error the page throws, as text, in the list it gives back.
export function catchErrors(p) {
  const errs = [];
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errs.push(m.text());
    }
  });
  p.on('pageerror', (e) => errs.push(String(e)));
  return errs;
}

// Starts Chromium and opens one page in a new context made with `options` (the viewport, the
// device scale and the like). Gives back { b, ctx, p, errs }: the browser, the context, the page
// and its list of errors (catchErrors).
export async function openBrowser(options) {
  const b = await chromium.launch();
  const ctx = await b.newContext(options);
  const p = await ctx.newPage();
  const errs = catchErrors(p);
  return { b, ctx, p, errs };
}

// The sound a click on each named control of the window `name` makes on page `p` ('click',
// 'small', 'tick', 'close', or '' for none), by the desk's own choice (gameui/desk.js soundOf).
export function soundsOf(p, name) {
  return p.evaluate((n) => {
    const desk = window.sc3kui.desk;
    const win = desk.find(n);
    return win
      ? Object.fromEntries(
          win.controls.filter((c) => c.name).map((c) => [c.name, desk.soundOf(win, c)]),
        )
      : null;
  }, name);
}

// Whether every control named in `want` sounds as it says (soundsOf); gives back the names that
// do not, with what they play, so a check can show them.
export function soundsDiffer(got, want) {
  if (!got) {
    return ['no window'];
  }
  return Object.entries(want)
    .filter(([name, sound]) => got[name] !== sound)
    .map(([name, sound]) => `${name}: ${got[name]} (the game ${sound})`);
}
