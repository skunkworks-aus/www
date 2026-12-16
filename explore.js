// Explore Skunkworks: as the reader scrolls, Skunkie's layers pull apart (--xp-split), the stack turns
// (--xp-turn), the section in view picks which layer leads and what the pointer labels say,
// and at the end he snaps back together.
(() => {
  const page = document.querySelector('.explore');
  const journey = document.querySelector('.xp-journey');
  const stage = document.querySelector('.xp-stage');
  if (!page || !journey || !stage) return;
  const chapters = [...document.querySelectorAll('.xp-chapter')];
  const labels = [...stage.querySelectorAll('.xp-label b')];
  const count = stage.querySelector('.xp-count b');
  const steps = [...document.querySelectorAll('.xp-trail a')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => t * t * (3 - 2 * t);
  let current = -1, queued = false;

  const show = i => {
    if (i === current) return;
    current = i;
    const ch = chapters[i];
    const n = Number(ch.dataset.chapter);
    stage.dataset.chapter = String(n);
    chapters.forEach((c, k) => c.classList.toggle('is-on', k === i));
    const words = (ch.dataset.labels || '').split('|');
    labels.forEach((b, k) => { b.textContent = words[k] || ''; });
    stage.classList.toggle('has-labels', n >= 1);
    count.textContent = String(Math.min(n, 4)).padStart(2, '0');
    steps.forEach(a => {
      const k = Number(a.dataset.step);
      a.classList.toggle('is-on', k === n);
      a.classList.toggle('is-done', k < n);
      if (k === n) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
  };

  const update = () => {
    queued = false;
    const box = journey.getBoundingClientRect();
    const total = box.height - innerHeight;
    const p = clamp(-box.top / Math.max(1, total));
    // Which section is nearest the middle of the screen
    const focus = innerWidth <= 800 ? innerHeight * .62 : innerHeight / 2;
    let best = 0, bestDist = Infinity;
    chapters.forEach((c, k) => {
      const r = c.getBoundingClientRect();
      const d = Math.abs(r.top + Math.min(r.height / 2, innerHeight * .25) - focus);
      if (d < bestDist) { bestDist = d; best = k; }
    });
    show(best);
    if (calm) return;
    // Apart over the first part of the journey, back together over the last section
    const last = chapters[chapters.length - 1].getBoundingClientRect();
    const together = clamp((innerHeight - last.top) / innerHeight);
    const split = ease(clamp(p / 0.12)) * (1 - ease(together));
    const turn = (p * 60 - 25) * (1 - together);
    page.style.setProperty('--xp-split', split.toFixed(3));
    page.style.setProperty('--xp-turn', turn.toFixed(2));
    page.style.setProperty('--xp-p', p.toFixed(3));
    page.style.setProperty('--xp-bar', box.top < 0 && box.bottom > innerHeight ? '1' : '0');
  };
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', request, {passive: true});
  addEventListener('resize', request);
  update();

  // Cursor glow and a gentle 3D tilt on the scene cards (mouse and trackpad only)
  if (calm || !matchMedia('(pointer: fine)').matches) return;
  addEventListener('pointermove', e => {
    page.style.setProperty('--mx', e.clientX + 'px');
    page.style.setProperty('--my', e.clientY + 'px');
  }, {passive: true});
  document.querySelectorAll('.xp-card').forEach(card => {
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      card.style.setProperty('--ry', (x * 10).toFixed(2) + 'deg');
      card.style.setProperty('--rx', (-y * 10).toFixed(2) + 'deg');
    });
    card.addEventListener('pointerleave', () => { card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); });
  });
})();
