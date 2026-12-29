import { $, $$, api, esc, on, dialog, toast, nice, rows, run, field, numField, onSubmit } from "../ui.js";
import { PLANS, FREEZE } from "../rules.js";

export default async function pricing(main, ctx) {
  const u = ctx.user;
  let yearly = u?.billing === "year";
  main.innerHTML = `<div class="title"><div><h1>Membership</h1><p>Three plans. Pay at the front desk, change whenever you like.</p></div></div>
    ${u ? `<p class="notice">Your plan is <b>${u.plan}</b>. ${u.paid ? `Paid until ${nice(u.paid_until)}.` : "No current payment is recorded. Pay at the front desk on your next visit."}</p>` : ""}
    <div class="pills" id="billing"><button class="pill" data-bill="month">Monthly</button><button class="pill" data-bill="year">Yearly, about 20% less</button></div>
    <div class="three" id="plans"></div>
    ${u ? '<div class="two" id="membership"><section class="panel" id="pause"><h2>Pause membership</h2><div id="pause-body"></div></section><section class="panel" id="receipts"><h2>Payments and receipts</h2><div id="pay-list"></div></section></div>' : ""}
    <section class="panel narrow" data-reveal><h2>Questions</h2>
      <details><summary>How do I pay?</summary><p>At the front desk, by cash, card terminal or bank transfer. This site never asks for card details.</p></details>
      <details><summary>Can I switch plans?</summary><p>Yes, from this page. The new price applies from your next payment.</p></details>
      <details><summary>Can I pause while I am away?</summary><p>Yes, a paid membership can be paused for 7 to 30 days at a time, up to 60 days a year. Your paid-until date moves by the same number of days.</p></details>
      <details><summary>Can I cancel?</summary><p>Yes. Nothing is charged automatically, so your membership simply ends when the period you paid for does.</p></details>
      <details><summary>What does the weekly class limit mean?</summary><p>Basic includes two classes between Monday and Sunday. Premium and Elite have no limit.</p></details></section>`;
  const paint = () => {
    $("#plans").innerHTML = Object.entries(PLANS).map(([n, p]) => {
      const price = yearly ? p.year : p.month, mine = u && u.plan === n && u.billing === (yearly ? "year" : "month");
      return `<article class="plan ${n === "Premium" ? "main" : ""}"><h2>${n}</h2><p>${p.note}</p><p class="big">$${price} <small>a month</small></p><p class="muted">${yearly ? `$${p.year * 12} paid once a year, saving $${(p.month - p.year) * 12}` : "Paid monthly"}</p>
        <ul>${p.has.map((x) => `<li>${x}</li>`).join("")}${p.not.map((x) => `<li class="no"><s>${x}</s><span class="sr"> not included</span></li>`).join("")}</ul><button class="btn ${mine ? "ghost" : ""}" data-plan="${n}" ${mine ? "disabled" : ""}>${mine ? "Your plan" : `Choose ${n}`}</button></article>`;
    }).join("");
    $$("[data-bill]").forEach((b) => b.setAttribute("aria-pressed", (b.dataset.bill === "year") === yearly));
  };
  on($("#billing"), "[data-bill]", (t) => { yearly = t.dataset.bill === "year"; paint(); });
  on($("#plans"), "[data-plan]", (t) => {
    const n = t.dataset.plan;
    if (!u) return (location.href = `signin.html?mode=join&plan=${n}`);
    dialog(`<h2>Switch to ${n}</h2><p>$${yearly ? PLANS[n].year : PLANS[n].month} a month, paid ${yearly ? "yearly" : "monthly"} at the front desk. Nothing is charged online.</p>`, {
      ok: "Switch plan",
      submit: async () => { Object.assign(u, (await api("/plan", { method: "PUT", body: { plan: n, billing: yearly ? "year" : "month" } })).user); toast(`You are on ${n}`); location.reload(); },
    });
  });
  paint();
  if (!u) return;
  const show = (m) => {
    const running = m.active;
    $("#pause-body").innerHTML = running
      ? `<p>${running.from_day > m.today ? "Planned" : "Paused"} from <b>${nice(running.from_day)}</b> to <b>${nice(running.to_day)}</b>. You cannot book classes on those days.</p><button class="btn ghost" id="resume">${running.from_day > m.today ? "Cancel the pause" : "End the pause today"}</button>`
      : !m.paid_until || m.paid_until < m.today ? '<p class="muted">A paid membership can be paused while you are away. No current payment is recorded on your account.</p>'
        : `<p class="muted">${m.left} of ${FREEZE.perYear} pause days left this year. Paid until ${nice(m.paid_until)}.</p><form id="freeze"><div class="pair">${field("Start", "from", m.today, `type="date" min="${m.today}" required`)}${numField("Days", "days", FREEZE.min, FREEZE.min, FREEZE.max, 1)}</div><button class="btn">Pause membership</button></form>`;
    $("#pay-list").innerHTML = rows(m.payments.map((p) => `<div class="item"><div><b>$${p.amount}</b><small>${nice(p.created_at)}, ${esc(p.method)}. Paid until ${nice(p.paid_until)}</small></div><a class="btn ghost small" href="receipt.html?id=${p.id}">Receipt</a></div>`), "Payments recorded at the desk show up here.");
    onSubmit($("#freeze"), async (d) => { show(await api("/membership/freeze", { method: "POST", body: d })); toast("Membership paused"); });
    $("#resume")?.addEventListener("click", () => run(async () => show(await api(`/membership/freeze/${running.id}`, { method: "DELETE" })), "Pause ended"));
  };
  await run(async () => show(await api("/membership")));
}
