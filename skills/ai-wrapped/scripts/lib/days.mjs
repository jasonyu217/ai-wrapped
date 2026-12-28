// Local-time calendar helpers. All dates are in the time zone of this computer
// (or TZ, if the user sets it).
const pad = n => String(n).padStart(2, '0');

export const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const clock = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const hourOf = t => new Date(t).getHours();
export const minuteOfDay = t => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
export const weekdayOf = t => (new Date(t).getDay() + 6) % 7; // Monday = 0

export const yearStart = year => new Date(year, 0, 1).getTime();
export const yearEnd = year => new Date(year + 1, 0, 1).getTime();

export function dayList(fromKey, toKey) {
  const [y, m, d] = fromKey.split('-').map(Number);
  const out = [];
  for (let cur = new Date(y, m - 1, d); dayKey(cur.getTime()) <= toKey; cur.setDate(cur.getDate() + 1)) out.push(dayKey(cur.getTime()));
  return out;
}

export function longestRun(keys) {
  const sorted = [...new Set(keys)].sort();
  let best = { days: 0, from: '', to: '' }, start = '', prev = '', len = 0;
  for (const k of sorted) {
    const next = prev ? dayList(prev, k).length === 2 : false;
    if (next) len++; else { len = 1; start = k; }
    if (len > best.days) best = { days: len, from: start, to: k };
    prev = k;
  }
  return best;
}

export const daysBetween = (fromKey, toKey) => dayList(fromKey, toKey).length;

export function defaultYear(now = new Date()) {
  return now.getMonth() === 0 && now.getDate() < 15 ? now.getFullYear() - 1 : now.getFullYear();
}
