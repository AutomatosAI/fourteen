// The app's four looks, by night and by day. Picking one throws the floodlights: the page goes dark
// and comes back up in the new colours. The choice is kept in this browser only.
import { reduceMotion } from './board.js';
import { crownSvg } from './dots.js';

const LOOKS = [
  { id: 'night', name: 'Night match' },
  { id: 'green', name: 'Racing green' },
  { id: 'late', name: 'Late licence' },
  { id: 'classic', name: 'Classic' },
];
const DARK_MS = 130;
const root = document.documentElement;
let asked = {};
let timer = 0;

const marks = '<i class="k dry"></i>'.repeat(7) + '<i class="k"></i>'.repeat(5) + crownSvg(18);
const cardHtml = ({ id, name }) => `<button type="button" class="look" data-look="${id}"><span aria-hidden="true">${marks}</span><b>${name}</b></button>`;

function keep() {
  try {
    localStorage.setItem('fourteen-look', JSON.stringify({ look: root.dataset.look, light: root.dataset.light }));
  } catch {
    // Storage is off: the look lasts until the page is closed.
  }
}

function show() {
  const { look, light } = root.dataset;
  document.querySelectorAll('.look').forEach((card) => {
    card.dataset.light = light;
    card.setAttribute('aria-pressed', card.dataset.look === look);
  });
  document.querySelectorAll('[data-light-pick]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.lightPick === light));
  document.getElementById('lights').setAttribute('aria-pressed', light === 'day');
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--page').trim();
  document.dispatchEvent(new CustomEvent('look'));
}

/** Two picks in a hurry are one change of lights. */
function pick(change) {
  asked = { ...asked, ...change };
  clearTimeout(timer);
  const apply = () => {
    Object.assign(root.dataset, asked);
    asked = {};
    keep();
    show();
  };
  const flood = document.getElementById('flood');
  if (reduceMotion) return apply();
  flood.className = 'flood out';
  timer = setTimeout(() => {
    apply();
    flood.className = 'flood up';
  }, DARK_MS);
}

export function startLooks() {
  document.getElementById('lookgrid').innerHTML = LOOKS.map(cardHtml).join('');
  document.querySelectorAll('.look').forEach((card) => card.addEventListener('click', () => pick({ look: card.dataset.look })));
  document.querySelectorAll('[data-light-pick]').forEach((button) => button.addEventListener('click', () => pick({ light: button.dataset.lightPick })));
  document.getElementById('lights').addEventListener('click', () => pick({ light: root.dataset.light === 'day' ? 'night' : 'day' }));
  show();
}
