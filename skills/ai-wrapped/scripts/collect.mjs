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
import { build, TOOL_NAMES } from './metrics.mjs';
import { buildDigest } from './digest.mjs';
import { loadCache, saveCache, cached, prune, pool } from './lib/cache.mjs';
import { defaultYear, yearStart, yearEnd } from './lib/days.mjs';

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

export function sources(env = process.env) {
  const list = [];
  for (const root of claudeRoots(env)) for (const f of claudeFiles(root)) list.push({ ...f, tool: 'claude' });
  for (const root of codexRoots(env)) for (const f of codexFiles(root)) list.push({ ...f, tool: 'codex' });
  return list;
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
  const summaries = await pool(files, 4, async f => {
    const parse = () => (f.tool === 'codex' ? parseCodex(f.file) : parseClaude(f.file, { sub: f.sub, parent: f.parent }));
    try {
      const hit = await cached(cache, f.file, parse);
      if (hit?.fresh) fresh++;
      return hit?.summary || null;
    } catch (e) {
      process.stderr.write(`skipped ${path.basename(f.file)}: ${e.message}\n`);
      return null;
    }
  });
  if (opts.cache) { prune(cache, new Set(files.map(f => f.file))); saveCache(cacheFile, cache); }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const { stats, prompts, sessions } = build(summaries.filter(Boolean), { year: opts.year, from: yearStart(opts.year), to: Math.min(Date.now(), yearEnd(opts.year)), tz });
  const lang = opts.lang || guessLang(prompts);
  const result = { ...stats, lang, generatedAt: new Date().toISOString() };
  fs.mkdirSync(opts.out, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(opts.out, 'stats.json'), JSON.stringify(result, null, 2), { mode: 0o600 });
  fs.writeFileSync(path.join(opts.out, 'brief.md'), buildDigest(result, prompts, sessions, lang), { mode: 0o600 });
  return { stats: result, files: files.length, fresh, seconds: (Date.now() - t0) / 1000 };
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
