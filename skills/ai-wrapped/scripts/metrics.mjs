// Turns per-file summaries from every tool into one set of yearly numbers.
// Records copied between files (forked or resumed sessions) are counted once.
import { costOf } from './lib/price.mjs';
import { dayKey, clock, hourOf, minuteOfDay, weekdayOf, dayList, longestRun, daysBetween } from './lib/days.mjs';
import { catchphrases, manners, redact } from './phrases.mjs';
import { clip, LOCAL_COMMANDS as LOCAL } from './lib/prompt.mjs';

export const WORKDAY_HOURS = 8;
export const MONTH_HOURS = 176; // a full-time month: 22 days of 8 hours
export const TOOL_NAMES = { claude: 'Claude Code', codex: 'Codex' };
const MODE_GROUP = { plan: 'plan', default: 'ask', acceptEdits: 'edits', auto: 'auto', bypassPermissions: 'auto', dontAsk: 'auto' };
const TOOL_ALIAS = { Bash: 'Shell', Write: 'Edit', MultiEdit: 'Edit', NotebookEdit: 'Edit' };
const HIDDEN_TOOLS = new Set(['Agent', 'Skill', 'MCP']);
const NOT_PROJECTS = new Set(['', '~']);

const hours = ms => Math.round(ms / 36e4) / 10;
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
const top = (map, n = 5) => Object.entries(map).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([name, v]) => ({ name, n: v }));
const add = (map, k, by = 1) => { if (k) map[k] = (map[k] || 0) + by; };
const sumTok = (a, b) => a.map((v, i) => v + (b[i] || 0));

