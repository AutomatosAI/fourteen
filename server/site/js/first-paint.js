// Before the first paint: the look this browser last picked. It is kept in this browser only.
(function () {
  try {
    var kept = JSON.parse(localStorage.getItem('fourteen-look') || '{}');
    if (['night', 'green', 'late', 'classic'].includes(kept.look)) document.documentElement.dataset.look = kept.look;
    if (['night', 'day'].includes(kept.light)) document.documentElement.dataset.light = kept.light;
  } catch {
    // No storage, or not ours: the page opens on Night match.
  }
  document.documentElement.classList.add('js');
})();
