// Checks the title and one-liners the model wrote before they reach the page.
import { chars } from './prompt.mjs';

export const PAGES = ['cover', 'total', 'rhythm', 'work', 'style', 'tools', 'phrases', 'moments', 'final'];
const REQUIRED = ['cover', 'total', 'final'];
const LIMITS = {
  zh: { title: 12, why: 30, line: 40 },
  en: { titleWords: 4, titleChars: 40, whyWords: 16, lineWords: 20 },
};
// The same rule xwrapped.net/ai applies when a report is published: links, bare domains in any script, addresses and @names.
const TLD = 'com|net|org|io|ai|app|dev|me|co|cn|xyz|top|link|ly|gg|tv|cc|so|sh|to|site|online|info|biz|ru|shop|store|vip|club|fun|live|life|pro|tech|cloud|page|one|world|ws|tk|ml|ga|cf|gq|uk|de|jp|kr|hk|tw|us|eu|fr|sg|vn|ph|in|cyou|icu|buzz|win|bet|cam|mobi|asia|work|click|space|website|news|today|email';
const LINK = new RegExp(`(h(?:tt|xx)ps?:|www\\.|[\\p{L}\\p{N}_-][.。](?:${TLD})(?![a-z0-9])|\\b\\d{1,3}(?:\\.\\d{1,3}){3}\\b|@[a-z0-9_]{2,})`, 'iu');
const linky = s => LINK.test(String(s).replace(/\p{Cf}/gu, '').normalize('NFKC'));
const FREE_NUMBERS = new Set([0, 1, 2, 7, 8, 12, 24, 100, 365, 366]);
const UNIT = { k: 1e3, K: 1e3, M: 1e6, B: 1e9, '万': 1e4, '亿': 1e8 };

const words = s => String(s).trim().split(/\s+/).filter(Boolean).length;

// Every number that appears anywhere in the stats, plus dates and clock times.
export function allowedNumbers(stats) {
  const out = new Set();
  const visit = v => {
    if (typeof v === 'number' && Number.isFinite(v)) out.add(v);
    else if (typeof v === 'string') {
      for (const m of v.matchAll(/\d+(?:\.\d+)?/g)) out.add(Number(m[0]));
    } else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') Object.values(v).forEach(visit);
  };
  visit(stats);
  out.add(stats.year); out.add(stats.year + 1);
  return out;
}

