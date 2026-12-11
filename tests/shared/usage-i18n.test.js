// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { record, stripAnsi } = require("../helpers");
const { defaultConfig } = require("../../src/lib/shared");
const { MESSAGES, SUPPORTED_LANGUAGES } = require("../../src/lib/i18n");
const { visibleWidth } = require("../../src/lib/formatters");
const { setActiveDepth, getActiveDepth } = require("../../src/lib/colors");
const { USAGE_MESSAGES, usageMessages } = require("../../src/cli/usage-i18n");
const { formatUsageSummary } = require("../../src/cli/usage");
const { sampleUsageSummary } = require("../../src/cli/tui/usage-screen");
const { renderFrame } = require("../../src/cli/configure");

const STUB = "zz";
const OPTIONAL_KEYS = new Set(["weekdays_long", "streak_len_one"]);
const BUDGETS = [
  { id: "tokensToday", budget: 100000 },
  { id: "costWeek", budget: 5 },
];

function withDepth(depth, fn) {
  const before = getActiveDepth();
  setActiveDepth(depth);
  try {
    return fn();
  } finally {
    setActiveDepth(before);
  }
}

// Every card, note and view the dashboard has, in one language.
function renderAll(language, width = 120, ascii = false) {
  const config = { ...defaultConfig(), language, widgets: BUDGETS };
  const busy = sampleUsageSummary(30);
  busy.meta = { ...busy.meta, skipped: 2, truncated: true };
  const one = sampleUsageSummary(7);
  one.meta = { ...one.meta, skipped: 1 };
  const empty = sampleUsageSummary(7);
  empty.daily = empty.daily.map((row) => ({ ...row, total: 0, input: 0, output: 0 }));
  empty.heatmap = empty.heatmap.map((row) => ({ ...row, total: 0 }));
  empty.totals = { ...empty.totals, month: { ...empty.totals.month, total: 0 } };
  const unavailable = {
    available: false,
    nodeVersion: "v20.0.0",
    days: 7,
    totals: null,
    daily: [],
    models: [],
    meta: null,
  };
  return withDepth("none", () =>
    [
      [busy, {}],
      [busy, { view: "weekly" }],
      [busy, { view: "monthly" }],
      [busy, { view: "heatmap" }],
      [one, {}],
      [one, { config: { ...config, widgets: [] } }],
      [empty, {}],
      [unavailable, {}],
    ]
      .map(([summary, extra]) =>
        stripAnsi(formatUsageSummary(summary, { width, ascii, config, ...extra }))
      )
      .join("\n")
  );
}

function withStubLanguage(fn) {
  const en = USAGE_MESSAGES.en;
  USAGE_MESSAGES[STUB] = Object.fromEntries(
    Object.entries(en).map(([key, value]) => [
      key,
      Array.isArray(value)
        ? value.map((_, idx) => `${key[0].toUpperCase()}${idx}`)
        : `«${key}»${(value.match(/\{\w+\}/g) || []).join("")}`,
    ])
  );
  MESSAGES[STUB] = MESSAGES.en;
  SUPPORTED_LANGUAGES.push(STUB);
  try {
    return fn();
  } finally {
    delete USAGE_MESSAGES[STUB];
    delete MESSAGES[STUB];
    SUPPORTED_LANGUAGES.splice(SUPPORTED_LANGUAGES.indexOf(STUB), 1);
  }
}

// The column where `token` ends on `line`.
function endColumn(line, token) {
  const at = line.indexOf(token);
  return at < 0 ? -1 : visibleWidth(line.slice(0, at + token.length));
}

