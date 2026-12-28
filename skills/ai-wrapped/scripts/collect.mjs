#!/usr/bin/env node
// Step 1 of AI Wrapped: read local history from every supported tool and write
//   ~/.ai-wrapped/stats.json  all numbers (nothing leaves this computer)
//   ~/.ai-wrapped/brief.md    a short brief for the model that writes the copy
// Usage: node collect.mjs [--year 2026] [--lang zh|en] [--no-cache] [--out DIR]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { claudeRoots, claudeFiles, parseClaude } from './claude.mjs';
import { codexRoots, codexFiles, parseCodex } from './codex.mjs';
import { readCodexDb, codexBase, codexImports, afterImport } from './codexdb.mjs';
import { desktopBase, coworkRoots, codeTabSessions, thinSession } from './desktop.mjs';
import { historyFiles, historySessions } from './history.mjs';
import { claudeAccount, planOf, planFor, dayOf, nameCandidates } from './identity.mjs';
import { build, TOOL_NAMES } from './metrics.mjs';
import { buildDigest } from './digest.mjs';
import { loadCache, saveCache, cached, prune, pool } from './lib/cache.mjs';
import { defaultYear, yearStart, yearEnd, dayKey } from './lib/days.mjs';

export function parseArgs(argv) {
  const out = { year: 0, lang: '', cache: true, out: path.join(os.homedir(), '.ai-wrapped') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === '--year') out.year = Number(next());
    else if (a === '--lang') out.lang = String(next() || '').toLowerCase();
    else if (a === '--no-cache') out.cache = false;
    else if (a === '--out') out.out = path.resolve(next());
    else if (a === 'zh' || a === 'en') out.lang = a;
  }
  if (!out.year || out.year < 2023 || out.year > 2100) out.year = defaultYear();
  if (out.lang !== 'zh' && out.lang !== 'en') out.lang = '';
  return out;
}

const homeOf = env => env.HOME || env.USERPROFILE || os.homedir();

// Every history file this computer has, tagged with the place it came from.
export function sources(env = process.env) {
  const home = homeOf(env);
  const list = [];
  for (const root of claudeRoots(env, home)) for (const f of claudeFiles(root)) list.push({ ...f, tool: 'claude', from: 'claude-code' });
  for (const root of coworkRoots(desktopBase(env, home))) for (const f of claudeFiles(root)) list.push({ ...f, tool: 'claude', from: 'claude-desktop' });
  for (const root of codexRoots(env, home)) for (const f of codexFiles(root)) list.push({ ...f, tool: 'codex', from: 'codex-cli' });
  return list;
}

// The Codex app database, the Claude desktop Code tab and Claude Code's input
// history fill in what the files above no longer hold. Each conversation is
// counted from one place only.
async function extras(parsed, env) {
  const home = homeOf(env);
  const base = codexBase(env, home);
  const claudeIds = new Set(parsed.filter(s => s.tool === 'claude').map(s => s.id));
  const imports = codexImports(base);
  const fixed = parsed.map(s => (s.tool === 'codex' && imports.has(s.id) ? afterImport(s, imports.get(s.id)) : s));
  const out = [];
  const codexIds = new Set(parsed.filter(s => s.tool === 'codex').map(s => s.id));
  let codexFirst = 0;
  try {
    const db = await readCodexDb(base, imports);
    if (db) {
      codexFirst = db.first;
      for (const s of db.summaries) if (!codexIds.has(s.id)) out.push({ ...s, from: 'codex-app' });
    }
  } catch (e) { process.stderr.write(`skipped the Codex app database: ${e.message}\n`); }
  const tab = codeTabSessions(desktopBase(env, home));
  for (const rec of tab) if (!claudeIds.has(rec.id) && rec.turns > 0) out.push(thinSession(rec));
  const known = new Set([...claudeIds, ...tab.map(r => r.id)]);
  const seen = new Set();
  for (const s of [...fixed, ...out]) for (const p of s.prompts || []) seen.add(Math.round(p.t / 1000));
  out.push(...historySessions(historyFiles(env, home), known, seen));
  const claudeFirst = Math.min(...tab.map(r => r.start).filter(Boolean), Infinity);
  return { files: fixed, list: out, codexFirst, desktopFirst: Number.isFinite(claudeFirst) ? claudeFirst : 0 };
}

// First-use dates: from Claude Code's own record when it has one, else the
// earliest history found.
function joinedOf(acct, all, ext) {
  const earliest = tool => all.filter(s => s.tool === tool && !s.sub && s.start).reduce((m, s) => (!m || s.start < m ? s.start : m), 0);
  const claude = dayOf(acct?.firstToken) || dayOf(acct?.firstStart) || dayOf(Math.min(...[ext.desktopFirst, earliest('claude')].filter(Boolean), Infinity));
  const codex = dayOf(Math.min(...[ext.codexFirst, earliest('codex')].filter(Boolean), Infinity));
  const first = [claude, codex].filter(Boolean).sort()[0];
  if (!first) return null;
  return { first, ...(claude && { claude }), ...(codex && { codex }) };
}

