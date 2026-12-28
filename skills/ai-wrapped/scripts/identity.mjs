// Who the report is about: the name the person asked AI to use, when they started,
// and which Claude plan they are on. From ~/.claude.json only five fields are read
// (display name, plan type and tier, first-use dates); nothing else is kept.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dayKey } from './lib/days.mjs';

export function claudeAccount(env = process.env, home = os.homedir()) {
  const files = env.CLAUDE_CONFIG_DIR
    ? env.CLAUDE_CONFIG_DIR.split(',').map(s => path.join(s.trim(), '.claude.json'))
    : [path.join(home, '.claude.json')];
  for (const f of files) {
    let j;
    try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; }
    const o = j?.oauthAccount || {};
    const pick = v => (typeof v === 'string' ? v : '');
    return {
      displayName: pick(o.displayName).trim().slice(0, 40),
      orgType: pick(o.organizationType),
      tier: pick(o.organizationRateLimitTier),
      firstToken: pick(j.claudeCodeFirstTokenDate),
      firstStart: pick(j.firstStartTime),
    };
  }
  return null;
}

const PLANS = { pro: ['Pro', 20], max5: ['Max 5x', 100], max20: ['Max 20x', 200] };
export function planOf(acct) {
  if (!acct) return null;
  const type = acct.orgType.toLowerCase(), tier = acct.tier.toLowerCase();
  let key = null;
  if (type === 'claude_max') key = /max_20x/.test(tier) ? 'max20' : /max_5x/.test(tier) ? 'max5' : null;
  else if (type === 'claude_pro') key = 'pro';
  return key ? { name: PLANS[key][0], usdMonth: PLANS[key][1] } : null;
}

// Months of the plan this year: from first use (or Jan 1) to the last day counted.
export function planFor(plan, { joined, year, toKey, usd }) {
  if (!plan || !(usd > 0)) return null;
  const startKey = joined && joined > `${year}-01-01` ? joined : `${year}-01-01`;
  const days = (Date.parse(toKey) - Date.parse(startKey)) / 864e5 + 1;
  const months = Math.max(1, Math.round((days / 30.44) * 10) / 10);
  return { tool: 'claude', name: plan.name, usdMonth: plan.usdMonth, months, multiple: Math.round((usd / (plan.usdMonth * months)) * 10) / 10 };
}

export const dayOf = v => { const t = typeof v === 'number' ? v : Date.parse(v || ''); return Number.isFinite(t) && t > 0 ? dayKey(t) : ''; };

// Names people ask AI to call them: 叫我鱼总, 称呼我为老王, call me Sam.
const STOP = /^(?:看|做|去|来|怎么|干|改|写|帮|跟|和|给|把|再|先|一|这|那|什么|你|他|她|它|们|的|了|过|下|个|吧|吗|呢|啊|好|别|不|没|说|弄|搞|用|试|查|跑|开|关)/;
const ZH = /(?:叫我|称呼我(?:为)?|喊我)\s*[「“"'【]?([\p{Script=Han}A-Za-z][\p{Script=Han}A-Za-z0-9·]{0,7})(?=[」”"'】\s，。,.!！?？；;:：]|$)/gu;
const EN = /\bcall me ([A-Z][\w-]{1,20})\b/g;

export function nameHits(text, into = new Map(), where = 'prompt') {
  const add = n => {
    const name = n.trim();
    if (!name || STOP.test(name)) return;
    const cur = into.get(name) || { name, n: 0, from: new Set() };
    cur.n++; cur.from.add(where);
    into.set(name, cur);
  };
  for (const m of String(text || '').matchAll(ZH)) add(m[1]);
  for (const m of String(text || '').matchAll(EN)) add(m[1]);
  return into;
}

export function nameCandidates({ acct, prompts = [], env = process.env, home = os.homedir() }) {
  const hits = new Map();
  const codexHome = env.CODEX_HOME || path.join(home, '.codex');
  for (const [f, where] of [[path.join(home, '.claude', 'CLAUDE.md'), 'CLAUDE.md'], [path.join(codexHome, 'AGENTS.md'), 'AGENTS.md']]) {
    try { nameHits(fs.readFileSync(f, 'utf8'), hits, where); } catch { /* not there */ }
  }
  for (const p of prompts) if (p.x && !p.thin) nameHits(p.x, hits, 'prompts');
  const list = [...hits.values()].filter(h => h.from.has('CLAUDE.md') || h.from.has('AGENTS.md') || h.n >= 2)
    .sort((a, b) => b.n - a.n).slice(0, 4).map(h => ({ name: h.name, n: h.n, from: [...h.from].join(', ') }));
  if (acct?.displayName) list.unshift({ name: acct.displayName, n: 0, from: 'Claude account (what Claude calls you)' });
  return list;
}
