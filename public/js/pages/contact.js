import { $, api, esc, nice, field, onSubmit, toast, empty, rows } from "../ui.js";

export default async function contact(main, ctx) {
  const u = ctx.user;
  main.innerHTML = `<div class="title"><div><h1>Contact</h1><p>Ask about membership, classes or coaching.</p></div></div>
    <div class="two">
      <section class="panel"><h2>Send a message</h2><form id="send" novalidate><div class="pair">${field("Name", "name", u?.name || "", 'autocomplete="name" maxlength="60"')}${field("Email", "email", u?.email || "", 'type="email" autocomplete="email"')}</div>
        <label>Subject<select name="subject"><option>General</option><option>Membership</option><option>Classes</option><option>Personal training</option><option>Billing</option></select></label>
        <label>Message<textarea name="message" rows="5" maxlength="800"></textarea></label><div class="actions"><button class="btn">Send</button><button type="reset" class="btn ghost">Clear</button></div></form>
        <p class="muted">${u ? "Replies appear on this page and in your alerts." : "The gym team reads this and answers using your email address. Members who sign in also see replies here."}</p></section>
      <section class="panel"><h2>Visit</h2><div id="visit"></div></section>
    </div>
    ${u ? '<section class="panel"><h2>Your messages</h2><div id="threads"></div></section>' : ""}`;
  const threads = async () => {
    if (!u) return;
    const { messages } = await api("/messages");
    $("#threads").innerHTML = rows(messages.map((m) => `<div class="post"><div><p><b>${esc(m.subject)}</b> <small>${nice(m.created_at)}</small></p><p class="text">${esc(m.body)}</p>${m.reply ? `<div class="reply"><p><b>FLEX GYM</b></p><p class="text">${esc(m.reply)}</p></div>` : `<small>${m.status === "done" ? "Handled" : "Waiting for a reply"}</small>`}</div></div>`), "You have not sent any messages.");
  };
  onSubmit($("#send"), async (d, form) => {
    if (d.name.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim()) || d.message.trim().length < 10) return toast("Add your name, a valid email and at least 10 characters.", true);
    await api("/messages", { method: "POST", body: d });
    form.reset();
    toast("Message received. The gym team can now see it.");
    await threads();
  });
  try {
    const { gym } = await api("/site");
    const lines = [gym.address, gym.phone, gym.email].filter(Boolean).map(esc);
    $("#visit").innerHTML = `${lines.length ? `<p>${lines.join("<br>")}</p>` : '<p class="muted">Send a message with the form and the team will get back to you.</p>'}<h3>Opening hours</h3><table>${gym.hours.map(([d, h]) => `<tr><td>${esc(d)}</td><td>${esc(h)}</td></tr>`).join("")}</table>`;
  } catch (e) {
    $("#visit").innerHTML = empty(esc(e.message));
  }
  await threads();
}
