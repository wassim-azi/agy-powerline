// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Programmatic data API for agy-powerline.
// Reuses existing library and CLI data builders without touching stdout,
// mutating process.exitCode, or bundling into the statusline runtime
// (this file is intentionally excluded from RUNTIME_FILES).
//
// Side-effect boundaries:
// - getVersionInfo(), getStatuslineConfig(), getAvailableWidgets(), and
//   getThemesCatalog() are strictly read-only and never access the network.
// - runDiagnostics() is read-only by default (includeSpawn: false) and never
//   executes user exec widgets unless includeSpawn: true is explicitly passed.
// - getUsageReport() reads local conversation SQLite DBs and, inside a trusted
//   install dir, may update .usage-cache.json unless options.save === false.
// - getQuotaReport() delegates live quota lookup to the locally installed
//   `agy usage --json` CLI (which contacts Google's servers with the user's
//   sign-in) and may update .usage-cache.json for cycle totals unless
//   options.save === false or options.includeCycle === false.

const { version: CLI_VERSION } = require("../package.json");
const { resolveInstallDir, isTrustedInstallDir, readInstallMeta, isWsl } = require("./lib/paths");
const {
  getConfigDir,
  setConfigDir,
  readConfigFile,
  defaultConfig,
  LAYOUTS,
  LAYOUT_ORDER,
  PRESETS,
  PRESET_ORDER,
} = require("./lib/config");
const {
  visible,
  overageIssues,
  pricingIssues,
  widgetOptionIssues,
  droppedSettings,
} = require("./lib/config-check");
const {
  THEMES,
  THEME_ORDER,
  THEME_KINDS,
  THEME_ALIASES,
  GRADIENTS,
  GRADIENT_ORDER,
} = require("./lib/themes");
const { STYLES, STYLE_ORDER } = require("./lib/powerline");
const { WIDGET_DEFINITIONS } = require("./lib/widgets");
const { editFields } = require("./lib/widget-options");
const { USAGE_PERIODS, usageAvailable } = require("./lib/usage");
const { readQuota } = require("./lib/session");
const { formatPaceDelta, formatQuotaForecast } = require("./lib/formatters");
const {
  USAGE_WINDOWS,
  HEATMAP_DAYS,
  parseUsageWindow,
  collectUsageSummary,
  buildQuotaReport,
  quotaJson,
} = require("./cli/usage");
const { fetchAgyQuota } = require("./cli/agy-quota");
const { collectDoctorReport, publicDoctorJson } = require("./cli/doctor");

const COST_ESTIMATE_NOTE =
  "Offline API list-price estimate, not actual provider billing or subscription charges.";

const WINDOW_SECONDS = {
  "5h": 5 * 3600,
  weekly: 7 * 24 * 3600,
};

function withConfigDir(installDir, fn) {
  const prev = getConfigDir();
  setConfigDir(installDir);
  try {
    return fn();
  } finally {
    setConfigDir(prev);
  }
}

function getVersionInfo(options = {}) {
  const env = options.env || process.env;
  const installDir = options.installDir || resolveInstallDir();
  const meta = readInstallMeta(installDir);
  return {
    cliVersion: CLI_VERSION,
    installedVersion: meta?.version || null,
    nodeVersion: process.version,
    sqliteAvailable: usageAvailable(),
    platform: process.platform,
    isWsl: isWsl({ env }),
  };
}

// Clones config and masks user shell commands in `exec` widgets (`cmd`, plus
// legacy/compat `command`) so read-only consumers never leak embedded commands
// or secrets.
function redactConfig(config) {
  if (!config || typeof config !== "object") {
    return config;
  }
  const cloned = JSON.parse(JSON.stringify(config));
  if (Array.isArray(cloned.widgets)) {
    cloned.widgets = cloned.widgets.map((widget) => {
      if (widget && typeof widget === "object" && widget.id === "exec") {
        const next = { ...widget };
        let hasCommand = false;
        if (typeof next.cmd === "string") {
          hasCommand = hasCommand || Boolean(next.cmd.trim());
          next.cmd = "[redacted]";
        }
        if (typeof next.command === "string") {
          hasCommand = hasCommand || Boolean(next.command.trim());
          next.command = "[redacted]";
        }
        if (hasCommand) {
          next.hasCommand = true;
        }
        return next;
      }
      return widget;
    });
  }
  return cloned;
}

