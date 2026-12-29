import { $, api, esc, nice, clock, on, run, rows, empty, statRow, countUp, bars, onSubmit, skeleton } from "../ui.js";

export default async function desk(main, ctx) {
  if (ctx.user.role === "member") return void (main.innerHTML = `<div class="title"><h1>Front desk</h1></div>${empty("This page is for staff.", '<a class="btn" href="dashboard.html">Back to your dashboard</a>')}`);
  main.innerHTML = `<div class="title"><div><h1>Front desk</h1><p>Check members in with their pass code.</p></div></div>
    <section class="panel scanbox"><form id="scan" novalidate><label>Pass code<input name="code" autocomplete="off" maxlength="40" placeholder="Scan or type the code" autofocus></label><button class="btn">Check in</button></form>
      <p class="muted">A handheld QR scanner that types like a keyboard works here.</p><div id="result" aria-live="assertive"></div></section>
    <div id="numbers">${skeleton(1)}</div>
    <div class="two"><section class="panel"><h2>On the floor</h2><div id="floor">${skeleton()}</div></section>
      <section class="panel"><h2>Busiest hours, last 28 days</h2><div id="hours"></div></section></div>`;
  const paint = async () => {
    const d = await api("/desk");
    $("#numbers").innerHTML = statRow([["On the floor now", d.floor.length], ["Check-ins today", d.today]]);
    countUp($("#numbers"));
    $("#floor").innerHTML = rows(d.floor.map((v) => `<div class="item"><div><b>${esc(v.name)}</b><small>${v.plan}, in at ${clock(v.entered_at)}</small></div><button class="btn ghost small" data-out="${v.id}">Check out</button></div>`), "Nobody is checked in.");
    const hours = d.hours.map((value, h) => ({ label: h % 3 ? "" : String(h), title: `${h}:00`, value })).slice(5, 23);
    $("#hours").innerHTML = d.hours.some(Boolean) ? bars(hours, { label: "Check-ins by hour of day", unit: " check-ins" }) : empty("Hours appear after the first check-ins.");
  };
  onSubmit($("#scan"), async (f, form) => {
    const box = $("#result");
    try {
      const r = await api("/desk/checkin", { method: "POST", body: f });
      box.innerHTML = `<div class="verdict ${r.paid ? "ok" : "warn"}"><b>${esc(r.name)}</b><span>${r.plan} plan. ${r.paid ? `Paid until ${nice(r.paid_until)}.` : "No current payment. Take payment at the desk."}${r.classes ? " Class attendance marked." : ""}</span></div>`;
      form.reset();
    } catch (e) {
      box.innerHTML = `<div class="verdict bad"><b>Not checked in</b><span>${esc(e.message)}</span></div>`;
    }
    $("input", form).focus();
    await paint();
  });
  on($("#floor"), "[data-out]", async (t) => { t.disabled = true; await run(() => api("/desk/checkout", { method: "POST", body: { visit: +t.dataset.out } })); await paint(); });
  await run(paint);
}
