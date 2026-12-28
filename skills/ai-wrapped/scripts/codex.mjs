// Reads Codex rollouts (~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl) into one
// plain summary per file. Handles both the older event_msg/user_message format
// and the newer item_completed format. Read-only.
import os from 'node:os';
import path from 'node:path';
import { readLines, parseJson, walk, exists, stamp, bump, projectName } from './lib/io.mjs';
import { classifyCodex, textOf, clip, chars } from './lib/prompt.mjs';
import { turnsOf } from './lib/turns.mjs';

export const TOOL = 'codex';

export function codexRoots(env = process.env, home = os.homedir()) {
  const base = env.CODEX_HOME || path.join(home, '.codex');
  return ['sessions', 'archived_sessions'].map(d => path.join(base, d)).filter(exists);
}

export function codexFiles(root) {
  return walk(root, n => n.startsWith('rollout-') && n.endsWith('.jsonl'), 4).map(file => ({ file }));
}

const ITEM_TOOLS = { CommandExecution: 'Shell', FileChange: 'Edit', McpToolCall: 'MCP', WebSearch: 'WebSearch', ImageView: 'ImageView' };
const CALL_TOOLS = { exec: 'Shell', shell: 'Shell', local_shell: 'Shell', local_shell_call: 'Shell', exec_command: 'Shell', apply_patch: 'Edit', web_search: 'WebSearch', view_image: 'ImageView' };
const HELPER_SOURCES = new Set(['subagent', 'guardian_review', 'review']);

function modeOf(p) {
  const collab = p.collaboration_mode_kind || p.collaboration_mode?.mode || p.collaboration_mode;
  if (collab === 'plan') return 'plan';
  const a = p.approval_policy;
  if (a === 'never') return 'bypassPermissions';
  if (a === 'on-request' || a === 'untrusted' || a === 'on-failure') return 'default';
  return '';
}

function changeLines(lines, changes) {
  for (const c of Object.values(changes || {})) {
    if (!c || typeof c !== 'object') continue;
    if (c.type === 'add' && typeof c.content === 'string') lines.add += c.content.split('\n').length;
    else if (c.type === 'delete' && typeof c.content === 'string') lines.del += c.content.split('\n').length;
    else if (typeof c.unified_diff === 'string') {
      for (const l of c.unified_diff.split('\n')) {
        if (l.startsWith('+') && !l.startsWith('+++')) lines.add++;
        else if (l.startsWith('-') && !l.startsWith('---')) lines.del++;
      }
    }
  }
}

function blank() {
  return {
    id: '', cwd: '', version: '', helper: false, metaSeen: false, first: 0, last: 0, mode: '',
    ev: [], items: [], resp: [], events: [], durations: {}, hasTasks: false, intr: [], compacted: 0, compactItems: 0,
    itemTools: {}, callTools: {}, mcp: {}, models: {}, subagents: 0,
    tokAcc: [0, 0, 0, 0], tokLast: null, tokPrevTotal: 0, lines: { add: 0, del: 0 },
  };
}

function onTokens(s, u) {
  const cached = u.cached_input_tokens || 0;
  const now = [Math.max(0, (u.input_tokens || 0) - cached), u.output_tokens || 0, cached, u.cache_write_input_tokens || 0];
  const total = u.total_tokens || now.reduce((a, b) => a + b, 0);
  if (s.tokLast && total < s.tokPrevTotal) s.tokAcc = s.tokAcc.map((v, i) => v + s.tokLast[i]);
  s.tokLast = now;
  s.tokPrevTotal = total;
}

function onEvent(s, p, t) {
  switch (p.type) {
    case 'user_message':
      s.ev.push({ t, text: String(p.message || ''), images: (p.images || []).length, u: `${t}`, client: true, mode: s.mode });
      break;
    case 'task_started':
      s.hasTasks = true;
      if (t) s.events.push({ t, k: 's', u: p.turn_id || `${t}` });
      break;
    case 'task_complete':
    case 'turn_aborted': {
      const ms = Number(p.duration_ms) || 0;
      if (p.turn_id && ms > 0) s.durations[p.turn_id] = ms;
      if (t) s.events.push({ t, k: 'e' });
      if (p.type === 'turn_aborted' && (p.reason || 'interrupted') === 'interrupted') s.intr.push(p.turn_id || `${t}`);
      break;
    }
    case 'token_count':
      if (p.info?.total_token_usage) onTokens(s, p.info.total_token_usage);
      break;
    case 'item_completed': {
      const it = p.item || {};
      if (it.type === 'UserMessage') {
        const { text, images } = textOf(it.content);
        s.items.push({ t, text, images, u: it.id || `${t}`, client: !!it.client_id, mode: s.mode });
      } else if (ITEM_TOOLS[it.type]) {
        bump(s.itemTools, ITEM_TOOLS[it.type]);
        if (it.type === 'McpToolCall') bump(s.mcp, String(it.server || '?'));
        if (it.type === 'FileChange') changeLines(s.lines, it.changes);
      } else if (it.type === 'ContextCompaction') s.compactItems++;
      if (t) s.events.push({ t, k: 'a' });
      break;
    }
    default:
      if (t) s.events.push({ t, k: 'a' });
  }
}

