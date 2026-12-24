// "Follow us to unlock" step between signing in and the plugin download (api/_lib/downloads.js sends people here).
(() => {
  const f = new URLSearchParams(location.search).get('f');
  const file = /^(reverse-)?(mac|win)$/.test(f || '') ? f : null;
  const go = document.getElementById('ul-go');
  const hint = document.getElementById('ul-hint');
  const rows = [...document.querySelectorAll('[data-follow]')];
  const opened = new Set();
  if (!file) { hint.textContent = 'Choose a plugin first from the Plugins page.'; return; }

  const refresh = () => {
    if (rows.every((r) => opened.has(r.dataset.follow))) {
      go.disabled = false;
      hint.textContent = 'Thank you. Your download is ready.';
      document.querySelector('.ul-card').classList.add('is-open');
    }
  };
  rows.forEach((row) => row.addEventListener('click', () => {
    opened.add(row.dataset.follow);
    row.classList.add('is-done');
    row.querySelector('em').textContent = 'Done';
    refresh();
  }));
  go.addEventListener('click', () => {
    window.location.href = `/api/download?f=${file}&followed=1`;
    hint.textContent = 'Download started. You can close this page when it finishes.';
  });
})();
