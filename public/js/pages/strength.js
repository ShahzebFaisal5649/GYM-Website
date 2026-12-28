import { $, api, esc, photo, nice, on, run, rows, empty, skeleton, onSubmit, toast } from "../ui.js";
import { LIFTS } from "../rules.js";
import { sessionRow, bookingActions } from "../booking.js";

export default async function strength(main, ctx) {
  const today = [["Back squat", "4 sets of 8. Quads, glutes, hamstrings"], ["Deadlift", "3 sets of 6. Posterior chain"], ["Bench press", "4 sets of 10. Chest, triceps, shoulders"], ["Pull-up or lat pulldown", "3 sets of 10. Back, biceps"], ["Core circuit", "3 rounds of plank, dead bug and Pallof press"]];
  main.innerHTML = `<div class="title"><div><h1>Strength and conditioning</h1><p>Compound lifts, clean technique and a little more weight over time.</p></div><a class="btn ghost" href="classes.html">All classes</a></div>
    <section class="panel towers"><div class="head"><h2>Your records, stacked</h2><small>One plate for every 45 lb of estimated one-rep max. Drag to turn.</small></div><div id="towers"><img hidden src="${photo("1517836357463-d25dfeac3438", 1200)}" alt="Lifter setting up a deadlift"></div><div class="legend" id="legend"></div></section>
    <div class="two">
      <section class="panel" data-reveal><h2>One-rep max</h2><p class="muted">Enter a hard set to estimate your maximum (Epley formula).</p>
        <form id="rm" novalidate><label>Lift<select name="lift">${LIFTS.map((l) => `<option>${l}</option>`).join("")}</select></label>
        <div class="pair"><label>Weight (lb)<input name="weight" type="number" min="1" max="1000" step="any"></label><label>Reps<input name="reps" type="number" min="1" max="12" step="1"></label></div><button class="btn">Estimate and log</button></form><div id="rm-out" aria-live="polite"></div></section>
      <section class="panel" data-reveal><h2>Your records</h2><div id="records">${skeleton()}</div><h3>Recent sets</h3><div id="sets"></div></section>
      <section class="panel" data-reveal><h2>Today's lifts</h2>${today.map(([n, d], i) => `<div class="item"><span class="rank">${i + 1}</span><div><b>${n}</b><small>${d}</small></div></div>`).join("")}<h3>Bring</h3><p>Water, a towel, flat shoes, and gloves if you like them.</p></section>
      <section class="panel" data-reveal><h2>Book the class</h2><div id="times">${skeleton()}</div></section>
    </div>`;
  let towers = null, best = [];
  const paint = async () => {
    const d = await api("/lifts");
    best = d.records;
    towers?.load(best);
    $("#legend").innerHTML = LIFTS.map((l) => { const r = best.find((x) => x.lift === l); return `<div><b>${r ? `${Math.round(r.e)} lb` : "Not yet"}</b><span>${l}</span></div>`; }).join("");
    $("#records").innerHTML = rows(best.map((r) => `<div class="item"><div><b>${esc(r.lift)}</b><small>${r.weight} lb × ${r.reps}, ${nice(r.created_at)}</small></div><span>${Math.round(r.e)} lb</span><a href="dashboard.html?load=${Math.round((r.e * 0.75) / 5) * 5}" title="Put 75% on the bar">Load 75%</a></div>`), "Log a set to start your record list.");
    $("#sets").innerHTML = rows(d.history.slice(0, 6).map((l) => `<div class="item"><div><b>${esc(l.lift)}</b><small>${nice(l.created_at)}</small></div><span>${l.weight} lb × ${l.reps}</span><button class="link" data-del="${l.id}">Delete</button></div>`), "No sets logged.");
  };
  const times = async () => {
    const site = await api("/site");
    const list = site.sessions.filter((s) => /strength/i.test(s.name)).slice(0, 4);
    $("#times").innerHTML = list.map((s) => sessionRow(s)).join("") || empty("No strength classes are scheduled. See all classes for what is on.");
  };
  onSubmit($("#rm"), async (f, form) => {
    const w = +f.weight, r = +f.reps;
    if (!(w > 0 && w <= 1000 && Number.isInteger(r) && r >= 1 && r <= 12)) return toast("Enter a weight and 1 to 12 reps.", true);
    const res = await api("/lifts", { method: "POST", body: f });
    $("#rm-out").innerHTML = `<p>Estimated one-rep max <b>${Math.round(res.estimate)} lb</b>${res.record ? ' <span class="good">New record</span>' : ""}</p><table><tr><th>Effort</th><th>Weight</th><th>Typical reps</th></tr>${[[90, 3], [80, 8], [70, 12]].map(([pc, reps]) => `<tr><td>${pc}%</td><td>${Math.round((res.estimate * pc) / 500) * 5} lb</td><td>about ${reps}</td></tr>`).join("")}</table>`;
    await paint();
  });
  on($("#sets"), "[data-del]", async (t) => { await run(() => api(`/lifts/${t.dataset.del}`, { method: "DELETE" })); await paint(); });
  bookingActions($("#times"), ctx, times);
  import("../three/towers.js").then((m) => { towers = m.mount($("#towers")); towers.load(best); }).catch(() => { $("#towers img").hidden = false; });
  await Promise.all([paint(), times()]);
}
