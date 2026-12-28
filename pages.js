// Page logic, picked by <body data-page>
const root = document.body.dataset.page;
const on = (sel, type, fn) => $(sel)?.addEventListener(type, fn);
const rows = (list, empty) => list.join('') || `<p class="muted">${empty}</p>`;

function nextClasses(name, count = 6) {
  const out = [], now = new Date();
  for (let i = 0; i < 14; i++) for (const [n, c] of Object.entries(CLASSES)) {
    if (name && n !== name) continue;
    const d = new Date(now); d.setDate(d.getDate() + i); d.setHours(c.hour, 0, 0, 0);
    if (!c.days.includes(d.getDay()) || d <= now) continue;
    const id = `${n}|${day(d)}`, taken = (d.getDate() * 7 + n.length) % (c.cap - 2), mine = bookings().some(b => b.id === id);
    out.push({ id, name: n, at: d.getTime(), mine, spots: c.cap - taken - (mine ? 1 : 0), ...c });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, count);
}
const sessionRow = s => `<div class="item"><div><b>${s.name}</b><small>${nice(s.at)} at ${clock(s.at)}, ${s.mins} min with ${s.coach}</small></div>
  <span class="muted">${s.spots} spots</span>${s.mine ? `<button class="btn ghost small" data-cancel="${s.id}">Cancel</button>` : `<button class="btn small" data-book="${s.id}" ${s.spots < 1 ? 'disabled' : ''}>${s.spots < 1 ? 'Full' : 'Book'}</button>`}</div>`;
function book(id) {
  const s = nextClasses(null, 100).find(x => x.id === id); if (!s || s.mine) return;
  dialog(`<h2>Book ${s.name}</h2><p>${nice(s.at)} at ${clock(s.at)} with ${s.coach}. You can cancel up to 2 hours before it starts.</p>${buttons('Confirm booking')}`, () => {
    write('myBookings', [{ id: s.id, type: 'class', name: s.name, at: s.at }, ...bookings()]);
    const board = read('classLeaderboard', {}), me = profile().name; board[me] = (board[me] || 0) + 1; write('classLeaderboard', board);
    notify(`${s.name} booked for ${nice(s.at)} at ${clock(s.at)}.`); toast('Booked. See you there.'); document.dispatchEvent(new Event('bookings'));
  });
}
function cancel(id) {
  const b = bookings().find(x => x.id === id); if (!b) return;
  if (b.at - Date.now() < 2 * 36e5) return toast('It starts in under 2 hours, so it can no longer be cancelled.', true);
  write('myBookings', bookings().filter(x => x.id !== id));
  if (b.type === 'class') { const board = read('classLeaderboard', {}), me = profile().name; if (board[me]) board[me]--; write('classLeaderboard', board); }
  toast('Booking cancelled'); document.dispatchEvent(new Event('bookings'));
}
const myBookings = () => rows(bookings().filter(b => b.at > Date.now()).sort((a, b) => a.at - b.at).map(b => `<div class="item"><div><b>${esc(b.name)}</b><small>${nice(b.at)} at ${clock(b.at)}</small></div><button class="btn ghost small" data-cancel="${esc(b.id)}">Cancel</button></div>`), 'Nothing booked yet.');
document.addEventListener('click', e => {
  const b = e.target.closest('[data-book]'), c = e.target.closest('[data-cancel]');
  if (b) book(b.dataset.book);
  if (c) cancel(c.dataset.cancel);
});

function bookTrainer(name) {
  const t = TRAINERS.find(x => x.name === name); if (!t) return;
  const slots = [];
  for (let i = 1; slots.length < 8 && i < 10; i++) { const d = new Date(); d.setDate(d.getDate() + i); if (d.getDay()) for (const h of t.hours) { d.setHours(h, 0, 0, 0); if (!bookings().some(b => b.id === `${name}|${d.getTime()}`)) slots.push(d.getTime()); } }
  dialog(`<h2>Session with ${name}</h2><label>Time<select name="at">${slots.slice(0, 8).map(s => `<option value="${s}">${nice(s)} at ${clock(s)}</option>`).join('')}</select></label>
    <label>Notes (optional)<textarea name="notes" rows="2" maxlength="200" placeholder="Goals or injuries to know about"></textarea></label>${buttons('Book session')}`, d => {
    write('myBookings', [{ id: `${name}|${d.at}`, type: 'trainer', name: `Session with ${name}`, at: +d.at, notes: d.notes }, ...bookings()]);
    notify(`Session with ${name} booked for ${nice(+d.at)} at ${clock(+d.at)}.`); toast('Session booked'); document.dispatchEvent(new Event('bookings'));
  });
}

