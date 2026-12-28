// The extra places history comes from: the Codex app database, the Claude
// desktop app, Claude Code's input history and ~/.claude.json. All synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readCodexDb, codexImports, IMPORT_SETTLE_MS } from '../skills/ai-wrapped/scripts/codexdb.mjs';
import { coworkRoots, codeTabSessions, thinSession } from '../skills/ai-wrapped/scripts/desktop.mjs';
import { historySessions } from '../skills/ai-wrapped/scripts/history.mjs';
import { claudeAccount, planOf, planFor, nameHits, nameCandidates } from '../skills/ai-wrapped/scripts/identity.mjs';
import { collect } from '../skills/ai-wrapped/scripts/collect.mjs';
import { aggregate, peakOf } from '../skills/ai-wrapped/scripts/metrics.mjs';
import { manners, catchphrases } from '../skills/ai-wrapped/scripts/phrases.mjs';
import { classifyCodex } from '../skills/ai-wrapped/scripts/lib/prompt.mjs';
import { projectName } from '../skills/ai-wrapped/scripts/lib/io.mjs';
import { finish, uidOf, decode } from '../skills/ai-wrapped/scripts/finish.mjs';
import { validateCopy } from '../skills/ai-wrapped/scripts/lib/copy.mjs';
import { T0, min, tmpDir, writeJsonl, cc, usage } from './fake.mjs';
import { sessionOne } from './sessions.mjs';

let Db = null;
try { process.removeAllListeners('warning'); Db = (await import('node:sqlite')).DatabaseSync; } catch { /* this Node has no SQLite */ }
const sec = t => Math.floor(t / 1000);
const YEAR = { year: 2026, from: new Date(2026, 0, 1).getTime(), to: new Date(2026, 11, 31, 23, 59).getTime() };

// A tiny copy of the Codex app's two databases.
function codexDb(base) {
  fs.mkdirSync(base, { recursive: true });
  const st = new Db(path.join(base, 'state_5.sqlite'));
  st.exec(`create table threads (id text primary key, rollout_path text, created_at integer, updated_at integer, source text, thread_source text,
    cwd text, title text, tokens_used integer, model text, approval_mode text, archived integer, cli_version text)`);
  const t = st.prepare('insert into threads values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)');
  t.run('main', '/gone.jsonl', sec(T0), sec(T0 + min(60)), 'vscode', 'user', '/work/shop/.claude/worktrees/brave-fox-1a2b3c', 'Shop checkout', 5000, 'gpt-6-sol', 'never', '1.0');
  t.run('help', '/gone2.jsonl', sec(T0), sec(T0), '{"subagent":{"other":"guardian"}}', 'guardian_review', '/work/shop', '', 700, null, 'never', '1.0');
  t.run('imp', '/gone3.jsonl', sec(T0 - 864e5), sec(T0 + min(30)), 'vscode', 'user', '/work/old', 'imported', 900, null, 'on-request', '1.0');
  st.close();
  const h = new Db(path.join(base, 'thread_history_1.sqlite'));
  h.exec(`create table thread_items (thread_id text, turn_id text, item_id text, rollout_ordinal integer, created_at_ms integer, completed_at_ms integer, item_type text, item_json text);
    create table thread_turns (thread_id text, turn_id text, started_at integer, completed_at integer, duration_ms integer, status text)`);
  const it = h.prepare('insert into thread_items values (?, ?, ?, 0, ?, ?, ?, ?)');
  const msg = text => JSON.stringify({ type: 'userMessage', content: [{ type: 'text', text }] });
  it.run('main', 'a', 'u1', T0, null, 'userMessage', msg('make the checkout page'));
  it.run('main', 'a', 'c1', T0 + min(1), T0 + min(2), 'commandExecution', '{"type":"commandExecution"}');
  it.run('main', 'a', 'f1', T0 + min(3), T0 + min(3), 'fileChange', JSON.stringify({ changes: [{ kind: { type: 'update' }, diff: '@@ -1 +1 @@\n-a\n+b\n+c' }, { kind: { type: 'add' }, diff: 'x\ny' }] }));
  it.run('main', 'a', 'm1', T0 + min(4), T0 + min(4), 'mcpToolCall', '{"server":"figma"}');
  it.run('main', 'b', 'u2', T0 + min(20), null, 'userMessage', msg('<heartbeat>tick</heartbeat>'));
  it.run('main', 'c', 'u3', T0 + min(30), null, 'userMessage', msg('──── From: agent-7 ────\nplease review'));
  it.run('main', 'd', 'u4', T0 + min(40), null, 'userMessage', msg('继续'));
  it.run('main', 'd', 'k1', T0 + min(41), T0 + min(41), 'contextCompaction', '{}');
  it.run('help', 'z', 'hz', T0, null, 'userMessage', msg('review this diff'));
  it.run('imp', 'r', 'old', T0, null, 'userMessage', msg('an old Claude prompt replayed at import time'));
  it.run('imp', 's', 'new', T0 + min(20), null, 'userMessage', msg('now continue it in Codex'));
  it.run('imp', 's', 'x1', T0 + min(21), T0 + min(22), 'commandExecution', '{}');
  const tu = h.prepare('insert into thread_turns values (?, ?, ?, ?, ?, ?)');
  tu.run('main', 'a', sec(T0), sec(T0 + min(5)), min(5), 'completed');
  tu.run('main', 'd', sec(T0 + min(40)), sec(T0 + min(42)), min(2), 'interrupted');
  tu.run('imp', 'r', sec(T0), sec(T0 + min(1)), min(1), 'completed');
  tu.run('imp', 's', sec(T0 + min(20)), sec(T0 + min(23)), min(3), 'completed');
  h.close();
  fs.writeFileSync(path.join(base, 'external_agent_session_imports.json'), JSON.stringify({ records: [{ imported_thread_id: 'imp', imported_at: sec(T0), source_path: '/x/old.jsonl' }] }));
}

