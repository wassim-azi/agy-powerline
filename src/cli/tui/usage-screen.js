// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { themeColors } = require("../../lib/shared");
const { resolveInstallDir, isTrustedInstallDir } = require("../../lib/paths");
const { collectUsageSummary, formatUsageBodyLines } = require("../usage");
const { backToMain } = require("./state");
const { frameWidth, dim, tabKeys, screenFrame } = require("./frame");

const USAGE_WINDOWS = [7, 14, 30];

// Deterministic sample summary for renderFrame() tests so TUI layout tests
// never touch the user's real ~/.gemini/antigravity-cli/conversations folder.
function sampleUsageSummary(days = 7) {
  return {
    available: true,
    timeZone: "UTC",
    days,
    totals: {
      today: {
        input: 120000,
        output: 190000,
        total: 310000,
        cached: 3820000,
        cachedShare: 95,
        estimatedUsd: 2.84,
      },
      week: {
        input: 850000,
        output: 1120000,
        total: 1970000,
        cached: 26300000,
        cachedShare: 95,
        estimatedUsd: 19.42,
      },
      month: {
        input: 3400000,
        output: 4600000,
        total: 8000000,
        cached: 103900000,
        cachedShare: 95,
        estimatedUsd: 74.18,
      },
    },
    daily: [
      {
        date: "2026-11-29",
        input: 65000,
        output: 95000,
        total: 160000,
        cached: 1940000,
        cachedShare: 94,
        estimatedUsd: 1.52,
      },
      {
        date: "2026-11-30",
        input: 210000,
        output: 290000,
        total: 500000,
        cached: 6180000,
        cachedShare: 94,
        estimatedUsd: 4.91,
      },
      {
        date: "2026-12-01",
        input: 120000,
        output: 190000,
        total: 310000,
        cached: 3820000,
        cachedShare: 95,
        estimatedUsd: 2.84,
      },
    ],
    models: [
      {
        model: "claude-opus-5.5",
        input: 420000,
        output: 590000,
        total: 1010000,
        cached: 12800000,
        share: 51.3,
        estimatedUsd: 12.15,
      },
      {
        model: "gemini-4-hydrogen",
        input: 310000,
        output: 390000,
        total: 700000,
        cached: 10020000,
        share: 35.5,
        estimatedUsd: 5.12,
      },
    ],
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
  const { dot, upDown } = state.ui.glyph;
  const days = summary.days || state.usageDays || 7;
  const zone = summary.timeZone || "local";

  return screenFrame(state, {
    title: `Usage ${dim(state, `${dot} last ${days} days ${dot} ${zone} ${dot} read-only`)}`,
    items: bodyLines,
    selected: -1,
    showPreview: false,
    keys: tabKeys(state, [
      [upDown, "scroll"],
      ["enter", "7/14/30d"],
      ["r", "refresh"],
    ]),
  });
}

function openUsage(state) {
  state.screen = "usage";
  state.cursor = 0;
  state.scrollTop = 0;
}

function onUsage(state, key) {
  if (key.name === "escape") {
    backToMain(state);
    return;
  }
  if (key.name === "up") {
    state.scrollTop = Math.max(0, state.scrollTop - 1);
    return;
  }
  if (key.name === "down") {
    state.scrollTop += 1;
    return;
  }
  if (key.name === "pageup") {
    state.scrollTop = Math.max(0, state.scrollTop - 6);
    return;
  }
  if (key.name === "pagedown") {
    state.scrollTop += 6;
    return;
  }
  if (key.name === "return" || key.name === "space" || key.name === "d") {
    const idx = USAGE_WINDOWS.indexOf(state.usageDays || 7);
    state.usageDays = USAGE_WINDOWS[(idx + 1) % USAGE_WINDOWS.length];
    state.scrollTop = 0;
    state.flashMessage = `Usage window: last ${state.usageDays} days`;
    return;
  }
  if (key.name === "r") {
    if (!state.usageSummary) {
      resolveUsageSummary(state, { forceRefresh: true });
    }
    state.scrollTop = 0;
    state.flashMessage = "Refreshed local usage";
  }
}

module.exports = {
  USAGE_WINDOWS,
  sampleUsageSummary,
  resolveUsageSummary,
  drawUsage,
  openUsage,
  onUsage,
};
