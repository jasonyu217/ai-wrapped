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
| 封面 | 年度称号和统计区间 |
| 总量 | AI 真正在干活的小时数，按一天 8 小时折成上班天数；提问条数、token、按 API 价折算的金额 |
| 节奏 | 每日格子图、活跃天数、最长连续、最常在几点、最晚的一次 |
| 作品 | 项目数、增删的代码行数 |
| 工作方式 | 放手去干还是每步确认、打断次数、子代理、常用工具 |
| 工具占比 | 提问在 Claude Code 和 Codex 之间怎么分，用了哪些模型 |
| 口头禅 | 说谢谢、说请、说脏话、说「还是不行」、说「继续」的次数 |
| 名场面 | 最晚的一夜、最拼的一天、缠斗最久的一场 |
| 称号卡 | 年度称号，可以保存图片、发布链接 |

没有数据的页面自动跳过。数字全部来自你自己的记录，称号和评语也只许引用其中已有的数字。

## 数字怎么算

- **上班天数**：AI 真正在干活的时间除以 8 小时。两次动作之间隔了超过 15 分钟的空档不算，几个子代理同时干活也只算一份时间。
- **折算金额**：用掉的 token 按 API 公开价格算出来的钱。订阅用户并没有实付这么多。
- **工具占比**：你在每个工具里提问的条数各占多少。
- **统计区间**：你电脑上今年最早的一条记录到今天。Claude Code 默认 30 天后删除本地记录。在 `~/.claude/settings.json` 里加上 `"cleanupPeriodDays": 400`，明年就能留住一整年。

## 读哪些文件

| 工具 | 位置 | 环境变量 |
|---|---|---|
| Claude Code | `~/.claude/projects` | `CLAUDE_CONFIG_DIR` |
| Codex | `~/.codex/sessions`、`~/.codex/archived_sessions` | `CODEX_HOME` |

只读，不修改也不删除任何记录。结果和缓存放在 `~/.ai-wrapped/`，删掉这个文件夹没有影响。

## 不用 Claude Code 和 Codex？

[`prompts/`](prompts) 里有一段可以直接贴进 ChatGPT 或 Claude 网页版的提示词，按它记得的对话写一份纯文字的简版。

## 开发

```
npm test
```

测试只用合成的记录。支持 macOS 和 Linux；Windows 理论上可用，还没实测。

## 协议

MIT
