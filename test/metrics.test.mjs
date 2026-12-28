import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { parseClaude } from '../skills/ai-wrapped/scripts/claude.mjs';
import { parseCodex } from '../skills/ai-wrapped/scripts/codex.mjs';
import { aggregate, prettyModel } from '../skills/ai-wrapped/scripts/metrics.mjs';
import { redact, catchphrases, manners } from '../skills/ai-wrapped/scripts/phrases.mjs';
import { longestRun, dayList, defaultYear } from '../skills/ai-wrapped/scripts/lib/days.mjs';
import { costOf } from '../skills/ai-wrapped/scripts/lib/price.mjs';
import { T0, min, tmpDir, writeJsonl, cc, usage } from './fake.mjs';
import { sessionOne, codexNew, codexOld } from './sessions.mjs';

const YEAR = { year: 2026, from: new Date(2026, 0, 1).getTime(), to: new Date(2026, 11, 31, 23, 59).getTime() };

// A fork of s1: it copies u1 and m1 from s1, then adds one new prompt. No cost summary.
function forked(dir) {
  const sid = 's2';
  return writeJsonl(path.join(dir, 'projects', '-work-demo-app', `${sid}.jsonl`), [
    cc.human(sid, 'u1', T0, 'fix the login bug'),
    cc.assistant(sid, 'a1', T0 + min(1), 'm1', [{ type: 'tool_use', id: 't1', name: 'Bash', input: {} }], usage(10, 50)),
    cc.human(sid, 'u9', T0 + 86400e3, 'thanks, now add tests please', { permissionMode: 'acceptEdits' }),
    cc.assistant(sid, 'a9', T0 + 86400e3 + min(2), 'm9', [{ type: 'tool_use', id: 't9', name: 'Edit', input: {} }], usage(1000, 1000, 0, 0), 'claude-sonnet-5-6'),
  ]);
}

async function everything() {
  const dir = tmpDir('agg');
  const subFile = writeJsonl(path.join(dir, 'projects', '-work-demo-app', 's2', 'subagents', 'agent-a.jsonl'), [cc.assistant('s2', 'z', T0, 'mz', [], usage(5, 5), 'mystery-model')]);
  const list = [
    await parseClaude(sessionOne(dir)),
    await parseClaude(forked(dir)),
    await parseClaude(subFile, { sub: true, parent: 's2' }),
    await parseCodex(codexNew(dir)),
    await parseCodex(codexOld(dir)),
  ];
  return aggregate(list, YEAR);
}

test('copied records in a forked session count once', async () => {
  const r = await everything();
  const claude = r.tools.find(t => t.id === 'claude');
  assert.equal(claude.prompts, 3, 'u1 and u5 from s1, u9 from s2');
  assert.equal(r.total.prompts, 6);
  assert.deepEqual(r.tools.map(t => t.id).sort(), ['claude', 'codex']);
  assert.equal(r.tools.reduce((a, t) => a + t.share, 0), 100);
});

test('tokens: summary when present, unique messages otherwise', async () => {
  const r = await everything();
  // s1 summary [100,200,1000,300] + s2 own m9 [1000,1000] + subagent [5,5] + codex [1000,150,2000,0]
  assert.equal(r.total.tokens.in, 100 + 1000 + 5 + 1000);
  assert.equal(r.total.tokens.out, 200 + 1000 + 5 + 150);
  assert.equal(r.total.tokens.cacheRead, 1000 + 2000);
  assert.equal(r.total.usd, Math.round((1.5 + costOf('claude-sonnet-5-6', [1000, 1000, 0, 0, 0])) * 100) / 100);
  assert.equal(r.total.usdAtLeast, true, 'the subagent used a model without a known price');
});

