/* Lock In family static engine (test build). Plain JS, no backend.
   Data: window.SITE (content.js). Storage: localStorage only. */
(function () {
"use strict";
const S = window.SITE;
const KEY = "lockin:" + S.id + ":v1";
const FREE_DAILY = S.freeDaily || 20;
const $ = (sel, el) => (el || document).querySelector(sel);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };

/* ---------- text formatting: real fractions and superscripts in math subjects ---------- */
const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
function fmt(text, math) {
  let h = esc(text);
  h = h.replace(/\^(-?\d+)/g, (_, d) => d.split("").map((c) => SUP[c] || c).join(""));
  if (math) {
    h = h.replace(/(^|[^\w\/.:])(\d{1,4}|[xyn])\/(\d{1,3}|[xyn])(?![\w\/])/g, (m, pre, a, b) => pre + '<span class="frac" role="math" aria-label="' + a + " over " + b + '"><span class="num">' + a + '</span><span class="den">' + b + "</span></span>");
  }
  return h;
}
const isMath = (subject) => (S.mathSubjects || []).includes(subject);

/* ---------- storage ---------- */
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
let DB = load();
DB.users = DB.users || {};
DB.guest = DB.guest || { dismissed: {} };
function save() { localStorage.setItem(KEY, JSON.stringify(DB)); }
function me() { return DB.session ? DB.users[DB.session] : null; }
function newUser(name, email, pw) {
  return { name, email, pw: hash(email + "|" + pw), created: Date.now(), paid: false, termsAt: Date.now(), dismissed: {}, lessons: {}, quizzes: [], misses: {}, seen: {}, daily: { date: today(), count: 0 }, checks: [], plan: {}, tools: {}, cards: {}, settings: {} };
}
const paid = () => !!(me() && me().paid);
function dismissed(id) { const u = me(); return (u ? u.dismissed : DB.guest.dismissed)[id]; }
function dismiss(id) { const u = me(); (u ? u.dismissed : DB.guest.dismissed)[id] = true; save(); }

/* ---------- content indexes ---------- */
const ITEMS = {}; // id -> item
for (const l of S.lessons) for (const q of [...l.wedo, ...l.youdo]) { q.subject = q.subject || l.subject; q.lesson = l.id; ITEMS[q.id] = q; }
for (const q of S.check) ITEMS[q.id] = q;
for (const q of S.practice) ITEMS[q.id] = q;
function track() { const u = me(); const t = (u && u.plan.track) || DB.guest.track || (S.tracks ? S.tracks[0].id : null); return S.tracks ? S.tracks.find((x) => x.id === t) || S.tracks[0] : null; }
function views() { const t = track(); return t ? t.subjects : S.subjects.map((s) => ({ id: s.id, name: s.name, short: s.short || s.name, ids: [s.id] })); }
const qsOf = (v) => v.qids || v.ids;
function viewOf(subject) { return views().find((v) => v.ids.includes(subject) || (v.qids || []).includes(subject)); }
const lessonsIn = (v) => S.lessons.filter((l) => v.ids.includes(l.subject));
const allLessons = () => views().flatMap(lessonsIn);
const FREE_LESSONS = new Set(S.freeLessons);
const lessonOpen = (l) => paid() || FREE_LESSONS.has(l.id);
function quizPool(v) { const ids = new Set(); const out = []; const add = (q) => { if (!ids.has(q.id) && qsOf(v).includes(q.subject)) { ids.add(q.id); out.push(q); } }; S.practice.forEach(add); S.check.forEach(add); S.lessons.forEach((l) => l.youdo.forEach(add)); return out; }
function checkItems() { const t = track(); const items = []; for (const v of views()) { const n = S.checkPerSubject || 4; let pool = S.check.filter((q) => qsOf(v).includes(q.subject)).slice(0, n); if (pool.length < n) pool = pool.concat(S.practice.filter((q) => qsOf(v).includes(q.subject)).slice(0, n - pool.length)); items.push(...pool); } return items; }
function dailyLeft() { const u = me(); if (!u) return FREE_DAILY; if (u.paid) return Infinity; if (u.daily.date !== today()) u.daily = { date: today(), count: 0 }; return Math.max(0, FREE_DAILY - u.daily.count); }
function countQuestion() { const u = me(); if (!u) return; if (u.daily.date !== today()) u.daily = { date: today(), count: 0 }; u.daily.count++; save(); }
function recordAnswer(q, ok) { const u = me(); if (!u) return; u.seen[q.id] = (u.seen[q.id] || 0) + 1; if (ok) delete u.misses[q.id]; else u.misses[q.id] = { n: ((u.misses[q.id] || {}).n || 0) + 1, at: Date.now() }; save(); }
const lessonState = (id) => (me() && me().lessons[id]) || null;
const mastered = (id) => { const s = lessonState(id); return !!(s && s.mastered); };

/* ---------- UI shell ---------- */
const app = document.getElementById("app");
function logo(size) { return '<span class="logo" aria-label="' + esc(S.name) + '">' + S.logoSvg + '<span class="wm"><span class="wm1">LOCK IN</span><span class="wm2">' + esc(S.short) + "</span></span></span>"; }
const TABS = [["today", "Today", "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"], ["learn", "Learn", "M4 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H4zM20 5h-5a3 3 0 0 0-3 3"], ["practice", "Practice", "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"], ["progress", "Progress", "M4 20V10M10 20V4M16 20v-8M22 20H2"], ["plan", "My Plan", "M7 3v3M17 3v3M4 8h16M5 5h14v15H5z"], ["account", "Account", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"]];
const icon = (d) => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
function shell(active, body) {
  const u = me();
  const nav = u ? '<nav class="tabs" aria-label="Main">' + TABS.map(([id, label, d]) => '<a href="#/' + id + '" class="tab' + (active === id ? " on" : "") + '"' + (active === id ? ' aria-current="page"' : "") + ">" + icon(d) + "<span>" + label + "</span></a>").join("") + "</nav>" : "";
  const right = u ? '<a class="btn ghost sm" href="#/pricing">' + (u.paid ? "Lifetime ✓" : "Upgrade") + "</a>" : '<a class="btn ghost sm" href="#/login">Log in</a><a class="btn sm" href="#/signup">Sign up free</a>';
  const tb = dismissed("testbuild") ? "" : banner("testbuild", "info", "<b>Test build.</b> Everything here is saved only in this browser. Payments are simulated. Use <b>Account → Reset test data</b> to start over.");
  return '<header class="top"><div class="wrap topin"><a href="#/" class="home">' + logo() + '</a><span class="badge-test" title="Test build: no real payments, no real email">Test build</span><div class="sp"></div>' + right + "</div>" + (u ? '<div class="wrap">' + nav + "</div>" : "") + "</header>" +
    '<main class="wrap main" id="main">' + tb + body + "</main>" +
    '<footer class="foot"><div class="wrap"><p>' + esc(S.notice) + "</p><p>" + (S.extraNotice ? esc(S.extraNotice) + " " : "") + 'Test build for review. <a href="#/terms">Terms</a> · <a href="#/privacy">Privacy</a> · <a href="#/about">About & sources</a> · <a href="#/pricing">Pricing</a> · <a href="../">MolValkor hub</a></p></div></footer>';
}
function banner(id, kind, html) { return '<div class="banner ' + kind + '" data-banner="' + id + '"><div>' + html + '</div><button class="x" data-dismiss="' + id + '" aria-label="Dismiss">×</button></div>'; }
function skeleton() { return '<div class="skel"><div class="sk h"></div><div class="sk"></div><div class="sk"></div><div class="sk card"></div><div class="sk card"></div></div>'; }
let toastT;
function toast(msg) { let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); } t.textContent = msg; t.className = "show"; clearTimeout(toastT); toastT = setTimeout(() => (t.className = ""), 2200); }
const lockCard = (title, text) => '<div class="card lock"><div class="lockic">🔒</div><h3>' + esc(title) + "</h3><p>" + esc(text) + '</p><a class="btn" href="#/pricing">Unlock Lifetime · ' + esc(S.price) + '</a> <span class="muted small">(test mode)</span></div>';
function needAuth() { location.hash = "#/signup"; return ""; }

/* ---------- question renderer ---------- */
function renderQ(q, host, opts) {
  opts = opts || {};
  const math = isMath(q.subject);
  const st = { done: false };
  let html = '<div class="q">' + (q.stimulus ? '<div class="stim">' + fmt(q.stimulus, math) + "</div>" : "") + '<p class="qp">' + fmt(q.prompt, math) + '</p><p class="form muted small">' + esc(q.form || "") + "</p>";
  let order = null;
  if (q.type === "mc" || q.type === "select") {
    order = shuffle(q.choices.map((_, i) => i));
    const multi = q.type === "select";
    html += '<div class="choices" role="' + (multi ? "group" : "radiogroup") + '">' + order.map((i, k) => '<label class="choice"><input type="' + (multi ? "checkbox" : "radio") + '" name="c" value="' + i + '"><span class="key">' + "ABCDEFGH"[k] + "</span><span>" + fmt(q.choices[i], math) + "</span></label>").join("") + "</div>";
  } else if (q.type === "number") {
    html += '<input class="inp num" type="text" inputmode="decimal" autocomplete="off" aria-label="Your answer" placeholder="Your answer">';
  } else if (q.type === "order") {
    order = shuffle(q.items.map((_, i) => i)); if (order.every((v, i) => v === i) && order.length > 1) order.reverse();
    html += '<ol class="ord">' + order.map((i) => '<li data-i="' + i + '"><span>' + fmt(q.items[i], math) + '</span><span class="ordb"><button type="button" class="mini" data-up aria-label="Move up">▲</button><button type="button" class="mini" data-down aria-label="Move down">▼</button></span></li>').join("") + "</ol>";
  } else if (q.type === "spot") {
    html += '<div class="choices">' + q.steps.map((s, i) => '<label class="choice"><input type="radio" name="c" value="' + i + '"><span class="key">' + (i + 1) + "</span><span>" + fmt(s, math) + "</span></label>").join("") + "</div>";
  } else if (q.type === "match") {
    const rights = shuffle(q.pairs.map((p) => p[1]));
    html += '<div class="match">' + q.pairs.map((p, i) => '<label class="mrow"><span>' + fmt(p[0], math) + '</span><select data-i="' + i + '"><option value="">Choose…</option>' + rights.map((r) => '<option value="' + esc(r) + '">' + esc(r) + "</option>").join("") + "</select></label>").join("") + "</div>";
  } else if (q.type === "tf") {
    html += '<div class="choices"><label class="choice"><input type="radio" name="tf" value="true"><span class="key">T</span><span>True</span></label><label class="choice"><input type="radio" name="tf" value="false"><span class="key">F</span><span>False</span></label></div><p class="small muted">Then pick the best reason:</p><div class="choices">' + q.reasons.map((r, i) => '<label class="choice"><input type="radio" name="rs" value="' + i + '"><span class="key">' + (i + 1) + "</span><span>" + fmt(r, math) + "</span></label>").join("") + "</div>";
  }
  html += '<div class="qact">' + (opts.hints && q.hint ? '<button type="button" class="btn ghost" data-hint>Show hint</button>' : "") + '<button type="button" class="btn" data-check>Check</button></div><div class="hintbox" hidden></div><div class="fb" aria-live="polite"></div></div>';
  host.innerHTML = html;
  const qEl = host.firstChild;
  qEl.addEventListener("click", (e) => {
    const li = e.target.closest("li"); 
    if (e.target.hasAttribute("data-up") && li && li.previousElementSibling) li.parentNode.insertBefore(li, li.previousElementSibling);
    if (e.target.hasAttribute("data-down") && li && li.nextElementSibling) li.parentNode.insertBefore(li.nextElementSibling, li);
    if (e.target.hasAttribute("data-hint")) { const hb = $(".hintbox", qEl); hb.hidden = false; hb.innerHTML = "<b>Hint:</b> " + fmt(q.hint, math); }
    if (e.target.hasAttribute("data-check")) check();
  });
  function value() {
    if (q.type === "mc" || q.type === "spot") { const c = $("input:checked", qEl); return c ? +c.value : null; }
    if (q.type === "select") { const c = [...qEl.querySelectorAll("input:checked")].map((x) => +x.value); return c.length ? c : null; }
    if (q.type === "number") { const v = $(".num", qEl).value.replace(/[$,%\s]/g, ""); return v === "" || isNaN(+v) ? null : +v; }
    if (q.type === "order") return [...qEl.querySelectorAll(".ord li")].map((li) => +li.dataset.i);
    if (q.type === "match") { const v = [...qEl.querySelectorAll("select")].map((s) => s.value); return v.some((x) => !x) ? null : v; }
    if (q.type === "tf") { const a = $("input[name=tf]:checked", qEl), r = $("input[name=rs]:checked", qEl); return a && r ? [a.value === "true", +r.value] : null; }
  }
  function grade(v) {
    if (q.type === "mc") return v === q.answer;
    if (q.type === "spot") return v === q.wrong;
    if (q.type === "select") { const a = q.answers.slice().sort().join(); return v.slice().sort().join() === a; }
    if (q.type === "number") return Math.abs(v - q.answer) <= Math.max(0.005, Math.abs(q.answer) * 0.0005);
    if (q.type === "order") return v.every((x, i) => x === i);
    if (q.type === "match") return v.every((x, i) => x === q.pairs[i][1]);
    if (q.type === "tf") return v[0] === q.answer && v[1] === q.reason;
  }
  function check() {
    if (st.done) return;
    const v = value();
    const fb = $(".fb", qEl);
    if (v == null) { fb.innerHTML = '<p class="warn">Pick or type an answer first.</p>'; return; }
    st.done = true;
    const ok = grade(v);
    qEl.querySelectorAll("input,select,button[data-up],button[data-down]").forEach((x) => (x.disabled = true));
    $("[data-check]", qEl).remove(); const hb = $("[data-hint]", qEl); if (hb) hb.remove();
    if (q.type === "mc" || q.type === "select" || q.type === "spot") {
      qEl.querySelectorAll(".choice").forEach((c) => { const i = +$("input", c).value; const right = q.type === "mc" ? i === q.answer : q.type === "spot" ? i === q.wrong : q.answers.includes(i); if (right) c.classList.add("right"); else if ($("input", c).checked) c.classList.add("wrongc"); });
    }
    let why = "";
    if (!ok && q.type === "mc" && q.why && q.why[v]) why = '<p class="why">' + fmt(q.why[v], math) + "</p>";
    let ans = "";
    if (!ok && q.type === "number") ans = "<p>Correct answer: <b>" + esc(q.answer) + "</b></p>";
    if (!ok && q.type === "order") ans = "<p>Correct order:</p><ol>" + q.items.map((x) => "<li>" + fmt(x, math) + "</li>").join("") + "</ol>";
    if (!ok && q.type === "match") ans = "<p>Correct matches: " + q.pairs.map((p) => esc(p[0]) + " → " + esc(p[1])).join("; ") + "</p>";
    if (!ok && q.type === "tf") ans = "<p>Answer: <b>" + (q.answer ? "True" : "False") + "</b>. " + fmt(q.reasons[q.reason], math) + "</p>";
    fb.innerHTML = '<div class="fbin ' + (ok ? "ok" : "no") + '"><p class="fbt">' + (ok ? "✓ Correct" : "✗ Not quite") + "</p>" + why + ans + '<p>' + fmt(q.fix || "", math) + "</p></div>";
    if (opts.onDone) opts.onDone(ok);
  }
}

/* ---------- views ---------- */
function trackChips() { return S.tracks ? '<div class="trackpick"><span class="muted">' + esc(S.trackLabel || "Studying for:") + "</span> " + S.tracks.map((x) => '<button class="chip' + (track().id === x.id ? " on" : "") + '" data-track="' + x.id + '">' + esc(x.label) + "</button>").join("") + "</div>" : ""; }
const R = {};
R.home = () => {
  if (me()) { location.hash = "#/today"; return ""; }
  const t = trackChips();
  return shell("", '<section class="hero"><div><p class="eyebrow">' + esc(S.eyebrow) + "</p><h1>" + esc(S.headline) + '</h1><p class="lead">' + esc(S.lead) + "</p>" + t + '<div class="row"><a class="btn big" href="#/check">Take the free score check</a><a class="btn ghost big" href="#/signup">Create free account</a></div><p class="small muted">' + esc(S.heroNote) + '</p></div><div class="herocard card">' + views().map((v) => '<div class="hsub"><b>' + esc(v.name) + '</b><span class="muted small">' + lessonsIn(v).length + " lessons · " + quizPool(v).length + " questions</span></div>").join("") + "</div></section>" +
    '<section class="grid3">' + S.features.map((f) => '<div class="card"><h3>' + esc(f[0]) + "</h3><p>" + esc(f[1]) + "</p></div>").join("") + "</section>");
};
R.check = () => {
  const items = checkItems();
  return shell("", '<h1>Free score check</h1><p class="lead">' + items.length + " questions across " + views().length + " areas. No account needed. You'll see where you stand and how far you are from a passing score.</p><div id=\"chk\"></div>");
};
function runCheck() {
  const items = checkItems(); let i = 0; const res = [];
  const host = $("#chk"); if (!host) return;
  const step = () => {
    if (i >= items.length) return finishCheck(items, res);
    const q = items[i];
    host.innerHTML = '<div class="card"><div class="progbar"><span style="width:' + Math.round((i / items.length) * 100) + '%"></span></div><p class="muted small">Question ' + (i + 1) + " of " + items.length + " · " + esc(viewOf(q.subject).name) + '</p><div id="qh"></div><div class="nextrow"></div></div>';
    renderQ(q, $("#qh"), { onDone: (ok) => { res.push({ id: q.id, subject: q.subject, ok }); $(".nextrow", host).innerHTML = '<button class="btn" id="nx">' + (i + 1 < items.length ? "Next question" : "See my results") + "</button>"; $("#nx").onclick = () => { i++; step(); }; } });
  };
  step();
}
function finishCheck(items, res) {
  const per = views().map((v) => { const r = res.filter((x) => qsOf(v).includes(x.subject)); const c = r.filter((x) => x.ok).length; return { id: v.id, name: v.name, correct: c, total: r.length, pct: r.length ? c / r.length : 0 }; });
  const pct = res.filter((x) => x.ok).length / res.length;
  const result = { at: Date.now(), pct, per, track: track() ? track().id : null };
  const u = me(); if (u) { u.checks.push(result); res.filter((x) => !x.ok).forEach((x) => (u.misses[x.id] = { n: 1, at: Date.now() })); save(); } else { DB.guest.check = result; save(); }
  location.hash = "#/results";
}
R.results = () => {
  const u = me(); const r = u ? u.checks[u.checks.length - 1] : DB.guest.check;
  if (!r) return shell("", '<div class="card"><h2>No score check yet</h2><a class="btn" href="#/check">Take the free score check</a></div>');
  const sc = S.scale(track(), u ? u.plan : {});
  const est = (p) => Math.round(sc.min + p * (sc.max - sc.min));
  const rows = r.per.map((p) => { const e = est(p.pct); const gap = sc.pass - e; return '<div class="srow"><div><b>' + esc(p.name) + '</b><div class="muted small">' + p.correct + " of " + p.total + ' right</div></div><div class="bar"><span style="width:' + Math.round(p.pct * 100) + '%"></span><i style="left:' + Math.round(((sc.pass - sc.min) / (sc.max - sc.min)) * 100) + '%" title="Passing"></i></div><div class="sc"><b>' + e + "</b>" + (gap > 0 ? '<span class="gap">' + gap + " " + sc.unit + " to go</span>" : '<span class="okc">At or above passing</span>') + "</div></div>"; }).join("");
  const weakest = r.per.slice().sort((a, b) => a.pct - b.pct)[0];
  const v = views().find((x) => x.id === weakest.id); const first = v && lessonsIn(v)[0];
  return shell("", '<h1>Your score check results</h1><div class="card"><p class="lead">Overall: <b>' + Math.round(r.pct * 100) + '%</b> correct. Estimated score shown on the ' + esc(sc.label) + " scale (passing: <b>" + sc.pass + "</b>). This is an unofficial estimate from a short check.</p>" + rows + '<p class="small muted">' + esc(sc.note) + "</p></div>" +
    '<div class="card"><h3>Your score gap</h3><p>Start with <b>' + esc(weakest.name) + "</b>, your lowest area." + (first ? ' First lesson: <b>' + esc(first.title) + "</b>." : "") + "</p>" + (u ? '<a class="btn" href="#/lesson/' + (first ? first.id : "") + '">Start that lesson</a> <a class="btn ghost" href="#/plan">Set my test date</a>' : '<p>Create a free account to save these results and get your study plan.</p><a class="btn" href="#/signup">Save my results: create free account</a>') + "</div>");
};
R.signup = () => {
  if (me()) { location.hash = "#/today"; return ""; }
  return shell("", '<div class="authbox card"><h1>Create your free account</h1><p class="muted">Free plan: ' + S.freeLessons.length + " starter lessons, the score check, and " + FREE_DAILY + ' practice questions a day.</p><form id="su" novalidate><label>First name<input class="inp" name="name" autocomplete="given-name" required></label><label>Email<input class="inp" name="email" type="email" autocomplete="email" required></label><label>Password <span class="muted small">(8+ characters)</span><span class="pw"><input class="inp" name="pw" type="password" autocomplete="new-password" minlength="8" required><button type="button" class="btn ghost sm" data-pwt aria-label="Show password">Show</button></span></label><label class="cb"><input type="checkbox" name="terms"> <span>I agree to the <a href="#/terms" target="_blank">Terms</a> and <a href="#/privacy" target="_blank">Privacy Policy</a>.</span></label><p class="err" aria-live="assertive"></p><button class="btn big" type="submit">Create account</button></form><p class="small muted">Test build: your account lives only in this browser. No email is sent.</p><p>Already have an account? <a href="#/login">Log in</a></p></div>');
};
R.login = () => shell("", '<div class="authbox card"><h1>Log in</h1><form id="li" novalidate><label>Email<input class="inp" name="email" type="email" autocomplete="email"></label><label>Password<span class="pw"><input class="inp" name="pw" type="password" autocomplete="current-password"><button type="button" class="btn ghost sm" data-pwt aria-label="Show password">Show</button></span></label><p class="err" aria-live="assertive"></p><button class="btn big" type="submit">Log in</button></form><p>New here? <a href="#/signup">Create a free account</a></p></div>');
function nextLesson() { return allLessons().find((l) => !mastered(l.id) && lessonOpen(l)) || null; }
R.today = () => {
  const u = me(); if (!u) return needAuth();
  const nl = nextLesson(); const done = allLessons().filter((l) => mastered(l.id)).length; const total = allLessons().length;
  const left = dailyLeft(); const nm = Object.keys(u.misses).length;
  const fresh = !done && !u.quizzes.length;
  let b = "";
  if (!dismissed("welcome")) b += banner("welcome", "good", "Welcome, " + esc(u.name) + "! " + esc(S.welcome));
  if (!u.paid && !dismissed("free")) b += banner("free", "warnb", "You're on the free plan: " + S.freeLessons.length + " starter lessons and " + FREE_DAILY + ' practice questions a day. <a href="#/pricing">See Lifetime</a>');
  const dleft = u.plan.testDate ? Math.ceil((new Date(u.plan.testDate + "T12:00") - new Date()) / 864e5) : null;
  return shell("today", b + "<h1>Today</h1>" + (fresh ? '<span class="pill">Just getting started</span>' : "") +
    '<div class="grid2"><div class="card"><h3>Next up</h3>' + (nl ? '<p class="big2">' + esc(nl.title) + '</p><p class="muted small">' + esc(viewOf(nl.subject).name) + " · about " + (nl.minutes || 10) + ' min</p><a class="btn" href="#/lesson/' + nl.id + '">' + (lessonState(nl.id) ? "Continue lesson" : "Start lesson") + "</a>" : paid() ? "<p>Every lesson is mastered. Keep sharp with quizzes.</p>" : "<p>You've finished the free lessons.</p>" + '<a class="btn" href="#/pricing">Unlock all lessons</a>') + "</div>" +
    '<div class="card"><h3>Your progress</h3><p class="big2">' + done + " of " + total + ' lessons mastered</p><div class="progbar"><span style="width:' + Math.round((done / total) * 100) + '%"></span></div><p class="small muted">' + (dleft != null ? (dleft >= 0 ? dleft + " days until your test" : "Your test date has passed. Update it in My Plan.") : '<a href="#/plan">Set your test date</a> to get a pace.') + "</p></div>" +
    '<div class="card"><h3>Practice</h3><p>' + (left === Infinity ? "Unlimited practice (Lifetime)." : left + " of " + FREE_DAILY + " free practice questions left today.") + '</p><a class="btn ghost" href="#/practice">Open Practice</a></div>' +
    '<div class="card"><h3>Review your misses</h3><p>' + nm + ' question' + (nm === 1 ? "" : "s") + " to review.</p>" + (nm ? '<a class="btn ghost" href="#/review">Review misses</a>' : '<a class="btn ghost" href="#/check">Take the score check</a>') + "</div></div>");
};
R.learn = () => {
  if (!me()) return needAuth();
  return shell("learn", trackChips() + "<h1>Learn</h1><p class=\"lead\">Each lesson: Learn the idea → I do (watch a worked example) → We do (practice with hints) → You do (10 questions on your own). Get 8 of 10 to master it.</p>" + views().map((v) => '<section class="card"><h2>' + esc(v.name) + '</h2><p class="muted small">' + esc(v.blurb || "") + '</p><ul class="lessons">' + lessonsIn(v).map((l) => { const s = lessonState(l.id); const open = lessonOpen(l); const status = !open ? '<span class="st lockst">🔒 Lifetime</span>' : s && s.mastered ? '<span class="st okst">✓ Mastered</span>' : s && s.best != null ? '<span class="st progst">Best ' + s.best + "/10</span>" : FREE_LESSONS.has(l.id) && !paid() ? '<span class="st freest">Free</span>' : ""; return '<li><a href="#/lesson/' + l.id + '"><span><b>' + esc(l.title) + '</b><span class="muted small"> · ' + (l.minutes || 10) + " min</span></span>" + status + "</a></li>"; }).join("") + "</ul></section>").join(""));
};
R.lesson = (id) => {
  if (!me()) return needAuth();
  const l = S.lessons.find((x) => x.id === id); if (!l) return shell("learn", "<p>Lesson not found.</p>");
  if (!lessonOpen(l)) return shell("learn", '<a href="#/learn" class="back">← Learn</a><h1>' + esc(l.title) + "</h1>" + lockCard("This lesson is part of Lifetime", "Free accounts get " + S.freeLessons.length + " starter lessons. Unlock every lesson, unlimited practice and all tools with one payment."));
  return shell("learn", '<a href="#/learn" class="back">← Learn</a><p class="eyebrow">' + esc(viewOf(l.subject).name) + "</p><h1>" + esc(l.title) + '</h1><ol class="stepper" id="stp"><li>Learn</li><li>I do</li><li>We do</li><li>You do</li></ol><div id="ls"></div>');
};
function youdoSet(l, prev) {
  const pool = l.pool.map((id) => ITEMS[id]).filter(Boolean);
  const prevIds = new Set(prev || []);
  const fresh = shuffle(pool.filter((q) => !prevIds.has(q.id))); const old = shuffle(pool.filter((q) => prevIds.has(q.id)));
  return fresh.concat(old).slice(0, 10);
}
function runLesson(id, startStage) {
  const l = S.lessons.find((x) => x.id === id); const host = $("#ls"); if (!host || !l || !lessonOpen(l)) return;
  const u = me(); u.lessons[id] = u.lessons[id] || { attempts: 0, best: null, mastered: false, last: [] }; save();
  const math = isMath(l.subject);
  const setStage = (n) => $("#stp").querySelectorAll("li").forEach((li, i) => li.className = i < n ? "done" : i === n ? "on" : "");
  const learn = (k) => {
    setStage(0); window.scrollTo(0, 0);
    const pages = l.screens.length; 
    let h = '<div class="card">';
    if (k === 0) h += '<p class="goal"><b>Goal:</b> ' + fmt(l.goal, math) + "</p>" + (l.words && l.words.length ? '<div class="words"><h3>Key words</h3><dl>' + l.words.map((w) => "<dt>" + fmt(w.word, math) + "</dt><dd>" + fmt(w.meaning, math) + "</dd>").join("") + "</dl></div>" : "");
    h += '<p class="muted small">Part ' + (k + 1) + " of " + pages + '</p><p class="screen">' + fmt(l.screens[k], math) + "</p>";
    if (k === pages - 1 && l.mistakes && l.mistakes.length) h += '<div class="mist"><h3>Common mistakes</h3><ul>' + l.mistakes.map((m) => "<li>" + fmt(m, math) + "</li>").join("") + "</ul></div>";
    h += '<div class="row">' + (k > 0 ? '<button class="btn ghost" id="pv">Back</button>' : "") + '<button class="btn" id="nx">' + (k < pages - 1 ? "Next" : "Go to I do") + "</button></div></div>";
    host.innerHTML = h;
    $("#nx").onclick = () => (k < pages - 1 ? learn(k + 1) : ido());
    if (k > 0) $("#pv").onclick = () => learn(k - 1);
  };
  const ido = () => {
    setStage(1); window.scrollTo(0, 0); let shown = 0;
    const draw = () => {
      host.innerHTML = '<div class="card"><h3>I do: watch me solve one</h3><p class="qp">' + fmt(l.ido.q, math) + '</p><ol class="steps">' + l.ido.steps.slice(0, shown).map((s) => "<li>" + fmt(s, math) + "</li>").join("") + "</ol>" + (shown >= l.ido.steps.length ? '<p class="answer"><b>Answer:</b> ' + fmt(l.ido.answer, math) + '</p><button class="btn" id="nx">Go to We do</button>' : '<button class="btn" id="st">Show step ' + (shown + 1) + " of " + l.ido.steps.length + "</button>") + "</div>";
      if ($("#st")) $("#st").onclick = () => { shown++; draw(); };
      if ($("#nx")) $("#nx").onclick = () => wedo(0);
    };
    draw();
  };
  const wedo = (k) => {
    setStage(2); window.scrollTo(0, 0);
    if (k >= l.wedo.length) return youdo(youdoSet(l, u.lessons[id].last), 0, 0);
    host.innerHTML = '<div class="card"><h3>We do: try it with hints (' + (k + 1) + " of " + l.wedo.length + ')</h3><div id="qh"></div><div class="nextrow"></div></div>';
    renderQ(l.wedo[k], $("#qh"), { hints: true, onDone: (ok) => { recordAnswer(l.wedo[k], ok); $(".nextrow", host).innerHTML = '<button class="btn" id="nx">' + (k + 1 < l.wedo.length ? "Next" : "Start You do") + "</button>"; $("#nx").onclick = () => wedo(k + 1); } });
  };
  const youdo = (set, k, score) => {
    setStage(3); window.scrollTo(0, 0);
    if (k >= set.length) return result(set, score);
    host.innerHTML = '<div class="card"><h3>You do: on your own</h3><div class="progbar"><span style="width:' + (k * 10) + '%"></span></div><p class="muted small">Question ' + (k + 1) + " of " + set.length + " · " + score + ' right so far</p><div id="qh"></div><div class="nextrow"></div></div>';
    renderQ(set[k], $("#qh"), { onDone: (ok) => { recordAnswer(set[k], ok); const ns = score + (ok ? 1 : 0); $(".nextrow", host).innerHTML = '<button class="btn" id="nx">' + (k + 1 < set.length ? "Next question" : "See my result") + "</button>"; $("#nx").onclick = () => youdo(set, k + 1, ns); } });
  };
  const result = (set, score) => {
    const st = u.lessons[id]; st.attempts++; st.best = Math.max(st.best || 0, score); st.lastScore = score; st.last = set.map((q) => q.id); if (score >= 8) st.mastered = true; st.at = Date.now(); save();
    const idx = allLessons().findIndex((x) => x.id === id); const nxt = allLessons()[idx + 1];
    const nextBtn = (cls) => nxt ? '<a class="btn ' + cls + '" href="#/lesson/' + nxt.id + '">Next lesson</a>' : '<a class="btn ' + cls + '" href="#/learn">Back to Learn</a>';
    let h = '<div class="card result"><h2>' + score + " of 10</h2>";
    if (score >= 8) h += '<p class="okc big2">✓ Mastered!</p><p>You got ' + score + " right. This lesson is marked mastered.</p>" + '<div class="row">' + nextBtn("") + '<a class="btn ghost" href="#/learn">Back to Learn</a></div>';
    else {
      h += '<p class="warnc big2">Not mastered yet</p><p>You need 8 of 10 to master this lesson. ' + (score < 5 ? "It may help to watch the worked example again before you retry." : "You're close. A fresh set of questions will help it stick.") + '</p><div class="row"><button class="btn orange" id="rt">Retry with a fresh set</button>' + nextBtn("ghost") + (score < 5 ? '<button class="btn ghost" id="ri">Review I do first</button>' : "") + "</div>";
    }
    host.innerHTML = h + "</div>";
    if ($("#rt")) $("#rt").onclick = () => youdo(youdoSet(l, st.last), 0, 0);
    if ($("#ri")) $("#ri").onclick = () => ido();
  };
  if (startStage === "youdo") youdo(youdoSet(l, u.lessons[id].last), 0, 0); else learn(0);
}
R.practice = () => {
  const u = me(); if (!u) return needAuth();
  const left = dailyLeft();
  const tools = (S.tools || []).map((t) => '<a class="card tool" href="#/tool/' + t.id + '"><h3>' + esc(t.title) + (t.paidOnly && !paid() ? ' <span class="st lockst">🔒</span>' : "") + "</h3><p>" + esc(t.desc) + "</p></a>").join("");
  return shell("practice", trackChips() + "<h1>Practice</h1>" + (left !== Infinity ? '<p class="pill">' + left + " of " + FREE_DAILY + " free questions left today</p>" : '<p class="pill okp">Unlimited practice</p>') +
    (tools ? '<h2>Study tools</h2><div class="grid2">' + tools + "</div>" : "") +
    '<h2>Subject quizzes</h2><div class="grid2">' + views().map((v) => '<div class="card"><h3>' + esc(v.name) + '</h3><p class="muted small">' + quizPool(v).length + ' questions in the bank. Quizzes are 10 at a time, newest-to-you first.</p><div class="row"><a class="btn" href="#/quiz/' + v.id + '">Start quiz</a><a class="btn ghost" href="#/cards/' + v.id + '">Flashcards</a></div></div>').join("") + "</div>" +
    '<h2>Review</h2><div class="card"><p>' + Object.keys(u.misses).length + ' missed questions saved.</p><a class="btn ghost" href="#/review">Review misses</a></div>');
};
R.quiz = (vid) => { if (!me()) return needAuth(); const v = views().find((x) => x.id === vid); return shell("practice", '<a href="#/practice" class="back">← Practice</a><h1>' + esc(v ? v.name : "Quiz") + ' quiz</h1><div id="qz"></div>'); };
function runQuiz(items, title, onEnd) {
  const host = $("#qz"); if (!host) return; let k = 0, score = 0; const u = me();
  const step = () => {
    if (k >= items.length) { onEnd && onEnd(score, items.length); host.innerHTML = '<div class="card result"><h2>' + score + " of " + items.length + "</h2><p>" + (score / items.length >= 0.8 ? "Great work." : "Missed questions were saved to Review.") + '</p><div class="row"><a class="btn" href="' + location.hash + '" id="again">Another set</a><a class="btn ghost" href="#/review">Review misses</a><a class="btn ghost" href="#/practice">Back to Practice</a></div></div>'; $("#again").onclick = (e) => { e.preventDefault(); route(true); }; return; }
    if (dailyLeft() <= 0) { onEnd && k && onEnd(score, k); host.innerHTML = lockCard("You've used today's free practice", "Free accounts get " + FREE_DAILY + " practice questions a day. Come back tomorrow, or unlock unlimited practice."); return; }
    host.innerHTML = '<div class="card"><div class="progbar"><span style="width:' + Math.round((k / items.length) * 100) + '%"></span></div><p class="muted small">' + esc(title) + " · Question " + (k + 1) + " of " + items.length + '</p><div id="qh"></div><div class="nextrow"></div></div>';
    countQuestion();
    renderQ(items[k], $("#qh"), { onDone: (ok) => { recordAnswer(items[k], ok); if (ok) score++; $(".nextrow", host).innerHTML = '<button class="btn" id="nx">' + (k + 1 < items.length ? "Next question" : "See my score") + "</button>"; $("#nx").onclick = () => { k++; step(); }; } });
  };
  step();
}
function pickQuiz(v) { const u = me(); const pool = quizPool(v); const unseen = shuffle(pool.filter((q) => !u.seen[q.id])); const seen = shuffle(pool.filter((q) => u.seen[q.id])); return unseen.concat(seen).slice(0, 10); }
R.review = () => { const u = me(); if (!u) return needAuth(); const ids = Object.keys(u.misses).filter((i) => ITEMS[i]); return shell("practice", '<a href="#/practice" class="back">← Practice</a><h1>Review misses</h1>' + (ids.length ? '<p class="lead">' + ids.length + ' saved. Get one right and it leaves this list.</p><div class="row"><button class="btn" id="rv">Practice my misses (up to 10)</button></div><ul class="misslist">' + ids.map((i) => { const q = ITEMS[i]; const v = viewOf(q.subject); return "<li><span class=\"muted small\">" + esc(v ? v.name : "") + "</span><br>" + fmt(q.prompt, isMath(q.subject)) + "</li>"; }).join("") + '</ul><div id="qz"></div>' : '<div class="card"><p>No misses saved. Nice. Missed questions from quizzes, lessons and the score check show up here.</p></div>')); };
R.cards = (vid) => {
  if (!me()) return needAuth(); const v = views().find((x) => x.id === vid); if (!v) return "";
  return shell("practice", '<a href="#/practice" class="back">← Practice</a><h1>' + esc(v.name) + ' flashcards</h1><div id="fc"></div>');
};
function cardsFor(v) { const out = []; for (const l of lessonsIn(v)) for (const w of l.words || []) out.push({ front: w.word, back: w.meaning, sub: l.title }); for (const [sid, list] of Object.entries(S.extraCards || {})) if (v.ids.includes(sid) || qsOf(v).includes(sid)) out.push(...list); return out; }
function runCards(list, host, key, free) {
  const u = me(); let deck = shuffle(list.map((_, i) => i)); let k = 0, flipped = false; let known = 0;
  const limit = paid() || !free ? list.length : Math.min(free, list.length);
  deck = deck.filter((i) => i < limit);
  const draw = () => {
    if (k >= deck.length) { host.innerHTML = '<div class="card result"><h2>Deck done</h2><p>You knew ' + known + " of " + deck.length + ".</p>" + (limit < list.length ? lockCard("More cards in Lifetime", "Free accounts see the first " + limit + " of " + list.length + " cards.") : "") + '<button class="btn" id="re">Shuffle and go again</button></div>'; $("#re").onclick = () => runCards(list, host, key, free); return; }
    const c = list[deck[k]];
    host.innerHTML = '<p class="muted small">Card ' + (k + 1) + " of " + deck.length + (limit < list.length ? " (free preview: " + limit + " of " + list.length + ")" : "") + '</p><button class="flash' + (flipped ? " flipped" : "") + '" id="fl" aria-live="polite"><span class="ff">' + (flipped ? '<span class="lbl">Answer</span>' + fmt(c.back) : '<span class="lbl">' + esc(c.label || "Term") + "</span>" + fmt(c.front)) + "</span>" + (c.sub ? '<span class="muted small fsub">' + esc(c.sub) + "</span>" : "") + '</button><p class="small muted center">Tap the card to flip it.</p><div class="row center"><button class="btn ghost" id="ag">Again</button><button class="btn" id="ok">Got it</button></div>';
    $("#fl").onclick = () => { flipped = !flipped; draw(); };
    $("#ag").onclick = () => { deck.push(deck[k]); k++; flipped = false; draw(); };
    $("#ok").onclick = () => { known++; k++; flipped = false; draw(); };
  };
  draw();
}
R.tool = (id) => {
  if (!me()) return needAuth(); const t = (S.tools || []).find((x) => x.id === id); if (!t) return "";
  if (t.paidOnly && !paid()) return shell("practice", '<a href="#/practice" class="back">← Practice</a><h1>' + esc(t.title) + "</h1>" + lockCard(t.title + " is part of Lifetime", t.desc));
  return shell("practice", '<a href="#/practice" class="back">← Practice</a><h1>' + esc(t.title) + '</h1><p class="lead">' + esc(t.intro || t.desc) + '</p><div id="tool"></div>' + (t.source ? '<p class="small muted">Source: ' + t.source + "</p>" : ""));
};
const TOOLRUN = {
  deck(t, host) {
    const modes = t.modes || [["flip", "Flashcards"]];
    let filter = "all";
    const list = () => (typeof t.cards === "function" ? t.cards(track()) : t.cards).filter((c) => filter === "all" || (c.tags || []).includes(filter));
    const draw = (mode) => {
      host.innerHTML = '<div class="row">' + modes.map((m) => '<button class="chip' + (m[0] === mode ? " on" : "") + '" data-m="' + m[0] + '">' + esc(m[1]) + "</button>").join("") + "</div>" + (t.filters ? '<div class="row">' + t.filters.map((f) => '<button class="chip sm' + (f[0] === filter ? " on" : "") + '" data-f="' + f[0] + '">' + esc(f[1]) + "</button>").join("") + "</div>" : "") + '<div id="tb"></div>';
      host.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => draw(b.dataset.m)));
      host.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { filter = b.dataset.f; draw(mode); }));
      const tb = $("#tb");
      if (mode === "flip") runCards(list(), tb, t.id, t.freeLimit);
      else if (mode === "list") tb.innerHTML = '<div class="tablewrap"><table class="tbl"><thead><tr>' + t.columns.map((c) => "<th>" + esc(c[1]) + "</th>").join("") + "</tr></thead><tbody>" + list().slice(0, paid() || !t.freeLimit ? 9999 : t.freeLimit).map((c) => "<tr>" + t.columns.map((col) => "<td>" + fmt(c[col[0]]) + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>" + (!paid() && t.freeLimit && list().length > t.freeLimit ? lockCard("Full list in Lifetime", "Free accounts see the first " + t.freeLimit + ".") : "");
      else if (mode === "quiz") { tb.innerHTML = '<div id="qz"></div>'; const L = list(); const lim = paid() || !t.freeLimit ? L.length : Math.min(t.freeLimit, L.length); runQuiz(shuffle(L.slice(0, lim)).slice(0, 10).map((c, i) => t.makeQ(c, L, i)), t.title); }
      else if (mode.indexOf("interview") === 0) TOOLRUN.interview(t, tb, mode);
    };
    draw(modes[0][0]);
  },
  interview(t, host, mode) {
    const cfg = t.interview(mode, track()); let pool = shuffle(cfg.questions).slice(0, cfg.ask); let k = 0, right = 0, wrong = 0;
    const step = () => {
      if (right >= cfg.pass || wrong >= cfg.fail || k >= pool.length) { const passed = right >= cfg.pass; host.innerHTML = '<div class="card result"><h2>' + (passed ? "✓ You passed this practice interview" : "Not passed this time") + "</h2><p>" + right + " right, " + wrong + " missed. " + esc(cfg.rule) + '</p><button class="btn" id="re">Try a new interview</button></div>'; $("#re").onclick = () => TOOLRUN.interview(t, host, mode); const u = me(); u.tools.interviews = (u.tools.interviews || 0) + 1; save(); return; }
      const q = pool[k];
      host.innerHTML = '<div class="card"><p class="muted small">' + esc(cfg.rule) + '</p><p class="muted small">Question ' + (k + 1) + " · " + right + " right · " + wrong + ' missed</p><p class="qp">' + esc(q.q) + '</p><p class="small muted">Say your answer out loud, like the officer is asking. Then reveal the official answers.</p><button class="btn" id="rv">Reveal official answers</button><div id="ans"></div></div>';
      $("#rv").onclick = () => { $("#rv").remove(); $("#ans").innerHTML = '<div class="fbin"><p><b>Official answers' + (q.need ? " (" + esc(q.need) + ")" : "") + ":</b></p><ul>" + q.a.map((a) => "<li>" + esc(a) + "</li>").join("") + '</ul></div><div class="row"><button class="btn" id="g">I got it right</button><button class="btn ghost" id="b">I missed it</button></div>'; $("#g").onclick = () => { right++; k++; step(); }; $("#b").onclick = () => { wrong++; k++; step(); }; };
    };
    step();
  },
  order(t, host) {
    const drills = t.drills; let di = 0;
    const draw = () => {
      const d = drills[di]; const items = d.pick ? shuffle(d.items).slice(0, d.pick) : d.items.slice(); let shown = shuffle(items); const target = items.slice().sort((a, b) => a.rank - b.rank);
      if (shown.length > 1 && shown.every((x, i) => x.rank === target[i].rank)) shown.reverse();
      const picked = [];
      const render = (res) => {
        host.innerHTML = (drills.length > 1 ? '<div class="row">' + drills.map((x, i) => '<button class="chip' + (i === di ? " on" : "") + '" data-d="' + i + '">' + esc(x.name) + "</button>").join("") + "</div>" : "") + '<div class="card"><p class="qp">' + esc(d.prompt) + '</p><p class="muted small">Tap the items in order. Tap a picked item to undo.</p><div class="pool">' + shown.map((x, i) => picked.includes(i) ? "" : '<button class="tube" data-i="' + i + '">' + (x.color ? '<span class="cap" style="background:' + x.color + '"></span>' : "") + '<span><b>' + esc(x.label) + "</b>" + (x.sub ? '<span class="small muted"> ' + esc(x.sub) + "</span>" : "") + "</span></button>").join("") + '</div><ol class="picked">' + picked.map((i) => '<li><button class="tube on" data-u="' + i + '">' + (shown[i].color ? '<span class="cap" style="background:' + shown[i].color + '"></span>' : "") + "<span><b>" + esc(shown[i].label) + "</b></span></button></li>").join("") + "</ol>" + (res || "") + '<div class="row"><button class="btn" id="ck"' + (picked.length < shown.length ? " disabled" : "") + '>Check order</button><button class="btn ghost" id="nw">New drill</button></div></div>';
        host.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { di = +b.dataset.d; draw(); }));
        host.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { picked.push(+b.dataset.i); render(); }));
        host.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => { picked.splice(picked.indexOf(+b.dataset.u), 1); render(); }));
        $("#nw").onclick = draw;
        $("#ck").onclick = () => {
          const seq = picked.map((i) => shown[i]); const ok = seq.every((x, i) => i === 0 || seq[i - 1].rank <= x.rank);
          const u = me(); u.tools[t.id] = u.tools[t.id] || { tries: 0, right: 0 }; u.tools[t.id].tries++; if (ok) u.tools[t.id].right++; save();
          const ans = '<div class="fbin ' + (ok ? "ok" : "no") + '"><p class="fbt">' + (ok ? "✓ Correct order" : "✗ Not quite. Correct order:") + "</p><ol>" + target.map((x) => "<li><b>" + esc(x.label) + "</b>" + (x.why ? " · " + esc(x.why) : "") + "</li>").join("") + "</ol>" + (d.note ? '<p class="small">' + esc(d.note) + "</p>" : "") + "</div>";
          render(ans); $("#ck").disabled = true;
        };
      };
      render();
    };
    draw();
  },
  checklist(t, host) {
    const u = me(); u.tools[t.id] = u.tools[t.id] || { done: {} }; const st = u.tools[t.id];
    const draw = (mode) => {
      let h = '<div class="row"><button class="chip' + (mode !== "quiz" ? " on" : "") + '" data-m="walk">Walk-through</button><button class="chip' + (mode === "quiz" ? " on" : "") + '" data-m="quiz">Test yourself</button></div>';
      if (mode === "quiz") { host.innerHTML = h + '<div id="qz"></div>'; host.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => draw(b.dataset.m))); const open = t.sections.filter((s, i) => paid() || i < (t.freeSections || 1)); const all = open.flatMap((s) => s.items.map((it) => ({ ...it, sec: s.name }))); runQuiz(shuffle(all).slice(0, 10).map((it, i) => ({ id: t.id + "-q-" + i + "-" + it.name, subject: t.subject, type: "mc", form: "Pick one", prompt: it.sec + ": what do you check on the " + it.name.toLowerCase() + "?", choices: [it.check, ...shuffle(all.filter((x) => x.name !== it.name)).slice(0, 3).map((x) => x.check)], answer: 0, fix: it.name + ": " + it.check })), t.title); return; }
      const total = t.sections.reduce((a, s) => a + s.items.length, 0); const done = Object.keys(st.done).length;
      h += '<p class="pill">' + done + " of " + total + ' items checked</p><button class="btn ghost sm" id="clr">Clear checks</button>';
      t.sections.forEach((s, si) => {
        const locked = !paid() && si >= (t.freeSections || 1);
        h += '<section class="card"><h3>' + (si + 1) + ". " + esc(s.name) + "</h3>" + (s.note ? '<p class="small muted">' + esc(s.note) + "</p>" : "") + (locked ? lockCard("This section is part of Lifetime", "Free accounts get the first " + (t.freeSections || 1) + " section(s).") : '<ul class="checklist">' + s.items.map((it, ii) => { const key = si + ":" + ii; return '<li><label class="cb"><input type="checkbox" data-k="' + key + '"' + (st.done[key] ? " checked" : "") + "> <span><b>" + esc(it.name) + "</b><br><span class=\"small\">" + esc(it.check) + "</span></span></label></li>"; }).join("") + "</ul>") + "</section>";
      });
      host.innerHTML = h;
      host.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => draw(b.dataset.m)));
      host.querySelectorAll("[data-k]").forEach((c) => (c.onchange = () => { if (c.checked) st.done[c.dataset.k] = 1; else delete st.done[c.dataset.k]; save(); $(".pill", host).textContent = Object.keys(st.done).length + " of " + total + " items checked"; }));
      $("#clr").onclick = () => { st.done = {}; save(); draw("walk"); };
    };
    draw("walk");
  },
};
R.progress = () => {
  const u = me(); if (!u) return needAuth();
  const rows = views().map((v) => { const ls = lessonsIn(v); const m = ls.filter((l) => mastered(l.id)).length; const pool = quizPool(v); let seen = 0, missed = 0; pool.forEach((q) => { if (u.seen[q.id]) seen++; if (u.misses[q.id]) missed++; }); const acc = seen ? Math.round(((seen - missed) / seen) * 100) : null; return '<div class="srow"><div><b>' + esc(v.name) + '</b><div class="muted small">' + m + " of " + ls.length + " lessons mastered · " + seen + " of " + pool.length + ' questions tried</div></div><div class="bar"><span style="width:' + Math.round((m / ls.length) * 100) + '%"></span></div><div class="sc">' + (acc == null ? '<span class="muted">No data</span>' : "<b>" + acc + "%</b><span class=\"muted small\">accuracy</span>") + "</div></div>"; }).join("");
  const q = u.quizzes.slice(-8).reverse();
  const c = u.checks.slice(-5).reverse();
  return shell("progress", "<h1>Progress</h1><div class=\"card\"><h3>By area</h3>" + rows + "</div>" +
    '<div class="grid2"><div class="card"><h3>Recent quizzes</h3>' + (q.length ? '<ul class="plain">' + q.map((x) => "<li>" + esc(x.title) + ": <b>" + x.score + "/" + x.total + '</b> <span class="muted small">' + new Date(x.at).toLocaleDateString() + "</span></li>").join("") + "</ul>" : '<p class="muted">No quizzes yet.</p>') + '</div><div class="card"><h3>Score checks</h3>' + (c.length ? '<ul class="plain">' + c.map((x) => "<li><b>" + Math.round(x.pct * 100) + '%</b> <span class="muted small">' + new Date(x.at).toLocaleDateString() + "</span></li>").join("") + '</ul><a href="#/results">Latest results</a>' : '<p class="muted">None yet.</p><a class="btn ghost" href="#/check">Take the score check</a>') + "</div></div>");
};
R.plan = () => {
  const u = me(); if (!u) return needAuth();
  const total = allLessons().length; const done = allLessons().filter((l) => mastered(l.id)).length; const left = total - done;
  const fresh = !done && !u.quizzes.length;
  let pace = "";
  if (u.plan.testDate) {
    const days = Math.ceil((new Date(u.plan.testDate + "T12:00") - new Date()) / 864e5);
    if (days < 0) pace = '<p class="warn">That date has passed. Pick a new test date.</p>';
    else { const weeks = Math.max(1, days / 7); const perWeek = Math.ceil(left / weeks); pace = '<div class="pace"><div><b>' + days + '</b><span>days to test</span></div><div><b>' + left + '</b><span>lessons left</span></div><div><b>' + perWeek + "</b><span>lessons / week</span></div></div><p>" + (left === 0 ? "Every lesson is mastered. Use quizzes and the score check to stay sharp." : "To finish every lesson before test day, master about <b>" + perWeek + "</b> lesson" + (perWeek === 1 ? "" : "s") + " a week" + (days < 7 ? " (your test is very close: focus on your weakest area first)" : "") + ".") + "</p>"; }
  }
  const fields = (S.planFields || []).map((f) => '<label>' + esc(f.label) + (f.type === "select" ? '<select class="inp" name="' + f.id + '">' + f.options.map((o) => '<option value="' + o[0] + '"' + ((u.plan[f.id] || f.def) === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("") + "</select>" : '<input class="inp" type="' + f.type + '" name="' + f.id + '" value="' + esc(u.plan[f.id] || "") + '">') + (f.help ? '<span class="small muted">' + esc(f.help) + "</span>" : "") + "</label>").join("");
  return shell("plan", "<h1>My Plan</h1>" + (fresh ? '<span class="pill">Just getting started</span>' : '<span class="pill okp">' + done + " of " + total + " lessons mastered</span>") +
    '<div class="card"><form id="pl"><label>Test date<input class="inp" type="date" name="testDate" value="' + esc(u.plan.testDate || "") + '"></label>' + fields + '<button class="btn" type="submit">Save plan</button></form>' + (S.planInfo ? '<div id="pinfo">' + S.planInfo(u.plan) + "</div>" : "") + "</div>" +
    '<div class="card"><h3>Your pace</h3>' + (pace || (fresh ? "<p>You're just getting started. Set a test date and we'll work out how many lessons a week you need.</p>" : "<p>Set a test date to see your weekly pace.</p>")) + "</div>");
};
R.account = () => {
  const u = me(); if (!u) return needAuth();
  return shell("account", '<h1>Account & Settings</h1><div class="card"><h3>Profile</h3><form id="pf"><label>First name<input class="inp" name="name" value="' + esc(u.name) + '"></label><p class="muted small">Email: ' + esc(u.email) + '</p><button class="btn ghost" type="submit">Save name</button></form></div>' +
    '<div class="card"><h3>Plan</h3><p>' + (u.paid ? '<span class="pill okp">Lifetime (test unlock)</span> since ' + new Date(u.paidAt).toLocaleString() : '<span class="pill">Free plan</span>') + "</p>" + (u.paid ? '<button class="btn ghost" id="relock">Go back to the free plan (test)</button>' : '<a class="btn" href="#/pricing">See Lifetime · ' + esc(S.price) + "</a>") + "</div>" +
    '<div class="card"><h3>Display</h3><label class="cb"><input type="checkbox" id="bigtext"' + (u.settings.big ? " checked" : "") + '> <span>Larger text</span></label><label class="cb"><input type="checkbox" id="banners"> <span>Show dismissed tips again</span></label></div>' +
    '<div class="card danger"><h3>Test tools</h3><p>Reset test data wipes every account, score, and setting this site saved in this browser, so you can test from scratch.</p><button class="btn red" id="reset">Reset test data</button></div>' +
    '<div class="row"><button class="btn ghost" id="lo">Log out</button></div>');
};
R.pricing = () => {
  const u = me();
  return shell(u ? "account" : "", '<h1>Pricing</h1><p class="lead">One simple price. No subscription.</p><div class="grid2"><div class="card"><h3>Free</h3><p class="price">$0</p><ul class="ticks"><li>Free score check with score gap</li><li>' + S.freeLessons.length + " starter lessons</li><li>" + FREE_DAILY + " practice questions a day</li><li>Flashcards and review of misses</li></ul>" + (u ? "" : '<a class="btn ghost" href="#/signup">Create free account</a>') + '</div><div class="card best"><h3>Lifetime</h3><p class="price">' + esc(S.price) + ' <span class="small muted">one time</span></p><ul class="ticks"><li>All ' + S.lessons.length + " lessons</li><li>Unlimited practice quizzes</li>" + (S.tools || []).map((t) => "<li>" + esc(t.title) + "</li>").join("") + '<li>Every future update</li></ul><a class="btn big" href="#/checkout">' + (u && u.paid ? "You have Lifetime ✓" : "Get Lifetime") + '</a><p class="small muted">Placeholder price for this test build. Checkout is simulated: no real payment.</p></div></div>');
};
R.checkout = () => {
  const u = me(); if (!u) { DB.guest.afterAuth = "#/checkout"; save(); return needAuth(); }
  if (u.paid) return shell("account", '<div class="card"><h2>You already have Lifetime ✓</h2><a class="btn" href="#/today">Go to Today</a></div>');
  return shell("account", '<div class="authbox card"><div class="banner warnb static"><div><b>Test mode: no real payment.</b> This checkout is simulated. No card is charged and nothing leaves this browser.</div></div><h1>Checkout</h1><p>' + esc(S.name) + " Lifetime · <b>" + esc(S.price) + '</b> one time</p><form id="co"><label>Card number<input class="inp" value="4242 4242 4242 4242" readonly></label><div class="row"><label>Expiry<input class="inp" value="12 / 34" readonly></label><label>CVC<input class="inp" value="123" readonly></label></div><label>Name on card<input class="inp" value="' + esc(u.name) + '"></label><button class="btn big" type="submit" id="pay">Pay ' + esc(S.price) + ' (simulated)</button></form><p class="small muted">Signed in as ' + esc(u.email) + "</p></div>");
};
R.success = () => shell("account", '<div class="card result"><h1>✓ Lifetime unlocked</h1><p>Test unlock: every lesson, unlimited practice and all tools are open on this account. No money moved.</p><a class="btn" href="#/learn">Go to Learn</a></div>');
R.terms = () => shell("", '<h1>Terms (draft)</h1><div class="card prose">' + S.terms + "</div>");
R.privacy = () => shell("", '<h1>Privacy Policy (draft)</h1><div class="card prose"><p>This test build stores your account, progress and settings only in your browser (localStorage). Nothing is sent to a server. There are no cookies, analytics or real emails. Clearing your browser data or using <b>Reset test data</b> deletes everything.</p><p>Passwords are stored as a simple scrambled value in your browser for testing only. Do not reuse a real password here.</p></div>');
R.about = () => shell("", '<h1>About & sources</h1><div class="card prose"><p>' + esc(S.notice) + "</p>" + (S.extraNotice ? "<p>" + esc(S.extraNotice) + "</p>" : "") + S.about + "</div>");

/* ---------- router ---------- */
function route(force) {
  const h = location.hash.replace(/^#\/?/, "") || "";
  const [name, arg] = h.split("/");
  const fn = R[name || "home"] || R.home;
  if (me() && me().settings.big) document.documentElement.classList.add("big"); else document.documentElement.classList.remove("big");
  app.innerHTML = shell(TABS.some((t) => t[0] === name) ? name : "", skeleton());
  setTimeout(() => {
    const html = fn(arg); if (!html) return;
    app.innerHTML = html; window.scrollTo(0, 0);
    after(name || "home", arg);
    const m = $("#main h1"); if (m && force !== "nofocus") { m.setAttribute("tabindex", "-1"); }
  }, 220);
}
function after(name, arg) {
  app.querySelectorAll("[data-dismiss]").forEach((b) => (b.onclick = () => { dismiss(b.dataset.dismiss); b.closest(".banner").remove(); }));
  app.querySelectorAll("[data-pwt]").forEach((b) => (b.onclick = () => { const i = b.previousElementSibling; const show = i.type === "password"; i.type = show ? "text" : "password"; b.textContent = show ? "Hide" : "Show"; b.setAttribute("aria-label", show ? "Hide password" : "Show password"); }));
  app.querySelectorAll("[data-track]").forEach((b) => (b.onclick = () => { DB.guest.track = b.dataset.track; if (me()) me().plan.track = b.dataset.track; save(); route(); }));
  if (name === "check") runCheck();
  if (name === "lesson") runLesson(arg);
  if (name === "quiz") { const v = views().find((x) => x.id === arg); if (v) runQuiz(pickQuiz(v), v.name + " quiz", (s, n) => { me().quizzes.push({ title: v.name, score: s, total: n, at: Date.now() }); save(); }); }
  if (name === "review" && $("#rv")) $("#rv").onclick = () => { $(".misslist").remove(); $("#rv").remove(); const ids = shuffle(Object.keys(me().misses).filter((i) => ITEMS[i])).slice(0, 10); runQuiz(ids.map((i) => ITEMS[i]), "Review", (s, n) => { me().quizzes.push({ title: "Review misses", score: s, total: n, at: Date.now() }); save(); }); };
  if (name === "cards") { const v = views().find((x) => x.id === arg); if (v) runCards(cardsFor(v), $("#fc"), "cards-" + v.id, 0); }
  if (name === "tool") { const t = (S.tools || []).find((x) => x.id === arg); if (t && $("#tool")) TOOLRUN[t.type](t, $("#tool")); }
  const su = $("#su"); if (su) su.onsubmit = (e) => {
    e.preventDefault(); const f = new FormData(su); const err = $(".err", su);
    const name = (f.get("name") || "").trim(), email = (f.get("email") || "").trim().toLowerCase(), pw = f.get("pw") || "";
    if (!name) return (err.textContent = "Please enter your first name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return (err.textContent = "Please enter a valid email address.");
    if (pw.length < 8) return (err.textContent = "Your password needs at least 8 characters.");
    if (!f.get("terms")) { err.textContent = "Please agree to the Terms and Privacy Policy to create your account."; su.querySelector(".cb").classList.add("needs"); return; }
    if (DB.users[email]) return (err.textContent = "That email already has an account here. Log in instead.");
    const u = newUser(name, email, pw); if (DB.guest.check) { u.checks.push(DB.guest.check); delete DB.guest.check; } if (DB.guest.track) u.plan.track = DB.guest.track;
    DB.users[email] = u; DB.session = email; save(); const go = DB.guest.afterAuth || "#/today"; delete DB.guest.afterAuth; save(); toast("Account created"); location.hash = go;
  };
  const li = $("#li"); if (li) li.onsubmit = (e) => {
    e.preventDefault(); const f = new FormData(li); const email = (f.get("email") || "").trim().toLowerCase(); const u = DB.users[email]; const err = $(".err", li);
    if (!u || u.pw !== hash(email + "|" + (f.get("pw") || ""))) return (err.textContent = "That email and password don't match an account in this browser.");
    DB.session = email; save(); const go = DB.guest.afterAuth || "#/today"; delete DB.guest.afterAuth; save(); location.hash = go;
  };
  const pl = $("#pl"); if (pl) pl.onsubmit = (e) => { e.preventDefault(); const f = new FormData(pl); const u = me(); for (const [k, v] of f.entries()) u.plan[k] = v; if (S.onPlanSave) S.onPlanSave(u.plan); save(); toast("Plan saved"); route(); };
  const pf = $("#pf"); if (pf) pf.onsubmit = (e) => { e.preventDefault(); const n = new FormData(pf).get("name").trim(); if (n) { me().name = n; save(); toast("Name saved"); } };
  if ($("#reset")) $("#reset").onclick = () => { if (confirm("Reset all test data for " + S.name + " in this browser? This deletes every account and all progress here.")) { localStorage.removeItem(KEY); DB = { users: {}, guest: { dismissed: {} } }; toast("Test data reset"); location.hash = "#/"; route(); } };
  if ($("#lo")) $("#lo").onclick = () => { DB.session = null; save(); location.hash = "#/"; };
  if ($("#relock")) $("#relock").onclick = () => { me().paid = false; save(); toast("Back on the free plan"); route(); };
  if ($("#bigtext")) $("#bigtext").onchange = (e) => { me().settings.big = e.target.checked; save(); route(); };
  if ($("#banners")) $("#banners").onchange = () => { me().dismissed = {}; DB.guest.dismissed = {}; save(); toast("Tips will show again"); };
  const co = $("#co"); if (co) co.onsubmit = (e) => { e.preventDefault(); const b = $("#pay"); b.disabled = true; b.textContent = "Processing (simulated)…"; setTimeout(() => { const u = me(); u.paid = true; u.paidAt = Date.now(); save(); location.hash = "#/success"; }, 900); };
}
window.LOCKIN = { fmt: fmt };
window.addEventListener("hashchange", () => route());
route();
})();
