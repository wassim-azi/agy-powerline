# How to check your Antigravity quota and usage limits

To check your Antigravity quota, run `agy usage` in a terminal: Google Antigravity CLI (`agy`) prints how much of each usage limit is left and when it resets. There are two limits per model family, a 5-hour one and a 7-day (weekly) one: one pair for the Gemini models and one for the Anthropic models (Claude and Sonnet). To keep them in sight while you work, agy-powerline shows them in `agy`'s status bar on every refresh, with a reset countdown and a pace marker that tells you whether the quota lasts until the reset. Install it with `npx agy-powerline` and restart `agy` once.

For token totals and estimated USD spend across conversations, see [Track your Antigravity token usage and cost](antigravity-usage-and-cost.md).

- [Check your quota in one command](#check-your-quota-in-one-command)
- [The quota windows](#the-quota-windows)
- [Read the quota meters](#read-the-quota-meters)
- [Show only what you need](#show-only-what-you-need)
- [Get a warning before you run out](#get-a-warning-before-you-run-out)
- [Check your pace without a terminal](#check-your-pace-without-a-terminal)
- [Questions](#questions)

## Check your quota in one command

```bash
agy usage                  # every quota left and its reset, as text
agy usage --json           # the same, for scripts
npx agy-powerline usage    # the quotas, plus your tokens and estimated cost
```

`agy usage` needs a signed-in agy (`agy login --status` tells you). `npx agy-powerline usage` asks your installed agy for the same quotas and adds what you used: see [Live quotas and the quota cycle](antigravity-usage-and-cost.md#live-quotas-and-the-quota-cycle).

## The quota windows

agy sends the state of each quota to the status line as a "bucket": the share left (`remaining_fraction`) and when it resets. The buckets seen so far:

| Bucket               | Window          | Counts                                                |
| -------------------- | --------------- | ----------------------------------------------------- |
| `gemini-5h`          | 5 hours         | Google Gemini models (Helium, Hydrogen, Neon, Carbon) |
| `gemini-weekly`      | 7 days          | Google Gemini models (Helium, Hydrogen, Neon, Carbon) |
| `3p-5h`, `3p-weekly` | 5 hours, 7 days | Anthropic models (Claude and Sonnet)                  |

A bucket that doesn't apply right now can arrive marked `disabled`, and the bar hides it by default. When Antigravity marks `3p-5h` `disabled` while `3p-weekly` is at `0%`, you can either keep showing its payload value with `"showDisabled": true` on `thirdPartyFiveHour` or set `"zeroFiveHourWhenWeeklyEmpty": true` globally so all 5-hour quota widgets show `0.0% rem` (`100.0% used`) whenever their matching 7-day quota is at `0%`. The [payload reference](../payload.md#quota-buckets) has the details.

## Read the quota meters

The default bar puts the 5-hour and 7-day Gemini quotas on its second row, each with a reset timer:

```
⏳ •••••●••••••  72.0% rem   🔄 Reset: 2hr 47m
📅 •••••••••●••  21.0% rem   🔄 Reset: 1d 17h
```

The light dots fill from the left as you use quota. The larger dot `●` is the **pace marker**: it sits at the point of the window you have reached. With 2 hours of a 5-hour window gone, it sits at 40%.

- **Fill behind the marker** (the 5-hour meter above): you use quota slower than time passes. At this rate it lasts until the reset.
- **Fill past the marker** (the 7-day meter above): you use it faster. At this rate it runs out before the reset.

The marker needs no extra data: it comes from the reset time agy already sends and the fixed 5-hour and 7-day window lengths. More in [Quota pace marker](../configuration.md#quota-pace-marker).

## Show only what you need

- **The `quotas` preset** puts the plan and model first, the 5-hour and 7-day quotas side by side, and the third-party quotas below: `npx agy-powerline preset quotas`.
- **The `quota` widget** shows only the bucket closest to running out for the model in use, with its reset: `⏳ Quota: 7d 21.0% rem · 1d 17h`. The `compact` preset uses it to keep the bar on one line.
- **Percentages instead of meters:** `fiveHourPct` and `weeklyPct`.
- **Exact reset times** instead of a countdown: set the reset widgets to show the time, or both ([Reset times and clock](../configuration.md#reset-times-and-clock)).
- **Only when it gets low:** give a quota widget `showBelow`, for example `{ "id": "weeklyBar", "showBelow": 50 }`, and it stays hidden until half the quota is used.

Add or remove any of them in `npx agy-powerline`, or in the [browser configurator](https://agy-powerline.com/configure/).

## Get a warning before you run out

Quota widgets turn to a caution color when 30% or less is left and to a danger color at 10%. Change the levels with `thresholds.quotaWarn` and `thresholds.quotaCrit`, per widget with `warn` and `crit`, and make a critical quota blink with `blink` ([Alerts and thresholds](../configuration.md#alerts-and-thresholds)).

The three colors stay distinct for color-blind users in the `colorblind-dark` and `colorblind-light` themes.

## Check your pace without a terminal

The [quota pace calculator](https://agy-powerline.com/quota-calculator/) does the same sum as the pace marker: enter the share left and the time until the reset, and it tells you whether the quota lasts until the reset and, if not, about when it runs out.

## Questions

### When does the Antigravity quota reset?

Each limit resets on its own clock. The 5-hour quota resets 5 hours after its window started, and a window starts with your first request. The weekly quota resets 7 days after its window started. `agy usage` shows the time left for each one, and so do the bar's reset widgets (`🔄 Reset: 2hr 47m`).

### Can I reset my Antigravity quota myself?

No. agy has no command that resets a quota: each one resets by itself at the time agy reports. When one runs out, wait for its reset, or switch to a model from the other family, which has its own quota.

### Do Gemini and Claude share one quota?

No. agy counts the Gemini models (Helium, Hydrogen, Neon, Carbon) in the `gemini-5h` and `gemini-weekly` quotas, and the Anthropic models (Claude and Sonnet) in the third-party `3p-5h` and `3p-weekly` quotas. The bar shows both pairs, and the `quota` widget follows the model in use.

### How do I know if my quota will last until the reset?

Compare the quota you used with the time that has passed in its window. The bar's pace marker does it for you: fill behind the marker means the quota lasts at this rate, fill past it means it runs out first. Give a percentage widget (`fiveHourPct`, `weeklyPct` or `quota`) `"forecast": "countdown"` and it also says about when it runs out ([Run-out forecast](../configuration.md#run-out-forecast-forecast)). Without a terminal, use the [quota pace calculator](https://agy-powerline.com/quota-calculator/).

### Is the quota the same as the cost agy-powerline shows?

No. The quota is your plan's usage limit. The cost is an estimate of what the same tokens would cost at public API prices, to compare models and days: see [How the cost is estimated](antigravity-usage-and-cost.md#how-the-cost-is-estimated).
