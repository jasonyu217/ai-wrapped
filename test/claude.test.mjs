import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { classifyClaude } from '../skills/ai-wrapped/scripts/lib/prompt.mjs';
import { parseClaude, claudeFiles, wanted } from '../skills/ai-wrapped/scripts/claude.mjs';
import { turnsOf, GAP_CAP_MS } from '../skills/ai-wrapped/scripts/lib/turns.mjs';
import { T0, min, tmpDir, writeJsonl, cc, usage } from './fake.mjs';
import { sessionOne } from './sessions.mjs';

const kind = (content, extra = {}) => classifyClaude({ type: 'user', message: { role: 'user', content }, ...extra }).kind;

test('only text a person typed counts as a prompt', () => {
  assert.equal(kind('fix the login bug'), 'human');
  assert.equal(kind([{ type: 'text', text: 'look at this' }, { type: 'image', source: {} }]), 'human');
  assert.equal(kind([{ type: 'image', source: {} }]), 'human');
  assert.equal(kind('<system-reminder>context</system-reminder>\nship it'), 'human');
  assert.equal(kind('<system-reminder>only context</system-reminder>'), 'ignore');
  assert.equal(kind('<task-notification>done</task-notification>'), 'auto');
  assert.equal(kind('hello', { turnOrigin: 'scheduled' }), 'auto');
  assert.equal(kind('hello', { turnOrigin: 'peer' }), 'auto');
  assert.equal(kind('hello', { promptSource: 'system' }), 'auto');
  assert.equal(kind('hello', { turnOrigin: 'human', promptSource: 'sdk' }), 'human');
  assert.equal(kind('[Orca: your other chats are busy]'), 'auto');
  assert.equal(kind('[Request interrupted by user for tool use]'), 'interrupt');
  assert.equal(kind('This session is being continued from a previous conversation that ran out'), 'ignore');
  assert.equal(kind('caveat', { isMeta: true }), 'ignore');
  assert.equal(kind('summary', { isCompactSummary: true }), 'ignore');
  assert.equal(kind('<local-command-stdout>Set model</local-command-stdout>'), 'auto');
  assert.equal(kind('<bash-input>ls</bash-input>'), 'human');
});

test('slash commands: local ones are not prompts, skill ones are', () => {
  const local = classifyClaude({ message: { content: '<command-name>/model</command-name><command-args>opus</command-args>' } });
  assert.deepEqual([local.kind, local.name, local.prompt], ['command', 'model', false]);
  const skill = classifyClaude({ message: { content: '<command-message>review</command-message>\n<command-name>/review</command-name><command-args>PR 12</command-args>' } });
  assert.deepEqual([skill.kind, skill.name, skill.prompt, skill.text], ['command', 'review', true, '/review PR 12']);
});

test('turn time caps long gaps', () => {
  const ev = [{ t: 0, k: 's', u: 'a' }, { t: min(2), k: 'a' }, { t: min(62), k: 'a' }, { t: min(70), k: 's', u: 'b' }, { t: min(71), k: 'a' }];
  const turns = turnsOf(ev);
  assert.deepEqual(turns.map(x => x.u), ['a', 'b']);
  assert.equal(turns[0].ms, min(2) + GAP_CAP_MS);
  assert.equal(turns[1].ms, min(1));
});

test('cheap line filter keeps records we need', () => {
  assert.equal(wanted('{"type":"api-request-blob","x":1}'), false);
  assert.equal(wanted('{"type":"cost-state","x":1}'), true);
  assert.equal(wanted('{"parentUuid":null,"isSidechain":false,"attachment":{"a":1},"type":"attachment"}'), false);
  assert.equal(wanted('{"parentUuid":null,"isSidechain":false,"type":"user"}'), true);
});


test('parses one Claude Code session', async () => {
  const dir = tmpDir('cc');
  const file = sessionOne(dir);
  const s = await parseClaude(file);
  assert.equal(s.id, 's1');
  assert.equal(s.project, 'demo-app');
  assert.equal(s.title, 'Fix the login bug');
  assert.deepEqual(s.prompts.map(p => p.u), ['u1', 'u5']);
  assert.deepEqual(s.prompts.map(p => p.m), ['plan', 'bypassPermissions']);
  assert.deepEqual(s.intr, ['u3']);
  assert.deepEqual(s.compacts, ['c1']);
  assert.deepEqual(s.commands, { model: 1 });
  assert.equal(s.msgs.length, 4);
  const m1 = s.msgs.find(r => r[0] === 'm1');
  assert.deepEqual(m1[2].slice(0, 2), [10, 50], 'the last line of a message carries its final usage');
  assert.deepEqual(m1[3], ['Bash']);
  assert.deepEqual(s.msgs.find(r => r[0] === 'm2')[3], ['mcp:github', 'skill:review']);
  assert.equal(s.summary.usd, 1.5);
  assert.deepEqual(s.summary.tok, [100, 200, 1000, 300]);
  assert.equal(s.turns.length, 3, 'typed prompt, notification and the last prompt each start a turn');
  assert.equal(s.turns[0].ms, min(4));
});

test('finds main and subagent files', () => {
  const dir = tmpDir('ccf');
  sessionOne(dir);
  writeJsonl(path.join(dir, 'projects', '-work-demo-app', 's1', 'subagents', 'agent-x.jsonl'), [cc.assistant('s1', 'z', T0, 'mz', [], usage(1, 1))]);
  const files = claudeFiles(path.join(dir, 'projects'));
  assert.deepEqual(files.map(f => [path.basename(f.file), f.sub, f.parent]), [['s1.jsonl', false, null], ['agent-x.jsonl', true, 's1']]);
});
