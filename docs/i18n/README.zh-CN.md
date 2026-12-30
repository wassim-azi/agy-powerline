<div align="center">

# agy-powerline

[English](../../README.md) | **简体中文** | [日本語](README.ja.md) | [Français](README.fr.md) | [Español](README.es.md) | [한국어](README.ko.md) | [Deutsch](README.de.md)

[![Version](https://img.shields.io/npm/v/agy-powerline.svg)](https://www.npmjs.com/package/agy-powerline)
[![Downloads](https://img.shields.io/npm/d18m/agy-powerline.svg?cacheSeconds=86400)](https://www.npmjs.com/package/agy-powerline)
[![CI](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml/badge.svg)](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#隐私与安全)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> 本文译自英文版 [README](../../README.md)，可能落后于英文版；如有出入，以英文版为准。详细文档（[`docs/`](../)）仅提供英文版。

**为 Google Antigravity CLI（`agy`）打造的快速、可配置的状态栏。**

<p align="center">
  <img src="../../assets/screenshots/hero-dark.png" alt="agy 提示符下方 dark-neon 主题的三行 Classic 状态栏：模型、上下文与缓存命中率、git 分支；带节奏标记的 Gemini 5h/7d 配额、费用、会话时长、内存和版本；已用完的 Anthropic 5h/7d 配额，进度条已满并以红色结尾" width="900">
</p>

<details>
<summary>浅色主题（light-sky）</summary>

<p align="center">
  <img src="../../assets/screenshots/hero-light.png" alt="同一状态栏在浅色窗口中使用 light-sky 主题" width="900">
</p>

</details>

一眼看到当前模型、带节奏标记和耗尽预测的 Google Gemini（Helium、Hydrogen、Neon、Carbon）和 Anthropic（Claude、Sonnet）配额、上下文窗口、Token 与费用、智能体状态、git 分支等信息。在交互式编辑器中挑选组件、主题、布局和整条状态栏的设置。一条命令即可安装，零依赖。

</div>

## 为什么选择 agy-powerline？

| 特性                 | 你能获得什么                                                                                                                                                  | 了解更多                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 配额节奏与预测       | 节奏标记让你一眼看出 5h 或 7d 配额能否撑到重置，`forecast` 还会显示按当前速度何时耗尽                                                                         | [配额指南](../guides/antigravity-quota.md) · [计算器](https://agy-powerline.com/quota-calculator/) |
| 多提供商配额         | 并排显示 Google Gemini（Helium、Hydrogen、Neon、Carbon）和 Anthropic（Claude、Sonnet）的 5h 与 7d 配额，可显示剩余量或已用量                                  | [Payload 参考](../payload.md#quota-buckets)                                                        |
| 上下文、Token 与费用 | 上下文窗口用量（也可对照压缩上限）、会话 Token 与缓存命中率、今天及 7 天或 30 天内的 Token 用量，以及预估费用，并支持预算提醒                                 | [组件](../configuration.md#widgets) · [用量与费用](../guides/antigravity-usage-and-cost.md)        |
| 智能体状态           | 智能体正在做什么（包括等待你批准的工具）、子智能体与后台任务、排队中的消息、审批模式和沙箱                                                                    | [Payload 参考](../payload.md)                                                                      |
| 带链接的 git         | 分支、改动、领先/落后、worktree 与 stash，可点击链接直达文件夹、分支和提交页面，并支持 fish 风格缩短长路径                                                    | [组件选项](../configuration.md#widget-options)                                                     |
| 主题与布局           | 涵盖 `pills`、`lines` 和 `classic` 三种布局的 24 款 WCAG AA 主题（含深色、浅色及色盲友好配色），另有渐变和 9 种进度条样式                                     | [主题画廊](https://agy-powerline.com/themes/)                                                      |
| 编辑器与设置         | `npx agy-powerline` 打开支持鼠标操作、撤销、示例场景与终端宽度预览、只读 Usage 标签页的分栏实时预览编辑器，并提供 19 项整条状态栏设置。浏览器配置器中同样可用 | [设置](https://agy-powerline.com/settings/) · [网页配置器](https://agy-powerline.com/configure/)   |
| 安全与隐私           | 零运行时依赖、无网络请求、无遥测，自动备份 `settings.json`                                                                                                    | [安全说明](../../SECURITY.md)                                                                      |
| 跨平台支持           | 支持 Windows、macOS、Linux 和 WSL，内置诊断工具（`doctor`）                                                                                                   | [安装说明](../install.md) · [故障排查](guides/troubleshooting.zh-CN.md)                            |

## 安装

需要 [Node.js](https://nodejs.org/) 20+ 和 [Antigravity CLI](https://antigravity.google/docs/cli/overview)。支持 Windows、macOS、Linux 和 WSL（[WSL 说明](../install.md#wsl)）。

```bash
npx agy-powerline             # 安装状态栏并打开编辑器
agy                           # 启动 Antigravity
```

在终端中运行 `npx agy-powerline` 会自动安装脚本（或在保留现有配置的同时更新旧版本脚本）、在备份后写入 `settings.json`，并立即打开带实时预览的编辑器。完成后请重启一次 `agy`。用于脚本或自动化安装时，可使用 `npx agy-powerline init --yes`。详情：[安装说明](../install.md)。

<details>
<summary>截图：真实 agy 会话中的状态栏（Windows Terminal）</summary>

<p align="center">
  <img src="../../assets/screenshots/windows.png" alt="Windows Terminal 中 agy 输入框下方的 agy-powerline：上方是一段简短对话，下方是三行的 Pills 状态栏" width="850">
</p>

</details>

### 在 agy 内部安装

agy-powerline 也是一个包含六个技能的 agy 插件。添加插件后，在 `agy` 会话中运行其安装技能，它会自动为你运行 `init` 和 `doctor`：

```text
agy plugin install https://github.com/wassim-azi/agy-powerline
/agy-powerline-setup
```

完成后请重启一次 `agy`。详情：[插件安装方式](../install.md#install-from-inside-agy-plugin)。

#### 插件技能

使用 `agy plugin install https://github.com/wassim-azi/agy-powerline` 安装一次插件后，即可在 `agy` 会话中通过斜杠命令（例如 `/agy-powerline-setup`）或自然语言调用任意技能：

| 技能                                                                             | 用途                                                                               | 适用场景                                             | 示例请求                                                                |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------- |
| [`agy-powerline-setup`](../../skills/agy-powerline-setup/SKILL.md)               | 安装或更新状态栏并配置 `settings.json`                                             | 首次安装、升级或开启 ASCII 模式                      | `/agy-powerline-setup`, "将 agy-powerline 配置为我的状态栏。"           |
| [`agy-powerline-customize`](../../skills/agy-powerline-customize/SKILL.md)       | 切换主题、预设、布局、胶囊端点、渐变或导出/导入配置                                | 外观定制、切换小组件或分享配置                       | `/agy-powerline-customize`, "切换到浅色主题。", "使用 compact 预设。"   |
| [`agy-powerline-troubleshoot`](../../skills/agy-powerline-troubleshoot/SKILL.md) | 诊断并修复状态栏不显示、配置无效、Node/npm 异常、Nerd Font 图标缺失及系统/WSL 问题 | 状态栏停止工作、显示方框或报错时                     | `/agy-powerline-troubleshoot`, "我的状态栏不工作了。", "修复我的配置。" |
| [`agy-powerline-usage`](../../skills/agy-powerline-usage/SKILL.md)               | 汇总今日、7 天、30 天和 90 天 Token 用量、缓存命中率、模型占比及估算 API 费用      | 历史 Token 统计与估算 API 费用报告（Node.js 22.13+） | `/agy-powerline-usage`, "今天用了多少 Token？", "哪个模型花费最多？"    |
| [`agy-powerline-quota`](../../skills/agy-powerline-quota/SKILL.md)               | 查看 Gemini 与第三方 5 小时/每周配额、重置倒计时、节奏标记、耗尽预测及配额小组件   | 实时剩余配额、耗尽预测及配额小组件配置               | `/agy-powerline-quota`, "还剩多少配额？", "配额能撑到重置吗？"          |
| [`agy-powerline-diagnostics`](../../skills/agy-powerline-diagnostics/SKILL.md)   | 对 Node、安装文件、配置、`settings.json` 与启动器执行结构化只读健康检查            | 完整安装检查或生成诊断报告                           | `/agy-powerline-diagnostics`, "运行健康检查。", "生成诊断报告。"        |

或者把下面这段话粘贴到 `agy` 会话中：

```text
Install the agy-powerline statusline. First run `npx agy-powerline render --demo`, show me its first line, and ask whether I see rounded shapes and icons or boxes, `?` or blanks. If I see boxes, add `--ascii` to the next command. Then run `npx agy-powerline init --yes` and tell me to restart agy.
```

`--yes` 会跳过 agy 无法回答的确认提示，并在备份 `settings.json` 后替换已有的 `statusLine`。

如果终端没有 Nerd Font，可以在安装时用 `npx agy-powerline init --yes --ascii` 开启 ASCII 模式，也可以之后在 `npx agy-powerline` 中按 `i` 打开 `Settings` 开启。

<p align="center">
  <img src="../../assets/demo.gif" alt="agy-powerline 交互式编辑器：输入 cost 添加会话费用，预览预设并用 / 筛选主题，实时对比 Pills、Lines 与 Classic 布局，在 Settings 中查看进度条样式，并在 Usage 标签页中将用量仪表盘从 7 天切换到 90 天" width="850">
</p>

## 自定义

`npx agy-powerline` 会打开一个带有状态栏实时预览的编辑器。用 `←` `→` 在 Widgets、Presets、Themes、Layout、Powerline、Settings 和 Usage 之间切换，`↑` `↓` 移动，Enter 选择，`q` 保存并退出。每个界面的按键都显示在底部；完整列表见 [Configuration](../configuration.md#configurator-keys)。

更喜欢浏览器？可以[在浏览器中定制状态栏](https://agy-powerline.com/configure/)并实时预览，然后下载或导入配置。用 `npx agy-powerline export --link` 可以分享你的状态栏。

正在运行的 `agy` 会在下次刷新时应用更改。

### 用量仪表盘

`npx agy-powerline usage`（或编辑器中的 Usage 标签页，`u`）根据本地 agy 对话显示你的 Token 用量和预估费用：今天、7 天和 30 天、按模型统计、7、14、30 或 90 天的明细、155 天的活动热力图，以及你在用量小组件上设置的预算。该命令还会显示从已安装的 agy 获取的当前 5h/7d 配额（`agy usage --json`，`--no-quota` 可跳过）。agy-powerline 本身不建立任何网络连接。

<p align="center">
  <img src="../../assets/screenshots/usage.png" alt="agy-powerline 用量仪表盘：显示 Token、预估费用和缓存命中率的 Today、Last 7d 和 Last 30d 卡片；显示 Gemini 和第三方模型当前 5h/7d 配额及本周期费用的 Quotas 卡片；并排的 Models 卡片和 90 天用量明细；GitHub 风格的活动热力图旁边是显示预算和节奏的 Highlights 卡片" width="850">
</p>

### 预设

从一个预设开始，再按需调整：

| 预设      | 显示内容                                                                   |
| --------- | -------------------------------------------------------------------------- |
| `default` | 模型、上下文、git；第二行显示 5h 和 7d 配额及重置时间                      |
| `compact` | 单行：简短模型名、最紧张的配额、上下文 %、git                              |
| `minimal` | 单行：简短模型名和 git；上下文 % 和配额仅在达到阈值时显示                  |
| `agent`   | 智能体状态、子智能体、标题、模式、沙箱；模型、上下文 %、产物、最紧张的配额 |
| `git`     | 项目、分支、worktree、stash；文件数、改动行数、提交                        |
| `tokens`  | 上下文 Token、会话输入/输出 Token、缓存命中率；今天和 7 天的 Token         |
| `quotas`  | 套餐和模型；5h 和 7d 配额并排显示，下方显示第三方配额                      |
| `full`    | 全部：会话、项目和 git；上下文、Token 和缓存；两组配额                     |

也可以从[现成配置](../guides/statusline-configs.md)开始：针对常见工作方式的 8 个完整状态栏，每个都附有在配置器中打开的链接和一行导入命令。

### 主题

| 终端背景   | 主题                                                                                                                                                                                                                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 深色       | `dark-aurora`（默认）、`dark-ocean`、`dark-ember`、`dark-forest`、`dark-neon`、`dark-mono`、`dark-dracula`、`dark-onyx`、`dark-tokyo-night`、`dark-catppuccin-macchiato`、`dark-catppuccin-frappe`、`dark-catppuccin-mocha`、`dark-nord`、`dark-rose-pine`、`dark-gruvbox`、`dark-everforest` |
| 浅色       | `light-paper`、`light-sky`、`light-sunset`、`light-cream`、`light-gruvbox`、`light-tokyo-night`                                                                                                                                                                                               |
| 色盲友好   | `colorblind-dark`、`colorblind-light`                                                                                                                                                                                                                                                         |
| 自定义颜色 | `custom`（[方法](../configuration.md#custom-theme)）                                                                                                                                                                                                                                          |

可在[主题画廊](https://agy-powerline.com/themes/)中或用 `npx agy-powerline theme --gallery` 预览所有主题。若想让每行呈现平滑渐变色，可添加渐变：`npx agy-powerline gradient <name>`，支持 `aurora`、`sunset`、`ocean`、`forest`、`neon`、`candy`、`rainbow`、`mono` 或自定义颜色（[方法](../configuration.md#gradients)）。

### 布局

**Pills**（默认）：powerline 风格的胶囊。可选圆角、尖角、斜角或平直形状，也可以在行与行之间留一个空行。

<p align="center">
  <img src="../../assets/screenshots/pills-dark.png" alt="agy-powerline 的 Pills 布局，dark-aurora 主题：模型、上下文与缓存命中率、git 分支；Gemini 5h 配额（带节奏标记和重置时间）、今日费用、会话时长和 Anthropic（Claude/Sonnet）5h 配额；Gemini 7d 配额和重置时间、内存、版本和 Anthropic（Claude/Sonnet）7d 配额" width="850">
</p>

<details>
<summary>浅色终端</summary>

<p align="center">
  <img src="../../assets/screenshots/pills-light.png" alt="agy-powerline 的 Pills 布局，浅色终端上的 light-paper 主题" width="850">
</p>

</details>

**Lines**：以纯彩色文本显示相同的信息。

<p align="center">
  <img src="../../assets/screenshots/lines-dark.png" alt="agy-powerline 的 Lines 布局，深色终端上的 dark-aurora 主题" width="850">
</p>

<details>
<summary>浅色终端</summary>

<p align="center">
  <img src="../../assets/screenshots/lines-light.png" alt="agy-powerline 的 Lines 布局，浅色终端上的 light-paper 主题" width="850">
</p>

</details>

**Classic**：用 `|` 分隔的纯彩色文本，进度条为方块，例如 `███░│░░░░░`。

<p align="center">
  <img src="../../assets/screenshots/classic-dark.png" alt="agy-powerline 的 Classic 布局，深色终端上的 dark-aurora 主题，ramp 样式进度条" width="850">
</p>

<details>
<summary>浅色终端</summary>

<p align="center">
  <img src="../../assets/screenshots/classic-light.png" alt="agy-powerline 的 Classic 布局，浅色终端上的 light-paper 主题" width="850">
</p>

</details>

### 状态栏语言

状态栏自身的文字（`重置`、`剩余`、`上下文` 等标签）可以显示为简体中文：

```sh
npx agy-powerline init --language zh-CN
```

也可以在 `statusline.config.json` 中设置 `"language": "zh-CN"`（或在交互式编辑器中按 `i` 打开 `Settings`）。模型名、分支名等来自 agy 的内容会按原文显示，`2h 47m` 的时间单位保持英文缩写以控制宽度。命令行输出与交互式编辑器界面保持英文。详情见[语言设置文档](../configuration.md#language)。

## 组件

| 组件                                                             | 显示内容                                                                                     |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `model`                                                          | 当前使用的模型                                                                               |
| `clock`                                                          | 当前本地时间（12/24 小时制在 `clock` 下设置）                                                |
| `fiveHourBar`、`weeklyBar`                                       | 以进度条显示 5h / 7d 剩余配额，带[节奏标记](../configuration.md#quota-pace-marker)           |
| `fiveHourPct`、`weeklyPct`                                       | 以百分比显示 5h / 7d 剩余配额                                                                |
| `fiveHourReset`、`weeklyReset`                                   | 距配额重置的时间，或重置时刻                                                                 |
| `quota`                                                          | 最接近用完的配额及其重置时间                                                                 |
| `thirdPartyFiveHour`、`thirdPartyWeekly`                         | 第三方模型的配额                                                                             |
| `context`、`contextPct`、`contextTokens`                         | 已用的上下文窗口：进度条、百分比或 Token 数                                                  |
| `git`                                                            | 分支、未提交的更改以及领先/落后的提交数                                                      |
| `gitChanges`、`gitFiles`、`gitSha`、`gitStash`、`gitWorktree`    | 新增与删除的行数、暂存/修改/未跟踪/冲突的文件数、提交 ID、stash 数、关联的 worktree          |
| `project`、`cwd`                                                 | 项目文件夹、当前文件夹                                                                       |
| `agent`、`agentState`、`plan`、`sandbox`、`artifacts`、`version` | 当前智能体、智能体状态（含确认标志）、套餐、沙箱、产物、CLI 版本                             |
| `tasks`、`queue`                                                 | 正在运行的子智能体、后台任务和排队等待的用户消息                                             |
| `mode`                                                           | 审批模式（如 accept-edits）和 Vim 模式                                                       |
| `title`                                                          | 对话标题                                                                                     |
| `sessionId`                                                      | 当前会话 ID（默认显示前 8 位，设置 `"full": true` 可显示完整 ID）                            |
| `sessionTime`                                                    | 当前活跃对话开始以来的时长                                                                   |
| `totalTokens`、`cost`、`cacheHit`、`cacheRead`、`cacheCreate`    | 会话 Token 数、估算费用（USD）和提示缓存使用情况                                             |
| `tokensToday`、`tokensWeek`、`tokensCycle`、`tokensMonth`        | 今天、过去 7 天滚动窗口、当前配额周期和过去 30 天的 Token 用量（所有对话，Node 22.13+）      |
| `costToday`、`costWeek`、`costCycle`、`costMonth`                | 今天、过去 7 天滚动窗口、当前配额周期和过去 30 天的估算费用（USD，本地费率表，Node 22.13+）  |
| `ram`                                                            | 本机已用内存                                                                                 |
| `os`                                                             | agy 运行的操作系统：Windows、macOS、Linux 或 WSL                                             |
| `host`                                                           | 来自操作系统的当前用户与短主机名（`alex@devbox`）                                            |
| `customText`、`env`、`exec`                                      | 你自己的文本、环境变量，或 [shell 命令](../configuration.md#shell-command-widget-exec)的输出 |

没有内容可显示的组件会自动隐藏。组件可以更改颜色、重命名、更换图标、去掉标签，或设置自己的告警阈值：见 [Configuration](../configuration.md)。

## 命令

| 命令                                               | 作用                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------ |
| `npx agy-powerline`                                | 安装（如有需要）、更新旧脚本并打开编辑器                                       |
| `npx agy-powerline init [--yes]`                   | 安装或更新状态栏（支持 `--preset`、`--yes` 等）                                |
| `npx agy-powerline preset <name>`                  | 应用预设（`--list` 查看全部）                                                  |
| `npx agy-powerline theme <name>`                   | 切换主题（`--list`、`--gallery`）                                              |
| `npx agy-powerline gradient <name>`                | 为每行应用渐变配色（`--list`、`off`）                                          |
| `npx agy-powerline layout <pills\|lines\|classic>` | 切换布局                                                                       |
| `npx agy-powerline caps <style>`                   | 切换胶囊形状：`round`、`angled`、`slanted`、`flat`                             |
| `npx agy-powerline export [file\|--link]`          | 将配置保存到文件，或生成可分享的配置链接（`--link`）                           |
| `npx agy-powerline import <file\|link>`            | 显示变更内容后从文件或分享链接加载配置（`--merge`）                            |
| `npx agy-powerline usage [7d\|14d\|30d\|90d]`      | 查看本地 Token 与估算费用面板（今日、7 天、30 天、按模型、明细、热力图、预算） |
| `npx agy-powerline doctor`                         | 检查安装并说明问题所在                                                         |
| `npx agy-powerline report`                         | 生成保护隐私的错误报告                                                         |
| `npx agy-powerline uninstall [--delete]`           | 从 agy 中移除（`--delete` 会同时删除其文件）                                   |
| `npx agy-powerline render --demo`                  | 用示例数据打印状态栏                                                           |

任何命令加上 `--help` 即可查看其选项。如需在 Node.js 中以编程方式集成或查看 JSON Schema（`require("agy-powerline")`），请参阅 [Programmatic API](../api.md)。

## MCP 服务器

如需通过 Model Context Protocol（MCP）以只读方式访问状态栏配置、组件与主题目录、本地用量历史记录以及不启动子进程的安装诊断信息，可使用可选的 stdio 服务器包 [`agy-powerline-mcp`](../../mcp/README.md)。[How to add an MCP server to Antigravity CLI](../guides/antigravity-cli-mcp-servers.md) 介绍了将其添加到 agy 的具体步骤。该服务器已在官方 MCP Registry 中登记为 `io.github.wassim-azi/agy-powerline-mcp`，并收录于 [Glama](https://glama.ai/mcp/servers/wassim-azi/agy-powerline)。

## 更新

```bash
npx agy-powerline init --yes   # 安装新版本的脚本
npx agy-powerline doctor       # 检查一切是否为最新
```

你的设置会被保留。更新后请重启 `agy`。

## 故障排查

请先运行 `npx agy-powerline doctor`：它会检查安装，并告诉你如何修复发现的问题。常见问题以及如何报告错误：[故障排查](guides/troubleshooting.zh-CN.md)。

## 隐私与安全

- **无网络请求，无遥测。** 所有信息都来自 agy 传给状态栏的数据、`.git` 和你的操作系统。唯一的对外链接是交互式编辑器中的 `g`，它会在浏览器中打开 GitHub 页面。CI 中的测试会在每次改动时检查：状态栏不加载任何网络模块、不使用任何网络函数，并且只以 `protocol.allow=never` 运行 git。
- **你的设置是安全的。** `init` 和 `uninstall` 会备份 `settings.json`，并拒绝编辑无法解析的文件。
- **你不添加，就不会运行任何命令。** 除了用于统计领先/落后提交数以及所添加 git 组件的文件和行数的快速 `git` 调用外，状态栏只会运行你自己配置的 `exec` 组件。
- **零运行时依赖**，通过 CI 发布并附带 [npm provenance](https://docs.npmjs.com/generating-provenance-statements)。

完整说明：[SECURITY.md](../../SECURITY.md)。

## 参与贡献

欢迎贡献。请先阅读 [CONTRIBUTING.md](../../.github/CONTRIBUTING.md)（环境搭建、架构、添加组件或主题）和 [Code of Conduct](../../.github/CODE_OF_CONDUCT.md)。Pull request 请提交到 `main` 分支。在 [GitHub issues](https://github.com/wassim-azi/agy-powerline/issues) 中报告错误，或在 [Discussions](https://github.com/wassim-azi/agy-powerline/discussions) 中分享想法和反馈。

感谢所有贡献者：

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yatharth2soni"><img src="https://avatars.githubusercontent.com/u/238868599?v=4&s=128" width="64" height="64" alt="Yatharth Soni"/><br /><sub><b>Yatharth&nbsp;Soni</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dannyward630"><img src="https://avatars.githubusercontent.com/u/71604164?v=4&s=128" width="64" height="64" alt="Danny Ward"/><br /><sub><b>Danny&nbsp;Ward</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yoreva-01"><img src="https://avatars.githubusercontent.com/u/195282707?v=4&s=128" width="64" height="64" alt="Yusuf Orçan"/><br /><sub><b>Yusuf&nbsp;Orçan</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yuefdev"><img src="https://avatars.githubusercontent.com/u/120668197?v=4&s=128" width="64" height="64" alt="Yusuf Efe"/><br /><sub><b>Yusuf&nbsp;Efe</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/hiyouwhatsapp"><img src="https://avatars.githubusercontent.com/u/89997383?v=4&s=128" width="64" height="64" alt="hiyouwhatsapp"/><br /><sub><b>hiyouwhatsapp</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dharamdan01"><img src="https://avatars.githubusercontent.com/u/188893946?v=4&s=128" width="64" height="64" alt="dharamdan01"/><br /><sub><b>dharamdan01</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Ashuge11"><img src="https://avatars.githubusercontent.com/u/210247942?v=4&s=128" width="64" height="64" alt="Ashvini Sundge"/><br /><sub><b>Ashvini&nbsp;Sundge</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://www.unkletayo.dev/"><img src="https://avatars.githubusercontent.com/u/48031746?v=4&s=128" width="64" height="64" alt="Adetayo Akinsanya"/><br /><sub><b>Adetayo&nbsp;Akinsanya</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/rahul05ranjan"><img src="https://avatars.githubusercontent.com/u/11793455?v=4&s=128" width="64" height="64" alt="Rahul"/><br /><sub><b>Rahul</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Logic769"><img src="https://avatars.githubusercontent.com/u/78853392?v=4&s=128" width="64" height="64" alt="Logic769"/><br /><sub><b>Logic769</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Cat441"><img src="https://avatars.githubusercontent.com/u/173510439?v=4&s=128" width="64" height="64" alt="Cat441"/><br /><sub><b>Cat441</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Echokovo"><img src="https://avatars.githubusercontent.com/u/147175121?v=4&s=128" width="64" height="64" alt="Echokovo"/><br /><sub><b>Echokovo</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/panda361"><img src="https://avatars.githubusercontent.com/u/35888512?v=4&s=128" width="64" height="64" alt="panda361"/><br /><sub><b>panda361</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/ezherulutas"><img src="https://avatars.githubusercontent.com/u/113838177?v=4&s=128" width="64" height="64" alt="ezherulutas"/><br /><sub><b>ezherulutas</b></sub></a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

如果 agy-powerline 对你有用，点个 ⭐ 能帮助更多 agy 用户发现它。

## 社区与友链

- [LINUX DO](https://linux.do) — 开源与开发者交流社区

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=wassim-azi/agy-powerline&type=Date)](https://star-history.com/#wassim-azi/agy-powerline&Date)

## 许可证

[MIT](../../LICENSE) © Wassim AZI
