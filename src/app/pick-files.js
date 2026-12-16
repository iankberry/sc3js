// The browser's file window, through a file input of the page's that is never seen: how the game
// page's buttons of ours (the Load window's Open Other File, the Building List Editor's) take
// files from anywhere on the computer.  `id` names the input (one for each button, so their
// endings stay apart), `accept` the endings the window offers.  `chosen(files)` is called with
// the files picked (several at once where `several`); closing the browser's window without one
// does nothing.  It must be called straight from a click, or the browser will not open its window.
export function pickFiles(id, accept, several, chosen) {
  let input = document.getElementById(id);
  if (!input) {
    input = document.createElement('input');
    input.type = 'file';
    input.id = id;
    input.accept = accept;
    input.hidden = true;
    document.body.appendChild(input);
  }
  input.multiple = several;
  input.onchange = () => {
    const files = [...input.files];
    // emptied, so that picking the same file again is seen as a change
    input.value = '';
    if (files.length) {
      chosen(files);
    }
  };
  input.click();
}
