import { $, $$, api, esc, nice, day, on, run, rows, empty, skeleton, dialog, field, numField, select, toast, statRow, countUp, bars, onSubmit, download, WEEKDAYS } from "../ui.js";

const TABS = ["Overview", "Reports", "Members", "Timetable", "Trainers", "Messages", "Settings"];

export default async function admin(main, ctx) {
  if (ctx.user.role !== "admin") return void (main.innerHTML = `<div class="title"><h1>Admin</h1></div>${empty("This page is for the gym's administrator.", '<a class="btn" href="dashboard.html">Back to your dashboard</a>')}`);
  main.innerHTML = `<div class="title"><div><h1>Admin</h1><p>Run the gym.</p></div></div><div class="tabs" role="tablist">${TABS.map((t) => `<button role="tab" data-tab="${t}">${t}</button>`).join("")}</div><div id="view">${skeleton(5)}</div>`;
  let data, tab = location.hash.slice(1) || "Overview", find = "";
  const view = $("#view");
  const api_ = (path, method, body) => api(path, { method, body });
  let reports;
  const reload = async () => { [data, reports] = await Promise.all([api("/admin/overview"), api("/admin/reports")]); paint(); };
  const act = async (fn, done) => { await run(fn, done); await reload(); };

  const views = {
    Overview: () => `${statRow([["Members", data.counts.members], ["Paid up", data.counts.paid], ["Joined, 30 days", data.counts.joined], ["Taken at the desk, 30 days", `$${data.takings.toLocaleString()}`]])}
      <section class="panel"><h2>Class bookings by day</h2>${bars(data.bookings.map((b) => ({ label: String(new Date(`${b.day}T12:00`).getDate()), title: nice(b.day), value: b.n, hot: b.day === day() })), { label: "Bookings per day", unit: " bookings" })}</section>
      <div class="two"><section class="panel"><h2>Send an announcement</h2><p class="muted">Shows in every account's alerts. No email is sent.</p><form id="announce"><label>Message<textarea name="body" rows="3" maxlength="300"></textarea></label><button class="btn">Send to everyone</button></form></section>
      <section class="panel"><div class="head"><h2>Equipment</h2><button class="btn small" data-kit="">Add</button></div>${rows(data.equipment.map((e) => `<div class="item"><div><b>${esc(e.name)}</b><small>${e.total} available a day</small></div><button class="link" data-kit="${e.id}">Edit</button><button class="link" data-remove="/admin/equipment/${e.id}">Remove</button></div>`), "No equipment listed.")}
      <div class="head"><h3>Challenges</h3><button class="btn small" data-challenge>Add</button></div>${rows(data.challenges.map((c) => `<div class="item"><div><b>${esc(c.name)}</b><small>${c.days} days</small></div><button class="link" data-remove="/admin/challenges/${c.id}">Remove</button></div>`), "No challenges.")}</section></div>`,
    Reports: () => `<section class="panel"><div class="head"><h2>Renewals</h2><small>Ending within 14 days or lapsed in the last 30</small></div>${rows(reports.renewals.map((r) => `<div class="item"><div><b>${esc(r.name)}</b><small>${esc(r.email)}. ${r.plan}, ${r.paid_until < reports.today ? "ended" : "ends"} ${nice(r.paid_until)}</small></div><button class="btn ghost small" data-remind="${r.id}">Send reminder</button></div>`), "Nobody is due for renewal.")}</section>
      <section class="panel"><h2>Class attendance, last 28 days</h2>${reports.classes.length ? `<div class="scroll"><table class="grid"><tr><th>Class</th><th>Sessions</th><th>Filled</th><th>Came</th><th>Missed</th></tr>${reports.classes.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.sessions}</td><td>${Math.round((c.booked / (c.sessions * c.capacity)) * 100)}%</td><td>${c.came}</td><td>${c.missed}</td></tr>`).join("")}</table></div>` : empty("Attendance appears once classes have run.")}</section>
      <section class="panel"><div class="head"><h2>Payments, last 12 months</h2><button class="btn ghost small" id="csv">Download CSV</button></div>${rows(reports.payments.slice(0, 25).map((p) => `<div class="item"><div><b>${esc(p.name)}</b><small>${nice(p.created_at)}, ${esc(p.method)}</small></div><span>$${p.amount}</span><a class="link" href="receipt.html?id=${p.id}">Receipt</a></div>`), "No payments recorded.")}</section>`,
    Members: () => `<section class="panel"><div class="head"><h2>Accounts</h2><input id="find" type="search" placeholder="Search name or email" aria-label="Search accounts" value="${esc(find)}"></div><div id="list">${members()}</div></section>`,
    Timetable: () => `<section class="panel"><div class="head"><h2>Classes</h2><button class="btn small" data-class="">Add a class</button></div>${data.classes.map((c) => `<div class="classblock"><div class="item"><div><b>${esc(c.name)}</b><small>${c.mins} min, ${c.capacity} places, ${esc(c.level.toLowerCase())} intensity</small></div><button class="btn ghost small" data-slot="${c.id}">Add time</button><button class="link" data-class="${c.id}">Edit</button><button class="link" data-remove="/admin/classes/${c.id}">Remove</button></div>
      <div class="pills">${data.slots.filter((s) => s.class_id === c.id).map((s) => `<button class="pill" data-remove="/admin/slots/${s.id}" title="Remove this time">${WEEKDAYS[s.weekday].slice(0, 3)} ${s.time}${s.coach_id ? `, ${esc(data.coaches.find((k) => k.id === s.coach_id)?.name.split(" ")[0] || "")}` : ""} <span aria-hidden="true">×</span></button>`).join("") || "<small>No weekly times yet.</small>"}</div></div>`).join("") || empty("No classes yet. Add the first one.")}</section>`,
    Trainers: () => `<section class="panel"><div class="head"><h2>Trainer profiles</h2><button class="btn small" data-coach="">Add a profile</button></div><p class="muted">Give a member the trainer role to let them see rosters and write plans.</p>${rows(data.coaches.map((c) => `<div class="item"><div><b>${esc(c.name)}</b><small>${esc(c.title || "No speciality set")}, ${c.start_hour}:00 to ${c.end_hour}:00. ${c.email ? esc(c.email) : "No account linked"}</small></div><button class="link" data-coach="${c.id}">Edit</button><button class="link" data-remove="/admin/coaches/${c.id}">Remove</button></div>`), "No trainers yet.")}</section>`,
    Messages: () => `<section class="panel"><h2>Messages</h2>${rows(data.messages.map((m) => `<div class="post"><div><p><b>${esc(m.name)}</b> <small>${esc(m.email)}, ${nice(m.created_at)}, ${esc(m.subject)}</small></p><p class="text">${esc(m.body)}</p>${m.reply ? `<div class="reply"><p class="text">${esc(m.reply)}</p></div>` : ""}
      <div class="actions">${m.status === "new" ? `<button class="btn small" data-reply="${m.id}">${m.user_id ? "Reply" : "Mark handled"}</button>` : "<small>Handled</small>"}<a class="link" href="mailto:${esc(m.email)}">Write an email</a></div></div></div>`), "No messages yet.")}</section>`,
    Settings: () => `<section class="panel narrow"><h2>Gym details</h2><p class="muted">Shown on the Contact page. Class times use this time zone.</p><form id="settings">${field("Address", "address", data.gym.address, 'maxlength="160"')}<div class="pair">${field("Phone", "phone", data.gym.phone, 'maxlength="40"')}${field("Email", "email", data.gym.email, 'type="email"')}</div>${field("Time zone", "timezone", data.gym.timezone)}
      <label>Opening hours, one per line as "day: hours"<textarea name="hours" rows="5">${esc(data.gym.hours.map((h) => h.join(": ")).join("\n"))}</textarea></label><button class="btn">Save</button></form></section>`,
  };

  const members = () => rows(data.members.filter((m) => `${m.name} ${m.email}`.toLowerCase().includes(find.toLowerCase())).map((m) => `<div class="item"><div><b>${esc(m.name)}</b><small>${esc(m.email)}. ${m.plan}, ${m.paid_until && m.paid_until >= day() ? `paid until ${nice(m.paid_until)}` : "not paid"}</small></div><span class="tag">${m.status === "disabled" ? "disabled" : m.role}</span>
    <button class="btn ghost small" data-pay="${m.id}">Record payment</button>${m.id === ctx.user.id ? "" : `<button class="link" data-person="${m.id}">Manage</button>`}</div>`), "No accounts match.");

  const paint = () => {
    if (!TABS.includes(tab)) tab = "Overview";
    $$("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === tab));
    view.innerHTML = views[tab]();
    countUp(view);
    $("#csv", view)?.addEventListener("click", () => {
      // A leading quote stops spreadsheet programs running a name as a formula.
      const cell = (v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
      download("flex-gym-payments.csv", [["receipt", "date", "member", "amount", "method", "paid_until"], ...reports.payments.map((p) => [p.id, p.created_at.slice(0, 10), p.name, p.amount, p.method, p.paid_until])].map((r) => r.map(cell).join(",")).join("\r\n"), "text/csv");
    });
    $("#find", view)?.addEventListener("input", (e) => { find = e.target.value; $("#list").innerHTML = members(); });
    onSubmit($("#announce", view), async (d, form) => { const r = await api_("/admin/announce", "POST", d); form.reset(); toast(`Sent to ${r.sent} ${r.sent === 1 ? "account" : "accounts"}`); });
    onSubmit($("#settings", view), async (d) => {
      const hours = d.hours.split("\n").filter((l) => l.trim()).map((l) => { const [a, ...b] = l.split(":"); return [a.trim(), b.join(":").trim()]; });
      await api_("/admin/settings", "PUT", { ...d, hours });
      toast("Saved");
      await reload();
    });
  };
  const form = (html, send, ok = "Save") => dialog(html, { ok, submit: async (d) => { await send(d); toast("Saved"); await reload(); } });

  on(main, "[data-tab]", (t) => { tab = t.dataset.tab; history.replaceState(null, "", `#${tab}`); paint(); });
  on(view, "[data-remind]", async (t) => { t.disabled = true; await run(() => api_(`/admin/renewals/${t.dataset.remind}`, "POST"), "Reminder sent to their alerts"); });
  on(view, "[data-pay]", (t) => {
    const m = data.members.find((x) => x.id === +t.dataset.pay);
    // Renewing early adds to the time already paid for. The day is held back if the next month is shorter.
    const until = new Date(m.paid_until && m.paid_until >= day() ? `${m.paid_until}T12:00:00` : Date.now()), date = until.getDate();
    until.setMonth(until.getMonth() + (m.billing === "year" ? 12 : 1));
    if (until.getDate() !== date) until.setDate(0);
    form(`<h2>Payment from ${esc(m.name)}</h2>${numField("Amount ($)", "amount", "", 0, 100000)}${select("Method", "method", [["cash", "Cash"], ["card terminal", "Card terminal"], ["bank transfer", "Bank transfer"]])}${field("Paid until", "paid_until", day(until), 'type="date" required')}`,
      (d) => api_(`/admin/members/${m.id}/payment`, "POST", d), "Record payment");
  });
  on(view, "[data-person]", (t) => {
    const m = data.members.find((x) => x.id === +t.dataset.person);
    const d = dialog(`<h2>${esc(m.name)}</h2>${select("Role", "role", [["member", "Member"], ["trainer", "Trainer"], ["admin", "Administrator"]], m.role)}${select("Access", "status", [["active", "Active"], ["disabled", "Disabled"]], m.status)}<button type="button" class="link" id="temp">Create a temporary password</button><p id="temp-out"></p>`,
      { submit: async (v) => { await api_(`/admin/members/${m.id}`, "PATCH", v); toast("Saved"); await reload(); } });
    $("#temp", d).onclick = () => run(async () => {
      const r = await api_(`/admin/members/${m.id}/password`, "POST");
      $("#temp-out", d).innerHTML = `Give this to ${esc(m.name)} in person: <code>${esc(r.password)}</code>. It is shown once.`;
    });
  });
  on(view, "[data-class]", (t) => {
    const c = data.classes.find((x) => x.id === +t.dataset.class) || { name: "", blurb: "", level: "All levels", mins: 45, capacity: 12 };
    form(`<h2>${c.id ? "Edit class" : "Add a class"}</h2>${field("Name", "name", c.name, 'maxlength="60" required')}${field("Description", "blurb", c.blurb, 'maxlength="200"')}${select("Intensity", "level", ["All levels", "Low", "Moderate", "High", "Very high"].map((x) => [x, x]), c.level)}<div class="pair">${numField("Minutes", "mins", c.mins, 10, 180, 1)}${numField("Places", "capacity", c.capacity, 1, 200, 1)}</div>`,
      (d) => api_(c.id ? `/admin/classes/${c.id}` : "/admin/classes", c.id ? "PATCH" : "POST", d));
  });
  on(view, "[data-slot]", (t) => form(`<h2>Add a weekly time</h2>${select("Day", "weekday", WEEKDAYS.map((d, i) => [i, d]), 1)}${field("Start time", "time", "18:00", 'type="time" required')}${select("Trainer", "coach_id", [["", "To be confirmed"], ...data.coaches.map((c) => [c.id, c.name])])}`,
    (d) => api_("/admin/slots", "POST", { ...d, class_id: +t.dataset.slot })));
  on(view, "[data-coach]", (t) => {
    const c = data.coaches.find((x) => x.id === +t.dataset.coach) || { name: "", title: "", bio: "", certs: "", photo: "", start_hour: 9, end_hour: 17 };
    form(`<h2>${c.id ? "Edit trainer" : "Add a trainer"}</h2>${field("Name", "name", c.name, 'maxlength="60" required')}${field("Speciality", "title", c.title, 'maxlength="80"')}${field("Qualifications", "certs", c.certs, 'maxlength="120"')}<label>Bio<textarea name="bio" rows="2" maxlength="400">${esc(c.bio)}</textarea></label><div class="pair">${numField("First session hour", "start_hour", c.start_hour, 5, 22, 1)}${numField("Finish hour", "end_hour", c.end_hour, 6, 23, 1)}</div><input type="hidden" name="photo" value="${esc(c.photo)}">`,
      (d) => api_(c.id ? `/admin/coaches/${c.id}` : "/admin/coaches", c.id ? "PATCH" : "POST", d));
  });
  on(view, "[data-reply]", (t) => {
    const m = data.messages.find((x) => x.id === +t.dataset.reply);
    form(`<h2>${m.user_id ? "Reply to" : "Message from"} ${esc(m.name)}</h2><p class="text">${esc(m.body)}</p>${m.user_id ? '<label>Reply, shown in their account<textarea name="reply" rows="4" maxlength="800" required></textarea></label>' : `<p class="muted">They have no account, so answer at ${esc(m.email)}, then mark this handled.</p>`}`,
      (d) => api_(`/admin/messages/${m.id}`, "POST", d), m.user_id ? "Send reply" : "Mark handled");
  });
  on(view, "[data-kit]", (t) => {
    const e = data.equipment.find((x) => x.id === +t.dataset.kit);
    form(`<h2>${e ? "Edit" : "Add"} equipment</h2>${field("Name", "name", e?.name || "", `maxlength="40" required ${e ? "readonly" : ""}`)}${numField("Available a day", "total", e?.total ?? 1, 0, 500, 1)}`, (d) => api_("/admin/equipment", "POST", d));
  });
  on(view, "[data-challenge]", () => form(`<h2>Add a challenge</h2>${field("Name", "name", "", 'maxlength="60" required')}${numField("Days", "days", 30, 1, 365, 1)}`, (d) => api_("/admin/challenges", "POST", d)));
  on(view, "[data-remove]", (t) => dialog("<h2>Remove this?</h2><p>Any bookings that depend on it are cancelled and those people are told.</p>", { ok: "Remove", danger: true, submit: () => act(() => api_(t.dataset.remove, "DELETE"), "Removed") }));
  await reload();
}
