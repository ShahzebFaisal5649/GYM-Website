// FLEX GYM: browser storage, shared shell, dialogs. Data never leaves this browser.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nice = d => new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const clock = d => new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const P = (id, w = 700) => `https://images.unsplash.com/photo-${id}?w=${w}&q=78&auto=format&fit=crop`;
const PHOTO = { rack: '1534438327276-14e5300c3a48', strength: '1593079831268-3381b0db4a77', core: '1571019613454-1cb2f99b2d8b', lift: '1517836357463-d25dfeac3438', ropes: '1599058917212-d750089bc07e', floor: '1518611012118-696072aa579a' };

const CLASSES = {
  'Strength Training': { mins: 60, level: 'High', cap: 15, coach: 'John Smith', photo: PHOTO.strength, blurb: 'Compound lifts and progressive overload', days: [1, 3, 5], hour: 18, link: 'strength-training.html' },
  'Yoga Flow': { mins: 45, level: 'Low', cap: 20, coach: 'Sarah Johnson', photo: PHOTO.floor, blurb: 'Mobility, balance and breathing', days: [2, 4, 6], hour: 8 },
  'HIIT Cardio': { mins: 30, level: 'Very high', cap: 12, coach: 'Mike Torres', photo: PHOTO.ropes, blurb: 'Short intervals that raise your work capacity', days: [1, 2, 4, 6], hour: 19 },
};
const TRAINERS = [
  { name: 'John Smith', role: 'Strength and conditioning', years: 8, certs: 'NASM-CPT, CSCS', photo: PHOTO.ropes, hours: [9, 17] },
  { name: 'Sarah Johnson', role: 'Yoga and Pilates', years: 6, certs: 'RYT-500, PMA-CPT', photo: PHOTO.floor, hours: [8, 14] },
  { name: 'Mike Torres', role: 'HIIT and cardio', years: 5, certs: 'ACE-CPT, HIIT specialist', photo: PHOTO.core, hours: [11, 19] },
];
const PLANS = { Basic: [29, 23, 'For getting started', ['Full gym access', '2 classes a week', 'Locker room'], ['Personal training', 'Nutrition coaching', '24/7 access']],
  Premium: [59, 47, 'For regular training', ['Full gym access', 'Unlimited classes', 'Locker room', '1 PT session a month', 'Nutrition coaching'], ['24/7 access']],
  Elite: [99, 79, 'For serious athletes', ['Full gym access', 'Unlimited classes', 'Locker room and sauna', '4 PT sessions a month', 'Nutrition and meal plans', '24/7 access'], []] };

const profile = () => ({ name: 'Guest member', age: 28, height: 70, weight: 180, goal: 'muscle-gain', ...read('userProfile', {}) });
const progress = () => ({ weight: 180, bodyFat: 18, muscleMass: 140, steps: 0, heartRate: 0, history: [], ...read('progress', {}) });
const history_ = () => read('workoutHistory', []);
const bookings = () => read('myBookings', []).filter(b => b.id);

// first visit: clearly labelled sample history so charts and totals are not empty
if (!localStorage.getItem('gym_started')) {
  localStorage.setItem('gym_started', '1');
  if (!localStorage.getItem('progress')) {
    const h = Array.from({ length: 8 }, (_, i) => ({ weight: [188, 186, 186, 184, 183, 182, 181, 180][i], bodyFat: [22, 21.4, 21, 20.2, 19.6, 19, 18.4, 18][i], muscleMass: [134, 135, 135.5, 136.5, 137.5, 138, 139, 140][i], date: new Date(Date.now() - (7 - i) * 7 * 864e5).toLocaleDateString() }));
    write('progress', { weight: 180, bodyFat: 18, muscleMass: 140, steps: 6420, heartRate: 72, history: h });
    write('gym_sample', true);
  }
  if (!localStorage.getItem('workoutHistory')) {
    write('workoutHistory', [1, 3, 5, 8, 10, 12].map((ago, i) => ({ name: ['Full Body Blast', 'Strength Training', 'HIIT Cardio'][i % 3], at: Date.now() - ago * 864e5, calories: [480, 390, 320][i % 3], reps: [96, 72, 140][i % 3] })));
    write('gym_sample', true);
  }
}

