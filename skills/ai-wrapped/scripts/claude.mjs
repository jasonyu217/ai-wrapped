// Reads Claude Code transcripts (~/.claude/projects/<project>/<session>.jsonl)
// into one plain summary per file. Read-only.
import os from 'node:os';
import path from 'node:path';
import { readLines, parseJson, walk, exists, stamp, bump, projectName } from './lib/io.mjs';
import { classifyClaude, clip, chars } from './lib/prompt.mjs';
import { turnsOf } from './lib/turns.mjs';

export const TOOL = 'claude';

export function claudeRoots(env = process.env, home = os.homedir()) {
  const bases = env.CLAUDE_CONFIG_DIR
    ? env.CLAUDE_CONFIG_DIR.split(',').map(s => s.trim()).filter(Boolean)
    : [path.join(home, '.config', 'claude'), path.join(home, '.claude')];
  return [...new Set(bases.map(b => path.join(b, 'projects')))].filter(exists);
}

export function claudeFiles(root) {
  return walk(root, n => n.endsWith('.jsonl'), 4).map(file => {
    const parts = path.relative(root, file).split(path.sep);
    const at = parts.indexOf('subagents');
    const sub = at > 0 || path.basename(file).startsWith('agent-');
    return { file, sub, parent: at > 0 ? parts[at - 1] : null };
  });
}

