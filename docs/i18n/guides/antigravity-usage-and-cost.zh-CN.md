# 查看 Antigravity 的 Token 用量与费用

要查看 Antigravity 用量，在终端运行 `npx agy-powerline usage`：它会按模型、按天显示你今天、本周、本配额周期和 30 天内用掉的 Token 及估算费用，旁边是实时的 5 小时和每周配额上限。只看配额上限的话，`agy usage` 就能显示。

Antigravity CLI（`agy`）会在本地记录每个对话，包括每次回复的 Token 数和模型。`agy-powerline usage` 汇总这些本地数据（并按公开 API 标价估算花费），再向你安装的 `agy` 查询实时配额上限（`agy usage --json`），结果显示在一个终端仪表盘、编辑器的 Usage 标签页（`u`）和状态栏组件中。读取 Token 是只读的，全程在你的电脑上离线进行；只有 `npx agy-powerline usage` 会向本地 `agy` 查询实时配额（`--no-quota` 可关闭）。

- [用量仪表盘](#用量仪表盘)
- [每张卡片显示什么](#每张卡片显示什么)
- [实时配额与配额周期](#实时配额与配额周期)
- [在状态栏显示 Token 和费用](#在状态栏显示-token-和费用)
- [设置预算](#设置预算)
- [费用如何估算](#费用如何估算)
- [导出为 JSON 或 CSV](#导出为-json-或-csv)
- [它读取什么，需要什么](#它读取什么需要什么)
- [常见问题](#常见问题)

## 用量仪表盘

在任何终端里运行：

```bash
npx agy-powerline usage        # 最近 90 天
npx agy-powerline usage 7d     # 或 14d、30d、90d
```

同一个仪表盘也是交互式编辑器（`npx agy-powerline`）的 Usage 标签页（`u`）：按 Enter 在 7、14、30、90 天之间切换，按 `r` 重新读取对话。

<p align="center">
  <img src="../../../assets/screenshots/usage.png" alt="agy-powerline 用量仪表盘：Today、Last 7d 和 Last 30d 卡片显示 Token、估算费用和缓存命中率；Quotas 卡片显示 Gemini 与第三方的实时 5 小时和每周配额以及本周期花费；Models 卡片旁是 90 天用量明细；活动热力图旁是含预算与节奏的 Highlights" width="850" height="577">
</p>

## 每张卡片显示什么

- **Today、Last 7d 和 Last 30d**：Token 总量、估算费用、输入与输出，以及缓存命中比例（提示中 agy 从缓存读取的部分）。
- **Models**：每个模型一行，显示该窗口内的 Token、占比和费用。agy 提供的模型即使这段时间没用也会以淡色列出。Google 已下线的模型（Gemini 4 Argon 和 Gemini Flash 系列）没有单独一行，但它们的 Token 仍计入总量。
- **用量明细**：7 或 8 行，让卡片保持简短：7 天时每天一行，14、30、90 天时分别每 2、4、12 天一段，并标注日期。`--weekly` 和 `--monthly` 改为按自然周或自然月分组。
- **活动热力图**：按星期显示最近 155 天，分五档深浅，并显示当前和最长连续天数，以及最活跃的星期几。`--heatmap` 改为按所选窗口绘制。
- **Quotas**（仅 `usage` 命令）：agy 报告的账户 5 小时和每周配额，以及本配额周期的用量。见[实时配额与配额周期](#实时配额与配额周期)。
- **Highlights**：你的预算及其使用比例，然后是日均用量、每百万 Token 的费用、最忙的一天和活跃天数。

## 实时配额与配额周期

`npx agy-powerline usage` 还会向你安装的 agy 查询账户配额（`agy usage --json`，需要 agy 1.5.22 或更新版本并已登录），显示在总量下方的 **Quotas** 卡片中：Gemini 与第三方、5 小时与每周。宽终端里排成网格（每个提供方一列，5 小时配额在每周配额上方），窄终端里每项一行。画法和状态栏的配额进度条一样（拉伸到卡片宽度），显示剩余比例（设置 `"quotaMode": "used"` 时显示已用比例）、节奏标记和距离重置的时间。当前不适用的配额（例如每周配额用完后的第三方 5 小时配额），以及窗口尚未开始的满额配额，会显示为一行淡色文字（5 小时窗口从你的第一个请求开始）。颜色跟随你的主题和 `thresholds.quotaWarn` / `thresholds.quotaCrit`。

根据每周配额的重置时间，它也能算出当前配额周期，即那次重置前的 7 天。所以卡片最后有 **This cycle**：周期开始以来的 Token 和估算费用（与 `tokensCycle`、`costCycle` 组件的总量相同），以及这是哪项配额的周期。在这两个组件之一上设置 `bucket` 可以指定周期；否则就是该窗口内你用得最多的模型所属的配额组。`tokensCycle` 或 `costCycle` 上的 `budget` 会和其他预算一起显示在 Highlights 里。

- agy 用你的登录信息向 Google 服务器查询：agy-powerline 本身不建立任何连接。最多等待 5 秒；在终端里，等待时会显示一行淡色的「Asking agy for your quotas…」。
- 如果 agy 没有安装、版本太旧、没有及时响应或查询失败（已退出登录、离线），卡片会用一行说明，仪表盘其余部分照常显示。
- `--no-quota` 完全不调用 agy。`--csv` 也从不调用它。
- 只有命令会调用 agy：编辑器的 Usage 标签页不显示配额，也从不启动 agy。

## 在状态栏显示 Token 和费用

每个总量也是一个组件，所以工作时状态栏可以显示它。在编辑器的 Widgets 标签页（`a`）或 `~/.agy-powerline/statusline.config.json` 里添加：

| 组件                       | 显示范围                            |
| -------------------------- | ----------------------------------- |
| `tokensToday`、`costToday` | 今天（按你的时区）                  |
| `tokensWeek`、`costWeek`   | 最近 7 天                           |
| `tokensCycle`、`costCycle` | 当前 7 天配额周期（从重置时间算起） |
| `tokensMonth`、`costMonth` | 最近 30 天                          |
| `totalTokens`、`cost`      | 仅本次会话（以 agy 报告为准）       |

[现成配置](../../guides/statusline-configs.md)（英文）里有一个可直接上手的费用预算状态栏，这些组件的全部选项见[配置](../../configuration.md#widgets)（英文）。

## 设置预算

给 Token 或费用组件设置 `budget`，它会显示使用比例，并在接近预算时变成警示色和危险色：

```json
{
  "widgets": [
    { "id": "costWeek", "budget": 50 },
    { "id": "tokensToday", "budget": 2000000, "budgetMode": "remaining" }
  ]
}
```

- `"budgetMode": "remaining"` 显示剩余（`$12.40 left (25%)`）而不是已用。
- `"overage": 10` 把预算变成软目标：超过预算显示警示色，超过预算加超额才显示危险色。
- `"showAbove": 50` 在预算用到 50% 之前隐藏该组件。

仪表盘的 Highlights 卡片显示同样的预算，不用打开 agy 也能查看。`tokensCycle` 和 `costCycle` 的预算需要周期的重置时间，所以只在 agy 返回配额后的 `npx agy-powerline usage` 中显示。在编辑器中，于 Widgets › Token 或费用组件 › Budget 设置。

## 费用如何估算

费用是估算值，总是带 `~` 显示。它按 agy 所提供模型的 Gemini API 和 Claude API 标价计算你的 Token（输入、输出、缓存读取和缓存写入各按各的价格）。这不是账单：agy 套餐是带配额的订阅，这个数字告诉你同样的工作按 API 价格要花多少，以及花在了哪个模型上。

内置价格涵盖 Gemini Helium、Gemini 4 Hydrogen、Neon 和 Carbon，以及 Claude Opus 和 Sonnet 5.5。Gemini Helium 的定价仅列出了隐式缓存，因此没有缓存写入费用。自 2027 年 1 月 12 日起，Gemini 4 Hydrogen、Neon 和 Carbon 的缓存写入按输入价格的 1.25× 计费；在此之前的日期保持输入价格。

没有内置价格的模型使用备用价格。要用你自己的价格，在配置里加一个 `pricing` 映射（方法见[配置](../../configuration.md#widgets)，英文）；无法使用的条目会由 `doctor` 报告。

## 导出为 JSON 或 CSV

```bash
npx agy-powerline usage 30d --json   # 完整汇总，供脚本使用
npx agy-powerline usage 30d --json --no-quota   # 同上，但不调用 agy
npx agy-powerline usage 30d --csv    # 每天一行：Token、缓存命中、估算美元和缓存节省
```

`--weekly` 和 `--monthly` 让 CSV 每周或每月一行。使用 `--json` 时，`quota` 对象包含 agy 返回的配额（`fetchedAt`、按 id 分的 `buckets` 和 `cycle`）；没有返回时为 `{ "error": "not_installed" }`（或 `too_old`、`timeout`、`failed`）。`--no-quota` 会省略 `quota`。

## 它读取什么，需要什么

- 它以只读方式读取 agy 的对话数据库（`~/.gemini/antigravity-cli/conversations/*.db`）：只读 Token 数、模型名、回复 ID（确保同一回复即使被复制到分支对话也不会被重复计算）和时间戳，从不读取消息内容。
- 安装目录的 `.usage-cache.json` 按数据库保存已启用组件或 `usage` 命令所需天数内每次请求的计数、时间戳以及回复 ID 的截断 SHA-256 哈希（从不保存原始 ID），模型名称按对话只存一次；因此对话只有变化或更大时间窗口需要更早历史时才会重新读取，复制到分支对话的回复也只计算一次。`--refresh` 会全部重新读取。
- 没有遥测，agy-powerline 不建立任何网络连接。`usage` 命令会运行你安装的 `agy usage --json`，由它用你的登录信息查询 Google 服务器；`--no-quota` 可关闭。见[安全](../../../SECURITY.md)（英文）。
- 需要 Node.js 22.13 或更新版本，以使用内置的 `node:sqlite`。在旧版 Node 上，仪表盘会提示这一点，Token 和费用组件会隐藏；状态栏其余部分在 Node 20 上照常工作。
- 无法读取的对话（被锁定、忙碌或不是 agy 的格式）会被跳过并计数。用 `agy conversations clean` 删除的对话会从总量中消失；`agy conversations compact` 保留所有计数。

## 常见问题

### 在哪里查看 Antigravity 用量？

在终端：`agy usage` 显示配额上限，`npx agy-powerline usage` 还显示 Token 和估算费用。工作时：agy 状态栏里的 `tokensToday`、`costToday` 和配额组件。在编辑器（`npx agy-powerline`）中：Usage 标签页（`u`）。

### Antigravity CLI 把用量存在哪里？

存在你电脑上的对话数据库 `~/.gemini/antigravity-cli/conversations/*.db` 中，每个对话一个，带有每次回复的 Token 数。agy-powerline 以只读方式读取，并将已启用组件或 `usage` 所需天数内每次请求的计数（按对话只存一次模型名，并附带哈希化回复 ID）保存在安装目录的 `.usage-cache.json` 里。

### Antigravity 要花多少钱？

agy 套餐是带用量上限的订阅，你付的是套餐费用。仪表盘里的费用是同样的 Token 按 Gemini API 和 Claude API 标价计算的金额，适合比较不同日期和模型，但不是账单。

### 能按模型查看用量吗？

可以。Models 卡片列出每个模型在该窗口内的 Token、占比和估算费用，`--json` 可以把同样的总量导出给脚本。

### agy-powerline 会把我的用量发到别处吗？

不会。它没有遥测，也不建立任何网络连接。只有 `npx agy-powerline usage` 会运行你安装的 `agy usage --json`，由它用你自己的登录信息向 Google 服务器查询配额；`--no-quota` 可关闭。
