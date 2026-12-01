// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { themeColors } = require("../../lib/shared");
const { resolveInstallDir, isTrustedInstallDir } = require("../../lib/paths");
const {
  USAGE_VIEWS,
  DEFAULT_DAYS_BY_VIEW,
  collectUsageSummary,
  formatUsageBodyLines,
} = require("../usage");
const { backToMain } = require("./state");
const { frameWidth, dim, tabKeys, screenFrame } = require("./frame");

const USAGE_WINDOWS = [7, 14, 30, 90];
const VIEW_LABELS = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  heatmap: "Heatmap",
};

// Deterministic sample summary for renderFrame() tests so TUI layout tests
// never touch the user's real ~/.gemini/antigravity-cli/conversations folder.
function sampleUsageSummary(days = 7) {
  const count = Math.max(1, Math.min(90, Number(days) || 7));
  const endUtc = Date.UTC(2026, 11, 1); // 2026-12-01
  const pattern = [310000, 500000, 160000, 0, 420000, 240000, 90000];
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
    daily,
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

function setUsageView(state, nextView) {
  state.usageView = nextView;
  if (nextView !== "daily" && (state.usageDays || 7) < 30) {
    state.usageDays = DEFAULT_DAYS_BY_VIEW[nextView] || 90;
  }
  state.scrollTop = 0;
  state.flashMessage = `Usage view: ${VIEW_LABELS[nextView]} (last ${state.usageDays || 7} days)`;
}

function drawUsage(state) {
  const summary = resolveUsageSummary(state);
  const view = USAGE_VIEWS.includes(state.usageView) ? state.usageView : "daily";
  const width = frameWidth(state);
  const innerWidth = Math.max(46, width - 4);
  const colors = themeColors(state.config.theme, state.config.customTheme);
  const bodyLines = formatUsageBodyLines(summary, {
    colors,
    ascii: state.config.ascii === true,
    view,
    width: innerWidth,
    maxWidth: Math.min(innerWidth, 112),
  });
  const { dot, upDown } = state.ui.glyph;
  const days = summary.days || state.usageDays || 7;
  const zone = summary.timeZone || "local";

  return screenFrame(state, {
    title: `Usage ${dim(state, `${dot} ${VIEW_LABELS[view]} ${dot} last ${days} days ${dot} ${zone} ${dot} read-only`)}`,
    items: bodyLines,
    selected: -1,
    showPreview: false,
    keys: tabKeys(state, [
      [upDown, "scroll"],
      ["v", "view"],
      ["h", "heatmap"],
      ["enter", "7/14/30/90d"],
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
  if (key.name === "v") {
    const cur = USAGE_VIEWS.includes(state.usageView) ? state.usageView : "daily";
    const next = USAGE_VIEWS[(USAGE_VIEWS.indexOf(cur) + 1) % USAGE_VIEWS.length];
    setUsageView(state, next);
    return;
  }
  if (key.name === "h") {
    const next = state.usageView === "heatmap" ? "daily" : "heatmap";
    setUsageView(state, next);
    return;
  }
  if (key.name === "return" || key.name === "space" || key.name === "d") {
    const cur = state.usageDays || 7;
    const idx = USAGE_WINDOWS.indexOf(cur);
    state.usageDays = idx >= 0 ? USAGE_WINDOWS[(idx + 1) % USAGE_WINDOWS.length] : 7;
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
  USAGE_VIEWS,
  VIEW_LABELS,
  sampleUsageSummary,
  resolveUsageSummary,
  drawUsage,
  openUsage,
  onUsage,
};
