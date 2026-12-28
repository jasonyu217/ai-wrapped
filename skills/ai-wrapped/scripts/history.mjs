// Claude Code's input history (~/.claude/history.jsonl, the list behind the up
// arrow). It outlives the 30-day transcript cleanup but holds only what was typed,
// when and in which folder: no answers, tokens or time. Used only for chats whose
// transcript is gone. Read-only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseJson, projectName, stamp } from './lib/io.mjs';
import { clip, chars, LOCAL_COMMANDS } from './lib/prompt.mjs';

export function historyFiles(env = process.env, home = os.homedir()) {
  const bases = env.CLAUDE_CONFIG_DIR ? env.CLAUDE_CONFIG_DIR.split(',').map(s => s.trim()).filter(Boolean) : [path.join(home, '.claude'), path.join(home, '.config', 'claude')];
  return [...new Set(bases.map(b => path.join(b, 'history.jsonl')))].filter(f => fs.existsSync(f));
}

const typed = text => {
  const t = String(text || '').trim();
  if (!t) return null;
  if (t.startsWith('/')) { const name = t.slice(1).split(/\s/)[0]; if (!name || LOCAL_COMMANDS.has(name)) return null; }
  return t;
};

// known: session ids that still have a transcript or a desktop record.
// seen: prompt times (whole seconds) already counted elsewhere.
export function historySessions(files, known = new Set(), seen = new Set()) {
  const bySession = new Map();
  const near = t => { const s = Math.round(t / 1000); for (let d = -3; d <= 3; d++) if (seen.has(s + d)) return true; return false; };
  for (const file of files) {
    let raw;
    try { raw = fs.readFileSync(file, 'utf8'); } catch { continue; }
    for (const line of raw.split('\n')) {
      const o = line && parseJson(line);
      if (!o) continue;
      const t = stamp(o.timestamp), text = typed(o.display);
      const sid = String(o.sessionId || '');
      if (!t || !text || (sid && known.has(sid)) || near(t)) continue;
      const key = sid || `day:${new Date(t).toDateString()}:${o.project || ''}`;
      let s = bySession.get(key);
      if (!s) {
        s = { tool: 'claude', sub: false, history: true, from: 'claude-history', id: `h:${key}`, project: projectName(o.project || ''), version: '', entry: 'history', start: t, end: t, prompts: [], turns: [], intr: [], compacts: [], commands: {}, msgs: [], side: [], summary: null, lines: { add: 0, del: 0 }, title: '' };
        bySession.set(key, s);
      }
      s.prompts.push({ u: `h:${key}:${t}`, t, n: chars(text), x: clip(text), m: '', img: 0 });
      if (t < s.start) s.start = t;
      if (t > s.end) s.end = t;
    }
  }
  return [...bySession.values()];
}
