/* The free Creative Dist license key (data/creative-dist-key.json) in every [data-free-key] box.
   Hidden until the key is set; the Copy button puts it on the clipboard. */
(() => {
  'use strict';
  const boxes = [...document.querySelectorAll('[data-free-key]')];
  if (!boxes.length) return;
  fetch('/data/creative-dist-key.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const key = d && typeof d.key === 'string' ? d.key.trim() : '';
      if (!key) return;
      boxes.forEach((box) => {
        box.querySelector('[data-free-key-code]').textContent = key;
        box.hidden = false;
        const btn = box.querySelector('[data-free-key-copy]');
        btn.addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(key); btn.textContent = 'Copied'; } catch (e) { window.prompt('Copy your key', key); }
          setTimeout(() => { btn.textContent = 'Copy key'; }, 1800);
        });
      });
    })
    .catch(() => {});
})();