test('Codex app database: prompts, tools, time, tokens, helpers and imports', { skip: !Db && 'node:sqlite is not available' }, async () => {
  const base = path.join(tmpDir('cxdb'), '.codex');
  codexDb(base);
  assert.equal(codexImports(base).get('imp'), T0 - (T0 % 1000) + IMPORT_SETTLE_MS);
  const { summaries, first } = await readCodexDb(base);
  const by = Object.fromEntries(summaries.map(s => [s.id, s]));
  const m = by.main;
  assert.deepEqual(m.prompts.map(p => p.x), ['make the checkout page', '继续'], 'heartbeats and relayed agent messages are not typed');
  assert.equal(m.prompts[0].m, 'bypassPermissions');
  assert.equal(m.project, 'shop', 'a worktree counts as its repository');
  assert.deepEqual(m.tools, { Shell: 1, Edit: 1, MCP: 1 });
  assert.deepEqual(m.mcp, { figma: 1 });
  assert.deepEqual(m.lines, { add: 4, del: 1 });
  assert.equal(m.compacts, 1);
  assert.equal(m.intr.length, 1);
  assert.deepEqual(m.summary.tok, [5000, 0, 0, 0]);
  assert.equal(m.turns.reduce((a, x) => a + x.ms, 0), min(5) + min(2), 'time follows activity up to the end of each turn');
  assert.equal(by.help.helper, true);
  assert.equal(by.help.prompts.length, 0);
  assert.deepEqual(by.help.summary.tok, [700, 0, 0, 0]);
  assert.deepEqual(by.imp.prompts.map(p => p.x), ['now continue it in Codex'], 'the replayed part of an imported chat is dropped');
  assert.ok(by.imp.start >= T0 + min(5));
  assert.equal(first, sec(T0) * 1000, 'imports and helpers do not move the first-use date');
});

