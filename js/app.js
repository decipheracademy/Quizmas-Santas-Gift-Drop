// Santa's Gift Drop: screens and flow.
// loader → name + class → (check: played before?) → how to play → 3-2-1 → 30 s game → pick ONE gift → reveal.
import { renderGradePicker } from "./grades.js";
import { openScoreboard } from "./scoreboard.js";
import { call, callUntilDone } from "./net.js";
import { createGame } from "./game.js";
import { sfx } from "./sfx.js";

const CFG = window.GD_CONFIG;
const $ = (id) => document.getElementById(id);
// ROUND (in config.js) is part of the key: raising it clears every device's "already played" screen.
const PLAY_KEY = "gd_play_r" + (CFG.ROUND || 1);
const store = {
  get() { try { return JSON.parse(localStorage.getItem(PLAY_KEY) || "null"); } catch { return null; } },
  set(v) { try { localStorage.setItem(PLAY_KEY, JSON.stringify(v)); } catch { /* storage blocked */ } },
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
if (TOUCH) document.body.classList.add("touch");

let P = null;          // this student's play: { id, name, grade, stage, result, final }
let grade = null;
let game = null;

function show(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
  window.scrollTo(0, 0);
}
function wait(text) { $("wait").hidden = !text; if (text) $("waitText").textContent = text; }

// ------------------------------------------------------------------ loader
async function runLoader() {
  const tips = ["Santa is loading the sleigh…", "Wrapping the gifts…", "Polishing the golden gifts…", "Ready, set, catch!"];
  const t0 = performance.now(), total = CFG.LOADER_MIN_MS || 2600;
  await new Promise((done) => {
    const step = () => {
      const p = Math.min(1, (performance.now() - t0) / total);
      $("loadFill").style.width = `${Math.round(p * 100)}%`;
      $("loadTip").textContent = tips[Math.min(tips.length - 1, Math.floor(p * tips.length))];
      if (p < 1) requestAnimationFrame(step); else setTimeout(done, 200);
    };
    requestAnimationFrame(step);
  });
}

// ------------------------------------------------------------------ entry
renderGradePicker($("gradePicker"), null, (g) => { grade = g; $("entryError").textContent = ""; sfx.tap(); });
$("entryForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  sfx.unlock();
  const name = $("playerName").value.trim().replace(/\s+/g, " ");
  const err = $("entryError");
  if (name.length < 3 || !/[a-zA-Z]/.test(name) || !name.includes(" ")) { err.textContent = "Please type your full name (first name and surname)."; $("playerName").focus(); return; }
  if (!grade) { err.textContent = "Please pick your class."; return; }
  $("entryBtn").disabled = true;
  wait("Checking with Santa…");
  try {
    const d = await call({ action: "giftstart", check: 1, name, cls: grade.label, id: "check" });
    wait("");
    P = { name, grade, id: "" };
    if (!d.allowed) return blocked(d);
    $("howWho").textContent = `${name} · ${grade.label}`;
    show("howto");
  } catch {
    wait("");
    err.textContent = "We can't reach Quizmas right now. Check your internet connection and try again.";
  } finally { $("entryBtn").disabled = false; }
});

function blocked(d) {
  if (d.reason === "not-listed") {
    $("blockIcon").textContent = "🔎";
    $("blockTitle").textContent = "We couldn't find your name";
    $("blockText").textContent = "Your name isn't on the Quizmas class list for that class. Check the spelling of your full name and your class, or ask your teacher.";
    $("blockBoardBtn").hidden = true;
  } else {
    $("blockIcon").textContent = "🎄";
    $("blockTitle").textContent = "You have already played";
    $("blockText").textContent = `Each student can play Santa's Gift Drop once.${d.score ? ` Your score was ${d.score}.` : ""} Check the scoreboard to see your position! 🏆`;
    $("blockBoardBtn").hidden = false;
  }
  show("blocked");
}
$("blockBackBtn").addEventListener("click", () => { sfx.tap(); show("entry"); });
$("blockBoardBtn").addEventListener("click", () => { sfx.tap(); openScoreboard({ game: CFG.GAME_ID, name: P && P.name, grade: P && P.grade }); });

