// The page's one script: each part starts by itself, and a part that fails leaves the rest working.
import { startChat } from './chat.js';
import { crownSvg, fillDots } from './dots.js';
import { startForfeit } from './forfeit.js';
import { startHero } from './hero.js';
import { startLast } from './last.js';
import { startLooks } from './looks.js';
import { startPint } from './pint.js';
import { startProgress } from './progress.js';
import { startSeason } from './season.js';
import { startWeek } from './week.js';

const fillCrowns = () =>
  document.querySelectorAll('[data-crown]').forEach((el) => {
    el.innerHTML = crownSvg(Number(el.dataset.crown));
  });

const PARTS = [fillDots, fillCrowns, startProgress, startLooks, startHero, startWeek, startSeason, startForfeit, startChat, startPint, startLast];

for (const start of PARTS) {
  try {
    start();
  } catch (error) {
    (globalThis.reportError ?? console.error)(error); // eslint-disable-line no-console -- the browser's own report
  }
}
