// The Claude desktop app. Cowork chats keep ordinary Claude Code transcripts in a
// private config folder per chat; the Code tab keeps one small record per chat
// whose transcript may already be gone. Read-only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { walk, parseJson, projectName, stamp } from './lib/io.mjs';
import { clip } from './lib/prompt.mjs';

export function desktopBase(env = process.env, home = os.homedir(), platform = process.platform) {
  if (env.CLAUDE_DESKTOP_DIR) return env.CLAUDE_DESKTOP_DIR;
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Claude');
  if (platform === 'win32') return path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Claude');
  return path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'Claude');
}

// Every ".claude/projects" folder under the Cowork sessions folder.
export function coworkRoots(base = desktopBase()) {
  const top = path.join(base, 'local-agent-mode-sessions');
  const out = [];
  const visit = (d, left) => {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const f = path.join(d, e.name);
      if (e.name === '.claude') { const p = path.join(f, 'projects'); if (fs.existsSync(p)) out.push(p); continue; }
      if (left > 0 && e.name !== 'node_modules') visit(f, left - 1);
    }
  };
  visit(top, 4);
  return out.sort();
}

// Code-tab chat records: { id, start, end, turns, project, title }.
export function codeTabSessions(base = desktopBase()) {
  const out = [];
  for (const file of walk(path.join(base, 'claude-code-sessions'), n => n.startsWith('local_') && n.endsWith('.json'), 4)) {
    let o;
    try { o = parseJson(fs.readFileSync(file, 'utf8')); } catch { continue; }
    if (!o || typeof o !== 'object') continue;
    const id = String(o.cliSessionId || o.sessionId || '');
    const start = stamp(o.createdAt);
    if (!id || !start) continue;
    out.push({ id, start, end: stamp(o.lastActivityAt) || start, turns: Math.max(0, Number(o.completedTurns) || 0), project: projectName(o.cwd || o.originCwd || ''), title: clip(o.title || '', 80) });
  }
  return out;
}

// A Code-tab chat whose transcript is gone still says how many turns it had and
// when it started. Its prompts are counted on the day it started, with no text,
// time or tokens ("thin" prompts stay out of the hour-of-day chart).
export function thinSession(rec) {
  const prompts = Array.from({ length: rec.turns }, (_, i) => ({ u: `d:${rec.id}:${i}`, t: rec.start, n: 0, x: '', m: '', img: 0, thin: true }));
  return {
    tool: 'claude', sub: false, thin: true, from: 'claude-desktop', id: rec.id, project: rec.project, version: '', entry: 'claude-desktop',
    start: rec.start, end: rec.end, prompts, turns: [], intr: [], compacts: [], commands: {}, msgs: [], side: [],
    summary: null, lines: { add: 0, del: 0 }, title: rec.title,
  };
}
