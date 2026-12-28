import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { validateCopy, numbersIn, fallbackTitle } from '../skills/ai-wrapped/scripts/lib/copy.mjs';
import { finish, encode, decode, buildReport } from '../skills/ai-wrapped/scripts/finish.mjs';
import { tmpDir } from './fake.mjs';

const stats = {
  year: 2026, tz: 'UTC', range: { from: '2026-01-01', to: '2026-12-28', since: '2026-05-20', days: 223 },
  tools: [{ id: 'claude', name: 'Claude Code', prompts: 1717, share: 92, days: 95, hours: 296.8, since: '2026-05-27' }],
  total: { prompts: 1717, hours: 296.8, workDays: 37.1, tokens: { all: 12640000000, out: 47000000 }, usd: 5583.15 },
  rhythm: { peakHour: 23, latest: { date: '2026-10-13', time: '03:46' }, activeDays: 95 },
  style: { modes: { auto: 96 } }, work: {}, manners: { thanks: 3 },
  private: { projects: [{ name: 'side-project', share: 26 }], phrases: [{ text: '继续', n: 5 }] },
};

const good = {
  lang: 'zh', title: '首席放手官', titleWhy: '96% 的提问都让 AI 自己干',
  lines: { cover: '这一年你和 AI 一起熬了 223 天', total: 'AI 替你上了 37 天班，烧了 126 亿 token', final: '明年少说点废话', moments: '凌晨 3:46 还在改 bug' },
};

test('valid copy passes and keeps every line', () => {
  const r = validateCopy(good, stats);
  assert.deepEqual(r.problems, []);
  assert.equal(r.clean.lines.total, good.lines.total);
  assert.equal('rhythm' in r.clean.lines, false, 'a page without a line is left out, not sent empty');
});

test('made-up numbers, dashes, project names and long lines are caught', () => {
  const bad = { ...good, title: '首席超级无敌宇宙级放手大官人', lines: { ...good.lines, total: 'AI 替你干了 999 小时——太拼了', final: '不是你在写代码，而是代码在写你', work: 'side-project 是你的最爱' } };
  const r = validateCopy(bad, stats);
  const text = r.problems.join('\n');
  assert.match(text, /title: \d+ characters/);
  assert.match(text, /"999"/);
  assert.match(text, /lines.total: remove the dash/);
  assert.match(text, /不是……而是/);
  assert.match(text, /do not quote project names or phrases/);
  assert.equal(r.clean.lines.total, undefined, 'bad lines are dropped in the clean copy');
  assert.equal(r.clean.lines.cover, good.lines.cover);
});

test('links in disguise are caught before the site turns them away', () => {
  for (const bad of ['加我.com 领奖', 'see evil.ru', 'evil\u00AD.com', '@scam_bot', 'hxxp://x']) {
    assert.match(validateCopy({ ...good, lines: { ...good.lines, final: bad } }, stats).problems.join(), /no links/, bad);
  }
  assert.deepEqual(validateCopy({ ...good, lines: { ...good.lines, final: '明年见，Me too' } }, stats).problems, []);
});

test('numbers with units match the brief within rounding', () => {
  assert.deepEqual(numbersIn('12.6B tokens, 1,717 prompts, 4.7万 行, 92%').map(n => n.value), [12.6e9, 1717, 47000, 92]);
  const en = { lang: 'en', title: 'Chief Night Owl', titleWhy: 'Your peak hour was 23:00', lines: { cover: '223 days with AI', total: '12.6B tokens and 297 hours of AI work', final: 'See you in 2027' } };
  assert.deepEqual(validateCopy(en, stats).problems, []);
  assert.match(validateCopy({ ...en, lines: { ...en.lines, total: '13.9B tokens' } }, stats).problems.join(), /13.9B/);
});

test('fallback title follows the data', () => {
  assert.equal(fallbackTitle(stats, 'zh').title, '首席放手官');
  assert.equal(fallbackTitle({ ...stats, style: { modes: { auto: 10 } } }, 'en').title, 'Chief Night Owl');
});

test('finish writes a link whose data decodes back, and stops on bad copy', async () => {
  const dir = tmpDir('fin');
  fs.writeFileSync(path.join(dir, 'stats.json'), JSON.stringify(stats));
  fs.writeFileSync(path.join(dir, 'copy.json'), JSON.stringify({ ...good, lines: { ...good.lines, total: 'AI 干了 999 小时' } }));
  const first = await finish({ out: dir, open: false, base: 'http://localhost:8787', lenient: false });
  assert.equal(first.ok, false);
  const second = await finish({ out: dir, open: false, base: 'http://localhost:8787', lenient: true });
  assert.equal(second.ok, true);
  assert.ok(second.url.startsWith('http://localhost:8787/ai#r='));
  const back = decode(second.url.split('#r=')[1]);
  assert.equal(back.copy.title, '首席放手官');
  assert.equal(back.copy.lines.total, back.copy.titleWhy, 'a dropped line the site needs falls back to the title reason');
  assert.equal(back.opt.projects[0].name, 'side-project');
  assert.equal(back.private, undefined);
  assert.ok(fs.readFileSync(second.openFile, 'utf8').includes('location.replace'));
  assert.deepEqual(decode(encode(buildReport(stats, good))).copy.title, '首席放手官');
});
