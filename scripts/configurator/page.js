// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Pure page logic for the web configurator: URL hash encode/decode, share links,
// pasted config loading, sample payloads, preview rendering and widget manipulations.
// Callable in Node (for unit tests) and in the browser.

let Agy;
if (typeof require !== "undefined") {
  try {
    Agy = {
      ...require("../../src/lib/shared"),
      ...require("../../src/lib/themes"),
      ...require("../../src/lib/powerline"),
      ...require("../../src/lib/catalog"),
      ...require("../../src/lib/widget-style"),
      ...require("../../src/lib/colors"),
      ...require("../../src/lib/widget-options"),
      ...require("../../src/lib/config-check"),
      ...require("../../src/lib/share-link"),
      ...require("../../src/lib/i18n"),
      ...require("../site/ansi"),
    };
  } catch {
    // Browser environment
  }
}

function getAgy() {
  if (typeof globalThis !== "undefined" && globalThis.AgyConfigurator) {
    return globalThis.AgyConfigurator;
  }
  return Agy;
}

// The bar the configurator opens with when its link carries no config: three
// rows with the context and cache hit, costs and session time, and both quota
// windows for Gemini and the third-party models, so a first visit shows what a
// full bar looks like. A shared link always shows its own bar instead, and
// "Reset defaults" goes back to what `npx agy-powerline` installs
// (defaultConfig()).
const STARTING_CONFIG = {
  theme: "dark-neon",
  gradient: "ocean",
  layout: "classic",
  alignment: "spread",
  rowGap: true,
  meterStyle: "ramp",
  zeroFiveHourWhenWeeklyEmpty: true,
  widgets: [
    { id: "model" },
    { id: "separator" },
    { id: "context" },
    { id: "cacheHit" },
    { id: "separator" },
    { id: "git" },
    { id: "lineBreak" },
    { id: "fiveHourBar" },
    { id: "fiveHourReset" },
    { id: "separator" },
    { id: "cost" },
    { id: "costToday" },
    { id: "sessionTime" },
    { id: "separator" },
    { id: "thirdPartyFiveHour", showDisabled: true },
    { id: "lineBreak" },
    { id: "weeklyBar" },
    { id: "weeklyReset" },
    { id: "separator" },
    { id: "ram" },
    { id: "version" },
    { id: "separator" },
    { id: "thirdPartyWeekly" },
  ],
};

function startingConfig() {
  return getAgy().mergeConfig(JSON.parse(JSON.stringify(STARTING_CONFIG)));
}

function encodeConfig(config) {
  return getAgy().encodeConfig(config);
}

function decodeConfig(hashOrString) {
  return getAgy().decodeConfig(hashOrString);
}

function buildShareUrl(config, baseUrl = "") {
  return getAgy().buildShareUrl(config, baseUrl);
}

function loadPastedConfig(text, currentConfig) {
  const agy = getAgy();
  if (typeof text !== "string" || !text.trim()) {
    return {
      ok: false,
      error: "Empty config text",
      config: currentConfig,
      dropped: [],
    };
  }

  let raw;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (err) {
    const at = String(err.message).match(/position \d+|line \d+ column \d+/)?.[0];
    return {
      ok: false,
      error: `Not valid JSON${at ? ` (${at})` : ""}`,
      config: currentConfig,
      dropped: [],
    };
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      ok: false,
      error: "Top-level value is not an object",
      config: currentConfig,
      dropped: [],
    };
  }

  const dropped = agy.droppedSettings(raw);
  const merged = agy.mergeConfig(raw);
  return {
    ok: true,
    config: merged,
    dropped,
  };
}

const FAKE_DIR = "/home/you/projects/agy-powerline";

function withQuota(data, fiveHour, weekly, contextUsed) {
  return {
    ...data,
    quota: {
      ...data.quota,
      "gemini-5h": { ...data.quota["gemini-5h"], remaining_fraction: fiveHour },
      "gemini-weekly": { ...data.quota["gemini-weekly"], remaining_fraction: weekly },
    },
    context_window: {
      ...data.context_window,
      // agy's percentage is total_input_tokens as a share of the window: keep
      // the two in step, or the bar reads a smaller context budget.
      total_input_tokens: Math.round((data.context_window.context_window_size * contextUsed) / 100),
      used_percentage: contextUsed,
      remaining_percentage: 100 - contextUsed,
    },
  };
}

function createSampleData(kind = "normal") {
  const agy = getAgy();
  const sample = {
    ...agy.sampleData(),
    cwd: FAKE_DIR,
    workspace: { current_dir: FAKE_DIR, project_dir: FAKE_DIR },
  };

  if (kind === "caution") {
    return withQuota(sample, 0.22, 0.25, 75);
  }
  if (kind === "danger") {
    return withQuota(sample, 0.05, 0.08, 95);
  }
  return sample;
}

function renderPreview(config, options = {}) {
  const agy = getAgy();
  const sampleKind = options.sampleKind || "normal";
  const terminalWidth = Number(options.terminalWidth) || 96;
  const colorDepth = options.colorDepth || config.color || "truecolor";

  const data = createSampleData(sampleKind);
  data.terminal_width = terminalWidth;

  const text = agy.renderStatusline(data, config, { color: colorDepth });
  const html = agy.ansiToHtml(text);
  return { text, html };
}

