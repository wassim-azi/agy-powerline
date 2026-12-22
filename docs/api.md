# Programmatic API & JSON Schemas

`agy-powerline` exposes an asynchronous, zero-dependency Node.js API via `require("agy-powerline")` (`src/api.js`) and committed JSON Schemas via `require("agy-powerline/schemas")` (`src/api-schemas.js`), alongside structured CLI diagnostics (`npx agy-powerline doctor --json`).

Every public API function returns a `Promise` and resolves an explicitly mapped object containing `schemaVersion: 1`.

## Package entry points and compatibility

```json
{
  ".": "./src/api.js",
  "./schemas": "./src/api-schemas.js",
  "./package.json": "./package.json"
}
```

> **Note:** Because `package.json` defines `"exports"`, undocumented deep imports such as `require("agy-powerline/src/lib/themes")` are blocked by Node.js. Consumers should use only `"agy-powerline"` and `"agy-powerline/schemas"`.

## Side effects, files, processes, and network

All public API functions are **read-only by default** and **never open network connections or spawn external processes**:

| Operation               | Files read                                                                                                                | Files written (default) | Files written (`save: true`)                                      | Processes / Network                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `getVersionInfo()`      | `install.json`                                                                                                            | None                    | None                                                              | None                                                                      |
| `getStatuslineConfig()` | `statusline.config.json`                                                                                                  | None                    | None                                                              | None                                                                      |
| `getAvailableWidgets()` | None                                                                                                                      | None                    | None                                                              | None                                                                      |
| `getThemesCatalog()`    | None                                                                                                                      | None                    | None                                                              | None                                                                      |
| `getUsageReport()`      | `statusline.config.json`, `~/.gemini/antigravity-cli/conversations/*.db`, `.usage-cache.json`                             | None                    | `.usage-cache.json` (when `statusline.config.json` exists)        | None                                                                      |
| `getQuotaReport()`      | `statusline.config.json`                                                                                                  | None                    | `.usage-cache.json` (only if cycle summary runs and `save: true`) | None (`agy` is never run by the API; only `npx agy-powerline usage` does) |
| `runDiagnostics()`      | `install.json`, launcher script, `statusline.config.json`, `~/.gemini/antigravity-cli/settings.json`, `agy-powerline.log` | None                    | None                                                              | None (`includeSpawn` is not supported publicly)                           |
| `doctor --json` (CLI)   | Same as `runDiagnostics()`                                                                                                | None                    | None                                                              | Spawns configured `statusLine.command` once (same as `doctor`)            |

## Security boundaries

- **Trusted install dir only:** Configuration is read only from `AGY_POWERLINE_HOME` or `~/.agy-powerline`, never from the current working directory. `options.installDir` is intended for trusted local callers only; never pass untrusted user or MCP tool arguments into `installDir`.
- **Conversation DB path:** `getUsageReport()` always reads conversation SQLite files from `~/.gemini/antigravity-cli/conversations/*.db` (`os.homedir()`), regardless of `options.installDir`.
- **`exec` command redaction:** `getStatuslineConfig()` always redacts `exec` widget `cmd` (and legacy `command`) values to `"[redacted]"` and sets `hasCommand: true` when non-empty.
- **Custom theme values:** `getStatuslineConfig()` returns `customTheme` as `name`, `description`, `base` and `colors`. It keeps only colors the bar can parse and a `base` that looks like a theme id. `name` and `description` are free text and are returned as written.
- **Safe configuration warnings:** Unknown widgets without a valid string `id` are reported by position (`"unknown widget at index N"`), never by serializing the widget object. Non-primitive option values and arbitrary strings are replaced with safe type/placeholder labels so shell commands or tokens cannot leak into `warnings` or `config` checks.
- **JSON parse error redaction:** `getStatuslineConfig()`, `runDiagnostics()`, and `doctor --json` strip quoted configuration snippets from JSON syntax errors using `jsonErrorMessage()` (keeping only line/column/position) and redact local paths/tokens from I/O errors.
- **No command execution in diagnostics:** `runDiagnostics()` never accepts `settingsPath`, `includeSpawn`, `env`, or `redact` in public `options`, never spawns `statusLine.command` or `exec` widgets, and omits configured command strings (`settings.command` / `settings.expectedCommand`) from its output.
- **No `agy` process execution:** Per [SECURITY.md](../SECURITY.md) and [AGENTS.md](../AGENTS.md), the API never runs `agy`; only `npx agy-powerline usage` runs `agy usage --json`. `getQuotaReport()` returns `error: "disabled_by_policy"`.

