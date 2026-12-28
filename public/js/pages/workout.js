import { $, $$, api, esc, photo, day, nice, dialog, field, numField, on, run, toast, rows, empty, skeleton, onSubmit } from "../ui.js";

const PHOTOS = ["1517836357463-d25dfeac3438", "1593079831268-3381b0db4a77", "1599058917212-d750089bc07e", "1517836357463-d25dfeac3438", "1571019613454-1cb2f99b2d8b"];
const DEFAULT = { id: 0, name: "Full Body Blast", note: "60 minutes, high intensity.", moves: [
  { name: "Barbell squat", cue: "4 sets of 8. Chest up, drive through the heels." }, { name: "Push press", cue: "4 sets of 8. Brace, then drive the bar overhead." },
  { name: "Battle ropes", cue: "30 seconds hard, 15 seconds easy." }, { name: "Deadlift", cue: "3 sets of 6. Flat back, bar close." }, { name: "Core and stretch", cue: "Slow nose breathing. Loosen hips and shoulders." }] };

export default async function workout(main, ctx) {
  main.innerHTML = `<div class="title"><div><h1>Workout plan</h1><p id="about">${DEFAULT.name}. ${DEFAULT.note}</p></div><label class="inline">Plan<select id="plan"><option value="0">${DEFAULT.name}</option></select></label></div>
  <section class="player"><img id="move-img" src="" alt=""><div><small id="move-n"></small><h2 id="move"></h2><p id="cue"></p>
    <p class="count"><b id="left">45</b> seconds</p><progress id="bar" max="45" value="0"></progress>
    <div class="actions"><button class="btn light" id="prev">Back</button><button class="btn" id="go">Start</button><button class="btn light" id="next">Next</button></div></div></section>
  <div class="two">
    <section class="panel"><h2>Session tracker</h2><div class="stats"><div><b id="timer">60:00</b><span>Time left</span></div><div><b id="reps">0</b><span>Reps</span></div><div><b id="kcal">0</b><span>Estimated kcal</span></div></div>
      <p id="intensity" class="muted"></p>
      <div class="actions"><button class="btn" id="start">Start</button><button class="btn ghost" id="rep">Add a rep</button><button class="btn ghost" id="reset">Reset</button><button class="btn" id="done">Finish and save</button></div>
      <label class="check"><input type="checkbox" id="motion"> Count reps from phone movement</label>
      <h3>Tempo beat</h3><div class="actions"><button class="btn ghost small" id="beat" aria-pressed="false">Play beat</button><label class="inline">Beats a minute<input id="bpm" type="number" min="40" max="200" value="100"></label></div></section>
    <section class="panel"><h2>From your numbers</h2><p id="suggest" class="muted">Loading</p><h3>Equipment</h3><p>Dumbbells (5 to 50 lb), resistance bands, mat, pull-up bar.</p><h3>Reserve for today</h3><div id="kit">${skeleton()}</div></section>
  </div>
  <section class="panel"><div class="head"><h2>Workout history</h2><button class="btn ghost small" id="manual">Log a past workout</button></div><div id="history">${skeleton()}</div></section>`;

  let plans = [DEFAULT], plan = DEFAULT, i = 0, left = 45, tick = null;
  const paint = () => {
    const m = plan.moves[i];
    const src = photo(PHOTOS[i % PHOTOS.length], 900);
    if ($("#move-img").getAttribute("src") !== src) $("#move-img").src = src;
    $("#move-img").alt = m.name;
    $("#move").textContent = m.name;
    $("#cue").textContent = m.cue;
    $("#move-n").textContent = `Exercise ${i + 1} of ${plan.moves.length}`;
    $("#left").textContent = left;
    $("#bar").value = 45 - left;
    $("#go").textContent = tick ? "Pause" : "Start";
  };
  const go = (n) => { i = (n + plan.moves.length) % plan.moves.length; left = 45; paint(); };
  $("#go").onclick = () => { if (tick) { clearInterval(tick); tick = null; } else tick = setInterval(() => { if (--left < 0) go(i + 1); else paint(); }, 1000); paint(); };
  $("#prev").onclick = () => go(i - 1);
  $("#next").onclick = () => go(i + 1);
  $("#plan").onchange = (e) => { plan = plans.find((p) => p.id === +e.target.value) || DEFAULT; $("#about").textContent = `${plan.name}. ${plan.id ? `Written by ${plan.author || "your coach"}. ${plan.note}` : plan.note}`; go(0); };
  paint();

  let reps = 0, secs = 3600, timer = null, ran = 0;
  const kcal = () => Math.round(ran * 0.14 + reps * 0.5);
  const show = () => {
    $("#reps").textContent = reps;
    $("#kcal").textContent = kcal();
    $("#timer").textContent = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
    $("#start").textContent = timer ? "Pause" : ran ? "Resume" : "Start";
    const rate = ran >= 30 ? reps / (ran / 60) : null;
    $("#intensity").textContent = rate == null ? "Run the timer for 30 seconds to see your pace." : `${rate.toFixed(0)} reps a minute: ${rate > 20 ? "high" : rate > 10 ? "moderate" : "easy"} pace.`;
  };
  const stop = () => { clearInterval(timer); timer = null; };
  $("#start").onclick = () => { if (timer) stop(); else timer = setInterval(() => { secs--; ran++; if (secs <= 0) { stop(); toast("Time is up. Good session."); } show(); }, 1000); show(); };
  $("#reset").onclick = () => { stop(); reps = ran = 0; secs = 3600; show(); };
  $("#rep").onclick = () => { reps++; show(); };
  let lastMove = 0;
  const motion = (e) => { const a = e.accelerationIncludingGravity; if (a && Math.hypot(a.x, a.y, a.z) > 16 && Date.now() - lastMove > 900) { lastMove = Date.now(); reps++; show(); } };
  $("#motion").onchange = async (e) => {
    if (!e.target.checked) return removeEventListener("devicemotion", motion);
    if (!window.DeviceMotionEvent || (DeviceMotionEvent.requestPermission && (await DeviceMotionEvent.requestPermission()) !== "granted")) { e.target.checked = false; return toast("Motion sensing is not available on this device.", true); }
    addEventListener("devicemotion", motion);
  };

  // A metronome made in the browser, for pacing sets.
  let audio = null, beat = null;
  $("#beat").onclick = () => {
    if (beat) { clearInterval(beat); beat = null; } else {
      audio ??= new AudioContext();
      const bpm = Math.min(200, Math.max(40, +$("#bpm").value || 100));
      const click = () => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.15, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.08); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.09); };
      click();
      beat = setInterval(click, 60000 / bpm);
    }
    $("#beat").textContent = beat ? "Stop beat" : "Play beat";
    $("#beat").setAttribute("aria-pressed", !!beat);
  };

  const history = async () => {
    const d = await api("/workouts");
    plans = [DEFAULT, ...d.plans];
    $("#plan").innerHTML = plans.map((p) => `<option value="${p.id}" ${p.id === plan.id ? "selected" : ""}>${esc(p.name)}</option>`).join("");
    $("#history").innerHTML = rows(d.workouts.map((x) => `<div class="item"><div><b>${esc(x.name)}</b><small>${nice(x.created_at)}${x.notes ? `. ${esc(x.notes)}` : ""}</small></div><span>${x.calories} kcal</span><span class="muted">${x.reps} ${x.reps === 1 ? "rep" : "reps"}</span><button class="link" data-del="${x.id}">Delete</button></div>`), "No workouts yet. Finish one to see it here.");
  };
  $("#done").onclick = async () => {
    if (!ran && !reps) return toast("Start the timer or count a rep first.", true);
    if (await run(() => api("/workouts", { method: "POST", body: { name: plan.name, calories: kcal(), reps, seconds: ran } }), "Workout saved to your history")) {
      stop(); reps = ran = 0; secs = 3600; show(); await history();
    }
  };
  $("#manual").onclick = () => dialog(`<h2>Log a workout</h2>${field("What did you do?", "name", "", 'maxlength="60" required')}<div class="pair">${numField("Calories", "calories", 300, 0, 5000, 1)}${numField("Reps", "reps", 0, 0, 10000, 1)}</div><label>Notes<textarea name="notes" rows="2" maxlength="300"></textarea></label>`,
    { submit: async (d) => { await api("/workouts", { method: "POST", body: { ...d, seconds: 0 } }); toast("Saved"); await history(); } });
  on($("#history"), "[data-del]", async (t) => { await run(() => api(`/workouts/${t.dataset.del}`, { method: "DELETE" })); await history(); });

  const kit = async () => {
    const { items } = await api(`/equipment?day=${day()}`);
    $("#kit").innerHTML = rows(items.map((e) => { const free = e.total - e.taken; return `<div class="item"><div><b>${esc(e.name)}</b><small>${e.mine ? "Reserved for you" : free > 0 ? `${free} free today` : "All reserved today"}</small></div><button class="btn small ${e.mine ? "ghost" : ""}" data-kit="${e.id}" ${!e.mine && free <= 0 ? "disabled" : ""}>${e.mine ? "Release" : "Reserve"}</button></div>`; }), "No equipment can be reserved yet.");
  };
  on($("#kit"), "[data-kit]", async (t) => { t.disabled = true; await run(() => api(`/equipment/${t.dataset.kit}`, { method: "POST", body: { day: day() } })); await kit(); });

  show();
  await Promise.all([history(), kit(), api(`/progress?day=${day()}`).then((p) => {
    const last = p.history.at(-1);
    $("#suggest").textContent = !last ? "Add a body measurement on the Progress page for a suggestion that fits you." : last.fat > 20 ? "Your body fat is above 20%. Add a HIIT class or two this week." : last.muscle / last.weight < 0.75 ? "You are building muscle. Keep the compound lifts heavy and hit your protein target." : "Numbers look balanced. Keep the current split and recovery days.";
  })]);
}
