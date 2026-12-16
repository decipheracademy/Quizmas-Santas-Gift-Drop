// Quizmas scoreboard · the pop-up on the results screen and the projector page.
// Reads the public scoreboard from the Google Apps Script (names arrive as "Ada O.", never full names).
// Each student appears once per game with their latest score. Positions are worked out here.

const LEVELS = [
  { key: "b13", label: "Basic 1–3" },
  { key: "b46", label: "Basic 4–6" },
  { key: "jss", label: "JSS 1–3" },
  { key: "ss", label: "SS 1–3" },
  { key: "all", label: "All" },
];
// Games whose score is not out of 100 count as a share of that game's top score in a Total.
const OPEN_SCORE_GAMES = ["junkyard-orbit", "gift-drop"];

const cfg = () => window.DR_CONFIG || {};
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function bandOfGradeNumber(n) { n = Number(n) || 0; return n <= 0 ? "all" : n <= 3 ? "b13" : n <= 6 ? "b46" : n <= 9 ? "jss" : "ss"; }
// The same short code the sheet makes from "name + class", so a player can find their own row.
export function playerCode(name, classLabel) {
  const s = String(name || "").trim().replace(/\s+/g, " ").toUpperCase() + "|" + String(classLabel || "").toUpperCase();
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// ---------------------------------------------------------------- data
async function load(board) {
  const url = cfg().SHEETS_URL;
  if (!url) throw new Error("no-url");
  const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}action=board&board=${encodeURIComponent(board)}&t=${Date.now()}`, { cache: "no-store" });
  const d = await res.json();
  if (!d.ok) throw new Error(d.error || "failed");
  return d;
}
const totalKey = "__total";
// Rows for one view (a game or the total) and one level, with positions.
export function ranked(data, view, level) {
  let rows;
  if (view === totalKey) {
    const top = {};
    for (const g of data.games) if (OPEN_SCORE_GAMES.includes(g.key)) top[g.key] = Math.max(1, ...data.rows.filter((r) => r.g === g.key).map((r) => r.s));
    const by = {};
    for (const r of data.rows) {
      const part = OPEN_SCORE_GAMES.includes(r.g) ? Math.round((r.s / top[r.g]) * 100) : r.s;
      const p = by[r.c] || (by[r.c] = { ...r, s: 0, played: 0 });
      p.s += part;
      p.played++;
    }
    rows = Object.values(by).map((r) => ({ ...r, max: data.games.length * 100 }));
  } else {
    const open = OPEN_SCORE_GAMES.includes(view);
    const top = open ? Math.max(1, ...data.rows.filter((r) => r.g === view).map((r) => r.s)) : 100;
    rows = data.rows.filter((r) => r.g === view).map((r) => ({ ...r, max: top, open }));
  }
  if (level !== "all") rows = rows.filter((r) => r.b === level);
  rows.sort((a, b) => b.s - a.s || a.n.localeCompare(b.n));
  let pos = 0;
  rows.forEach((r, i) => { pos = i > 0 && r.s === rows[i - 1].s ? pos : i + 1; r.pos = pos; });
  return rows;
}
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const medal = (p) => ["", "🥇", "🥈", "🥉"][p] || "";
function badge(r) {
  const pct = (r.s / r.max) * 100;
  if (!r.open && r.s >= r.max) return ["💯", "Perfect score"];
  if (pct >= 90) return ["⭐", "Master"];
  if (pct >= 75) return ["🔥", "Pro"];
  if (pct >= 55) return ["🚀", "Rising star"];
  return null;
}
const gameLabel = (data, view) => (view === totalKey ? `${data.name} Total` : (data.games.find((g) => g.key === view) || {}).name || "");

// ---------------------------------------------------------------- styles (added once)
function css() {
  if (document.getElementById("qz-sb-css")) return;
  const s = document.createElement("style");
  s.id = "qz-sb-css";
  s.textContent = `
.qsb-overlay{position:fixed;inset:0;z-index:9000;background:rgba(3,12,30,.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;animation:qsbFade .25s}
@keyframes qsbFade{from{opacity:0}}
.qsb{--n:#061a3a;--b:#0b2f6b;--s:#4fc3f7;--g:#f6c453;width:min(680px,100%);max-height:min(92vh,900px);display:flex;flex-direction:column;background:linear-gradient(180deg,#0f2a5c,#061a3a);color:#fff;border:2px solid rgba(79,195,247,.45);border-radius:22px;box-shadow:0 24px 60px rgba(0,0,0,.55);overflow:hidden;font-family:Nunito,"Segoe UI",system-ui,sans-serif;animation:qsbPop .35s cubic-bezier(.3,1.4,.5,1)}
@keyframes qsbPop{from{transform:scale(.9) translateY(20px);opacity:0}}
.qsb-head{display:flex;align-items:center;gap:10px;padding:14px 16px 8px}
.qsb-head h2{margin:0;flex:1;font:800 clamp(1.15rem,4.5vw,1.5rem)/1.1 "Baloo 2",Nunito,sans-serif;color:#fff}
.qsb-head h2 small{display:block;font:800 .68rem Nunito,sans-serif;letter-spacing:.14em;color:var(--s);text-transform:uppercase}
.qsb-x,.qsb-r{flex:none;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:1.1rem;cursor:pointer}
.qsb-x:hover,.qsb-r:hover{background:rgba(255,255,255,.22)}
.qsb-switch{display:flex;flex-wrap:wrap;gap:6px;padding:4px 16px 8px}
.qsb-switch button{flex:1 0 auto;border:2px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#fff;border-radius:999px;padding:8px 14px;font:800 .86rem Nunito,sans-serif;cursor:pointer;white-space:nowrap}
.qsb-switch button.on{background:var(--g);border-color:var(--g);color:#3b2500}
.qsb-tabs{display:flex;gap:4px;padding:0 16px;border-bottom:2px solid rgba(255,255,255,.1);overflow-x:auto;scrollbar-width:none}
.qsb-tabs button{flex:1 0 auto;border:0;background:none;color:#cbd5e1;padding:9px 10px 8px;font:800 .84rem Nunito,sans-serif;cursor:pointer;border-bottom:3px solid transparent;margin-bottom:-2px;white-space:nowrap}
.qsb-tabs button.on{color:#fff;border-bottom-color:var(--s)}
.qsb-tabs button i{font-style:normal;font-size:.7rem;color:#94a3b8;margin-left:3px}
.qsb-body{flex:1;min-height:180px;overflow-y:auto;padding:10px 12px 14px;-webkit-overflow-scrolling:touch}
.qsb-row{display:grid;grid-template-columns:46px 1fr auto;align-items:center;gap:10px;padding:9px 12px;margin:0 0 6px;border-radius:14px;background:rgba(255,255,255,.06);animation:qsbIn .35s both}
@keyframes qsbIn{from{opacity:0;transform:translateY(8px)}}
.qsb-row.p1{background:linear-gradient(90deg,rgba(246,196,83,.32),rgba(246,196,83,.08));box-shadow:inset 0 0 0 2px rgba(246,196,83,.6)}
.qsb-row.p2{background:linear-gradient(90deg,rgba(203,213,225,.26),rgba(203,213,225,.06));box-shadow:inset 0 0 0 2px rgba(203,213,225,.45)}
.qsb-row.p3{background:linear-gradient(90deg,rgba(217,119,6,.28),rgba(217,119,6,.06));box-shadow:inset 0 0 0 2px rgba(217,119,6,.5)}
.qsb-row.me{outline:3px solid var(--s);outline-offset:1px}
.qsb-pos{text-align:center;font:800 1.05rem "Baloo 2",Nunito,sans-serif;color:#cbd5e1;line-height:1}
.qsb-pos .m{display:block;font-size:1.6rem}
.qsb-pos small{font-size:.7rem}
.qsb-who{min-width:0}
.qsb-who b{display:block;font:800 1.02rem/1.2 Nunito,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qsb-who span{display:flex;flex-wrap:wrap;gap:4px 8px;font-size:.76rem;color:#cbd5e1;font-weight:700;margin-top:2px}
.qsb-badge{background:rgba(255,255,255,.12);border-radius:999px;padding:0 7px;color:#fff}
.qsb-score{text-align:right;font:800 1.3rem "Baloo 2",Nunito,sans-serif;color:var(--g);line-height:1}
.qsb-score small{display:block;font:700 .66rem Nunito,sans-serif;color:#94a3b8}
.qsb-msg{text-align:center;padding:34px 16px;color:#e3f5ff;font-weight:800}
.qsb-msg .big{display:block;font-size:2.6rem;margin-bottom:8px}
.qsb-msg h3{margin:0 0 6px;font:800 1.35rem "Baloo 2",Nunito,sans-serif;color:var(--g)}
.qsb-msg p{margin:0;font-weight:700;color:#cbd5e1;font-size:.9rem}
.qsb-foot{padding:8px 16px 12px;font-size:.72rem;color:#94a3b8;font-weight:700;text-align:center;border-top:1px solid rgba(255,255,255,.08)}
.qsb-spin{width:34px;height:34px;border-radius:50%;border:4px solid rgba(255,255,255,.15);border-top-color:var(--s);margin:0 auto 10px;animation:qsbSpin .8s linear infinite}
@keyframes qsbSpin{to{transform:rotate(360deg)}}
.qsb-btn{display:inline-flex;align-items:center;gap:8px}
@media (max-width:520px){.qsb-overlay{padding:0;align-items:flex-end}.qsb{border-radius:22px 22px 0 0;max-height:94vh;border-width:2px 0 0}.qsb-row{grid-template-columns:40px 1fr auto;padding:8px 10px}}
@media (max-width:520px){.qsb-switch button{padding:7px 10px;font-size:.8rem}.qsb-tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:0;padding:0 6px}.qsb-tabs button{white-space:normal;padding:7px 2px 6px;font-size:.72rem;line-height:1.15}.qsb-tabs button i{display:block;margin:2px 0 0}}
@media (max-height:480px){.qsb{max-height:98vh}.qsb-head{padding:8px 14px 4px}.qsb-switch{padding:2px 14px 4px}.qsb-switch button{padding:5px 10px}.qsb-tabs button{padding:6px 8px}}
@media (prefers-reduced-motion:reduce){.qsb-overlay,.qsb,.qsb-row{animation:none}}
`;
  document.head.appendChild(s);
}

function rowHtml(r, me, i) {
  const bd = badge(r);
  const unit = r.open ? "pts" : `/ ${r.max}`;
  const raw = r.open ? r.s : r.s;
  return `<div class="qsb-row ${r.pos <= 3 ? "p" + r.pos : ""} ${r.c === me ? "me" : ""}" style="animation-delay:${Math.min(i, 12) * 0.03}s">
    <div class="qsb-pos">${medal(r.pos) ? `<span class="m">${medal(r.pos)}</span>` : ""}${ordinal(r.pos)}</div>
    <div class="qsb-who"><b>${esc(r.n)}</b><span>${esc(r.cl)}${bd ? `<em class="qsb-badge">${bd[0]} ${bd[1]}</em>` : ""}${r.played === 1 && r.max > 100 ? '<em class="qsb-badge">1 of 2 games</em>' : ""}</span></div>
    <div class="qsb-score">${raw}<small>${unit}</small></div></div>`;
}
const soon = (title) => `<div class="qsb-msg"><span class="big">🎁</span><h3>Results coming soon…</h3><p>${title}</p></div>`;

// ---------------------------------------------------------------- the pop-up
export function openScoreboard({ board, game, name, grade } = {}) {
  css();
  board = board || cfg().BOARD;
  const me = name && grade ? playerCode(name, grade.label || grade) : "";
  let level = grade && grade.n ? bandOfGradeNumber(grade.n) : "all";
  let view = game || null;
  let data = null;
  const ov = document.createElement("div");
  ov.className = "qsb-overlay";
  ov.innerHTML = `<div class="qsb" role="dialog" aria-modal="true" aria-label="Scoreboard">
    <div class="qsb-head"><h2><small>Quizmas scoreboard</small><span id="qsbTitle">🏆 Scoreboard</span></h2><button class="qsb-r" title="Refresh" aria-label="Refresh">↻</button><button class="qsb-x" aria-label="Close">✕</button></div>
    <div class="qsb-switch" role="tablist"></div><div class="qsb-tabs" role="tablist"></div>
    <div class="qsb-body"><div class="qsb-msg"><div class="qsb-spin"></div><p>Loading the scoreboard…</p></div></div>
    <div class="qsb-foot">Each student's latest score · Names show as first name + initial</div></div>`;
  document.body.appendChild(ov);
  const $ = (s) => ov.querySelector(s);
  const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
  $(".qsb-x").addEventListener("click", close);
  setTimeout(() => $(".qsb-x").focus(), 50);
  const render = () => {
    $("#qsbTitle").textContent = `🏆 ${data.name} Scoreboard`;
    if (data.hidden) {
      $(".qsb-switch").innerHTML = "";
      $(".qsb-tabs").innerHTML = "";
      $(".qsb-body").innerHTML = soon("The scores are hidden for now. Check back after the announcement!");
      return;
    }
    if (!view || (view !== totalKey && !data.games.some((g) => g.key === view))) view = data.games[0].key;
    // A board with only one game has no Total.
    const views = [...data.games.map((g) => [g.key, g.name]), ...(data.games.length > 1 ? [[totalKey, `${data.name} Total${data.totalShown ? "" : " 🔒"}`]] : [])];
    $(".qsb-switch").innerHTML = views.map(([k, l]) => `<button class="${k === view ? "on" : ""}" data-v="${k}" role="tab" aria-selected="${k === view}">${esc(l)}</button>`).join("");
    if (view === totalKey && !data.totalShown) {
      $(".qsb-tabs").innerHTML = "";
      $(".qsb-body").innerHTML = soon(`The ${esc(data.name)} Total (both games added together) will be revealed by the Quizmas team.`);
      return;
    }
    $(".qsb-tabs").innerHTML = LEVELS.map((l) => `<button class="${l.key === level ? "on" : ""}" data-l="${l.key}" role="tab" aria-selected="${l.key === level}">${l.label}<i>${ranked(data, view, l.key).length}</i></button>`).join("");
    const rows = ranked(data, view, level);
    $(".qsb-body").innerHTML = rows.length ? rows.map((r, i) => rowHtml(r, me, i)).join("")
      : `<div class="qsb-msg"><span class="big">🎮</span><h3>No scores yet</h3><p>Be the first on the ${esc(gameLabel(data, view))} board for ${esc(LEVELS.find((l) => l.key === level).label)}!</p></div>`;
    const mine = $(".qsb-row.me");
    if (mine) mine.scrollIntoView({ block: "center" });
  };
  ov.addEventListener("click", (e) => {
    const v = e.target.closest("[data-v]"), l = e.target.closest("[data-l]");
    if (v) { view = v.dataset.v; render(); }
    if (l) { level = l.dataset.l; render(); }
  });
  const fetchIt = async () => {
    $(".qsb-r").disabled = true;
    try {
      data = await load(board);
      render();
    } catch {
      $(".qsb-body").innerHTML = `<div class="qsb-msg"><span class="big">📡</span><h3>Can't load the scoreboard</h3><p>Check the internet connection, then tap ↻ to try again.</p></div>`;
    }
    $(".qsb-r").disabled = false;
  };
  $(".qsb-r").addEventListener("click", fetchIt);
  fetchIt();
  return close;
}

// A ready-made "🏆 Scoreboard" button. getPlayer() returns { name, grade } when clicked.
export function scoreboardButton(className, getPlayer, game) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = className;
  b.innerHTML = "🏆 Scoreboard";
  b.addEventListener("click", () => openScoreboard({ ...(getPlayer() || {}), game }));
  return b;
}

// ---------------------------------------------------------------- projector page
export function mountProjector(root, { board } = {}) {
  board = board || cfg().BOARD;
  css();
  const P = document.createElement("style");
  P.textContent = `
html,body{margin:0;height:100%;background:radial-gradient(circle at 50% 0%,#13306a,#061a3a 65%);color:#fff;font-family:Nunito,"Segoe UI",system-ui,sans-serif;overflow:hidden}
.pj{height:100vh;display:flex;flex-direction:column;padding:2vh 3vw;box-sizing:border-box;gap:1.6vh}
.pj-top{display:flex;align-items:center;gap:2vw}
.pj-top h1{margin:0;flex:1;font:400 clamp(1.4rem,3.6vw,3.4rem)/1 Bungee,"Baloo 2",sans-serif;color:#fff;text-shadow:0 0 24px rgba(79,195,247,.6)}
.pj-top h1 small{display:block;font:800 clamp(.7rem,1.1vw,1.1rem) Nunito,sans-serif;letter-spacing:.3em;color:#4fc3f7;margin-bottom:.5vh}
.pj-view{text-align:right;font:800 clamp(1rem,2.1vw,2rem)/1.15 "Baloo 2",Nunito,sans-serif;color:#f6c453}
.pj-view small{display:block;font:800 clamp(.7rem,1.1vw,1.1rem) Nunito,sans-serif;color:#cbd5e1}
.pj-dots{display:flex;gap:6px;justify-content:flex-end;margin-top:6px}.pj-dots i{width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.2)}.pj-dots i.on{background:#f6c453}
.pj-main{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:3vw;align-items:stretch}
.pj-podium{display:flex;align-items:flex-end;justify-content:center;gap:1.4vw;padding-bottom:1vh}
.pj-step{flex:1;max-width:15vw;display:flex;flex-direction:column;align-items:center;text-align:center;animation:pjUp .8s cubic-bezier(.3,1.4,.5,1) both}
.pj-step:nth-child(1){animation-delay:.25s}.pj-step:nth-child(3){animation-delay:.45s}
@keyframes pjUp{from{transform:translateY(40px);opacity:0}}
.pj-step .m{font-size:clamp(2rem,5vw,5.5rem);line-height:1;filter:drop-shadow(0 6px 10px rgba(0,0,0,.4))}
.pj-step b{font:800 clamp(.95rem,1.9vw,1.9rem)/1.15 "Baloo 2",Nunito,sans-serif;margin:.6vh 0 .2vh;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pj-step span{font-size:clamp(.7rem,1.1vw,1.1rem);font-weight:800;color:#cbd5e1}
.pj-block{width:100%;margin-top:1vh;border-radius:14px 14px 0 0;display:flex;align-items:flex-start;justify-content:center;padding-top:1.4vh;font:800 clamp(1.4rem,3vw,3rem) "Baloo 2",Nunito,sans-serif;color:#3b2500}
.pj-step.g .pj-block{height:34vh;background:linear-gradient(180deg,#ffe08a,#f6c453)}
.pj-step.s .pj-block{height:25vh;background:linear-gradient(180deg,#f1f5f9,#cbd5e1)}
.pj-step.b .pj-block{height:18vh;background:linear-gradient(180deg,#f4b183,#d97706);color:#3b1600}
.pj-list{position:relative;overflow:hidden;border-radius:18px;background:rgba(255,255,255,.05);border:2px solid rgba(255,255,255,.08)}
.pj-list .qsb-row{margin:0 1vw .8vh;padding:1.1vh 1.2vw;grid-template-columns:4.2vw 1fr auto;animation:none}
.pj-list .qsb-who b{font-size:clamp(.9rem,1.7vw,1.7rem)}.pj-list .qsb-who span{font-size:clamp(.66rem,1vw,1rem)}
.pj-list .qsb-score{font-size:clamp(1.1rem,2.1vw,2.1rem)}.pj-list .qsb-pos{font-size:clamp(.9rem,1.6vw,1.6rem)}
.pj-scroll{padding-top:1vh}
.pj-scroll.move{animation:pjScroll linear infinite}
@keyframes pjScroll{0%,8%{transform:translateY(0)}92%,100%{transform:translateY(var(--dist))}}
.pj-msg{grid-column:1/-1;align-self:center;text-align:center}
.pj-msg .big{font-size:clamp(3rem,9vw,8rem)}
.pj-msg h2{font:400 clamp(1.6rem,4.5vw,4.4rem) Bungee,"Baloo 2",sans-serif;color:#f6c453;margin:1vh 0}
.pj-msg p{font-size:clamp(.9rem,1.6vw,1.6rem);font-weight:800;color:#cbd5e1;margin:0}
.pj-foot{display:flex;justify-content:space-between;font-size:clamp(.6rem,.9vw,.95rem);font-weight:800;color:#94a3b8}
.pj-fs{position:fixed;left:50%;transform:translateX(-50%);bottom:12px;border:0;border-radius:999px;padding:10px 16px;font:800 .9rem Nunito,sans-serif;background:#f6c453;color:#3b2500;cursor:pointer;z-index:5}
.pj-main.solo{grid-template-columns:1fr}.pj-main.solo .pj-list{display:none}.pj-main.solo .pj-step{max-width:22vw}
.pj-empty{padding:4vh 2vw;text-align:center;color:#cbd5e1;font-weight:800;font-size:clamp(.9rem,1.4vw,1.4rem)}
@media (orientation:portrait){.pj-main{grid-template-columns:1fr;grid-template-rows:auto 1fr}.pj-step{max-width:28vw}.pj-step.g .pj-block{height:16vh}.pj-step.s .pj-block{height:11vh}.pj-step.b .pj-block{height:8vh}.pj-list .qsb-row{grid-template-columns:44px 1fr auto}}
`;
  document.head.appendChild(P);
  root.innerHTML = `<div class="pj"><div class="pj-top"><h1><small>QUIZMAS SEASON 3 · SCOREBOARD</small><span id="pjBoard">Loading…</span></h1><div class="pj-view" id="pjView"></div></div>
    <div class="pj-main" id="pjMain"><div class="pj-msg"><div class="qsb-spin"></div><p>Loading the scoreboard…</p></div></div>
    <div class="pj-foot"><span id="pjUpd"></span><span>Each student's latest score · Updates every 30 seconds</span></div></div>
    <button class="pj-fs" id="pjFs">⛶ Full screen</button>`;
  const $ = (s) => root.querySelector(s);
  $("#pjFs").addEventListener("click", () => { (document.documentElement.requestFullscreen || (() => {})).call(document.documentElement); $("#pjFs").remove(); });
  let data = null, views = [], idx = 0, timer = null;
  const buildViews = () => {
    const games = [...data.games.map((g) => g.key), ...(data.totalShown && data.games.length > 1 ? [totalKey] : [])];
    views = [];
    for (const g of games) for (const l of LEVELS.slice(0, 4)) if (ranked(data, g, l.key).length) views.push([g, l.key]);
  };
  const show = () => {
    clearTimeout(timer);
    $("#pjBoard").textContent = data ? `🏆 ${data.name}` : "🏆 Scoreboard";
    if (!data || data.hidden) {
      timer = null;
      $("#pjView").innerHTML = "";
      $("#pjMain").classList.remove("solo");
      $("#pjMain").innerHTML = `<div class="pj-msg"><div class="big">🎁</div><h2>Results coming soon…</h2><p>The winners will be revealed by the Quizmas team!</p></div>`;
      return;
    }
    if (!views.length) {
      timer = null;
      $("#pjView").innerHTML = "";
      $("#pjMain").classList.remove("solo");
      $("#pjMain").innerHTML = `<div class="pj-msg"><div class="big">🎮</div><h2>Let the games begin!</h2><p>Scores will appear here as soon as students finish.</p></div>`;
      return;
    }
    idx %= views.length;
    const [g, l] = views[idx];
    const rows = ranked(data, g, l);
    $("#pjView").innerHTML = `${esc(gameLabel(data, g))}<small>${esc(LEVELS.find((x) => x.key === l).label)}</small><div class="pj-dots">${views.map((_, i) => `<i class="${i === idx ? "on" : ""}"></i>`).join("")}</div>`;
    const pod = rows.slice(0, 3).filter((r) => r.pos <= 3);
    const step = (r) => (r ? `<div class="pj-step ${["", "g", "s", "b"][r.pos]}"><div class="m">${medal(r.pos)}</div><b>${esc(r.n)}</b><span>${esc(r.cl)}</span><div class="pj-block">${r.s}</div></div>` : `<div class="pj-step"></div>`);
    const [p1, p2, p3] = pod;
    const rest = rows.filter((r) => !pod.includes(r));
    $("#pjMain").classList.toggle("solo", !rest.length);
    $("#pjMain").innerHTML = `<div class="pj-podium">${step(p2)}${step(p1)}${step(p3)}</div>
      <div class="pj-list"><div class="pj-scroll" id="pjScroll">${rest.length ? rest.map((r, i) => rowHtml(r, "", i)).join("") : `<div class="pj-empty">Every player is on the podium! 🎉</div>`}</div></div>`;
    // scroll long lists slowly, then move on to the next view
    const sc = $("#pjScroll"), box = sc.parentElement;
    const dist = Math.max(0, sc.scrollHeight - box.clientHeight + 16);
    let stay = 12000;
    if (dist > 0) { const dur = Math.max(10, dist / 28); sc.style.setProperty("--dist", `-${dist}px`); sc.style.animationDuration = `${dur}s`; sc.classList.add("move"); stay = Math.max(stay, dur * 1000); }
    timer = setTimeout(() => { idx++; show(); }, stay);
  };
  const refresh = async () => {
    try {
      const d = await load(board);
      const first = !data;
      data = d;
      const before = views[idx] && views[idx].join();
      buildViews();
      const k = views.findIndex((v) => v.join() === before);
      if (k >= 0) idx = k;
      $("#pjUpd").textContent = `Updated ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
      if (first || data.hidden || !views.length || !timer) show();
    } catch {
      $("#pjUpd").textContent = "Can't reach the scores right now · trying again…";
      if (!data) $("#pjMain").innerHTML = `<div class="pj-msg"><div class="big">📡</div><h2>Connecting…</h2><p>Check the internet connection.</p></div>`;
    }
  };
  refresh();
  setInterval(refresh, 30000);
}
