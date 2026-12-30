import { $, $$, api, esc, statRow, countUp, empty, skeleton, bars, on, day, nice, clock, reduced } from "../ui.js";
import { BARS, plates, warmups } from "../rules.js";
import { sessionRow, bookingRow, bookingActions } from "../booking.js";

export default async function dashboard(main, ctx) {
  const first = ctx.user.name.split(" ")[0];
  const hour = new Date().getHours();
  main.innerHTML = `<div class="title"><div><h1>Good ${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}, ${esc(first)}</h1><p>Your week at a glance.</p></div></div>
    ${ctx.user.can_claim ? `<section class="notice">This gym has no administrator yet. If you run it, enter the setup code in <a href="account.html">Account settings</a>.</section>` : ""}
    <section class="hero"><img src="img/dumbbells.jpg" alt="A row of dumbbells">
      <div><h2>Today's session</h2><p>Five moves, timed, with a rep counter. Or open a plan your coach wrote for you.</p><div class="actions"><a class="btn" href="workout-plan.html">Start today's workout</a><a class="btn light" href="checkin.html">Show my pass</a></div></div></section>
    <div id="stats">${skeleton(1)}</div>
    <section class="panel loader" data-reveal><div><h2>Load the bar</h2><p class="muted">Enter a target and see which plates go on each side.</p>
      <form id="load" class="loadform"><label>Target weight<input type="number" name="weight" value="225" min="0" max="700" step="any"></label>
        <label>Units<select name="unit"><option value="lb">Pounds</option><option value="kg">Kilograms</option></select></label>
        <div class="actions"><button type="button" class="btn ghost small" data-bump="-1">Lighter</button><button type="button" class="btn ghost small" data-bump="1">Heavier</button></div></form>
      <p id="load-out" aria-live="polite"></p><div id="warm" class="warm"></div></div><div><div id="stage"></div><figure class="flat"><div id="flat"></div><figcaption>One side of the bar, inside to outside, drawn to scale.</figcaption></figure></div></section>
    <div class="two"><section class="panel" data-reveal><h2>Your bookings</h2><div id="mine">${skeleton()}</div></section><section class="panel" data-reveal><h2>Calories, last 4 weeks</h2><div id="activity">${skeleton()}</div></section></div>
    <div class="two"><section class="panel" data-reveal><h2>Next classes</h2><div id="upcoming">${skeleton(4)}</div></section><section class="panel" data-reveal><h2>Achievements</h2><div id="achievements">${skeleton(4)}</div></section></div>`;
  loader(main);

  const paint = async () => {
    const d = await api("/dashboard");
    $("#stats").innerHTML = statRow([["Workouts, last 7 days", d.stats.week], ["Calories, last 7 days", d.stats.week_calories], ["Upcoming bookings", d.bookings.length], ["Personal records", d.records.length]]);
    countUp($("#stats"));
    $("#mine").innerHTML = d.bookings.slice(0, 5).map(bookingRow).join("") || empty("Nothing booked yet.", '<a class="btn small" href="classes.html">Find a class</a>');
    const weeks = [3, 2, 1, 0].map((ago) => {
      const inWeek = d.activity.filter((a) => Math.floor((Date.now() - Date.parse(a.created_at)) / (7 * 864e5)) === ago);
      return { label: ago ? `${ago} wk ago` : "This week", value: inWeek.reduce((s, a) => s + a.calories, 0), hot: !ago };
    });
    $("#activity").innerHTML = d.activity.length ? bars(weeks, { label: "Calories burned by week", unit: " kcal" }) : empty("Log a workout and your weeks appear here.", '<a class="btn small" href="workout-plan.html">Start training</a>');
    $("#upcoming").innerHTML = d.next.map((s) => sessionRow(s)).join("") || empty("No classes are scheduled this week.");
    const earned = [["First week", "3 workouts in 7 days", d.stats.week, 3], ["Regular", "20 workouts logged", d.stats.total, 20], ["Calorie count", "10,000 kcal logged", d.stats.calories, 10000], ["Record holder", "3 lifts with a record", d.records.length, 3]];
    $("#achievements").innerHTML = earned.map(([n, about, v, goal]) => `<div class="item"><div><b>${n}</b><small>${about}</small><progress max="${goal}" value="${Math.min(v, goal)}"></progress></div><span class="${v >= goal ? "good" : "muted"}">${v >= goal ? "Earned" : `${v.toLocaleString()} / ${goal.toLocaleString()}`}</span></div>`).join("");
  };
  bookingActions(main, ctx, paint);
  await paint();
}

