// Read-only access to SQLite files other apps own (the Codex app keeps its
// history in SQLite). Uses node:sqlite when this Node has it, else the sqlite3
// command line tool, else gives up quietly. Files are opened "immutable", which
// takes no lock and writes nothing next to them, so the app is never disturbed.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

let engine;

async function nodeSqlite() {
  const emit = process.emitWarning;
  process.emitWarning = (w, ...rest) => (/sqlite/i.test(String(w?.message || w)) ? undefined : emit.call(process, w, ...rest));
  try { return (await import('node:sqlite')).DatabaseSync; } catch { return null; } finally { process.emitWarning = emit; }
}

function cliWorks() {
  try { execFileSync('sqlite3', ['-version'], { stdio: ['ignore', 'pipe', 'ignore'] }); return true; } catch { return false; }
}

export async function sqliteEngine() {
  if (engine === undefined) {
    const Db = await nodeSqlite();
    engine = Db ? { kind: 'node', Db } : cliWorks() ? { kind: 'cli' } : null;
  }
  return engine;
}

// Only for tests.
export function setEngine(e) { engine = e; }

const uriOf = (file, immutable) => {
  const u = pathToFileURL(file);
  u.search = immutable ? '?immutable=1' : '?mode=ro';
  return u;
};

const walBusy = file => { try { return fs.statSync(`${file}-wal`).size > 0; } catch { return false; } };

// Returns { all(sql), close() } or null. With a busy write-ahead log the newest
// rows live in that log, so a normal read-only open is tried first; immutable
// is the fallback that always works.
export async function openRead(file) {
  if (!fs.existsSync(file)) return null;
  const e = await sqliteEngine();
  if (!e) return null;
  if (e.kind === 'node') {
    for (const immutable of walBusy(file) ? [false, true] : [true]) {
      try {
        const db = new e.Db(uriOf(file, immutable), { readOnly: true });
        db.prepare('select 1').get();
        return { all: sql => db.prepare(sql).all(), close: () => db.close() };
      } catch { /* try the next way */ }
    }
    return null;
  }
  const uri = uriOf(file, true).href;
  const all = sql => {
    const out = execFileSync('sqlite3', ['-readonly', '-json', uri, sql], { maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim();
    return out ? JSON.parse(out) : [];
  };
  try { all('select 1'); } catch { return null; }
  return { all, close: () => {} };
}
