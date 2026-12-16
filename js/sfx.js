// Small sound effects made with Web Audio (no sound files to load).
let ctx = null, muted = false;
try { muted = localStorage.getItem("gd_muted") === "1"; } catch { /* ignore */ }
const ac = () => { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (A) ctx = new A(); } if (ctx && ctx.state === "suspended") ctx.resume(); return ctx; };
function tone(freq, dur = .12, type = "sine", vol = .18, when = 0, slide = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02);
}
export const sfx = {
  unlock: () => ac(),
  isMuted: () => muted,
  toggle() { muted = !muted; try { localStorage.setItem("gd_muted", muted ? "1" : "0"); } catch { /* ignore */ } return muted; },
  tap: () => tone(660, .06, "triangle", .12),
  catch: (combo) => tone(520 + Math.min(combo, 12) * 45, .1, "triangle", .16),
  gold: () => { [880, 1175, 1568, 2093].forEach((f, i) => tone(f, .16, "sine", .14, i * .06)); },
  bad: () => tone(180, .25, "sawtooth", .12, 0, -90),
  power: () => { tone(660, .1, "square", .08); tone(990, .14, "square", .08, .08); },
  count: (last) => tone(last ? 1046 : 523, last ? .4 : .18, "square", .1),
  rush: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, .12, "square", .08, i * .07)); },
  end: () => { [784, 659, 523].forEach((f, i) => tone(f, .2, "triangle", .14, i * .14)); },
  rattle: () => { for (let i = 0; i < 6; i++) tone(220 + Math.random() * 120, .05, "square", .05, i * .07); },
  win: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, .25, "triangle", .15, i * .1)); },
  soft: () => { tone(440, .2, "sine", .12); tone(554, .3, "sine", .1, .15); },
};