// ------------------------------------------------------------------ start (the play counts from here)
$("readyBtn").addEventListener("click", async () => {
  sfx.unlock(); sfx.tap();
  const btn = $("readyBtn");
  btn.disabled = true;
  $("startError").textContent = "";
  P.id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  wait("Getting your sleigh ready…");
  try {
    const d = await callUntilDone({ action: "giftstart", name: P.name, cls: P.grade.label, id: P.id }, () => wait("Still connecting… please wait."), 4);
    wait("");
    if (!d.allowed) return blocked(d);
    P.stage = "started"; P.result = null;
    store.set(P);
    play();
  } catch {
    wait("");
    $("startError").textContent = "We can't reach Quizmas right now. Check your internet connection and try again.";
  } finally { btn.disabled = false; }
});

// ------------------------------------------------------------------ the game
function hud(h) {
  $("hScore").textContent = h.score;
  $("hTime").textContent = Math.ceil(h.left);
  $("hCaught").textContent = h.caught;
  $("hTimeBox").classList.toggle("low", h.left <= 5 && h.left > 0);
  $("hBoost").textContent = h.star ? `⭐ DOUBLE POINTS · ${Math.ceil(h.star)}s` : h.streak >= 5 ? `🔥 ${h.streak} in a row` : "";
}
let saveTick = 0;
function play() {
  show("play");
  if (!game) game = createGame($("game"), {
    playTime: CFG.PLAY_TIME, rushTime: CFG.RUSH_TIME,
    onHud: (h) => {
      hud(h);
      // keep the score so far, in case the page is closed mid-game
      const now = performance.now();
      if (now - saveTick > 800 && P && P.stage === "started") {
        saveTick = now;
        const s = game.state;
        P.partial = { score: s.score, caught: s.caught, colors: s.colors.slice(-24), bestStreak: s.bestStreak, base: s.base, bonus: s.bonus, seconds: Math.round(s.t) };
        store.set(P);
      }
    },
    onEvent: (e) => { if (e === "rush") banner("SANTA'S RUSH!"); },
  });
  game.resize();
  game.prepare();
  hud({ score: 0, left: CFG.PLAY_TIME, caught: 0, streak: 0, star: 0 });
  countdown().then(() => game.start(ended));
}
async function countdown() {
  const el = $("countdown");
  for (const n of ["3", "2", "1", "GO!"]) {
    el.textContent = n; el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
    sfx.count(n === "GO!");
    await sleep(n === "GO!" ? 600 : 850);
  }
  el.textContent = "";
}
function banner(text) { const b = $("banner"); b.textContent = text; b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); }

async function ended(r) {
  P.stage = "ended"; P.result = r; delete P.partial;
  store.set(P);
  banner("TIME'S UP!");
  await sleep(1600);
  game.stop();
  afterGame();
}

function afterGame() {
  const r = P.result;
  if (r.caught > 0) showShelf(r); else openGift(null);
}

// ------------------------------------------------------------------ pick one gift
function showShelf(r) {
  $("shelfTitle").textContent = `You caught ${r.caught} gift${r.caught === 1 ? "" : "s"}!`;
  $("shelfSub").innerHTML = "Tap <b>ONE</b> gift to open it. Good luck! 🍀";
  const colors = r.colors.slice(-16);
  const CC = { red: ["#e53950", "#ffd54a"], blue: ["#2d7be0", "#ffffff"], green: ["#1fa463", "#ffd54a"], gold: [null, "#c8102e"] };
  $("shelfGrid").innerHTML = colors.map((c, i) => `<button type="button" class="${c === "gold" ? "gold-g" : ""}" style="--i:${i};${CC[c][0] ? `--c:${CC[c][0]};` : ""}--rb:${CC[c][1]}" data-c="${c}" aria-label="Open gift ${i + 1}"><i class="lid"></i><i class="box"></i></button>`).join("");
  $("shelfMore").textContent = r.caught > colors.length ? `…and ${r.caught - colors.length} more under the tree. They're all the same: every gift has the same chance.` : "Every gift has the same chance. Choose any one!";
  show("shelf");
}
$("shelfGrid").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  sfx.tap();
  $("shelfGrid").querySelectorAll("button").forEach((x) => { x.disabled = true; });
  openGift(b.dataset.c);
});