function onResponse(s, p, t) {
  if (p.type === 'message' && p.role === 'user') {
    const { text, images } = textOf((p.content || []).map(c => ({ ...c, type: c.type === 'input_text' ? 'text' : c.type })));
    s.resp.push({ t, text, images, u: p.id || `${t}`, client: false, mode: s.mode });
    return;
  }
  if (/call$/.test(p.type || '')) {
    const name = String(p.name || p.type);
    bump(s.callTools, CALL_TOOLS[name] || name);
    if (name === 'spawn_agent') s.subagents++;
  }
  if (t) s.events.push({ t, k: 'a' });
}

function onRecord(s, o) {
  const p = o.payload || {};
  const t = stamp(o.timestamp);
  if (t) { if (!s.first || t < s.first) s.first = t; if (t > s.last) s.last = t; }
  if (o.type === 'session_meta' && !s.metaSeen) {
    s.metaSeen = true;
    s.id = String(p.id || p.session_id || '');
    s.cwd = p.cwd || '';
    s.version = String(p.cli_version || '');
    const src = p.source;
    s.helper = !!p.parent_thread_id || HELPER_SOURCES.has(p.thread_source) || (!!src && typeof src === 'object' && 'subagent' in src);
  } else if (o.type === 'turn_context') {
    if (p.model) bump(s.models, String(p.model));
    const m = modeOf(p);
    if (m) s.mode = m;
    if (!s.cwd && p.cwd) s.cwd = p.cwd;
  } else if (o.type === 'event_msg') onEvent(s, p, t);
  else if (o.type === 'response_item') onResponse(s, p, t);
  else if (o.type === 'compacted') s.compacted++;
}

function promptsOf(s) {
  const source = s.ev.length ? s.ev : s.items.length ? s.items : s.resp;
  const firstMode = s.mode;
  const out = [];
  for (const c of source) {
    const k = classifyCodex(c.text, { helper: s.helper, client: c.client && source !== s.resp });
    if (k.kind !== 'human' || !c.t) continue;
    out.push({ u: c.u, t: c.t, n: chars(k.text), x: clip(k.text), m: c.mode || firstMode || '', img: c.images || 0 });
  }
  return out;
}

export async function parseCodex(file) {
  const s = blank();
  for await (const line of readLines(file)) {
    const o = parseJson(line);
    if (o) onRecord(s, o);
  }
  const prompts = promptsOf(s);
  // Time is measured on the timeline of activity, capped per gap, and never more
  // than the turn's own duration. A turn that sat waiting for days counts only
  // the minutes something happened. Helper threads (subagents, auto review) run
  // inside a main thread's turn, so only their tokens are added.
  const starts = s.hasTasks ? [] : prompts.map(p => ({ t: p.t, k: 's', u: p.u }));
  const turns = s.helper ? [] : turnsOf([...s.events, ...starts])
    .map(x => ({ ...x, ms: s.durations[x.u] ? Math.min(x.ms, s.durations[x.u]) : x.ms }));
  const tok = s.tokLast ? s.tokAcc.map((v, i) => v + s.tokLast[i]) : null;
  return {
    tool: TOOL, sub: false, helper: s.helper, id: s.id || path.basename(file, '.jsonl'),
    project: projectName(s.cwd), version: s.version,
    start: s.first, end: s.last,
    prompts, turns, intr: s.intr, compacts: Math.max(s.compacted, s.compactItems),
    tools: Object.keys(s.itemTools).length ? s.itemTools : s.callTools,
    mcp: s.mcp, models: s.models, subagents: s.subagents,
    summary: tok ? { tok } : null, lines: s.lines, title: '',
  };
}
