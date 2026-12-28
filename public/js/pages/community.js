import { $, api, esc, day, nice, on, run, rows, skeleton, onSubmit, toast, dialog } from "../ui.js";

const KIND = { pr: "Record", tip: "Tip", win: "Win" };

export default async function community(main, ctx) {
  main.innerHTML = `<div class="title"><div><h1>Community</h1><p>Share a record, a tip or a small win with other members.</p></div></div>
    <div class="two wide">
      <div><section class="panel"><h2>New post</h2><form id="compose"><label>Type<select name="kind"><option value="win">Win</option><option value="pr">Record</option><option value="tip">Tip</option></select></label><label>Message<textarea name="body" rows="3" maxlength="400" placeholder="What happened in training?"></textarea></label><button class="btn">Post</button></form></section>
        <section class="panel"><div class="head"><h2>Posts</h2><label class="inline">Show<select id="kind"><option value="all">Everything</option><option value="pr">Records</option><option value="tip">Tips</option><option value="win">Wins</option></select></label></div><div id="feed">${skeleton()}</div></section></div>
      <div><section class="panel"><h2>Challenges</h2><div id="challenges">${skeleton()}</div></section><section class="panel"><h2>Most classes, 30 days</h2><div id="board"></div></section></div>
    </div>`;
  let kind = "all", posts = [];
  const feed = async () => {
    ({ posts } = await api(`/posts?kind=${kind}`));
    const admin = ctx.user.role === "admin";
    $("#feed").innerHTML = rows(posts.map((p) => `<article class="post"><span class="avatar">${esc(p.name[0].toUpperCase())}</span><div><p><b>${esc(p.name)}</b> <small>${p.role !== "member" ? `${p.role}, ` : ""}${nice(p.created_at)}, ${KIND[p.kind]}</small></p><p class="text">${esc(p.body)}</p>
      <div class="actions"><button class="link" data-like="${p.id}" aria-pressed="${p.liked}">${p.liked ? "Liked" : "Like"} (${p.likes})</button><button class="link" data-reply="${p.id}">Reply (${p.comments.length})</button><button class="link" data-copy="${p.id}">Copy text</button><a class="link" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(p.body)}">Share on X</a>${p.user_id === ctx.user.id || admin ? `<button class="link" data-del="${p.id}">Delete</button>` : ""}</div>
      ${p.comments.map((c) => `<div class="reply"><p><b>${esc(c.name)}</b> <small>${nice(c.created_at)}</small></p><p class="text">${esc(c.body)}</p>${c.user_id === ctx.user.id || admin ? `<button class="link" data-uncomment="${c.id}">Delete</button>` : ""}</div>`).join("")}</div></article>`), "No posts here yet. Write the first one.");
  };
  const challenges = async () => {
    const d = await api("/challenges");
    $("#challenges").innerHTML = rows(d.challenges.map((c) => {
      const doneToday = c.last === day(), finished = c.done >= c.days;
      return `<div class="challenge"><p><b>${esc(c.name)}</b><small>${c.joined ? `${c.done} of ${c.days} days` : `${c.days} days`}</small></p><progress max="${c.days}" value="${c.done}"></progress><div class="actions"><button class="btn small ${c.joined ? "ghost" : ""}" data-ch="${c.id}" ${c.joined && (doneToday || finished) ? "disabled" : ""}>${!c.joined ? "Join" : finished ? "Complete" : doneToday ? "Done today" : "Check in today"}</button><small>${c.people} joined</small></div></div>`;
    }), "No challenges are running.");
    $("#board").innerHTML = rows(d.leaderboard.map((p, i) => `<div class="item"><span class="rank">${i + 1}</span><div><b class="${p.id === ctx.user.id ? "accent" : ""}">${esc(p.name)}</b></div><span>${p.classes}</span></div>`), "The board fills up as members attend classes.");
  };
  onSubmit($("#compose"), async (f, form) => {
    if (!f.body.trim()) return toast("Write something first.", true);
    await api("/posts", { method: "POST", body: f });
    form.reset();
    toast("Posted");
    await feed();
  });
  $("#kind").onchange = (e) => { kind = e.target.value; run(feed); };
  const act = (path, method) => async () => { await run(() => api(path, { method })); await feed(); };
  on($("#feed"), "[data-like]", (t) => act(`/posts/${t.dataset.like}/like`, "POST")());
  on($("#feed"), "[data-del]", (t) => dialog("<h2>Delete this post?</h2><p>Replies and likes go with it.</p>", { ok: "Delete", danger: true, submit: act(`/posts/${t.dataset.del}`, "DELETE") }));
  on($("#feed"), "[data-uncomment]", (t) => act(`/comments/${t.dataset.uncomment}`, "DELETE")());
  on($("#feed"), "[data-reply]", (t) => dialog('<h2>Reply</h2><label>Your reply<textarea name="body" rows="3" maxlength="300" required></textarea></label>', { ok: "Post reply", submit: async (d) => { await api(`/posts/${t.dataset.reply}/comments`, { method: "POST", body: d }); await feed(); } }));
  on($("#feed"), "[data-copy]", (t) => navigator.clipboard.writeText(posts.find((p) => p.id === +t.dataset.copy).body).then(() => toast("Copied"), () => toast("Copying is blocked in this browser.", true)));
  on($("#challenges"), "[data-ch]", async (t) => { t.disabled = true; await run(() => api(`/challenges/${t.dataset.ch}`, { method: "POST", body: { day: day() } })); await challenges(); });
  await Promise.all([feed(), challenges()]);
}
