// Talks to the Quizmas Google Sheet (Apps Script). Every call waits for the sheet's answer,
// so the game only says "saved" when the score is really in the sheet.
const CFG = window.GD_CONFIG;

export async function call(params, { timeout = 20000 } = {}) {
  if (!CFG.SHEETS_URL) throw new Error("no-sheet");
  const q = new URLSearchParams({ ...params, t: Date.now() });
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(`${CFG.SHEETS_URL}?${q}`, { signal: ctl.signal });
    const d = await res.json();
    if (!d || !d.ok) throw new Error((d && d.error) || "bad-reply");
    return d;
  } finally { clearTimeout(t); }
}

// Keeps trying until the sheet answers. onWait(n) is called before each retry.
export async function callUntilDone(params, onWait, maxTries = Infinity) {
  let n = 0;
  for (;;) {
    try { return await call(params); } catch (err) {
      n++;
      if (n >= maxTries) throw err;
      onWait && onWait(n, err);
      await new Promise((r) => setTimeout(r, Math.min(15000, 1500 * n) + Math.random() * 1000));
    }
  }
}
