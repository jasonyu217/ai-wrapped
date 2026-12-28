// Builds synthetic transcripts for tests. No real history is ever used.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const T0 = new Date(2026, 2, 10, 9, 0, 0).getTime(); // 10 Mar 2026, 09:00 local
export const min = n => n * 60 * 1000;
export const iso = t => new Date(t).toISOString();

export function tmpDir(name) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `aiw-${name}-`));
}

export function writeJsonl(file, records) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, records.map(r => JSON.stringify(r)).join('\n') + '\n');
  return file;
}

const base = (sid, t, extra = {}) => ({ parentUuid: null, isSidechain: false, timestamp: iso(t), cwd: '/work/demo-app', sessionId: sid, version: '2.1.0', ...extra });

export const cc = {
  human: (sid, u, t, text, extra = {}) => ({ ...base(sid, t), type: 'user', uuid: u, message: { role: 'user', content: text }, permissionMode: 'default', ...extra }),
  assistant: (sid, u, t, id, content, usage, model = 'claude-opus-5-5') => ({ ...base(sid, t), type: 'assistant', uuid: u, message: { id, model, role: 'assistant', content, usage } }),
  toolResult: (sid, u, t, result = { stdout: 'ok' }) => ({ ...base(sid, t), type: 'user', uuid: u, toolUseResult: result, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'x', content: 'ok' }] } }),
  system: (sid, u, t, subtype) => ({ ...base(sid, t), type: 'system', uuid: u, subtype }),
  cost: (sid, o) => ({ type: 'cost-state', sessionId: sid, totalCostUSD: 1.5, totalAPIDuration: min(3), totalToolDuration: min(1), totalLinesAdded: 40, totalLinesRemoved: 4, modelUsage: { 'claude-opus-5-5': { inputTokens: 100, outputTokens: 200, cacheReadInputTokens: 1000, cacheCreationInputTokens: 300, costUSD: 1.5 } }, ...o }),
  title: (sid, text) => ({ type: 'ai-title', aiTitle: text, sessionId: sid }),
  attachment: (sid, t) => ({ parentUuid: null, isSidechain: false, attachment: { type: 'file', content: 'x' }, type: 'attachment', uuid: 'att', timestamp: iso(t), sessionId: sid }),
};

export const usage = (i, o, r = 0, w = 0) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: r, cache_creation_input_tokens: w });

export const cx = {
  meta: (id, t, extra = {}) => ({ timestamp: iso(t), type: 'session_meta', payload: { id, cwd: '/work/demo-app', cli_version: '1.0.0', source: 'vscode', thread_source: 'user', ...extra } }),
  ctx: (t, extra = {}) => ({ timestamp: iso(t), type: 'turn_context', payload: { model: 'gpt-6-sol', approval_policy: 'never', ...extra } }),
  event: (t, payload) => ({ timestamp: iso(t), type: 'event_msg', payload }),
  item: (t, item) => ({ timestamp: iso(t), type: 'event_msg', payload: { type: 'item_completed', item } }),
  resp: (t, payload) => ({ timestamp: iso(t), type: 'response_item', payload }),
};