function getStatuslineConfig(options = {}) {
  const installDir = options.installDir || resolveInstallDir();
  const redactExec = options.redactExec !== false;
  const state = withConfigDir(installDir, () => readConfigFile());

  if (state.error) {
    return {
      exists: state.exists,
      valid: false,
      parseError: state.error,
      config: null,
      warnings: {
        unusableSettings: [],
        overageIssues: [],
        pricingIssues: [],
      },
    };
  }

  const raw = state.raw;
  const badOverage = raw === undefined ? [] : overageIssues(raw);
  const badPricing = raw === undefined ? [] : pricingIssues(raw);
  let unusableSettings = [];
  if (raw !== undefined) {
    const shownBelow = new Set([...badOverage, ...badPricing.map(visible)]);
    unusableSettings = [
      ...droppedSettings(raw).filter((issue) => !shownBelow.has(issue)),
      ...widgetOptionIssues(raw),
    ];
  }

  return {
    exists: state.exists,
    valid: true,
    parseError: null,
    config: redactExec ? redactConfig(state.config) : JSON.parse(JSON.stringify(state.config)),
    warnings: {
      unusableSettings,
      overageIssues: badOverage,
      pricingIssues: badPricing,
    },
  };
}

function widgetCategory(def) {
  if (def.layoutHelper) {
    return "layout";
  }
  if (def.quota || def.reset) {
    return "quota";
  }
  if (def.context) {
    return "context";
  }
  if (def.usage || def.id === "cost" || def.id === "totalTokens" || def.id.startsWith("cache")) {
    return "usage";
  }
  if (def.id === "git" || def.id.startsWith("git")) {
    return "git";
  }
  if (
    ["model", "mode", "agent", "subagents", "tasks", "queue", "title", "artifacts", "mcp"].includes(
      def.id
    )
  ) {
    return "agent";
  }
  if (["customText", "exec", "env"].includes(def.id)) {
    return "custom";
  }
  return "system";
}

function serializeWidgetOptions(id, baseConfig) {
  return editFields({ id }, baseConfig).map((field) => {
    const out = {
      key: field.key,
      label: field.label,
      help: field.help,
    };
    if (Array.isArray(field.values)) {
      out.values = field.values.filter((v) => v !== undefined);
    }
    if (typeof field.min === "number") {
      out.min = field.min;
    }
    if (typeof field.max === "number") {
      out.max = field.max;
    }
    return out;
  });
}

function getAvailableWidgets(options = {}) {
  const baseConfig = defaultConfig();
  const all = WIDGET_DEFINITIONS.map((def) => ({
    id: def.id,
    label: def.label,
    summary: def.summary,
    description: def.description,
    category: widgetCategory(def),
    unique: Boolean(def.unique),
    layoutHelper: Boolean(def.layoutHelper),
    requiresSqlite: Boolean(USAGE_PERIODS[def.id]),
    options: serializeWidgetOptions(def.id, baseConfig),
  }));

  const categories = [...new Set(all.map((w) => w.category))];
  const filter =
    typeof options.category === "string" && options.category.trim()
      ? options.category.trim().toLowerCase()
      : null;
  const widgets = filter ? all.filter((w) => w.category === filter) : all;

  return {
    count: widgets.length,
    categories,
    widgets,
  };
}

function getThemesCatalog(options = {}) {
  const validKinds = new Set(["dark", "light", "colorblind"]);
  const kindFilter =
    typeof options.kind === "string" && options.kind.trim()
      ? options.kind.trim().toLowerCase()
      : null;
  if (kindFilter && !validKinds.has(kindFilter)) {
    throw new RangeError(
      `Invalid theme kind "${options.kind}". Use one of: dark, light, colorblind`
    );
  }

  const aliasesByTheme = {};
  for (const [alias, target] of Object.entries(THEME_ALIASES || {})) {
    if (!aliasesByTheme[target]) {
      aliasesByTheme[target] = [];
    }
    aliasesByTheme[target].push(alias);
  }

  const themes = THEME_ORDER.filter((id) => id !== "custom")
    .map((id) => {
      const entry = THEMES[id];
      return {
        id,
        name: entry.name,
        kind: THEME_KINDS[id] || "dark",
        description: entry.description,
        aliases: aliasesByTheme[id] || [],
      };
    })
    .filter((entry) => !kindFilter || entry.kind === kindFilter);

  const presets = PRESET_ORDER.map((id) => ({
    id,
    name: PRESETS[id].name,
    description: PRESETS[id].description,
    widgetIds: PRESETS[id].widgets.map((w) => w.id),
  }));

  const layouts = LAYOUT_ORDER.map((id) => ({
    id,
    name: LAYOUTS[id].name,
    description: LAYOUTS[id].description,
  }));

  const caps = STYLE_ORDER.map((id) => ({
    id,
    name: STYLES[id].name,
    description: STYLES[id].description,
  }));

  const gradients = GRADIENT_ORDER.map((id) => ({
    id,
    name: GRADIENTS[id].name,
    description: GRADIENTS[id].description,
  }));

  return {
    themes,
    presets,
    layouts,
    caps,
    gradients,
  };
}

