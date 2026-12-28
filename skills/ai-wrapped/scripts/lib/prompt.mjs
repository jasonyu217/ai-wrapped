// Decides whether a user record is something a person typed.
// Anything injected by the app, a hook, a scheduler or another agent is "auto":
// it still starts AI work, but it is never counted as a prompt.

const AUTO_ORIGINS = new Set(['task_notification', 'peer', 'scheduled', 'system', 'hook', 'automation', 'cron', 'channel', 'teammate']);
const WRAPPERS = /<(system-reminder|local-command-caveat|user-prompt-submit-hook)>[\s\S]*?<\/\1>/g;
const AUTO_TAG = /^<(task-notification|local-command-stdout|local-command-stderr|bash-stdout|bash-stderr|scheduled-task|teammate-message|channel-message|tick|heartbeat)\b/;
const APP_NOTE = /^\[[A-Z][\w.-]*(?: [\w.-]+){0,3}(?::| sent | says )/;
const CONTINUED = /^This session is being continued from a previous conversation/;
const INTERRUPT = /^\[Request interrupted by user/;
// A message another agent relayed into the chat (Orca and similar tools), e.g. "──── From: session-id ────".
export const RELAYED = /^[─━-]{3,}\s*From:\s/;

// Slash commands that only change the app and never ask the model anything.
export const LOCAL_COMMANDS = new Set([
  'add-dir', 'agents', 'bashes', 'bug', 'chrome', 'clear', 'config', 'context', 'cost', 'doctor', 'effort', 'exit',
  'export', 'extra-usage', 'fast', 'feedback', 'help', 'hooks', 'ide', 'install-github-app', 'keybindings', 'login',
  'logout', 'mcp', 'memory', 'migrate-installer', 'mobile', 'model', 'output-style', 'permissions', 'plugin', 'plugins',
  'privacy-settings', 'release-notes', 'remote-env', 'resume', 'rewind', 'sandbox', 'stats', 'status', 'statusline',
  'tasks', 'terminal-setup', 'theme', 'todos', 'upgrade', 'usage', 'vim', 'compact',
]);

export function textOf(content) {
  if (typeof content === 'string') return { text: content, images: 0 };
  if (!Array.isArray(content)) return { text: '', images: 0 };
  let text = '', images = 0;
  for (const b of content) {
    if (!b || typeof b !== 'object') continue;
    if (b.type === 'text' && typeof b.text === 'string') text += (text ? '\n' : '') + b.text;
    else if (b.type === 'image' || b.type === 'local_image' || b.type === 'input_image') images++;
  }
  return { text, images };
}

export function classifyClaude(o) {
  if (o.isMeta || o.isCompactSummary || o.isSidechain || o.isVisibleInTranscriptOnly) return { kind: 'ignore' };
  const { text: raw, images } = textOf(o.message?.content);
  const text = raw.replace(WRAPPERS, '').trim();
  if (CONTINUED.test(text)) return { kind: 'ignore' };
  if (INTERRUPT.test(text)) return { kind: 'interrupt' };
  if (o.promptSource === 'system' || AUTO_ORIGINS.has(o.turnOrigin)) return { kind: 'auto' };
  const cmd = text.slice(0, 400).match(/<command-name>\/?([^<\s]+)<\/command-name>/);
  if (cmd) {
    const name = cmd[1];
    const args = (text.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1] || '').trim();
    return { kind: 'command', name, prompt: !LOCAL_COMMANDS.has(name), text: `/${name}${args ? ' ' + args : ''}`, images };
  }
  if (AUTO_TAG.test(text)) return { kind: 'auto' };
  const bash = text.match(/^<bash-input>([\s\S]*?)<\/bash-input>/);
  if (bash) return { kind: 'human', text: '!' + bash[1].trim(), images };
  if (APP_NOTE.test(text) || RELAYED.test(text)) return { kind: 'auto' };
  if (!text && !images) return { kind: 'ignore' };
  return { kind: 'human', text, images };
}

const CODEX_REPLY = /^<send_user_message_question_reply>([\s\S]*?)(?:<\/send_user_message_question_reply>|$)/;
const CODEX_CONTEXT = /^(?:#\s*AGENTS\.md|<user_instructions>|<environment_context>|<user_shell_command>)/;

export function classifyCodex(raw, { helper = false, client = false } = {}) {
  const text = String(raw || '').trim();
  if (helper) return { kind: 'auto' };
  const reply = text.match(CODEX_REPLY);
  if (reply) return { kind: 'human', text: reply[1].trim() };
  if (CODEX_CONTEXT.test(text)) return { kind: 'ignore' };
  if (RELAYED.test(text)) return { kind: 'auto' };
  if (/^<[\w-]+>/.test(text) && !client) return { kind: 'auto' };
  if (!text) return { kind: client ? 'human' : 'ignore', text: '' };
  return { kind: 'human', text };
}

export const chars = s => Array.from(String(s || '')).length;

export const clip = (s, n = 160) => {
  const one = Array.from(String(s || '').replace(/\s+/g, ' ').trim());
  return one.length > n ? one.slice(0, n).join('') : one.join('');
};
