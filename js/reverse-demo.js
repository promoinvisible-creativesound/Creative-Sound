// Creative Reverse page: the "try it" demo (a simplified reverse-reverb riser made with Web Audio,
// not the plugin's engine) and the screenshot switcher.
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

  /* ---- demo ---- */
  const box = document.getElementById('rv-demo');
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!box || !Ctx || !window.OfflineAudioContext) return;
  const canvas = box.querySelector('canvas');
  const play = box.querySelector('.rv-play');
  const len = box.querySelector('#rv-len');
  const fx = box.querySelector('#rv-fx');
  const RATE = 44100;
  const state = { sound: 'vocal', character: 'clean' };
  let ctx = null;
  let source = null;
  let riser = null; // { data: Float32Array, hitAt: seconds }
  let job = 0;

  // three short source sounds, generated here (no files to download)
  function dry(kind) {
    const n = Math.round(RATE * 0.55);
    const d = new Float32Array(n);
    let seed = 7;
    const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      const env = Math.min(1, t / 0.006) * Math.exp(-t * (kind === 'snare' ? 16 : 6));
      if (kind === 'snare') {
        low += (noise() - low) * 0.55;
        d[i] = env * (low * 0.9 + Math.sin(2 * Math.PI * 190 * t) * 0.5);
      } else {
        const notes = kind === 'vocal' ? [220, 277.2, 329.6] : [130.8, 196, 311.1, 392];
        let v = 0;
        for (const f of notes) {
          const vib = kind === 'vocal' ? Math.sin(2 * Math.PI * 5.5 * t) * 0.9 : 0;
          for (let h = 1; h <= 9; h++) {
            // a soft "ah" formant for the vocal, a plain bright saw for the chord
            const hz = f * h;
            const gain = kind === 'vocal' ? Math.exp(-(((hz - 800) / 380) ** 2)) + 0.6 * Math.exp(-(((hz - 1200) / 420) ** 2)) + 0.12 / h : 1 / h;
            v += gain * Math.sin(2 * Math.PI * hz * t + vib * h);
          }
        }
        d[i] = env * v / notes.length;
      }
    }
    return d;
  }

  function normalize(d, peak) {
    let m = 0;
    for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
    if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= peak / m;
    return d;
  }

  const buffer = (off, data) => { const b = off.createBuffer(1, data.length, RATE); b.getChannelData(0).set(data); return b; };
  const run = (off, node) => { node.connect(off.destination); return off.startRendering().then((b) => b.getChannelData(0).slice()); };

  async function reverb(data, seconds) {
    const n = Math.round(RATE * seconds);
    const off = new OfflineAudioContext(1, n, RATE);
    const ir = new Float32Array(n);
    let seed = 99;
    for (let i = 0; i < n; i++) { seed = (seed * 16807) % 2147483647; ir[i] = ((seed / 1073741823.5) - 1) * Math.pow(1 - i / n, 2.2); }
    const conv = off.createConvolver();
    conv.buffer = buffer(off, ir);
    const src = off.createBufferSource();
    src.buffer = buffer(off, data);
    src.connect(conv);
    src.start();
    return normalize(await run(off, conv), 0.8);
  }

  // the character reshapes the reversed tail over its whole length
  function character(data, kind, seconds) {
    const off = new OfflineAudioContext(1, data.length, RATE);
    const src = off.createBufferSource();
    src.buffer = buffer(off, data);
    let out = src;
    const filter = (type, from, to, q = 0.8) => {
      const f = off.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(from, 0);
      f.frequency.exponentialRampToValueAtTime(to, seconds);
      out.connect(f);
      out = f;
    };
    if (kind === 'sweep') filter('lowpass', 180, 16000, 3);
    if (kind === 'dark') filter('lowpass', 700, 900);
    if (kind === 'hipass') filter('highpass', 5000, 40);
    if (kind === 'phone') { filter('highpass', 500, 500); filter('lowpass', 2800, 2800); }
    if (kind === 'drive') {
      const ws = off.createWaveShaper();
      ws.curve = Float32Array.from({ length: 2048 }, (_, i) => Math.tanh((i / 1023.5 - 1) * 9));
      out.connect(ws);
      out = ws;
    }
    src.start();
    return run(off, out).then((d) => normalize(d, 0.8));
  }

  async function build() {
    const mine = ++job;
    const seconds = Number(len.value);
    const amount = Number(fx.value) / 100;
    const hit = dry(state.sound);
    const tail = (await reverb(hit, seconds)).reverse();
    const wet = state.character === 'clean' ? tail : await character(tail, state.character, seconds);
    const n = tail.length;
    const data = new Float32Array(n); // ends right on the peak: no hit and no release after it
    for (let i = 0; i < n; i++) {
      // grows toward the end; the last 4 ms only avoid a click
      const fade = Math.min(1, i / (RATE * 0.03), (n - i) / (RATE * 0.004)) * Math.pow(i / n, 0.6);
      data[i] = (tail[i] * (1 - amount) + wet[i] * amount) * fade;
    }
    if (mine !== job) return null;
    riser = { data };
    draw(0);
    return riser;
  }

  function draw(progress) {
    const w = canvas.width = canvas.clientWidth * (window.devicePixelRatio || 1);
    const h = canvas.height = canvas.clientHeight * (window.devicePixelRatio || 1);
    const g = canvas.getContext('2d');
    if (!riser) return;
    const { data } = riser;
    const step = Math.max(2, Math.round(w / 220));
    const per = data.length / (w / step);
    for (let x = 0, k = 0; x < w; x += step, k++) {
      let m = 0;
      for (let i = Math.floor(k * per); i < Math.min(data.length, (k + 1) * per); i += 4) m = Math.max(m, Math.abs(data[i]));
      g.fillStyle = x / w < progress ? '#ffd9a8' : '#e8862c';
      const bar = Math.max(2, m * h * 0.95);
      g.fillRect(x, (h - bar) / 2, step - 1, bar);
    }
  }

  function stop() {
    if (source) { source.onended = null; source.stop(); source = null; }
    play.classList.remove('is-playing');
    play.querySelector('span').textContent = 'Listen';
  }

  async function listen() {
    if (source) { stop(); draw(0); return; }
    if (!ctx) ctx = new Ctx();
    ctx.resume();
    const r = riser || await build();
    if (!r) return;
    source = ctx.createBufferSource();
    source.buffer = buffer(ctx, r.data);
    source.connect(ctx.destination);
    const t0 = ctx.currentTime;
    const total = source.buffer.duration;
    source.start();
    play.classList.add('is-playing');
    play.querySelector('span').textContent = 'Stop';
    const me = source;
    const tick = () => {
      if (source !== me) return;
      draw((ctx.currentTime - t0) / total);
      requestAnimationFrame(tick);
    };
    tick();
    source.onended = () => { stop(); draw(0); };
  }

  const labels = () => {
    box.querySelector('[for="rv-len"] b').textContent = `${Number(len.value).toFixed(1)} s`;
    box.querySelector('[for="rv-fx"] b').textContent = `${fx.value}%`;
  };
  const changed = () => { stop(); riser = null; build(); };
  [len, fx].forEach((el) => { el.addEventListener('input', labels); el.addEventListener('change', changed); });
  box.querySelectorAll('[data-sound], [data-character]').forEach((b) => b.addEventListener('click', () => {
    const key = b.dataset.sound ? 'sound' : 'character';
    state[key] = b.dataset[key];
    box.querySelectorAll(`[data-${key}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    changed();
  }));
  play.addEventListener('click', listen);
  window.addEventListener('resize', () => draw(0));
  labels();
  // draw the first riser when the demo gets close to the screen
  new IntersectionObserver((entries, io) => { if (entries[0].isIntersecting) { io.disconnect(); build(); } }, { rootMargin: '300px' }).observe(box);
})();
