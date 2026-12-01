// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// On-demand local token usage summary (`agy-powerline usage`). Reads agy's
// local conversation SQLite databases strictly read-only via src/lib/usage.js
// and never prints conversation IDs, filenames, paths, or message content.

const { setConfigDir, readConfigFile, defaultConfig, themeColors } = require("../lib/shared");
const { resolveInstallDir, isTrustedInstallDir } = require("../lib/paths");
const {
  resolveColorDepth,
  resolveAscii,
  setActiveDepth,
  getActiveDepth,
  fg,
  BOLD,
  RESET,
} = require("../lib/colors");
const { formatTokens, formatCost, stripControl } = require("../lib/formatters");
const { clipText } = require("../lib/text-width");
const {
  usageAvailable,
  recentDays,
  cachePath,
  readCache,
  saveCache,
  refresh,
  sum,
  sumModels,
  sumCostByDay,
  machineZone,
} = require("../lib/usage");
const { makeUi } = require("./tui-style");

const DEFAULT_DAYS = 7;
const MAX_DAYS = 90;
const CLI_READ_BUDGET_MS = 5000;
const CLI_MAX_CONVERSATION_FILES = 2000;

function parseDaysOption(raw) {
  if (raw === undefined) {
    return DEFAULT_DAYS;
  }
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) {
    return null;
  }
  const n = Number.parseInt(str, 10);
  return n >= 1 && n <= MAX_DAYS ? n : null;
}

function validTimeZone(tz) {
  if (!tz || typeof tz !== "string") {
    return "";
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "";
  }
}

function roundUsd(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10000) / 10000 : 0;
}

// One decimal place of a percentage, 0 when there's nothing to divide by.
function percent(part, whole) {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
}

// A model bucket's tokens with the >200K tier folded in: the tier only
// changes the price, not what the tokens were.
function bucketTokens(bucket) {
  const add = (key) => (bucket[key] ?? 0) + (bucket[`${key}Gt`] ?? 0);
  return {
    input: add("input"),
    output: add("output"),
    cached: add("cached"),
    cacheCreate: add("cacheCreate"),
  };
}

// Input and output (what the bar's token widgets count), plus cache reads and
// their share of the prompt: input, cache reads and cache writes add up to
// the whole prompt.
function withTotal(entry, models, totalUsd, hasUsage) {
  const input = Number(entry?.input) || 0;
  const output = Number(entry?.output) || 0;
  let cached = 0;
  let cacheCreate = 0;
  for (const bucket of Object.values(models)) {
    const tokens = bucketTokens(bucket);
    cached += tokens.cached;
    cacheCreate += tokens.cacheCreate;
  }
  return {
    input,
    output,
    total: input + output,
    cached,
    cachedShare: percent(cached, input + cached + cacheCreate),
    estimatedUsd: hasUsage ? roundUsd(totalUsd) : 0,
  };
}

function periodTotals(cache, dayKeys, pricing) {
  const { models } = sumModels(cache, dayKeys);
  const { hasUsage, totalUsd } = sumCostByDay(cache, dayKeys, pricing);
  return withTotal(sum(cache, dayKeys), models, totalUsd, hasUsage);
}

// Per-model tokens, share of the window's tokens and estimated cost, most
// used first. Model names come from agy's databases: sanitized when cached,
// and again here before they're printed or written as JSON.
function modelBreakdown(cache, dayKeys, pricing) {
  const { models } = sumModels(cache, dayKeys);
  const { byModelUsd } = sumCostByDay(cache, dayKeys, pricing);
  const rows = Object.entries(models)
    .map(([name, bucket]) => {
      const tokens = bucketTokens(bucket);
      return {
        model: stripControl(name) || "unknown",
        input: tokens.input,
        output: tokens.output,
        total: tokens.input + tokens.output,
        cached: tokens.cached,
        estimatedUsd: roundUsd(byModelUsd[name] ?? 0),
      };
    })
    .filter((row) => row.total + row.cached > 0);
  const windowTotal = rows.reduce((acc, row) => acc + row.total, 0);
  return rows
    .map((row) => ({ ...row, share: percent(row.total, windowTotal) }))
    .sort((a, b) => b.total - a.total || a.model.localeCompare(b.model));
}