export function numbersIn(text) {
  const found = [];
  for (const m of String(text).matchAll(/(\d+(?:[.,]\d+)*)(?:\s?(k|K|M|B|万|亿|%)(?![A-Za-z]))?/g)) {
    const raw = Number(m[1].replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
    if (!Number.isFinite(raw)) continue;
    found.push({ text: m[0].trim(), value: m[2] && UNIT[m[2]] ? raw * UNIT[m[2]] : raw, unit: m[2] || '' });
  }
  return found;
}

const close = (a, b, unit) => {
  if (a === b) return true;
  if (unit && UNIT[unit]) return Math.abs(a - b) <= Math.max(UNIT[unit] * 0.051, Math.abs(b) * 0.051);
  return Math.abs(a - b) <= Math.max(0.51, Math.abs(b) * 0.011);
};

function checkNumbers(field, text, allowed, problems) {
  const list = [...allowed];
  for (const n of numbersIn(text)) {
    if (!n.unit && FREE_NUMBERS.has(n.value)) continue;
    if (!list.some(v => close(n.value, v, n.unit))) problems.push(`${field}: the number "${n.text}" is not in the brief. Use only numbers from the brief.`);
  }
}

function checkStyle(field, text, lang, banned, problems) {
  if (/[—–]|--/.test(text)) problems.push(`${field}: remove the dash.`);
  if (lang === 'zh' && /不是[^。！？\n]{0,20}而是/.test(text)) problems.push(`${field}: do not use the 不是……而是 pattern.`);
  if (linky(text) || /[\w.+-]+@[\w-]+\./.test(text)) problems.push(`${field}: no links, domains, handles or emails.`);
  if (/\b[\w-]+\.(?:js|ts|tsx|jsx|py|md|json|html|css|go|rs|java|rb|php|swift|kt|sh|yml|yaml|env)\b/i.test(text)) problems.push(`${field}: no file names.`);
  for (const b of banned) if (b && text.toLowerCase().includes(b)) problems.push(`${field}: do not quote project names or phrases ("${b}").`);
}

function checkLength(field, text, lang, kind, problems) {
  if (lang === 'zh') {
    const max = kind === 'title' ? LIMITS.zh.title : kind === 'why' ? LIMITS.zh.why : LIMITS.zh.line;
    if (chars(text) > max) problems.push(`${field}: ${chars(text)} characters, keep it within ${max}.`);
  } else {
    const max = kind === 'title' ? LIMITS.en.titleWords : kind === 'why' ? LIMITS.en.whyWords : LIMITS.en.lineWords;
    if (words(text) > max) problems.push(`${field}: ${words(text)} words, keep it within ${max}.`);
    if (kind === 'title' && chars(text) > LIMITS.en.titleChars) problems.push(`${field}: keep the title within ${LIMITS.en.titleChars} characters.`);
  }
}

// The name the person asked AI to call them. Optional; the page lets them change it.
function nameOf(v, problems) {
  if (v === undefined || v === null || v === '') return '';
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  if (!s || chars(s) > 20) { problems.push('name: keep it within 20 characters, or leave it out.'); return ''; }
  if (linky(s) || /[<>]/.test(s)) { problems.push('name: no links, handles or emails.'); return ''; }
  return s;
}

export function validateCopy(copy, stats) {
  const problems = [];
  if (!copy || typeof copy !== 'object') return { ok: false, problems: ['copy.json must be a JSON object.'], clean: null };
  const lang = copy.lang === 'en' ? 'en' : copy.lang === 'zh' ? 'zh' : null;
  if (!lang) problems.push('lang: must be "zh" or "en".');
  const L = lang || 'en';
  const allowed = allowedNumbers(stats);
  const banned = [
    ...(stats.private?.projects || []).map(p => String(p.name || '').toLowerCase()).filter(n => n.length >= 3),
    ...(stats.private?.phrases || []).map(p => String(p.text || '').toLowerCase()).filter(n => n.length >= 2),
  ];
  const fields = [['title', copy.title, 'title'], ['titleWhy', copy.titleWhy, 'why']];
  for (const p of PAGES) fields.push([`lines.${p}`, copy.lines?.[p], 'line']);
  const bad = new Set();
  for (const [field, value, kind] of fields) {
    const required = kind !== 'line' || REQUIRED.includes(field.slice(6));
    if (value === undefined || value === null || value === '') { if (required) { problems.push(`${field}: missing.`); bad.add(field); } continue; }
    if (typeof value !== 'string') { problems.push(`${field}: must be text.`); bad.add(field); continue; }
    const before = problems.length;
    checkLength(field, value, L, kind, problems);
    checkStyle(field, value, L, banned, problems);
    checkNumbers(field, value, allowed, problems);
    if (problems.length > before) bad.add(field);
  }
  const pick = f => (bad.has(f) ? '' : String((f.startsWith('lines.') ? copy.lines?.[f.slice(6)] : copy[f]) || '').trim());
  const name = nameOf(copy.name, problems);
  const clean = { lang: L, title: pick('title'), titleWhy: pick('titleWhy'), ...(name && { name }), lines: Object.fromEntries(PAGES.map(p => [p, pick(`lines.${p}`)]).filter(([, v]) => v)) };   // a page left without a line is left out, not sent empty
  return { ok: problems.length === 0, problems, clean };
}

// Used only when the model could not produce valid copy after a retry.
export function fallbackTitle(stats, lang) {
  const s = stats.style, r = stats.rhythm;
  const zh = lang === 'zh';
  if (s.modes.auto >= 80) return zh ? { title: '首席放手官', why: `${s.modes.auto}% 的时间让 AI 自己干` } : { title: 'Chief Hands-off Officer', why: `${s.modes.auto}% of prompts ran hands-off` };
  if (r.peakHour !== null && (r.peakHour >= 22 || r.peakHour < 5)) return zh ? { title: '首席熬夜官', why: `最忙的时段是 ${r.peakHour} 点` } : { title: 'Chief Night Owl', why: `Your busiest hour was ${r.peakHour}:00` };
  if (stats.tools.length > 1) return zh ? { title: '首席多面手', why: `同时用了 ${stats.tools.length} 个 AI 工具` } : { title: 'Chief Juggler', why: `You used ${stats.tools.length} AI tools` };
  return zh ? { title: '首席提问官', why: `一年问了 ${stats.total.prompts} 次` } : { title: 'Chief Prompt Officer', why: `${stats.total.prompts} prompts this year` };
}