export function prettyModel(id) {
  const raw = String(id || '').toLowerCase().replace(/^(?:[a-z]+\.)?anthropic\./, '').replace(/^claude-/, '').replace(/[-@]\d{8}$/, '').replace(/\[.*?\]$/, '');
  const m = raw.match(/^(opus|sonnet|haiku|fable|mythos)-(\d+)(?:-(\d+))?/);
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? '.' + m[3] : ''}`;
  const old = raw.match(/^(\d+)-(\d+)-(opus|sonnet|haiku)/);
  if (old) return `${old[3][0].toUpperCase()}${old[3].slice(1)} ${old[1]}.${old[2]}`;
  return raw || 'unknown';
}

function newTool(id) {
  return { id, prompts: 0, days: new Set(), sessions: 0, ms: 0, since: '', models: {} };
}

// Pass 1: walk sessions oldest first, keep only what has not been seen before.
function collectUnits(sessions, from, to) {
  const seen = { p: new Set(), t: new Set(), m: new Set(), i: new Set(), c: new Set() };
  const subUsage = new Map();
  for (const s of sessions) if (s.sub && s.parent) subUsage.set(s.parent, [...(subUsage.get(s.parent) || []), ...s.side]);
  const inRange = t => t >= from && t < to;
  const out = { prompts: [], sessions: [], tools: {}, skills: {}, mcp: {}, models: {}, tok: [0, 0, 0, 0], usd: 0, usdAtLeast: false, usdSeen: false, lines: { add: 0, del: 0 }, linesFrom: new Set(), interrupts: 0, compactions: 0, subagents: 0, perTool: {} };
  const ordered = sessions.filter(s => !s.sub).sort((a, b) => (a.start || 0) - (b.start || 0));
  for (const s of ordered) {
    if (!s.end || s.end < from || (s.start || 0) >= to) continue;
    const tool = out.perTool[s.tool] || (out.perTool[s.tool] = newTool(s.tool));
    const prompts = (s.prompts || []).filter(p => inRange(p.t) && !seen.p.has(p.u));
    prompts.forEach(p => seen.p.add(p.u));
    const turns = (s.turns || []).filter(x => inRange(x.t) && !seen.t.has(x.u));
    turns.forEach(x => seen.t.add(x.u));
    const ms = turns.reduce((a, x) => a + x.ms, 0);
    if (Array.isArray(s.intr)) for (const u of s.intr) if (!seen.i.has(u)) { seen.i.add(u); out.interrupts++; }
    if (Array.isArray(s.compacts)) { for (const u of s.compacts) if (!seen.c.has(u)) { seen.c.add(u); out.compactions++; } }
    else out.compactions += s.compacts || 0;
    const spent = tokensAndTools(s, out, seen, subUsage, tool);
    if (s.lines && (s.lines.add || s.lines.del || s.summary?.add || s.summary?.del)) out.linesFrom.add(s.tool);
    for (const p of prompts) out.prompts.push({ ...p, tool: s.tool, sid: s.id, project: s.project || '' });
    tool.prompts += prompts.length;
    tool.ms += ms;
    prompts.forEach(p => tool.days.add(dayKey(p.t)));
    if (prompts.length) tool.sessions++;
    const first = Math.max(s.start || from, from);
    if (!tool.since || dayKey(first) < tool.since) tool.since = dayKey(first);
    out.sessions.push({ id: s.id, tool: s.tool, project: s.project || '', title: s.title || '', start: Math.max(s.start || from, from), ms, prompts: prompts.length, turns, days: [...new Set(prompts.map(p => dayKey(p.t)))], tokens: spent.tokens, usd: spent.usd, thin: !!(s.thin || s.history) });
  }
  return out;
}

function tokensAndTools(s, out, seen, subUsage, tool) {
  if (s.tool === 'codex') {
    for (const [k, v] of Object.entries(s.tools || {})) add(out.tools, TOOL_ALIAS[k] || k, v);
    for (const [k, v] of Object.entries(s.mcp || {})) add(out.mcp, k, v);
    for (const [k, v] of Object.entries(s.models || {})) add(tool.models, prettyModel(k), v);
    out.subagents += s.subagents || 0;
    if (s.summary?.tok) out.tok = sumTok(out.tok, s.summary.tok);
    out.lines.add += s.lines?.add || 0;
    out.lines.del += s.lines?.del || 0;
    return { tokens: s.summary?.tok ? s.summary.tok.reduce((a, b) => a + b, 0) : 0, usd: null };
  }
  let fallTok = [0, 0, 0, 0], fallUsd = 0, unknown = false;
  const usageRows = [...(s.msgs || []).map(([id, m, u]) => [id, m, u]), ...(s.side || []), ...(subUsage.get(s.id) || [])];
  for (const [id, model, tools] of (s.msgs || []).map(r => [r[0], r[1], r[3]])) {
    if (seen.m.has(id)) continue;
    if (model) add(tool.models, prettyModel(model));
    for (const name of tools || []) {
      if (name.startsWith('skill:')) add(out.skills, name.slice(6));
      else if (name.startsWith('mcp:')) add(out.mcp, name.slice(4));
      else if (name === 'Agent') out.subagents++;
      else add(out.tools, TOOL_ALIAS[name] || name);
    }
  }
  for (const [id, model, u] of usageRows) {
    if (seen.m.has(id) || !u) continue;
    seen.m.add(id);
    fallTok = sumTok(fallTok, u);
    if (!model) continue; // synthetic placeholder messages carry no real cost
    const c = costOf(model, u);
    if (c === null) unknown = true; else fallUsd += c;
  }
  for (const [id] of s.msgs || []) seen.m.add(id);
  for (const [name, n] of Object.entries(s.commands || {})) if (!LOCAL.has(name)) add(out.skills, name, n);
  // Claude Code's own summary can cover only the last stretch of a resumed
  // session; rebuilding from messages misses side calls. Both undercount, so
  // the larger of the two is the better estimate.
  const sum = s.summary;
  const tok = sum?.tok ? sum.tok.map((v, i) => Math.max(v, fallTok[i])) : fallTok;
  out.tok = sumTok(out.tok, tok);
  let usd = null;
  if (sum || fallTok.some(Boolean)) {
    const useFall = !sum || fallUsd > sum.usd;
    usd = useFall ? fallUsd : sum.usd;
    out.usd += usd;
    out.usdSeen = true;
    if (useFall ? unknown : sum.unknown) out.usdAtLeast = true;
  }
  out.lines.add += Math.max(sum?.add || 0, s.lines?.add || 0);
  out.lines.del += Math.max(sum?.del || 0, s.lines?.del || 0);
  return { tokens: tok.reduce((a, b) => a + b, 0), usd };
}


function rhythm(prompts, sessions, fromKey, toKey) {
  const byDay = {}, msByDay = {}, hoursArr = Array(24).fill(0), week = Array(7).fill(0), months = Array(12).fill(0);
  for (const p of prompts) { add(byDay, dayKey(p.t)); if (!p.thin) hoursArr[hourOf(p.t)]++; week[weekdayOf(p.t)]++; months[new Date(p.t).getMonth()]++; }
  for (const s of sessions) for (const x of s.turns) add(msByDay, dayKey(x.t), x.ms);
  const keys = Object.keys(byDay);
  const busiestKey = keys.sort((a, b) => byDay[b] - byDay[a] || a.localeCompare(b))[0];
  const night = prompts.filter(p => !p.thin && hourOf(p.t) < 5).sort((a, b) => minuteOfDay(b.t) - minuteOfDay(a.t) || b.t - a.t)[0];
  const peak = hoursArr.indexOf(Math.max(...hoursArr));
  return {
    activeDays: keys.length,
    streak: longestRun(keys),
    heat: dayList(fromKey, toKey).map(k => byDay[k] || 0),
    hours: hoursArr,
    weekdays: week,
    months,
    peakHour: prompts.length ? peak : null,
    latest: night ? { date: dayKey(night.t), time: clock(night.t), tool: night.tool } : null,
    busiest: busiestKey ? { date: busiestKey, prompts: byDay[busiestKey], hours: hours(msByDay[busiestKey] || 0) } : null,
  };
}

function projectsOf(sessions, totalMs) {
  const map = new Map();
  for (const s of sessions) {
    if (NOT_PROJECTS.has(s.project)) continue;
    const key = s.project.toLowerCase();
    const p = map.get(key) || { name: s.project, ms: 0, prompts: 0, tokens: 0, days: new Set() };
    p.ms += s.ms; p.prompts += s.prompts; p.tokens += s.tokens || 0;
    for (const x of s.turns) p.days.add(dayKey(x.t));
    for (const d of s.days || []) p.days.add(d);
    map.set(key, p);
  }
  const list = [...map.values()].filter(p => p.prompts > 0 || p.ms > 0);
  const byTokens = [...list].sort((a, b) => b.tokens - a.tokens || b.ms - a.ms || a.name.localeCompare(b.name));
  return {
    count: list.length,
    oneDay: list.filter(p => p.days.size <= 1).length,
    topShare: list.length ? pct(Math.max(...list.map(p => p.ms)), totalMs) : 0,
    names: byTokens.slice(0, 10).map(p => ({ name: p.name, share: pct(p.ms, totalMs), days: p.days.size, tokens: p.tokens, hours: hours(p.ms) })),
  };
}

// The most AI turns running at the same moment, across every session and tool.
export function peakOf(sessions) {
  const ev = [];
  for (const s of sessions) for (const x of s.turns) if (x.ms > 0) { ev.push([x.t, 1]); ev.push([x.t + x.ms, -1]); }
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0, best = 0, at = 0;
  for (const [t, d] of ev) { cur += d; if (cur > best) { best = cur; at = t; } }
  return best >= 2 ? { n: best, date: dayKey(at) } : null;
}

function priciestOf(sessions) {
  const s = sessions.filter(x => x.usd > 0 && !x.thin).sort((a, b) => b.usd - a.usd)[0];
  return s ? { date: dayKey(s.start), usd: Math.round(s.usd * 100) / 100, hours: hours(s.ms), prompts: s.prompts, tool: s.tool } : null;
}

function sessionCard(s) {
  if (!s) return null;
  return { date: dayKey(s.start), hours: hours(s.ms), prompts: s.prompts, tool: s.tool };
}

function median(nums) {
  if (!nums.length) return 0;
  const a = [...nums].sort((x, y) => x - y), mid = a.length >> 1;
  return a.length % 2 ? a[mid] : Math.round((a[mid - 1] + a[mid]) / 2);
}

function modelShare(perTool, totalPrompts) {
  const out = {};
  for (const t of Object.values(perTool)) {
    const n = Object.values(t.models).reduce((a, b) => a + b, 0);
    if (!n) continue;
    const weight = totalPrompts ? t.prompts / totalPrompts : 1 / Object.keys(perTool).length;
    for (const [m, c] of Object.entries(t.models)) add(out, m, (c / n) * weight * 100);
  }
  return Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, v]) => ({ name, share: Math.round(v) })).filter(m => m.share > 0);
}

export const aggregate = (sessions, opts) => build(sessions, opts).stats;

export function build(sessions, { year, from, to, tz = '' }) {
  const u = collectUnits(sessions, from, to);
  const fromKey = dayKey(from), toKey = dayKey(to - 1);
  const totalMs = u.sessions.reduce((a, s) => a + s.ms, 0);
  const prompts = u.prompts.sort((a, b) => a.t - b.t);
  const texts = prompts.map(p => p.x);
  const tools = Object.values(u.perTool).filter(t => t.prompts || t.ms)
    .map(t => ({ id: t.id, name: TOOL_NAMES[t.id] || t.id, since: t.since, prompts: t.prompts, share: pct(t.prompts, prompts.length), days: t.days.size, sessions: t.sessions, hours: hours(t.ms) }))
    .sort((a, b) => b.prompts - a.prompts || b.hours - a.hours || a.id.localeCompare(b.id));
  const since = tools.map(t => t.since).filter(Boolean).sort()[0] || fromKey;
  const live = u.sessions.filter(s => s.prompts > 0 && !s.thin);
  const longest = [...live].sort((a, b) => b.ms - a.ms)[0];
  const battle = [...live].sort((a, b) => b.prompts - a.prompts || b.ms - a.ms)[0];
  const modes = {};
  for (const p of prompts) add(modes, MODE_GROUP[p.m]);
  const modeTotal = Object.values(modes).reduce((a, b) => a + b, 0);
  const proj = projectsOf(u.sessions, totalMs);
  const first = prompts.find(p => p.x && !p.x.startsWith('/') && !p.x.startsWith('!'));
  const typed = prompts.filter(p => !p.thin);
  const tok = { in: u.tok[0], out: u.tok[1], cacheRead: u.tok[2], cacheWrite: u.tok[3] };
  const stats = {
    v: 1, year, tz,
    range: { from: fromKey, to: toKey, since, days: daysBetween(since, toKey) },
    tools,
    total: {
      prompts: prompts.length, sessions: tools.reduce((a, t) => a + t.sessions, 0),
      hours: hours(totalMs), workDays: Math.round((totalMs / 36e5 / WORKDAY_HOURS) * 10) / 10,
      personMonths: Math.round((totalMs / 36e5 / MONTH_HOURS) * 10) / 10,
      tokens: { ...tok, all: tok.in + tok.out + tok.cacheRead + tok.cacheWrite },
      usd: u.usdSeen ? Math.round(u.usd * 100) / 100 : null, usdAtLeast: u.usdAtLeast,
      lines: { add: u.lines.add, del: u.lines.del, from: [...u.linesFrom].sort() },
    },
    rhythm: { ...rhythm(prompts, u.sessions, fromKey, toKey), peak: peakOf(u.sessions) },
    work: { projects: proj.count, oneDay: proj.oneDay, topShare: proj.topShare, longest: sessionCard(longest), battle: sessionCard(battle), priciest: priciestOf(u.sessions) },
    style: {
      medianLen: median(typed.map(p => p.n)),
      shortShare: pct(typed.filter(p => p.n <= 10).length, typed.length),
      interrupts: u.interrupts, compactions: u.compactions, subagents: u.subagents,
      modes: Object.fromEntries(['plan', 'ask', 'edits', 'auto'].map(k => [k, pct(modes[k] || 0, modeTotal)])),
      tools: top(Object.fromEntries(Object.entries(u.tools).filter(([k, v]) => v > 0 && !HIDDEN_TOOLS.has(k)))),
      models: modelShare(u.perTool, prompts.length),
      skillUses: Object.values(u.skills).reduce((a, b) => a + b, 0),
      mcpCalls: Object.values(u.mcp).reduce((a, b) => a + b, 0),
    },
    manners: manners(texts),
    private: {
      projects: proj.names,
      phrases: catchphrases(texts, { top: 10 }),
      first: first ? { date: dayKey(first.t), time: clock(first.t), text: redact(clip(first.x, 60)) } : null,
      skills: top(u.skills),
      mcp: top(u.mcp),
      longest: longest ? { title: redact(longest.title), project: longest.project } : null,
      battle: battle ? { title: redact(battle.title), project: battle.project } : null,
    },
  };
  return { stats, prompts, sessions: u.sessions };
}
