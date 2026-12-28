---
name: ai-wrapped
description: Make the user's year-in-review of coding with AI ("my 2026 with AI", AI Wrapped, AI 年度报告) from their local Claude Code and Codex history, give it a title and one-liners, and open it as a swipeable report. Use when the user asks for their AI wrapped, AI year in review, AI 年度报告, or runs /ai-wrapped.
argument-hint: "[zh|en]"
allowed-tools: Read, Write, Bash(node -v), Bash(node ${CLAUDE_SKILL_DIR}/scripts/collect.mjs *), Bash(node ${CLAUDE_SKILL_DIR}/scripts/finish.mjs *)
---

# AI Wrapped

Builds a "my year with AI" report from the history Claude Code and Codex keep on
this computer. All counting happens in local scripts. You only write the title
and the one-liners. Nothing is uploaded unless the user later clicks Publish on
the report page and confirms.

`SKILL_DIR` below means the folder this file is in. In Claude Code it is
`${CLAUDE_SKILL_DIR}`. In other agents, use the folder you loaded this file from.
Quote the path if it contains spaces.

## Steps

1. **Check Node.** Run `node -v`. If it is missing or older than 18, tell the
   user to install the LTS version from https://nodejs.org, then stop.

2. **Count.** Run:

   ```
   node SKILL_DIR/scripts/collect.mjs --lang auto
   ```

   Use `--lang zh` or `--lang en` if the user asked for a language (the
   argument to this skill, if any). It reads Claude Code (`~/.claude/projects`)
   and Codex (`~/.codex/sessions`) history read-only, and writes
   `~/.ai-wrapped/stats.json` and `~/.ai-wrapped/brief.md`. If it says no
   history was found, tell the user and stop.

3. **Read** `~/.ai-wrapped/brief.md`. It has the numbers, session titles and a
   redacted sample of prompts. Read it fully before writing.

4. **Write** `~/.ai-wrapped/copy.json`:

   ```json
   {
     "lang": "zh",
     "title": "首席续杯官",
     "titleWhy": "一年说了 5 次「继续」",
     "lines": {
       "cover": "...",
       "total": "...",
       "rhythm": "...",
       "work": "...",
       "style": "...",
       "tools": "...",
       "phrases": "...",
       "moments": "...",
       "final": "..."
     }
   }
   ```

   `lang` is the language line at the top of the brief. `cover`, `total` and
   `final` are required. Leave out a page's line if the brief has nothing for
   it. What each page shows:

   | key | page |
   |---|---|
   | cover | the year and the date range covered |
   | total | AI work hours as 8-hour workdays, prompts, tokens, API-price value |
   | rhythm | active days, streak, peak hour, latest night, busiest day |
   | work | number of projects, lines changed, one-day projects |
   | style | prompt length, interruptions, modes, subagents, top tools |
   | tools | share of prompts per tool (Claude Code, Codex) |
   | phrases | repeated short prompts, thanks, swearing, "still broken" |
   | moments | the latest night, the longest back-and-forth session |
   | final | the share card: a closing line under the title |

5. **Rules for the copy.** `finish.mjs` checks most of them.
   - **Title:** a "Chief X Officer" style title (in Chinese, 首席某某官). Chinese
     within 12 characters, English within 4 words. It must be earned by one
     specific number in the brief, and `titleWhy` names that number in one line
     (Chinese within 30 characters, English within 16 words).
   - **Lines:** one sentence per page. Chinese within 40 characters, English
     within 20 words. Tease, never insult. Warm beats clever.
   - **Numbers:** use only numbers that appear in the brief, rounded if you like
     (37.1 can be 37; 12,640,000,000 can be 126 亿 or 12.6B). Never compute new
     ratios or invent counts.
   - **Privacy:** never name a project, person, company, file, link or handle,
     and never quote a prompt or a repeated phrase word for word. The page shows
     the phrases itself, and only if the user chooses to. The sample prompts
     are there for tone and themes, not for quoting.
   - **Chinese style:** no dashes of any kind, and no 不是……而是 sentences.
   - If the data covers less than the whole year (see `range` in the brief),
     do not call it a full year. Say "since May" or similar.

6. **Finish.** Run:

   ```
   node SKILL_DIR/scripts/finish.mjs
   ```

   If it lists problems, fix only those fields in `copy.json` and run it again.
   If it still fails, run it once more with `--lenient`, which drops the lines
   that fail.

7. **Tell the user** in their language, briefly:
   - the title and two or three headline numbers;
   - the report is open in their browser, and nothing has been uploaded;
   - to share it, click Publish on the page, which shows exactly what will be
     uploaded first;
   - if the data starts late in the year: Claude Code deletes local history
     after 30 days by default, and setting `"cleanupPeriodDays": 400` in
     `~/.claude/settings.json` keeps a full year for next time.

## Notes

- Run again any time; the second run only reads files that changed.
- `~/.ai-wrapped/` holds a local cache and the report files. Deleting the folder
  is safe.
- Works the same in Codex: the scripts find both tools' history wherever they
  run.
