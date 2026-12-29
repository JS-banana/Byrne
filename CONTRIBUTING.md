# 维护 Byrne

[项目进展](docs/README.md) · [模块边界与构建](docs/architecture.md) · [本机摘要协议](docs/local-report.md) · [CI 记录](https://github.com/JS-banana/Byrne/actions/workflows/ci.yml)

## 准备开发环境

项目用 [`.nvmrc`](.nvmrc) 指定开发和构建的 Node.js 主版本，最低运行版本见 [package.json](package.json) 的 `engines`。使用 `packageManager` 指定的 pnpm。首次克隆后执行以下命令。若已配置自己的 Git 钩子，先核对本仓库的 `core.hooksPath`。

```sh
pnpm install --frozen-lockfile
pnpm hooks:install
pnpm exec playwright install chromium webkit
```

本地预览用 `pnpm dev`。需要验证独立启动器时，先运行 `pnpm build`，再运行 `pnpm preview`。开发工作无需本机使用记录或 Tokscale。

## 修改和验证

| 时机                 | 命令               | 预期结果                                                     |
| -------------------- | ------------------ | ------------------------------------------------------------ |
| 整理改动             | `pnpm format`      | 写入格式与 Biome 安全修复，提交前检查差异                    |
| 开发中               | `pnpm check:fast`  | 只读格式与 lint、Next 类型生成、严格类型检查、Node 单测通过  |
| 提交前               | `pnpm check`       | 快速检查、完整构建、交付物校验和 Chromium 桌面与窄屏回归通过 |
| 涉及触控、画布或分享 | `pnpm test:webkit` | 在同一构建上验证移动端操作与绘制效果                         |
| 单独核对已构建的产物 | `pnpm test:build`  | 下载副本、摘要、离线模板、脚本策略与输入失败路径通过         |

- [Biome](biome.json) 负责 TypeScript、JavaScript、CSS 和 JSON，[Prettier](.prettierignore) 负责 Markdown、HTML 和 YAML。两空格缩进，目标行宽 100，代码用单引号和按需分号。锁文件交给 pnpm 管理。
- 两个入口复用报告与海报模块。新增逻辑先确定属于输入校验、聚合还是渲染。在逻辑旁补 `*.test.ts`，涉及浏览器行为时在 [tests](tests) 下补真实交互。源码与下载版共用[本机交接测试](tests/local-report.ts)。
- 使用[合成样本](docs/examples/leap-day.json)。本机采集只在启动端执行。日志、截图、提交、PR 和构建产物中均不得出现用户历史、个人报告或临时会话地址。不要把输入放进静态资源目录。
- 更新依赖时同时审查清单和锁文件的变化。更新 Next 前先看已安装版本的 `node_modules/next/dist/docs/`，保留 [AGENTS.md](AGENTS.md) 中自动维护的两段规则。更新 Playwright 后重新安装浏览器。

## 提交和审查

从最新 `main` 创建短分支。用 Conventional Commits 描述单一改动，例如 `fix(report): 修正闰日定位` 或 `test(launcher): 覆盖非法摘要`。批量排版与逻辑变更分开提交。

```sh
git status --short
git diff --cached --stat
git diff --cached --check
```

[`pre-commit`](.githooks/pre-commit) 检查跟踪范围、空白和本次提交涉及的文件，不自动改写或暂存代码。[`commit-msg`](.githooks/commit-msg) 检查提交信息。若文件被强制加入，运行 `git ls-files -ci --exclude-from=.gitignore` 在本机核对。移除误暂存的文件时可用 `git restore --staged -- <路径>`，保留工作区内容。

按 [PR 模板](.github/pull_request_template.md) 写清影响范围和验证结果。合并前查看 [Verify](.github/workflows/ci.yml) 中的 `workflows` 和 `check` 两个任务。主分支推送、PR 与手动触发均会执行，普通分支推送可通过 PR 检查。CI 在 Linux 上检查工作流、提交范围、冻结安装、两种浏览器和最低 Node 运行版本。只读访问仓库，不自动发布网站或上传报告。

[Dependabot](.github/dependabot.yml) 每周检查固定到提交 SHA 的 GitHub Actions。合并前核对上游版本和实际 CI 结果。项目依赖、Node、pnpm 与 actionlint 的升级单独审查。