async function run() {
  const enKeys = Object.keys(USAGE_MESSAGES.en).sort();
  record(
    "the usage dashboard has messages for every bar language, with the same keys as English",
    SUPPORTED_LANGUAGES.every((lang) => USAGE_MESSAGES[lang]) &&
      Object.keys(USAGE_MESSAGES).every((lang) => SUPPORTED_LANGUAGES.includes(lang)) &&
      Object.entries(USAGE_MESSAGES).every(
        ([, table]) =>
          JSON.stringify(
            Object.keys(table)
              .filter((key) => !OPTIONAL_KEYS.has(key))
              .sort()
          ) === JSON.stringify(enKeys)
      ),
    JSON.stringify(
      Object.fromEntries(
        Object.entries(USAGE_MESSAGES).map(([lang, table]) => [
          lang,
          enKeys.filter((key) => !(key in table)),
        ])
      )
    )
  );

  // Placeholders a translation drops would print a blank where a number goes.
  const placeholderGaps = [];
  for (const [lang, table] of Object.entries(USAGE_MESSAGES)) {
    for (const [key, value] of Object.entries(USAGE_MESSAGES.en)) {
      if (typeof value !== "string") {
        continue;
      }
      const want = (value.match(/\{\w+\}/g) || []).sort().join();
      const got = (String(table[key]).match(/\{\w+\}/g) || []).sort().join();
      // Date formats choose their own fields (`{m}月{d}日` vs `{d} {mon}`).
      if (!key.startsWith("date") && want !== got) {
        placeholderGaps.push(`${lang}.${key}`);
      }
    }
  }
  record(
    "every translation keeps the English message's placeholders",
    placeholderGaps.length === 0,
    placeholderGaps.join(", ")
  );

  const limits = [];
  for (const lang of Object.keys(USAGE_MESSAGES)) {
    const L = usageMessages(lang);
    const table = USAGE_MESSAGES[lang];
    const widest = (list) => Math.max(...list.map(visibleWidth));
    if (L.months.length !== 12 || L.weekdays.length !== 7 || L.weekdaysLong.length !== 7) {
      limits.push(`${lang}: month or weekday count`);
    }
    if (widest(L.weekdays) > 3) {
      limits.push(`${lang}: weekday wider than 3`);
    }
    if (widest(L.months.map((_, idx) => L.heatMonth(idx))) > 4) {
      limits.push(`${lang}: heatmap month wider than 4`);
    }
    for (const key of ["col_total", "col_input", "col_output"]) {
      if (visibleWidth(table[key]) > 8) {
        limits.push(`${lang}.${key} wider than 8`);
      }
    }
    if (visibleWidth(table.col_share) > 6 || visibleWidth(table.col_cost) > 9) {
      limits.push(`${lang}: share or cost header too wide`);
    }
  }
  record(
    "translated weekday, month and column labels fit the dashboard's fixed columns",
    limits.length === 0,
    limits.join(", ")
  );

  // The stub's own «key» markers (whole or clipped at a card edge) are left
  // out: they name keys, not words.
  const stubOut = withStubLanguage(() => renderAll(STUB)).replace(/«[^»\s]*»?/g, "«»");
  const english = Object.entries(USAGE_MESSAGES.en)
    .filter(([key]) => key !== "months" && key !== "weekdays")
    .flatMap(([, value]) => value.split(/\{\w+\}/))
    .map((part) => part.trim())
    .filter((part) => part.length >= 4);
  const leftovers = english.filter((part) => stubOut.includes(part));
  const englishDates = stubOut.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/g
  );
  record(
    "the usage dashboard prints no English of its own in another language",
    leftovers.length === 0 && !englishDates && stubOut.includes("«»"),
    JSON.stringify({ leftovers, englishDates })
  );

  const overflows = [];
  for (const lang of SUPPORTED_LANGUAGES) {
    for (const width of [50, 60, 80, 120]) {
      for (const ascii of [false, true]) {
        const widest = Math.max(
          ...renderAll(lang, width, ascii)
            .split("\n")
            // The skipped and scan-limit notes are one long line by design.
            .filter((line) => !line.startsWith(" "))
            .map(visibleWidth)
        );
        if (widest > width - 1) {
          overflows.push(`${lang}@${width}${ascii ? " ascii" : ""}: ${widest}`);
        }
      }
    }
  }
  record(
    "the dashboard fits the terminal in every language, narrow or wide, with or without ASCII",
    overflows.length === 0,
    overflows.join(", ")
  );

  // Translated text wraps rather than being cut with `…`: the summary's
  // cache hit, Highlights' notes and the budget hint. Model names, which are
  // the same in every language, may still be cut on a narrow card.
  const cut = [];
  for (const lang of SUPPORTED_LANGUAGES) {
    for (const width of [50, 60, 66, 80, 120]) {
      for (const line of renderAll(lang, width).split("\n")) {
        if (line.includes("…") && !/Gemini|Claude/.test(line) && !line.startsWith(" ")) {
          cut.push(`${lang}@${width}: ${line.trim()}`);
        }
      }
    }
  }
  record(
    "no translated text in the dashboard is cut off, narrow or wide",
    cut.length === 0,
    cut.join("\n")
  );

  // A long budget label (`30 derniers jours`) once ran into its value.
  const gapless = SUPPORTED_LANGUAGES.filter((lang) => {
    const L = usageMessages(lang);
    const config = {
      ...defaultConfig(),
      language: lang,
      widgets: [
        { id: "costToday", budget: 10 },
        { id: "costWeek", budget: 50 },
        { id: "costMonth", budget: 350 },
      ],
    };
    const text = withDepth("none", () =>
      stripAnsi(formatUsageSummary(sampleUsageSummary(14), { width: 114, config }))
    );
    return ["today", "budget_7d", "budget_30d"].some(
      (key) =>
        !new RegExp(`${L.msg(key).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} {2,}~\\$`).test(text)
    );
  });
  record(
    "budget labels keep two spaces before their value in every language",
    gapless.length === 0,
    gapless.join(", ")
  );

  // Wide (CJK) labels are padded by display width, so values stay in their
  // columns: the header's Total ends where each model's total does.
  const aligned = ["ja", "zh-CN", "ko"].every((lang) => {
    const L = usageMessages(lang);
    const lines = withDepth("none", () =>
      stripAnsi(
        formatUsageSummary(sampleUsageSummary(7), {
          width: 120,
          config: { ...defaultConfig(), language: lang },
        })
      )
    ).split("\n");
    const header = lines.find(
      (line) => line.includes(L.msg("col_model")) && line.includes(L.msg("col_share"))
    );
    const opus = lines.find((line) => line.includes("Claude Opus 5.5"));
    const total = endColumn(header, L.msg("col_total"));
    return total > 0 && total === endColumn(opus, "1.0M");
  });
  record("CJK headers line up with the numbers under them", aligned);

  const english7 = withDepth("none", () =>
    stripAnsi(formatUsageSummary(sampleUsageSummary(7), { width: 120 }))
  );
  record(
    "without a language the dashboard stays English",
    english7.includes("Highlights") &&
      english7.includes("Models (7 days)") &&
      english7.includes("% cache hit") &&
      /busiest (Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(english7)
  );

  const french = stripAnsi(
    renderFrame({
      config: { ...defaultConfig(), language: "fr" },
      screen: "usage",
      columns: 120,
      rows: 60,
    })
  );
  const german = withDepth("none", () =>
    stripAnsi(
      formatUsageSummary(sampleUsageSummary(7), {
        width: 120,
        config: { ...defaultConfig(), language: "de-DE" },
      })
    )
  );
  record(
    "the editor's Usage tab and the CLI follow the bar language setting",
    french.includes("Points clés") &&
      french.includes("Modèles (7 jours)") &&
      !french.includes("Highlights") &&
      german.includes("Nutzung im Detail (7 Tage)") &&
      german.includes("Aktivitäts-Heatmap"),
    JSON.stringify({ french: french.slice(0, 400), german: german.slice(0, 400) })
  );

  // Each language places the streak's length in its own word order, and
  // German says `1 Tag` but `3 Tage`.
  const footer = (language) =>
    renderAll(language)
      .split("\n")
      .find((line) => /连续|連続|in Folge|streak/.test(line)) || "";
  const de = usageMessages("de");
  record(
    "the heatmap's streak keeps each language's word order and German's singular day",
    /连续 \d+ 天（最长 \d+ 天）/.test(footer("zh-CN")) &&
      /\d+日連続 \(最長 \d+日\)/.test(footer("ja")) &&
      /│ \d+d streak \(best \d+d\)/.test(footer("en")) &&
      de.streakLen(1) === "1 Tag" &&
      de.streakLen(3) === "3 Tage" &&
      usageMessages("fr").streakLen(1) === "1j",
    JSON.stringify({ zh: footer("zh-CN"), ja: footer("ja"), en: footer("en") })
  );
}

module.exports = { run };
