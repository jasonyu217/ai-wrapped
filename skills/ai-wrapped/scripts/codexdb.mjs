// Reads the Codex app's own databases in ~/.codex: state_5.sqlite (one row per
// conversation, with its token total) and thread_history_1.sqlite (every message,
// tool call and turn). The app keeps most history here and only some of it as
// rollout files, so this is where most Codex numbers come from. Read-only.
// Each conversation becomes the same kind of summary codex.mjs makes from a file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openRead } from './lib/sqlite.mjs';
import { projectName, bump } from './lib/io.mjs';
import { classifyCodex, textOf, clip, chars } from './lib/prompt.mjs';
import { turnsOf } from './lib/turns.mjs';

export const TOOL = 'codex';
const ITEM_TOOLS = { commandExecution: 'Shell', fileChange: 'Edit', mcpToolCall: 'MCP', webSearch: 'WebSearch', imageView: 'ImageView' };
const HELPER_SOURCES = new Set(['subagent', 'guardian_review', 'review']);

export const codexBase = (env = process.env, home = os.homedir()) => env.CODEX_HOME || path.join(home, '.codex');

// Chats the Codex app copied in from Claude Code or Claude Cowork. The copy is
// replayed with the import time on every message, so everything up to a few
// minutes after the import is the old Claude chat (counted from Claude's own
// files where they still exist) and only what came later is Codex work.
// Returns Map(Codex thread id -> time before which nothing counts).
export const IMPORT_SETTLE_MS = 5 * 60 * 1000;
export function codexImports(base = codexBase()) {
  const out = new Map();
  const read = f => { try { return JSON.parse(fs.readFileSync(path.join(base, f), 'utf8')); } catch { return null; } };
  const put = (id, ms) => { if (id && ms > 0) out.set(String(id), Math.max(out.get(String(id)) || 0, ms + IMPORT_SETTLE_MS)); };
  for (const r of read('external_agent_session_imports.json')?.records || []) put(r?.imported_thread_id, Number(r?.imported_at) * 1000);
  for (const r of read('claude-cowork-import-history.json')?.records || []) put(r?.importedThreadId, Number(r?.importedAtMs));
  return out;
}

// Drops the replayed part of an imported chat from a summary.
export function afterImport(s, cut) {
  if (!cut) return s;
  const prompts = (s.prompts || []).filter(p => p.t >= cut);
  const turns = (s.turns || []).filter(x => x.t >= cut);
  const times = [...prompts.map(p => p.t), ...turns.map(x => x.t)];
  const start = times.length ? Math.min(...times) : Math.max(s.start || 0, cut);
  return { ...s, prompts, turns, intr: (s.intr || []).filter(u => turns.some(x => x.u === u)), start, end: Math.max(s.end || 0, start), imported: true };
}

export const isHelper = row => /subagent|guardian/i.test(String(row.source || '')) || HELPER_SOURCES.has(String(row.thread_source || ''));

const modeOf = a => (a === 'never' ? 'bypassPermissions' : a === 'on-request' || a === 'untrusted' || a === 'on-failure' ? 'default' : '');

function diffLines(kind, diff, lines) {
  if (typeof diff !== 'string' || !diff) return;
  if (kind === 'add') { lines.add += diff.split('\n').length; return; }
  if (kind === 'delete') { lines.del += diff.split('\n').length; return; }
  for (const l of diff.split('\n')) {
    if (l.startsWith('+') && !l.startsWith('+++')) lines.add++;
    else if (l.startsWith('-') && !l.startsWith('---')) lines.del++;
  }
}

function blank(id, row) {
  return {
    id, row, items: [], user: [], turns: [], tools: {}, mcp: {}, lines: { add: 0, del: 0 }, compacts: 0, subagents: 0,
  };
}

const textParts = content => textOf((Array.isArray(content) ? content : []).map(c => {
  if (c?.type === 'localImage') return { type: 'local_image' };
  return c;
}));

function promptsOf(t, helper, mode) {
  const out = [];
  for (const m of t.user.sort((a, b) => a.t - b.t)) {
    let o;
    try { o = JSON.parse(m.j); } catch { continue; }
    const { text, images } = textParts(o.content);
    const k = text ? classifyCodex(text, { helper }) : { kind: helper || !images ? 'ignore' : 'human', text: '' };
    if (k.kind !== 'human' || !m.t) continue;
    out.push({ u: `${t.id}:${m.id}`, t: m.t, n: chars(k.text), x: clip(k.text), m: mode, img: images });
  }
  return out;
}

function timeOf(t) {
  const ev = [], dur = {}, intr = [];
  const firstItem = {};
  for (const it of t.items) {
    if (it.c && (!firstItem[it.turn] || it.c < firstItem[it.turn])) firstItem[it.turn] = it.c;
    if (it.c) ev.push({ t: it.c, k: 'a' });
    if (it.d) ev.push({ t: it.d, k: 'a' });
  }
  for (const x of t.turns) {
    const u = `${t.id}:${x.turn_id}`;
    const start = x.started_at ? x.started_at * 1000 : firstItem[x.turn_id];
    if (start) ev.push({ t: start, k: 's', u });
    if (x.completed_at) ev.push({ t: x.completed_at * 1000, k: 'e' });
    if (Number(x.duration_ms) > 0) dur[u] = Number(x.duration_ms);
    if (x.status === 'interrupted') intr.push(u);
  }
  const turns = turnsOf(ev).map(x => ({ ...x, ms: dur[x.u] ? Math.min(x.ms, dur[x.u]) : x.ms }));
  return { turns, intr, times: ev.map(e => e.t) };
}

