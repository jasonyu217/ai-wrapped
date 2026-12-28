# Privacy · 隐私说明

## In plain words

AI Wrapped runs on your computer. The scripts read the history files that Claude
Code and Codex already keep, without changing them, and write results to
`~/.ai-wrapped/` on your computer. They make no network requests.

Your AI (the one running the skill) reads a short brief to write your title and
lines. The brief has your numbers, session titles and a small sample of prompts
with anything that looks like a key, email, link, path or phone number replaced,
and prompts that mention passwords, keys or codes left out. It goes only to the AI you are already using, the same way your normal
prompts do.

The report opens at `xwrapped.net/ai` with the data after the `#` in the address.
Browsers never send that part to a server, so opening your report uploads
nothing. The page keeps a copy in your browser's local storage so a reload still
works.

Only when you press **Publish** and confirm does anything leave your computer:

| Group | What | When it is uploaded |
|---|---|---|
| Public | All numbers and charts, dates, tool names, model names, built-in tool names, your title and lines | When you publish |
| Optional | Project names, your catchphrases word for word, your first prompt of the year, MCP and skill names | Only the ones you tick. All unticked by default |
| Never | Your prompts, code, file paths, tool output, keys | Never |

The publish screen lists the exact content before you confirm. A published report
gets a link that anyone who has it can open; search engines are told to stay out.
Your browser keeps a delete key: open the report in the same browser and delete
it from the last page. The site stores a hash of the key, never the key itself.

## 简单说

AI 年度报告在你自己的电脑上运行。脚本只读取 Claude Code 和 Codex 本来就存着的记录，不做任何修改，结果写进你电脑上的 `~/.ai-wrapped/`，全程不联网。

运行 skill 的那个 AI 会读一份简短的摘要来写称号和评语。摘要里有你的数字、会话标题和少量抽样的提问，抽样前已经把像密钥、邮箱、链接、路径、电话的内容替换掉，提到密码、密钥、验证码的提问整条不选。摘要只给你正在用的这个 AI，和你平时给它发消息一样。

报告在 `xwrapped.net/ai` 打开，数据放在网址 `#` 后面。浏览器不会把这一段发给服务器，所以打开报告不会上传任何东西。页面会在你浏览器的本地存储里留一份，刷新也能看。

只有你点了 **发布** 并确认之后，才会有内容离开你的电脑：

| 分组 | 内容 | 什么时候上传 |
|---|---|---|
| 公开组 | 所有数字和分布、日期、工具名、模型名、内置工具名、称号和评语 | 点发布后 |
| 可选组 | 项目名、口头禅原文、今年第一句提问、MCP 和 skill 的名称 | 只上传你勾选的，默认都不勾 |
| 永不上传 | 提问全文、代码、文件路径、工具输出、密钥 | 任何情况都不上传 |

发布页面会先原样列出将要上传的内容，确认后才上传。发布后的报告有一个链接，拿到链接的人都能看，搜索引擎不收录。删除口令存在你的浏览器里：用同一个浏览器打开报告，翻到最后一页就能删除。网站只保存口令的哈希值，不保存口令本身。
