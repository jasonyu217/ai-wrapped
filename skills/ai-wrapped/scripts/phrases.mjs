// Text features of the prompts a person typed: redaction, catchphrases,
// politeness, swearing and frustration counts.
import { chars } from './lib/prompt.mjs';

const SECRET_RULES = [
  [/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}/g, '[key]'],
  [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/g, '[key]'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/g, '[key]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '[key]'],
  [/\bAIza[0-9A-Za-z_-]{30,}/g, '[key]'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, '[key]'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[key]'],
  [/\b(?:password|passwd|pwd|secret|token|api[_-]?key)\s*[:=]\s*\S+/gi, '[key]'],
  [/\b[A-Fa-f0-9]{32,}\b/g, '[key]'],
  [/\b[A-Za-z0-9+/_-]{40,}={0,2}/g, '[key]'],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]'],
  [/\bhttps?:\/\/\S+/gi, '[link]'],
  [/\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|ai|app|dev|me|pro|co|cn|xyz|so|sh|gg|tv|ly|to)\b(?:\/\S*)?/gi, '[link]'],
  [/(?:~|\/Users|\/home|\/root|\/private|\/var|\/tmp|\/opt|\/etc|[A-Za-z]:\\)[\\/][^\s"'`)\]]*/g, '[path]'],
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '[ip]'],
  [/(?<!\d)(?:\+?\d[\d -]{9,}\d)(?!\d)/g, '[number]'],
];

export function redact(text) {
  let out = String(text || '');
  for (const [re, to] of SECRET_RULES) out = out.replace(re, to);
  return out;
}

export const looksSensitive = text => redact(text) !== String(text || '');

// Stricter test for picking sample prompts: also skips anything that mentions
// credentials, looks like a code or pasted blob, or is only a placeholder.
const RISKY = /密码|密钥|口令|验证码|配对码|token|api[_ -]?key|secret|password|passwd|\.env\b|[A-Z][A-Z0-9_]{3,}=|\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,}\b|<pasted_content|^\s*[[{]|^\[Image/i;
export const unsafeSample = text => looksSensitive(text) || RISKY.test(String(text || ''));

const TRAIL = /[\s.,!?;:~，。！？；：、…"'“”‘’]+$/u;
export const normalize = text => String(text || '').replace(/\s+/g, ' ').trim().replace(TRAIL, '').toLowerCase();

const isCjk = s => /[\u3400-\u9fff]/.test(s);
// An order, not a task: 继续, 就这么改, try again. Longer prompts that happen to repeat are left out.
const shortEnough = s => (isCjk(s) ? chars(s) <= 12 : s.split(' ').length <= 4 && chars(s) <= 30);
// Typed commands (remote-control) and prompts written for scripts (reply with exactly: ok) are not things a person says.
const MACHINE = /^[a-z0-9]+(?:[-_][a-z0-9]+)+$|\b(?:reply|respond|answer|output|return) (?:with|only)\b|\bexactly\b|[:=]/i;

// What the app puts in place of a pasted image or block of text.
const PLACEHOLDER = /^\[(?:image|pasted text|pasted|图片)[^\]]*\]$/i;

// Short prompts typed again and again, e.g. "继续" or "still broken".
export function catchphrases(texts, { min = 3, top = 5 } = {}) {
  const counts = new Map();
  for (const raw of texts) {
    if (!raw || raw.startsWith('/') || raw.startsWith('!')) continue;
    const t = normalize(raw);
    if (!t || !shortEnough(t) || MACHINE.test(t) || looksSensitive(t) || /^\d+$/.test(t) || PLACEHOLDER.test(t)) continue;
    counts.set(t, (counts.get(t) || 0) + 1);
  }
  return [...counts].filter(([, n]) => n >= min)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, top).map(([text, n]) => ({ text, n }));
}

const THANKS = /谢谢|感谢|多谢|辛苦了|thank|\bthx\b|\bty\b|appreciate/i;
const PLEASE = /please|\bpls\b|\bplz\b|麻烦你|麻烦帮|请你|请帮|请把|请给|请先|劳驾/i;
const SWEAR = /卧槽|我操|操蛋|他妈|妈的|尼玛|傻逼|艹|\btmd\b|\bwtf\b|fuck|shit|\bdamn\b|\bcrap\b/i;
const STILL = /还是不行|还是没|还是报错|还是一样|又不行|又报错|又错了|没用啊|不对啊|still (?:not|doesn'?t|broken|failing|the same|wrong)|doesn'?t work|not working|same error|still getting/i;
const GO_ON = /^(?:继续|接着|go on|continue|keep going)$/i;
// A whole short prompt that only says yes: 可以 / 好的 / 就这么改 / lgtm.
const OK = /^(?:可以(?:的|了|啊|呀)?|好(?:的|啊|呀|滴|嘞)?|行(?:吧|啊)?|就这么(?:改|办|做|定)(?:吧)?|就这样(?:吧)?|就按(?:这个|你说的)(?:来|改|做)?(?:吧)?|没问题|同意|确认|对(?:的)?|是的|ok(?:ay)?|ok了|lgtm|looks good(?: to me)?|yes|yep|yeah|sure|sounds good|do it|go ahead|ship it)$/i;

export function manners(texts) {
  const out = { thanks: 0, please: 0, swears: 0, stillBroken: 0, goOn: 0, ok: 0 };
  for (const raw of texts) {
    const t = String(raw || '');
    if (THANKS.test(t)) out.thanks++;
    if (PLEASE.test(t)) out.please++;
    if (SWEAR.test(t)) out.swears++;
    if (STILL.test(t)) out.stillBroken++;
    const n = normalize(t);
    if (GO_ON.test(n)) out.goOn++;
    if (OK.test(n)) out.ok++;
  }
  return out;
}