## API reference

All functions reject with `RangeError` on invalid enum/identifier arguments.

### `getVersionInfo(options?)`

Returns `Promise<VersionInfo>`:

- **Options:** `{ installDir?: string }` (trusted callers only).
- **Returns:** `{ schemaVersion: 1, cliVersion, installedVersion, nodeVersion, sqliteAvailable, platform, isWsl }`.
- **Defaults:** `installDir` resolves via `AGY_POWERLINE_HOME` or `~/.agy-powerline`. `installedVersion` is `null` if `install.json` is missing.

### `getStatuslineConfig(options?)`

Returns `Promise<StatuslineConfigResult>`:

- **Options:** `{ installDir?: string }` (trusted callers only).
- **Returns:** `{ schemaVersion: 1, exists, valid, parseError, config, warnings: { unusableSettings, overageIssues, pricingIssues } }`.
- **Error behavior:** When `statusline.config.json` fails to read or parse, `valid` is `false`, `config` is `null`, and `parseError` contains a redacted message without invalid JSON snippets. When the file is missing (`exists: false`), `valid` is `true` and `config` contains default settings.

### `getAvailableWidgets(options?)`

Returns `Promise<AvailableWidgetsResult>`:

- **Options:**
  - `category?: string` — one of `agent`, `quota`, `context`, `usage`, `git`, `system`, `custom`, `layout` (throws `RangeError` if invalid).
  - `id?: string` — specific widget identifier from `VALID_WIDGET_IDS` (throws `RangeError` if unknown).
  - `includeOptions?: boolean` — defaults to `true` when `id` is provided, `false` otherwise (keeps the full catalog compact).
- **Option descriptors:** In `options[].values`, `null` explicitly represents the unset/default choice (`undefined` in `statusline.config.json`). Number options include `min` and `max`; text/fixed options include `text: true` / `fixed: true`.
- **Returns:** `{ schemaVersion: 1, count, categories, widgets }`.

### `getThemesCatalog(options?)`

Returns `Promise<ThemesCatalogResult>`:

- **Options:** `{ kind?: "dark" | "light" | "colorblind" }` (throws `RangeError` if invalid).
- **Returns:** `{ schemaVersion: 1, themes, presets, layouts, caps, gradients }`.

### `getUsageReport(options?)`

Returns `Promise<UsageReportResult>`:

- **Options:**
  - `window?: "7d" | "14d" | "30d" | "90d"` — default `"30d"` (throws `RangeError` if invalid).
  - `save?: boolean` — default `false`. Set `save: true` to allow updating `.usage-cache.json` inside `installDir` (when `statusline.config.json` exists).
  - `refresh?: boolean` — default `false`. Forces re-scanning conversation SQLite files instead of relying on cached file signatures.
  - `includeHeatmap?: boolean` — default `false`. When `false`, `heatmapDays` and `heatmap` are `null`; when `true`, includes 155-day daily totals.
  - `installDir?: string` — trusted callers only.
- **Returns:** `{ schemaVersion: 1, available, reason, nodeVersion, timeZone, days, totals, daily, heatmapDays, heatmap, models, knownModels, meta, costNote }`.
- **Unavailable SQLite:** On Node.js versions older than 22.13 (`node:sqlite` unavailable), resolves `{ available: false, reason: "sqlite_unavailable", totals: null, daily: [], heatmapDays: null, heatmap: null, models: [], knownModels: [], meta: null, costNote }`.
- **Cost disclaimer:** `costNote` (`COST_ESTIMATE_NOTE`) notes that costs are offline API list-price estimates, not provider billing.
- **Synchronous scan limitation:** The `node:sqlite` reader (`DatabaseSync`) runs synchronously inside the event loop with up to its 5-second read budget (`CLI_READ_BUDGET_MS`).

### `getQuotaReport(options?)`

Returns `Promise<QuotaReportResult>`:

- **Options:**
  - `save?: boolean` — default `false`.
  - `includeCycle?: boolean` — default `true` (ignored when `ok` is `false`).
  - `language?: string` — default `"en"`. Locale for `display` presentation strings (throws `RangeError` if unsupported).
  - `installDir?: string` — trusted callers only.