test('Claude desktop: Cowork transcripts and Code-tab records', () => {
  const base = tmpDir('desk');
  const proj = path.join(base, 'local-agent-mode-sessions', 'org', 'user', 'local_1', '.claude', 'projects', '-sessions-x');
  writeJsonl(path.join(proj, 'cw1.jsonl'), [cc.human('cw1', 'u1', T0, 'hello')]);
  assert.deepEqual(coworkRoots(base), [path.dirname(proj)]);
  const tab = path.join(base, 'claude-code-sessions', 'org', 'user');
  fs.mkdirSync(tab, { recursive: true });
  fs.writeFileSync(path.join(tab, 'local_a.json'), JSON.stringify({ cliSessionId: 'gone-1', createdAt: T0, lastActivityAt: T0 + min(90), completedTurns: 3, cwd: '/work/shop', title: 'Shop' }));
  fs.writeFileSync(path.join(tab, 'local_b.json'), '{broken');
  const recs = codeTabSessions(base);
  assert.equal(recs.length, 1);
  const thin = thinSession(recs[0]);
  assert.equal(thin.prompts.length, 3);
  assert.ok(thin.prompts.every(p => p.thin && p.t === T0));
  const st = aggregate([thin], YEAR);
  assert.equal(st.total.prompts, 3);
  assert.equal(st.rhythm.activeDays, 1);
  assert.equal(st.rhythm.hours.reduce((a, b) => a + b, 0), 0, 'thin prompts stay out of the hour chart');
  assert.equal(st.work.battle, null, 'thin chats are never the "longest" or "most back-and-forth" one');
  assert.equal(st.style.medianLen, 0);
});

test('input history fills in only chats whose transcript is gone', () => {
  const dir = tmpDir('hist');
  const file = path.join(dir, 'history.jsonl');
  const line = (display, t, sessionId, project = '/work/shop') => JSON.stringify({ display, pastedContents: {}, timestamp: t, project, sessionId });
  fs.writeFileSync(file, [
    line('fix the cart', T0, 'old'), line('/model', T0 + 1000, 'old'), line('/review now', T0 + 2000, 'old'),
    line('still here', T0, 'kept'), line('counted elsewhere', T0 + min(50), 'other'), line('', T0, 'old'),
  ].join('\n'));
  const out = historySessions([file], new Set(['kept']), new Set([Math.round((T0 + min(50)) / 1000) + 2]));
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].prompts.map(p => p.x), ['fix the cart', '/review now'], 'app-only commands and known chats are skipped');
  assert.equal(out[0].project, 'shop');
  assert.equal(out[0].summary, null);
});

test('~/.claude.json: only five fields, the plan and its payback', () => {
  const home = tmpDir('acct');
  fs.writeFileSync(path.join(home, '.claude.json'), JSON.stringify({
    claudeCodeFirstTokenDate: '2026-03-24T02:55:24Z', firstStartTime: '2026-04-04T13:04:53Z', mcpServers: { x: { env: { KEY: 'secret' } } },
    oauthAccount: { displayName: 'Jason', emailAddress: 'a@b.c', organizationType: 'claude_max', organizationRateLimitTier: 'default_claude_max_5x' },
  }));
  const acct = claudeAccount({}, home);
  assert.deepEqual(Object.keys(acct).sort(), ['displayName', 'firstStart', 'firstToken', 'orgType', 'tier']);
  assert.ok(!JSON.stringify(acct).includes('secret') && !JSON.stringify(acct).includes('a@b.c'));
  assert.deepEqual(planOf(acct), { name: 'Max 5x', usdMonth: 100 });
  assert.equal(planOf({ ...acct, tier: 'default_claude_max_20x' }).usdMonth, 200);
  assert.equal(planOf({ ...acct, orgType: 'claude_pro', tier: '' }).name, 'Pro');
  assert.equal(planOf({ ...acct, orgType: 'claude_team' }), null);
  const plan = planFor(planOf(acct), { joined: '2026-03-24', year: 2026, toKey: '2026-12-28', usd: 5838.21 });
  assert.deepEqual(plan, { tool: 'claude', name: 'Max 5x', usdMonth: 100, months: 9.2, multiple: 6.3 });
  assert.equal(planFor(planOf(acct), { joined: '2026-12-20', year: 2026, toKey: '2026-12-28', usd: 50 }).months, 1, 'at least one month');
  assert.equal(planFor(planOf(acct), { joined: '2026-03-24', year: 2026, toKey: '2026-12-28', usd: null }), null);
});

