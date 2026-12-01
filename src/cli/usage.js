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
  mix,
  BOLD,
  RESET,
} = require("../lib/colors");
const { formatTokens, formatCost, stripControl, visibleWidth } = require("../lib/formatters");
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
const { canonicalModelName, isResolvedModel } = require("../lib/pricing");
const { makeUi } = require("./tui-style");

const DEFAULT_DAYS = 7;
const MAX_DAYS = 90;
const USAGE_VIEWS = ["daily", "weekly", "monthly", "heatmap"];
const DEFAULT_DAYS_BY_VIEW = {
  daily: DEFAULT_DAYS,
  weekly: 56,
  monthly: 90,
  heatmap: 84,
};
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
function withTotal(entry, models, totalUsd, hasUsage, cacheSavingsUsd = 0) {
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
    cacheSavingsUsd: hasUsage ? roundUsd(cacheSavingsUsd) : 0,
  };
}

function periodTotals(cache, dayKeys, pricing) {
  const { models } = sumModels(cache, dayKeys);
  const { hasUsage, totalUsd, cacheSavingsUsd } = sumCostByDay(cache, dayKeys, pricing);
  return withTotal(sum(cache, dayKeys), models, totalUsd, hasUsage, cacheSavingsUsd);
}

// Per-model tokens, share of the window's tokens and estimated cost, most
// used first, one row per base model (effort and trial variants folded in;
// each raw name is still priced on its own). Usage agy recorded without a
// model name gets no row, but still counts toward every share, so the shares
// never claim more of the window than a model used. Model names come from
// agy's databases: sanitized when cached, and again here before they're
// printed or written as JSON.
function modelBreakdown(cache, dayKeys, pricing) {
  const { models } = sumModels(cache, dayKeys);
  const { byModelUsd, byModelSavingsUsd } = sumCostByDay(cache, dayKeys, pricing);
  const merged = new Map();
  for (const [name, bucket] of Object.entries(models)) {
    const model = stripControl(canonicalModelName(name)) || "unknown";
    const tokens = bucketTokens(bucket);
    const row = merged.get(model) ?? {
      model,
      input: 0,
      output: 0,
      cached: 0,
      usd: 0,
      saved: 0,
    };
    row.input += tokens.input;
    row.output += tokens.output;
    row.cached += tokens.cached;
    row.usd += byModelUsd[name] ?? 0;
    row.saved += byModelSavingsUsd?.[name] ?? 0;
    merged.set(model, row);
  }
  const rows = [...merged.values()]
    .map(({ usd, saved, ...row }) => ({
      ...row,
      total: row.input + row.output,
      estimatedUsd: roundUsd(usd),
      cacheSavingsUsd: roundUsd(saved),
    }))
    .filter((row) => row.total + row.cached > 0);
  const windowTotal = rows.reduce((acc, row) => acc + row.total, 0);
  return rows
    .filter((row) => isResolvedModel(row.model))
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

const BOX_ROUND = { tl: "╭", tr: "╮", bl: "╰", br: "╯", h: "─", v: "│" };
const BOX_ASCII = { tl: "+", tr: "+", bl: "+", br: "+", h: "-", v: "|" };

function paint(text, seq, plain) {
  return plain || !seq ? text : `${seq}${text}${RESET}`;
}

function visibleLen(text) {
  return visibleWidth(text);
}

function padRightVisible(text, target) {
  const gap = target - visibleLen(text);
  return gap > 0 ? text + " ".repeat(gap) : text;
}

function spreadLine(left, right, totalWidth) {
  const gap = totalWidth - visibleLen(left) - visibleLen(right);
  return gap >= 2 ? left + " ".repeat(gap) + right : `${left}  ${right}`;
}

function drawCard(title, body, cardWidth, { colors, ascii, plain, accent = false }) {
  const box = ascii ? BOX_ASCII : BOX_ROUND;
  const inner = Math.max(8, cardWidth - 4);
  const borderSeq = plain ? "" : fg(accent ? colors.context : colors.track);
  const titleSeq = plain ? "" : `${BOLD}${fg(colors.context)}`;
  const edge = (s) => paint(s, borderSeq, plain);
  const maxTitle = Math.max(1, cardWidth - 5);
  const labelText = title ? ` ${clipText(title, maxTitle, ascii)} ` : "";
  const label = title ? paint(labelText, titleSeq, plain) : "";
  const fillCount = Math.max(0, cardWidth - 3 - visibleLen(labelText));
  const top = edge(box.tl + box.h) + label + edge(box.h.repeat(fillCount) + box.tr);
  const rows = body.map((line) => {
    const len = visibleLen(line);
    const trimmed = len > inner ? clipText(line, inner, ascii) : line;
    const pad = " ".repeat(Math.max(0, inner - visibleLen(trimmed)));
    return `${edge(box.v)} ${trimmed}${pad} ${edge(box.v)}`;
  });
  const bottom = edge(box.bl + box.h.repeat(Math.max(0, cardWidth - 2)) + box.br);
  return [top, ...rows, bottom];
}

function joinColumns(columns) {
  const height = Math.max(...columns.map((col) => col.length));
  return Array.from({ length: height }, (_, i) =>
    columns
      .map((col) => {
        if (i < col.length) {
          return col[i];
        }
        return " ".repeat(col.length ? visibleLen(col[0]) : 0);
      })
      .join(" ")
  );
}

function renderBar(total, maxTotal, width, { colors, ascii, color = null }) {
  const plain = getActiveDepth() === "none";
  const filled =
    total > 0 && maxTotal > 0 ? Math.max(1, Math.round((total / maxTotal) * width)) : 0;
  const empty = Math.max(0, width - filled);
  const fillChar = ascii ? "#" : "━";
  const emptyChar = ascii ? "." : "─";
  if (plain) {
    return fillChar.repeat(filled) + emptyChar.repeat(empty);
  }
  const barColor = color || colors.context;
  const fillPart = filled > 0 ? `${fg(barColor)}${fillChar.repeat(filled)}${RESET}` : "";
  const emptyPart = empty > 0 ? `${fg(colors.track)}${emptyChar.repeat(empty)}${RESET}` : "";
  return fillPart + emptyPart;
}

function modelDotColor(name, colors) {
  const lower = String(name || "").toLowerCase();
  if (lower.includes("claude")) {
    return colors.thirdParty || colors.caution;
  }
  if (lower.includes("gemini")) {
    return colors.model;
  }
  return colors.meta;
}

// Readable label for a Models card row. Rows are already named base models
// (`canonicalModelName`, unnamed ones left out), so a Gemini/Claude id only
// needs title case: `gemini-4-hydrogen` -> `Gemini 4 Hydrogen`. Custom pricing
// keys stay as the user wrote them.
function formatUsageModelName(name) {
  const raw = String(name || "").trim();
  if (!/^(gemini|claude)-/i.test(raw)) {
    return raw;
  }
  return raw
    .toLowerCase()
    .split("-")
    .filter(Boolean)
    .map((word) => (/^\d/.test(word) ? word : word[0].toUpperCase() + word.slice(1)))
    .join(" ");
}

const SPARK_UNICODE = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];
const SPARK_ASCII = [".", "_", "-", "=", "+", "*", "#", "@"];
const HEAT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const HEAT_WEEKDAYS = ["Mon", "   ", "Wed", "   ", "Fri", "   ", "Sun"];
const HEAT_PLAIN_UNICODE = ["·", "░", "▒", "▓", "█"];
const HEAT_PLAIN_ASCII = [".", ":", "+", "#", "@"];
const HEAT_MIX_WEIGHTS = [0, 0.3, 0.55, 0.8, 1];

