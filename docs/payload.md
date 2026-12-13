# What Antigravity CLI sends to your status line

On every refresh, Antigravity CLI (`agy`) starts the command in `statusLine.command`, writes one JSON object to its standard input, and shows what the command prints. This page lists the fields that object actually contains, taken from real payloads of agy 1.3.0 to 1.5.28 (the anonymized files in [`tests/fixtures/`](https://github.com/wassim-azi/agy-powerline/tree/main/tests/fixtures)), with what each one means and which agy-powerline widget reads it.

- [How the payload arrives](#how-the-payload-arrives)
- [Fields](#fields)
- [Quota buckets](#quota-buckets)
- [Notes on optional and VCS fields](#notes-on-optional-and-vcs-fields)
- [Capture your own payload](#capture-your-own-payload)

## How the payload arrives

- agy runs the command on each refresh (throttled to at most once every 300 ms, with a 5-second timeout) and pipes the JSON on stdin. The command prints the bar on stdout, one line per row.
- After 30 consecutive failures, agy stops running the script for the rest of the session until `/statusline enable` (or `delete` / `reset`) is run.
- The object is sent whole every time: there are no partial updates, so a status line keeps no state between refreshes unless it caches something itself.
- Fields come and go: a field for something that isn't happening (a sandbox, a custom agent, a conversation title, queued messages, running subagents) is often omitted, and `model`, `context_window.current_usage`, and `exceeds_200k_tokens` may be `null` before a model or first response. A status line should treat every field as optional.
- On Windows agy runs the command through `cmd /c`; see [Setting it up by hand](install.md#setting-it-up-by-hand) for the exact command forms.

## Fields

Seen in every payload unless the last column says otherwise. Example values are from the fixtures.

| Field                                                      | Type           | Example                                   | What it is                                                                                                                | Used by                                                                              |
| ---------------------------------------------------------- | -------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `model.id`                                                 | string         | `"Gemini 4 Hydrogen (High)"`              | The model in use (`model` is `null` until selected)                                                                       | `model` (when `display_name` is missing)                                             |
| `model.display_name`                                       | string         | `"Gemini 4 Hydrogen (High)"`              | The model's name as agy shows it                                                                                          | `model`                                                                              |
| `model.effort`                                             | string         | `"high"`                                  | Reasoning effort (`low` through `max`, when applicable)                                                                   | (not shown; kept in debug dumps)                                                     |
| `version`                                                  | string         | `"1.4.5"`                                 | Antigravity CLI version                                                                                                   | `version`                                                                            |
| `product`                                                  | string         | `"antigravity"`                           | Product name                                                                                                              | (not shown)                                                                          |
| `agent.name`                                               | string         | `"reviewer"`                              | Active agent name (omitted for the default agent)                                                                         | `agent`                                                                              |
| `agent_state`                                              | string         | `"working"`                               | What the agent is doing: `idle`, `working`, `tool_use`, `reviewing`, `authenticating`, `initializing`, or `error`         | `agentState`                                                                         |
| `plan_tier`                                                | string         | `"Google AI Pro"`                         | The account's plan                                                                                                        | `plan`                                                                               |
| `cwd`                                                      | string         | `"/home/user/project"`                    | Current folder                                                                                                            | `cwd`, `git`                                                                         |
| `workspace.current_dir`                                    | string         | `"/home/user/project"`                    | Current folder (same as `cwd` in every payload seen)                                                                      | `cwd` (fallback)                                                                     |
| `workspace.project_dir`                                    | string         | `"/home/user/project"`                    | The project's root folder                                                                                                 | `project`                                                                            |
| `context_window.context_window_size`                       | number         | `1048576`                                 | The model's context window, in tokens (`0` if unknown)                                                                    | `context`, `contextTokens`                                                           |
| `context_window.used_percentage`                           | number         | `11.74`                                   | Share of the context in use: the window, or agy's lower auto-compact ceiling, cached tokens included                      | `context`, `contextPct`                                                              |
| `context_window.remaining_percentage`                      | number         | `88.26`                                   | 100 minus `used_percentage`                                                                                               | (not shown)                                                                          |
| `context_window.total_input_tokens`                        | number         | `123120`                                  | Input tokens over the session                                                                                             | `totalTokens`                                                                        |
| `context_window.total_output_tokens`                       | number         | `355045`                                  | Output tokens over the session                                                                                            | `totalTokens`                                                                        |
| `context_window.current_usage.input_tokens`                | number         | `5225`                                    | Uncached input tokens of the latest request (`current_usage` is `null` before first response)                             | `cacheHit`                                                                           |
| `context_window.current_usage.output_tokens`               | number         | `100`                                     | Output tokens of the latest request                                                                                       | (not shown)                                                                          |
| `context_window.current_usage.cache_read_input_tokens`     | number         | `113928`                                  | Input tokens of the latest request served from the prompt cache                                                           | `cacheRead`, `cacheHit`                                                              |
| `context_window.current_usage.cache_creation_input_tokens` | number         | `0`                                       | Tokens written to the prompt cache by the latest request                                                                  | `cacheCreate`                                                                        |
| `exceeds_200k_tokens`                                      | boolean        | `false`                                   | Whether the context is past 200K tokens (`null` before first response)                                                    | context widgets (danger color)                                                       |
| `quota.<bucket>.remaining_fraction`                        | number         | `0.5225974`                               | Share of the bucket left, from 0 to 1; omitted when agy has no value (since 1.5.28)                                       | quota widgets ([buckets](#quota-buckets))                                            |
| `quota.<bucket>.remaining_amount`                          | number         | `52`                                      | Documented alternative to `remaining_fraction` for amount-based buckets                                                   | (kept in debug dumps)                                                                |
| `quota.<bucket>.reset_time`                                | string         | `"2026-10-06T22:28:10.000Z"`              | When the bucket resets (ISO 8601, UTC)                                                                                    | reset widgets, pace marker                                                           |
| `quota.<bucket>.reset_in_seconds`                          | number         | `7887`                                    | Seconds until the reset                                                                                                   | reset widgets, pace marker                                                           |
| `quota.<bucket>.disabled`                                  | boolean        | `true`                                    | The bucket doesn't apply right now; in 3 of 7 payloads                                                                    | hides the bucket                                                                     |
| `cost.total_usd`                                           | number         | `0.4213`                                  | Estimated session spend in US dollars, including subagents (omitted until reported)                                       | `cost`                                                                               |
| `cost.subagent_usd`                                        | number         | `0`                                       | Estimated subagent spend portion in US dollars                                                                            | (kept in debug dumps)                                                                |
| `cost.estimated`                                           | boolean        | `false`                                   | True when spend is estimated from list prices                                                                             | `cost` (`~` prefix)                                                                  |
| `vcs.type`                                                 | string         | `"git"`                                   | The version control system (`git`, `jj`, or `hg`; omitted outside a repository)                                           | `git` (reads `.git` or `.hg/branch`)                                                 |
| `vcs.branch`                                               | string         | `"feature/login-form"`                    | Branch name when provided                                                                                                 | `git`                                                                                |
| `vcs.dirty`                                                | boolean        | `true`                                    | Uncommitted changes when provided                                                                                         | `git`                                                                                |
| `sandbox.enabled`                                          | boolean        | `false`                                   | Whether the sandbox is on                                                                                                 | `sandbox`                                                                            |
| `sandbox.allow_network`                                    | boolean        | `true`                                    | Whether the sandbox lets the network through                                                                              | `sandbox`                                                                            |
| `terminal_width`                                           | number         | `188`                                     | Live width of agy's window, in columns                                                                                    | row fitting, flex separators                                                         |
| `artifact_count`                                           | number         | `2`                                       | Number of artifacts (omitted when 0)                                                                                      | `artifacts`                                                                          |
| `subagents`                                                | array          | `[{ "name", "role", "model", "status" }]` | Subagents of the conversation, finished ones included (`running` / `completed`); `model` since agy 1.5.3                  | `tasks` (running; `name` + `role` of one, or up to 3 with `names`); `model` in dumps |
| `task_count`                                               | number         | `1`                                       | Background tasks running (omitted when 0)                                                                                 | `tasks`                                                                              |
| `pending_input_count`                                      | number         | `2`                                       | Number of queued user messages (omitted when 0)                                                                           | `queue`                                                                              |
| `tool_confirmation_pending`                                | boolean        | `true`                                    | True when a tool confirmation dialog is showing (omitted otherwise)                                                       | `agentState`                                                                         |
| `cycle_mode`                                               | string         | `"accept-edits"`                          | Shift+Tab approval mode: `accept-edits`, `auto`, or `plan` (omitted in Default mode; `auto` is agy's default since 1.5.7) | `mode`                                                                               |
| `vim.mode`                                                 | string         | `"INSERT"`                                | Vim mode (`NORMAL`, `INSERT`, `VISUAL`, `VISUAL LINE`), when Vim editing is on                                            | `mode`                                                                               |
| `conversation_title`                                       | string         | `"hello"`                                 | The conversation's title, once it has one; in 1 of 7 payloads                                                             | `title`                                                                              |
| `session_id`                                               | string         | (an ID)                                   | Session ID; in 3 of 7 payloads                                                                                            | never read                                                                           |
| `conversation_id`                                          | string         | (an ID)                                   | Conversation ID; in 3 of 7 payloads                                                                                       | never read                                                                           |
| `transcript_path`                                          | string         | (a path)                                  | Path of the conversation's transcript; in 3 of 7 payloads                                                                 | never read                                                                           |
| `email`                                                    | string         | (an address)                              | The signed-in account's email; in 3 of 7 payloads                                                                         | never read                                                                           |
| `vcs.client`                                               | string         | (a name)                                  | A VCS client name, when agy provides one; in agy 1.5.14's field list, in no payload yet                                   | never read                                                                           |
| `battle.status`, `battle.focused_arm`                      | string, number | (none yet)                                | State of a `Best of N` run and the run in focus; in agy 1.5.14's field list, in no payload yet                            | never read                                                                           |

agy-powerline never prints, logs or saves `email`, `session_id` or `conversation_id`, and a payload dump replaces paths and branch names with placeholders ([Security](../SECURITY.md)).

## Quota buckets

`quota` holds one object per bucket. These are the bucket names seen so far:

| Bucket          | Window  | What it counts                                                                                            | Widgets                                       |
| --------------- | ------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `gemini-5h`     | 5 hours | Google Gemini models (Hydrogen, Neon, Carbon), and Orchestrator, whose executor runs on Gemini 4 Hydrogen | `fiveHourBar`, `fiveHourPct`, `fiveHourReset` |
| `gemini-weekly` | 7 days  | Google Gemini models (Hydrogen, Neon, Carbon), and Orchestrator                                           | `weeklyBar`, `weeklyPct`, `weeklyReset`       |
| `3p-5h`         | 5 hours | Anthropic models (Claude, Sonnet); can be `disabled`                                                      | `thirdPartyFiveHour`                          |
| `3p-weekly`     | 7 days  | Anthropic models (Claude, Sonnet)                                                                         | `thirdPartyWeekly`                            |

The payload doesn't say how long a window is. agy-powerline takes 5 hours and 7 days from the bucket name, and from that and `reset_in_seconds` works out how far into the window you are: that point is the [pace marker](configuration.md#quota-pace-marker). The `tokensCycle` and `costCycle` widgets use the selected weekly bucket's absolute `reset_time` to count from exactly seven days before that timestamp. The [quota calculator](https://agy-powerline.com/quota-calculator/) does the same sum in your browser.

### Which buckets count for the model

The `quota` widget and the `"bucket": "auto"` cycle widgets (`tokensCycle`, `costCycle`) decide which family of buckets the model in use draws on from `model.id` and `model.display_name` alone, with a fixed list in `src/lib/quota-family.js`. Nothing is read or remembered, so the same payload always gives the same answer. Each name is lowercased, its effort level in parentheses is set aside, and it is matched in this order:

1. **Exact name**: a model ID or display name agy-powerline lists, such as `gemini-4-hydrogen`, `Gemini 4 Neon`, `Orchestrator` or `Claude Opus 5.5`.
2. **Codename**: Orchestrator (Gemini, whatever model plans), or a whole word such as `hydrogen`, `neon`, `carbon`, `argon` (Gemini) or `opus`, `sonnet`, `haiku` (third-party).
3. **Maker name**: a whole word `gemini` (Gemini) or `claude` / `anthropic` (third-party).

Only whole words count, so `Neonate` or `Carbonara` matches nothing. A stronger match in one field wins over a weaker one in the other. Words or fields that point to both families at the same strength make the model **ambiguous**.

| Model                         | Buckets used                                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Gemini or Orchestrator        | `gemini-*`; if none is usable, a bucket name agy-powerline doesn't know yet; never `3p-*`                            |
| Claude                        | `3p-*`; if none is usable, a bucket name agy-powerline doesn't know yet; never `gemini-*`                            |
| Missing, unknown or ambiguous | Every bucket: the widget shows the one closest to running out, named by its label (`5h`, `7d`, `3P 7d`), not a guess |

Disabled buckets and buckets without a valid `remaining_fraction` never count. When two buckets have the same percentage left, `gemini-5h`, `gemini-weekly`, `3p-5h`, `3p-weekly` come first in that order, then other names in code-point order, so the order of keys in the payload never changes the result. If no bucket counts, `quota` hides.

## Context limits

The context widgets measure against up to three limits, kept apart and worked out from the current payload, the widget's own settings, agy's own auto-compact override and a fixed table in `src/lib/context-limit.js`. Nothing is read or remembered.

- **Context window** (the hard limit): `context_window.context_window_size` when it is a whole number from 1,024 to 100,000,000 tokens. Otherwise, for a model whose every name (`model.id` and `model.display_name`, effort level aside) is in the table with the same window, that window. The table only lists models whose window a payload capture in `tests/fixtures/` shows. Otherwise no window. A window from the table only bounds `contextBudget` and `compactionLimit`: it is never shown as a denominator, and the percentage stays Antigravity's.
- **Context budget** (the size `used_percentage` is actually measured against): set per context widget with `contextBudget`, or for the whole agy session with agy's documented `AGY_CLI_AUTO_COMPACT_OVERRIDE` (`800000`, `800K`, `512.0k`, `1M`, or `80%` of the window). The widget's own value wins over the environment. When agy auto-compacts before the window, it reports `used_percentage` against that smaller ceiling, so agy-powerline reads the used tokens back as that share of the budget: the percentage stays exactly as sent, and the token count and denominator follow the budget. A malformed, zero, negative or past-the-window value is ignored, and no other environment variable is read for context.
- **Compaction ceiling** (a soft limit where auto-compaction starts): agy sends none and doesn't publish them, so the only source is the widget's own [`compactionLimit`](configuration.md#alerts-and-thresholds), which counts only below the context budget when there is one, else below the window. Without one there is no estimate.

`used_percentage` is shown exactly as sent, clamped to 0–100. When a payload sends neither `used_percentage` nor `remaining_percentage`, the input plus cached tokens of `current_usage` are the used count, and the percentage is their share of the context in use (`contextBudget`, then `AGY_CLI_AUTO_COMPACT_OVERRIDE`, else the payload's window); those tokens are never scaled by a budget a second time. A percentage measured against a compaction ceiling is an estimate: it is computed from the used tokens, clamped to 0–100, and shown with a `~` (`~58.6%`, `150.0K/~256.0K`).

## Notes on optional and VCS fields

`vcs` usually holds only `type` (such as `"git"`, `"jj"`, or `"hg"`), without the branch or dirty state, which is why agy-powerline reads the branch, dirty state and ahead/behind counts from `.git` (or `.hg/branch` when `vcs.type` is `"hg"`).

`quota.<bucket>.remaining_amount` is preserved in `AGY_POWERLINE_DEBUG=1` payload dumps alongside `remaining_fraction`, while percentage quota widgets continue reading `remaining_fraction` until an amount-based payload capture confirms its scale.

If your payload has a field this page doesn't list, please [open an issue](https://github.com/wassim-azi/agy-powerline/issues) with a capture (below), so the page and the bar can follow.

## Capture your own payload

Set `AGY_POWERLINE_DEBUG=1` before starting agy, and the next refresh saves the payload to `~/.agy-powerline/last-payload.json`. The capture keeps only the fields the bar uses, never writes your email or session and conversation IDs, and replaces paths and the branch name with placeholders, so it is safe to attach to an issue. Details: [Capturing the payload](troubleshooting.md#capturing-the-payload).

Replay it, or any of the fixtures, to see the bar it gives:

```bash
cat ~/.agy-powerline/last-payload.json | npx agy-powerline render
```