- **Returns:** `{ schemaVersion: 1, ok, error, fetchedAt, buckets, cycle, display: { language, status } }`.
- **Policy restriction:** The API never runs `agy` (only `npx agy-powerline usage` does), so `getQuotaReport()` resolves `{ schemaVersion: 1, ok: false, error: "disabled_by_policy", fetchedAt: null, buckets: null, cycle: null, display: { language, status } }`.
- **Error codes:** `"disabled_by_policy"`, `"not_installed"`, `"too_old"`, `"timeout"`, `"failed"`.
- **Machine-readable vs `display` contract:** When bucket data is present, machine-readable fields (`remainingFraction`, `remainingPct`, `usedPct`, `elapsedPct`, `resetTime`, `resetInSeconds`, `disabled`, `group`, `window`) live on each bucket object; formatted strings (`resetFormatted`, `paceDelta`, `forecastCountdown`) live under `bucket.display` and are presentation-only, not a machine-readable contract.

### `runDiagnostics(options?)`

Returns `Promise<DiagnosticsResult>`:

- **Options:**
  - `installDir?: string` — trusted callers only.
  - `includeProblemLog?: boolean` — default `false`. When `true`, includes sanitized entries from `agy-powerline.log` under `problemLog.entries`; otherwise `entries` is `null`.
- **Returns:** `{ schemaVersion: 1, status, cliVersion, installedVersion, platform, isWsl, windowsNodeOnWsl, nodeVersion, nodePath, sqliteAvailable, term, colorterm, colorDepth, installDir, configPath, settingsPath, hasStatuslineScript, hasLauncher, launcherNode, settings, config, env, cmdBreakingChars, problemLog, checks, failedCount, warningCount }`.
- **Security boundary:** `runDiagnostics()` accepts no `settingsPath`, `includeSpawn`, `env`, or `redact` options. Unlike `doctor --json`, it **never** spawns `statusLine.command`, **never** runs `exec` widgets, and omits `spawn`, `settings.command`, and `settings.expectedCommand`. `installDir`, `configPath`, `settingsPath`, and `launcherNode.path` have the user's home directory replaced with `~`.

## JSON Schemas (`agy-powerline/schemas`)

`require("agy-powerline/schemas")` exports:

- `SCHEMA_VERSION` (`1`)
- `API_SCHEMAS` (map keyed by public function name)
- `VERSION_INFO_SCHEMA`, `STATUSLINE_CONFIG_SCHEMA`, `AVAILABLE_WIDGETS_SCHEMA`, `THEMES_CATALOG_SCHEMA`, `USAGE_REPORT_SCHEMA`, `QUOTA_REPORT_SCHEMA`, `DIAGNOSTICS_SCHEMA`

## CLI JSON diagnostics (`doctor --json`) vs `runDiagnostics()`

`npx agy-powerline doctor --json` and `runDiagnostics()` serve different callers:

- **`npx agy-powerline doctor --json` (CLI):** Runs the full interactive-diagnostic equivalent, which **spawns the configured `statusLine.command` once with sample JSON** (executing configured `exec` widgets once, the same as `npx agy-powerline doctor`), includes `spawn` and tildified `settings.command` / `settings.expectedCommand`, applies path/JSON/config-warning redaction, and prints JSON to stdout. Exits `0` when `failedCount === 0`, or `1` otherwise. `--json` and `--markdown` cannot be used together.
- **`runDiagnostics()` (Programmatic API):** Strictly non-spawning and read-only (`schemaVersion: 1`). It **never** executes `statusLine.command` or `exec` widgets and omits `spawn`, `settings.command`, and `settings.expectedCommand`.

## Stability and compatibility expectations

- **Schema versioning:** All public responses carry `schemaVersion: 1`. Breaking structural changes to required fields or types increment `schemaVersion`. Additive optional fields may be added within `schemaVersion: 1`.
- **Presentation (`display`) fields:** Values under `display` (and `costNote` prose) are human-readable presentation strings that may evolve across versions; consumers should rely on numeric, boolean, null, enum, and ISO-8601 timestamp fields for logic.
- **Limitations:** Core statusline and config/catalog/diagnostics APIs require Node.js 20+. Usage history (`getUsageReport()`) requires Node.js 22.13+ (`node:sqlite`). Live quota fetching from `agy` remains exclusive to `npx agy-powerline usage`.
