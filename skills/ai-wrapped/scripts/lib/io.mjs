// Small file helpers. Everything here is read-only.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

// Yields raw lines one by one so multi-GB transcripts never sit in memory.
export async function* readLines(file) {
  const input = fs.createReadStream(file, { encoding: 'utf8' });
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of rl) if (line) yield line;
  } finally {
    rl.close();
    input.destroy();
  }
}

export function parseJson(line) {
  try { return JSON.parse(line); } catch { return null; }
}

export function walk(dir, match, depth = 6) {
  const out = [];
  const visit = (d, left) => {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (left > 0) visit(f, left - 1); }
      else if (e.isFile() && match(e.name, f)) out.push(f);
    }
  };
  visit(dir, depth);
  return out.sort();
}

export const exists = p => { try { fs.accessSync(p); return true; } catch { return false; } };

export function statOf(file) {
  try { const s = fs.statSync(file); return { size: s.size, mtime: Math.round(s.mtimeMs) }; } catch { return null; }
}

export const stamp = v => {
  if (typeof v === 'number') return v > 1e12 ? v : v * 1000;
  const t = Date.parse(v || '');
  return Number.isFinite(t) ? t : 0;
};

export const bump = (map, key, by = 1) => { if (key) map[key] = (map[key] || 0) + by; };

export const projectName = cwd => {
  if (!cwd) return '';
  const clean = String(cwd).replace(/[\\/]+$/, '');
  const home = process.env.HOME || process.env.USERPROFILE || '';
  if (home && clean === home.replace(/[\\/]+$/, '')) return '~';
  const parts = clean.split(/[\\/]/);
  // A worktree belongs to its repository: repo/.claude/worktrees/name,
  // ~/.codex/worktrees/<hash>/repo, or .../worktrees/repo/branch.
  const wt = parts.lastIndexOf('worktrees');
  if (wt > 0 && wt < parts.length - 1) {
    if (parts[wt - 1] === '.claude' && wt >= 2) return parts[wt - 2];
    if (parts[wt - 1] === '.codex') return parts[parts.length - 1];
    return parts[wt + 1];
  }
  return parts.pop() || '';
};
