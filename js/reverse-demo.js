// Creative Reverse page: the screenshot switcher of the Edit page.
(() => {
  const viewer = document.querySelector('.rv-viewer');
  if (!viewer) return;
  const img = viewer.querySelector('img');
  viewer.querySelectorAll('[data-shot]').forEach((b) => b.addEventListener('click', () => {
    viewer.querySelectorAll('[data-shot]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    img.src = 'assets/img/creative-reverse-' + b.dataset.shot + '.webp';
    img.alt = 'Creative Reverse Edit page, ' + b.textContent + ' lane';
  }));
})();