function parseIsoDateUtc(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  if (!m) {
    return null;
  }
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

function isoDateUtc(d) {
  return d.toISOString().slice(0, 10);
}

// ISO-8601 week key ("YYYY-Www") computed strictly in UTC so calendar-day
// rollups never shift across local DST boundaries.
function isoWeekKey(dateStr) {
  const d = parseIsoDateUtc(dateStr);
  if (!d) {
    return String(dateStr || "");
  }
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function rollupDaily(daily, mode) {
  const groups = new Map();
  for (const row of daily || []) {
    const key = mode === "weekly" ? isoWeekKey(row.date) : String(row.date || "").slice(0, 7);
    if (!key) {
      continue;
    }
    let agg = groups.get(key);
    if (!agg) {
      agg = {
        period: key,
        startDate: row.date,
        endDate: row.date,
        activeDays: 0,
        input: 0,
        output: 0,
        total: 0,
        cached: 0,
        estimatedUsd: 0,
        cacheSavingsUsd: 0,
      };
      groups.set(key, agg);
    }
    agg.endDate = row.date;
    agg.input += Number(row.input) || 0;
    agg.output += Number(row.output) || 0;
    agg.total += Number(row.total) || 0;
    agg.cached += Number(row.cached) || 0;
    agg.estimatedUsd += Number(row.estimatedUsd) || 0;
    agg.cacheSavingsUsd += Number(row.cacheSavingsUsd) || 0;
    if ((Number(row.total) || 0) > 0) {
      agg.activeDays += 1;
    }
  }
  return [...groups.values()].map((agg) => ({
    ...agg,
    cachedShare: percent(agg.cached, agg.input + agg.cached),
    estimatedUsd: roundUsd(agg.estimatedUsd),
    cacheSavingsUsd: roundUsd(agg.cacheSavingsUsd),
  }));
}

function computeActivityStats(daily) {
  const rows = Array.isArray(daily) ? daily : [];
  let activeDays = 0;
  let totalTokens = 0;
  let totalUsd = 0;
  let longestStreak = 0;
  let run = 0;

  for (const row of rows) {
    const tok = Number(row?.total) || 0;
    if (tok > 0) {
      activeDays += 1;
      totalTokens += tok;
      totalUsd += Number(row?.estimatedUsd) || 0;
      run += 1;
      if (run > longestStreak) {
        longestStreak = run;
      }
    } else {
      run = 0;
    }
  }

  // Current streak counts consecutive active days ending at the latest day,
  // or ending yesterday if today has no usage yet.
  let currentStreak = 0;
  let idx = rows.length - 1;
  if (idx >= 0 && (Number(rows[idx]?.total) || 0) === 0) {
    idx -= 1;
  }
  while (idx >= 0 && (Number(rows[idx]?.total) || 0) > 0) {
    currentStreak += 1;
    idx -= 1;
  }

  return {
    activeDays,
    totalDays: rows.length,
    avgTokens: activeDays > 0 ? Math.round(totalTokens / activeDays) : 0,
    avgUsd: activeDays > 0 ? roundUsd(totalUsd / activeDays) : 0,
    currentStreak,
    longestStreak,
  };
}

function renderSparkline(values, { colors, ascii, plain }) {
  const nums = (values || []).map((v) => Math.max(0, Number(v) || 0));
  if (!nums.length) {
    return "";
  }
  const maxVal = Math.max(0, ...nums);
  const chars = ascii ? SPARK_ASCII : SPARK_UNICODE;
  const idle = ascii ? "." : "·";
  return nums
    .map((val) => {
      if (val <= 0 || maxVal <= 0) {
        return paint(idle, fg(colors.track), plain);
      }
      const ratio = val / maxVal;
      const idx = Math.min(chars.length - 1, Math.max(0, Math.round(ratio * (chars.length - 1))));
      const color = ratio >= 0.65 ? colors.fiveHour : colors.context;
      return paint(chars[idx], fg(color), plain);
    })
    .join("");
}

function heatmapLevel(val, maxVal) {
  if (val <= 0 || maxVal <= 0) {
    return 0;
  }
  const ratio = val / maxVal;
  if (ratio < 0.15) {
    return 1;
  }
  if (ratio < 0.35) {
    return 2;
  }
  if (ratio < 0.65) {
    return 3;
  }
  return 4;
}

function renderHeatmapCell(level, { colors, ascii, plain }) {
  const lvl = Math.max(0, Math.min(4, level));
  if (plain) {
    return (ascii ? HEAT_PLAIN_ASCII : HEAT_PLAIN_UNICODE)[lvl];
  }
  if (ascii) {
    const ch = HEAT_PLAIN_ASCII[lvl];
    const color =
      lvl === 0 ? colors.track : mix(colors.track, colors.fiveHour, HEAT_MIX_WEIGHTS[lvl]);
    return paint(ch, fg(color), false);
  }
  const color =
    lvl === 0 ? colors.track : mix(colors.track, colors.fiveHour, HEAT_MIX_WEIGHTS[lvl]);
  return paint("■", fg(color), false);
}

function renderHeatmapCard(daily, { colors, ascii, plain, panelWidth, days }) {
  const innerWidth = Math.max(20, panelWidth - 4);
  const sep = ascii ? " - " : " · ";
  const muted = (text) => paint(text, fg(colors.meta), plain);
  const accentText = (text) => paint(text, `${fg(colors.context)}${BOLD}`, plain);
  const valueText = (text) => paint(text, `${fg(colors.fiveHour)}${BOLD}`, plain);
  const rows = Array.isArray(daily) ? daily : [];

  const endDate =
    (rows.length && parseIsoDateUtc(rows[rows.length - 1].date)) ||
    parseIsoDateUtc(isoDateUtc(new Date()));
  const byDate = new Map(rows.map((r) => [r.date, Number(r.total) || 0]));

  // Align the grid to full ISO weeks (Mon..Sun) ending on endDate's Sunday.
  const endWeekday = (endDate.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  const endSunday = new Date(endDate.getTime() + (6 - endWeekday) * 86400000);
  const neededWeeks = Math.max(4, Math.ceil((Math.max(days || rows.length, 7) + endWeekday) / 7));
  const maxFitWeeks = Math.max(4, Math.floor((innerWidth - 5) / 2));
  const numWeeks = Math.min(neededWeeks, maxFitWeeks);
  const startMonday = new Date(endSunday.getTime() - (numWeeks * 7 - 1) * 86400000);

  const matrix = Array.from({ length: 7 }, () => []);
  let maxVal = 0;
  let totalWindow = 0;
  for (let w = 0; w < numWeeks; w++) {
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(startMonday.getTime() + (w * 7 + d) * 86400000);
      const key = isoDateUtc(cellDate);
      const isFuture = cellDate.getTime() > endDate.getTime();
      const val = isFuture ? -1 : (byDate.get(key) ?? 0);
      if (val > 0) {
        totalWindow += val;
        if (val > maxVal) {
          maxVal = val;
        }
      }
      matrix[d].push({ date: cellDate, val });
    }
  }

  // Month labels above week columns where a new month starts.
  const monthPos = new Map();
  let prevMonth = -1;
  for (let w = 0; w < numWeeks; w++) {
    const m = matrix[0][w].date.getUTCMonth();
    if (m !== prevMonth) {
      monthPos.set(w, HEAT_MONTHS[m]);
      prevMonth = m;
    }
  }
  if (monthPos.has(0) && monthPos.has(1)) {
    monthPos.delete(0);
  }
  let monthLine = "    ";
  for (let w = 0; w < numWeeks;) {
    const label = monthPos.get(w);
    if (label && w + 1 < numWeeks) {
      monthLine += label.padEnd(4);
      w += 2;
    } else if (label) {
      monthLine += label.slice(0, 2);
      w += 1;
    } else {
      monthLine += "  ";
      w += 1;
    }
  }

  const body = [muted(monthLine.trimEnd())];
  for (let d = 0; d < 7; d++) {
    const cells = matrix[d]
      .map(({ val }) =>
        val < 0
          ? "  "
          : `${renderHeatmapCell(heatmapLevel(val, maxVal), { colors, ascii, plain })} `
      )
      .join("");
    body.push(`${muted(HEAT_WEEKDAYS[d])} ${cells.trimEnd()}`);
  }

  const legendCells = [0, 1, 2, 3, 4]
    .map((lvl) => renderHeatmapCell(lvl, { colors, ascii, plain }))
    .join(" ");
  const legend = `${muted("Less")} ${legendCells} ${muted("More")}`;
  const stats = computeActivityStats(rows);
  const streakText =
    stats.longestStreak > 0
      ? `${sep}${accentText(`${stats.currentStreak}d`)} ${muted(`streak (best ${stats.longestStreak}d)`)}`
      : "";
  const summaryRight = `${valueText(formatTokens(totalWindow))} ${muted(`across ${stats.activeDays} active ${stats.activeDays === 1 ? "day" : "days"}`)}${streakText}`;
  body.push("");
  if (visibleLen(legend) + visibleLen(summaryRight) + 3 <= innerWidth) {
    body.push(spreadLine(legend, summaryRight, innerWidth));
  } else {
    body.push(legend);
    body.push(summaryRight);
  }

  const title = `Activity heatmap (${numWeeks} ${numWeeks === 1 ? "week" : "weeks"})`;
  return drawCard(title, body, panelWidth, { colors, ascii, plain });
}

function csvCell(value) {
  const s = String(value ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function formatUsageCsv(summary, options = {}) {
  const view = USAGE_VIEWS.includes(options.view) ? options.view : "daily";
  const periodHeader = view === "weekly" ? "week" : view === "monthly" ? "month" : "date";
  const rows =
    view === "weekly" || view === "monthly"
      ? rollupDaily(summary?.daily || [], view).map((r) => [
          r.period,
          r.total,
          r.input,
          r.output,
          r.cached,
          r.cachedShare,
          r.estimatedUsd,
          r.cacheSavingsUsd,
        ])
      : (summary?.daily || []).map((r) => [
          r.date,
          r.total,
          r.input,
          r.output,
          r.cached,
          r.cachedShare,
          r.estimatedUsd,
          r.cacheSavingsUsd ?? 0,
        ]);
  const header = [
    periodHeader,
    "total",
    "input",
    "output",
    "cached",
    "cache_hit_pct",
    "estimated_usd",
    "cache_savings_usd",
  ];
  return [header, ...rows].map((cols) => cols.map(csvCell).join(",")).join("\n") + "\n";
}

// Shared dashboard body lines used by both `agy-powerline usage` CLI and the
// interactive TUI Usage tab (zero duplicated formatting logic).
function formatUsageBodyLines(summary, options = {}) {
  const colors = options.colors || themeColors(defaultConfig().theme);
  const ascii = options.ascii === true;
  const view = USAGE_VIEWS.includes(options.view) ? options.view : "daily";
  const rawWidth = Number.isFinite(options.width) && options.width > 0 ? options.width : 80;
  const cap = Number.isFinite(options.maxWidth) && options.maxWidth > 0 ? options.maxWidth : 92;
  const panelWidth = Math.max(46, Math.min(rawWidth, cap));
  const innerWidth = panelWidth - 4;
  const sep = ascii ? " - " : " · ";
  const splitSep = ascii ? ", " : " · ";
  const plain = getActiveDepth() === "none";
  const muted = (text) => paint(text, fg(colors.meta), plain);
  const ruleLine = paint((ascii ? "-" : "─").repeat(innerWidth), fg(colors.track), plain);
  const valueText = (text) => paint(text, `${fg(colors.fiveHour)}${BOLD}`, plain);
  const costText = (text) => paint(text, `${fg(colors.caution)}${BOLD}`, plain);
  const accentText = (text) => paint(text, `${fg(colors.context)}${BOLD}`, plain);
  const savedText = (text) => paint(text, fg(colors.fiveHour), plain);
  const lines = [];

  if (!summary.available) {
    lines.push(
      ...drawCard(
        "Unavailable",
        [
          "Local usage history requires Node.js 22.13+ (built-in node:sqlite).",
          muted(`Current runtime: ${summary.nodeVersion}.`),
        ],
        panelWidth,
        { colors, ascii, plain }
      )
    );
    return lines;
  }

  const { today, week, month } = summary.totals;
  const summaryRows = [
    ["Today", today],
    ["Last 7d", week],
    ["Last 30d", month],
  ];
  const estimate = (usd) => (usd > 0 ? formatCost({ totalUsd: usd, estimated: true }) : "");
  const dotOn = ascii ? "*" : "●";
  const dotOff = ascii ? "-" : "○";
  const anySavings = summaryRows.some(([, b]) => (b?.cacheSavingsUsd ?? 0) > 0);

  if (panelWidth >= 74) {
    const gapTotal = 2;
    const baseW = Math.floor((panelWidth - gapTotal) / 3);
    const rem = panelWidth - gapTotal - baseW * 3;
    const cardWidths = [baseW + (rem > 0 ? 1 : 0), baseW + (rem > 1 ? 1 : 0), baseW];
    const cards = summaryRows.map(([label, bucket], idx) => {
      const cw = cardWidths[idx];
      const ci = cw - 4;
      const totalStr = valueText(formatTokens(bucket.total));
      const est =
        bucket.total > 0 && Number.isFinite(bucket.estimatedUsd)
          ? costText(estimate(bucket.estimatedUsd))
          : muted(ascii ? "-" : "—");
      const topRow = spreadLine(totalStr, est, ci);
      const ioRow = muted(
        `${formatTokens(bucket.input)} in${splitSep}${formatTokens(bucket.output)} out`
      );
      const cacheRow =
        bucket.cached > 0
          ? paint(
              `${dotOn} ${Math.round(bucket.cachedShare)}% cache hit`,
              fg(bucket.cachedShare >= 50 ? colors.fiveHour : colors.context),
              plain
            )
          : muted(`${dotOff} no cache hits`);
      const cardLines = [topRow, ioRow, cacheRow];
      if (anySavings) {
        const saved = bucket.cacheSavingsUsd ?? 0;
        cardLines.push(
          saved > 0 ? savedText(`saved ${estimate(saved)}`) : muted(`saved ${ascii ? "-" : "—"}`)
        );
      }
      return drawCard(label, cardLines, cw, {
        colors,
        ascii,
        plain,
        accent: idx === 0,
      });
    });
    lines.push(...joinColumns(cards));
  } else {
    const compactRows = [];
    for (let i = 0; i < summaryRows.length; i++) {
      const [label, bucket] = summaryRows[i];
      const totalStr = formatTokens(bucket.total).padStart(7);
      const estCost =
        bucket.total > 0 && Number.isFinite(bucket.estimatedUsd)
          ? estimate(bucket.estimatedUsd)
          : "";
      const costPart = estCost ? `  ${costText(estCost.padStart(8))}` : "";
      const cacheHit =
        bucket.cached > 0 ? `${splitSep}${Math.round(bucket.cachedShare)}% cache hit` : "";
      const savedPart =
        (bucket.cacheSavingsUsd ?? 0) > 0
          ? `${splitSep}saved ${estimate(bucket.cacheSavingsUsd)}`
          : "";
      const detail = `${formatTokens(bucket.input)} in${splitSep}${formatTokens(bucket.output)} out${cacheHit}${savedPart}`;
      if (innerWidth >= 56) {
        compactRows.push(
          `${label.padEnd(9)} ${valueText(totalStr)}${costPart}  ${muted(`(${detail})`)}`
        );
      } else {
        if (i > 0) {
          compactRows.push("");
        }
        compactRows.push(
          spreadLine(`${label.padEnd(9)} ${valueText(totalStr)}`, costPart.trim(), innerWidth)
        );
        compactRows.push(muted(`  ${detail}`));
      }
    }
    lines.push(...drawCard("Summary", compactRows, panelWidth, { colors, ascii, plain }));
  }

  const activeDaily = summary.daily.filter((row) => row.total > 0);
  const hasAnyUsage = month.total > 0 || activeDaily.length > 0;

  if (!hasAnyUsage) {
    lines.push("");
    lines.push(
      ...drawCard(
        "Activity",
        [
          muted(
            "No token usage found in local Antigravity conversations (~/.gemini/antigravity-cli/conversations)."
          ),
        ],
        panelWidth,
        { colors, ascii, plain }
      )
    );
  } else if (view === "heatmap") {
    lines.push("");
    lines.push(
      ...renderHeatmapCard(summary.daily, {
        colors,
        ascii,
        plain,
        panelWidth,
        days: summary.days,
      })
    );
  } else {
    const isRollup = view === "weekly" || view === "monthly";
    const periodRows = isRollup
      ? rollupDaily(summary.daily, view)
      : summary.daily.map((row) => ({ ...row, period: row.date }));
    const activePeriods = periodRows.filter((row) => row.total > 0);
    const shownRows = !isRollup && summary.days > 14 ? activePeriods : periodRows;
    const maxTotal = Math.max(0, ...shownRows.map((row) => row.total));
    const showIO = innerWidth >= 48;
    const showActivity = rawWidth >= 66 && innerWidth >= 60;
    const showTag = showActivity && innerWidth >= 78;
    const barWidth = showActivity ? Math.max(8, Math.min(20, innerWidth - (showTag ? 58 : 49))) : 0;
    const cardTitle =
      view === "weekly"
        ? `Weekly breakdown (${periodRows.length} ${periodRows.length === 1 ? "week" : "weeks"})`
        : view === "monthly"
          ? `Monthly breakdown (${periodRows.length} ${periodRows.length === 1 ? "month" : "months"})`
          : `Daily breakdown (${summary.days === 1 ? "1 day" : `${summary.days} days`})`;
    const colLabel = view === "weekly" ? "Week" : view === "monthly" ? "Month" : "Date";
    const dailyBody = [];

    if (!shownRows.length) {
      dailyBody.push(muted(`No token usage recorded in the last ${summary.days} days.`));
    } else {
      const stats = computeActivityStats(summary.daily);
      if (stats.activeDays > 0) {
        const avgCost = stats.avgUsd > 0 ? ` (${estimate(stats.avgUsd)}/d)` : "";
        const leftStat = muted(
          `Active: ${stats.activeDays}/${stats.totalDays}d${splitSep}Avg: ${formatTokens(stats.avgTokens)}/d${avgCost}`
        );
        const sparkValues = periodRows.slice(-24).map((r) => r.total);
        const spark = renderSparkline(sparkValues, { colors, ascii, plain });
        if (spark && visibleLen(leftStat) + visibleLen(spark) + 3 <= innerWidth) {
          dailyBody.push(spreadLine(leftStat, spark, innerWidth));
        } else {
          dailyBody.push(leftStat);
        }
        dailyBody.push("");
      }

      const ioHeader = showIO ? ` ${"Input".padStart(8)} ${"Output".padStart(8)}` : "";
      const header =
        `${colLabel.padEnd(11)} ${"Total".padStart(8)}${ioHeader} ${"Cost".padStart(9)}` +
        (barWidth ? "   Activity" : "");
      dailyBody.push(muted(header));
      dailyBody.push(ruleLine);

      const lastPeriod = shownRows[shownRows.length - 1]?.period;
      for (const row of shownRows) {
        const isPeak = row.total > 0 && row.total === maxTotal && activePeriods.length > 1;
        const isLatest = row.period === lastPeriod && row.total > 0;
        const totalCol = formatTokens(row.total).padStart(8);
        const inputCol = formatTokens(row.input).padStart(8);
        const outputCol = formatTokens(row.output).padStart(8);
        const rawCost = estimate(row.estimatedUsd).padStart(9);
        const barCol = barWidth
          ? `   ${renderBar(row.total, maxTotal, barWidth, {
              colors,
              ascii,
              color: isPeak ? colors.fiveHour : colors.context,
            })}`
          : "";
        let tagCol = "";
        if (showTag) {
          if (isPeak) {
            tagCol = `  ${paint(ascii ? "* peak" : "▲ peak", fg(colors.caution), plain)}`;
          } else if (isLatest) {
            tagCol = `  ${accentText(isRollup ? "current" : "today")}`;
          }
        }
        if (row.total === 0) {
          const ioCols = showIO ? ` ${inputCol} ${outputCol}` : "";
          dailyBody.push(
            muted(`${row.period.padEnd(11)} ${totalCol}${ioCols} ${rawCost}`) + barCol
          );
        } else {
          const ioCols = showIO ? ` ${muted(inputCol)} ${muted(outputCol)}` : "";
          const costPart = rawCost.trim() ? costText(rawCost) : rawCost;
          dailyBody.push(
            `${row.period.padEnd(11)} ${valueText(totalCol)}${ioCols} ${costPart}${barCol}${tagCol}`
          );
        }
      }

      if (!isRollup && summary.days > 14 && shownRows.length < summary.daily.length) {
        dailyBody.push("");
        dailyBody.push(
          muted(
            `Showing ${shownRows.length} active ${shownRows.length === 1 ? "day" : "days"} of ${summary.days}.`
          )
        );
      }
    }

    lines.push("");
    lines.push(...drawCard(cardTitle, dailyBody, panelWidth, { colors, ascii, plain }));
  }

  const modelRows = summary.models ?? [];
  if (modelRows.length) {
    const formattedModels = modelRows.map((row) => ({
      ...row,
      label: formatUsageModelName(row.model),
    }));
    const longest = Math.max(...formattedModels.map((row) => row.label.length));
    const showMix = innerWidth >= 62;
    const prefixW = ascii ? 0 : 2;
    const maxNameRoom = Math.max(8, innerWidth - (showMix ? 40 : 27) - prefixW);
    const nameWidth = Math.max(5, Math.min(28, maxNameRoom, longest));
    const mixWidth = showMix ? Math.max(8, Math.min(24, innerWidth - nameWidth - prefixW - 29)) : 0;
    const modelsTitle = `Models (${summary.days === 1 ? "1 day" : `${summary.days} days`})`;
    const modelHeader =
      `${" ".repeat(prefixW)}${"Model".padEnd(nameWidth)} ${"Total".padStart(8)} ${"Share".padStart(6)} ${"Cost".padStart(9)}` +
      (mixWidth ? "   Mix" : "");
    const modelBody = [muted(modelHeader), ruleLine];

    for (const row of formattedModels) {
      const dotColor = modelDotColor(row.model, colors);
      const prefix = ascii ? "" : `${paint("●", fg(dotColor), plain)} `;
      const name = padRightVisible(clipText(row.label, nameWidth, ascii), nameWidth);
      const share = `${row.share > 0 && row.share < 1 ? "<1" : Math.round(row.share)}%`;
      const total = valueText(formatTokens(row.total).padStart(8));
      const rawCost = estimate(row.estimatedUsd).padStart(9);
      const costPart = rawCost.trim() ? costText(rawCost) : rawCost;
      const mixCol = mixWidth
        ? `   ${renderBar(row.share, 100, mixWidth, { colors, ascii, color: dotColor })}`
        : "";
      modelBody.push(`${prefix}${name} ${total} ${muted(share.padStart(6))} ${costPart}${mixCol}`);
    }
    modelBody.push("");
    modelBody.push(muted('Costs are estimates from list prices; set your own with "pricing".'));

    lines.push("");
    lines.push(...drawCard(modelsTitle, modelBody, panelWidth, { colors, ascii, plain }));
  }

  const { conversations, scanned, cached, skipped, truncated } = summary.meta;
  const convWord = conversations === 1 ? "conversation" : "conversations";
  const parts = [`${scanned} scanned`, `${cached} cached`];
  if (skipped > 0) {
    parts.push(`${skipped} skipped`);
  }
  lines.push("");
  lines.push(
    muted(` Read-only local scan${sep}${conversations} ${convWord} (${parts.join(", ")})`)
  );
  if (skipped > 0) {
    const which = skipped === 1 ? "1 conversation" : `${skipped} conversations`;
    const whose = skipped === 1 ? "its" : "their";
    lines.push(
      muted(
        ` ${which} skipped: locked, busy or not in agy's format, so ${whose} usage isn't counted and the totals can be low. Re-run later to retry.`
      )
    );
  }
  if (truncated) {
    lines.push(muted(" Scan limit reached; showing partial results. Re-run to finish caching."));
  }

  return lines;
}

function formatUsageSummary(summary, options = {}) {
  const colors = options.colors || themeColors(defaultConfig().theme);
  const ascii = options.ascii === true;
  const view = USAGE_VIEWS.includes(options.view) ? options.view : "daily";
  const rawWidth = Number.isFinite(options.width) && options.width > 0 ? options.width : 80;
  const panelWidth = Math.max(46, Math.min(rawWidth - 1, 92));
  const ui = makeUi(colors, { ascii, width: panelWidth });
  const sep = ascii ? " - " : " · ";
  const plain = getActiveDepth() === "none";
  const muted = (text) => paint(text, fg(colors.meta), plain);
  const title = (text) => (plain ? text : ui.wordmark(text));

  const windowLabel = summary.days === 1 ? "today" : `last ${summary.days} days`;
  const viewPrefix = view === "daily" ? "" : `${view}${sep}`;
  const headerLeft = ` ${title("agy-powerline usage")}`;
  const headerRight = muted(`${viewPrefix}${windowLabel}${sep}${summary.timeZone}`);
  const headerLine =
    panelWidth >= visibleLen(headerLeft) + visibleLen(headerRight) + 3
      ? spreadLine(headerLeft, headerRight, panelWidth - 1)
      : `${headerLeft}${muted(`${sep}${viewPrefix}${windowLabel}${sep}${summary.timeZone}`)}`;

  const body = formatUsageBodyLines(summary, {
    colors,
    ascii,
    view,
    width: rawWidth - 1,
    maxWidth: 92,
  });

  return [headerLine, "", ...body].join("\n") + "\n";
}

function loadConfigSafe() {
  try {
    return readConfigFile();
  } catch {
    return defaultConfig();
  }
}

function resolveViewOption(options = {}) {
  const chosen = ["weekly", "monthly", "heatmap"].filter((flag) => Boolean(options[flag]));
  if (chosen.length > 1) {
    return null;
  }
  return chosen[0] || "daily";
}

function usageCommand(options = {}) {
  const view = resolveViewOption(options);
  if (view === null) {
    console.error("error: choose at most one of --weekly, --monthly, or --heatmap");
    process.exitCode = 1;
    return;
  }
  if (options.json && options.csv) {
    console.error("error: --json and --csv cannot be used together");
    process.exitCode = 1;
    return;
  }
  const days =
    options.days === undefined ? DEFAULT_DAYS_BY_VIEW[view] : parseDaysOption(options.days);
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

  if (options.csv) {
    if (!summary.available) {
      console.error("error: local usage history requires Node.js 22.13+ (built-in node:sqlite)");
      process.exitCode = 1;
      return;
    }
    process.stdout.write(formatUsageCsv(summary, { view }));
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
    output = formatUsageSummary(summary, { colors, ascii, width, view });
  } finally {
    setActiveDepth(previousDepth);
  }
  process.stdout.write(output);
}

module.exports = {
  DEFAULT_DAYS,
  MAX_DAYS,
  USAGE_VIEWS,
  DEFAULT_DAYS_BY_VIEW,
  CLI_READ_BUDGET_MS,
  CLI_MAX_CONVERSATION_FILES,
  parseDaysOption,
  resolveViewOption,
  isoWeekKey,
  rollupDaily,
  computeActivityStats,
  renderSparkline,
  formatUsageModelName,
  formatUsageCsv,
  collectUsageSummary,
  formatUsageBodyLines,
  formatUsageSummary,
  usageCommand,
};