test('names people ask AI to call them', () => {
  const hits = nameHits('以后叫我鱼总。call me Sam please. 你叫我看一下这个');
  assert.deepEqual([...hits.keys()], ['鱼总', 'Sam']);
  const home = tmpDir('names');
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'CLAUDE.md'), '- 称呼我为老王\n');
  const list = nameCandidates({ acct: { displayName: 'Jason' }, prompts: [{ x: '叫我小李' }, { x: '叫我鱼总' }, { x: '叫我鱼总！' }], env: {}, home });
  assert.deepEqual(list.map(n => n.name), ['Jason', '鱼总', '老王'], 'one-off mentions in prompts are left out');
});

test('peak parallel AI turns, priciest session and projects by tokens', async () => {
  assert.deepEqual(peakOf([{ turns: [{ t: 0, ms: 100 }] }, { turns: [{ t: 50, ms: 100 }, { t: 400, ms: 10 }] }, { turns: [{ t: 60, ms: 10 }] }]), { n: 3, date: new Date(60).toLocaleDateString('sv') });
  assert.equal(peakOf([{ turns: [{ t: 0, ms: 10 }, { t: 10, ms: 10 }] }]), null, 'back to back is not at the same time');
  const dir = tmpDir('rank');
  const big = writeJsonl(path.join(dir, 'projects', '-work-big', 'b.jsonl'), [
    { ...cc.human('b', 'bu', T0, 'build it'), cwd: '/work/big' },
    { ...cc.assistant('b', 'ba', T0 + min(2), 'bm', [], usage(100000, 2000)), cwd: '/work/big' },
  ]);
  const { parseClaude } = await import('../skills/ai-wrapped/scripts/claude.mjs');
  const st = aggregate([await parseClaude(sessionOne(dir)), await parseClaude(big)], YEAR);
  assert.deepEqual(st.private.projects.map(p => p.name), ['big', 'demo-app']);
  assert.equal(st.private.projects[0].tokens, 102000);
  assert.ok('hours' in st.private.projects[0]);
  assert.equal(st.work.priciest.usd, Math.max(1.5, Math.round(((100000 * 5 + 2000 * 25) / 1e6) * 100) / 100), 'the dearest single session');
  assert.equal(st.total.personMonths, Math.round((st.total.hours / 176) * 10) / 10);
});

test('approvals, relayed messages and paste placeholders', () => {
  assert.equal(manners(['可以', '好的！', '就这么改', 'LGTM', '可以帮我看看吗', 'ok']).ok, 5);
  assert.equal(classifyCodex('──── From: s-1 ────\nhi').kind, 'auto');
  assert.deepEqual(catchphrases(['[Image #1]', '[Image #1]', '[Image #1]', '继续', '继续', '继续'], { top: 10 }).map(p => p.text), ['继续']);
  const three = xs => xs.flatMap(x => [x, x, x]);
  assert.deepEqual(catchphrases(three(['就这么改', 'try again', '帮我把刚才的下载app的功能提交上线', 'reply with exactly: ok', 'remote-control']), { top: 10 }).map(p => p.text).sort(), ['try again', '就这么改'], 'only short spoken orders');
  assert.equal(projectName('/Users/me/.codex/worktrees/ab12/shop'), 'shop');
  assert.equal(projectName('/Users/me/.config/superpowers/worktrees/shop/redesign'), 'shop');
});

test('the computer id is made once and reused', () => {
  const dir = tmpDir('uid');
  const a = uidOf(dir), b = uidOf(dir);
  assert.match(a, /^[\w-]{12}$/);
  assert.equal(a, b);
  assert.equal(fs.statSync(path.join(dir, 'uid')).mode & 0o777, 0o600);
});