test('time, rhythm and work style', async () => {
  const r = await everything();
  assert.equal(r.total.hours, Math.round(((min(4) + min(1) + min(2) + min(2) + min(5) + min(1) + min(1) + min(3)) / 36e5) * 10) / 10);
  assert.equal(r.rhythm.activeDays, 3);
  assert.equal(r.rhythm.streak.days, 2);
  assert.equal(r.rhythm.heat.length, 365);
  assert.equal(r.rhythm.heat.reduce((a, b) => a + b, 0), r.total.prompts);
  assert.equal(r.rhythm.busiest.date, '2026-03-10');
  assert.equal(r.rhythm.latest, null);
  assert.equal(r.style.interrupts, 2);
  assert.equal(r.style.subagents, 2);
  assert.ok(r.style.modes.auto > 0 && r.style.modes.plan > 0);
  assert.deepEqual(r.style.tools.map(t => t.name).slice(0, 2).sort(), ['Edit', 'Shell']);
  assert.equal(r.work.projects, 1);
  assert.equal(r.private.projects[0].name, 'demo-app');
  assert.deepEqual(r.private.mcp.map(m => m.name).sort(), ['figma', 'github']);
  assert.deepEqual(r.total.lines.from, ['claude', 'codex']);
  assert.ok(r.style.models.some(m => m.name === 'Opus 5.5'));
  assert.equal(r.manners.thanks, 1);
  assert.equal(r.manners.stillBroken, 1);
  assert.equal(r.range.since, '2026-02-01');
});

test('model names read nicely', () => {
  assert.equal(prettyModel('claude-opus-5-5'), 'Opus 5.5');
  assert.equal(prettyModel('claude-fable-5-2'), 'Fable 5.2');
  assert.equal(prettyModel('claude-sonnet-4-5-20250929'), 'Sonnet 4.5');
  assert.equal(prettyModel('claude-3-5-haiku-20241022'), 'Haiku 3.5');
  assert.equal(prettyModel('gpt-6-sol'), 'gpt-6-sol');
});

test('redaction removes keys, paths, links and emails', () => {
  const out = redact('use sk-ant-api03-abcdefghijklmnopqrstuv in /Users/me/app/.env, mail me@x.com, see https://a.b/c and ghp_abcdefghijklmnopqrstuvwxyz123');
  assert.ok(!/sk-ant|\/Users|me@x|https|ghp_/.test(out), out);
});

test('sample filter skips codes, credentials and pasted blobs', async () => {
  const { unsafeSample } = await import('../skills/ai-wrapped/scripts/phrases.mjs');
  assert.equal(unsafeSample('88PSAR52 这个是配对码'), true);
  assert.equal(unsafeSample('APIFY_TOKEN= 这个怎么获取'), true);
  assert.equal(unsafeSample('<pasted_content id="x"> log'), true);
  assert.equal(unsafeSample('打开 t.me/somebot 看看'), true);
  assert.equal(unsafeSample('[{"questionItemId":1}]'), true);
  assert.equal(unsafeSample('帮我把首页改得大气一些'), false);
});

test('catchphrases need three repeats and skip anything sensitive', () => {
  const texts = ['继续', '继续。', '继续', 'go on', 'go on', 'ok', 'ok', 'ok', 'ok', 'https://x.y', 'https://x.y', 'https://x.y', '123', '123', '123'];
  assert.deepEqual(catchphrases(texts), [{ text: 'ok', n: 4 }, { text: '继续', n: 3 }]);
  assert.deepEqual(manners(['谢谢', 'thank you', '卧槽 又报错了', 'please fix', '继续']), { thanks: 2, please: 1, swears: 1, stillBroken: 1, goOn: 1, ok: 0 });
});

test('calendar helpers', () => {
  assert.deepEqual(longestRun(['2026-01-01', '2026-01-02', '2026-01-04', '2026-01-05', '2026-01-06']), { days: 3, from: '2026-01-04', to: '2026-01-06' });
  assert.equal(dayList('2026-02-27', '2026-03-02').length, 4);
  assert.equal(defaultYear(new Date(2027, 0, 5)), 2026);
  assert.equal(defaultYear(new Date(2026, 11, 28)), 2026);
});