// ------------------------------------------------------------------ open it (and save everything)
const ICON = [[/airtime/i, "📱"], [/training/i, "🎓"], [/maths/i, "📐"], [/drawing/i, "🎨"], [/jotter/i, "📒"], [/pen\b/i, "🖊️"], [/point/i, "⭐"], [/empty/i, "📦"]];
const iconFor = (name) => (ICON.find(([re]) => re.test(name)) || [0, "🎁"])[1];

async function openGift(color) {
  const r = P.result;
  show("reveal");
  const stage = $("stage"), gift = $("bigGift");
  stage.classList.remove("open"); gift.className = "big-gift"; $("prizeCard").hidden = true; $("prizeIc").textContent = "";
  gift.style.display = color ? "" : "none";
  if (color) {
    const CC = { red: "#e53950", blue: "#2d7be0", green: "#1fa463", gold: "#f0a500" };
    gift.querySelector(".box").style.background = `linear-gradient(90deg, transparent 42%, #ffd54a 42% 58%, transparent 58%), ${CC[color]}`;
    gift.querySelector(".lid").style.background = `linear-gradient(90deg, transparent 42%, #ffe58a 42% 58%, transparent 58%), ${CC[color]}`;
    gift.classList.add("shake");
    $("opening").textContent = "Opening your gift…";
  } else {
    $("opening").textContent = "Saving your score…";
  }
  const t0 = performance.now();
  let rattle = color ? setInterval(() => sfx.rattle(), 600) : null;
  // spread out the moment a whole class sends their results
  await sleep(Math.random() * 1800);
  const breakdown = `Gifts ${r.base} · Bonuses ${r.bonus} · Golden ${r.counts ? r.counts.gold : 0} · Snowballs ${r.counts ? r.counts.snowball : 0} · Coal ${r.counts ? r.counts.coal : 0} · Best streak ${r.bestStreak}`;
  const d = P.final || await callUntilDone({
    action: "giftfinish", id: P.id, score: r.score, caught: r.caught, gn: P.grade.n, secs: r.seconds || CFG.PLAY_TIME,
    device: TOUCH ? (Math.min(screen.width, screen.height) < 700 ? "phone" : "tablet") : "computer", breakdown,
  }, (n) => { $("opening").textContent = n > 1 ? "Still connecting… please don't close this page." : "Connecting to Santa…"; });
  P.final = d; P.stage = "done"; store.set(P);
  const wait = Math.max(0, (color ? 2400 : 400) - (performance.now() - t0));
  await sleep(wait);
  clearInterval(rattle);
  showPrize(d, !!color);
}

function showPrize(d, opened) {
  const r = P.result, gift = $("bigGift");
  const type = d.type || (d.prize ? (/empty/i.test(d.prize) ? "empty" : /point/i.test(d.prize) ? "points" : "prize") : "");
  const prize = d.prize || "";
  if (opened) {
    gift.classList.remove("shake"); gift.classList.add("burst");
    $("prizeIc").textContent = iconFor(prize);
    setTimeout(() => $("stage").classList.add("open"), 250);
  }
  $("opening").textContent = "";
  $("claimBox").hidden = true;
  if (!r.caught) {
    $("revKicker").textContent = "Time's up";
    $("revTitle").textContent = "No gifts caught this time";
    $("revText").textContent = "Thanks for playing! 🎄";
    $("prizeIc").textContent = "";
    sfx.soft();
  } else if (type === "prize") {
    $("revKicker").textContent = "🎉 Congratulations! You won…";
    $("revTitle").textContent = prize;
    $("revText").textContent = "Santa picked this gift just for you!";
    $("claimBox").hidden = false;
    $("claimCode").textContent = d.claim || "";
    sfx.win();
    setTimeout(() => confetti($("confetti"), 4), 300);
  } else if (type === "points") {
    $("revKicker").textContent = "Inside your gift…";
    $("revTitle").textContent = prize;
    $("revText").textContent = "Added to your score! ⭐";
    sfx.gold();
    setTimeout(() => confetti($("confetti"), 2), 300);
  } else {
    $("revKicker").textContent = "Inside your gift…";
    $("revTitle").textContent = "Empty box";
    $("revText").textContent = "So close! Thanks for playing 🎄";
    sfx.soft();
  }
  $("finScore").textContent = d.score != null ? d.score : r.score;
  $("finCaught").textContent = r.caught;
  $("saveNote").textContent = "✓ Saved to Quizmas";
  setTimeout(() => { $("prizeCard").hidden = false; }, opened ? 900 : 0);
}
$("boardBtn").addEventListener("click", () => { sfx.tap(); openScoreboard({ game: CFG.GAME_ID, name: P && P.name, grade: P && P.grade }); });
// Shared computers in class: clear this device for the next student (each name + class can still play only once).
$("nextBtn").addEventListener("click", () => {
  sfx.tap();
  try { localStorage.removeItem(PLAY_KEY); } catch { /* ignore */ }
  P = null; grade = null;
  $("playerName").value = "";
  document.querySelectorAll("#gradePicker .grade-btn").forEach((b) => { b.classList.remove("sel"); b.setAttribute("aria-pressed", "false"); });
  $("bigGift").style.display = ""; $("bigGift").className = "big-gift"; $("stage").classList.remove("open");
  show("entry");
});