// A side view of one sleeve, to the proportions of a real bar and bumper plates (millimetres).
function drawing(list, unit) {
  const Y = 250, sizes = list.map((p) => (p.big >= 0.3 ? [450, 24 + 42 * p.big] : [(0.085 + 0.36 * p.big) * 2000, 18 + 50 * p.big]));
  const room = sizes.reduce((n, s) => n + s[1] + 3, 0), squeeze = Math.min(1, 370 / (room || 1));
  let x = 250;
  const plates = list.map((p, i) => {
    const [d, width] = sizes[i], w = width * squeeze, at = x;
    x += w + 3;
    const low = i % 2 ? 40 : 0;
    return `<g class="p" style="--i:${i}"><rect x="${at}" y="${Y - d / 2}" width="${w}" height="${d}" rx="${Math.min(9, w / 3)}" fill="${p.c}" stroke="#000" stroke-opacity=".45" stroke-width="2"/>
      <path d="M${at + 2} ${Y - d / 2 + 14}h${w - 4}M${at + 2} ${Y + d / 2 - 14}h${w - 4}" stroke="#fff" stroke-opacity=".2" stroke-width="2"/>
      <path class="lead" d="M${at + w / 2} ${Y + d / 2 + 6}V${505 + low}"/><text x="${at + w / 2}" y="${545 + low}">${p.w}</text></g>`;
  }).join("");
  const end = Math.max(x + 70, 665);
  return `<svg viewBox="0 0 700 600" role="img" aria-label="One side of the bar: ${list.map((p) => `${p.w} ${unit}`).join(", ") || "no plates"}">
    <rect class="shaft" x="30" y="${Y - 14}" width="180" height="28"/><rect class="metal" x="210" y="${Y - 38}" width="30" height="76" rx="5"/><rect class="metal" x="240" y="${Y - 31}" width="10" height="62"/>
    <rect class="metal" x="250" y="${Y - 25}" width="${Math.min(end, 670) - 250}" height="50" rx="6"/>${plates}
    ${list.length ? `<rect class="clip" x="${x}" y="${Y - 46}" width="26" height="92" rx="7"/>` : ""}
    <text class="bar" x="40" y="${Y - 34}">${BARS[unit].bar} ${unit} bar</text></svg>`;
}

// Plates per side for a target weight, drawn flat and in 3D.
function loader(main) {
  const f = $("#load"), box = $("#stage");
  let scene = null, current = [];
  const show = (p, unit) => {
    current = p.list;
    $("#flat").innerHTML = drawing(current, unit);
    scene?.load(current, unit);
  };
  const paint = () => {
    const unit = f.unit.value, p = plates(f.weight.value, unit), ramp = warmups(f.weight.value, unit);
    $("#warm").innerHTML = ramp.length ? `<h3>Warm-up to ${p.total} ${unit}</h3><p class="muted">Tap a set to put it on the bar.</p><ol>${ramp.map((s) => `<li><button type="button" data-warm="${s.total}" aria-pressed="${s.share === 1}"><b>${s.total} ${unit}</b><span>${s.reps ? `${s.reps} reps` : "Work sets"}</span><small>${s.list.map((x) => x.w).join(" + ") || "Empty bar"}</small></button></li>`).join("")}</ol>` : "";
    $("#load-out").innerHTML = p.want < p.bar ? `The empty bar weighs ${p.bar} ${unit}.` : `<b>${p.total} ${unit}</b> on a ${p.bar} ${unit} bar.${p.total !== p.want ? ` Closest you can load below ${p.want}.` : ""} Each side: ${p.list.map((x) => x.w).join(" + ") || "no plates"}.`;
    show(p, unit);
  };
  on($("#warm"), "[data-warm]", (t) => {
    $$("#warm button").forEach((b) => b.setAttribute("aria-pressed", b === t));
    show(plates(t.dataset.warm, f.unit.value), f.unit.value);
    // On a phone the bar is below the list: bring it into view.
    if (innerWidth <= 1060) box.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
  });
  const asked = +new URLSearchParams(location.search).get("load");
  if (asked) f.weight.value = asked;
  f.addEventListener("input", (e) => { if (e.target.name === "unit") f.weight.value = f.unit.value === "kg" ? 100 : 225; paint(); });
  f.addEventListener("submit", (e) => e.preventDefault());
  on(f, "[data-bump]", (t) => {
    const set = BARS[f.unit.value];
    f.weight.value = Math.min(set.max, Math.max(set.bar, (+f.weight.value || 0) + +t.dataset.bump * set.step * 2));
    paint();
  });
  paint();
  new IntersectionObserver(([x], io) => {
    if (!x.isIntersecting) return;
    io.disconnect();
    import("../three/barbell.js").then((m) => { scene = m.mount(box); scene.load(current, f.unit.value); }).catch(() => { box.hidden = true; });
  }, { rootMargin: "200px" }).observe(box);
  if (location.hash === "#loader" || asked) setTimeout(() => $(".loader", main).scrollIntoView(), 100);
}
