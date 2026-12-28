#!/usr/bin/env node
// Step 2 of AI Wrapped: check copy.json, merge it with stats.json and open the
// report in the browser. The data rides in the part of the link after "#",
// which browsers never send to any server, so nothing is uploaded here.
// Usage: node finish.mjs [--lenient] [--no-open] [--base https://xwrapped.net] [--out DIR]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateCopy, fallbackTitle } from './lib/copy.mjs';

export const DEFAULT_BASE = 'https://xwrapped.net';

export function parseArgs(argv) {
  const out = { lenient: false, open: true, base: DEFAULT_BASE, out: path.join(os.homedir(), '.ai-wrapped') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--lenient') out.lenient = true;
    else if (a === '--no-open') out.open = false;
    else if (a === '--base') out.base = String(argv[++i] || DEFAULT_BASE).replace(/\/+$/, '');
    else if (a === '--out') out.out = path.resolve(argv[++i]);
  }
  return out;
}

// What the page needs. Anything under "opt" is shown on this computer only and
// is uploaded later only if the person ticks it.
export function buildReport(stats, copy, uid = '') {
  const p = stats.private || {};
  return {
    v: 1, lang: copy.lang, year: stats.year, tz: stats.tz, range: stats.range,
    ...(stats.joined && { joined: stats.joined }),
    ...(stats.sources && { sources: stats.sources }),
    ...(stats.plan && { plan: stats.plan }),
    tools: stats.tools, total: stats.total, rhythm: stats.rhythm, work: stats.work, style: stats.style, manners: stats.manners,
    opt: {
      projects: p.projects || [], phrases: p.phrases || [], first: p.first || null, skills: p.skills || [], mcp: p.mcp || [],
      battleProject: p.battle?.project || '', longestProject: p.longest?.project || '',
    },
    copy: { title: copy.title, titleWhy: copy.titleWhy, ...(copy.name && { name: copy.name }), lines: copy.lines },
    ...(uid && { uid }),
  };
}

// A random id for this computer, made once. The board keeps only the newest
// report from the same id; nothing else is tied to it.
export function uidOf(dir) {
  const file = path.join(dir, 'uid');
  try { const u = fs.readFileSync(file, 'utf8').trim(); if (/^[\w-]{12}$/.test(u)) return u; } catch { /* make one */ }
  const u = crypto.randomBytes(9).toString('base64url');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, u + '\n', { mode: 0o600 });
  return u;
}

export const encode = report => zlib.deflateRawSync(Buffer.from(JSON.stringify(report)), { level: 9 }).toString('base64url');
export const decode = text => JSON.parse(zlib.inflateRawSync(Buffer.from(text, 'base64url')).toString('utf8'));

function openUrl(url) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]]
      : ['xdg-open', [url]];
  return new Promise(resolve => {
    try {
      const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
      child.on('error', () => resolve(false));
      child.unref();
      setTimeout(() => resolve(true), 300);
    } catch { resolve(false); }
  });
}

const readJson = (file, label) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new Error(`could not read ${label} (${file}): ${e.message}`); }
};

export async function finish(opts) {
  const stats = readJson(path.join(opts.out, 'stats.json'), 'stats.json; run collect.mjs first');
  const copy = readJson(path.join(opts.out, 'copy.json'), 'copy.json; write it from brief.md first');
  const check = validateCopy(copy, stats);
  if (!check.ok && !opts.lenient) return { ok: false, problems: check.problems };
  const clean = check.clean;
  if (!clean.title || !clean.titleWhy) { const f = fallbackTitle(stats, clean.lang); clean.title = clean.title || f.title; clean.titleWhy = clean.titleWhy || f.why; }
  for (const k of ['cover', 'total', 'final']) if (!clean.lines[k]) clean.lines = { ...clean.lines, [k]: clean.titleWhy };   // the site needs these three
  const report = buildReport(stats, clean, uidOf(opts.out));
  const url = `${opts.base}/ai#r=${encode(report)}`;
  fs.writeFileSync(path.join(opts.out, 'report.json'), JSON.stringify(report, null, 2), { mode: 0o600 });
  const html = `<!doctype html><meta charset="utf-8"><title>AI Wrapped</title><script>location.replace(${JSON.stringify(url)})</script><a href="${url.replace(/"/g, '&quot;')}">Open my AI Wrapped</a>\n`;
  const openFile = path.join(opts.out, 'open.html');
  fs.writeFileSync(openFile, html, { mode: 0o600 });
  const opened = opts.open ? await openUrl(url) : false;
  return { ok: true, dropped: check.ok ? [] : check.problems, report, url, openFile, opened };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  finish(opts).then(r => {
    if (!r.ok) {
      console.log('The copy needs another pass. Fix these fields in copy.json, then run finish.mjs again:');
      for (const p of r.problems) console.log(`- ${p}`);
      process.exitCode = 3;
      return;
    }
    if (r.dropped.length) console.log(`Left out ${r.dropped.length} line(s) that did not pass the checks.`);
    console.log(`Title: ${r.report.copy.title}`);
    if (r.opened) console.log(`The report is open in your browser at ${opts.base.replace(/^https?:\/\//, '')}/ai. Nothing has been uploaded.`);
    else { console.log('Open this file in a browser to see the report (nothing has been uploaded):'); console.log(r.openFile); }
  }).catch(e => { console.error(`AI Wrapped failed: ${e.message}`); process.exitCode = 1; });
}
