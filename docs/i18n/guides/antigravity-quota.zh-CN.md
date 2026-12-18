# 如何查看 Antigravity 配额与用量上限

要查看 Antigravity 配额，在终端运行 `agy usage`：Google Antigravity CLI（`agy`）会显示每项用量上限还剩多少、多久后重置。每个模型系列有两项上限：5 小时上限和 7 天（每周）上限。Gemini 模型一组，Anthropic 模型（Claude 与 Sonnet）一组。想在工作时一直看到它们，agy-powerline 会在每次刷新时把它们显示在 `agy` 的状态栏里，带重置倒计时，以及告诉你配额能否撑到重置的节奏标记。用 `npx agy-powerline` 安装，然后重启一次 `agy`。

各对话的 Token 总量和估算费用（美元），请看[查看 Antigravity 的 Token 用量与费用](antigravity-usage-and-cost.zh-CN.md)。

- [一条命令查看配额](#一条命令查看配额)
- [配额窗口](#配额窗口)
- [读懂配额进度条](#读懂配额进度条)
- [只显示你需要的](#只显示你需要的)
- [用完之前收到提醒](#用完之前收到提醒)
- [不开终端也能看节奏](#不开终端也能看节奏)
- [常见问题](#常见问题)

## 一条命令查看配额

```bash
agy usage                  # 每项配额的剩余与重置时间（文本）
agy usage --json           # 同样内容，供脚本使用
npx agy-powerline usage    # 配额，加上你的 Token 与估算费用
```

`agy usage` 需要 agy 已登录（`agy login --status` 可以确认）。`npx agy-powerline usage` 会向你安装的 agy 查询同样的配额，并加上你的用量：见[实时配额与配额周期](antigravity-usage-and-cost.zh-CN.md#实时配额与配额周期)。

## 配额窗口

agy 把每项配额的状态作为一个「bucket」发给状态栏：剩余比例（`remaining_fraction`）和重置时间。目前见到的 bucket：

| Bucket               | 窗口         | 计入                                                 |
| -------------------- | ------------ | ---------------------------------------------------- |
| `gemini-5h`          | 5 小时       | Google Gemini 模型（Helium、Hydrogen、Neon、Carbon） |
| `gemini-weekly`      | 7 天         | Google Gemini 模型（Helium、Hydrogen、Neon、Carbon） |
| `3p-5h`、`3p-weekly` | 5 小时、7 天 | Anthropic 模型（Claude 与 Sonnet）                   |

当前不适用的 bucket 可能会被标记为 `disabled`，状态栏默认隐藏它。当 `3p-weekly` 为 `0%` 而 Antigravity 把 `3p-5h` 标为 `disabled` 时，你可以在 `thirdPartyFiveHour` 上设置 `"showDisabled": true` 继续显示它的值，或全局设置 `"zeroFiveHourWhenWeeklyEmpty": true`，让对应 7 天配额为 `0%` 时所有 5 小时配额显示 `0.0% rem`（`100.0% used`）。详情见[载荷参考](../../payload.md#quota-buckets)（英文）。

## 读懂配额进度条

默认状态栏在第二行显示 Gemini 的 5 小时和 7 天配额，各带一个重置计时：

```
⏳ •••••●••••••  72.0% rem   🔄 Reset: 2hr 47m
📅 •••••••••●••  21.0% rem   🔄 Reset: 1d 17h
```

浅色圆点随着你使用配额从左往右填满。较大的圆点 `●` 是**节奏标记**：它标出窗口时间走到了哪里。5 小时窗口过去 2 小时，它就在 40% 的位置。

- **填充在标记之后**（上面的 5 小时进度条）：你用配额比时间流逝慢。按这个速度，能撑到重置。
- **填充超过标记**（上面的 7 天进度条）：你用得更快。按这个速度，会在重置前用完。

标记不需要额外数据：它来自 agy 已经发送的重置时间，以及固定的 5 小时和 7 天窗口长度。更多见[配额节奏标记](../../configuration.md#quota-pace-marker)（英文）。

## 只显示你需要的

- **`quotas` 预设**：把套餐和模型放在最前，5 小时和 7 天配额并排，第三方配额放在下面：`npx agy-powerline preset quotas`。
- **`quota` 组件**：只显示当前模型最快用完的那个 bucket 及其重置时间：`⏳ Quota: 7d 21.0% rem · 1d 17h`。`compact` 预设用它把状态栏压成一行。
- **百分比代替进度条**：`fiveHourPct` 和 `weeklyPct`。
- **精确的重置时刻**代替倒计时：让重置组件显示时刻，或两者都显示（[重置时间与时钟](../../configuration.md#reset-times-and-clock)，英文）。
- **只在快用完时显示**：给配额组件加 `showBelow`，例如 `{ "id": "weeklyBar", "showBelow": 50 }`，用掉一半之前它都不显示。

这些都可以在 `npx agy-powerline` 或[浏览器配置器](https://agy-powerline.com/configure/)里添加或移除。

## 用完之前收到提醒

剩余 30% 或更少时，配额组件变成警示色，10% 时变成危险色。用 `thresholds.quotaWarn` 和 `thresholds.quotaCrit` 修改阈值，单个组件用 `warn` 和 `crit`，用 `blink` 让危急的配额闪烁（[警示与阈值](../../configuration.md#alerts-and-thresholds)，英文）。

在 `colorblind-dark` 和 `colorblind-light` 主题中，这三种颜色对色觉障碍用户同样容易区分。

## 不开终端也能看节奏

[配额节奏计算器](https://agy-powerline.com/quota-calculator/)做的计算和节奏标记一样：输入剩余比例和距离重置的时间，它会告诉你配额能否撑到重置，撑不到的话大约何时用完。

## 常见问题

### Antigravity 配额什么时候重置？

每项上限按自己的时钟重置。5 小时配额在窗口开始 5 小时后重置，窗口从你的第一个请求开始。每周配额在窗口开始 7 天后重置。`agy usage` 会显示每项的剩余时间，状态栏的重置组件（`🔄 Reset: 2hr 47m`）也会显示。

### 我可以自己重置 Antigravity 配额吗？

不可以。agy 没有重置配额的命令：每项配额都会在 agy 报告的时间自动重置。用完后，等它重置，或者换用另一系列的模型，它有自己的配额。

### Gemini 和 Claude 共用一个配额吗？

不。agy 把 Gemini 模型（Helium、Hydrogen、Neon、Carbon）计入 `gemini-5h` 和 `gemini-weekly`，把 Anthropic 模型（Claude 与 Sonnet）计入第三方的 `3p-5h` 和 `3p-weekly`。状态栏可以同时显示两组，`quota` 组件会跟随当前使用的模型。

### 怎么知道配额能不能撑到重置？

比较你用掉的配额和窗口里已过去的时间。状态栏的节奏标记替你做了这件事：填充在标记之后，按当前速度能撑到；超过标记，就会先用完。给百分比组件（`fiveHourPct`、`weeklyPct` 或 `quota`）加上 `"forecast": "countdown"`，它还会显示大约何时用完（[用完预测](../../configuration.md#run-out-forecast-forecast)，英文）。不开终端时，用[配额节奏计算器](https://agy-powerline.com/quota-calculator/)。

### 配额和 agy-powerline 显示的费用是一回事吗？

不是。配额是你套餐的用量上限。费用是按公开 API 价格估算的同样 Token 的花费，用来比较模型和日期：见[费用如何估算](antigravity-usage-and-cost.zh-CN.md#费用如何估算)。
