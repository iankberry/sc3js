// The question the city's engineers put before going on, with its two answers: whether to connect a
// line that reached the edge of the map to the neighbour there (neighbor-window.js), whether to
// bore a tunnel under the hill a road or a rail line was drawn up to, and whether to build the
// bridge a line was drawn across water for (tools.js, highway-tool.js).  In the game each is a
// window that has to be answered; here it is a box under the bar, and the map stays free.
import { rules } from './rules.js';
import { $ } from './state.js';

// The questions still to be asked; the first is the one on show.
const asking = { list: [] };

// Shows the first question on the list, or puts the box away when there is none.
function showAsk() {
  const box = $('ask');
  const question = asking.list[0];
  // with the Engineers ask first rule off (rules.js) every question is answered yes at once
  if (question && !rules.ask) {
    asking.list.shift();
    if (question.onYes) {
      question.onYes();
    }
    showAsk();
    return;
  }
  box.hidden = !question;
  if (box.hidden) {
    return;
  }
  $('asktext').textContent = question.text;
  $('askyes').textContent = question.yes;
  $('askno').textContent = question.no;
  // an answer may ask something further (a tunnel that comes out at the edge of the map), so the
  // question leaves the list before its answer is acted on
  const answer = (act) => () => {
    asking.list.shift();
    if (act) {
      act();
    }
    showAsk();
  };
  $('askyes').onclick = answer(question.onYes);
  $('askno').onclick = answer(question.onNo);
}

// Asks questions one after another, in place of any still waiting.  Each is { text, yes, no,
// onYes, onNo }: the words of the question and of its two buttons, and what each answer does
// (onNo may be left out).
export function ask(questions) {
  asking.list = questions.slice();
  showAsk();
}

// Puts the question away unanswered (another city was opened, or the line was taken back).
export function dropAsk() {
  ask([]);
}