function toast(msg, bad) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); document.body.append(box); }
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg; box.append(t);
  setTimeout(() => t.remove(), 3500);
}
function notify(msg) {
  write('notifications', [{ id: Date.now(), message: msg, read: false, time: new Date().toLocaleString() }, ...read('notifications', [])].slice(0, 25));
  bell();
}
function bell() {
  const n = read('notifications', []).filter(x => !x.read).length, b = $('#bell b');
  if (b) { b.textContent = n > 9 ? '9+' : n; b.hidden = !n; }
}
function dialog(html, onSubmit) {
  const d = $('#dlg');
  d.innerHTML = `<form method="dialog" novalidate>${html}</form>`;
  d.showModal();
  $('form', d).onsubmit = e => {
    if (e.submitter?.value === 'cancel' || !onSubmit) return;
    if (!e.target.checkValidity()) { e.preventDefault(); e.target.reportValidity(); return; }
    onSubmit(Object.fromEntries(new FormData(e.target)));
  };
}
const buttons = ok => `<div class="actions end"><button class="btn ghost" value="cancel">Cancel</button><button class="btn" value="ok">${ok}</button></div>`;
const num = (label, name, value, min, max, step = 'any') => `<label>${label}<input type="number" name="${name}" value="${value ?? ''}" min="${min}" max="${max}" step="${step}" required></label>`;
const GOALS = { 'fat-loss': 'Fat loss', 'muscle-gain': 'Muscle gain', maintenance: 'Maintenance', endurance: 'Endurance' };

function editProfile() {
  const p = profile();
  dialog(`<h2>Your profile</h2><label>Name<input name="name" value="${esc(p.name)}" required maxlength="40"></label>
    <div class="pair">${num('Age', 'age', p.age, 13, 100, 1)}${num('Height (in)', 'height', p.height, 36, 96)}</div>${num('Weight (lb)', 'weight', p.weight, 50, 600)}
    <label>Main goal<select name="goal">${Object.entries(GOALS).map(([k, v]) => `<option value="${k}" ${k === p.goal ? 'selected' : ''}>${v}</option>`).join('')}</select></label>${buttons('Save profile')}`,
    d => {
      const old = p.name, name = d.name.trim() || 'Guest member';
      write('userProfile', { name, age: +d.age, height: +d.height, weight: +d.weight, goal: d.goal });
      const board = read('classLeaderboard', {}); if (board[old] != null && old !== name) { board[name] = board[old]; delete board[old]; write('classLeaderboard', board); }
      write('communityPosts', read('communityPosts', []).map(x => x.user === old ? { ...x, user: name } : x));
      who(); document.dispatchEvent(new Event('profile')); toast('Profile saved');
    });
}
function who() {
  const p = profile();
  $('#me-name').textContent = p.name;
  $('#me-plan').textContent = `${localStorage.getItem('selectedPlan') || 'Basic'} member`;
}

const ANSWERS = [[/price|member|plan|cost/, 'Basic is $29, Premium $59 and Elite $99 a month, less if billed yearly. See Membership.'], [/trainer|coach|\bpt\b/, 'John coaches strength, Sarah yoga and Pilates, Mike HIIT. Book them on the Trainers page.'],
  [/class|yoga|hiit|schedule|book/, 'The weekly timetable is on the Classes page. You can cancel up to 2 hours before a class.'], [/meal|food|diet|nutrition|protein|calorie/, 'The Nutrition page works out a daily target from your profile and lets you log meals.'],
  [/plate|bar|load|1rm|max/, 'Use the bar loader on the Dashboard for plates, and the 1RM calculator on the Strength Training page.'], [/weight|bmi|progress|fat/, 'Log body measurements on the Progress page. There is a BMI calculator there too.'],
  [/hour|open|contact|where|phone/, 'Weekdays 5am to 11pm, Saturday 6am to 10pm, Sunday 7am to 8pm. More on the Contact page.'], [/workout|exercise|train/, 'Open the Workout Plan page and press Start on the guided player.']];