function collectUsageSummary(config, options = {}) {
  const days = options.days ?? DEFAULT_DAYS;
  const forceRefresh = options.forceRefresh === true;
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const save = options.save !== false;
  const isAvailable = options.isAvailable || usageAvailable;
  const budgetMs = Number.isFinite(options.budgetMs) ? options.budgetMs : CLI_READ_BUDGET_MS;
  const maxFiles = Number.isFinite(options.maxFiles)
    ? options.maxFiles
    : CLI_MAX_CONVERSATION_FILES;

  const timeZone = validTimeZone(config?.clock?.timeZone);
  const zone = stripControl(timeZone || machineZone() || "local");

  if (!isAvailable()) {
    return {
      available: false,
      reason: "sqlite_unavailable",
      nodeVersion: process.version,
      timeZone: zone,
      days,
      totals: null,
      daily: [],
      models: [],
      meta: null,
    };
  }

  const file = save ? cachePath() : null;
  let cache = readCache(cachePath());
  if (cache.tz !== (timeZone || machineZone())) {
    cache = { tz: timeZone || machineZone(), files: {} };
  }

  // Always scan at least 30 days so Today / 7d / 30d totals are complete and
  // tokensMonth cache entries are never evicted by a shorter --days query.
  const scanStats = { conversations: 0, scanned: 0, cached: 0, skipped: 0, truncated: false };
  const changed = refresh(cache, Math.max(30, days), timeZone, {
    budgetMs,
    force: forceRefresh,
    maxFiles,
    scanStats,
  });

  if (file && (changed || forceRefresh)) {
    saveCache(file, cache);
  }

  const pricing = config?.pricing;
  const todayDays = recentDays(now, 1, timeZone);
  const weekDays = recentDays(now, 7, timeZone);
  const monthDays = recentDays(now, 30, timeZone);
  const totals = {
    today: periodTotals(cache, todayDays, pricing),
    week: periodTotals(cache, weekDays, pricing),
    month: periodTotals(cache, monthDays, pricing),
  };

  const dayKeys = recentDays(now, days, timeZone).reverse();
  const daily = dayKeys.map((date) => ({ date, ...periodTotals(cache, [date], pricing) }));
  const models = modelBreakdown(cache, dayKeys, pricing);

  return {
    available: true,
    timeZone: zone,
    days,
    totals,
    daily,
    models,
    meta: scanStats,
  };
}

function renderBar(total, maxTotal, width, { colors, ascii }) {
  const plain = getActiveDepth() === "none";
  const filled =
    total > 0 && maxTotal > 0 ? Math.max(1, Math.round((total / maxTotal) * width)) : 0;
  const empty = Math.max(0, width - filled);
  const fillChar = ascii ? "#" : "█";
  const emptyChar = ascii ? "." : "░";
  if (plain) {
    return fillChar.repeat(filled) + emptyChar.repeat(empty);
  }
  const fillPart = filled > 0 ? `${fg(colors.context)}${fillChar.repeat(filled)}${RESET}` : "";
  const emptyPart = empty > 0 ? `${fg(colors.track)}${emptyChar.repeat(empty)}${RESET}` : "";
  return fillPart + emptyPart;
}

