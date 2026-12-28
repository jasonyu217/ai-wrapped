import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { parseCodex, codexFiles } from '../skills/ai-wrapped/scripts/codex.mjs';
import { classifyCodex } from '../skills/ai-wrapped/scripts/lib/prompt.mjs';
import { T0, min, tmpDir, writeJsonl, cx } from './fake.mjs';
import { codexNew, codexOld } from './sessions.mjs';


test('codex: messages from the app or a helper are not prompts', () => {
  assert.equal(classifyCodex('<heartbeat>x</heartbeat>').kind, 'auto');
  assert.equal(classifyCodex('# AGENTS.md instructions').kind, 'ignore');
  assert.equal(classifyCodex('<environment_context>x</environment_context>').kind, 'ignore');
  assert.equal(classifyCodex('fix it', { helper: true }).kind, 'auto');
  assert.deepEqual(classifyCodex('<send_user_message_question_reply>ok</send_user_message_question_reply>'), { kind: 'human', text: 'ok' });
  assert.equal(classifyCodex('<b>bold</b> please', { client: true }).kind, 'human');
});

test('codex: newer format with items and task durations', async () => {
  const s = await parseCodex(codexNew(tmpDir('cx')));
  assert.equal(s.helper, false);
  assert.deepEqual(s.prompts.map(p => p.x), ['add a dark mode toggle', 'yes, go']);
  assert.equal(s.prompts[0].m, 'bypassPermissions');
  assert.deepEqual(s.turns.map(t => t.ms), [min(5), min(1), min(1)]);
  assert.deepEqual(s.intr, ['turn3']);
  assert.equal(s.compacts, 1);
  assert.deepEqual(s.tools, { Shell: 1, Edit: 1, MCP: 1 });
  assert.deepEqual(s.mcp, { figma: 1 });
  assert.equal(s.subagents, 1);
  assert.deepEqual(s.lines, { add: 5, del: 1 });
  assert.deepEqual(s.summary.tok, [1000, 150, 2000, 0], 'last cumulative total, cached input split out');
});

test('codex: older format with user_message events and no task times', async () => {
  const s = await parseCodex(codexOld(tmpDir('cxo')));
  assert.deepEqual(s.prompts.map(p => p.x), ['write tests for the parser']);
  assert.equal(s.prompts[0].m, 'default');
  assert.equal(s.turns.length, 1);
  assert.equal(s.turns[0].ms, min(3));
  assert.deepEqual(s.tools, { Shell: 1 });
});

test('codex: a turn that sat idle for days counts only its active minutes', async () => {
  const dir = tmpDir('cxi');
  const file = writeJsonl(path.join(dir, 'sessions', '2026', '03', '10', 'rollout-x-idle.jsonl'), [
    cx.meta('idle', T0),
    cx.event(T0, { type: 'task_started', turn_id: 'long' }),
    cx.item(T0, { type: 'UserMessage', id: 'u', client_id: 'c', content: [{ type: 'text', text: 'watch the deploy' }] }),
    cx.resp(T0 + min(2), { type: 'function_call', name: 'sleep', arguments: '{}' }),
    cx.event(T0 + min(60 * 72), { type: 'turn_aborted', turn_id: 'long', reason: 'interrupted', duration_ms: min(60 * 72) }),
  ]);
  const s = await parseCodex(file);
  assert.deepEqual(s.turns.map(t => t.ms), [min(2) + min(15)]);
});

test('codex: helper threads add tokens but no prompts or time', async () => {
  const dir = tmpDir('cxh');
  const file = writeJsonl(path.join(dir, 'sessions', '2026', '03', '10', 'rollout-x-helper.jsonl'), [
    cx.meta('h1', T0, { parent_thread_id: 'c-new', thread_source: 'subagent', source: { subagent: {} } }),
    cx.item(T0, { type: 'UserMessage', id: 'x', client_id: 'c', content: [{ type: 'text', text: 'do the sub task' }] }),
    cx.event(T0 + min(2), { type: 'task_complete', turn_id: 't', duration_ms: min(2) }),
    cx.event(T0 + min(2), { type: 'token_count', info: { total_token_usage: { input_tokens: 10, cached_input_tokens: 0, output_tokens: 5, total_tokens: 15 } } }),
  ]);
  const s = await parseCodex(file);
  assert.equal(s.helper, true);
  assert.equal(s.prompts.length, 0);
  assert.equal(s.turns.length, 0);
  assert.deepEqual(s.summary.tok, [10, 5, 0, 0]);
  assert.equal(codexFiles(path.join(dir, 'sessions')).length, 1);
});
