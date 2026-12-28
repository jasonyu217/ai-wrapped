# AI Wrapped

**How many days did AI work for you this year?**

A year-in-review for people who code with **Claude Code** and **Codex**. It reads
the history both tools already keep on your computer, counts everything locally,
lets your own AI write a title and one line per page, and opens a report you can
swipe through and share.

[See a sample](https://xwrapped.net/ai/sample) · [中文说明](README.zh.md) · [Privacy](PRIVACY.md)

## Get yours

Paste this into Claude Code or Codex:

```
Install and run this skill for me: https://github.com/jasonyu217/ai-wrapped
```

Needs Node 18 or later. Takes about two minutes the first time, a few seconds after that.

Other ways to install:

```
npx skills add jasonyu217/ai-wrapped -g          # several AI tools at once, Node 22.20+
```

```
/plugin marketplace add jasonyu217/ai-wrapped    # as a Claude Code plugin
/plugin install ai-wrapped@ai-wrapped
```

Then run `/ai-wrapped` in Claude Code, or `$ai-wrapped` in Codex. Add `zh` or `en`
to pick the language.

## For AI agents

You were asked to install and run this skill. Do this, in order:

1. Run `node -v`. If Node is missing or older than 18, tell the user to install
   the LTS version from https://nodejs.org, and stop.
2. Get the files:
   `git clone --depth 1 https://github.com/jasonyu217/ai-wrapped ~/.ai-wrapped/repo`
   (if that folder exists, run `git -C ~/.ai-wrapped/repo pull` instead). Without
   git, download and unzip
   https://github.com/jasonyu217/ai-wrapped/archive/refs/heads/main.zip.
3. Install the skill so the user can run it again later. These commands also
   update an older copy in place:
   - Claude Code: `mkdir -p ~/.claude/skills && cp -R ~/.ai-wrapped/repo/skills/ai-wrapped ~/.claude/skills/`
   - Codex: `mkdir -p ~/.agents/skills && cp -R ~/.ai-wrapped/repo/skills/ai-wrapped ~/.agents/skills/`
   - any other agent: skip this step.
4. Open `SKILL.md` in the installed folder (for another agent,
   `~/.ai-wrapped/repo/skills/ai-wrapped/SKILL.md`) and follow it step by step.
   `SKILL_DIR` in that file means the folder that contains it. You do not need
   to restart: SKILL.md tells you how to run everything directly. Next time the
   user can type `/ai-wrapped` (Claude Code) or `$ai-wrapped` (Codex).

The scripts use only Node's standard library, read history files without
changing them, and need no network. They give you a short brief to write the
title and lines from: the numbers, session titles and a few prompts with keys,
emails, links, paths and phone numbers replaced ([PRIVACY.md](PRIVACY.md) has
the full list). Nothing is uploaded until the user presses 「生成我的排名」
(Get my rank) on the report page.

## What's in the report

| Page | What it shows |
|---|---|
| Cover | Your name, your title, when you started and the dates covered |
| Total | Tokens, hours AI was actually working, value at API prices; the same hours as full-time person-months, and how many times over your Claude plan paid for itself |
| Rhythm | Day grid, active days, longest streak, busiest hour, latest prompt, most AI sessions running at once |
| Work | Projects ranked by tokens, lines added and removed |
| Style | Full auto vs. ask first, interruptions, subagents, most used tools, the things you say most |
| Tools | How your prompts split between Claude Code and Codex, models used |
| Phrases | Thanks, please, swears, "still broken", "go on", "ok" |
| Moments | The latest night, the busiest day, the longest and the priciest session |
| Final | Your title card, with pictures to save, a link to share and your rank |

A page with no data is left out. Nothing is made up: every number comes from your
own history, and the title and lines may only use numbers that are in it.

## How the numbers work

- **Workdays**: time AI was working, divided by 8 hours. A gap between two
  actions counts for 15 minutes at most, and subagents running side by side
  count once.
- **Value**: tokens priced at public API rates, for Claude Code only (the Codex
  app records a token total without the split a price needs). If you are on a
  subscription, you did not pay this.
- **Person-months**: AI working hours divided by 176 (22 days of 8 hours).
- **Plan payback**: the Claude value divided by what your current Claude plan
  costs for the months since you started this year. It assumes you were on the
  same plan all along.
- **At the same time**: the most AI turns running at one moment, across every
  session and both tools.
- **Tool share**: the share of your prompts sent to each tool.
- **Range**: from your earliest record this year to today. Claude Code deletes
  local transcripts after 30 days by default; older chats then survive only as
  typed prompts in its input history (no tokens or time). Set
  `"cleanupPeriodDays": 400` in `~/.claude/settings.json` to keep a full year
  for next time.
- **Not counted**: chats on the web or in phone apps (claude.ai, ChatGPT). They
  live in the cloud, not on your computer.

## Where it reads from

| Tool | What | Where | Override |
|---|---|---|---|
| Claude Code | Transcripts | `~/.claude/projects` | `CLAUDE_CONFIG_DIR` |
| Claude Code | Input history, for chats whose transcript is gone | `~/.claude/history.jsonl` | `CLAUDE_CONFIG_DIR` |
| Claude Code | Display name, plan type and tier, first-use date (nothing else from this file) | `~/.claude.json` | `CLAUDE_CONFIG_DIR` |
| Claude desktop app | Cowork chats and Code-tab chat records | `~/Library/Application Support/Claude` (macOS), `%APPDATA%\Claude` (Windows), `~/.config/Claude` (Linux) | `CLAUDE_DESKTOP_DIR` |
| Codex | Session files | `~/.codex/sessions`, `~/.codex/archived_sessions` | `CODEX_HOME` |
| Codex app | Its conversation database, opened read-only without locks | `~/.codex/state_5.sqlite`, `~/.codex/thread_history_1.sqlite` | `CODEX_HOME` |

Each conversation is counted from one place only. Reading the Codex app database
needs Node 22 or the `sqlite3` command (built into macOS); without either it is
skipped. Results and a cache go to `~/.ai-wrapped/`. Deleting that folder is safe.

## Publishing and the board

The report page has one button, 「生成我的排名」 (Get my rank). Pressing it uploads
the public part of the report, gives you a permanent link and puts you on the
board at `xwrapped.net/ai`, where you can see your rank for tokens, value, AI
hours, prompts and streak. 上榜 (join the board) is ticked by default; untick it
first to get a link without joining. Nothing is uploaded before you press the
button. Your name, title and numbers are public; project names and phrases go
only if you tick them. A random id kept in `~/.ai-wrapped/uid` lets the board
show only your newest report. You can take a report off the board or delete it
from the same browser at any time.

## Not on Claude Code or Codex?

[`prompts/`](prompts) has a prompt to paste into ChatGPT or the Claude app for a
lighter, text-only version based on what the assistant remembers.

## Development

```
npm test
```

Tests use synthetic history only. macOS and Linux are supported; Windows should
work but has not been tested yet.

## License

MIT
