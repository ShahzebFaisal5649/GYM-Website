// The training log: saved routines, set-by-set logging with a rest timer, and volume over time.
import { $, $$, api, esc, nice, on, run, rows, empty, skeleton, toast, dialog, field, select, bars, lineChart, download } from "../ui.js";
import { EXERCISES, MUSCLES, nextWeight, toCsv } from "../rules.js";

export default async function log(main, ctx) {
  const key = `flex-session-${ctx.user.id}`;
  main.innerHTML = `<div class="title"><div><h1>Training log</h1><p>Tick each set as you do it. Your last session is shown beside every exercise.</p></div><button class="btn ghost" id="new-routine">New routine</button></div>
    <section class="panel"><h2>Routines</h2><div id="routines" class="routines">${skeleton()}</div></section>
    <section class="panel" id="session" hidden></section>
    <div class="two"><section class="panel"><h2>Sets this week by muscle</h2><div id="muscles"></div></section><section class="panel"><h2>Weight lifted, last 8 weeks</h2><div id="volume"></div></section></div>
    <section class="panel"><div class="head"><h2>Past sessions</h2><button class="btn ghost small" id="csv">Download every set</button></div><div id="history"></div></section>
    <section class="panel"><div class="head"><h2>Strength trend</h2><label class="inline">Exercise<select id="pick"></select></label></div><div id="trend" class="chart"></div></section>`;
  let data = { routines: [], last: {}, trend: {}, muscles: {}, weeks: [], history: [] }, live = null, rest = 0, timer = null;
  let restFor = Number(localStorage.getItem("flex-rest")) || 90;
  try { live = JSON.parse(localStorage.getItem(key)); } catch { live = null; }
  const save = () => live ? localStorage.setItem(key, JSON.stringify(live)) : localStorage.removeItem(key);

  const paintSession = () => {
    const box = $("#session");
    box.hidden = !live;
    if (!live) { clearInterval(timer); timer = null; return; }
    box.innerHTML = `<div class="head"><h2>${esc(live.name)}</h2><div class="clock"><b id="elapsed">0:00</b><span id="rest" role="timer"></span></div></div>
      <div class="restbar"><label class="inline">Rest between sets<select id="restlen">${[60, 90, 120, 180, 240].map((n) => `<option value="${n}" ${n === restFor ? "selected" : ""}>${n < 120 ? `${n} seconds` : `${n / 60} minutes`}</option>`).join("")}</select></label><button type="button" class="btn ghost small" data-rest="30">Add 30 s</button><button type="button" class="btn ghost small" data-rest="0">Skip rest</button></div>
      ${live.moves.map((m, i) => {
        const last = data.last[m.exercise];
        return `<div class="move"><div class="head"><h3>${esc(m.exercise)}</h3><small>${last ? `Last time, ${nice(last.day)}: ${last.sets.map((s) => `${s.weight}×${s.reps}`).join(", ")}` : "First time logging this"}</small></div>
          ${m.rows.map((r, n) => `<div class="set ${r.done ? "done" : ""}"><span>Set ${n + 1}</span><label>lb<input type="number" min="0" max="1500" step="any" value="${r.weight}" data-f="weight" data-m="${i}" data-s="${n}"></label><label>reps<input type="number" min="1" max="100" step="1" value="${r.reps}" data-f="reps" data-m="${i}" data-s="${n}"></label><button class="btn small ${r.done ? "" : "ghost"}" data-tick="${i}.${n}" aria-pressed="${r.done}">${r.done ? "Done" : "Tick"}</button></div>`).join("")}
          <button class="link" data-more="${i}">Add a set</button></div>`;
      }).join("")}
      <div class="actions"><button class="btn" id="finish">Finish and save</button><button class="btn ghost" id="discard">Discard</button></div>`;
    tick();
    timer ??= setInterval(tick, 1000);
  };
  const tick = () => {
    if (!live || !$("#elapsed")) return;
    const s = Math.floor((Date.now() - live.started) / 1000);
    $("#elapsed").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    const left = Math.ceil((rest - Date.now()) / 1000);
    if (left <= 0 && rest && $("#rest").textContent.startsWith("Rest ") && $("#rest").textContent !== "Rest over") navigator.vibrate?.(300);
    $("#rest").textContent = left > 0 ? `Rest ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : rest ? "Rest over" : "";
  };

  const start = (name, moves) => {
    live = {
      name, started: Date.now(),
      moves: moves.map((m) => {
        const last = data.last[m.exercise]?.sets, weight = nextWeight(last, m.reps) ?? 45;
        return { exercise: m.exercise, rows: Array.from({ length: m.sets }, () => ({ weight, reps: m.reps, done: false })) };
      }),
    };
    save();
    paintSession();
    $("#session").scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const starter = [
    { name: "Lower body", moves: [["Back squat", 3, 5], ["Romanian deadlift", 3, 8], ["Walking lunge", 2, 10], ["Hanging leg raise", 3, 10]] },
    { name: "Push", moves: [["Bench press", 3, 5], ["Overhead press", 3, 8], ["Incline dumbbell press", 3, 10], ["Triceps pushdown", 3, 12]] },
    { name: "Pull", moves: [["Deadlift", 3, 5], ["Barbell row", 3, 8], ["Lat pulldown", 3, 10], ["Barbell curl", 3, 10]] },
  ].map((r) => ({ name: r.name, moves: r.moves.map(([exercise, sets, reps]) => ({ exercise, sets, reps })) }));

  const paint = async () => {
    data = await api("/training");
    const card = (r, id) => `<article class="routine"><h3>${esc(r.name)}</h3><p>${r.moves.map((m) => `${esc(m.exercise)} ${m.sets}×${m.reps}`).join("<br>")}</p><div class="actions"><button class="btn small" data-start="${id}">Start</button>${id.startsWith("s") ? "<small>Starter</small>" : `<button class="link" data-drop="${id.slice(1)}">Delete</button>`}</div></article>`;
    $("#routines").innerHTML = data.routines.map((r) => card(r, `r${r.id}`)).join("") + starter.map((r, i) => card(r, `s${i}`)).join("");
    const top = Math.max(1, ...Object.values(data.muscles));
    $("#muscles").innerHTML = MUSCLES.map((m) => `<p class="muscle"><span>${m}</span><progress max="${top}" value="${data.muscles[m] || 0}"></progress><b>${data.muscles[m] || 0}</b></p>`).join("");
    $("#volume").innerHTML = data.weeks.some((w) => w.volume) ? bars(data.weeks.map((w, i) => ({ label: `${new Date(`${w.week}T12:00`).getDate()}`, title: `Week of ${nice(w.week)}`, value: w.volume, hot: i === data.weeks.length - 1 })), { label: "Weight lifted by week", unit: " lb" }) : empty("Finish a session and your weekly totals appear here.");
    const names = Object.keys(data.trend), chosen = names.includes($("#pick").value) ? $("#pick").value : names[0];
    $("#pick").innerHTML = names.map((n) => `<option ${n === chosen ? "selected" : ""}>${esc(n)}</option>`).join("") || "<option>No data</option>";
    trend();
    $("#history").innerHTML = rows(data.history.map((h) => `<details class="past"><summary><b>${esc(h.name)}</b><small>${nice(h.day)}, ${Math.round(h.seconds / 60)} min, ${h.volume.toLocaleString()} lb</small></summary>
      <ul>${h.moves.map((m) => `<li><span>${esc(m.exercise)}</span> ${m.sets.map((s) => `${s.weight}×${s.reps}`).join(", ")}</li>`).join("")}</ul><button class="btn small" data-again="${h.id}">Do it again</button></details>`), "Finished sessions are listed here.");
    paintSession();
  };
  const trend = () => {
    const points = data.trend[$("#pick").value] || [];
    $("#trend").innerHTML = points.length ? lineChart(points.map((p) => ({ value: p.e, label: nice(p.day) })), { label: "Estimated one-rep max", unit: "lb" }) : empty("Log sets to see your estimated one-rep max over time.");
  };

  $("#pick").onchange = trend;
  on($("#history"), "[data-again]", (t) => {
    const h = data.history.find((x) => x.id === +t.dataset.again);
    if (live?.moves.some((m) => m.rows.some((s) => s.done))) return toast("Finish or discard the session in progress first.", true);
    start(h.name, h.moves.map((m) => ({ exercise: m.exercise, sets: Math.min(10, m.sets.length), reps: Math.min(50, m.sets[0].reps) })));
  });
  $("#csv").onclick = () => run(async () => {
    const { rows: list } = await api("/training/export");
    if (!list.length) return toast("There are no sets to download yet.", true);
    download("flex-gym-sets.csv", toCsv([["Date", "Session", "Exercise", "Set", "Weight (lb)", "Reps"], ...list]), "text/csv");
  });
  on($("#routines"), "[data-start]", (t) => {
    const id = t.dataset.start, r = id.startsWith("s") ? starter[+id.slice(1)] : data.routines.find((x) => x.id === +id.slice(1));
    if (live?.moves.some((m) => m.rows.some((s) => s.done))) return toast("Finish or discard the session in progress first.", true);
    start(r.name, r.moves);
  });
  on($("#routines"), "[data-drop]", (t) => dialog("<h2>Delete this routine?</h2><p>Sessions you logged with it stay in your history.</p>", { ok: "Delete", danger: true, submit: async () => { await api(`/routines/${t.dataset.drop}`, { method: "DELETE" }); await paint(); } }));
  $("#session").addEventListener("input", (e) => {
    const { f, m, s } = e.target.dataset;
    if (f) { live.moves[m].rows[s][f] = e.target.value; save(); }
    if (e.target.id === "restlen") { restFor = Number(e.target.value); localStorage.setItem("flex-rest", restFor); }
  });
  on($("#session"), "[data-rest]", (t) => { const add = Number(t.dataset.rest); rest = add ? Math.max(rest, Date.now()) + add * 1000 : 0; tick(); });
  on($("#session"), "[data-tick]", (t) => {
    const [m, n] = t.dataset.tick.split(".").map(Number), row = live.moves[m].rows[n];
    if (!row.done && !(+row.weight >= 0 && +row.weight <= 1500 && row.weight !== "" && Number.isInteger(+row.reps) && +row.reps >= 1 && +row.reps <= 100)) return toast("Enter a weight and whole reps from 1 to 100.", true);
    row.done = !row.done;
    if (row.done) rest = Date.now() + restFor * 1000;
    save();
    paintSession();
  });
  on($("#session"), "[data-more]", (t) => { const list = live.moves[+t.dataset.more].rows; if (list.length < 10) list.push({ ...list.at(-1), done: false }); save(); paintSession(); });
  on($("#session"), "#discard", () => dialog("<h2>Discard this session?</h2><p>Nothing from it is saved.</p>", { ok: "Discard", danger: true, submit: async () => { live = null; save(); paintSession(); } }));
  on($("#session"), "#finish", async (t) => {
    const sets = live.moves.flatMap((m) => m.rows.filter((r) => r.done).map((r) => ({ exercise: m.exercise, weight: +r.weight, reps: +r.reps })));
    if (!sets.length) return toast("Tick at least one set before finishing.", true);
    t.disabled = true;
    await run(async () => {
      const r = await api("/sessions", { method: "POST", body: { name: live.name, seconds: Math.min(86400, Math.floor((Date.now() - live.started) / 1000)), sets } });
      live = null; rest = 0; save();
      toast(`${r.sets} ${r.sets === 1 ? "set" : "sets"}, ${r.volume.toLocaleString()} lb saved${r.records.length ? `. New record: ${r.records.join(", ")}` : ""}`);
      await paint();
    });
    t.disabled = false;
  });
  $("#new-routine").onclick = () => {
    const line = (i) => `<div class="trio">${select(`Exercise ${i + 1}`, `e${i}`, [["", i ? "None" : "Choose"], ...EXERCISES.map((e) => [e.name, `${e.name} (${e.muscle})`])])}${field("Sets", `s${i}`, 3, 'type="number" min="1" max="10"')}${field("Reps", `r${i}`, 8, 'type="number" min="1" max="50"')}</div>`;
    dialog(`<h2>New routine</h2>${field("Name", "name", "", 'maxlength="40" required')}${Array.from({ length: 6 }, (_, i) => line(i)).join("")}`, {
      submit: async (d) => {
        const moves = Array.from({ length: 6 }, (_, i) => ({ exercise: d[`e${i}`], sets: d[`s${i}`], reps: d[`r${i}`] })).filter((m) => m.exercise);
        await api("/routines", { method: "POST", body: { name: d.name, moves } });
        toast("Routine saved");
        await paint();
      },
    });
  };
  await run(paint);
}