// ------------------------------------------------------------------ confetti
function confetti(canvas, seconds) {
  const c = canvas.getContext("2d"), dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; c.scale(dpr, dpr);
  const cols = ["#ffc93c", "#e53950", "#4fc3f7", "#2ecc71", "#ffffff"];
  const bits = Array.from({ length: 140 }, () => ({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * .5, vx: (Math.random() - .5) * 80, vy: 120 + Math.random() * 160, r: Math.random() * 6, s: 5 + Math.random() * 6, col: cols[Math.floor(Math.random() * cols.length)] }));
  const end = performance.now() + seconds * 1000; let last = performance.now();
  const f = (now) => {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    c.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.r += dt * 4; c.save(); c.translate(b.x, b.y); c.rotate(b.r); c.fillStyle = b.col; c.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); c.restore(); if (b.y > innerHeight + 20 && now < end) { b.y = -20; b.x = Math.random() * innerWidth; } }
    if (now < end + 3000) requestAnimationFrame(f); else c.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(f);
}

// ------------------------------------------------------------------ background snow + mute
(function snowBg() {
  const cv = $("snow"), c = cv.getContext("2d");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let W, H, f = [];
  const rs = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; f = Array.from({ length: Math.round(Math.min(80, W / 14)) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 2 + .6, s: Math.random() * .6 + .3, w: Math.random() * 6 })); };
  rs(); addEventListener("resize", rs);
  const d = () => { if (!$("play").classList.contains("active")) { c.clearRect(0, 0, W, H); c.fillStyle = "rgba(255,255,255,.7)"; for (const p of f) { p.y += p.s; p.w += .01; p.x += Math.sin(p.w) * .4; if (p.y > H) { p.y = -4; p.x = Math.random() * W; } c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); } } requestAnimationFrame(d); };
  d();
})();
$("muteBtn").textContent = sfx.isMuted() ? "🔇" : "🔊";
$("muteBtn").addEventListener("click", () => { const m = sfx.toggle(); $("muteBtn").textContent = m ? "🔇" : "🔊"; $("muteBtn").setAttribute("aria-label", m ? "Sound on" : "Sound off"); });

// ------------------------------------------------------------------ start up (and carry on after a refresh)
runLoader().then(() => {
  const saved = store.get();
  if (saved && saved.id && saved.stage) {
    P = saved;
    if (saved.stage === "done" && saved.final) { show("reveal"); $("stage").classList.add("open"); $("bigGift").style.display = "none"; $("prizeIc").textContent = saved.result && saved.result.caught ? iconFor(saved.final.prize || "") : ""; showPrize(saved.final, false); return; }
    if (saved.stage === "started") { // the page was closed mid-game: the score so far counts
      P.result = saved.partial || { score: 0, caught: 0, colors: [], bestStreak: 0, base: 0, bonus: 0, seconds: 0 };
      P.stage = "ended"; store.set(P);
    }
    if (P.result) return afterGame();
  }
  show("entry");
  setTimeout(() => $("playerName").focus(), 200);
});
window.__GD = { get P() { return P; }, get game() { return game; } };