const guessLang = prompts => {
  const typed = prompts.filter(p => p.x && !p.x.startsWith('/'));
  if (!typed.length) return 'en';
  const cjk = typed.filter(p => /[\u3400-\u9fff]/.test(p.x)).length;
  return cjk / typed.length >= 0.3 ? 'zh' : 'en';
};

export async function collect(opts, env = process.env) {
  const t0 = Date.now();
  const files = sources(env);
  const cacheFile = path.join(opts.out, 'cache.json');
  const cache = opts.cache ? loadCache(cacheFile) : { v: 0, files: {} };
  let fresh = 0;
  const parsed = await pool(files, 4, async f => {
    const parse = () => (f.tool === 'codex' ? parseCodex(f.file) : parseClaude(f.file, { sub: f.sub, parent: f.parent }));
    try {
      const hit = await cached(cache, f.file, parse);
      if (hit?.fresh) fresh++;
      return hit?.summary ? { ...hit.summary, from: f.from } : null;
    } catch (e) {
      process.stderr.write(`skipped ${path.basename(f.file)}: ${e.message}\n`);
      return null;
    }
  });
  if (opts.cache) { prune(cache, new Set(files.map(f => f.file))); saveCache(cacheFile, cache); }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const fromFiles = parsed.filter(Boolean);
  const ext = await extras(fromFiles, env);
  const summaries = [...ext.files, ...ext.list];
  const to = Math.min(Date.now(), yearEnd(opts.year));
  const { stats, prompts, sessions } = build(summaries, { year: opts.year, from: yearStart(opts.year), to, tz });
  const lang = opts.lang || guessLang(prompts);
  const acct = claudeAccount(env, homeOf(env));
  const joined = joinedOf(acct, summaries, ext);
  const plan = planFor(planOf(acct), { joined: joined?.claude, year: opts.year, toKey: stats.range.to, usd: stats.total.usd });
  const used = new Set();
  for (const s of summaries) if (!s.sub && (s.prompts?.length || s.turns?.length || s.summary) && s.end >= yearStart(opts.year)) used.add(s.from || (s.tool === 'codex' ? 'codex-cli' : 'claude-code'));
  const order = ['claude-code', 'claude-desktop', 'claude-history', 'codex-cli', 'codex-app'];
  const result = {
    ...stats, lang, generatedAt: new Date().toISOString(),
    ...(joined && { joined }),
    sources: order.filter(k => used.has(k)),
    ...(plan && { plan }),
  };
  result.private = { ...result.private, names: nameCandidates({ acct, prompts, env, home: homeOf(env) }), oldest: oldestTranscript(ext.files) };
  fs.mkdirSync(opts.out, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(opts.out, 'stats.json'), JSON.stringify(result, null, 2), { mode: 0o600 });
  fs.writeFileSync(path.join(opts.out, 'brief.md'), buildDigest(result, prompts, sessions, lang), { mode: 0o600 });
  return { stats: result, files: files.length, fresh, seconds: (Date.now() - t0) / 1000 };
}

// The earliest day a full Claude Code transcript still covers; before it only
// typed prompts (history.jsonl) or nothing survived.
function oldestTranscript(list) {
  const t = list.filter(s => s.tool === 'claude' && s.from === 'claude-code' && !s.sub && s.start).reduce((m, s) => (!m || s.start < m ? s.start : m), 0);
  return t ? dayKey(t) : '';
}

function report({ stats: s, files, fresh, seconds }, out) {
  const lines = [`AI Wrapped: read ${files} history files (${fresh} new or changed) in ${seconds.toFixed(1)}s.`];
  if (!s.tools.length) {
    lines.push('No Claude Code or Codex history found for this year. Nothing to report.');
    return lines.join('\n');
  }
  for (const t of s.tools) lines.push(`- ${TOOL_NAMES[t.id] || t.id}: ${t.prompts} prompts on ${t.days} days, data since ${t.since}`);
  lines.push(`Range: ${s.range.since} to ${s.range.to}. Language: ${s.lang}.`);
  lines.push(`Brief for the copy: ${path.join(out, 'brief.md')}`);
  lines.push(`Next: write ${path.join(out, 'copy.json')}, then run finish.mjs.`);
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  collect(opts).then(r => {
    console.log(report(r, opts.out));
    if (!r.stats.tools.length) process.exitCode = 2;
  }).catch(e => { console.error(`AI Wrapped failed: ${e.message}`); process.exitCode = 1; });
}
