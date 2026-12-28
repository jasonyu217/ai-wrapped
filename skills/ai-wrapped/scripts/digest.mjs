// Writes the short brief the user's own model reads before writing the report's
// title and one-liners. It stays on this computer.
import { redact, unsafeSample } from './phrases.mjs';
import { clip } from './lib/prompt.mjs';
import { dayKey, clock, hourOf } from './lib/days.mjs';

const fmt = n => (typeof n === 'number' ? n.toLocaleString('en-US') : String(n));

function samplePrompts(prompts, limit = 60) {
  const ok = prompts.filter(p => p.x && p.n >= 6 && !p.x.startsWith('/') && !p.x.startsWith('!') && !unsafeSample(p.x));
  const byMonth = new Map();
  for (const p of ok) {
    const k = dayKey(p.t).slice(0, 7);
    byMonth.set(k, [...(byMonth.get(k) || []), p]);
  }
  const months = [...byMonth.keys()].sort();
  const per = Math.max(3, Math.ceil(limit / Math.max(1, months.length)));
  const out = [];
  for (const m of months) {
    const list = byMonth.get(m);
    const step = Math.max(1, Math.floor(list.length / per));
    for (let i = 0; i < list.length && out.length < limit; i += step) out.push(list[i]);
  }
  const night = ok.filter(p => hourOf(p.t) < 5).slice(-6);
  const seen = new Set();
  return [...out, ...night].filter(p => !seen.has(p.u) && seen.add(p.u)).sort((a, b) => a.t - b.t)
    .map(p => `- [${dayKey(p.t)} ${clock(p.t)} ${p.tool}] ${redact(clip(p.x, 100))}`);
}

export function numbersOf(st) {
  const t = st.total, r = st.rhythm, s = st.style, w = st.work, m = st.manners;
  const rows = [
    ['range', `${st.range.since} to ${st.range.to} (${st.range.days} days)`],
    ...st.tools.map(x => [`tool ${x.name}`, `${x.share}% of prompts, ${fmt(x.prompts)} prompts, ${x.days} active days, ${x.hours} AI hours, data since ${x.since}`]),
    ['prompts typed', fmt(t.prompts)], ['sessions', fmt(t.sessions)],
    ['AI work hours', t.hours], ['8-hour workdays the AI put in', t.workDays],
    ['tokens total', fmt(t.tokens.all)], ['output tokens', fmt(t.tokens.out)],
    ['API-price value in USD (Claude Code only)', t.usd === null ? 'n/a' : `${t.usdAtLeast ? 'at least ' : ''}${fmt(t.usd)}`],
    ['lines added / removed', `${fmt(t.lines.add)} / ${fmt(t.lines.del)}`],
    ['active days', r.activeDays], ['longest streak', `${r.streak.days} days (${r.streak.from} to ${r.streak.to})`],
    ['peak hour', r.peakHour === null ? 'n/a' : `${r.peakHour}:00`],
    ['latest night prompt', r.latest ? `${r.latest.date} ${r.latest.time}` : 'none before 5am'],
    ['busiest day', r.busiest ? `${r.busiest.date}, ${r.busiest.prompts} prompts, ${r.busiest.hours} AI hours` : 'n/a'],
    ['prompts per month (Jan..Dec)', r.months.join(', ')],
    ['projects', w.projects], ['projects touched on one day only', w.oneDay], ['top project share of AI time', `${w.topShare}%`],
    ['longest session', w.longest ? `${w.longest.hours} AI hours, ${w.longest.prompts} prompts, ${w.longest.date}` : 'n/a'],
    ['most back-and-forth session', w.battle ? `${w.battle.prompts} prompts, ${w.battle.hours} AI hours, ${w.battle.date}` : 'n/a'],
    ['median prompt length (characters)', s.medianLen], ['prompts of 10 characters or less', `${s.shortShare}%`],
    ['interruptions', s.interrupts], ['context compactions', s.compactions], ['subagents sent out', s.subagents],
    ['modes', `plan ${s.modes.plan}%, ask first ${s.modes.ask}%, auto-edit ${s.modes.edits}%, hands-off ${s.modes.auto}%`],
    ['top tools', s.tools.map(x => `${x.name} ${fmt(x.n)}`).join(', ')],
    ['models', s.models.map(x => `${x.name} ${x.share}%`).join(', ')],
    ['skill uses', s.skillUses], ['MCP calls', s.mcpCalls],
    ['said thanks', m.thanks], ['said please', m.please], ['swore', m.swears], ['said it is still broken', m.stillBroken], ['said just "continue"', m.goOn],
  ];
  return rows.map(([k, v]) => `- ${k}: ${v}`).join('\n');
}

export function buildDigest(st, prompts, sessions, lang) {
  const titles = [...new Set(sessions.filter(s => s.title).sort((a, b) => b.ms - a.ms).map(s => redact(s.title)))].slice(0, 30).map(t => `- ${t}`);
  const phrases = st.private.phrases.map(p => `- "${p.text}" x${p.n}`);
  return `# AI Wrapped brief (stays on this computer)

Language for the copy: ${lang === 'zh' ? 'Chinese (zh)' : 'English (en)'}
Year: ${st.year}. Time zone: ${st.tz || 'local'}.

## Numbers (the only numbers you may use)
${numbersOf(st)}

## What the sessions were about (titles, top 30 by AI time)
${titles.join('\n') || '- (no titles)'}

## Repeated short prompts
${phrases.join('\n') || '- (none repeated 3+ times)'}

## A sample of prompts (already redacted)
${samplePrompts(prompts).join('\n') || '- (none)'}
`;
}