function formatUsageSummary(summary, options = {}) {
  const colors = options.colors || themeColors(defaultConfig().theme);
  const ascii = options.ascii === true;
  const width = Number.isFinite(options.width) && options.width > 0 ? options.width : 80;
  const ui = makeUi(colors, { ascii, width });
  const sep = ascii ? " - " : " · ";
  const splitSep = ascii ? ", " : " · ";
  const plain = getActiveDepth() === "none";
  const muted = (text) => (plain ? text : ui.muted(text));
  const heading = (text) => (plain ? text : ui.accentText(text));
  const title = (text) => (plain ? text : ui.wordmark(text));
  const valueText = (text) => (plain ? text : `${fg(colors.fiveHour)}${BOLD}${text}${RESET}`);

  const windowLabel = summary.days === 1 ? "today" : `last ${summary.days} days`;
  const lines = [
    `${title("agy-powerline usage")}${muted(`${sep}${windowLabel}${sep}${summary.timeZone}`)}`,
    "",
  ];

  if (!summary.available) {
    lines.push(
      `Local usage history requires Node.js 22.13+ (built-in node:sqlite). Current runtime: ${summary.nodeVersion}.`
    );
    return lines.join("\n") + "\n";
  }

  const { today, week, month } = summary.totals;
  const summaryRows = [
    ["Today", today],
    ["Last 7d", week],
    ["Last 30d", month],
  ];

  const estimate = (usd) => (usd > 0 ? formatCost({ totalUsd: usd, estimated: true }) : "");

  lines.push(heading("Summary"));
  for (const [label, bucket] of summaryRows) {
    const totalStr = formatTokens(bucket.total).padStart(7);
    const estCost =
      bucket.total > 0 && Number.isFinite(bucket.estimatedUsd)
        ? formatCost({ totalUsd: bucket.estimatedUsd, estimated: true })
        : "";
    const costPart = estCost ? `  ${estCost.padStart(8)}` : "";
    const cacheHit =
      bucket.cached > 0 ? `${splitSep}${Math.round(bucket.cachedShare)}% cache hit` : "";
    const detail = `(${formatTokens(bucket.input)} in${splitSep}${formatTokens(bucket.output)} out${cacheHit})`;
    lines.push(`  ${label.padEnd(10)} ${valueText(totalStr)}${costPart}   ${muted(detail)}`);
  }

  const activeDaily = summary.daily.filter((row) => row.total > 0);
  const hasAnyUsage = month.total > 0 || activeDaily.length > 0;

  if (!hasAnyUsage) {
    lines.push("");
    lines.push(
      muted(
        "No token usage found in local Antigravity conversations (~/.gemini/antigravity-cli/conversations)."
      )
    );
  } else {
    const shownRows = summary.days <= 14 ? summary.daily : activeDaily;
    const maxTotal = Math.max(0, ...shownRows.map((row) => row.total));
    const barWidth = width >= 66 ? Math.max(8, Math.min(20, width - 58)) : 0;

    lines.push("");
    lines.push(
      heading(`Daily breakdown (${summary.days === 1 ? "1 day" : `${summary.days} days`})`)
    );

    if (!shownRows.length) {
      lines.push(muted(`  No token usage recorded in the last ${summary.days} days.`));
    } else {
      const header =
        `  ${"Date".padEnd(11)} ${"Total".padStart(8)} ${"Input".padStart(9)} ${"Output".padStart(9)} ${"Cost".padStart(9)}` +
        (barWidth ? "   Activity" : "");
      lines.push(muted(header));

      for (const row of shownRows) {
        const totalCol = formatTokens(row.total).padStart(8);
        const inputCol = formatTokens(row.input).padStart(9);
        const outputCol = formatTokens(row.output).padStart(9);
        const costCol = estimate(row.estimatedUsd).padStart(9);
        const barCol = barWidth
          ? `   ${renderBar(row.total, maxTotal, barWidth, { colors, ascii })}`
          : "";
        if (row.total === 0) {
          lines.push(
            muted(`  ${row.date.padEnd(11)} ${totalCol} ${inputCol} ${outputCol} ${costCol}`) +
              barCol
          );
        } else {
          lines.push(
            `  ${row.date.padEnd(11)} ${valueText(totalCol)} ${inputCol} ${outputCol} ${costCol}${barCol}`
          );
        }
      }

      if (summary.days > 14 && shownRows.length < summary.daily.length) {
        lines.push(
          muted(
            `  Showing ${shownRows.length} active ${shownRows.length === 1 ? "day" : "days"} of ${summary.days}.`
          )
        );
      }
    }
  }

  const modelRows = summary.models ?? [];
  if (modelRows.length) {
    const longest = Math.max(...modelRows.map((row) => row.model.length));
    const nameWidth = Math.max(5, Math.min(30, width - 34, longest));
    lines.push("");
    lines.push(heading(`Models (${summary.days === 1 ? "1 day" : `${summary.days} days`})`));
    lines.push(
      muted(
        `  ${"Model".padEnd(nameWidth)} ${"Total".padStart(8)} ${"Share".padStart(6)} ${"Cost".padStart(9)}`
      )
    );
    for (const row of modelRows) {
      const name = clipText(row.model, nameWidth, ascii).padEnd(nameWidth);
      const share = `${row.share > 0 && row.share < 1 ? "<1" : Math.round(row.share)}%`;
      const total = valueText(formatTokens(row.total).padStart(8));
      lines.push(
        `  ${name} ${total} ${share.padStart(6)} ${estimate(row.estimatedUsd).padStart(9)}`
      );
    }
    lines.push(muted('  Costs are estimates from list prices; set your own with "pricing".'));
  }

  const { conversations, scanned, cached, skipped, truncated } = summary.meta;
  const convWord = conversations === 1 ? "conversation" : "conversations";
  const parts = [`${scanned} scanned`, `${cached} cached`];
  if (skipped > 0) {
    parts.push(`${skipped} skipped`);
  }
  lines.push("");
  lines.push(muted(`Read-only local scan${sep}${conversations} ${convWord} (${parts.join(", ")})`));
  if (skipped > 0) {
    const which = skipped === 1 ? "1 conversation" : `${skipped} conversations`;
    const whose = skipped === 1 ? "its" : "their";
    lines.push(
      muted(
        `${which} skipped: locked, busy or not in agy's format, so ${whose} usage isn't counted and the totals can be low. Re-run later to retry.`
      )
    );
  }
  if (truncated) {
    lines.push(muted("Scan limit reached; showing partial results. Re-run to finish caching."));
  }

  return lines.join("\n") + "\n";
}

