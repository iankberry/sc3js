// The viewer's own corner of the page's state: finding its controls and writing its status line.
// The state itself, which the game's interface shares, is in app/state.js.

// The page's element with an id.
export const $ = (id) => document.getElementById(id);

// Writes the status line.
export const say = (t) => {
  $('status').textContent = t;
};
