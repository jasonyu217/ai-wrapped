// Shared synthetic sessions used by several test files.
import path from 'node:path';
import { T0, min, writeJsonl, cc, cx, usage } from './fake.mjs';

export function sessionOne(dir) {
  const sid = 's1';
  return writeJsonl(path.join(dir, 'projects', '-work-demo-app', `${sid}.jsonl`), [
    cc.title(sid, 'Fix the login bug'),
    cc.attachment(sid, T0),
    cc.human(sid, 'u1', T0, 'fix the login bug', { permissionMode: 'plan' }),
    cc.assistant(sid, 'a1', T0 + min(1), 'm1', [{ type: 'text', text: 'looking' }], usage(10, 5)),
    cc.assistant(sid, 'a2', T0 + min(1), 'm1', [{ type: 'tool_use', id: 't1', name: 'Bash', input: {} }], usage(10, 50)),
    cc.toolResult(sid, 'r1', T0 + min(2)),
    cc.assistant(sid, 'a3', T0 + min(3), 'm2', [{ type: 'tool_use', id: 't2', name: 'mcp__github__search', input: {} }, { type: 'tool_use', id: 't3', name: 'Skill', input: { skill: 'review' } }], usage(1, 7)),
    cc.toolResult(sid, 'r2', T0 + min(4)),
    cc.human(sid, 'u2', T0 + min(10), '<task-notification>bg done</task-notification>', { turnOrigin: 'task_notification' }),
    cc.assistant(sid, 'a4', T0 + min(11), 'm3', [{ type: 'tool_use', id: 't4', name: 'Agent', input: {} }], usage(1, 1)),
    cc.human(sid, 'u3', T0 + min(20), '[Request interrupted by user]'),
    cc.human(sid, 'u4', T0 + min(21), '<command-name>/model</command-name><command-args>fable</command-args>'),
    cc.human(sid, 'u5', T0 + min(22), 'still not working', { permissionMode: 'bypassPermissions' }),
    cc.assistant(sid, 'a5', T0 + min(23), 'm4', [{ type: 'text', text: 'fixed' }], usage(1, 2)),
    cc.system(sid, 'c1', T0 + min(24), 'compact_boundary'),
    cc.human(sid, 'u6', T0 + min(25), 'This session is being continued from a previous conversation', { isCompactSummary: true }),
    cc.cost(sid),
  ]);
}

export function codexNew(dir, id = 'c-new') {
  return writeJsonl(path.join(dir, 'sessions', '2026', '03', '10', `rollout-2026-03-10T09-00-00-${id}.jsonl`), [
    cx.meta(id, T0),
    cx.ctx(T0),
    cx.event(T0, { type: 'task_started', turn_id: 'turn1' }),
    cx.item(T0, { type: 'UserMessage', id: 'um1', client_id: 'c1', content: [{ type: 'text', text: 'add a dark mode toggle' }] }),
    cx.item(T0 + min(1), { type: 'CommandExecution', id: 'e1', command: 'ls' }),
    cx.item(T0 + min(2), { type: 'FileChange', id: 'f1', changes: { 'a.css': { type: 'add', content: 'a\nb\nc' }, 'b.css': { type: 'update', unified_diff: '--- a\n+++ b\n-x\n+y\n+z' } } }),
    cx.item(T0 + min(2), { type: 'McpToolCall', id: 'mc1', server: 'figma', tool: 'get' }),
    cx.resp(T0 + min(2), { type: 'function_call', name: 'spawn_agent', arguments: '{}' }),
    cx.event(T0 + min(3), { type: 'token_count', info: { total_token_usage: { input_tokens: 1000, cached_input_tokens: 600, output_tokens: 50, total_tokens: 1050 } } }),
    cx.event(T0 + min(5), { type: 'task_complete', turn_id: 'turn1', duration_ms: min(5) }),
    cx.event(T0 + min(29), { type: 'task_started', turn_id: 'turn2' }),
    cx.item(T0 + min(30), { type: 'UserMessage', id: 'hb', content: [{ type: 'text', text: '<heartbeat>tick</heartbeat>' }] }),
    cx.event(T0 + min(30), { type: 'task_complete', turn_id: 'turn2', duration_ms: min(1) }),
    cx.event(T0 + min(40), { type: 'task_started', turn_id: 'turn3' }),
    cx.item(T0 + min(40), { type: 'UserMessage', id: 'um2', client_id: 'c2', content: [{ type: 'text', text: '<send_user_message_question_reply>yes, go</send_user_message_question_reply>' }] }),
    cx.event(T0 + min(41), { type: 'turn_aborted', turn_id: 'turn3', reason: 'interrupted', duration_ms: min(1) }),
    { timestamp: new Date(T0 + min(42)).toISOString(), type: 'compacted', payload: { message: '' } },
    cx.event(T0 + min(43), { type: 'token_count', info: { total_token_usage: { input_tokens: 3000, cached_input_tokens: 2000, output_tokens: 150, total_tokens: 3150 } } }),
  ]);
}

export function codexOld(dir) {
  return writeJsonl(path.join(dir, 'sessions', '2026', '02', '01', 'rollout-2026-02-01T10-00-00-old.jsonl'), [
    cx.meta('c-old', T0 - 86400e3 * 37, { source: 'cli', thread_source: undefined }),
    cx.ctx(T0 - 86400e3 * 37, { approval_policy: 'on-request' }),
    cx.resp(T0 - 86400e3 * 37, { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>cwd</environment_context>' }] }),
    cx.event(T0 - 86400e3 * 37, { type: 'user_message', message: 'write tests for the parser' }),
    cx.resp(T0 - 86400e3 * 37, { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'write tests for the parser' }] }),
    cx.resp(T0 - 86400e3 * 37 + min(2), { type: 'function_call', name: 'shell', arguments: '{}' }),
    cx.resp(T0 - 86400e3 * 37 + min(3), { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'done' }] }),
  ]);
}