// Most lines are attachments or raw API blobs we never use. Skipping them
// before JSON.parse makes a full read of several GB take seconds.
const TYPED = /^\{"type":"(user|assistant|system|cost-state|ai-title|custom-title|summary)"/;
export function wanted(line) {
  if (line.startsWith('{"type":"')) return TYPED.test(line);
  return !line.slice(0, 200).includes('"attachment":{');
}

const usageOf = u => [
  u.input_tokens || 0, u.output_tokens || 0, u.cache_read_input_tokens || 0,
  u.cache_creation_input_tokens || 0, u.cache_creation?.ephemeral_1h_input_tokens || 0,
];

function toolName(b) {
  const name = String(b.name || '');
  if (name === 'Skill') return 'skill:' + String(b.input?.skill || b.input?.command || '?');
  if (name.startsWith('mcp__')) return 'mcp:' + (name.split('__')[1] || '?');
  if (name === 'Task') return 'Agent';
  return name;
}

function patchLines(lines, r) {
  if (Array.isArray(r.structuredPatch)) {
    for (const h of r.structuredPatch) for (const l of h?.lines || []) {
      if (l.startsWith('+')) lines.add++;
      else if (l.startsWith('-')) lines.del++;
    }
  } else if (r.type === 'create' && typeof r.content === 'string') {
    lines.add += r.content.split('\n').length;
  }
}

function blank() {
  return {
    prompts: [], events: [], msgs: new Map(), intr: [], compacts: [], commands: {},
    cost: null, title: '', custom: false, cwd: '', version: '', entry: '', first: 0, last: 0,
    lines: { add: 0, del: 0 },
  };
}

function seen(s, t) {
  if (!t) return;
  if (!s.first || t < s.first) s.first = t;
  if (t > s.last) s.last = t;
}

function onAssistant(s, o) {
  const m = o.message || {};
  const t = stamp(o.timestamp);
  seen(s, t);
  const id = m.id || o.requestId || o.uuid;
  if (!id) return;
  let rec = s.msgs.get(id);
  if (!rec) { rec = { m: '', u: null, tools: [], side: !!o.isSidechain }; s.msgs.set(id, rec); }
  if (m.model && m.model !== '<synthetic>') rec.m = m.model;
  if (m.usage) rec.u = usageOf(m.usage);
  for (const b of Array.isArray(m.content) ? m.content : []) if (b && b.type === 'tool_use') rec.tools.push(toolName(b));
  if (!o.isSidechain && t) s.events.push({ t, k: 'a' });
}

function onUser(s, o) {
  const t = stamp(o.timestamp);
  seen(s, t);
  if (!s.cwd && o.cwd) s.cwd = o.cwd;
  if (!s.version && o.version) s.version = String(o.version);
  if (!s.entry && o.entrypoint) s.entry = String(o.entrypoint);
  const r = o.toolUseResult;
  const c = o.message?.content;
  if (r || (Array.isArray(c) && c.some(b => b?.type === 'tool_result'))) {
    if (t && !o.isSidechain) s.events.push({ t, k: 'a' });
    if (r && typeof r === 'object' && !o.isSidechain) patchLines(s.lines, r);
    return;
  }
  if (!t) return;
  const k = classifyClaude(o);
  const u = o.uuid || `${t}`;
  if (k.kind === 'command') bump(s.commands, k.name);
  if (k.kind === 'human' || (k.kind === 'command' && k.prompt)) {
    s.prompts.push({ u, t, n: chars(k.text), x: clip(k.text), m: o.permissionMode || '', img: k.images || 0 });
    s.events.push({ t, k: 's', u });
  } else if (k.kind === 'auto' || k.kind === 'command') {
    s.events.push({ t, k: 's', u });
  } else if (k.kind === 'interrupt') {
    s.intr.push(u);
  }
}

function onSystem(s, o) {
  const t = stamp(o.timestamp);
  seen(s, t);
  if (o.subtype === 'compact_boundary') s.compacts.push(o.uuid || `${t}`);
  if (t && !o.isSidechain && (o.subtype === 'compact_boundary' || o.subtype === 'api_error')) s.events.push({ t, k: 'a' });
}

function onRecord(s, o) {
  switch (o.type) {
    case 'cost-state': s.cost = o; break;
    case 'ai-title': if (!s.custom && o.aiTitle) s.title = String(o.aiTitle); break;
    case 'custom-title': if (o.customTitle) { s.title = String(o.customTitle); s.custom = true; } break;
    case 'summary': if (!s.title && o.summary) s.title = String(o.summary); break;
    case 'assistant': onAssistant(s, o); break;
    case 'user': onUser(s, o); break;
    case 'system': onSystem(s, o); break;
    default: break;
  }
}

function summaryOf(cost) {
  if (!cost) return null;
  const tok = [0, 0, 0, 0];
  for (const v of Object.values(cost.modelUsage || {})) {
    tok[0] += v.inputTokens || 0;
    tok[1] += v.outputTokens || 0;
    tok[2] += v.cacheReadInputTokens || 0;
    tok[3] += v.cacheCreationInputTokens || 0;
  }
  return {
    usd: Number(cost.totalCostUSD) || 0,
    apiMs: cost.totalAPIDuration || 0,
    toolMs: cost.totalToolDuration || 0,
    add: cost.totalLinesAdded || 0,
    del: cost.totalLinesRemoved || 0,
    tok: tok.some(Boolean) ? tok : null,
    unknown: !!cost.hasUnknownModelCost,
  };
}

export async function parseClaude(file, meta = {}) {
  const s = blank();
  for await (const line of readLines(file)) {
    if (!wanted(line)) continue;
    const o = parseJson(line);
    if (o) onRecord(s, o);
  }
  const msgs = [], side = [];
  for (const [id, r] of s.msgs) {
    if (r.side || meta.sub) side.push([id, r.m, r.u]);
    else msgs.push([id, r.m, r.u, r.tools]);
  }
  if (meta.sub) return { tool: TOOL, sub: true, parent: meta.parent || null, id: path.basename(file, '.jsonl'), start: s.first, end: s.last, side };
  return {
    tool: TOOL, sub: false, id: path.basename(file, '.jsonl'),
    project: projectName(s.cwd), version: s.version, entry: s.entry,
    start: s.first, end: s.last,
    prompts: s.prompts, turns: turnsOf(s.events), intr: s.intr, compacts: s.compacts,
    commands: s.commands, msgs, side, summary: summaryOf(s.cost), lines: s.lines, title: clip(s.title, 80),
  };
}
