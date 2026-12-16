// Draw a forfeit: ideas go past and one lands. None costs money, shames a body or involves a drink.
import { reduceMotion } from './board.js';

const FORFEITS = [
  'Last place cooks dinner for everyone.',
  'Last place washes the kit. All of it.',
  'Last place does the airport run. The 4am one.',
  'Last place wears the winner’s shirt to five-a-side.',
  'Last place makes the tea for a month.',
  'Last place sings. The group picks the song.',
  'Last place plans the next trip, and reads the small print.',
  'Last place wears the hat. There is a hat now.',
];
const PASSES = 11;
const SLOWEST_MS = 240;

export function startForfeit() {
  const line = document.getElementById('forfeitline');
  const button = document.getElementById('draw');
  let at = 0;
  const step = () => {
    at = (at + 1) % FORFEITS.length;
    line.textContent = FORFEITS[at];
  };
  const land = () => {
    line.setAttribute('aria-live', 'polite');
    step();
    button.disabled = false;
  };
  const pass = (left) => {
    if (left === 0) return land();
    step();
    setTimeout(() => pass(left - 1), 40 + SLOWEST_MS * (1 - left / PASSES) ** 2);
  };
  button.addEventListener('click', () => {
    button.disabled = true;
    line.setAttribute('aria-live', 'off');
    // A different number of passes each time, never landing back where it began.
    pass(reduceMotion ? 0 : PASSES + Math.floor(Math.random() * (FORFEITS.length - 4)));
  });
}
