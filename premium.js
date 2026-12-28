// Premium layer: runs before scripts.js so the chart has a history to draw on a first visit.
(() => {
  if (!localStorage.getItem('progress')) {
    const history = Array.from({ length: 8 }, (_, i) => ({
      weight: [188, 186, 186, 184, 183, 182, 181, 180][i], bodyFat: [22, 21.4, 21, 20.2, 19.6, 19, 18.4, 18][i], muscleMass: [134, 135, 135.5, 136.5, 137.5, 138, 139, 140][i],
      date: new Date(Date.now() - (7 - i) * 7 * 864e5).toLocaleDateString()
    }));
    localStorage.setItem('progress', JSON.stringify({ weight: 180, bodyFat: 18, muscleMass: 140, steps: 6420, heartRate: 72, history }));
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.addEventListener('DOMContentLoaded', () => {
    // inner page banners are the blocks with a photo set inline
    document.querySelectorAll('main [style*="images.unsplash.com"]').forEach(el => el.tagName !== 'IMG' && el.classList.add('fx-banner'));

    const hero = document.querySelector('.hero-section');
    if (hero) {
      const words = ['Strength', 'Yoga flow', 'HIIT cardio', 'Personal coaching', 'Nutrition', 'Progress tracking'];
      const line = words.map(w => `${w} &nbsp;✦&nbsp; `).join('').repeat(3);
      hero.insertAdjacentHTML('afterend', `<div class="fx-ticker" aria-hidden="true"><span>${line}${line}</span></div>`);
    }

    // spotlight that follows the pointer, reveal on scroll, count up
    document.addEventListener('pointermove', e => {
      const c = e.target.closest?.('.card, .stat-card'); if (!c) return;
      const r = c.getBoundingClientRect(); c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
    if (!still) {
      const io = new IntersectionObserver(list => list.forEach((x, i) => { if (!x.isIntersecting) return; setTimeout(() => x.target.classList.add('fx-in'), i * 70); io.unobserve(x.target); }), { threshold: .08 });
      document.querySelectorAll('main .card, main .stat-card').forEach(el => { el.classList.add('fx-reveal'); io.observe(el); });
      document.querySelectorAll('.stat-number').forEach(el => {
        const to = Number(el.textContent.replace(/,/g, '')); if (!to) return;
        const t0 = performance.now();
        const tick = t => { const k = Math.min(1, (t - t0) / 1100); el.textContent = Math.round(to * (1 - (1 - k) ** 3)).toLocaleString(); if (k < 1) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
    }
    player(document.getElementById('fx-player'));
  });

  function player(box) {
    if (!box) return;
    const P = 'https://images.unsplash.com/photo-';
    const moves = [['Barbell squat', '4 sets of 8, chest up, drive through your heels', '1534438327276-14e5300c3a48'], ['Push press', '4 sets of 8, brace then drive the bar overhead', '1571019613454-1cb2f99b2d8b'],
      ['Battle ropes', '30 seconds hard, 15 seconds easy', '1517836357463-d25dfeac3438'], ['Deadlift', '3 sets of 6, flat back, bar close to the body', '1599058917212-d750089bc07e'], ['Stretch and breathe', 'Slow nose breathing, loosen hips and shoulders', '1518611012118-696072aa579a']];
    const $ = s => box.querySelector(s), ring = $('.fx-ring circle + circle');
    let i = 0, left = 45, timer = null;
    $('.fx-steps').innerHTML = moves.map(() => '<i></i>').join('');
    const paint = () => {
      const [name, cue, photo] = moves[i];
      $('h4').textContent = name; $('p').textContent = cue; $('small').textContent = `Exercise ${i + 1} of ${moves.length}`;
      $('.bg').style.backgroundImage = `url('${P}${photo}?w=1200&q=80')`;
      $('.fx-ring b').textContent = left; ring.style.strokeDashoffset = 327 * (1 - left / 45);
      box.querySelectorAll('.fx-steps i').forEach((d, n) => d.classList.toggle('on', n <= i));
      $('.go').textContent = timer ? 'Pause' : 'Start';
    };
    const go = n => { i = (n + moves.length) % moves.length; left = 45; paint(); };
    $('.go').addEventListener('click', () => {
      if (timer) { clearInterval(timer); timer = null; } else timer = setInterval(() => { if (--left < 0) go(i + 1); else paint(); }, 1000);
      paint();
    });
    $('.next').addEventListener('click', () => go(i + 1));
    $('.prev').addEventListener('click', () => go(i - 1));
    paint();
  }
})();
