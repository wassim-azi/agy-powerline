# 如何给 Antigravity CLI 添加状态栏

Antigravity CLI（`agy`）可以运行你指定的命令来绘制状态栏。在 `~/.gemini/antigravity-cli/settings.json` 的 `statusLine` 中设置好命令后，agy 会在每次刷新时运行它，通过标准输入传入会话 JSON，并显示命令的输出。最简单的做法是运行 `npx agy-powerline`，然后重启一次 agy。不确定自己是否需要自定义状态栏？请看[agy 内置状态栏与自定义状态栏对比](../../guides/antigravity-vs-native-statusline.md)（英文）。

- [一条命令完成设置](#一条命令完成设置)
- [`statusLine` 设置](#statusline-设置)
- [命令会收到什么数据](#命令会收到什么数据)
- [自己编写状态栏](#自己编写状态栏)
- [检查是否正常工作](#检查是否正常工作)
- [常见问题](#常见问题)

## 一条命令完成设置

你需要 Node.js 20 或更新版本以及 agy。

```bash
npx agy-powerline
```

它会把状态栏脚本复制到 `~/.agy-powerline`，在 agy 的 `settings.json` 中添加 `statusLine` 配置项，并打开带实时预览的编辑器，方便你选择预设、布局和主题。替换任何内容前都会先询问，并保留 `settings.json` 的备份。重启一次 agy 以读取新设置。每一步的详细说明见[初始化时会做什么](../../install.md#what-init-does)（英文）。

你也可以在 agy 内部将 agy-powerline 作为插件安装，让它的安装技能帮你运行 `init`（[在 agy 内安装](../../install.md#install-from-inside-agy-plugin)，英文）。

## `statusLine` 设置

`statusLine` 需要将 `type` 设为 `command` 并指定要运行的 `command`（另外还有可选的 `enabled`、`padding` 和 `stack_with_default`）。Google 在 [Status line customization](https://antigravity.google/docs/cli/statusline) 中说明了全部属性。Antigravity 会展开 `command` 开头的 `~`，但在不同 shell 和 Windows `cmd /c` 下，使用完整路径最稳妥。

```json
{
  "statusLine": {
    "type": "command",
    "command": "'/home/you/.agy-powerline/statusline.sh'"
  }
}
```

- **macOS 和 Linux：** 命令通过 `sh -c` 运行，因此可能包含空格的路径要加引号。`init` 会指向启动器 `statusline.sh`，它负责启动 Node，即使你升级或卸载了安装时使用的 Node，它仍能从 `PATH` 中找到可用的 Node。
- **Windows：** agy 通过 `cmd /c` 运行命令。请指向一个 `.cmd` 文件，并且不要给路径加引号：`"command": "C:/Users/you/.agy-powerline/statusline.cmd"`。
- **在 agy 内：** `/statusline <command>` 用于设置，`/statusline`（或 `on`/`enable`、`off`/`disable`）用于开关，`/statusline delete`（或 `/statusline reset`）用于切回内置状态栏。

`init` 还可以保留 agy 自己的状态栏并在其下方绘制（`--stack`），或者在上方留出空行（`--padding <n>`）。各系统的具体命令见[手动设置](../../install.md#setting-it-up-by-hand)（英文）。

## 命令会收到什么数据

每次刷新时，命令会从 stdin 收到一个 JSON 对象，包括模型、上下文窗口、配额、目录、Agent 状态、终端宽度等。例如：

```json
{
  "model": { "id": "Gemini 4 Hydrogen (High)", "display_name": "Gemini 4 Hydrogen (High)" },
  "context_window": { "context_window_size": 1048576, "used_percentage": 10.42 },
  "quota": {
    "gemini-5h": { "remaining_fraction": 0.979, "reset_in_seconds": 17042 }
  },
  "terminal_width": 198
}
```

目前见过的所有字段、类型和示例见[Payload 参考](../../payload.md)（英文）。

## 自己编写状态栏

任何能读取 stdin 并输出文本的程序都可以。下面是一个用 Node.js 写的最小示例：

```js
let input = "";
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  const data = JSON.parse(input || "{}");
  const left = data.quota?.["gemini-5h"]?.remaining_fraction;
  const quota = typeof left === "number" ? ` · 5h ${Math.round(left * 100)}% left` : "";
  console.log(`${data.model?.display_name ?? "agy"}${quota}`);
});
```

因为 agy 每次刷新都会运行它，需要注意这些事项：

- **把所有字段都当作可选的。** 当前没有发生的事情，对应的字段往往会直接缺失，而不是为空。
- **快速退出，不要崩溃。** 遇到异常输入时输出简短内容（或什么都不输出），不要打印堆栈跟踪。
- **不要直接输出原始 payload 文本。** 分支名和标题可能带有终端控制字符，应先过滤掉。
- **保持快速。** 每次刷新都启动外部程序会拖慢 agy；能缓存的尽量缓存。运行超过 5 秒会被 agy 终止。

如果你不想自己写，agy-powerline 已经处理好这些问题，并自带主题、布局和编辑器。

## 检查是否正常工作

```bash
npx agy-powerline doctor
```

`doctor` 会检查安装情况，用示例 JSON 运行已配置的命令，并显示输出和耗时。想在不打开 agy 的情况下预览状态栏，可运行 `npx agy-powerline render --demo`。如果状态栏没有出现，请查看[故障排查](troubleshooting.zh-CN.md)。

## 常见问题

### agy 的状态栏设置在哪里？

在 `~/.gemini/antigravity-cli/settings.json`（Windows 为 `%USERPROFILE%\.gemini\antigravity-cli\settings.json`）的 `statusLine` 下。`npx agy-powerline` 会替你设置并保留原文件备份。

### agy 多久运行一次状态栏命令？

根据 [Google 文档](https://antigravity.google/docs/cli/statusline)，每当 Agent 状态变化时运行一次，频率最高每 300 ms 一次。每次都会通过标准输入传入会话 JSON。

### 为什么我的状态栏不显示了？

agy 会终止运行超过 5 秒的命令；连续失败 30 次后，会在当前会话的剩余时间里停止运行该命令。修复命令后，在 agy 中输入 `/statusline enable`。`npx agy-powerline doctor` 会用示例 JSON 运行已配置的命令并显示输出与耗时。

### 自定义状态栏在 Windows 上能用吗？

可以。agy 通过 `cmd /c` 运行命令，因此要指向 `.cmd` 文件且路径不要加引号。`npx agy-powerline` 会自动生成这个 `.cmd` 启动器，在 cmd 和 PowerShell 中都能工作。

### 我可以同时保留 agy 的内置状态栏吗？

可以。在 `statusLine` 中设置 `"stack_with_default": true`，agy 就会在内置状态栏下方显示你的命令输出。`npx agy-powerline init --stack` 会按这种方式配置。也可参考[agy 内置状态栏与自定义状态栏对比](../../guides/antigravity-vs-native-statusline.md)（英文）。
