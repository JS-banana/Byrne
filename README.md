<div align="center">
  <img src="src/app/icon.png" width="84" alt="Byrne 的蓝色河豚图标">
  <h1>Byrne</h1>
  <p>在本机生成 AI 编程年报，沿着时间轴回看每天的 Token 用量。</p>
  <p>
    <a href="#生成自己的年报"><strong>生成自己的年报</strong></a> ·
    <a href="docs/long-page.jpg">桌面长图</a> ·
    <a href="docs/mobile.jpg">手机长图</a>
  </p>
</div>

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/overview-mobile.jpg">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/preview.jpg">
  <img src="docs/readme/timeline.webp" width="100%" alt="Byrne 示例年报。全年用量 1.85 亿个 Token，活跃 186 天。浅色年轮与横向流线展示同一份用量，指针标出 3 月 17 日的高峰。">
</picture>

**3 月用量最高，6 月最活跃。** 在这份示例里，3 月的活跃天数只有 6 月的一半，Token 用量却接近 6 月的两倍。

年轮外圈的彩色弧线越长，当月用量越大。点「逐月回放」能依次看到每个月的总量和记录天数。想看高峰前后的变化，可以切到[流线](docs/readme/wave.jpg)。点击图表锁定日期，在两种视图间切换仍能找到这一天。手机上可以横拖选日、上下滑动阅读。图表右上角可暂停整页动效。

在[用量构成](docs/readme/composition.jpg)里，五层颜色分别对应输入、输出、缓存读取、缓存写入和推理。越厚的层占比越大。点任意一层，查看这一类的含义。

点开 3 月 17 日的明细，当天的用量全部来自 Claude Code。再按月对比各个工具的活跃天数，会发现上半年最常用的是 Claude Code，7 月到 10 月则是 Codex。

## 生成自己的年报

在保存使用记录的电脑上准备好 Node.js 22.18+ 和 pnpm 12.30.1。[下载源码](https://github.com/JS-banana/Byrne/archive/refs/heads/main.zip)并解压后，在项目目录运行以下命令。

```sh
pnpm install
pnpm build:offline
```

用浏览器打开 `dist/index.html` 即可体验示例。这一步只用虚构数据。

要查看自己的用量，还需要支持 `graph` 命令的 [Tokscale](https://github.com/junhoyeo/tokscale)。安装后，在同一目录运行下面的命令，年份可以替换。

```sh
pnpm report --year 2026
```

Byrne 会在本机离线汇总用量，自动在浏览器中打开年报。**刷新或结束查看后，需要重新生成。**

默认只统计用量。想看看自己常说哪些话，可以在命令末尾加上 `--words`。这会读取 Claude Code 和 Codex CLI 的本机输入历史，词表可能包含人名或项目名。详见[数据与隐私](docs/local-report.md)。

## 把这一年存成海报

示例页选「示例海报」，个人报告选「分享海报」。试着把「总用量」切换成「高峰占比」。在这份示例中，全年用了 1.85 亿个 Token，**其中 51% 集中在 23 天里**。

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/posters-mobile.jpg">
  <img src="docs/posters.jpg" width="100%" alt="同一份示例年报的海报对照图，依次为浅色年轮、深色光谱和纸本。隐藏每日用量后，固定纹理替代了真实走势。">
</picture>

年轮、光谱和纸本都可以导出横版或竖版 PNG。少量记录或含跨日汇总时，提供光谱和纸本。海报不含费用、常用词句、工具名和模型名。取消勾选「显示每日用量图」还能隐藏具体日期和走势。关闭面板再打开时，本次选择和署名仍在。刷新或结束查看后清空。

## 参与开发

[贡献指南](CONTRIBUTING.md) · [项目进展](docs/README.md) · [工程架构](docs/architecture.md)

Byrne 采用 [MIT 许可证](LICENSE)。[第三方组件](src/third-party.txt)和 [Geist 字体](src/fonts/Geist-OFL.txt)沿用各自的许可证。
