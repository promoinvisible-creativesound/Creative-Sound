// Creative Reverse page: the screenshot switcher and the show/hide lists on phones.
(() => {
  /* ---- screenshot tabs ---- */
  const viewer = document.querySelector('.rv-viewer');
  if (viewer) {
    const img = viewer.querySelector('img');
    const note = viewer.querySelector('.rv-note');
    viewer.querySelectorAll('[data-shot]').forEach((b) => b.addEventListener('click', () => {
      viewer.querySelectorAll('[data-shot]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      img.src = `assets/img/creative-reverse-${b.dataset.shot}.webp`;
      img.alt = `Creative Reverse, ${b.textContent.trim()} view`;
      note.textContent = b.dataset.note;
    }));
  }

  /* ---- phones: the long lists stay closed until asked for (the button is hidden on wider screens) ---- */
  [['characters', 'Show the 16 characters'], ['presets', 'Show the 24 presets']].forEach(([id, label]) => {
    const visual = document.querySelector('#' + id + ' .feature-visual');
    if (!visual) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rv-chip pg-more';
    const set = (open) => {
      visual.classList.toggle('pg-closed', !open);
      b.setAttribute('aria-expanded', String(open));
      b.textContent = open ? 'Hide the list' : label;
    };
    b.addEventListener('click', () => set(visual.classList.contains('pg-closed')));
    visual.prepend(b);
    set(false);
  });
})();
