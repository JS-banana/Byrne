# 重构方案 · 同一份年报，两个运行入口

[项目进展](README.md) · [产品与交互](product.md) · [摘要协议和启动器](local-report.md)

目标是让统计程序专注于采集，让网站独立决定怎样讲述一年的数据。当前保留一个 pnpm 项目、一个 React 报告组件树和三件交付物。分发需求不同，统计口径、页面和海报保持一致。

## 已完成的迁移

| 原有实现 | 现有边界 | 保留或变化的理由 |
| --- | --- | --- |
| 纸山封面、导入页、章节页与评审原型的四个标签 | [App](../src/App.tsx) 管理页头、对话框和收尾，[AiReport](../src/reports/ai/AiReport.tsx) 顺序排布正文 | 用户直接读完整报告，点图只更新选中项和焦点 |
| 浏览器选文件、拖入原始记录、Worker 分析 | [本机启动器](../scripts/launcher.mjs) 调用已安装工具或接收标准输入，[session](../src/session) 校验交接 | 移除网页采集路径。旧格式解析兼容性保留在数据层和测试中，未暴露为文件入口 |
| 多份演示脚本各自定义数字 | [data](../src/data) 校验输入，[reportFor](../src/report.ts) 负责年、月、日与分类聚合，[language](../src/language.ts) 处理词句 | 原有统计和边界测试继续复用，虚构数据只在 [example](../src/example.ts) 生成 |
| 只适用于样例的图形与文案 | [flow](../src/reports/ai/flow) 计算日期轴和绘图，[details](../src/reports/ai/details) 负责每日与排名 | 宽窄屏共用视图数据。趋势、对比、事件和单位按输入计算 |
| 旧海报与词云导出 | [share](../src/share) 按可见范围生成文案和图形，再编码两种风格的 PNG | 先裁剪字段再绘制。预览与下载使用同一份 Blob，修改隐私选项立即废弃旧预览 |
| 项目配置分散 | [package.json](../package.json)、[Biome](../biome.json)、[Git 钩子](../.githooks/commit-msg)、[CI](../.github/workflows/ci.yml) | 将本地与 CI 检查收敛到同一条命令 |

本机保留迁移前源码、配置、测试与旧截图快照 `docs/archive/return-yearbook-0.2.0.tar.gz`，以及历轮视觉评审 `docs/proposal/`。两者由 Git 忽略，构建、测试与当前文档均可脱离它们。要查旧版时解压到新目录，避免覆盖工作区。

## 两条运行路径

```text
Next 静态示例    src/app/page.tsx → Example → App
                                                ↘
                                          reportFor → AiReport → Share
                                                ↗
本机报告         数据源 → 启动器 → 离线 HTML → src/main.tsx → App
```

- **公开示例**由 Next 静态导出。演示用词构建时计算一次，避免客户端分词差异。正式构建不嵌入任何用户数据。开发入口仅用于调试。
- **本机报告**有两个启动入口。[源码入口](../scripts/open-report.mjs)读本地离线构建，[独立入口](../scripts/portable.mjs)携带同一份离线 HTML。两者共享参数、校验、采集与会话逻辑，通过一次性的本机响应传递，接收端再次校验并移除数据节点。直接双击未填充的离线版可看示例。错误的交接必须提示失败。结束查看卸载本次报告。
- **依赖方向**为入口组装数据和 UI，展示组件读取聚合结果，统计函数与协议不依赖 React。Node 文件访问仅在启动端执行。[通用控件](../src/ui.tsx) 只负责焦点和对话框。[品牌](../src/brand.ts) 与 [基础样式](../src/style.css) 由两端共享，领域样式放在各自模块。
- **状态归属**为 App 管理当前对话框，AiReport 只在多个区段间共享日期和比较对象。比较指标、词句选择和分享设置由对应组件管理。切换局部筛选不会重挂整份报告。日期和明细不写入搜索参数。

## 从构建到首次运行

1. Vite 先生成 `dist/index.html`。离线内容包括字体、图标、界面、第三方声明和脚本策略。额外的外部资源会令构建失败。
2. [启动器构建](../scripts/build-launcher.mjs)将 HTML 作为字符串和 Node 入口打包为 `.yearbook/byrne.mjs`。产物限一个文件，运行时依赖仅允许 Node 内置模块。
3. [静态示例](../src/app/page.tsx)读取这一份产物计算 SHA-256。[构建后处理](../scripts/seal.mjs)将其原样放进 `out/byrne.mjs`，并将离线 HTML 放入 `out/yearbook.html`。
4. [提示词](../src/session/prompt.ts)取当前安全来源或本机预览地址，不复制页面参数或临时会话路径。Agent 按提示核对下载文件。摘要在本机处理。校验值和下载物来自同站，只用于匹配产物版本和发现传输变化。
5. [浏览器测试](../tests/launcher.spec.ts)点击下载，独立计算校验值，在临时目录执行下载物并核对合成报告。开发站、直接打开的离线示例不分发远程启动器。

