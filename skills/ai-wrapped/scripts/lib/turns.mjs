// Turns AI activity timestamps into "time the AI was working".
// A turn starts at a prompt (typed or automatic) and runs until the last activity
// before the next prompt. Gaps longer than GAP_CAP_MS (a person away from the desk,
// a laptop asleep) only count up to the cap. An 'e' event ends the current turn.

export const GAP_CAP_MS = 15 * 60 * 1000;

export function turnsOf(events, cap = GAP_CAP_MS) {
  const sorted = [...events].sort((a, b) => a.t - b.t || (a.k === 's' ? -1 : 0) - (b.k === 's' ? -1 : 0));
  const turns = [];
  let cur = null, last = 0;
  for (const e of sorted) {
    if (e.k === 's') {
      cur = { u: e.u, t: e.t, ms: 0 };
      turns.push(cur);
      last = e.t;
    } else if (e.k === 'e') {
      if (cur) cur.ms += Math.min(Math.max(0, e.t - last), cap);
      cur = null;
    } else if (cur) {
      cur.ms += Math.min(Math.max(0, e.t - last), cap);
      last = e.t;
    }
  }
  return turns.filter(x => x.ms > 0).map(x => ({ u: x.u, t: x.t, ms: Math.round(x.ms) }));
}