test('collect reads every place, and finish carries the new fields', { skip: !Db && 'node:sqlite is not available' }, async () => {
  const home = tmpDir('all');
  const env = { HOME: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude'), CODEX_HOME: path.join(home, '.codex'), CLAUDE_DESKTOP_DIR: path.join(home, 'desktop') };
  sessionOne(env.CLAUDE_CONFIG_DIR);
  codexDb(env.CODEX_HOME);
  fs.writeFileSync(path.join(env.CLAUDE_CONFIG_DIR, '.claude.json'), JSON.stringify({ claudeCodeFirstTokenDate: new Date(T0 - 864e5 * 30).toISOString(), oauthAccount: { displayName: 'Jason', organizationType: 'claude_max', organizationRateLimitTier: 'default_claude_max_5x' } }));
  fs.writeFileSync(path.join(env.CLAUDE_CONFIG_DIR, 'history.jsonl'), JSON.stringify({ display: 'an old prompt', timestamp: T0 - 864e5 * 20, project: '/work/old', sessionId: 'deleted' }) + '\n');
  writeJsonl(path.join(env.CLAUDE_DESKTOP_DIR, 'local-agent-mode-sessions', 'o', 'u', 'local_1', '.claude', 'projects', '-x', 'cw.jsonl'), [cc.human('cw', 'cu', T0 + min(5), 'cowork hello')]);
  const out = path.join(home, 'out');
  const r = await collect({ year: 2026, lang: 'zh', cache: false, out }, env);
  const s = r.stats;
  assert.deepEqual(s.sources, ['claude-code', 'claude-desktop', 'claude-history', 'codex-app']);
  assert.equal(s.joined.claude, new Date(T0 - 864e5 * 30).toLocaleDateString('sv'));
  assert.equal(s.joined.codex, new Date(T0).toLocaleDateString('sv'));
  assert.equal(s.plan.name, 'Max 5x');
  assert.equal(s.tools.find(t => t.id === 'claude').prompts, 2 + 1 + 1, 's1, the Cowork chat and the input history');
  assert.equal(s.tools.find(t => t.id === 'codex').prompts, 3);
  assert.equal(s.private.names[0].name, 'Jason');
  const brief = fs.readFileSync(path.join(out, 'brief.md'), 'utf8');
  assert.match(brief, /What the person asks AI to call them/);
  assert.match(brief, /not on this computer/);
  assert.doesNotMatch(brief, /demo-app/, 'project names stay out of the brief');
  fs.writeFileSync(path.join(out, 'copy.json'), JSON.stringify({ lang: 'zh', title: '首席放手官', titleWhy: '一句话', name: 'Jason', lines: { cover: '你好', total: '你好', final: '明年见' } }));
  const f = await finish({ out, open: false, base: 'http://localhost:8787', lenient: false });
  assert.equal(f.ok, true, JSON.stringify(f.problems));
  const back = decode(f.url.split('#r=')[1]);
  assert.equal(back.copy.name, 'Jason');
  assert.match(back.uid, /^[\w-]{12}$/);
  assert.deepEqual(back.joined, s.joined);
  assert.deepEqual(back.sources, s.sources);
  assert.equal(back.plan.usdMonth, 100);
  assert.ok(back.opt.projects.every(p => 'tokens' in p));
});

test('the name in copy.json is checked', () => {
  const stats = { year: 2026, private: {} };
  const base = { lang: 'zh', title: '首席放手官', titleWhy: '一句话', lines: { cover: '你好', total: '你好', final: '明年见' } };
  assert.equal(validateCopy({ ...base, name: '鱼总' }, stats).clean.name, '鱼总');
  assert.match(validateCopy({ ...base, name: '一'.repeat(21) }, stats).problems.join(), /name: keep it within 20/);
  assert.match(validateCopy({ ...base, name: '@jason' }, stats).problems.join(), /name: no links/);
  assert.equal(validateCopy(base, stats).clean.name, undefined);
});
