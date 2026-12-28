# Privacy · 隐私说明

## In plain words

AI Wrapped runs on your computer. The scripts read the history Claude Code,
the Claude desktop app, Codex and the Codex app already keep (transcripts, Claude
Code's input history and the Codex app's database, opened read-only), without
changing any of it, and write results to `~/.ai-wrapped/` on your computer. From
`~/.claude.json` they read only your display name, your plan type and tier and
the date you first used Claude Code; nothing else in that file is read or kept.
They make no network requests. Chats on the web or in phone apps are not on your
computer and are not read.

Your AI (the one running the skill) reads a short brief to write your title and
lines. The brief has your numbers, session titles and a small sample of prompts
with anything that looks like a key, email, link, path or phone number replaced,
and prompts that mention passwords, keys or codes left out. It goes only to the AI you are already using, the same way your normal
prompts do.

The report opens at `xwrapped.net/ai` with the data after the `#` in the address.
Browsers never send that part to a server, so opening your report uploads
nothing. The page keeps a copy in your browser's local storage so a reload still
works.

Only when you press **「生成我的排名」 (Get my rank)** does anything leave your computer:

| Group | What | When it is uploaded |
|---|---|---|
| Public | All numbers and charts, dates, tool names, model names, built-in tool names, your plan name, your name (you can change it first), title and lines | When you press the button |
| Board | The same public numbers, name and title, ranked against other people | When you press the button, unless you untick 上榜 (join the board) first. Ticked by default |
| Optional | Project names, the things you say most, word for word, your first prompt of the year, MCP and skill names | Only the ones you tick. All unticked by default |
| Never | Your prompts, code, file paths, tool output, keys, email address | Never |

The report also carries a random id from `~/.ai-wrapped/uid`. It is made on your
computer, says nothing about you, and only lets the board keep your newest report
instead of every copy.

The report page shows what will be uploaded next to the button. A published report
gets a link that anyone who has it can open; search engines are told to stay out.
Your browser keeps a delete key: open the report in the same browser to take it
off the board or delete it. The site stores a hash of the key and of the id,
never the key or the id itself.

## 简单说

AI 年度报告在你自己的电脑上运行。脚本只读取 Claude Code、Claude 桌面版、Codex 和 Codex 应用本来就存着的记录（对话记录、Claude Code 的输入历史、Codex 应用的数据库，只读打开），不做任何修改，结果写进你电脑上的 `~/.ai-wrapped/`，全程不联网。`~/.claude.json` 里只读显示名、套餐类型和档位、第一次用 Claude Code 的日期，别的内容一概不读也不留。网页版和手机 App 里的聊天不在你电脑上，不会被读取。

运行 skill 的那个 AI 会读一份简短的摘要来写称号和评语。摘要里有你的数字、会话标题和少量抽样的提问，抽样前已经把像密钥、邮箱、链接、路径、电话的内容替换掉，提到密码、密钥、验证码的提问整条不选。摘要只给你正在用的这个 AI，和你平时给它发消息一样。

报告在 `xwrapped.net/ai` 打开，数据放在网址 `#` 后面。浏览器不会把这一段发给服务器，所以打开报告不会上传任何东西。页面会在你浏览器的本地存储里留一份，刷新也能看。

只有你点了 **「生成我的排名」** 之后，才会有内容离开你的电脑：

| 分组 | 内容 | 什么时候上传 |
|---|---|---|
| 公开组 | 所有数字和分布、日期、工具名、模型名、内置工具名、套餐名、名字（点之前可以改）、称号和评语 | 点按钮后 |
| 排行榜 | 同样的公开数字、名字和称号，和别人一起排名 | 点按钮后，除非你先取消勾选「上榜」。默认勾选 |
| 可选组 | 项目名、你最常说的话原文、今年第一句提问、MCP 和 skill 的名称 | 只上传你勾选的，默认都不勾 |
| 永不上传 | 提问全文、代码、文件路径、工具输出、密钥、邮箱 | 任何情况都不上传 |

报告里还带着 `~/.ai-wrapped/uid` 里的一个随机编号。它在你电脑上生成，不包含任何个人信息，只用来让榜上只保留你最新的一份。

报告页会在按钮旁边列出将要上传的内容。发布后的报告有一个链接，拿到链接的人都能看，搜索引擎不收录。删除口令存在你的浏览器里：用同一个浏览器打开报告，就能下榜或删除。网站只保存口令和编号的哈希值，不保存它们本身。