function summaryOf(t) {
  const row = t.row || {};
  const helper = isHelper(row);
  const mode = modeOf(row.approval_mode);
  const prompts = helper ? [] : promptsOf(t, helper, mode);
  const time = helper ? { turns: [], intr: [], times: [] } : timeOf(t);
  const times = [...time.times, ...prompts.map(p => p.t), ...t.items.map(i => i.c).filter(Boolean)];
  if (row.created_at) times.push(row.created_at * 1000);
  if (row.updated_at) times.push(row.updated_at * 1000);
  let start = 0, end = 0;
  for (const x of times) { if (x && (!start || x < start)) start = x; if (x > end) end = x; }
  const tok = Number(row.tokens_used) || 0;
  const models = {};
  if (row.model) bump(models, String(row.model), Math.max(1, time.turns.length));
  return {
    tool: TOOL, sub: false, helper, db: true, id: t.id,
    project: projectName(row.cwd || ''), version: String(row.cli_version || ''),
    start, end, prompts, turns: time.turns, intr: time.intr, compacts: t.compacts,
    tools: t.tools, mcp: t.mcp, models, subagents: t.subagents,
    summary: tok ? { tok: [tok, 0, 0, 0] } : null, lines: t.lines, title: clip(row.title || '', 80),
  };
}

const SQL = {
  threads: 'select id, created_at, updated_at, source, thread_source, cwd, title, tokens_used, model, approval_mode, cli_version from threads',
  items: 'select thread_id, turn_id, item_type, created_at_ms, completed_at_ms from thread_items',
  user: "select thread_id, turn_id, item_id, created_at_ms, item_json from thread_items where item_type = 'userMessage'",
  mcp: "select thread_id, json_extract(item_json, '$.server') as server from thread_items where item_type = 'mcpToolCall'",
  changes: "select i.thread_id, json_extract(c.value, '$.kind.type') as kind, json_extract(c.value, '$.diff') as diff from thread_items i, json_each(i.item_json, '$.changes') c where i.item_type = 'fileChange'",
  agents: "select thread_id, count(distinct json_extract(item_json, '$.agentThreadId')) as n from thread_items where item_type = 'subAgentActivity' group by thread_id",
  turns: 'select thread_id, turn_id, started_at, completed_at, duration_ms, status from thread_turns',
};

function safeAll(db, sql) {
  try { return db.all(sql); } catch { return []; }
}

// Returns { summaries, first } where first is the earliest conversation time
// (for the "joined" date), or null when the databases are not there.
export async function readCodexDb(base = codexBase(), imports = codexImports(base)) {
  const state = await openRead(path.join(base, 'state_5.sqlite'));
  const hist = await openRead(path.join(base, 'thread_history_1.sqlite'));
  if (!state && !hist) return null;
  const threads = new Map();
  const get = id => { let t = threads.get(id); if (!t) { t = blank(id, null); threads.set(id, t); } return t; };
  let first = 0;
  if (state) {
    for (const r of safeAll(state, SQL.threads)) {
      const t = get(String(r.id)); t.row = r;
      const c = Number(r.created_at) * 1000;
      if (c && !isHelper(r) && !imports.has(String(r.id)) && (!first || c < first)) first = c;
    }
    state.close();
  }
  if (hist) {
    for (const r of safeAll(hist, SQL.items)) {
      const t = get(String(r.thread_id));
      t.items.push({ turn: r.turn_id, c: Number(r.created_at_ms) || 0, d: Number(r.completed_at_ms) || 0 });
      if (ITEM_TOOLS[r.item_type]) bump(t.tools, ITEM_TOOLS[r.item_type]);
      else if (r.item_type === 'contextCompaction') t.compacts++;
    }
    for (const r of safeAll(hist, SQL.user)) get(String(r.thread_id)).user.push({ id: r.item_id, t: Number(r.created_at_ms) || 0, j: r.item_json });
    for (const r of safeAll(hist, SQL.mcp)) bump(get(String(r.thread_id)).mcp, String(r.server || '?'));
    for (const r of safeAll(hist, SQL.changes)) diffLines(r.kind, r.diff, get(String(r.thread_id)).lines);
    for (const r of safeAll(hist, SQL.agents)) get(String(r.thread_id)).subagents = Number(r.n) || 0;
    for (const r of safeAll(hist, SQL.turns)) get(String(r.thread_id)).turns.push(r);
    hist.close();
  }
  for (const t of threads.values()) {
    if (!t.row) t.row = {};
    if (!first && !isHelper(t.row)) for (const i of t.items) if (i.c && (!first || i.c < first)) first = i.c;
  }
  return { summaries: [...threads.values()].map(t => afterImport(summaryOf(t), imports.get(t.id))), first };
}
