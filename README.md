# Byrne · AI 年报

把一年里的 AI 用量画成一条流线。沿着下方的日柱找到忙碌的一天，看看当时用的工具和模型，再把这一年存成一张图。

![年报示例有 1.85 亿 Tokens 和 186 个活跃日，流线与每日用量柱共用日期轴。](docs/preview.jpg)

[桌面长页](docs/long-page.jpg) · [手机长页](docs/mobile.jpg) · [分享图对照](docs/posters.jpg) · [项目进展](docs/README.md) · [MIT 许可证](LICENSE)

## 生成自己的年报

打开网站就能操作虚构示例。点月份看每天的用量，点「模型数量」直接看逐月对比。所有内容都在一页里。

1. 在网站点「生成我的年报」，选年份，复制提示词。
2. 将它发给保存记录那台电脑上的本机助手，例如 Codex 或 Claude Code。
3. 助手下载并校验本站提供的独立启动器。统计完成后，浏览器直接打开个人年报。

使用正式构建提供的独立启动器时，电脑上只需 Node.js 22.18+ 和支持 `graph` 的 Tokscale，无需项目源码、pnpm 或手动选择文件。**本机报告只打开一次**，刷新或结束查看后需重新生成。Neko 应用内的按钮还在计划中。

默认只分析用量。选中「额外分析本机输入用词」后，启动器还会统计 Claude Code 和 Codex CLI 的输入历史，姓名和项目名可能出现在词表中。详见[本机运行与数据范围](docs/local-report.md)。

## 分享图片

在「分享」中选择光谱或纸本、横版或竖版，可加署名、突出总量或高峰占比。关闭每日数据后会改用固定纹理，隐藏具体日期和走势。图片不含费用和用词。浏览器支持时还可以复制图片或使用系统分享。公开报告链接仍待开发。

## 本地体验与开发

开发推荐使用 [Node.js 24](.nvmrc) 和 [package.json](package.json) 指定的 pnpm。克隆仓库后运行以下命令，可以预览带独立启动器的完整网站。

```sh
git clone https://github.com/JS-banana/Byrne.git
cd Byrne
pnpm install --frozen-lockfile
pnpm build
pnpm preview
```

打开终端显示的本机地址。只想离线看示例时，用浏览器打开 `dist/index.html`。要修改界面，运行 `pnpm dev`。在源码目录可直接运行 `pnpm report --demo` 验证本机交接，或在装有 Tokscale 的电脑上用 `pnpm report --year 2026` 生成个人报告。

参与开发时先运行 `pnpm hooks:install` 启用本仓库的 Git 钩子。日常可用 `pnpm format` 整理格式，用 `pnpm check:fast` 检查代码、类型和单测。首次做完整验证时执行以下命令。

```sh
pnpm exec playwright install chromium webkit
pnpm check
pnpm test:webkit
```

[贡献与工程规范](CONTRIBUTING.md) · [CI 运行记录](https://github.com/JS-banana/Byrne/actions/workflows/ci.yml) · [产品方案](docs/product.md) · [工程与发布](docs/architecture.md) · [合成摘要](docs/examples/leap-day.json) · [开发上下文](AGENTS.md)

## 许可证

Byrne 采用 [MIT 许可证](LICENSE)。分发时请保留版权和许可声明。第三方组件与字体沿用各自的许可证，详见[组件声明](src/third-party.txt)和 [Geist 字体许可](src/fonts/Geist-OFL.txt)。
