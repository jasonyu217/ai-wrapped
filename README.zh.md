# AI 年度报告

**AI 今年替你上了几天班？**

给用 **Claude Code** 和 **Codex** 写代码的人做的年度报告。它读取这两个工具本来就存在你电脑上的记录，在本地算完所有数字，让你自己的 AI 写一个称号和每页一句评语，然后打开一份能滑动、能分享的报告。

[看示例](https://xwrapped.net/ai/sample) · [English](README.md) · [隐私说明](PRIVACY.md)

## 怎么用

把这句话发给 Claude Code 或 Codex：

```
帮我安装并运行这个 skill：https://github.com/jasonyu217/ai-wrapped
```

电脑上要有 Node 18 以上。第一次大约两分钟，之后再跑只要几秒。

其他安装方式：

```
npx skills add jasonyu217/ai-wrapped -g          # 一次装进多个 AI 工具，需要 Node 22.20 以上
```

```
/plugin marketplace add jasonyu217/ai-wrapped    # 在 Claude Code 里装成插件
/plugin install ai-wrapped@ai-wrapped
```

装好以后，在 Claude Code 里输入 `/ai-wrapped`，在 Codex 里输入 `$ai-wrapped`。后面加 `zh` 或 `en` 可以指定语言。

## 报告里有什么

| 页 | 内容 |
|---|---|
| 封面 | 名字、年度称号、入职时间和统计区间 |
| 总量 | token、AI 真正在干活的小时数、按 API 价折算的金额；这些小时相当于几个全职员工干满一个月，订阅回本几倍 |
| 节奏 | 每日格子图、活跃天数、最长连续、最常在几点、最晚的一次、最多同时开工几个 AI |
| 作品 | 按 token 排的项目、增删的代码行数 |
| 工作方式 | 放手去干还是每步确认、打断次数、子代理、常用工具、你最常说的话 |
| 工具占比 | 提问在 Claude Code 和 Codex 之间怎么分，用了哪些模型 |
| 口头禅 | 说谢谢、说请、说脏话、说「还是不行」、说「继续」、说「可以」的次数 |
| 名场面 | 最晚的一夜、最拼的一天、缠斗最久的一场、最贵的一场 |
| 称号卡 | 年度称号，可以保存图片、发布链接、看排名 |

没有数据的页面自动跳过。数字全部来自你自己的记录，称号和评语也只许引用其中已有的数字。

## 数字怎么算

- **上班天数**：AI 真正在干活的时间除以 8 小时。两次动作之间的空档最多只算 15 分钟，几个子代理同时干活也只算一份时间。
- **折算金额**：Claude Code 用掉的 token 按 API 公开价格算出来的钱。Codex 应用只记了 token 总数，没有算价格需要的分项，所以不算在内。订阅用户并没有实付这么多。
- **全职员工月**：AI 干活的小时数除以 176（一个月 22 天，每天 8 小时）。
- **订阅回本**：Claude 部分的折算金额，除以今年从开始用到现在按你现在的 Claude 套餐要付的钱。默认你一直是这个套餐。
- **同时开工**：所有对话、两个工具加在一起，同一时刻最多有几轮 AI 在干活。
- **工具占比**：你在每个工具里提问的条数各占多少。
- **统计区间**：你电脑上今年最早的一条记录到今天。Claude Code 默认 30 天后删除本地对话记录，更早的对话只剩输入历史里的提问文字，没有 token 和时长。在 `~/.claude/settings.json` 里加上 `"cleanupPeriodDays": 400`，明年就能留住一整年。
- **不算在内**：网页版和手机 App 里的聊天（claude.ai、ChatGPT）。它们存在云端，不在你电脑上。

## 读哪些文件

| 工具 | 读什么 | 位置 | 环境变量 |
|---|---|---|---|
| Claude Code | 对话记录 | `~/.claude/projects` | `CLAUDE_CONFIG_DIR` |
| Claude Code | 输入历史，只用于原文已被删的对话 | `~/.claude/history.jsonl` | `CLAUDE_CONFIG_DIR` |
| Claude Code | 显示名、套餐类型和档位、首次使用日期，这个文件里别的都不读 | `~/.claude.json` | `CLAUDE_CONFIG_DIR` |
| Claude 桌面版 | Cowork 对话、Code 标签页的对话目录 | `~/Library/Application Support/Claude`（macOS）、`%APPDATA%\Claude`（Windows）、`~/.config/Claude`（Linux） | `CLAUDE_DESKTOP_DIR` |
| Codex | 对话文件 | `~/.codex/sessions`、`~/.codex/archived_sessions` | `CODEX_HOME` |
| Codex 应用 | 对话数据库，只读打开，不加锁 | `~/.codex/state_5.sqlite`、`~/.codex/thread_history_1.sqlite` | `CODEX_HOME` |

只读，不修改也不删除任何记录。同一个对话只从一个地方算一次。读 Codex 应用的数据库需要 Node 22 或者 `sqlite3` 命令（macOS 自带），两个都没有就跳过。结果和缓存放在 `~/.ai-wrapped/`，删掉这个文件夹没有影响。

## 发布和排行榜

报告页上只有一个主按钮「生成我的排名」。点了之后才会上传报告的公开部分，你会拿到一个永久链接，并出现在 `xwrapped.net/ai` 的排行榜上，能看到自己在 token、折算金额、AI 工时、提问数、最长连续这几个榜的名次。「上榜」默认勾选，不想上榜就先取消勾选，照样能拿到链接。点按钮之前什么都不上传。名字、称号和数字公开；项目名和口头禅只有你勾选才上传。`~/.ai-wrapped/uid` 里有一个随机编号，让榜上只保留你最新的一份。随时可以在同一个浏览器里下榜或删除。

## 不用 Claude Code 和 Codex？

[`prompts/`](prompts) 里有一段可以直接贴进 ChatGPT 或 Claude 网页版的提示词，按它记得的对话写一份纯文字的简版。

## 开发

```
npm test
```

测试只用合成的记录。支持 macOS 和 Linux；Windows 理论上可用，还没实测。

## 协议

MIT
