import { $, api, esc, nice, empty } from "../ui.js";

export default async function receipt(main) {
  let d;
  try { d = await api(`/receipts/${Number(new URLSearchParams(location.search).get("id")) || 0}`); }
  catch (e) { return void (main.innerHTML = `<div class="title"><h1>Receipt</h1></div>${empty(esc(e.message), '<a class="btn" href="pricing.html">Back to membership</a>')}`); }
  const p = d.receipt, contact = [d.gym.address, d.gym.phone, d.gym.email].filter(Boolean).map(esc);
  main.innerHTML = `<div class="title noprint"><div><h1>Receipt</h1></div><div class="actions"><a class="btn ghost" href="pricing.html">Back</a><button class="btn" id="print">Print or save as PDF</button></div></div>
    <article class="receipt"><header><b>FLEX GYM</b><span>Receipt ${String(p.id).padStart(6, "0")}</span></header>${contact.length ? `<p class="from">${contact.join("<br>")}</p>` : ""}
      <table><tr><td>Member</td><td>${esc(p.name)}</td></tr><tr><td>Email</td><td>${esc(p.email)}</td></tr><tr><td>Plan</td><td>${p.plan}</td></tr><tr><td>Date paid</td><td>${nice(p.created_at)}</td></tr><tr><td>Method</td><td>${esc(p.method)}</td></tr><tr><td>Membership paid until</td><td>${nice(p.paid_until)}</td></tr><tr class="total"><td>Amount received</td><td>$${Number(p.amount).toFixed(2)}</td></tr></table></article>`;
  $("#print").onclick = () => print();
}
