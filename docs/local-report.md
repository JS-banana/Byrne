# 本机报告 · 启动器与 ai-usage v1

[项目进展](README.md) · [重构方案](architecture.md) · [可运行的合成摘要](examples/leap-day.json)

用户在保存记录的电脑上把「生成我的年报」里的提示词交给 Agent。Agent 只需运行本机命令，启动器会打开浏览器。公开网页无法自行访问本机记录。正式构建提供独立的 Node 启动器，使用人无需项目源码。Neko 原生按钮仍待对接。

## 网站使用者

1. 选择年份与是否额外分析输入词句，点「复制提示词」。也可以展开查看实际内容。复制不会启动采集。
2. 在保存记录的电脑上，将提示词发给本机助手。当前需要 Node.js 22.18+、支持 `graph` 的 Tokscale 和能启动浏览器的桌面会话。缺少工具时，提示词要求先说明官方安装方式，征得用户同意后再安装。
3. 助手从当前站点下载独立启动器并比对 SHA-256。下载需能访问本站，运行阶段将 Tokscale 限定为离线模式。请只使用信任的来源。校验值不一致时停止执行、刷新示例页取得新提示词。
4. 本机浏览器直接打开年报。结束查看或刷新后需重新生成，建议先保存分享图。不要将临时地址发给助手或他人。

只有正式构建的 HTTPS 页面和回环地址预览提供独立提示词。直接打开离线 HTML 和 `pnpm dev` 使用源码提示词。分发前可运行 `pnpm build` 和 `pnpm preview` 验证整条路径。无桌面环境时，请在本人电脑上执行重试命令。若系统无法自动打开浏览器，可在本人可见的终端中使用 `--no-open`，不要让助手回传地址。

## 开发与适配

先按[快速开始](../README.md)安装。修改页面、图表或协议后重新构建。源码命令使用 `pnpm build:offline` 生成的网页，独立命令使用 `pnpm build:launcher` 生成的 `.yearbook/byrne.mjs`，运行时不需要项目目录。将下表的 `pnpm report` 换成 `node byrne.mjs` 即可使用相同参数。

| 命令 | 输入与用途 |
| --- | --- |
| `pnpm report --demo` | 仅使用内置虚构示例，验证本机自动打开流程 |
| `pnpm report --year 2026` | 通过 PATH 上已有的 Tokscale 汇总指定自然年，年份可替换 |
| `pnpm report --year 2026 --words` | 在上一步基础上明确启用本机用词统计 |
| `pnpm report --stdin` | 供受信任的统计程序管道传入单份 UTF-8 JSON 摘要 |
| `pnpm report --help` | 打印用法。三个生成模式互斥，均可另加 `--no-open` 手动打开一次性地址 |

开发时可用以下命令复现个人报告。重定向只用于合成测试，用户界面无需选文件。

```sh
pnpm build:offline
pnpm report --stdin < docs/examples/leap-day.json
```

该样本标记为 Neko 来源，用于验证协议。期望看到 2024 年 2 月 29 日、12,500 Tokens、1 个活跃日、缺少定价。三月及以后不可选，用词和里程碑段落都不出现。

## 数据怎样进入页面

1. [启动器](../scripts/launcher.mjs) 先检查离线模板。年报模式执行 `tokscale graph --offline --year YYYY --no-spinner`，等待上限 120 秒。以现有 [graph 适配器](../src/session/sources.ts) 可解析的输出为准，版本不兼容需在采集端处理。默认把覆盖程度记为未知。工具的离线选项说明见 [Tokscale 文档](https://github.com/junhoyeo/tokscale/blob/main/docs/offline.md)。离线数据源可能缺少远端记录和定价。
2. [校验器](../src/session/summary.ts) 只重建认可的字段，再把摘要编码到内存中的 HTML 副本。原始对话、路径、账户等不作为协议字段。Base64 只是传输编码。磁盘中的 `dist/index.html` 保持原样。
3. 临时服务只在 `127.0.0.1` 的随机端口响应一次匹配路径的 GET，请求成功交付后关闭，未打开则 60 秒超时。响应指定不缓存和不发送来源。地址不含数据，拿到地址的本机程序仍可能抢先访问。请勿在日志、聊天或分享中粘贴它。
4. [离线入口](../src/main.tsx) 读取并移除摘要节点，清理临时路径，重新校验后挂载报告。页面没有写入站点持久存储的步骤。结束查看会移除报告。刷新、过期或退出后要重新生成。浏览器扩展、截屏、另存网页和剪贴板仍可能保留信息。

## 字段约定

以 [parseSummary](../src/session/summary.ts)、[validateUsage](../src/data/usage.ts) 和[校验测试](../src/session/summary.test.ts) 为准。只传统计需要的最少字段。示例见 [leap-day.json](examples/leap-day.json)。

| 字段 | v1 规则 |
| --- | --- |
| `schemaVersion`、`kind` | 数字 1、字符串 `ai-usage` |
| `source` | `name` 为 `neko` 或 `tokscale`，`adapterVersion` 为数字 1 |
| `period` | `year` 为四位整数，`start` 和 `end` 为同一自然年内的 YYYY-MM-DD，包含两端。可附有效的 `timeZone`，保留生产端的日历日期 |
| `period.coverage` | `full` 表示所报范围完整，`partial` 表示已知缺失，`unknown` 表示无法核实。覆盖待核对与缺价是两个独立状态 |
| `daily[]` | 每项以 `date + client + model` 唯一定位。各行不得超出范围。工具和模型使用可公开展示的简短名称 |
| 每行的五项用量 | `input`、`output`、`cacheRead`、`cacheWrite`、`reasoning` 必填且互不重复。填非负安全整数，五项相加为该行总量 |
| 每行可选信息 | `usd` 为非负美元金额，缺失或 null 表示未知。`requests`、`unpriced`、`aggregates` 为请求、缺价请求和汇总记录数。提供缺价数时需同时提供请求数且金额状态一致 |
| `totalTokens` | 可选的顶层核对值，提供时必须与全部明细相加的结果一致 |

最多 10 万行，客户端和模型类别合计最多 1,024 种。标准输入、采集输出和编码前的交接内容分别有 32 MiB 上限。空数据、全零、重复键、主版本不支持或总量不符均会中止，不回退为示例。

## 用词与分享的界限

`--words` 只适用于 `--year`。启用后，[本机分析](../src/session/history.ts) 从 `~/.claude/history.jsonl` 和 `~/.codex/history.jsonl` 中可用的普通文件读取输入。按本机时区统计，同一条中同一词句只计一次。合计上限 128 MiB，单行上限 8 MiB。缺一份历史仍可使用另一份。环境无法阻止跟随符号链接、数据损坏或没有足够的重复词句时，可去掉该选项重试。

只将通过[词句校验](../src/session/terms.ts)的候选词句与计数交给页面。短句和关键词各最多 50 项。筛选不保证排除姓名或项目名。隐藏只作用于当前视图。标准输入不能附带用词分析，海报也不包含词句。没有公共链接服务，本机一次性地址不能用作发布链接。
