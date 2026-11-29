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
const {
  usageAvailable,
  recentDays,
  cachePath,
  readCache,
  saveCache,
  refresh,
  sum,
  sumCost,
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

function withTotal(entry, cost) {
  const input = Number(entry?.input) || 0;
  const output = Number(entry?.output) || 0;
  return { input, output, total: input + output, estimatedUsd: roundUsd(cost?.totalUsd) };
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
    today: withTotal(sum(cache, todayDays), sumCost(cache, todayDays, pricing)),
    week: withTotal(sum(cache, weekDays), sumCost(cache, weekDays, pricing)),
    month: withTotal(sum(cache, monthDays), sumCost(cache, monthDays, pricing)),
  };

  const dayKeys = recentDays(now, days, timeZone).reverse();
  const daily = dayKeys.map((date) => ({
    date,
    ...withTotal(sum(cache, [date]), sumCost(cache, [date], pricing)),
  }));

  return {
    available: true,
    timeZone: zone,
    days,
    totals,
    daily,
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

  lines.push(heading("Summary"));
  for (const [label, bucket] of summaryRows) {
    const totalStr = formatTokens(bucket.total).padStart(7);
    const estCost =
      bucket.total > 0 && Number.isFinite(bucket.estimatedUsd)
        ? formatCost({ totalUsd: bucket.estimatedUsd, estimated: true })
        : "";
    const costPart = estCost ? `  ${estCost.padStart(8)}` : "";
    const detail = `(${formatTokens(bucket.input)} in${splitSep}${formatTokens(bucket.output)} out)`;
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
    const barWidth = width >= 56 ? Math.max(8, Math.min(20, width - 48)) : 0;

    lines.push("");
    lines.push(
      heading(`Daily breakdown (${summary.days === 1 ? "1 day" : `${summary.days} days`})`)
    );

    if (!shownRows.length) {
      lines.push(muted(`  No token usage recorded in the last ${summary.days} days.`));
    } else {
      const header =
        `  ${"Date".padEnd(11)} ${"Total".padStart(8)} ${"Input".padStart(9)} ${"Output".padStart(9)}` +
        (barWidth ? "   Activity" : "");
      lines.push(muted(header));

      for (const row of shownRows) {
        const totalCol = formatTokens(row.total).padStart(8);
        const inputCol = formatTokens(row.input).padStart(9);
        const outputCol = formatTokens(row.output).padStart(9);
        const barCol = barWidth
          ? `   ${renderBar(row.total, maxTotal, barWidth, { colors, ascii })}`
          : "";
        if (row.total === 0) {
          lines.push(
            muted(`  ${row.date.padEnd(11)} ${totalCol} ${inputCol} ${outputCol}`) + barCol
          );
        } else {
          lines.push(
            `  ${row.date.padEnd(11)} ${valueText(totalCol)} ${inputCol} ${outputCol}${barCol}`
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

  const { conversations, scanned, cached, skipped, truncated } = summary.meta;
  const convWord = conversations === 1 ? "conversation" : "conversations";
  const parts = [`${scanned} scanned`, `${cached} cached`];
  if (skipped > 0) {
    parts.push(`${skipped} skipped`);
  }
  lines.push("");
  lines.push(muted(`Read-only local scan${sep}${conversations} ${convWord} (${parts.join(", ")})`));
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
