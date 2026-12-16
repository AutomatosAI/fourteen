// The page is scored out of fourteen too: one mark lights for each fourteenth read.
const MARKS = 14;

export function startProgress() {
  const bar = document.getElementById('progress');
  bar.innerHTML = '<i></i>'.repeat(MARKS);
  const last = document.getElementById('join');
  let frame = 0;
  const show = () => {
    frame = 0;
    const end = last.offsetTop + last.offsetHeight - innerHeight;
    const lit = Math.min(MARKS, Math.round((scrollY / Math.max(1, end)) * MARKS));
    [...bar.children].forEach((mark, index) => mark.classList.toggle('lit', index < lit));
    bar.classList.toggle('full', lit === MARKS);
  };
  const ask = () => {
    if (frame === 0) frame = requestAnimationFrame(show);
  };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  show();
}
