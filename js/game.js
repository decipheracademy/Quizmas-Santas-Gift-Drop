// Santa's Gift Drop: the catching game, drawn on a canvas.
import { sfx } from "./sfx.js";

const GIFT_COLORS = {
  red: { c: "#e53950", lid: "#ff6b80", rb: "#ffd54a", pts: 10 },
  blue: { c: "#2d7be0", lid: "#5aa2ff", rb: "#ffffff", pts: 20 },
  green: { c: "#1fa463", lid: "#3fcf86", rb: "#ffd54a", pts: 30 },
  gold: { c: "#f0a500", lid: "#ffd54a", rb: "#c8102e", pts: 100 },
};
const NORMAL = { red: 26, blue: 22, green: 13, gold: 3, snowball: 18, coal: 9, star: 3, clock: 2 };
const RUSH = { red: 22, blue: 20, green: 14, gold: 8, snowball: 20, coal: 10, star: 3, clock: 0 };
const pick = (w) => { let t = 0; for (const k in w) t += w[k]; let r = Math.random() * t; for (const k in w) { r -= w[k]; if (r < 0) return k; } return "red"; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createGame(canvas, { playTime = 30, rushTime = 10, onHud, onEvent } = {}) {
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1, bg = null, snow = [];
  let S = null, raf = 0, last = 0, running = false, doneCb = null;
  const keys = { left: false, right: false };

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth || window.innerWidth; H = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bg = paintBackground(W, H, dpr);
    snow = Array.from({ length: Math.round(Math.min(110, W / 9)) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 2 + .6, s: Math.random() * 30 + 18, w: Math.random() * 6 }));
    if (S) { S.basket.w = basketW(); S.basket.y = basketY(); S.basket.x = clamp(S.basket.x, S.basket.w / 2, W - S.basket.w / 2); }
  }
  const basketW = () => clamp(Math.min(W * .17, H * .3), 76, 160);
  const itemSize = () => clamp(Math.min(W, H * 1.2) * .06, 30, 54);
  const basketY = () => H - Math.max(16, H * .04) - basketW() * .5;

  // -------------------------------------------------------------- input
  function pointer(e) {
    if (!S) return;
    const r = canvas.getBoundingClientRect();
    S.target = clamp(e.clientX - r.left, S.basket.w / 2, W - S.basket.w / 2);
  }
  canvas.addEventListener("pointerdown", (e) => { pointer(e); canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", pointer);
  const keyH = (down) => (e) => {
    if (["ArrowLeft", "a", "A"].includes(e.key)) { keys.left = down; e.preventDefault(); }
    if (["ArrowRight", "d", "D"].includes(e.key)) { keys.right = down; e.preventDefault(); }
  };
  window.addEventListener("keydown", keyH(true));
  window.addEventListener("keyup", keyH(false));
  window.addEventListener("resize", () => { resize(); if (!running) draw(0); });

  // -------------------------------------------------------------- state
  function reset() {
    const bw = basketW();
    S = {
      t: 0, left: playTime, total: playTime, score: 0, caught: 0, colors: [], streak: 0, bestStreak: 0,
      items: [], parts: [], texts: [], spawnIn: .6, clockUsed: false, starUntil: 0, shake: 0, rush: false,
      counts: { red: 0, blue: 0, green: 0, gold: 0, snowball: 0, coal: 0, star: 0, clock: 0 }, base: 0, bonus: 0,
      basket: { x: W / 2, y: basketY(), w: bw }, target: W / 2,
      santa: { x: -80, dir: 1, y: 0 }, live: false,
    };
  }

  function spawn() {
    const p = 1 - S.left / S.total;
    const w = { ...(S.rush ? RUSH : NORMAL) };
    if (S.clockUsed) w.clock = 0;
    const type = pick(w);
    if (type === "clock") S.clockUsed = true;
    const size = itemSize() * (type === "gold" ? 1.1 : type === "coal" || type === "snowball" ? .85 : 1);
    const speed = H * .42 * (1 + .6 * p) * (S.rush ? 1.2 : 1) * (.85 + Math.random() * .3);
    const x = clamp(S.santa.x + (Math.random() - .5) * W * .25, size, W - size);
    S.items.push({ type, x, y: S.santa.y + 20, size, vy: speed, rot: (Math.random() - .5) * .6, spin: (Math.random() - .5) * 2 });
  }

  function float(text, x, y, color) { S.texts.push({ text, x, y, color, life: 1 }); }
  function burst(x, y, color, n = 14) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 220; S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: .9, color }); }
  }

  function caughtItem(it) {
    const b = S.basket, mult = (S.streak >= 5 ? 2 : 1) * (S.t < S.starUntil ? 2 : 1);
    S.counts[it.type]++;
    if (GIFT_COLORS[it.type]) {
      const pts = GIFT_COLORS[it.type].pts * mult;
      S.score += pts; S.base += GIFT_COLORS[it.type].pts; S.bonus += pts - GIFT_COLORS[it.type].pts;
      S.caught++; S.colors.push(it.type); S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak);
      float(`+${pts}`, it.x, b.y - 20, it.type === "gold" ? "#ffd54a" : "#ffffff");
      if (it.type === "gold") { sfx.gold(); burst(it.x, b.y - 10, "#ffd54a", 26); onEvent && onEvent("gold"); } else { sfx.catch(S.streak); burst(it.x, b.y - 10, GIFT_COLORS[it.type].c, 8); }
      if (S.streak === 5) onEvent && onEvent("combo");
    } else if (it.type === "snowball" || it.type === "coal") {
      const pen = it.type === "coal" ? 50 : 20;
      S.score = Math.max(0, S.score - pen); S.streak = 0; S.shake = .35;
      float(`−${pen}`, it.x, b.y - 20, "#ff9aa8"); sfx.bad(); burst(it.x, b.y, it.type === "coal" ? "#333" : "#ffffff", 10);
      if (navigator.vibrate) try { navigator.vibrate(60); } catch { /* ignore */ }
    } else if (it.type === "clock") {
      S.left += 3; S.total += 3; float("+3 sec", it.x, b.y - 20, "#8fe0ff"); sfx.power(); onEvent && onEvent("clock");
    } else if (it.type === "star") {
      S.starUntil = S.t + 5; float("×2 for 5 sec!", it.x, b.y - 20, "#ffd54a"); sfx.power(); onEvent && onEvent("star");
    }
  }

  // -------------------------------------------------------------- loop
  function step(dt) {
    S.t += dt;
    const b = S.basket;
    if (S.live) {
      S.left -= dt;
      if (!S.rush && S.left <= rushTime) { S.rush = true; sfx.rush(); onEvent && onEvent("rush"); }
      // Santa flies to and fro along the top
      const sp = W * (S.rush ? .42 : .3);
      S.santa.x += S.santa.dir * sp * dt;
      if (S.santa.x > W - 40) S.santa.dir = -1; else if (S.santa.x < 40) S.santa.dir = 1;
      S.spawnIn -= dt;
      if (S.spawnIn <= 0) { spawn(); const p = 1 - S.left / S.total; S.spawnIn = S.rush ? .24 : .55 - .23 * p; }
    } else {
      S.santa.x += W * .35 * dt; if (S.santa.x > W + 120) S.santa.x = -120;
    }
    S.santa.y = Math.max(112, H * .17) + Math.sin(S.t * 2) * 6; // below the score bar
    // basket
    if (keys.left) S.target = clamp(S.target - W * 1.3 * dt, b.w / 2, W - b.w / 2);
    if (keys.right) S.target = clamp(S.target + W * 1.3 * dt, b.w / 2, W - b.w / 2);
    b.x += (S.target - b.x) * Math.min(1, dt * 18);
    S.shake = Math.max(0, S.shake - dt);
    // items
    for (const it of S.items) {
      it.y += it.vy * dt; it.rot += it.spin * dt;
      if (!it.gone && S.live && it.y + it.size * .3 >= b.y - b.w * .1 && it.y - it.size * .3 <= b.y + b.w * .12 && Math.abs(it.x - b.x) < b.w / 2 + it.size * .15) {
        it.gone = true; caughtItem(it);
      }
    }
    S.items = S.items.filter((it) => !it.gone && it.y < H + 60);
    for (const p of S.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.life -= dt; }
    S.parts = S.parts.filter((p) => p.life > 0);
    for (const t of S.texts) { t.y -= 60 * dt; t.life -= dt * .9; }
    S.texts = S.texts.filter((t) => t.life > 0);
    for (const f of snow) { f.y += f.s * dt; f.x += Math.sin(S.t + f.w) * 8 * dt; if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; } }
    onHud && onHud({ score: S.score, left: Math.max(0, S.left), caught: S.caught, streak: S.streak, star: S.t < S.starUntil ? S.starUntil - S.t : 0, rush: S.rush });
    if (S.live && S.left <= 0) finish();
  }

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    step(dt); draw(dt);
    if (running) raf = requestAnimationFrame(frame);
  }

  function finish() {
    S.live = false; running = false; cancelAnimationFrame(raf);
    sfx.end();
    draw(0);
    const r = { score: S.score, caught: S.caught, colors: S.colors.slice(), bestStreak: S.bestStreak, counts: { ...S.counts }, base: S.base, bonus: S.bonus, seconds: Math.round(S.total) };
    doneCb && doneCb(r);
  }

  // -------------------------------------------------------------- drawing
  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (bg) ctx.drawImage(bg, 0, 0, W, H);
    // snow
    ctx.fillStyle = "rgba(255,255,255,.8)";
    for (const f of snow) { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill(); }
    if (!S) return;
    drawSanta(S.santa.x, S.santa.y, S.santa.dir);
    for (const it of S.items) drawItem(it);
    drawBasket();
    for (const p of S.parts) { ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color; ctx.fillRect(p.x - 3, p.y - 3, 6, 6); }
    ctx.globalAlpha = 1;
    ctx.textAlign = "center"; ctx.font = `800 ${Math.round(clamp(W * .04, 18, 28))}px "Baloo 2", sans-serif`;
    for (const t of S.texts) { ctx.globalAlpha = Math.max(0, t.life); ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.strokeText(t.text, t.x, t.y); ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y); }
    ctx.globalAlpha = 1;
    if (S.rush && S.live) { ctx.fillStyle = `rgba(229,57,80,${.08 + .06 * Math.sin(S.t * 10)})`; ctx.fillRect(0, 0, W, H); }
  }

  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function drawGift(x, y, s, col) {
    const g = GIFT_COLORS[col];
    if (col === "gold") { ctx.shadowColor = "#ffd54a"; ctx.shadowBlur = 22; }
    ctx.fillStyle = g.c; rr(x - s * .42, y - s * .22, s * .84, s * .62, s * .08); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = g.lid; rr(x - s * .5, y - s * .4, s, s * .22, s * .06); ctx.fill();
    ctx.fillStyle = g.rb; ctx.fillRect(x - s * .07, y - s * .4, s * .14, s * .8); ctx.fillRect(x - s * .42, y + s * .02, s * .84, s * .12);
    ctx.strokeStyle = g.rb; ctx.lineWidth = Math.max(2, s * .08);
    ctx.beginPath(); ctx.ellipse(x - s * .16, y - s * .48, s * .16, s * .09, -.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + s * .16, y - s * .48, s * .16, s * .09, .5, 0, Math.PI * 2); ctx.stroke();
  }
  function drawItem(it) {
    const { x, y, size: s, type } = it;
    ctx.save(); ctx.translate(x, y); ctx.rotate(it.rot);
    if (GIFT_COLORS[type]) drawGift(0, 0, s, type);
    else if (type === "snowball") {
      const g = ctx.createRadialGradient(-s * .12, -s * .14, s * .05, 0, 0, s * .45); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#b9d6ef");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s * .42, 0, Math.PI * 2); ctx.fill();
    } else if (type === "coal") {
      ctx.fillStyle = "#1b1b22"; ctx.beginPath();
      const pts = [[-.42, -.1], [-.2, -.38], [.18, -.4], [.42, -.12], [.36, .3], [0, .42], [-.36, .3]];
      pts.forEach(([a, b], i) => (i ? ctx.lineTo(a * s, b * s) : ctx.moveTo(a * s, b * s))); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.beginPath(); ctx.arc(-s * .12, -s * .14, s * .08, 0, Math.PI * 2); ctx.fill();
    } else if (type === "clock") {
      ctx.fillStyle = "#e3f5ff"; ctx.strokeStyle = "#1d8fc4"; ctx.lineWidth = s * .08;
      ctx.beginPath(); ctx.arc(0, 0, s * .42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#0b2f6b"; ctx.lineWidth = s * .07; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * .26); ctx.moveTo(0, 0); ctx.lineTo(s * .18, s * .06); ctx.stroke();
      ctx.rotate(-it.rot); ctx.fillStyle = "#0b2f6b"; ctx.font = `800 ${Math.round(s * .34)}px "Baloo 2", sans-serif`; ctx.textAlign = "center"; ctx.fillText("+3", 0, s * .78);
    } else if (type === "star") {
      ctx.shadowColor = "#ffd54a"; ctx.shadowBlur = 16; ctx.fillStyle = "#ffc93c"; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? s * .22 : s * .5, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
      ctx.rotate(-it.rot); ctx.fillStyle = "#5a3a00"; ctx.font = `800 ${Math.round(s * .3)}px "Baloo 2", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("×2", 0, s * .04); ctx.textBaseline = "alphabetic";
    }
    ctx.restore();
  }
  function drawBasket() {
    const b = S.basket, w = b.w, h = w * .5, x = b.x + (S.shake > 0 ? Math.sin(S.t * 60) * 6 : 0), y = b.y;
    const star = S.t < S.starUntil;
    if (star) { ctx.shadowColor = "#ffd54a"; ctx.shadowBlur = 26; }
    ctx.fillStyle = "#8a4b1f";
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + w * .38, y + h); ctx.lineTo(x - w * .38, y + h); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.save(); ctx.clip();
    ctx.strokeStyle = "rgba(255,210,150,.35)"; ctx.lineWidth = 3;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - w / 2, y + h * i / 4); ctx.lineTo(x + w / 2, y + h * i / 4); ctx.stroke(); }
    for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(x + i * w / 9, y); ctx.lineTo(x + i * w / 11, y + h); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = "#c0782f"; rr(x - w / 2 - 4, y - 7, w + 8, 12, 6); ctx.fill();
    ctx.fillStyle = "#e53950"; ctx.fillRect(x - 6, y - 8, 12, 14);
    if (S.streak >= 5 && S.live) { ctx.font = `800 ${Math.round(w * .17)}px "Baloo 2", sans-serif`; ctx.textAlign = "center"; ctx.fillStyle = "#ffc93c"; ctx.fillText("🔥 COMBO ×2", x, y + h + Math.min(22, H - y - h - 2)); }
  }
  function drawSanta(x, y, dir) {
    const s = clamp(W * .06, 30, 52);
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
    // reins and reindeer
    ctx.strokeStyle = "rgba(255,215,120,.8)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(s * .4, -s * .1); ctx.lineTo(s * 1.4, -s * .25); ctx.lineTo(s * 2.4, -s * .3); ctx.stroke();
    ctx.font = `${Math.round(s * .9)}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.save(); ctx.scale(-1, 1); ctx.fillText("🦌", -s * 1.5, -s * .3); ctx.fillText("🦌", -s * 2.5, -s * .35); ctx.restore();
    // sleigh
    ctx.fillStyle = "#c8102e"; ctx.beginPath(); ctx.moveTo(-s * .9, -s * .35); ctx.lineTo(s * .55, -s * .35); ctx.quadraticCurveTo(s * .75, s * .25, s * .2, s * .3); ctx.lineTo(-s * .8, s * .3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#ffc93c"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-s, s * .45); ctx.lineTo(s * .6, s * .45); ctx.quadraticCurveTo(s * .85, s * .45, s * .8, s * .25); ctx.stroke();
    ctx.fillText("🎅", -s * .2, -s * .62);
    ctx.fillStyle = "#7a4a1e"; ctx.beginPath(); ctx.arc(-s * .75, -s * .5, s * .28, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); ctx.textBaseline = "alphabetic";
  }

  // -------------------------------------------------------------- public
  resize(); reset(); draw(0);
  return {
    resize,
    prepare() { reset(); running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    start(onDone) { doneCb = onDone; S.live = true; S.target = S.basket.x; },
    stop() { running = false; cancelAnimationFrame(raf); },
    get state() { return S; },
  };
}

// The snowy village behind the game, painted once per screen size.
function paintBackground(W, H, dpr) {
  const c = document.createElement("canvas");
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const g = c.getContext("2d"); g.scale(dpr, dpr);
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#081a44"); sky.addColorStop(.6, "#1b4c9c"); sky.addColorStop(1, "#3d74c6");
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  g.fillStyle = "rgba(255,255,255,.8)";
  for (let i = 0; i < 70; i++) { g.globalAlpha = .3 + rnd() * .7; g.fillRect(rnd() * W, rnd() * H * .55, 1.6, 1.6); }
  g.globalAlpha = 1;
  // moon
  const mx = W * .78, my = H * .22, mr = Math.min(W, H) * .09;
  const glow = g.createRadialGradient(mx, my, mr * .5, mx, my, mr * 3); glow.addColorStop(0, "rgba(255,240,190,.35)"); glow.addColorStop(1, "rgba(255,240,190,0)");
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.fillStyle = "#fff4c9"; g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(220,200,140,.35)"; g.beginPath(); g.arc(mx - mr * .3, my - mr * .2, mr * .18, 0, Math.PI * 2); g.arc(mx + mr * .25, my + mr * .3, mr * .12, 0, Math.PI * 2); g.fill();
  // hills
  const hill = (y, col, amp) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 20) g.lineTo(x, y + Math.sin(x / W * 6 + amp) * H * .03); g.lineTo(W, H); g.closePath(); g.fill(); };
  hill(H * .66, "#a9c7ea", 1); hill(H * .74, "#cfe2f7", 3);
  // pine trees
  const tree = (x, y, s) => {
    g.fillStyle = "#0f5a3a";
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x, y - s * (1 - i * .28)); g.lineTo(x - s * (.35 + i * .08), y - s * (.45 - i * .25)); g.lineTo(x + s * (.35 + i * .08), y - s * (.45 - i * .25)); g.closePath(); g.fill(); }
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x - s * .12, y - s * .8); g.lineTo(x + s * .12, y - s * .8); g.closePath(); g.fill();
  };
  // houses
  const house = (x, y, w, roof) => {
    const h = w * .7;
    g.fillStyle = "#6d3b2a"; g.fillRect(x, y - h, w, h);
    g.fillStyle = roof; g.beginPath(); g.moveTo(x - w * .12, y - h); g.lineTo(x + w / 2, y - h - w * .5); g.lineTo(x + w * 1.12, y - h); g.closePath(); g.fill();
    g.fillStyle = "#f4f9ff"; g.beginPath(); g.moveTo(x - w * .14, y - h + 2); g.lineTo(x + w / 2, y - h - w * .52); g.lineTo(x + w * 1.14, y - h + 2); g.lineTo(x + w * 1.05, y - h + w * .08); g.lineTo(x + w / 2, y - h - w * .38); g.lineTo(x - w * .05, y - h + w * .08); g.closePath(); g.fill();
    g.fillStyle = "#ffd86b"; g.shadowColor = "#ffcc4d"; g.shadowBlur = 12;
    g.fillRect(x + w * .14, y - h * .72, w * .22, w * .2); g.fillRect(x + w * .64, y - h * .72, w * .22, w * .2);
    g.shadowBlur = 0; g.fillStyle = "#3b1f14"; g.fillRect(x + w * .4, y - h * .45, w * .2, h * .45);
  };
  const base = H * .83, hw = clamp(W * .12, 60, 130);
  tree(W * .06, base, hw * 1.1); house(W * .1, base, hw, "#9b2335"); tree(W * .36, base - 6, hw * .9);
  house(W * .44, base - 10, hw * .85, "#2f4f8f"); tree(W * .66, base, hw * 1.2); house(W * .74, base, hw * 1.05, "#9b2335"); tree(W * .97, base, hw);
  // ground
  g.fillStyle = "#eef6ff"; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * .86); for (let x = 0; x <= W; x += 30) g.lineTo(x, H * .86 + Math.sin(x / 70) * 6); g.lineTo(W, H); g.closePath(); g.fill();
  return c;
}