const NAV = [['index', 'Dashboard'], ['workout-plan', 'Workout plan'], ['strength-training', 'Strength'], ['classes', 'Classes'], ['nutrition', 'Nutrition'], ['progress-tracker', 'Progress'], ['community', 'Community'], ['trainers', 'Trainers'], ['pricing', 'Membership'], ['contact', 'Contact']];

function shell() {
  const page = document.body.dataset.page, main = $('#main');
  document.body.insertAdjacentHTML('afterbegin', `<a class="skip" href="#main">Skip to content</a>
    <aside id="side"><a class="logo" href="index.html">FLEX <span>GYM</span></a>
      <nav aria-label="Main">${NAV.map(([k, l]) => `<a href="${k}.html" ${k === page ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
      <button class="me" id="me"><b id="me-name"></b><small id="me-plan"></small><small>Edit profile</small></button></aside>
    <div id="shade"></div>
    <header id="top"><button class="btn ghost small" id="menu" aria-controls="side" aria-expanded="false">Menu</button><a class="logo" href="index.html">FLEX <span>GYM</span></a>
      <div class="actions"><button class="btn ghost small" id="help" aria-expanded="false" aria-controls="chat">Help</button><button class="btn ghost small" id="bell" aria-expanded="false">Alerts <b hidden></b></button><button class="btn ghost small" id="theme">Theme</button></div>
      <div id="inbox" hidden></div></header>`);
  main.insertAdjacentHTML('beforeend', `<footer>Demonstration gym. Trainers, prices and class times are sample content, and everything you enter stays in this browser.</footer>`);
  document.body.insertAdjacentHTML('beforeend', `<section id="chat" hidden aria-label="Gym help"><header><b>Gym help</b><small>Answers common questions</small></header><div id="log" aria-live="polite"><p>Ask about classes, trainers, membership, food or training.</p></div>
    <form><input aria-label="Your question" placeholder="Type a question" autocomplete="off"><button class="btn small">Ask</button></form></section>
    <dialog id="dlg"></dialog>`);
  const menu = open => { $('#side').classList.toggle('open', open); $('#shade').classList.toggle('on', open); $('#menu').setAttribute('aria-expanded', open); };
  $('#menu').onclick = () => menu(!$('#side').classList.contains('open'));
  $('#shade').onclick = () => menu(false);
  $('#me').onclick = () => { menu(false); editProfile(); };
  $('#theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('theme', t); document.dispatchEvent(new Event('theme')); };
  const inbox = $('#inbox');
  $('#bell').onclick = () => {
    inbox.hidden = !inbox.hidden; $('#bell').setAttribute('aria-expanded', !inbox.hidden);
    if (inbox.hidden) return;
    const list = read('notifications', []);
    inbox.innerHTML = list.map(n => `<p class="${n.read ? '' : 'new'}">${esc(n.message)}<small>${esc(n.time)}</small></p>`).join('') || '<p>No alerts yet.</p>';
    write('notifications', list.map(n => ({ ...n, read: true }))); bell();
  };
  document.addEventListener('click', e => { if (!e.target.closest('#inbox,#bell')) inbox.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { inbox.hidden = true; $('#chat').hidden = true; menu(false); } });
  $('#help').onclick = () => { const c = $('#chat'); c.hidden = !c.hidden; $('#help').setAttribute('aria-expanded', !c.hidden); if (!c.hidden) $('input', c).focus(); };
  $('#chat form').onsubmit = e => {
    e.preventDefault(); const input = $('input', e.target), q = input.value.trim(); if (!q) return; input.value = '';
    const a = ANSWERS.find(([re]) => re.test(q.toLowerCase()))?.[1] || 'I can only answer questions about classes, trainers, membership, food, training and opening hours.';
    $('#log').insertAdjacentHTML('beforeend', `<p class="q">${esc(q)}</p><p>${a}</p>`); $('#log').scrollTop = 1e6;
  };
  who(); bell();
}
document.documentElement.dataset.theme = localStorage.getItem('theme') === 'dark' ? 'dark' : 'light';
shell();