## 后续按什么顺序重构

| 顺序 | 工作和边界 | 完成条件 |
| --- | --- | --- |
| 1 · 无源码的个人入口 | 独立程序和提示词已完成。接下来在目标域名验证首次下载、缓存更新和旧页面遇到新版本时的恢复。再做跨平台实机测试 | 没有本仓库和 Neko 的电脑可以凭一句提示词打开报告。上下游不兼容时明确提示，无需找文件 |
| 1 · Neko 联调，可与分发并行 | Neko 在总览选择年份，通过本机适配器发送 v1 摘要。网页不读 Neko 的数据库 | 同一数据从应用和本机适配器打开，逐日、总量和费用覆盖一致。切年份、切时区、带单日筛选、跨闰日都要复核 |
| 2 · 公开作品链接 | 单独定义公开字段和发布通道。分享面板先选字段和有效期，展示访客预览，再主动发布。公开渲染器只读获准的快照，提供撤销和过期处理 | 跨设备核对网页、预览图和元数据。关闭日图后响应中也无日期序列。撤销生效，服务不可用时本机仍可出图 |
| 3 · GitHub 年报 | 第二种报告真正落地时，提取两种报告共有的年份、授权说明和分享层。新增独立的 GitHub 输入协议、聚合和页面，AI 的规则仍留在 AI 模块 | 两份报告分别能生成并导出，才加入类型切换。切换数据源不能改变另一份报告的指标或授权 |

**Neko 接口决策**　从 Neko 的 `Core/Usage.swift` 中的 `Snapshot.days` 出发，按所选自然年、全部客户端、无单日聚焦构建 `Core/Report.swift` 的 `Report`，从 `rows` 产生逐日摘要。超过 62 天时 `points` 会转为按月聚合，无法还原日柱。覆盖范围、时区、汇总记录和缺价信息随摘要交接。应用按钮建议放在 `App/UI/Dashboard.swift` 的用量总览。本项目只实现了接收端，联调前需在当时的 Neko 版本上复核。

## 日常开发与验证

先按[快速开始](../README.md)安装。测试使用合成数据，不依赖本机历史或已安装的 Tokscale。

| 命令 | 检查范围 |
| --- | --- |
| `pnpm dev` | 启动本机 Next 开发页面 |
| `pnpm format` / `pnpm lint` | Biome 写入整理 / 只读检查。两空格、100 列、单引号 |
| `pnpm test` / `pnpm typecheck` | Node 单测 / Next 类型生成与 TypeScript 严格检查 |
| `pnpm build:offline` | Vite 生成一个内联字体、图标、脚本和样式的 HTML |
| `pnpm build:launcher` | 先打包离线版，再生成独立 Node 启动器 |
| `pnpm build` / `pnpm preview` | 离线与启动器构建、Next 静态导出、脚本哈希与下载副本 / 预览 `out/` |
| `pnpm test:e2e` | 对已经构建的产物运行 Chromium，测试会在本机使用 4178 端口 |
| `pnpm check` | 依次运行 lint、test、typecheck、build、test:e2e。首次先运行 `pnpm exec playwright install chromium` |
| `pnpm test:webkit` | 在现有构建上单独检查手机触控、图层和海报。首次先运行 `pnpm exec playwright install webkit` |

**Git**　新克隆可执行 `git config --local core.hooksPath .githooks` 启用提交检查。使用 Conventional Commits，例如 `fix(report): 修正闰日定位`。风格整理和统计口径变动宜分开审查。提交前核对 `git status --short`，真实记录、生成物和本机评审资料不得混入。CI 配置在推送和 PR 时执行锁文件安装、提交信息校验、完整检查与手机 WebKit 回归。

**交付与回退**　静态站从域名根目录提供同一次构建的完整 `out/`，保留 `byrne.mjs` 和内联脚本原文以匹配 [构建策略](../scripts/seal.mjs)。离线版只需 `dist/index.html`。公开站和离线版均限制脚本连接，未来发布服务需要单独设计权限边界。发布时记录提交、摘要版本、启动器和静态产物。兼容时恢复上一个构建，协议变化时连同启动器一起回退并在本机重新生成。
