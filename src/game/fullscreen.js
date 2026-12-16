// Full screen: the browser's own, asked for by Alt and Enter, by the button in our settings
// window, or on the first click or key where "full screen when I start" is ticked.  To the layout
// it is only one more change of the window's size (screen.js).  docs/ui/INTERFACE-NOTES.md, "Full
// screen, and a settings window of our own", says what a browser allows.
import { settings } from '../app/settings.js';
import { el } from './elements.js';

// How long a notice stays up, in thousandths of a second.
const NOTICE_TIME = 4000;

// What the page has asked of the browser, for the Information page and the tests (a browser
// without a screen has no real full screen, so a test counts the asking).
export const fullScreen = { asked: 0, refused: '', startDone: false };

let noticeTimer = 0;

// Shows a line at the top of the page for a few seconds.
export function showNotice(text) {
  const notice = el('notice');
  notice.textContent = text;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    notice.hidden = true;
  }, NOTICE_TIME);
}

// Whether the page is in full screen now.
export const isFullScreen = () => !!document.fullscreenElement;

// Whether this browser lets a page go to full screen at all.
export const canFullScreen = () =>
  !!document.documentElement.requestFullscreen && document.fullscreenEnabled !== false;

// Asks the browser for full screen.  Must be called from a click or a key.
async function enterFullScreen() {
  if (isFullScreen() || !canFullScreen()) {
    return;
  }
  fullScreen.asked++;
  fullScreen.refused = '';
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Chrome can leave Esc to the page while it is in full screen (the player then holds Esc to
    // leave); elsewhere Esc leaves full screen and does nothing else
    if (navigator.keyboard && navigator.keyboard.lock) {
      navigator.keyboard.lock(['Escape']).catch(() => {});
    }
  } catch (error) {
    fullScreen.refused = error.message || String(error);
    showNotice('The browser would not go to full screen.');
  }
}

// Leaves full screen.
export async function leaveFullScreen() {
  if (isFullScreen()) {
    try {
      await document.exitFullscreen();
    } catch {
      // already left
    }
  }
}

// Goes to full screen, or back.
export function toggleFullScreen() {
  return isFullScreen() ? leaveFullScreen() : enterFullScreen();
}

// The first click or key after the page opened: goes to full screen if the setting asks for it.
export function fullScreenAtStart() {
  if (fullScreen.startDone) {
    return;
  }
  fullScreen.startDone = true;
  if (settings.fullAtStart) {
    enterFullScreen();
  }
}

// Calls `changed()` whenever full screen is entered or left by any road, and says how to come
// back when it is left.
export function watchFullScreen(changed) {
  let was = isFullScreen();
  document.addEventListener('fullscreenchange', () => {
    const now = isFullScreen();
    if (was && !now) {
      showNotice('Left full screen. Alt + Enter goes back.');
    }
    was = now;
    changed();
  });
}
