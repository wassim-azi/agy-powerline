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
const {
  budgetLevel,
  formatTokens,
  formatCost,
  resolveQuotaThresholds,
  stripControl,
  visibleWidth,
} = require("../lib/formatters");
const { clipText } = require("../lib/text-width");
const { wrapText } = require("./tui-style");
const {
  usageAvailable,
  recentDays,
  cachePath,
  readCache,
  saveCache,
  refresh,
  coversWindow,
  sum,
  sumModels,
  sumCostByDay,
  sumCycle,
  dayKey,
  machineZone,
} = require("../lib/usage");
const { readQuota, resolveCycleWindow } = require("../lib/session");
const { meterStyle, isPaced, resolveQuotaView } = require("../lib/widget-style");
const {
  deriveLinesPalette,
  colorForRemainingPct,
  renderDotMeter,
} = require("../lib/layouts/lines");
const { fetchAgyQuota } = require("./agy-quota");
const {
  DEFAULT_PRICING,
  canonicalModelName,
  isResolvedModel,
  isRetiredModel,
} = require("../lib/pricing");
const { usageMessages } = require("./usage-i18n");

const DEFAULT_DAYS = 7;
const DAY_MS = 86400000;
// The only windows `usage [window]` and the editor's Usage tab (Enter) offer.
const USAGE_WINDOWS = [7, 14, 30, 90];
const CLI_DEFAULT_DAYS = 90;
// The heatmap's fixed window, in the editor's Usage tab and the CLI alike.
const HEATMAP_DAYS = 155;
// The widest the dashboard grows, in the tab and the CLI alike.
const USAGE_MAX_WIDTH = 112;
const USAGE_VIEWS = ["daily", "weekly", "monthly", "heatmap"];
const CLI_READ_BUDGET_MS = 5000;
const CLI_MAX_CONVERSATION_FILES = 2000;
// The usage cache a summary was built from, kept off the summary's JSON: the
// quota cycle is summed from it once agy says when the cycle resets.
const SUMMARY_CACHE = Symbol("usageCache");
// Priced models whose agy conversation database placeholder ID isn't confirmed
// yet (no `model_placeholder_mNNN` alias in src/lib/pricing.js). Keep them out
// of the Models card's idle rows so users don't see an unused row beside an
// unresolved placeholder row; named usage is still priced and shown normally.
const UNCONFIRMED_OFFERED_MODELS = new Set(["gemini-helium"]);

// `7d`, `14d`, `30d` or `90d` to a day count; no argument is the default
// window and anything else is null.
function parseUsageWindow(raw) {
  if (raw === undefined) {
    return CLI_DEFAULT_DAYS;
  }
  const match = /^([1-9]\d*)d$/.exec(String(raw));
  const days = match ? Number(match[1]) : NaN;
  return USAGE_WINDOWS.includes(days) ? days : null;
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
    // A model Google retired gets no row and no share; its tokens still
    // count in the window totals, the breakdown and the budgets.
    .filter((row) => row.total + row.cached > 0 && !isRetiredModel(row.model));
  const windowTotal = rows.reduce((acc, row) => acc + row.total, 0);
  return rows
    .filter((row) => isResolvedModel(row.model))
    .map((row) => ({ ...row, share: percent(row.total, windowTotal) }))
    .sort((a, b) => b.total - a.total || a.model.localeCompare(b.model));
}

