# 故障排查

- [先运行 `doctor`](#先运行-doctor)
- [常见问题](#常见问题)
- [报告 bug](#报告-bug)
- [捕获 payload](#捕获-payload)

## 先运行 `doctor`

```bash
npx agy-powerline doctor
```

它会检查安装情况而不做任何修改。它会输出平台（含 WSL 标记）、Node 二进制路径、安装目录、配置文件路径、settings 文件路径、已配置的 `statusLine.command`、启动器调用的 Node（`launcher node`）、`$TERM` / `$COLORTERM` 与颜色深度，并运行一次字形测试（`  󰊤 ⚡ 💻 🌿 ⏳ 💾`）。

然后它会报告：终端里设置了 `AGY_POWERLINE_DISABLE`（作为提示；实时检查会在不带该变量的情况下运行）、WSL 上的 Windows 版 Node、找不到 Node 的启动器、保存的 Node 已不存在（如果启动器改用 `PATH` 中的 Node，则只显示警告）、过时的已安装脚本（修复：`npx agy-powerline init --yes`）、缺少 `statusline.js`、命令与当前安装不匹配、缺少 `statusLine.command`、`statusLine.enabled` 被设为 `false`，以及（在 Windows 上）会导致启动命令出错的安装目录名。它还会以警告形式（不会导致检查失败）列出状态栏无法使用并跳过的设置（未知组件与设置、`used` 或 `remaining` 之外的 `budgetMode`、超出 0–100 的 `showAbove` / `showBelow`、未知的 `bucket`）、无效的 `overage` 值和无效的 `pricing` 项。最后，它会用示例 JSON 运行已配置的命令，并显示第一行输出与耗时。

## 常见问题

- **`'agy' is not recognized as an internal or external command`（Windows）或 `agy: command not found`：** Google Antigravity CLI（`agy`）尚未安装，或其目录不在 shell 的 `PATH` 中。安装 `agy` 后打开一个新终端，在 Windows 上运行 `where.exe agy`（在 macOS、Linux 和 WSL 上运行 `which agy`）检查。如果找不到 **`npx` / `node`**，或升级 Node 后状态栏本身停止工作，请看下面关于 Node 的条目并运行 `npx agy-powerline doctor`。
- **图标乱码（方块或问号）：** 终端字体没有 Nerd Font 字形。请安装 [Nerd Font](https://www.nerdfonts.com/)，或在编辑器（`npx agy-powerline`）的 Settings 标签页（`i`）中开启 **ASCII mode**。详见[终端设置](../../configuration.md#terminals-ascii-mode-colors-narrow-windows)（英文）。
- **升级或删除 Node 后状态栏消失**（nvm、fnm、Volta、Homebrew、重装等）：启动器会优先使用 `init` 运行时的那个 Node（Homebrew 会使用跟随 `brew upgrade` 更新的 `opt` 或 `bin` 链接），找不到时再使用 `PATH` 中的第一个 `node`。只有在 agy 的 `PATH` 里完全没有 Node，或启动器出现之前的旧安装仍在直接调用 Node 时，状态栏才会变空（`doctor` 会指出这一点）。运行一次 `npx agy-powerline` 保存当前的 Node，然后重启 `agy`。`doctor` 会在 `launcher node` 下显示启动器使用的 Node。详见[初始化时会做什么](../../install.md#what-init-does)（英文）。
- **判断是 agy 还是状态栏的问题：** 用 `AGY_POWERLINE_DISABLE=1 agy` 启动 agy（PowerShell：`$env:AGY_POWERLINE_DISABLE = "1"; agy`）。如果关掉状态栏后问题仍在，则来自 agy。详见[单次会话隐藏状态栏](../../configuration.md#hide-the-bar-for-one-session)（英文）。
- **更新后状态栏没有变化：** 运行 `npx agy-powerline init --yes`，然后重启 `agy`。详见[升级](../../install.md#upgrading)（英文）。
- **`[agy-powerline: invalid statusline.config.json, showing defaults]`：** 配置文件有 JSON 错误（常见原因是末尾多了逗号）。在你修复或删除该文件之前，状态栏会使用默认值，`doctor` 会打印具体错误。交互式编辑器（`npx agy-powerline`）、`import` 以及 `theme`/`gradient`/`layout`/`preset`/`caps` 命令在修复前都会拒绝保存，`export` 也会拒绝用默认值代替它导出，因此你的组件配置绝不会被覆盖。
- **`init` 拒绝编辑 `settings.json`：** 文件不是纯 JSON（含注释、尾随逗号等）。请修复它，或手动添加 `statusLine` 条目：详见[手动设置](../../install.md#setting-it-up-by-hand)（英文）。
- **Windows：状态栏无法启动：** 安装目录路径可能包含 `&`、`(`、`^`、`,`、`;` 或 `=`。详见[初始化时会做什么](../../install.md#what-init-does)（英文）。
- **`agy` 中出现 `⚠ Statusline disabled after 30 consecutive failures.`：** Antigravity 会把状态栏刷新限制在最高每 300 ms 一次，终止运行超过 5 秒的命令，并在连续失败 30 次后于当前会话剩余时间里禁用自定义状态栏。运行 `npx agy-powerline doctor` 查看失败原因（修复损坏的 Node 路径或过慢的 `exec` 命令），然后在 `agy` 中运行 `/statusline enable`。
- **Token 或费用组件不显示，或 `npx agy-powerline usage` 提示需要 Node.js 22.13+：** 它们使用 Node 内置的 `node:sqlite` 读取 agy 的对话数据库，需要 Node.js 22.13 或更新版本；在更旧的 Node 上它们会隐藏，`doctor` 也会提示。刚安装完时，在所有对话至少被读取过一次之前它们也会保持隐藏，以免显示偏低的总数。agy 正在写入的对话可能会在某次读取时被跳过；运行 `npx agy-powerline usage --refresh` 可全部重读。详见[查看 Antigravity 的 Token 用量与费用](antigravity-usage-and-cost.zh-CN.md)。
- **演示模式显示的组件在实时状态栏里没有：** `render --demo` 使用的是示例数据。像 `sandbox`、`artifacts`、`tasks` 这样的组件在真实会话中要等存在沙箱、产物或后台任务时才会显示。
- **`3P 5h`（`thirdPartyFiveHour`）在预览/演示中出现，但在 `agy` 中不显示：** 当该 bucket 未启用时（常见于 `3p-weekly` 为 `0%`），Antigravity 会发送 `quota["3p-5h"].disabled: true`，你可以用 `AGY_POWERLINE_DEBUG=1` 确认。在 `thirdPartyFiveHour` 上开启 **Show disabled**（`"showDisabled": true`）可显示原始 payload 值；或在 Settings（`i`）中开启 **Zero 5h when 7d is 0%**（`"zeroFiveHourWhenWeeklyEmpty": true`），在对应的 7 天配额为 `0%` 时显示 `0.0% rem`。

## 报告 bug

agy-powerline 会在你的电脑上保留一个很小的**问题日志** `~/.agy-powerline/agy-powerline.log`，方便 bug 报告说明真正出了什么问题。它从不向任何地方发送数据：只有你自己附加文件时，它才会离开你的电脑。

```bash
npx agy-powerline report              # 打印报告
npx agy-powerline report -o report.md # 或写入文件以便附加
```

请先阅读它：它是纯文本，包含的全部内容都列在下面。然后把它粘贴到 [GitHub issue](https://github.com/wassim-azi/agy-powerline/issues) 或直接附加文件。

**报告包含的内容**

- agy-powerline 遇到的**问题**：崩溃、损坏的配置、无法读取的 payload、超过 1 秒未到达的 payload、刷新过慢（超过 750 ms，附带当时启用的组件 ID）、`exec` 超时和 `git` 超时。每类问题只列一次，并记录次数、错误类型、涉及的 agy-powerline 自身代码行，以及 agy-powerline、Node 和 Antigravity 的版本号。
- **你的系统**：操作系统与版本、CPU 型号与线程数、总内存与已用内存、安装盘剩余空间、平均负载、终端类型与颜色支持、shell 名称，以及 Node 是否包含完整的区域设置数据。
- **你的设置**：已安装脚本是否与 CLI 一致、Antigravity 是否指向当前安装、配置是否有效、布局、主题、powerline 样式、开关选项以及组件 ID 列表。

**报告绝不包含的内容**：你的姓名、用户名或主机名；任何文件或目录路径；邮箱、会话或对话 ID、Antigravity 的模型文本或 Token 数；分支名、工作目录或远程 URL；`exec` 命令或其输出；自定义文本或标签；IP 或网络详情；时区或区域设置。错误消息在写入前会清除任何像路径、邮箱、URL、IP 地址或令牌的内容，JSON 错误只保留行号和列号。

日志最多保留 200 条（256 KB）。相同问题的重复最多每分钟计数一次。`npx agy-powerline report --clear` 可清空日志，`uninstall --delete` 会将其删除。

**关闭日志**：在 `statusline.config.json` 中设置 `"log": false`，或在环境中设置 `AGY_POWERLINE_LOG=0`（即使配置文件本身损坏也生效）。

`npx agy-powerline doctor --markdown` 会打印更简短的诊断表；它会把你的主目录显示为 `~`。

## 捕获 payload

要捕获 Antigravity 发给状态栏的 JSON，请设置 `AGY_POWERLINE_DEBUG=1`：

```bash
# Windows PowerShell:
$env:AGY_POWERLINE_DEBUG="1"

# macOS / Linux:
export AGY_POWERLINE_DEBUG=1
```

下次 Antigravity 刷新状态栏时，payload 会保存到 `~/.agy-powerline/last-payload.json`，并在每次刷新时覆盖上一次的内容（完成后请取消设置该变量）。`render --dump-payload <file>` 或 `AGY_POWERLINE_DUMP_PAYLOAD=<file>` 可保存到其他位置；相对路径的 `AGY_POWERLINE_DUMP_PAYLOAD` 会放在安装目录中，绝不会写入你的项目。

该文件可以安全地附加到 issue：它只保留状态栏用到的字段（模型、配额、Token、上下文、Agent 状态、计数器、版本）。你的邮箱、会话和对话 ID 绝不会写入，路径会替换为 `/home/user/project` 等占位符，分支名和对话标题会替换为保持宽度的占位符，Antigravity 将来新增的字段在 agy-powerline 使用前也不会写入。本地回放命令：

```bash
cat ~/.agy-powerline/last-payload.json | npx agy-powerline render
```