// Reads local SQLite conversation history (Node 22.13+).
// Pass `save: false` to prevent writing `.usage-cache.json` inside the install
// directory (defaults to `isTrustedInstallDir(installDir)`).
function getUsageReport(options = {}) {
  const windowArg = options.window ?? "30d";
  const days = parseUsageWindow(windowArg);
  if (days === null) {
    throw new RangeError(
      `Invalid usage window "${windowArg}". Use one of: ${USAGE_WINDOWS.map((d) => `${d}d`).join(", ")}`
    );
  }

  const installDir = options.installDir || resolveInstallDir();
  const trusted = isTrustedInstallDir(installDir);
  const save = options.save !== undefined ? Boolean(options.save) : trusted;
  const summary = withConfigDir(installDir, () => {
    const config = readConfigFile().config ?? defaultConfig();
    return collectUsageSummary(config, {
      days,
      heatmapDays: HEATMAP_DAYS,
      forceRefresh: Boolean(options.refresh),
      save,
      ...(Number.isFinite(options.now) ? { now: options.now } : {}),
      ...(typeof options.isAvailable === "function" ? { isAvailable: options.isAvailable } : {}),
    });
  });

  // Shallow clone drops the non-enumerable/Symbol SUMMARY_CACHE property.
  return {
    ...summary,
    costNote: COST_ESTIMATE_NOTE,
  };
}

function enrichQuotaBuckets(buckets, lang) {
  if (!buckets || typeof buckets !== "object") {
    return null;
  }
  const out = {};
  const payload = { quota: buckets };
  for (const [id, raw] of Object.entries(buckets)) {
    const winSeconds = WINDOW_SECONDS[raw?.window] || 0;
    const parsed = winSeconds > 0 ? readQuota(payload, id, winSeconds, lang) : null;
    const remainingPct = parsed ? parsed.remaining : null;
    const usedPct = remainingPct !== null ? Math.round((100 - remainingPct) * 10) / 10 : null;
    const elapsedPct = parsed?.elapsedPct != null ? Math.round(parsed.elapsedPct * 10) / 10 : null;
    const paceDelta = parsed ? formatPaceDelta(parsed, false) || null : null;
    const forecastCountdown = parsed
      ? formatQuotaForecast(parsed, { format: "countdown", lang }) || null
      : null;
    const willLastUntilReset =
      usedPct !== null && elapsedPct !== null ? usedPct <= elapsedPct : null;

    out[id] = {
      ...raw,
      remainingPct,
      usedPct,
      elapsedPct,
      resetFormatted: parsed?.reset || null,
      paceDelta,
      forecastCountdown,
      willLastUntilReset,
    };
  }
  return out;
}

// Queries live quotas via the locally installed `agy usage --json` CLI (agy
// contacts Google's servers with the user's sign-in; agy-powerline opens no
// socket itself). Pass `save: false` to avoid writing `.usage-cache.json`, or
// `includeCycle: false` to skip local SQLite cycle aggregation altogether.
function getQuotaReport(options = {}) {
  const installDir = options.installDir || resolveInstallDir();
  const trusted = isTrustedInstallDir(installDir);
  const save = options.save !== undefined ? Boolean(options.save) : trusted;
  const includeCycle = options.includeCycle !== false;
  const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const fetchQuota = options.fetchQuota || fetchAgyQuota;

  const { config, summary } = withConfigDir(installDir, () => {
    const cfg = readConfigFile().config ?? defaultConfig();
    const sum =
      includeCycle && usageAvailable()
        ? collectUsageSummary(cfg, {
            days: 7,
            heatmapDays: 7,
            forceRefresh: false,
            save,
            now: nowMs,
          })
        : { available: false };
    return { config: cfg, summary: sum };
  });

  let fetched;
  try {
    fetched = fetchQuota();
  } catch {
    fetched = { ok: false, error: "failed" };
  }

  const report = buildQuotaReport(summary, fetched, config, nowMs);
  const serialized = quotaJson(report);

  if (serialized.error) {
    return {
      ok: false,
      error: serialized.error,
      fetchedAt: null,
      buckets: null,
      cycle: null,
    };
  }

  return {
    ok: true,
    error: null,
    fetchedAt: serialized.fetchedAt,
    buckets: enrichQuotaBuckets(serialized.buckets, config.language),
    cycle: serialized.cycle || null,
  };
}

async function runDiagnostics(options = {}) {
  const report = await collectDoctorReport({
    installDir: options.installDir,
    settingsPath: options.settingsPath,
    includeSpawn: options.includeSpawn === true,
    includeProblemLog: options.includeProblemLog !== false,
    redact: options.redact !== false,
    env: options.env,
  });
  return publicDoctorJson(report);
}

module.exports = {
  COST_ESTIMATE_NOTE,
  getVersionInfo,
  redactConfig,
  getStatuslineConfig,
  getAvailableWidgets,
  getThemesCatalog,
  getUsageReport,
  getQuotaReport,
  runDiagnostics,
};
