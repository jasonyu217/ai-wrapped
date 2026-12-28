// Remembers each file's summary by size and modification time, so a second run
// only reads files that changed. The cache lives in ~/.ai-wrapped/ and never
// leaves this computer.
import fs from 'node:fs';
import path from 'node:path';
import { statOf } from './io.mjs';

export const PARSER_VERSION = 6;

export function loadCache(file) {
  try {
    const c = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (c && c.v === PARSER_VERSION && c.files) return c;
  } catch { /* first run or corrupt cache */ }
  return { v: PARSER_VERSION, files: {} };
}

export function saveCache(file, cache) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache), { mode: 0o600 });   // it holds prompt text, so only this user can read it
  fs.renameSync(tmp, file);
}

export async function cached(cache, file, parse) {
  const st = statOf(file);
  if (!st) return null;
  const hit = cache.files[file];
  if (hit && hit.size === st.size && hit.mtime === st.mtime) return { summary: hit.s, fresh: false };
  const s = await parse();
  cache.files[file] = { size: st.size, mtime: st.mtime, s };
  return { summary: s, fresh: true };
}

export function prune(cache, keep) {
  for (const f of Object.keys(cache.files)) if (!keep.has(f)) delete cache.files[f];
}

export async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return out;
}