function addWidget(widgets, id, afterIndex = -1) {
  const list = [...widgets];
  let widget = { id };
  if (id === "customText") {
    widget = { id, text: "Custom" };
  } else if (id === "env") {
    widget = { id, var: "NODE_ENV" };
  } else if (id === "exec") {
    widget = { id, cmd: "git stash list | wc -l" };
  }

  if (afterIndex < 0 || afterIndex >= list.length) {
    list.push(widget);
  } else {
    list.splice(afterIndex + 1, 0, widget);
  }
  return list;
}

function removeWidget(widgets, index) {
  if (index < 0 || index >= widgets.length) {
    return [...widgets];
  }
  const list = [...widgets];
  list.splice(index, 1);
  return list;
}

function moveWidget(widgets, fromIndex, toIndex) {
  if (
    fromIndex < 0 ||
    fromIndex >= widgets.length ||
    toIndex < 0 ||
    toIndex >= widgets.length ||
    fromIndex === toIndex
  ) {
    return [...widgets];
  }
  const list = [...widgets];
  const [item] = list.splice(fromIndex, 1);
  list.splice(toIndex, 0, item);
  return list;
}

function updateWidget(widgets, index, updates) {
  if (index < 0 || index >= widgets.length) {
    return [...widgets];
  }
  const list = [...widgets];
  const current = { ...list[index] };
  for (const [key, val] of Object.entries(updates)) {
    if (val === undefined) {
      delete current[key];
    } else {
      current[key] = val;
    }
  }
  list[index] = current;
  return list;
}

function widgetRows(widgets) {
  const rows = [[]];
  for (let i = 0; i < widgets.length; i++) {
    const w = widgets[i];
    if (w.id === "lineBreak") {
      rows.push([]);
    } else {
      rows[rows.length - 1].push({ ...w, index: i });
    }
  }
  return rows;
}

function hasExecWidgets(widgets) {
  return Array.isArray(widgets) && widgets.some((w) => w && w.id === "exec");
}

const THRESHOLD_PRESETS = {
  default: { quotaWarn: 30, quotaCrit: 10, contextWarn: 70, contextCrit: 90 },
  early: { quotaWarn: 40, quotaCrit: 20, contextWarn: 60, contextCrit: 80 },
  relaxed: { quotaWarn: 20, quotaCrit: 5, contextWarn: 80, contextCrit: 95 },
};

function detectThresholdPreset(thresholds = {}) {
  const agy = getAgy();
  const base = (agy && agy.DEFAULT_THRESHOLDS) || THRESHOLD_PRESETS.default;
  const qw = thresholds.quotaWarn ?? base.quotaWarn;
  const qc = thresholds.quotaCrit ?? base.quotaCrit;
  const cw = thresholds.contextWarn ?? base.contextWarn;
  const cc = thresholds.contextCrit ?? base.contextCrit;
  for (const [id, preset] of Object.entries(THRESHOLD_PRESETS)) {
    if (
      preset.quotaWarn === qw &&
      preset.quotaCrit === qc &&
      preset.contextWarn === cw &&
      preset.contextCrit === cc
    ) {
      return id;
    }
  }
  return "custom";
}

function applyThresholdPreset(config, id) {
  const preset = THRESHOLD_PRESETS[id];
  if (!preset) return config;
  const agy = getAgy();
  const base = (agy && agy.DEFAULT_THRESHOLDS) || THRESHOLD_PRESETS.default;
  return {
    ...config,
    thresholds: {
      blink: base.blink ?? false,
      ...(config.thresholds || {}),
      ...preset,
    },
  };
}

function normalizeBlink(value) {
  if (value === true || value === "true") return true;
  if (value === "warn") return "warn";
  return false;
}

function getClockHour12Mode(config) {
  const hour12 = config?.clock?.hour12;
  if (hour12 === true) return "12h";
  if (hour12 === false) return "24h";
  return "auto";
}

function setClockHour12(config, mode) {
  const nextClock = { ...(config.clock || {}) };
  if (mode === "12h") nextClock.hour12 = true;
  else if (mode === "24h") nextClock.hour12 = false;
  else delete nextClock.hour12;
  return { ...config, clock: nextClock };
}

function setMaxWidth(config, value) {
  const next = { ...config };
  if (value === null || value === undefined || value === "" || value === "full") {
    delete next.maxWidth;
    return next;
  }
  const n = Number(value);
  if (Number.isInteger(n) && n >= 1) {
    next.maxWidth = Math.min(n, 1000);
  } else {
    delete next.maxWidth;
  }
  return next;
}

const pageApi = {
  startingConfig,
  encodeConfig,
  decodeConfig,
  buildShareUrl,
  loadPastedConfig,
  withQuota,
  createSampleData,
  renderPreview,
  addWidget,
  removeWidget,
  moveWidget,
  updateWidget,
  widgetRows,
  hasExecWidgets,
  THRESHOLD_PRESETS,
  detectThresholdPreset,
  applyThresholdPreset,
  normalizeBlink,
  getClockHour12Mode,
  setClockHour12,
  setMaxWidth,
  get MAX_SHARE_URL_LENGTH() {
    return getAgy().MAX_SHARE_URL_LENGTH;
  },
};

if (typeof globalThis !== "undefined") {
  globalThis.AgyPageLogic = pageApi;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = pageApi;
}
