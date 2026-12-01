// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { themeColors } = require("../../lib/shared");
const { resolveInstallDir, isTrustedInstallDir } = require("../../lib/paths");
const { USAGE_WINDOWS, collectUsageSummary, formatUsageBodyLines } = require("../usage");
const { backToMain } = require("./state");
const { frameWidth, tabKeys, screenFrame } = require("./frame");

// The tab always shows the heatmap under the breakdown, over a fixed window.
const HEATMAP_DAYS = 155;

// Deterministic sample summary for renderFrame() tests so TUI layout tests
// never touch the user's real ~/.gemini/antigravity-cli/conversations folder.
function sampleUsageSummary(days = 7) {
  const count = Math.max(1, Math.min(90, Number(days) || 7));
  const endUtc = Date.UTC(2026, 11, 1); // 2026-12-01
  const pattern = [310000, 500000, 160000, 0, 420000, 240000, 90000];
  const heatmap = [];
  for (let i = HEATMAP_DAYS - 1; i >= 0; i--) {
    const date = new Date(endUtc - i * 86400000).toISOString().slice(0, 10);
    heatmap.push({ date, total: pattern[i % pattern.length] });
  }
  const daily = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(endUtc - i * 86400000).toISOString().slice(0, 10);
    const total = pattern[i % pattern.length];
    const input = Math.round(total * 0.4);
    const output = total - input;
    const cached = total > 0 ? Math.round(total * 12) : 0;
    daily.push({
      date,
      input,
      output,
      total,
      cached,
      cachedShare: total > 0 ? 94 : 0,
      estimatedUsd: total > 0 ? Math.round((total / 100000) * 92) / 100 : 0,
      cacheSavingsUsd: total > 0 ? Math.round((cached / 1000000) * 180) / 100 : 0,
    });
  }
  return {
    available: true,
    timeZone: "UTC",
    days: count,
    totals: {
      today: {
        input: 120000,
        output: 190000,
        total: 310000,
        cached: 3820000,
        cachedShare: 95,
        estimatedUsd: 2.84,
        cacheSavingsUsd: 6.88,
      },
      week: {
        input: 850000,
        output: 1120000,
        total: 1970000,
        cached: 26300000,
        cachedShare: 95,
        estimatedUsd: 19.42,
        cacheSavingsUsd: 47.34,
      },
      month: {
        input: 3400000,
        output: 4600000,
        total: 8000000,
        cached: 103900000,
        cachedShare: 95,
        estimatedUsd: 74.18,
        cacheSavingsUsd: 187.02,
      },
    },
    // Yesterday, the 7 and the 30 days before: up, down and new.
    previous: {
      today: { total: 500000, estimatedUsd: 4.6 },
      week: { total: 1420000, estimatedUsd: 13.1 },
      month: { total: 0, estimatedUsd: 0 },
    },
    daily,
    heatmapDays: HEATMAP_DAYS,
    heatmap,
    models: [
      {
        model: "claude-opus-5.5",
        input: 420000,
        output: 590000,
        total: 1010000,
        cached: 12800000,
        share: 51.3,
        estimatedUsd: 12.15,
        cacheSavingsUsd: 48.64,
      },
      {
        model: "gemini-4-hydrogen",
        input: 310000,
        output: 390000,
        total: 700000,
        cached: 10020000,
        share: 35.5,
        estimatedUsd: 5.12,
        cacheSavingsUsd: 14.28,
      },
    ],
    // An older model from the scanned days, unused in the window.
    knownModels: ["claude-opus-5.5", "gemini-4-hydrogen", "gemini-4-argon"],
    meta: { conversations: 12, scanned: 2, cached: 10, skipped: 0, truncated: false },
  };
}

function resolveUsageSummary(state, { forceRefresh = false } = {}) {
  const days = state.usageDays || 7;
  if (state.usageSummary && !forceRefresh) {
    return { ...state.usageSummary, days };
  }
  const key = JSON.stringify([
    days,
    state.config?.clock?.timeZone || "",
    state.config?.pricing || null,
  ]);
  if (!forceRefresh && state.usageCache && state.usageCache.key === key) {
    return state.usageCache.summary;
  }
  const installDir = resolveInstallDir();
  const summary = collectUsageSummary(state.config, {
    days,
    heatmapDays: HEATMAP_DAYS,
    forceRefresh,
    save: isTrustedInstallDir(installDir),
  });
  state.usageCache = { key, summary };
  return summary;
}

function drawUsage(state) {
  const summary = resolveUsageSummary(state);
  const width = frameWidth(state);
  const innerWidth = Math.max(46, width - 4);
  const colors = themeColors(state.config.theme, state.config.customTheme);
  const bodyLines = formatUsageBodyLines(summary, {
    colors,
    ascii: state.config.ascii === true,
    width: innerWidth,
    maxWidth: Math.min(innerWidth, 112),
  });
  return screenFrame(state, {
    title: "",
    items: bodyLines,
    selected: -1,
    showPreview: false,
    keys: tabKeys(state, [
      ["enter", "7/14/30/90d"],
      ["r", "refresh"],
    ]),
  });
}

function openUsage(state) {
  state.screen = "usage";
  state.cursor = 0;
}

function onUsage(state, key) {
  if (key.name === "escape") {
    backToMain(state);
    return;
  }
  if (key.name === "return" || key.name === "space" || key.name === "d") {
    const cur = state.usageDays || 7;
    const idx = USAGE_WINDOWS.indexOf(cur);
    state.usageDays = idx >= 0 ? USAGE_WINDOWS[(idx + 1) % USAGE_WINDOWS.length] : 7;
    state.flashMessage = `Usage window: last ${state.usageDays} days`;
    return;
  }
  if (key.name === "r") {
    if (!state.usageSummary) {
      resolveUsageSummary(state, { forceRefresh: true });
    }
    state.flashMessage = "Refreshed local usage";
  }
}

module.exports = {
  USAGE_WINDOWS,
  HEATMAP_DAYS,
  sampleUsageSummary,
  resolveUsageSummary,
  drawUsage,
  openUsage,
  onUsage,
};