function loadConfigSafe() {
  try {
    return readConfigFile();
  } catch {
    return defaultConfig();
  }
}

function usageCommand(options = {}) {
  const days = parseDaysOption(options.days);
  if (days === null) {
    console.error(`error: --days must be an integer between 1 and ${MAX_DAYS}`);
    process.exitCode = 1;
    return;
  }

  const installDir = resolveInstallDir();
  setConfigDir(installDir);
  const config = loadConfigSafe();
  const trusted = isTrustedInstallDir(installDir);

  const summary = collectUsageSummary(config, {
    days,
    forceRefresh: Boolean(options.refresh),
    save: trusted,
  });

  if (options.json) {
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    return;
  }

  const depth = resolveColorDepth({ configColor: config.color, env: process.env });
  const ascii = resolveAscii(config, {}, process.env);
  const colors = themeColors(config.theme, config.customTheme);
  const width = process.stdout.columns || 80;
  const previousDepth = getActiveDepth();
  setActiveDepth(depth);
  let output;
  try {
    output = formatUsageSummary(summary, { colors, ascii, width });
  } finally {
    setActiveDepth(previousDepth);
  }
  process.stdout.write(output);
}

module.exports = {
  DEFAULT_DAYS,
  MAX_DAYS,
  CLI_READ_BUDGET_MS,
  CLI_MAX_CONVERSATION_FILES,
  parseDaysOption,
  collectUsageSummary,
  formatUsageSummary,
  usageCommand,
};
