// The group chat plays out, one message at a time, when it comes on screen.
import { reduceMotion } from './board.js';

const BETWEEN_MS = 620;
const lunch = ([x, y]) =>
  `<g transform="translate(${x} ${y})"><rect class="box" width="76" height="44" rx="9"/><ellipse cx="24" cy="22" rx="17" ry="12" fill="#F3EEDC"/>` +
  '<circle cx="51" cy="16" r="7" fill="#5FB36E"/><circle cx="60" cy="25" r="6" fill="#5FB36E"/><rect x="42" y="29" width="17" height="8" rx="4" fill="#C9874A"/></g>';

export function startChat() {
  document.getElementById('lunches').innerHTML = [[10, 9], [94, 9], [10, 59], [94, 59]].map(lunch).join('');
  if (reduceMotion) return;
  const lines = [...document.querySelectorAll('#msgs > li')];
  const watch = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      lines.forEach((line, index) => setTimeout(() => line.classList.remove('wait'), index * BETWEEN_MS));
    },
    { threshold: 0.15 },
  );
  lines.forEach((line) => line.classList.add('wait')); // only once something is there to show them again
  watch.observe(document.getElementById('chatphone'));
}
