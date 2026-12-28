// Fallback API prices (USD per million tokens) for Claude sessions that have no
// cost summary of their own. Only models whose prices were checked against
// Anthropic's published table are listed; anything else counts as unknown, and
// the report then says "at least".
// [input, output, cache read]. Cache writes: 1.25x input (5 min), 2x input (1 h).
const TABLE = [
  ['fable-5-2', 8, 40, 0.20], ['mythos-5-2', 8, 40, 0.20],
  ['fable-5-1', 10, 50, 0.25], ['mythos-5-1', 10, 50, 0.25],
  ['fable-5', 10, 50, 1.00], ['mythos-5', 10, 50, 1.00],
  ['opus-5-6', 4, 20, 0.20], ['opus-5-5', 4, 20, 0.20], ['opus-5', 5, 25, 0.50],
  ['opus-4-8', 5, 25, 0.50], ['opus-4-7', 5, 25, 0.50], ['opus-4-6', 5, 25, 0.50],
  ['sonnet-5-6', 2, 10, 0.10], ['sonnet-5-5', 2, 10, 0.10], ['sonnet-5', 2, 10, 0.20],
  ['sonnet-4-6', 3, 15, 0.30],
  ['haiku-5-5', 0.10, 0.50, 0.01], ['haiku-4-5', 1, 5, 0.10],
];

export function priceOf(model) {
  const id = String(model || '').toLowerCase()
    .replace(/^(?:[a-z]+\.)?anthropic\./, '').replace(/^claude-/, '')
    .replace(/\[.*?\]$/, '').replace(/[-@]\d{8}$/, '');
  const hit = TABLE.find(([k]) => id === k);
  return hit ? { in: hit[1], out: hit[2], read: hit[3] } : null;
}

// usage = [input, output, cacheRead, cacheWrite, cacheWrite1h]
export function costOf(model, u) {
  const p = priceOf(model);
  if (!p || !u) return null;
  const w1h = u[4] || 0, w5m = Math.max(0, (u[3] || 0) - w1h);
  return (u[0] * p.in + u[1] * p.out + u[2] * p.read + w5m * p.in * 1.25 + w1h * p.in * 2) / 1e6;
}
