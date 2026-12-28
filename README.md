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
the full list). Nothing is uploaded unless the user presses Publish on the
report page and confirms.

## What's in the report

| Page | What it shows |
|---|---|
| Cover | Your title and the dates covered |
| Total | Hours AI was actually working, as 8-hour workdays; prompts, tokens, value at API prices |
| Rhythm | Day grid, active days, longest streak, busiest hour, latest prompt |
| Work | Projects, lines added and removed |
| Style | Full auto vs. ask first, interruptions, subagents, most used tools |
| Tools | How your prompts split between Claude Code and Codex, models used |
| Phrases | Thanks, please, swears, "still broken", "go on" |
| Moments | The latest night, the busiest day, the longest session |
| Final | Your title card, with pictures to save and a link to share |

A page with no data is left out. Nothing is made up: every number comes from your
own history, and the title and lines may only use numbers that are in it.

## How the numbers work

- **Workdays**: time AI was working, divided by 8 hours. A gap of more than
  15 minutes between actions does not count, and subagents running side by side
  count once.
- **Value**: tokens priced at public API rates. If you are on a subscription,
  you did not pay this.
- **Tool share**: the share of your prompts sent to each tool.
- **Range**: from your earliest record this year to today. Claude Code deletes
  local history after 30 days by default. Set `"cleanupPeriodDays": 400` in
  `~/.claude/settings.json` to keep a full year for next time.

## Where it reads from

| Tool | Folder | Override |
|---|---|---|
| Claude Code | `~/.claude/projects` | `CLAUDE_CONFIG_DIR` |
| Codex | `~/.codex/sessions`, `~/.codex/archived_sessions` | `CODEX_HOME` |

Results and a cache go to `~/.ai-wrapped/`. Deleting that folder is safe.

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
