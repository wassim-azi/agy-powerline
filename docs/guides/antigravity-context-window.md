# Antigravity CLI context window and auto-compaction

Antigravity CLI (`agy`) compacts a conversation before the model's full context window is reached. Gemini 4 Neon was seen compacting at 512,000 tokens of a 1,048,576-token window by default on agy 1.5.30. You can move that point with `AGY_CLI_AUTO_COMPACT_OVERRIDE`, compact on demand with `/compact`, and track either the effective budget or your own lower ceiling with agy-powerline's `context` widgets.

- [Why compaction starts before the full window](#why-compaction-starts-before-the-full-window)
- [Change the auto-compaction threshold](#change-the-auto-compaction-threshold)
- [Compact on demand with `/compact`](#compact-on-demand-with-compact)
- [Track compaction limits in agy-powerline](#track-compaction-limits-in-agy-powerline)
- [Watch prompt caching with `cacheHit`](#watch-prompt-caching-with-cachehit)
- [Questions](#questions)

## Why compaction starts before the full window

Antigravity reserves headroom before a model's maximum context window and triggers auto-compaction earlier. On agy 1.5.30, Gemini 4 Neon compacted at 512,000 tokens of a 1,048,576-token window by default ([Payload reference](../payload.md#context-limits)). Since agy 1.5.30, `/context` and the `used_percentage` sent to a status line measure against that compaction point, while the payload's `context_window_size` field still reports the full window.

Since agy 1.5.15, `/context` includes a dedicated row for the active auto-compaction threshold. Run it inside `agy` whenever you want to inspect the breakdown of prompt tokens, tool output and remaining headroom before compaction runs:

```text
/context
```

## Change the auto-compaction threshold

Set `AGY_CLI_AUTO_COMPACT_OVERRIDE` before launching `agy` to raise or lower the auto-compaction point up to the model's window size. Since agy 1.5.15, it accepts an exact token count (`700000`), a short form (`800K`, `0.5M`) or a percentage (`80%`). Note that `agy acp` ignored this environment variable until agy 1.5.32.

On macOS and Linux:

```bash
export AGY_CLI_AUTO_COMPACT_OVERRIDE=800K
agy
```

On Windows PowerShell:

```powershell
$env:AGY_CLI_AUTO_COMPACT_OVERRIDE = "800K"
agy
```

To apply the override for a single session on macOS or Linux, prefix the command directly: `AGY_CLI_AUTO_COMPACT_OVERRIDE=80% agy`. Values above the model's context window are capped at that window.

## Compact on demand with `/compact`

Since agy 1.3.5, `/compact` lets you summarize the conversation immediately rather than waiting for the auto-compaction threshold. You can run it alone to free headroom before a large refactor, or append a follow-up instruction so `agy` compacts first and then answers your next message right away.

```text
/compact
/compact Keep the failing test names and investigate the parser bug next.
```

Compacting at a clean boundary—such as right after finishing exploration and before editing—keeps the summary focused on the facts you still need.

## Track compaction limits in agy-powerline

agy-powerline follows `AGY_CLI_AUTO_COMPACT_OVERRIDE` automatically with nothing to configure, because it infers the active context budget from `total_input_tokens` and `used_percentage` when that budget sits more than 1% below the reported window. If you want an earlier display-only warning, add `compactionLimit` to `context`, `contextPct` or `contextTokens` ([Context compaction ceiling](../configuration.md#alerts-and-thresholds)).

```json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "widgets": [
    { "id": "model" },
    { "id": "context", "compactionLimit": 256000 },
    { "id": "cacheHit" },
    { "id": "quota" }
  ]
}
```

[Open in configurator](https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjMuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoibW9kZWwifSx7ImlkIjoiY29udGV4dCIsImNvbXBhY3Rpb25MaW1pdCI6MjU2MDAwfSx7ImlkIjoiY2FjaGVIaXQifSx7ImlkIjoicXVvdGEifV19)

`compactionLimit` only changes what the status bar shows; it never makes `agy` compact earlier. Because those figures are calculated from a ceiling you picked, agy-powerline marks them with a `~`:

| Setting                        | Output on sample data     |
| ------------------------------ | ------------------------- |
| Default (no `compactionLimit`) | `149.3K/1.0M (14.2%)`     |
| `"compactionLimit": 256000`    | `149.3K/~256.0K (~58.3%)` |

The value must be a whole number of tokens between `1024` and `100000000`, and lower than the active budget or window. It also supersedes Antigravity's fixed `exceeds_200k_tokens` danger flag so your own `warn`, `crit` and `showAbove` thresholds work against the ceiling. You can preview the layout in the [browser configurator](https://agy-powerline.com/configure/) or check how long your quota lasts alongside long sessions in the [quota pace calculator](https://agy-powerline.com/quota-calculator/).

## Watch prompt caching with `cacheHit`

The `cacheHit` widget shows the share of the latest prompt that was read from the prompt cache, such as `⚡ 85%`. Adding it next to `context` helps you spot when a large session stops reusing cached context—for example after switching models or waiting past a cache window—and starts re-reading full prompts.

```json
{
  "widgets": [{ "id": "context", "compactionLimit": 256000 }, { "id": "cacheHit" }]
}
```

Pair it with `cacheRead` and `cacheCreate` in the `tokens` preset (`npx agy-powerline preset tokens`) when you want exact token counts alongside the hit percentage.

## Questions

### Why does `/context` show a higher percentage than used tokens divided by 1M?

Since agy 1.5.30, `/context` and the `used_percentage` field sent to a status line measure against the model's auto-compaction threshold rather than the full context window. For example, Gemini 4 Neon was seen compacting at 512,000 tokens of a 1,048,576-token window by default, even though `context_window_size` still reports 1,048,576.

### Does `compactionLimit` make agy compact earlier?

No. `compactionLimit` is display-only in agy-powerline: it rescales the meter, denominator, percentage (marked with `~`) and alert thresholds in the status bar. To change when `agy` itself compacts, set `AGY_CLI_AUTO_COMPACT_OVERRIDE` before starting `agy`.

### What formats does `AGY_CLI_AUTO_COMPACT_OVERRIDE` accept?

Since agy 1.5.15, it accepts a token count such as `700000`, a short form such as `800K` or `0.5M`, or a percentage such as `80%`, up to the model's context window. `agy acp` ignored it until agy 1.5.32.

### Do I need to configure anything in agy-powerline after setting the override?

No. agy-powerline detects the active context budget from the session payload whenever `used_percentage` sits more than 1% below the reported window, so the bar follows `AGY_CLI_AUTO_COMPACT_OVERRIDE` with no config changes.
