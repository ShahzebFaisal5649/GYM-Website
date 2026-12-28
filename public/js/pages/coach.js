import { $, api, esc, nice, clock, day, on, run, rows, empty, skeleton, dialog, field, select, toast } from "../ui.js";

export default async function coach(main, ctx) {
  if (ctx.user.role === "member") return void (main.innerHTML = `<div class="title"><h1>Coach desk</h1></div>${empty("This page is for trainers.", '<a class="btn" href="dashboard.html">Back to your dashboard</a>')}`);
  main.innerHTML = `<div class="title"><div><h1>Coach desk</h1><p>Your classes, sessions and members.</p></div></div>
    <div class="two wide"><section class="panel"><h2>Class rosters</h2><div id="rosters">${skeleton(5)}</div></section>
      <div><section class="panel"><h2>One-to-one sessions</h2><div id="pt"></div></section>
      <section class="panel"><div class="head"><h2>Workout plans</h2><button class="btn small" id="write">Write a plan</button></div><div id="plans"></div></section></div></div>`;
  let data;
  const paint = async () => {
    data = await api("/coach/overview");
    $("#rosters").innerHTML = rows(data.sessions.map((s) => {
      const started = Date.parse(s.starts_at) < Date.now() + 30 * 60e3, booked = s.people.filter((p) => p.status === "booked").length;
      return `<details ${s.people.length && !s.cancelled ? "open" : ""}><summary><b>${esc(s.name)}</b> <small>${nice(s.day)}, ${clock(s.starts_at)}. ${s.cancelled ? esc(s.cancelled) : `${booked} of ${s.capacity} booked`}</small></summary>
        ${s.people.map((p) => `<div class="item"><div><b>${esc(p.name)}</b><small>${p.status === "waitlist" ? "Waitlist" : p.attended === true ? "Attended" : p.attended === false ? "Did not come" : "Booked"}</small></div>${p.status === "booked" && started ? `<button class="btn small ${p.attended === true ? "" : "ghost"}" data-att="${p.id}" data-v="1">Here</button><button class="btn small ${p.attended === false ? "" : "ghost"}" data-att="${p.id}" data-v="0">Absent</button>` : ""}</div>`).join("") || "<p class='muted'>No bookings yet.</p>"}
        ${!s.cancelled && Date.parse(s.starts_at) > Date.now() ? `<button class="link" data-off="${s.slot}" data-day="${s.day}">Cancel this session</button>` : ""}</details>`;
    }), data.linked || ctx.user.role === "admin" ? "No classes in the next week." : "Your account has no trainer profile yet. Ask an admin to set your role to trainer.");
    $("#pt").innerHTML = rows(data.pt.map((p) => `<div class="item"><div><b>${esc(p.name)}</b><small>${nice(p.starts_at)} at ${clock(p.starts_at)}${p.notes ? `. ${esc(p.notes)}` : ""}</small></div></div>`), "No sessions booked with you.");
    $("#plans").innerHTML = rows(data.plans.map((p) => `<div class="item"><div><b>${esc(p.name)}</b><small>For ${esc(p.member)}, ${p.moves.length} exercises</small></div><button class="link" data-unplan="${p.id}">Delete</button></div>`), "Plans you write show up in the member's workout player.");
  };
  on($("#rosters"), "[data-att]", async (t) => { await run(() => api("/coach/attendance", { method: "POST", body: { booking: +t.dataset.att, attended: t.dataset.v === "1" } })); await paint(); });
  on($("#rosters"), "[data-off]", (t) => dialog(`<h2>Cancel this session?</h2><p>Everyone booked is told.</p>${field("Reason (optional)", "reason", "", 'maxlength="120"')}`,
    { ok: "Cancel session", danger: true, submit: async (d) => { await api("/coach/cancel-session", { method: "POST", body: { ...d, slot: +t.dataset.off, day: t.dataset.day } }); toast("Session cancelled"); await paint(); } }));
  on($("#plans"), "[data-unplan]", async (t) => { await run(() => api(`/coach/plans/${t.dataset.unplan}`, { method: "DELETE" })); await paint(); });
  $("#write").onclick = () => {
    if (!data.clients.length) return toast("Plans can be written once a member books a session or class with you.", true);
    dialog(`<h2>Write a plan</h2>${select("Member", "user", data.clients.map((c) => [c.id, c.name]))}${field("Plan name", "name", "", 'maxlength="60" required')}${field("Note (optional)", "note", "", 'maxlength="300"')}
      <label>Exercises, one per line as "name: sets and reps"<textarea name="moves" rows="5" required placeholder="Goblet squat: 3 sets of 10"></textarea></label>`, {
      ok: "Send plan",
      submit: async (d) => {
        const moves = d.moves.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [name, ...cue] = l.split(":"); return { name, cue: cue.join(":").trim() }; });
        await api("/coach/plans", { method: "POST", body: { ...d, user: +d.user, moves } });
        toast("Plan sent");
        await paint();
      },
    });
  };
  await paint();
}