function collectUsageSummary(config, options = {}) {
  const days = options.days ?? DEFAULT_DAYS;
  // A heatmap with its own fixed window, apart from the breakdown's `days`
  // (the editor's Usage tab always shows the last 155 days).
  const heatmapDays = Number.isInteger(options.heatmapDays) ? options.heatmapDays : 0;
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
  const cache = readCache(cachePath());
  // Requests are cached as UTC timestamps, so switching clock.timeZone only
  // changes how dayKey() groups them at read time without re-reading DBs.
  const targetZone = timeZone || machineZone();
  const zoneChanged = cache.tz !== targetZone;
  if (zoneChanged) {
    cache.tz = targetZone;
  }

  // Always scan at least 90 days: Today / 7d / 30d totals stay complete,
  // tokensMonth cache entries are never evicted by a shorter window, and
  // every window lists the same models.
  const scanDays = Math.max(90, days, heatmapDays);
  const scanStats = { conversations: 0, scanned: 0, cached: 0, skipped: 0, truncated: false };
  const changed = refresh(cache, scanDays, {
    budgetMs,
    force: forceRefresh,
    maxFiles,
    now,
    scanStats,
  });
  if (!cache.complete || !coversWindow(cache, now - scanDays * DAY_MS)) {
    scanStats.truncated = true;
  }

  if (file && (changed || zoneChanged || forceRefresh)) {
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
  // Every named model with usage anywhere in the scanned days, so a model
  // the window didn't use still gets its (faded) row in the Models card.
  const knownModels = modelBreakdown(cache, recentDays(now, scanDays, timeZone), pricing).map(
    (row) => row.model
  );
  const heatmap = heatmapDays
    ? recentDays(now, heatmapDays, timeZone)
        .reverse()
        .map((date) => {
          const { input, output } = sum(cache, [date]);
          return { date, total: input + output };
        })
    : undefined;

  const summary = {
    available: true,
    timeZone: zone,
    days,
    totals,
    daily,
    ...(heatmap ? { heatmapDays, heatmap } : {}),
    models,
    knownModels,
    meta: scanStats,
  };
  Object.defineProperty(summary, SUMMARY_CACHE, { value: cache });
  return summary;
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

function padLeftVisible(text, target) {
  const gap = target - visibleLen(text);
  return gap > 0 ? " ".repeat(gap) + text : text;
}

// The leading characters that fit in `width` columns, with no ellipsis: a
// month label squeezed into the heatmap's last column.
function headToWidth(text, width) {
  let out = "";
  for (const ch of Array.from(String(text))) {
    if (visibleLen(out + ch) > width) {
      break;
    }
    out += ch;
  }
  return out;
}

// Word wrap that also breaks text with no spaces (Japanese, Chinese) where
// it runs out of room.
function wrapToWidth(text, width) {
  return wrapText(text, width).flatMap((line) => {
    if (visibleLen(line) <= width) {
      return [line];
    }
    const pieces = [""];
    for (const char of line) {
      if (visibleLen(pieces[pieces.length - 1] + char) > width) {
        pieces.push("");
      }
      pieces[pieces.length - 1] += char;
    }
    return pieces;
  });
}

function spreadLine(left, right, totalWidth) {
  const gap = totalWidth - visibleLen(left) - visibleLen(right);
  return gap >= 2 ? left + " ".repeat(gap) + right : `${left}  ${right}`;
}

// `minRows` pads the body with blank rows, so cards side by side end level.
function drawCard(title, rawBody, cardWidth, { colors, ascii, plain, minRows = 0 }) {
  const body =
    rawBody.length < minRows ? [...rawBody, ...Array(minRows - rawBody.length).fill("")] : rawBody;
  const box = ascii ? BOX_ASCII : BOX_ROUND;
  const inner = Math.max(8, cardWidth - 4);
  const borderSeq = plain ? "" : fg(colors.track);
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
  // Counted in half cells (`╸` ends the bar half way through a cell), so 54%
  // and 60% of a short bar don't round to the same length. ASCII has no half.
  const steps = ascii ? 1 : 2;
  const units =
    total > 0 && maxTotal > 0
      ? Math.min(width * steps, Math.max(1, Math.round((total / maxTotal) * width * steps)))
      : 0;
  const filled = Math.floor(units / steps);
  const half = ascii ? "" : "╸".repeat(units % steps);
  const empty = Math.max(0, width - filled - half.length);
  const fillChar = ascii ? "#" : "━";
  const emptyChar = ascii ? "." : "─";
  const fill = fillChar.repeat(filled) + half;
  if (plain) {
    return fill + emptyChar.repeat(empty);
  }
  const barColor = color || colors.context;
  const fillPart = fill ? `${fg(barColor)}${fill}${RESET}` : "";
  const emptyPart = empty > 0 ? `${fg(colors.track)}${emptyChar.repeat(empty)}${RESET}` : "";
  return fillPart + emptyPart;
}

function modelProvider(name) {
  const lower = String(name || "").toLowerCase();
  if (lower.includes("claude")) {
    return "claude";
  }
  return lower.includes("gemini") ? "gemini" : "other";
}

function modelDotColor(name, colors) {
  const provider = modelProvider(name);
  if (provider === "claude") {
    return colors.thirdParty || colors.caution;
  }
  return provider === "gemini" ? colors.model : colors.meta;
}

// Each provider has its own mark as well as its own color, so they stay apart
// in a single-color theme (dark-mono) or without color.
const PROVIDER_GLYPHS = {
  gemini: { unicode: "◆", ascii: "*" },
  claude: { unicode: "●", ascii: "o" },
  other: { unicode: "○", ascii: "-" },
};

function providerGlyph(name, ascii) {
  return PROVIDER_GLYPHS[modelProvider(name)][ascii ? "ascii" : "unicode"];
}

// `2026-11-21` -> `Sat 21 Nov` (in the dashboard's language).
function dayLabel(dateStr, L) {
  const d = parseIsoDateUtc(dateStr);
  return d ? L.dateWithWeekday(d) : String(dateStr || "");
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

const HEAT_PLAIN_UNICODE = ["·", "░", "▒", "▓", "█"];
const HEAT_PLAIN_ASCII = [".", ":", "+", "#", "@"];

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
// The days a grouped breakdown row covers: "18–22 Nov", "30 Nov–6 Dec", or
// "1 Dec" for a single day (in the dashboard's language).
function periodLabel(startDate, endDate, ascii, L) {
  const start = parseIsoDateUtc(startDate);
  const end = parseIsoDateUtc(endDate);
  if (!start || !end) {
    return String(startDate || "");
  }
  const dash = ascii ? "-" : "–";
  if (startDate === endDate) {
    return L.date(end);
  }
  return start.getUTCMonth() === end.getUTCMonth() &&
    start.getUTCFullYear() === end.getUTCFullYear()
    ? L.sameMonthRange(start, end, dash)
    : `${L.date(start)}${dash}${L.date(end)}`;
}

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

// Daily rows summed into spans of `span` days counted back from the newest,
// oldest first; the oldest span is shorter when the days don't divide evenly.
function spanRows(daily, span) {
  const rows = daily || [];
  const spans = [];
  for (let end = rows.length; end > 0; end -= span) {
    const chunk = rows.slice(Math.max(0, end - span), end);
    const add = (key) => chunk.reduce((acc, row) => acc + (Number(row[key]) || 0), 0);
    spans.unshift({
      startDate: chunk[0].date,
      endDate: chunk[chunk.length - 1].date,
      input: add("input"),
      output: add("output"),
      total: add("total"),
      cached: add("cached"),
      estimatedUsd: roundUsd(add("estimatedUsd")),
    });
  }
  return spans;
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

// The token totals that split the active days into four equal groups, like
// GitHub's contribution graph: one busy day no longer pushes every other day
// into the faintest shade.
function heatmapThresholds(values) {
  const active = values.filter((val) => val > 0).sort((a, b) => a - b);
  if (!active.length) {
    return [];
  }
  const at = (q) => active[Math.min(active.length - 1, Math.floor(active.length * q))];
  return [at(0.25), at(0.5), at(0.75)];
}

function heatmapLevel(val, thresholds) {
  if (!(val > 0) || !thresholds.length) {
    return 0;
  }
  return 1 + thresholds.filter((cut) => val >= cut).length;
}

// Five clearly apart shades, like GitHub's: the empty day sits nearest the
// background and each level is the theme's green at a stronger strength,
// blended from black on a dark theme and from white on a light one (light
// text means a dark background).
function heatmapPalette(colors) {
  const [r, g, b] = colors.meta;
  const darkTheme = 0.2126 * r + 0.7152 * g + 0.0722 * b > 128;
  const ground = darkTheme ? [0, 0, 0] : [255, 255, 255];
  return [
    mix(ground, colors.track, 0.6),
    ...[0.42, 0.62, 0.82, 1].map((weight) => mix(ground, colors.fiveHour, weight)),
  ];
}

function renderHeatmapCell(level, { colors, ascii, plain }) {
  const lvl = Math.max(0, Math.min(4, level));
  const ch = ascii || plain ? HEAT_PLAIN_ASCII[lvl] : "■";
  if (plain) {
    return (ascii ? HEAT_PLAIN_ASCII : HEAT_PLAIN_UNICODE)[lvl];
  }
  return paint(ch, fg(heatmapPalette(colors)[lvl]), false);
}

function renderHeatmapCard(daily, { colors, ascii, plain, panelWidth, days, minRows = 0, L }) {
  const innerWidth = Math.max(20, panelWidth - 4);
  const muted = (text) => paint(text, fg(colors.meta), plain);
  const accentText = (text) => paint(text, `${fg(colors.context)}${BOLD}`, plain);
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
  for (let w = 0; w < numWeeks; w++) {
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(startMonday.getTime() + (w * 7 + d) * 86400000);
      const key = isoDateUtc(cellDate);
      const isFuture = cellDate.getTime() > endDate.getTime();
      const val = isFuture ? -1 : (byDate.get(key) ?? 0);
      matrix[d].push({ date: cellDate, val });
    }
  }
  const thresholds = heatmapThresholds(matrix.flat().map((cell) => cell.val));

  // Month labels above week columns where a new month starts.
  const monthPos = new Map();
  let prevMonth = -1;
  for (let w = 0; w < numWeeks; w++) {
    const m = matrix[0][w].date.getUTCMonth();
    if (m !== prevMonth) {
      monthPos.set(w, L.heatMonth(m));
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
      // A 4-column label keeps a space before a month starting two weeks on.
      monthLine += padRightVisible(headToWidth(label, monthPos.has(w + 2) ? 3 : 4), 4);
      w += 2;
    } else if (label) {
      monthLine += headToWidth(label, 2);
      w += 1;
    } else {
      monthLine += "  ";
      w += 1;
    }
  }

  const body = [muted(monthLine.trimEnd())];
  for (let d = 0; d < 7; d++) {
    // The days still to come this week keep their place as hollow, faded
    // cells, so the last column is a whole week like the others.
    const future = paint(ascii ? "-" : "□", fg(colors.track), plain);
    const cells = matrix[d]
      .map(({ val }) =>
        val < 0
          ? `${future} `
          : `${renderHeatmapCell(heatmapLevel(val, thresholds), { colors, ascii, plain })} `
      )
      .join("");
    body.push(`${muted(padRightVisible(L.weekdays[d], 3))} ${cells.trimEnd()}`);
  }

  const stats = computeActivityStats(rows);
  if (stats.longestStreak > 0) {
    // The weekday with the most tokens over the whole window, beside the streak.
    const byWeekday = Array(7).fill(0);
    for (const row of rows) {
      const d = parseIsoDateUtc(row.date);
      if (d) {
        byWeekday[(d.getUTCDay() + 6) % 7] += Number(row.total) || 0;
      }
    }
    const top = byWeekday.indexOf(Math.max(...byWeekday));
    // `streak` places `{len}` itself, so each language keeps its word order
    // (`3d streak`, `连续 3 天`); the length is accented, the words around it
    // muted, and spaces at their edges stay outside the color.
    const words = (text) => {
      const [, lead, core, trail] = /^(\s*)(.*?)(\s*)$/s.exec(text);
      return core ? `${lead}${muted(core)}${trail}` : text;
    };
    const [before, after = ""] = L.msg("streak", { best: L.streakLen(stats.longestStreak) }).split(
      "{len}"
    );
    const streak = `${words(before)}${accentText(L.streakLen(stats.currentStreak))}${words(after)}`;
    const busiest = `${muted(L.msg("busiest_weekday"))} ${accentText(L.weekdaysLong[top])}`;
    // Padding goes above the footer so it sits on the card's last row, level
    // with the bottom of the card beside it.
    const gap = Math.max(1, minRows - body.length - 1);
    body.push(...Array(gap).fill(""));
    body.push(spreadLine(streak, busiest, innerWidth));
  }

  return drawCard(L.msg("heatmap"), body, panelWidth, { colors, ascii, plain, minRows });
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
// The usage widgets whose budget the dashboard can check: the rolling windows
// it has totals for, and the quota-cycle ones once `agy usage` gave the
// weekly reset time (the CLI only: the editor's Usage tab never asks agy).
const BUDGET_ROWS = [
  ["tokensToday", "today", "tokens", "today"],
  ["costToday", "today", "usd", "today"],
  ["tokensWeek", "week", "tokens", "budget_7d"],
  ["costWeek", "week", "usd", "budget_7d"],
  ["tokensMonth", "month", "tokens", "budget_30d"],
  ["costMonth", "month", "usd", "budget_30d"],
  ["tokensCycle", "cycle", "tokens", "this_cycle"],
  ["costCycle", "cycle", "usd", "this_cycle"],
];

// Each budget set on those widgets in `config.widgets`, with what it used and
// the alert level the bar would show for it (`budgetLevel`). `cycles` holds
// each cycle widget's own cycle totals; without it the cycle rows are left out.
function usageBudgets(summary, config, L = usageMessages(), cycles = null) {
  const widgets = Array.isArray(config?.widgets) ? config.widgets : [];
  const positive = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;
  const rows = [];
  for (const [id, period, kind, labelKey] of BUDGET_ROWS) {
    const widget = widgets.find((entry) => entry?.id === id && positive(entry.budget));
    const bucket = period === "cycle" ? cycles?.[id] : summary?.totals?.[period];
    if (!widget || !bucket) {
      continue;
    }
    const used = kind === "usd" ? Number(bucket.estimatedUsd) || 0 : Number(bucket.total) || 0;
    rows.push({
      id,
      label: L.msg(labelKey),
      kind,
      used,
      budget: widget.budget,
      pct: (used * 100) / widget.budget,
      level: budgetLevel(used, widget, config),
    });
  }
  return rows;
}

const QUOTA_WINDOW_SECONDS = { "5h": 5 * 3600, weekly: 7 * 86400 };
const QUOTA_GROUP_ORDER = ["gemini", "3p", "other"];
const QUOTA_WINDOW_ORDER = ["5h", "weekly"];
// Meters stretch to fill the card, up to here: past it a longer meter shows
// nothing more and the row just reads as a wide stripe.
const MAX_QUOTA_METER = 40;

// A model to pick the quota group by, for `"bucket": "auto"`: the bar uses
// the session's model; the dashboard has none, so it takes the model the
// window used most.
function cycleModelHint(summary) {
  const model = summary?.models?.[0]?.model;
  return typeof model === "string" && model ? { id: model } : undefined;
}

// Tokens and estimated USD from the start of a quota cycle to now, summed the
// way the bar's tokensCycle / costCycle widgets sum them (sumCycle). null
// when the cycle or the usage history isn't known; zero when it is but the
// cycle has no requests yet.
function cycleTotals(cache, window, pricing) {
  if (!window || !coversWindow(cache, window.startMs)) {
    return null;
  }
  const sums = sumCycle(cache, window.startMs, window.endMs, pricing);
  const input = Number(sums?.tokens?.input) || 0;
  const output = Number(sums?.tokens?.output) || 0;
  return {
    bucket: window.bucket,
    start: new Date(window.startMs).toISOString(),
    reset: new Date(window.resetMs).toISOString(),
    input,
    output,
    total: input + output,
    estimatedUsd: roundUsd(sums?.cost?.totalUsd ?? 0),
  };
}

// What `agy usage` told us, ready for the Quotas card and `--json`: the
// buckets, and the cycle figures derived from the weekly reset. Each cycle
// widget keeps its own `bucket` choice, like on the bar; the "This cycle"
// figure follows the tokensCycle widget's, else the costCycle one's, else auto.
function buildQuotaReport(summary, fetched, config, nowMs = Date.now()) {
  if (!fetched?.ok) {
    return { error: fetched?.error || "failed" };
  }
  const data = { quota: fetched.buckets, model: cycleModelHint(summary) };
  const widgets = Array.isArray(config?.widgets) ? config.widgets : [];
  const preference = (id) => widgets.find((entry) => entry?.id === id)?.bucket;
  const cache = summary?.[SUMMARY_CACHE];
  const pricing = config?.pricing;
  const measure = (pref) =>
    cycleTotals(cache, resolveCycleWindow(data, pref ?? "auto", nowMs), pricing);
  const cycles = {};
  for (const id of ["tokensCycle", "costCycle"]) {
    if (widgets.some((entry) => entry?.id === id)) {
      const totals = measure(preference(id));
      if (totals) {
        cycles[id] = totals;
      }
    }
  }
  return {
    fetchedAt: fetched.fetchedAt,
    buckets: fetched.buckets,
    cycle: measure(
      widgets.some((entry) => entry?.id === "tokensCycle")
        ? preference("tokensCycle")
        : preference("costCycle")
    ),
    cycles,
  };
}

// The quota part of `--json`: no `cycles` (budgets are the dashboard's).
function quotaJson(report) {
  if (report.error) {
    return { error: report.error };
  }
  return { fetchedAt: report.fetchedAt, buckets: report.buckets, cycle: report.cycle };
}

function quotaRowOrder([idA, a], [idB, b]) {
  const rank = (list, value) => {
    const at = list.indexOf(value);
    return at < 0 ? list.length : at;
  };
  return (
    rank(QUOTA_GROUP_ORDER, a.group) - rank(QUOTA_GROUP_ORDER, b.group) ||
    rank(QUOTA_WINDOW_ORDER, a.window) - rank(QUOTA_WINDOW_ORDER, b.window) ||
    idA.localeCompare(idB)
  );
}

// The Quotas card: each quota drawn like the bar's quota meters (meter, share
// left or used, pace marker, time to reset), then what this cycle used. When
// agy gave no quotas, one muted line says why. The pace delta ("⇣77%") is
// left out: on the bar it's opt-in per widget, off by default, and the card
// has no widget to opt in with.
//
// With room, the quotas form a grid, a column per group (Gemini, third-party)
// and a row per window (5h, 7d), the meters stretched to fill the card.
// A narrow card, or a bucket outside those groups and windows, gets one row
// per quota instead.
function renderQuotaCard(report, { colors, ascii, plain, panelWidth, L, config, timeZone }) {
  const { msg } = L;
  const inner = panelWidth - 4;
  const muted = (text) => paint(text, fg(colors.meta), plain);
  // Faded like the Models card's unused models: there, but nothing to read.
  const faded = (text) => paint(text, fg(colors.track), plain);
  if (report.error) {
    // An unknown reason reads as the general one.
    const key = `quota_err_${report.error}`;
    const text = msg(key);
    return drawCard(
      msg("quotas"),
      wrapToWidth(text === key ? msg("quota_err_failed") : text, inner).map(muted),
      panelWidth,
      { colors, ascii, plain }
    );
  }

  const palette = deriveLinesPalette(colors);
  const thresh = resolveQuotaThresholds({}, config);
  const style = meterStyle(undefined, config, "lines");
  const paced = isPaced(undefined, config);
  const lang = L.lang;
  // "Gemini" is a product name, the same in every language, like model names.
  const groupLabel = { gemini: "Gemini", "3p": msg("quota_3p") };
  const windowLabel = { "5h": msg("quota_5h"), weekly: msg("quota_7d") };
  const data = { quota: report.buckets };
  const bucketLabel = (id) => {
    const bucket = report.buckets[id];
    return bucket && groupLabel[bucket.group] && windowLabel[bucket.window]
      ? `${groupLabel[bucket.group]} ${windowLabel[bucket.window]}`
      : id;
  };

  const rows = Object.entries(report.buckets)
    .sort(quotaRowOrder)
    .map(([id, bucket]) => {
      const quota = readQuota(data, id, QUOTA_WINDOW_SECONDS[bucket.window] ?? 0, lang);
      const disabled = bucket.disabled === true || !quota;
      // A window starts with its first request: until then agy sends it full
      // with no reset time, and an empty meter with no reset reads as broken.
      const idle = !disabled && quota.remaining >= 100 && !quota.reset;
      const metered = !disabled && !idle;
      const view = metered ? resolveQuotaView(quota, config, lang) : null;
      return {
        id,
        group: bucket.group,
        window: bucket.window,
        label: bucketLabel(id),
        quota,
        view,
        note: metered ? "" : msg(idle ? "quota_idle" : "quota_off"),
        reset: metered && quota.reset ? msg("quota_resets", { t: quota.reset }) : "",
      };
    });

  const pctW = Math.max(0, ...rows.map((row) => (row.view ? visibleLen(row.view.text) : 0)));
  const resetW = Math.max(0, ...rows.map((row) => visibleLen(row.reset)));
  const meter = (row, width) => {
    const color = colorForRemainingPct(Math.round(row.view.remaining), palette, thresh);
    const cells = renderDotMeter(row.view.pct, width, ascii, palette, row.view.isRemaining, {
      ...thresh,
      style,
      classic: false,
      color,
      elapsedPct: paced ? row.quota.elapsedPct : null,
    });
    // Right-aligned, so the % signs of a column line up (" 44.0%" under "100.0%").
    const pct = paint(padLeftVisible(row.view.text, pctW), `${fg(color)}${BOLD}`, plain);
    return `${plain ? stripControl(cells) : cells} ${pct}`;
  };

  const cycle = report.cycle;
  const body = [];
  const groups = QUOTA_GROUP_ORDER.filter((group) => rows.some((row) => row.group === group));
  const windows = QUOTA_WINDOW_ORDER.filter((win) => rows.some((row) => row.window === win));
  const gridable = rows.every((row) => groupLabel[row.group] && windowLabel[row.window]);
  let labelW;

  // The grid: a column per group, so each provider's 5h and 7d quotas sit one
  // above the other, and a row per window, 3 columns apart. A cell is the
  // meter, the share and the reset, the meter taking what the text leaves.
  const GAP = 3;
  const gridLabelW = Math.max(
    ...windows.map((win) => visibleLen(windowLabel[win] || "")),
    cycle ? visibleLen(msg("this_cycle")) : 0
  );
  const cellW = Math.floor((inner - gridLabelW - 1 - GAP * (groups.length - 1)) / groups.length);
  const gridMeterW = Math.min(MAX_QUOTA_METER, cellW - 1 - pctW - (resetW ? resetW + 2 : 0));
  // Below 16 cells a grid meter is too short to read, and one row per quota
  // with long meters uses the width better.
  if (gridable && groups.length > 1 && gridMeterW >= 16) {
    labelW = gridLabelW;
    const lead = " ".repeat(labelW + 1);
    body.push(
      `${lead}${groups.map((group) => padRightVisible(muted(clipText(groupLabel[group], cellW, ascii)), cellW)).join(" ".repeat(GAP))}`.trimEnd()
    );
    for (const win of windows) {
      const cells = groups.map((group) => {
        const row = rows.find((entry) => entry.group === group && entry.window === win);
        if (!row) {
          return padRightVisible(faded(ascii ? "-" : "—"), cellW);
        }
        if (!row.view) {
          return padRightVisible(faded(clipText(row.note, cellW, ascii)), cellW);
        }
        const reset = row.reset ? `  ${muted(padRightVisible(row.reset, resetW))}` : "";
        return padRightVisible(`${meter(row, gridMeterW)}${reset}`, cellW);
      });
      body.push(
        `${paint(padRightVisible(windowLabel[win], labelW), fg(colors.meta), plain)} ${cells.join(" ".repeat(GAP))}`.trimEnd()
      );
    }
  } else {
    labelW = Math.max(
      ...rows.map((row) => visibleLen(row.label)),
      cycle ? visibleLen(msg("this_cycle")) : 0
    );
    // Everything on one line when a meter of 8 cells or more still fits;
    // otherwise the reset goes under the meter, which takes the room it frees.
    const fixed = labelW + 1 + 1 + pctW;
    const inline = resetW === 0 || inner - fixed - 2 - resetW >= 8;
    const meterW = Math.max(
      6,
      Math.min(MAX_QUOTA_METER, inner - fixed - (inline && resetW ? resetW + 2 : 0))
    );
    for (const row of rows) {
      const label = padRightVisible(row.label, labelW);
      if (!row.view) {
        body.push(`${paint(label, fg(colors.meta), plain)} ${faded(row.note)}`);
        continue;
      }
      const head = `${paint(label, fg(colors.meta), plain)} ${meter(row, meterW)}`;
      if (!row.reset) {
        body.push(head.trimEnd());
      } else if (inline) {
        body.push(`${head}  ${muted(row.reset)}`);
      } else {
        body.push(head.trimEnd(), `${" ".repeat(labelW + 1)}${muted(row.reset)}`);
      }
    }
  }

  if (cycle) {
    const since = msg("cycle_since", {
      d: dayLabel(dayKey(Date.parse(cycle.start), timeZone), L),
    });
    // Which quota's cycle it is, as the rows name it.
    const sep = ascii ? ", " : " · ";
    const note = `${since}${sep}${bucketLabel(cycle.bucket)}`;
    const tokens = paint(formatTokens(cycle.total), `${fg(colors.fiveHour)}${BOLD}`, plain);
    const usd =
      cycle.estimatedUsd > 0
        ? `  ${paint(formatCost({ totalUsd: cycle.estimatedUsd, estimated: true }), `${fg(colors.caution)}${BOLD}`, plain)}`
        : "";
    const head = `${paint(padRightVisible(msg("this_cycle"), labelW), fg(colors.meta), plain)} ${tokens}${usd}`;
    body.push(paint((ascii ? "-" : "─").repeat(inner), fg(colors.track), plain));
    if (visibleLen(head) + 2 + visibleLen(note) <= inner) {
      body.push(`${head}  ${muted(note)}`);
    } else {
      body.push(head, `${" ".repeat(labelW + 1)}${muted(note)}`);
    }
  }

  return drawCard(msg("quotas"), body, panelWidth, { colors, ascii, plain });
}

function formatUsageBodyLines(summary, options = {}) {
  const colors = options.colors || themeColors(defaultConfig().theme);
  const ascii = options.ascii === true;
  const view = USAGE_VIEWS.includes(options.view) ? options.view : "daily";
  const rawWidth = Number.isFinite(options.width) && options.width > 0 ? options.width : 80;
  const cap = Number.isFinite(options.maxWidth) && options.maxWidth > 0 ? options.maxWidth : 92;
  const panelWidth = Math.max(46, Math.min(rawWidth, cap));
  const innerWidth = panelWidth - 4;
  const splitSep = ascii ? ", " : " · ";
  const plain = getActiveDepth() === "none";
  const muted = (text) => paint(text, fg(colors.meta), plain);
  const valueText = (text) => paint(text, `${fg(colors.fiveHour)}${BOLD}`, plain);
  const costText = (text) => paint(text, `${fg(colors.caution)}${BOLD}`, plain);
  // The bar's `language` setting, unless the caller names one.
  const L = usageMessages(options.language ?? options.config?.language);
  const { msg } = L;
  const lines = [];
  // Live quotas, only when the caller passes them (`agy-powerline usage`
  // does; the editor's Usage tab never does, and looks exactly as before).
  const quotaLines = () =>
    options.quota
      ? [
          "",
          ...renderQuotaCard(options.quota, {
            colors,
            ascii,
            plain,
            panelWidth,
            L,
            config: options.config,
            timeZone: validTimeZone(options.config?.clock?.timeZone),
          }),
        ]
      : [];

  if (!summary.available) {
    lines.push(
      ...drawCard(
        msg("unavailable"),
        [
          ...wrapToWidth(msg("needs_node"), innerWidth),
          ...wrapToWidth(msg("runtime", { v: summary.nodeVersion }), innerWidth).map(muted),
        ],
        panelWidth,
        { colors, ascii, plain }
      )
    );
    lines.push(...quotaLines());
    return lines;
  }

  const { today, week, month } = summary.totals;
  const summaryRows = [
    [msg("today"), today],
    [msg("last_7d"), week],
    [msg("last_30d"), month],
  ];
  const ioParts = (bucket) => [
    msg("tok_in", { n: formatTokens(bucket.input) }),
    msg("tok_out", { n: formatTokens(bucket.output) }),
  ];
  const inOut = (bucket) => ioParts(bucket).join(splitSep);
  const cacheHitText = (bucket) => msg("cache_hit", { n: Math.round(bucket.cachedShare) });
  const estimate = (usd) => (usd > 0 ? formatCost({ totalUsd: usd, estimated: true }) : "");
  const dotOn = ascii ? "*" : "●";
  const dotOff = ascii ? "-" : "○";

  if (panelWidth >= 74) {
    const gapTotal = 2;
    const baseW = Math.floor((panelWidth - gapTotal) / 3);
    const rem = panelWidth - gapTotal - baseW * 3;
    const cardWidths = [baseW + (rem > 0 ? 1 : 0), baseW + (rem > 1 ? 1 : 0), baseW];
    // Input and output take a row each in every card when one card's
    // translation doesn't fit them on one, so the cards stay level.
    const splitIO = summaryRows.some(
      ([, bucket], idx) => visibleLen(inOut(bucket)) > cardWidths[idx] - 4
    );
    const cards = summaryRows.map(([label, bucket], idx) => {
      const cw = cardWidths[idx];
      const ci = cw - 4;
      const totalStr = valueText(formatTokens(bucket.total));
      const est =
        bucket.total > 0 && Number.isFinite(bucket.estimatedUsd)
          ? costText(estimate(bucket.estimatedUsd))
          : muted(ascii ? "-" : "—");
      const topRow = spreadLine(totalStr, est, ci);
      const ioRows = splitIO ? ioParts(bucket).map(muted) : [muted(inOut(bucket))];
      const cacheRow =
        bucket.cached > 0
          ? paint(
              `${dotOn} ${cacheHitText(bucket)}`,
              fg(bucket.cachedShare >= 50 ? colors.fiveHour : colors.context),
              plain
            )
          : muted(`${dotOff} ${msg("no_cache")}`);
      return drawCard(label, [topRow, ...ioRows, cacheRow], cw, {
        colors,
        ascii,
        plain,
      });
    });
    lines.push(...joinColumns(cards));
  } else {
    const kpiLabelWidth = Math.max(9, ...summaryRows.map(([label]) => visibleLen(label)));
    const kpis = summaryRows.map(([label, bucket]) => {
      const totalStr = formatTokens(bucket.total).padStart(7);
      const estCost =
        bucket.total > 0 && Number.isFinite(bucket.estimatedUsd)
          ? estimate(bucket.estimatedUsd)
          : "";
      const costPart = estCost ? `  ${costText(estCost.padStart(8))}` : "";
      const cacheHit = bucket.cached > 0 ? cacheHitText(bucket) : "";
      const details = [inOut(bucket), cacheHit].filter(Boolean);
      const head = `${padRightVisible(label, kpiLabelWidth)} ${valueText(totalStr)}`;
      return {
        head,
        costPart,
        details,
        inline: `${head}${costPart}  ${muted(`(${details.join(splitSep)})`)}`,
      };
    });
    // One line per window when every one fits; else the details go under each
    // window's totals, on one line or, when a translation is too long for
    // that, the cache hit on a line of its own.
    const fits = (text) => visibleLen(text) <= innerWidth;
    const compactRows = [];
    if (innerWidth >= 56 && kpis.every((kpi) => fits(kpi.inline))) {
      compactRows.push(...kpis.map((kpi) => kpi.inline));
    } else {
      const oneLine = kpis.every((kpi) => fits(`  ${kpi.details.join(splitSep)}`));
      kpis.forEach((kpi, i) => {
        if (i > 0) {
          compactRows.push("");
        }
        compactRows.push(spreadLine(kpi.head, kpi.costPart.trim(), innerWidth));
        const details = oneLine ? [kpi.details.join(splitSep)] : kpi.details;
        compactRows.push(...details.map((text) => muted(`  ${text}`)));
      });
    }
    lines.push(...drawCard(msg("summary"), compactRows, panelWidth, { colors, ascii, plain }));
  }
  lines.push(...quotaLines());

  const activeDaily = summary.daily.filter((row) => row.total > 0);
  const hasAnyUsage =
    month.total > 0 ||
    activeDaily.length > 0 ||
    (summary.heatmap ?? []).some((row) => row.total > 0);

  const modelRows = summary.models ?? [];
  const modelsCard = (cardWidth, minRows = 0) => {
    const inner = cardWidth - 4;
    const formattedModels = modelRows.map((row) => ({
      ...row,
      label: formatUsageModelName(row.model),
    }));
    // Every model agy offers, and any other the scanned days used, gets a row
    // in every window: the ones unused in this window follow the used ones,
    // faded to the border color.
    const usedModels = new Set(modelRows.map((row) => row.model));
    const offered = Object.keys(DEFAULT_PRICING).filter(
      (model) => model !== "default_fallback" && !UNCONFIRMED_OFFERED_MODELS.has(model)
    );
    const idleModels = [...new Set([...offered, ...(summary.knownModels ?? [])])]
      .filter((model) => !usedModels.has(model) && !isRetiredModel(model))
      .map((model) => ({ model, label: formatUsageModelName(model) }));
    const longest = Math.max(
      visibleLen(msg("col_model")),
      ...[...formattedModels, ...idleModels].map((row) => visibleLen(row.label))
    );
    const prefixW = ascii ? 0 : 2;
    // The name column takes the card's spare width (up to 10 columns past the
    // longest name), so the numbers sit at the right like the breakdown's.
    const nameWidth = Math.max(5, Math.min(Math.max(8, inner - 27 - prefixW), longest + 10));
    const modelsTitle = msg("models", { days: L.days(summary.days) });
    const modelHeader = `${" ".repeat(prefixW)}${padRightVisible(msg("col_model"), nameWidth)} ${padLeftVisible(msg("col_total"), 8)} ${padLeftVisible(msg("col_share"), 6)} ${padLeftVisible(msg("col_cost"), 9)}`;
    const rule = paint((ascii ? "-" : "─").repeat(inner), fg(colors.track), plain);
    const modelBody = [muted(modelHeader), rule];

    const shareText = (row) => `${row.total > 0 && row.share < 1 ? "<1" : Math.round(row.share)}%`;
    for (const row of formattedModels) {
      const dotColor = modelDotColor(row.model, colors);
      const prefix = ascii ? "" : `${paint(providerGlyph(row.model, ascii), fg(dotColor), plain)} `;
      const name = padRightVisible(clipText(row.label, nameWidth, ascii), nameWidth);
      const total = valueText(formatTokens(row.total).padStart(8));
      const rawCost = estimate(row.estimatedUsd).padStart(9);
      const costPart = rawCost.trim() ? costText(rawCost) : rawCost;
      modelBody.push(`${prefix}${name} ${total} ${muted(shareText(row).padStart(6))} ${costPart}`);
    }
    const none = ascii ? "-" : "—";
    for (const row of idleModels) {
      const prefix = ascii ? "" : `${providerGlyph(row.model, ascii)} `;
      const name = padRightVisible(clipText(row.label, nameWidth, ascii), nameWidth);
      modelBody.push(
        paint(
          `${prefix}${name} ${none.padStart(8)} ${none.padStart(6)} ${none.padStart(9)}`,
          fg(colors.track),
          plain
        )
      );
    }

    // What the listed models add up to.
    if (formattedModels.length > 0) {
      const sumOf = (key) => formattedModels.reduce((acc, row) => acc + (row[key] || 0), 0);
      const totalUsd = estimate(roundUsd(sumOf("estimatedUsd"))).padStart(9);
      modelBody.push(rule);
      modelBody.push(
        `${" ".repeat(prefixW)}${paint(padRightVisible(msg("total"), nameWidth), BOLD, plain)} ${valueText(formatTokens(sumOf("total")).padStart(8))} ${" ".repeat(6)} ${totalUsd.trim() ? costText(totalUsd) : totalUsd}`
      );
    }
    return drawCard(modelsTitle, modelBody, cardWidth, { colors, ascii, plain, minRows });
  };

  // Two rows of cards under the KPI cards: Models beside the usage breakdown,
  // then the activity heatmap beside Highlights. Each pair shares its line,
  // half the width each and the same height, when half the width holds both
  // cards; otherwise they stack in the same order.
  // The left column takes the odd column, for the Models card's long names.
  const rightWidth = Math.floor((panelWidth - 1) / 2);
  const leftWidth = panelWidth - 1 - rightWidth;
  const pair = (left, right) => {
    const rows = Math.max(left(0).length, right(0).length) - 2;
    return joinColumns([left(rows), right(rows)]);
  };

  if (!hasAnyUsage) {
    lines.push("");
    lines.push(
      ...drawCard(
        msg("activity"),
        wrapToWidth(
          msg("no_usage", { path: "~/.gemini/antigravity-cli/conversations" }),
          innerWidth
        ).map(muted),
        panelWidth,
        { colors, ascii, plain }
      )
    );
  } else {
    // The heatmap: the fixed window, or the breakdown's own window when the
    // CLI asks for the heatmap view in its place.
    const heatRows = view === "heatmap" ? summary.daily : summary.heatmap;
    const heatDays = view === "heatmap" ? summary.days : summary.heatmapDays;
    const heatWeeks = Math.ceil(((heatDays || 0) + 6) / 7);
    const showHeatmap = Array.isArray(heatRows);
    const heatmapCard = (cardWidth, minRows = 0) =>
      renderHeatmapCard(heatRows, {
        colors,
        ascii,
        plain,
        panelWidth: cardWidth,
        days: heatDays,
        minRows,
        L,
      });

    // The breakdown table needs 48 columns with Input and Output.
    const showBreakdown = view !== "heatmap";
    const modelsBeside = modelRows.length > 0 && showBreakdown && rightWidth - 4 >= 48;
    const tableWidth = modelsBeside ? rightWidth : panelWidth;
    const highlightsBeside = showHeatmap && leftWidth >= Math.max(46, 9 + heatWeeks * 2);

    // Rows grouped so the card holds 7 or 8 of them, about as tall as the
    // Models card beside it: one day each up to 8 days, else equal spans of
    // ceil(days / 8) days ending today (14d: 2 days, 30d: 4, 90d: 12), the
    // oldest one shorter when the window doesn't divide evenly. --weekly and
    // --monthly keep calendar weeks and months. Every row is shown, the
    // empty ones faded like unused models.
    const BREAKDOWN_ROWS = 8;
    const rollup = view === "weekly" || view === "monthly" ? view : null;
    const span = rollup ? 0 : Math.ceil(summary.days / BREAKDOWN_ROWS);
    const labeled = (row) => ({
      ...row,
      period: periodLabel(row.startDate, row.endDate, ascii, L),
    });
    const shownRows = rollup
      ? rollupDaily(summary.daily, rollup).map(labeled)
      : span > 1
        ? spanRows(summary.daily, span).map(labeled)
        : summary.daily.map((row) => ({ ...row, period: row.date }));
    const activeRows = shownRows.filter((row) => row.total > 0);
    const colLabel = msg(
      rollup === "weekly"
        ? "col_week"
        : rollup === "monthly"
          ? "col_month"
          : span > 1
            ? "col_dates"
            : "col_date"
    );
    const labelWidth = Math.max(
      11,
      visibleLen(colLabel),
      ...shownRows.map((row) => visibleLen(row.period))
    );
    const showIO = tableWidth - 4 >= labelWidth + 37;
    const tableRule = paint((ascii ? "-" : "─").repeat(tableWidth - 4), fg(colors.track), plain);
    // The same window as the Models card, whatever the rows are grouped by.
    const cardTitle = msg("breakdown", { days: L.days(summary.days) });
    const dailyBody = [];

    if (!activeRows.length) {
      dailyBody.push(
        ...wrapToWidth(msg("no_usage_window", { days: L.days(summary.days) }), tableWidth - 4).map(
          muted
        )
      );
    } else {
      const ioHeader = showIO
        ? ` ${padLeftVisible(msg("col_input"), 8)} ${padLeftVisible(msg("col_output"), 8)}`
        : "";
      const header = `${padRightVisible(colLabel, labelWidth)} ${padLeftVisible(msg("col_total"), 8)}${ioHeader} ${padLeftVisible(msg("col_cost"), 9)}`;
      dailyBody.push(muted(header));
      dailyBody.push(tableRule);

      const none = ascii ? "-" : "—";
      for (const row of shownRows) {
        if (row.total === 0) {
          const ioCols = showIO ? ` ${none.padStart(8)} ${none.padStart(8)}` : "";
          dailyBody.push(
            paint(
              `${padRightVisible(row.period, labelWidth)} ${none.padStart(8)}${ioCols} ${none.padStart(9)}`,
              fg(colors.track),
              plain
            )
          );
          continue;
        }
        const totalCol = formatTokens(row.total).padStart(8);
        const ioCols = showIO
          ? ` ${muted(formatTokens(row.input).padStart(8))} ${muted(formatTokens(row.output).padStart(8))}`
          : "";
        const rawCost = estimate(row.estimatedUsd).padStart(9);
        const costPart = rawCost.trim() ? costText(rawCost) : rawCost;
        dailyBody.push(
          `${padRightVisible(row.period, labelWidth)} ${valueText(totalCol)}${ioCols} ${costPart}`
        );
      }
    }
    const breakdownCard = (cardWidth, minRows = 0) =>
      drawCard(cardTitle, dailyBody, cardWidth, { colors, ascii, plain, minRows });

    // Budgets first, when the user set any on the usage widgets, then the
    // window's pace. Values sit in fixed columns so the card reads like a table.
    const stats = computeActivityStats(summary.daily);
    const highlightsBody = [];
    const hlInner = (highlightsBeside ? rightWidth : panelWidth) - 4;
    const heading = (text) => {
      const rule = (ascii ? "-" : "─").repeat(Math.max(0, hlInner - visibleLen(text) - 1));
      return `${paint(text, `${fg(colors.context)}${BOLD}`, plain)} ${paint(rule, fg(colors.track), plain)}`;
    };
    // Every row sits on one grid: a 12-column label, two right-aligned value
    // columns as wide as the widest value in them (tokens or what a budget
    // used, then cost or the budget's cap), then a note.
    const cell = (text, seq = "") => ({ text, seq });
    const dataRow = (label, a, b, note = null, faded = false) => ({ label, a, b, note, faded });
    const sections = [];

    const budgets = usageBudgets(summary, options.config, L, options.quota?.cycles ?? null);
    if (budgets.length) {
      const amount = (kind, value, estimated) =>
        kind === "usd" ? formatCost({ totalUsd: value, estimated }) : formatTokens(value);
      const levelColor = (level) =>
        level === "crit" ? colors.warn : level === "warn" ? colors.caution : colors.fiveHour;
      sections.push([
        heading(msg("budget")),
        ...budgets.map((b) => {
          const color = levelColor(b.level);
          return dataRow(
            b.label,
            cell(amount(b.kind, b.used, b.kind === "usd"), `${fg(color)}${BOLD}`),
            cell(`/ ${amount(b.kind, b.budget, false).replace(/\.00$/, "")}`, fg(colors.meta)),
            (barWidth) =>
              `${renderBar(Math.min(100, b.pct), 100, barWidth, { colors, ascii, color })} ${paint(`${Math.round(b.pct)}%`.padStart(pctWidth), fg(color), plain)}`
          );
        }),
      ]);
    } else {
      // No budget yet: the section stays, faded, and a hint at the card's
      // bottom says where to set one.
      sections.push([
        heading(msg("budget")),
        dataRow(msg("none_set"), cell(""), cell(""), null, true),
      ]);
    }
    const arrow = ascii ? ">" : "›";
    // Word-wrapped, as a translation can be longer than a narrow card.
    const hint = budgets.length
      ? []
      : [msg("budget_hint"), msg("budget_path", { arrow })]
          .flatMap((text) => wrapToWidth(text, (highlightsBeside ? rightWidth : panelWidth) - 4))
          .map(muted);

    if (stats.activeDays > 0) {
      const active = summary.daily.filter((row) => row.total > 0);
      const busiest = active.reduce((top, row) => (row.total > top.total ? row : top));
      const windowTokens = active.reduce((acc, row) => acc + row.total, 0);
      const windowUsd = active.reduce((acc, row) => acc + (row.estimatedUsd || 0), 0);
      const tokens = (value) => cell(formatTokens(value), `${fg(colors.fiveHour)}${BOLD}`);
      const usd = (value) =>
        cell(value > 0 ? estimate(roundUsd(value)) : "", `${fg(colors.caution)}${BOLD}`);
      sections.push([
        heading(msg("pace", { days: L.days(summary.days) })),
        dataRow(
          msg("daily_avg"),
          tokens(stats.avgTokens),
          usd(stats.avgUsd),
          muted(msg("per_active_day"))
        ),
        ...(windowTokens > 0 && windowUsd > 0
          ? [dataRow(msg("cost_per_1m"), cell(""), usd((windowUsd / windowTokens) * 1e6))]
          : []),
        dataRow(
          msg("busiest"),
          tokens(busiest.total),
          usd(busiest.estimatedUsd),
          muted(dayLabel(busiest.date, L))
        ),
        dataRow(
          msg("active_days"),
          cell(`${stats.activeDays}/${stats.totalDays}`, `${fg(colors.fiveHour)}${BOLD}`),
          cell(""),
          muted(msg("pct_of_days", { n: Math.round((stats.activeDays / stats.totalDays) * 100) }))
        ),
      ]);
    }

    const rowsOf = sections.flat().filter((row) => typeof row === "object");
    const widthA = Math.max(8, ...rowsOf.map((row) => visibleLen(row.a.text)));
    const widthB = Math.max(8, ...rowsOf.map((row) => visibleLen(row.b.text)));
    // At least 12 columns, wider when a translated label needs it, with two
    // spaces before a value. "None set" has no values to keep clear of.
    const labelW = Math.max(
      12,
      ...rowsOf.filter((row) => !row.faded).map((row) => visibleLen(row.label) + 2)
    );
    // The percent after each bar: 4 columns, more for a budget far exceeded.
    // The bar takes the rest of the row, so the percents end at the card's
    // edge whatever the label column's width, up to 16 cells on a wide card.
    const pctWidth = Math.max(4, ...budgets.map((b) => `${Math.round(b.pct)}%`.length));
    const barWidth = Math.max(
      4,
      Math.min(16, hlInner - labelW - widthA - 2 - widthB - 2 - 1 - pctWidth)
    );
    const renderRow = (row) => {
      const show = (c, width) =>
        " ".repeat(Math.max(0, width - visibleLen(c.text))) +
        paint(c.text, c.seq, plain || !c.text);
      const label = paint(
        padRightVisible(row.label, labelW),
        fg(row.faded ? colors.track : colors.meta),
        plain
      );
      const note = typeof row.note === "function" ? row.note(barWidth) : row.note;
      const values = `${show(row.a, widthA)}  ${show(row.b, widthB)}`;
      if (!note) {
        return [`${label}${values}`.trimEnd()];
      }
      // A note too long for what's left of a narrow card goes on the next
      // line, where the values start, rather than being cut.
      const line = `${label}${values}  ${note}`;
      return visibleLen(line) <= hlInner
        ? [line]
        : [`${label}${values}`.trimEnd(), `${" ".repeat(labelW)}${note}`];
    };
    sections.forEach((section, idx) => {
      sections[idx] = section.flatMap((row) => (typeof row === "object" ? renderRow(row) : [row]));
    });

    // Breathing room between sections when the heatmap beside it is taller,
    // and the hint on the card's last rows, level with the heatmap's footer.
    const besideRows = highlightsBeside ? heatmapCard(leftWidth).length - 2 : 0;
    const hintRows = hint.length ? hint.length + 1 : 0;
    const contentRows = sections.reduce((acc, s) => acc + s.length, 0) + hintRows;
    const spare = besideRows - contentRows;
    sections.forEach((section, idx) => {
      if (idx > 0 && spare >= idx) {
        highlightsBody.push("");
      }
      highlightsBody.push(...section);
    });
    if (hint.length) {
      const gap = Math.max(1, besideRows - highlightsBody.length - hint.length);
      highlightsBody.push(...Array(gap).fill(""), ...hint);
    }
    const highlightsCard = (cardWidth, minRows = 0) =>
      drawCard(msg("highlights"), highlightsBody, cardWidth, { colors, ascii, plain, minRows });

    // Models and the usage breakdown.
    lines.push("");
    if (modelsBeside) {
      lines.push(
        ...pair(
          (rows) => modelsCard(leftWidth, rows),
          (rows) => breakdownCard(rightWidth, rows)
        )
      );
    } else {
      if (modelRows.length) {
        lines.push(...modelsCard(panelWidth));
      }
      if (showBreakdown) {
        if (modelRows.length) {
          lines.push("");
        }
        lines.push(...breakdownCard(panelWidth));
      }
    }

    // The activity heatmap and Highlights.
    lines.push("");
    if (highlightsBeside) {
      lines.push(
        ...pair(
          (rows) => heatmapCard(leftWidth, rows),
          (rows) => highlightsCard(rightWidth, rows)
        )
      );
    } else {
      if (showHeatmap) {
        lines.push(...heatmapCard(panelWidth));
        lines.push("");
      }
      lines.push(...highlightsCard(panelWidth));
    }
  }

  const { skipped, truncated } = summary.meta;
  if (skipped > 0 || truncated) {
    lines.push("");
  }
  if (skipped > 0) {
    lines.push(
      muted(` ${skipped === 1 ? msg("skipped_one") : msg("skipped_other", { n: skipped })}`)
    );
  }
  if (truncated) {
    lines.push(muted(` ${msg("truncated")}`));
  }

  return lines;
}

// The CLI prints the editor's Usage panel as it is: the same cards, heatmap
// and widths, only without the frame around it.
function formatUsageSummary(summary, options = {}) {
  const rawWidth = Number.isFinite(options.width) && options.width > 0 ? options.width : 80;
  const body = formatUsageBodyLines(summary, {
    colors: options.colors,
    ascii: options.ascii === true,
    view: options.view,
    config: options.config,
    language: options.language,
    quota: options.quota,
    width: rawWidth - 1,
    maxWidth: USAGE_MAX_WIDTH,
  });
  return `${body.join("\n")}\n`;
}

// readConfigFile() hands back `{ exists, config, raw, error }`: the merged
// config is its `config`, already the defaults when the file is missing or bad.
function loadConfigSafe() {
  try {
    return readConfigFile().config ?? defaultConfig();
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

// Asks agy for the account's quotas, with a muted note on stderr while it
// does when both stdout and stderr are terminals (never in a pipe or a file),
// erased before anything else prints.
function askAgyForQuota(fetchQuota, { stdout, stderr, note }) {
  const showNote = Boolean(stdout?.isTTY && stderr?.isTTY);
  if (showNote) {
    stderr.write(note);
  }
  try {
    return fetchQuota();
  } catch {
    return { ok: false, error: "failed" };
  } finally {
    if (showNote) {
      stderr.write("\r\x1b[2K");
    }
  }
}

// `deps` lets tests stand in for agy, the clock and the output streams.
function usageCommand(windowArg, options = {}, deps = {}) {
  const fetchQuota = deps.fetchQuota || fetchAgyQuota;
  const now = deps.now || Date.now;
  const stdout = deps.stdout || process.stdout;
  const stderr = deps.stderr || process.stderr;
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
  const days = parseUsageWindow(windowArg);
  if (days === null) {
    console.error(
      `error: unknown window '${stripControl(String(windowArg))}'. Use one of: ${USAGE_WINDOWS.map((d) => `${d}d`).join(", ")}`
    );
    process.exitCode = 1;
    return;
  }

  const installDir = resolveInstallDir();
  setConfigDir(installDir);
  const config = loadConfigSafe();
  const trusted = isTrustedInstallDir(installDir);

  const summary = collectUsageSummary(config, {
    days,
    heatmapDays: HEATMAP_DAYS,
    forceRefresh: Boolean(options.refresh),
    save: trusted,
  });

  // CSV is the breakdown alone: it never asks agy.
  if (options.csv) {
    if (!summary.available) {
      console.error("error: local usage history requires Node.js 22.13+ (built-in node:sqlite)");
      process.exitCode = 1;
      return;
    }
    stdout.write(formatUsageCsv(summary, { view }));
    return;
  }

  const depth = resolveColorDepth({ configColor: config.color, env: process.env });
  const ascii = resolveAscii(config, {}, process.env);
  const colors = themeColors(config.theme, config.customTheme);
  const previousDepth = getActiveDepth();
  setActiveDepth(depth);
  try {
    // agy is asked only now, after the local history is read, and its answer
    // (or its absence) never changes the exit code.
    let quota;
    if (!options["no-quota"]) {
      const L = usageMessages(config.language);
      const text = ascii ? L.msg("quota_asking").replace(/…$/, "...") : L.msg("quota_asking");
      const note = depth === "none" ? text : `${fg(colors.meta)}${text}${RESET}`;
      const fetched = askAgyForQuota(fetchQuota, { stdout, stderr, note });
      quota = buildQuotaReport(summary, fetched, config, now());
    }

    if (options.json) {
      const out = quota ? { ...summary, quota: quotaJson(quota) } : summary;
      stdout.write(`${JSON.stringify(out, null, 2)}\n`);
      return;
    }

    const width = stdout.columns || 80;
    stdout.write(formatUsageSummary(summary, { colors, ascii, width, view, config, quota }));
  } finally {
    setActiveDepth(previousDepth);
  }
}

module.exports = {
  DEFAULT_DAYS,
  USAGE_WINDOWS,
  CLI_DEFAULT_DAYS,
  HEATMAP_DAYS,
  USAGE_MAX_WIDTH,
  USAGE_VIEWS,
  CLI_READ_BUDGET_MS,
  CLI_MAX_CONVERSATION_FILES,
  parseUsageWindow,
  resolveViewOption,
  isoWeekKey,
  rollupDaily,
  computeActivityStats,
  formatUsageModelName,
  formatUsageCsv,
  collectUsageSummary,
  formatUsageBodyLines,
  formatUsageSummary,
  buildQuotaReport,
  quotaJson,
  usageBudgets,
  usageCommand,
  SUMMARY_CACHE,
};
