import { $, api, nice, clock, run, rows, skeleton, toast, dialog, statRow, countUp } from "../ui.js";

export default async function checkin(main, ctx) {
  main.innerHTML = `<div class="title"><div><h1>Check-in pass</h1><p>Show this at the front desk when you arrive.</p></div></div>
    <div class="two"><section class="pass" aria-label="Your pass"><header><b>FLEX GYM</b><span>${ctx.user.plan}</span></header><div id="qr" class="qr">${skeleton(5)}</div><p class="code" id="code"></p><p class="who"></p>
      <div class="actions"><button class="btn small" id="full">Full screen</button><button class="btn light small" id="renew">New code</button></div></section>
      <div><div id="numbers">${skeleton(1)}</div>
        <section class="panel"><h2>Your last 12 weeks</h2><div id="heat" class="heat" role="img"></div><p class="muted">A filled square is a day you checked in or logged a workout.</p></section>
        <section class="panel"><h2>Recent visits</h2><div id="visits">${skeleton()}</div></section></div></div>`;
  $(".who").textContent = ctx.user.name;
  let code = "";
  const draw = async () => {
    $("#code").textContent = `${code.slice(0, 4)} ${code.slice(4)}`;
    try {
      const { qrcode } = await import("../vendor/qrcode.js");
      const qr = qrcode(0, "M");
      qr.addData(`FLEXGYM:${code}`);
      qr.make();
      $("#qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
      $("#qr svg").setAttribute("aria-label", "QR code for your pass");
    } catch {
      $("#qr").innerHTML = "<p>Read the code below to the desk.</p>";
    }
  };
  const paint = async () => {
    const d = await api("/pass");
    code = d.code;
    await draw();
    $("#numbers").innerHTML = statRow([["Week streak", d.streak], ["Active days, 12 weeks", d.days], ["On the floor now", d.floor]]);
    countUp($("#numbers"));
    $("#heat").innerHTML = d.grid.map((g) => `<i class="${g.future ? "soon" : g.n > 1 ? "two-plus" : g.n ? "one" : ""}" title="${nice(g.day)}${g.n ? ", active" : ""}"></i>`).join("");
    $("#heat").setAttribute("aria-label", `${d.days} active days in the last 12 weeks`);
    $("#visits").innerHTML = rows(d.visits.map((v) => `<div class="item"><div><b>${nice(v.entered_at)}</b><small>In at ${clock(v.entered_at)}${v.left_at ? `, out at ${clock(v.left_at)}` : ""}</small></div></div>`), "No visits yet. Your first check-in appears here.");
  };
  $("#full").onclick = () => $(".pass").requestFullscreen?.().catch(() => toast("Full screen is not available here.", true));
  $("#renew").onclick = () => dialog("<h2>Get a new code?</h2><p>The old code stops working, including any saved picture of it.</p>",
    { ok: "New code", submit: async () => { code = (await api("/pass/renew", { method: "POST" })).code; await draw(); toast("New code ready"); } });
  await run(paint);
}