function logWorkout(name, calories, reps) {
  write('workoutHistory', [{ name, at: Date.now(), calories, reps }, ...history_()]);
  notify(`${name} logged: about ${calories} kcal.`); toast('Workout saved to your history');
}

const oneRm = (w, r) => r === 1 ? w : w * (1 + r / 30); // Epley estimate
const lifts = () => read('gym_lifts', []);
const records = () => Object.values(lifts().reduce((m, l) => { const e = oneRm(l.weight, l.reps); if (!m[l.lift] || e > m[l.lift].e) m[l.lift] = { ...l, e }; return m; }, {}));

const pages = {
  index() {
    const paint = () => {
      const h = history_(), week = h.filter(x => Date.now() - x.at < 7 * 864e5);
      const stats = [['Workouts, last 7 days', week.length], ['Calories, last 7 days', week.reduce((s, x) => s + x.calories, 0).toLocaleString()], ['Upcoming bookings', bookings().filter(b => b.at > Date.now()).length], ['Personal records', records().length]];
      $('#stats').innerHTML = stats.map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
      $('#sample').hidden = !read('gym_sample', false);
      $('#upcoming').innerHTML = nextClasses(null, 4).map(sessionRow).join('');
      const earned = [['First week', '3 workouts in 7 days', week.length, 3], ['Regular', '20 workouts logged', h.length, 20], ['Calorie count', '10,000 kcal logged', h.reduce((s, x) => s + x.calories, 0), 10000], ['Record holder', '3 lifts with a record', records().length, 3]];
      $('#achievements').innerHTML = earned.map(([n, d, v, goal]) => `<div class="item"><div><b>${n}</b><small>${d}</small></div><span class="${v >= goal ? 'good' : 'muted'}">${v >= goal ? 'Earned' : `${Math.min(v, goal).toLocaleString()} / ${goal.toLocaleString()}`}</span></div>`).join('');
    };
    on('#fresh', 'click', () => { if (!confirm('Remove the sample history and start with an empty log?')) return; write('workoutHistory', history_().filter(x => Date.now() - x.at < 36e5)); localStorage.removeItem('progress'); write('gym_sample', false); paint(); });
    document.addEventListener('bookings', paint); paint();
    loader();
  },

  'workout-plan'() {
    const moves = [['Barbell squat', '4 sets of 8. Chest up, drive through the heels.', PHOTO.lift], ['Push press', '4 sets of 8. Brace, then drive the bar overhead.', PHOTO.strength], ['Battle ropes', '30 seconds hard, 15 seconds easy.', PHOTO.ropes], ['Deadlift', '3 sets of 6. Flat back, bar close.', PHOTO.lift], ['Core and stretch', 'Slow nose breathing. Loosen hips and shoulders.', PHOTO.core]];
    let i = 0, left = 45, tick = null;
    const paint = () => {
      const [name, cue, photo] = moves[i];
      $('#move-img').src = P(photo, 900); $('#move-img').alt = name; $('#move').textContent = name; $('#cue').textContent = cue;
      $('#move-n').textContent = `Exercise ${i + 1} of ${moves.length}`; $('#left').textContent = left; $('#bar').value = 45 - left;
      $('#go').textContent = tick ? 'Pause' : 'Start';
    };
    const go = n => { i = (n + moves.length) % moves.length; left = 45; paint(); };
    on('#go', 'click', () => { if (tick) { clearInterval(tick); tick = null; } else tick = setInterval(() => { if (--left < 0) go(i + 1); else paint(); }, 1000); paint(); });
    on('#prev', 'click', () => go(i - 1)); on('#next', 'click', () => go(i + 1)); paint();

    let reps = 0, secs = 3600, run = null, ran = 0;
    const kcal = () => Math.round(ran * 0.14 + reps * 0.5);
    const show = () => {
      $('#reps').textContent = reps; $('#kcal').textContent = kcal();
      $('#timer').textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
      $('#start').textContent = run ? 'Pause' : ran ? 'Resume' : 'Start';
      const rate = ran >= 30 ? reps / (ran / 60) : null;
      $('#intensity').textContent = rate == null ? 'Run the timer for 30 seconds to see your pace.' : `${rate.toFixed(0)} reps a minute: ${rate > 20 ? 'high' : rate > 10 ? 'moderate' : 'easy'} pace.`;
    };
    const stop = () => { clearInterval(run); run = null; };
    on('#start', 'click', () => { if (run) stop(); else run = setInterval(() => { secs--; ran++; if (secs <= 0) { stop(); toast('Time is up. Good session.'); } show(); }, 1000); show(); });
    on('#reset', 'click', () => { stop(); reps = ran = 0; secs = 3600; show(); });
    on('#rep', 'click', () => { reps++; show(); });
    let last = 0;
    const motion = e => { const a = e.accelerationIncludingGravity; if (a && Math.hypot(a.x, a.y, a.z) > 16 && Date.now() - last > 900) { last = Date.now(); reps++; show(); } };
    on('#motion', 'change', async e => {
      if (!e.target.checked) return removeEventListener('devicemotion', motion);
      if (!window.DeviceMotionEvent || (DeviceMotionEvent.requestPermission && await DeviceMotionEvent.requestPermission() !== 'granted')) { e.target.checked = false; return toast('Motion sensing is not available here.', true); }
      addEventListener('devicemotion', motion);
    });
    const hist = () => $('#history').innerHTML = rows(history_().slice(0, 6).map(x => `<div class="item"><div><b>${esc(x.name)}</b><small>${x.at ? nice(x.at) : esc(x.timestamp)}</small></div><span>${x.calories} kcal</span><span class="muted">${x.reps || 0} ${x.reps === 1 ? 'rep' : 'reps'}</span></div>`), 'No workouts yet. Finish one to see it here.');
    on('#done', 'click', () => { if (!ran && !reps) return toast('Start the timer or count a rep first.', true); logWorkout('Full Body Blast', kcal(), reps); stop(); reps = ran = 0; secs = 3600; show(); hist(); });

    const kit = [['Treadmill', 3], ['Bench press', 2], ['Dumbbell set', 5], ['Squat rack', 0]];
    const gear = () => { const held = read('gym_kit', {}); $('#kit').innerHTML = kit.map(([n, free]) => { const mine = held[n] === day(); return `<div class="item"><div><b>${n}</b><small>${free - mine > 0 ? `${free - mine} free today` : mine ? 'Reserved for you' : 'Fully booked today'}</small></div><button class="btn small ${mine ? 'ghost' : ''}" data-kit="${n}" ${!free ? 'disabled' : ''}>${mine ? 'Release' : 'Reserve'}</button></div>`; }).join(''); };
    on('#kit', 'click', e => { const n = e.target.dataset.kit; if (!n) return; const held = read('gym_kit', {}); if (held[n] === day()) delete held[n]; else { held[n] = day(); notify(`${n} reserved for today.`); } write('gym_kit', held); gear(); });

    const pr = progress();
    $('#suggest').textContent = pr.bodyFat > 20 ? 'Your body fat is above 20%. Add a HIIT class or two this week.' : pr.muscleMass < 145 ? 'You are building muscle. Keep the compound lifts heavy and hit your protein target.' : 'Numbers look balanced. Keep the current split and recovery days.';
    show(); hist(); gear();
  },

  classes() {
    let filter = 'all';
    const paint = () => {
      $('#schedule').innerHTML = rows(nextClasses(filter === 'all' ? null : filter, 8).map(sessionRow), 'No sessions.');
      $('#mine').innerHTML = myBookings();
      const me = profile().name, board = { 'Alex Kim (sample)': 15, 'Maria Santos (sample)': 12, ...read('classLeaderboard', {}) };
      board[me] ||= 0;
      $('#board').innerHTML = Object.entries(board).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, c], i) => `<div class="item"><span class="rank">${i + 1}</span><div><b class="${n === me ? 'accent' : ''}">${esc(n)}</b></div><span>${c} classes</span></div>`).join('');
    };
    $('#types').innerHTML = Object.entries(CLASSES).map(([n, c]) => `<article class="tile"><img src="${P(c.photo, 500)}" alt="${n}" loading="lazy"><h3>${n}</h3><p>${c.blurb}. ${c.mins} minutes, ${c.level.toLowerCase()} intensity, ${c.coach}.</p><div class="actions"><button class="btn small" data-filter="${n}">Show times</button>${c.link ? `<a href="${c.link}">Class details</a>` : ''}</div></article>`).join('');
    $('#filters').innerHTML = ['all', ...Object.keys(CLASSES)].map(n => `<button class="pill" data-filter="${n}" aria-pressed="${n === 'all'}">${n === 'all' ? 'All classes' : n}</button>`).join('');
    document.addEventListener('click', e => { const f = e.target.closest('[data-filter]'); if (!f) return; filter = f.dataset.filter; $$('#filters .pill').forEach(p => p.setAttribute('aria-pressed', p.dataset.filter === filter)); paint(); if (f.classList.contains('btn')) $('#filters').scrollIntoView({ behavior: 'smooth' }); });
    document.addEventListener('bookings', paint); document.addEventListener('profile', paint); paint();
  },

  'strength-training'() {
    const paint = () => {
      $('#times').innerHTML = nextClasses('Strength Training', 4).map(sessionRow).join('');
      $('#records').innerHTML = rows(records().map(r => `<div class="item"><div><b>${esc(r.lift)}</b><small>${r.weight} lb × ${r.reps}, ${nice(r.at)}</small></div><span>${Math.round(r.e)} lb</span><a href="index.html?load=${Math.round(r.e * 0.75 / 5) * 5}#loader" title="Load 75% on the bar">Load 75%</a></div>`), 'Log a set above to start your record list.');
    };
    on('#rm', 'submit', e => {
      e.preventDefault(); const f = e.target, w = +f.weight.value, r = +f.reps.value;
      if (!(w > 0 && w <= 1000 && r >= 1 && r <= 12)) return toast('Enter a weight and 1 to 12 reps.', true);
      const est = oneRm(w, r), before = records().find(x => x.lift === f.lift.value)?.e || 0;
      write('gym_lifts', [...lifts(), { lift: f.lift.value, weight: w, reps: r, at: Date.now() }]);
      $('#rm-out').innerHTML = `<p>Estimated one-rep max <b>${Math.round(est)} lb</b>${est > before ? ' <span class="good">New record</span>' : ''}</p><table><tr><th>Effort</th><th>Weight</th><th>Typical reps</th></tr>${[[90, 3], [80, 8], [70, 12]].map(([pc, reps]) => `<tr><td>${pc}%</td><td>${Math.round(est * pc / 500) * 5} lb</td><td>about ${reps}</td></tr>`).join('')}</table>`;
      paint();
    });
    document.addEventListener('bookings', paint); paint();
  },

  nutrition() {
    const today = () => { const n = read('nutrition', {}); return n.date === day() ? { meals: [], ...n } : { date: day(), water: 0, meals: [] }; };
    const target = () => {
      const p = profile(), bmr = 10 * p.weight * 0.4536 + 6.25 * p.height * 2.54 - 5 * p.age - 78;
      return { kcal: Math.round((bmr * 1.5 + ({ 'fat-loss': -400, 'muscle-gain': 300 }[p.goal] || 0)) / 50) * 50, protein: Math.round(p.weight * (p.goal === 'maintenance' ? 0.65 : 0.8)) };
    };
    const MENU = { 'fat-loss': [['Breakfast', 'Oats with berries and chia', 320, 14], ['Lunch', 'Chicken salad with avocado', 420, 38], ['Dinner', 'Steamed salmon and vegetables', 380, 34], ['Snack', 'Apple and almond butter', 180, 5]],
      'muscle-gain': [['Breakfast', 'Protein pancakes with banana', 520, 35], ['Lunch', 'Beef and brown rice bowl', 650, 45], ['Dinner', 'Salmon, quinoa and spinach', 580, 42], ['Snack', 'Greek yoghurt and granola', 280, 18]],
      maintenance: [['Breakfast', 'Greek yoghurt and fruit', 360, 22], ['Lunch', 'Turkey and avocado wrap', 470, 30], ['Dinner', 'Chicken stir-fry and rice', 440, 36], ['Snack', 'Nuts and dark chocolate', 210, 6]],
      endurance: [['Breakfast', 'Banana oat smoothie and eggs', 450, 28], ['Lunch', 'Pasta with turkey ragu', 580, 38], ['Dinner', 'Chicken and sweet potato', 520, 40], ['Snack', 'Cereal bar and electrolytes', 240, 8]] };
    const paint = () => {
      const n = today(), t = target(), kcal = n.meals.reduce((s, m) => s + m.kcal, 0), prot = n.meals.reduce((s, m) => s + m.protein, 0);
      $('#meters').innerHTML = [['Calories', kcal, t.kcal, 'kcal'], ['Protein', prot, t.protein, 'g'], ['Water', n.water, 3, 'L']].map(([l, v, max, u]) => `<div class="panel"><h3>${l}</h3><p class="big">${v.toLocaleString()} <small>of ${max.toLocaleString()} ${u}</small></p><progress max="${max}" value="${Math.min(v, max)}"></progress></div>`).join('');
      $('#meals').innerHTML = rows(n.meals.map((m, i) => `<div class="item"><div><b>${esc(m.name)}</b><small>${m.protein} g protein</small></div><span>${m.kcal} kcal</span><button class="link" data-del="${i}">Remove</button></div>`), 'Nothing logged today.');
      const goal = profile().goal;
      $('#goal').textContent = GOALS[goal].toLowerCase();
      $('#plan').innerHTML = MENU[goal].map((m, i) => `<div class="item"><div><b>${m[1]}</b><small>${m[0]}, ${m[3]} g protein</small></div><span>${m[2]} kcal</span><button class="btn ghost small" data-eat="${i}">Log</button></div>`).join('');
    };
    const add = (name, kcal, protein) => { const n = today(); n.meals.push({ name, kcal, protein }); write('nutrition', n); paint(); toast(`${name} logged`); };
    on('#meal', 'submit', e => { e.preventDefault(); const f = e.target, name = f.food.value.trim(), k = +f.kcal.value, pr = +f.protein.value || 0; if (!name || !(k > 0 && k <= 5000) || pr < 0 || pr > 300) return toast('Enter a meal name and calories between 1 and 5000.', true); add(name, Math.round(k), Math.round(pr)); f.reset(); });
    on('#plan', 'click', e => { const i = e.target.dataset.eat; if (i != null) { const m = MENU[profile().goal][i]; add(m[1], m[2], m[3]); } });
    on('#meals', 'click', e => { const i = e.target.dataset.del; if (i != null) { const n = today(); n.meals.splice(i, 1); write('nutrition', n); paint(); } });
    const water = d => { const n = today(); n.water = Math.max(0, Math.round((n.water + d) * 10) / 10); write('nutrition', n); paint(); };
    on('#water-add', 'click', () => water(0.25)); on('#water-less', 'click', () => water(-0.25));
    document.addEventListener('profile', paint); paint();
  },

  'progress-tracker'() {
    let metric = 'weight';
    const M = { weight: ['Body weight', 'lb'], bodyFat: ['Body fat', '%'], muscleMass: ['Muscle mass', 'lb'] };
    const chart = h => {
      if (!h.length) return '<p class="muted">No entries yet. Add your first measurement.</p>';
      const v = h.map(e => e[metric]), lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * 0.15 || 1, W = 640, H = 240;
      const x = i => 46 + (h.length === 1 ? (W - 60) / 2 : i * (W - 66) / (h.length - 1)), y = n => 14 + (hi + pad - n) / (hi - lo + pad * 2) * (H - 44);
      return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${M[metric][0]} over time, from ${v[0]} to ${v.at(-1)} ${M[metric][1]}">
        ${[0, 1, 2, 3].map(i => { const n = lo - pad + (hi - lo + pad * 2) * i / 3; return `<line x1="46" x2="${W - 10}" y1="${y(n)}" y2="${y(n)}"/><text x="0" y="${y(n) + 4}">${n.toFixed(0)}</text>`; }).join('')}
        <polyline points="${v.map((n, i) => `${x(i)},${y(n)}`).join(' ')}"/>${v.map((n, i) => `<circle cx="${x(i)}" cy="${y(n)}" r="4"><title>${h[i].date}: ${n} ${M[metric][1]}</title></circle>`).join('')}
        <text x="46" y="${H - 6}">${h[0].date}</text><text x="${W - 10}" y="${H - 6}" text-anchor="end">${h.at(-1).date}</text></svg>`;
    };
    const paint = () => {
      const p = progress(), h = p.history, first = h[0] || p, goal = read('fitnessGoal', null);
      $('#now').innerHTML = Object.entries(M).map(([k, [l, u]]) => { const d = +(p[k] - first[k]).toFixed(1); return `<div><b>${h.length ? p[k] : '–'} <small>${u}</small></b><span>${l}${h.length > 1 ? `, ${d > 0 ? '+' : ''}${d} since start` : ''}</span></div>`; }).join('');
      $('#chart').innerHTML = chart(h);
      $$('[data-metric]').forEach(b => b.setAttribute('aria-pressed', b.dataset.metric === metric));
      $('#entries').innerHTML = rows(h.map((e, i) => `<div class="item"><div><b>${e.date}</b><small>${e.bodyFat}% fat, ${e.muscleMass} lb muscle</small></div><span>${e.weight} lb</span><button class="link" data-del="${i}">Delete</button></div>`).reverse(), 'No entries.');
      // progress is measured from the first entry, in whichever direction the target lies
      const pct = (start, now, to) => start === to ? (now === to ? 100 : 0) : Math.round(Math.min(1, Math.max(0, (now - start) / (to - start))) * 100);
      $('#goal-view').innerHTML = goal ? [['Weight', 'weight', goal.targetWeight, 'lb'], ['Body fat', 'bodyFat', goal.targetBodyFat, '%']].map(([l, k, to, u]) => `<p>${l}: ${p[k]} to ${to} ${u} <b>${pct(first[k], p[k], to)}%</b></p><progress max="100" value="${pct(first[k], p[k], to)}"></progress>`).join('') : '<p class="muted">Set a target to see how far along you are.</p>';
      $('#steps').textContent = p.steps.toLocaleString(); $('#hr').textContent = p.heartRate ? `${p.heartRate} bpm` : 'not logged';
    };
    const save = p => { write('progress', p); paint(); };
    on('#measure', 'submit', e => {
      e.preventDefault(); const f = e.target, w = +f.weight.value, b = +f.fat.value, m = +f.muscle.value;
      if (!(w >= 50 && w <= 600 && b >= 2 && b <= 70 && m >= 30 && m < w)) return toast('Check the numbers: muscle mass must be less than body weight.', true);
      const p = progress(); p.history.push({ weight: w, bodyFat: b, muscleMass: m, date: new Date().toLocaleDateString() });
      save({ ...p, weight: w, bodyFat: b, muscleMass: m }); f.reset(); toast('Measurement saved');
    });
    on('#metrics', 'click', e => { if (e.target.dataset.metric) { metric = e.target.dataset.metric; paint(); } });
    on('#entries', 'click', e => { const i = e.target.dataset.del; if (i == null) return; const p = progress(); p.history.splice(i, 1); const l = p.history.at(-1); save(l ? { ...p, weight: l.weight, bodyFat: l.bodyFat, muscleMass: l.muscleMass } : p); });
    on('#export', 'click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['date,weight_lb,body_fat_pct,muscle_lb\n' + progress().history.map(e => `${e.date},${e.weight},${e.bodyFat},${e.muscleMass}`).join('\n')], { type: 'text/csv' })); a.download = 'progress.csv'; a.click(); URL.revokeObjectURL(a.href); });
    on('#wear', 'submit', e => { e.preventDefault(); const s = +e.target.steps.value, h = +e.target.hr.value; if (!(s >= 0 && s <= 100000) || (h && !(h >= 30 && h <= 220))) return toast('Check the step count and heart rate.', true); save({ ...progress(), steps: s, heartRate: h }); e.target.reset(); toast('Saved'); });
    on('#bmi', 'submit', e => { e.preventDefault(); const w = +e.target.weight.value, h = +e.target.height.value; if (!(w > 0 && h > 0)) return toast('Enter weight and height.', true); const v = 703 * w / (h * h); $('#bmi-out').innerHTML = `<p class="big">${v.toFixed(1)}</p><p>${v < 18.5 ? 'Underweight' : v < 25 ? 'Healthy range' : v < 30 ? 'Overweight' : 'Obese'} range. BMI does not separate muscle from fat.</p>`; });
    on('#target', 'submit', e => { e.preventDefault(); const w = +e.target.weight.value, b = +e.target.fat.value; if (!(w >= 50 && w <= 600 && b >= 2 && b <= 70)) return toast('Enter both targets.', true); write('fitnessGoal', { targetWeight: w, targetBodyFat: b }); paint(); toast('Goal saved'); });
    const pf = profile(); $('#bmi').weight.value = progress().weight; $('#bmi').height.value = pf.height;
    paint();
  },

  community() {
    let kind = 'all';
    const posts = () => read('communityPosts', []);
    const CH = [['squat', '30-day squat challenge', 30], ['steps', '10,000 steps a day', 30], ['water', 'Hydration week', 7]];
    const paint = () => {
      const me = profile().name, list = posts().filter(p => kind === 'all' || p.kind === kind);
      $('#feed').innerHTML = rows(list.map(p => `<article class="post"><span class="avatar">${esc(p.user.slice(0, 1).toUpperCase())}</span><div><p><b>${esc(p.user)}</b> <small>${esc(p.timestamp)}${p.kind ? ', ' + { pr: 'Record', tip: 'Tip', win: 'Win' }[p.kind] : ''}</small></p><p class="text">${esc(p.content)}</p>
        <div class="actions"><button class="link" data-like="${p.id}" aria-pressed="${!!p.likedBy?.includes(me)}">${p.likedBy?.includes(me) ? 'Liked' : 'Like'} (${p.likes || 0})</button><button class="link" data-copy="${p.id}">Copy text</button><a class="link" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(p.content)}">Share on X</a>${p.user === me ? `<button class="link" data-del="${p.id}">Delete</button>` : ''}</div></div></article>`), 'No posts here yet. Write the first one.');
      const ch = read('gym_challenges', {});
      $('#challenges').innerHTML = CH.map(([k, n, len]) => { const d = ch[k]; const done = d?.length || 0; return `<div class="challenge"><p><b>${n}</b><small>${d ? `${done} of ${len} days` : `${len} days`}</small></p><progress max="${len}" value="${done}"></progress><button class="btn small ${d ? 'ghost' : ''}" data-ch="${k}" ${d?.includes(day()) || done >= len ? 'disabled' : ''}>${!d ? 'Join' : done >= len ? 'Complete' : d.includes(day()) ? 'Done today' : 'Check in today'}</button></div>`; }).join('');
    };
    on('#compose', 'submit', e => {
      e.preventDefault(); const f = e.target, content = f.content.value.trim(); if (!content) return toast('Write something first.', true);
      write('communityPosts', [{ id: Date.now(), user: profile().name, kind: f.kind.value, content, likes: 0, likedBy: [], timestamp: new Date().toLocaleString() }, ...posts()]);
      f.reset(); paint(); toast('Posted');
    });
    on('#kind', 'change', e => { kind = e.target.value; paint(); });
    on('#feed', 'click', e => {
      const d = e.target.dataset, all = posts(), me = profile().name;
      if (d.like) { const p = all.find(x => x.id === +d.like); p.likedBy ||= []; p.likedBy = p.likedBy.includes(me) ? p.likedBy.filter(u => u !== me) : [...p.likedBy, me]; p.likes = p.likedBy.length; write('communityPosts', all); }
      else if (d.del) write('communityPosts', all.filter(x => x.id !== +d.del));
      else if (d.copy) { navigator.clipboard.writeText(all.find(x => x.id === +d.copy).content).then(() => toast('Copied'), () => toast('Copying is blocked in this browser.', true)); return; }
      else return;
      paint();
    });
    on('#challenges', 'click', e => { const k = e.target.dataset.ch; if (!k) return; const ch = read('gym_challenges', {}); if (!ch[k]) ch[k] = []; else ch[k].push(day()); write('gym_challenges', ch); paint(); });
    document.addEventListener('profile', paint); paint();
  },

  trainers() {
    const wanted = new URLSearchParams(location.search).get('book');
    $('#people').innerHTML = TRAINERS.map(t => `<article class="tile ${t.name === wanted ? 'picked' : ''}"><img src="${P(t.photo, 500)}" alt="${t.name}'s training area"><h3>${t.name}</h3><p>${t.role}. ${t.years} years coaching. ${t.certs}.</p><button class="btn small" data-trainer="${t.name}">Book a session</button></article>`).join('');
    const paint = () => $('#mine').innerHTML = myBookings();
    on('#people', 'click', e => { if (e.target.dataset.trainer) bookTrainer(e.target.dataset.trainer); });
    document.addEventListener('bookings', paint); paint();
    if (wanted) bookTrainer(wanted);
  },

  pricing() {
    let yearly = read('gym_yearly', false);
    const paint = () => {
      const mine = localStorage.getItem('selectedPlan') || 'Basic';
      $('#plans').innerHTML = Object.entries(PLANS).map(([n, [m, y, note, has, not]]) => `<article class="plan ${n === 'Premium' ? 'main' : ''}"><h2>${n}</h2><p>${note}</p><p class="big">$${yearly ? y : m} <small>a month</small></p><p class="muted">${yearly ? `$${y * 12} billed once a year, saving $${(m - y) * 12}` : 'Billed monthly'}</p>
        <ul>${has.map(x => `<li>${x}</li>`).join('')}${not.map(x => `<li class="no"><s>${x}</s><span class="sr"> not included</span></li>`).join('')}</ul><button class="btn ${n === mine ? 'ghost' : ''}" data-plan="${n}" ${n === mine ? 'disabled' : ''}>${n === mine ? 'Your plan' : `Choose ${n}`}</button></article>`).join('');
      $$('[data-bill]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.bill === 'year') === yearly));
    };
    on('#billing', 'click', e => { if (e.target.dataset.bill) { yearly = e.target.dataset.bill === 'year'; write('gym_yearly', yearly); paint(); } });
    on('#plans', 'click', e => { const n = e.target.dataset.plan; if (!n) return; dialog(`<h2>Switch to ${n}</h2><p>This is a demonstration, so no payment is taken.</p>${buttons('Switch plan')}`, () => { localStorage.setItem('selectedPlan', n); who(); paint(); notify(`Your membership is now ${n}.`); toast(`You are on ${n}`); }); });
    paint();
  },

  contact() {
    on('#send', 'submit', e => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
      if (!d.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim()) || d.message.trim().length < 10) return toast('Add your name, a valid email and at least 10 characters.', true);
      write('contactMessages', [...read('contactMessages', []), { ...d, timestamp: new Date().toLocaleString() }]);
      e.target.reset(); toast('Saved in this browser. The demo does not send email.');
    });
  },
};

// bar loader: plates per side for a target weight, drawn in 2D and in 3D
function loader() {
  const SETS = { lb: { bar: 45, step: 5, plates: [[45, '#2456a6'], [35, '#d9a21b'], [25, '#2f7d4a'], [10, '#d9d6cc'], [5, '#2b2b2b'], [2.5, '#8a8d91']] }, kg: { bar: 20, step: 2.5, plates: [[25, '#b8321f'], [20, '#2456a6'], [15, '#d9a21b'], [10, '#2f7d4a'], [5, '#d9d6cc'], [2.5, '#2b2b2b'], [1.25, '#8a8d91']] } };
  const f = $('#load'), stage = $('#stage');
  let scene = null, current = [];
  const paint = () => {
    const unit = f.unit.value, set = SETS[unit], want = Math.min(unit === 'kg' ? 320 : 700, Math.max(0, +f.weight.value || 0));
    let side = (want - set.bar) / 2; current = [];
    for (const [w, c] of set.plates) while (side >= w - 1e-9 && current.length < 8) { current.push({ w, c, big: w / set.plates[0][0] }); side -= w; }
    const total = set.bar + 2 * current.reduce((s, p) => s + p.w, 0);
    $('#load-out').innerHTML = want < set.bar ? `The empty bar weighs ${set.bar} ${unit}.` : `<b>${total} ${unit}</b> on a ${set.bar} ${unit} bar.${total !== want ? ` Closest you can load below ${want}.` : ''} Each side: ${current.map(p => p.w).join(' + ') || 'no plates'}.`;
    $('#flat').innerHTML = current.map(p => `<i style="height:${40 + 60 * Math.sqrt(p.big)}px;background:${p.c}"><span>${p.w}</span></i>`).join('');
    scene?.load(current);
  };
  const asked = +new URLSearchParams(location.search).get('load');
  if (asked) f.weight.value = asked;
  f.addEventListener('input', e => { if (e.target.name === 'unit') f.weight.value = f.unit.value === 'kg' ? 100 : 225; paint(); });
  f.addEventListener('submit', e => e.preventDefault());
  on('#load', 'click', e => { const d = +e.target.dataset.bump; if (d) { f.weight.value = Math.max(SETS[f.unit.value].bar, (+f.weight.value || 0) + d * SETS[f.unit.value].step * 2); paint(); } });
  paint();
  new IntersectionObserver(([x], io) => { if (!x.isIntersecting) return; io.disconnect(); import('./barbell3d.js').then(m => { scene = m.mount(stage); scene.load(current); }).catch(() => stage.hidden = true); }).observe(stage);
}
pages[root]?.();
