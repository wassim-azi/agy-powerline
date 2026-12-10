// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { defaultConfig, canonicalThemeId, LAYOUTS } = require("./shared");
const { THEMES, normalizeGradient } = require("./themes");
const {
  VALID_WIDGET_IDS,
  RESET_FORMAT_ORDER,
  ALIGNMENT_ORDER,
  OVERFLOW_ORDER,
  QUOTA_MODE_ORDER,
  resolveBarMaxWidth,
} = require("./config");
const { COLOR_MODES } = require("./colors");
const { isMeterStyle, isVisibilityThreshold } = require("./widget-style");
const { BUDGET_WIDGETS } = require("./widgets");
const { pricingIssues } = require("./pricing");
const { CYCLE_BUCKET_ALIASES } = require("./session");
const { MIN_CONTEXT_TOKENS, MAX_CONTEXT_TOKENS, isValidTokenLimit } = require("./context-limit");

// budgetMode values the budget widgets act on; "used" is the default.
const BUDGET_MODES = ["used", "remaining"];

const KNOWN_KEYS = new Set([
  ...Object.keys(defaultConfig()),
  "$schema",
  "customTheme",
  "gradient",
  "meterStyle",
  "maxWidth",
  "pricing",
]);

// Control characters shown as \uXXXX: the text is printed, never interpreted
// by the terminal or the browser.
function visible(text) {
  return String(text).replace(
    /[\x00-\x1f\x7f-\x9f\u2028\u2029\u202A-\u202E\u2066-\u2069]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
}

// Warnings for misconfigured `overage` fields on widgets (non-budget widget,
// negative/non-number value, or set without a positive `budget`).
function overageIssues(raw) {
  if (!Array.isArray(raw?.widgets)) {
    return [];
  }
  const issues = [];
  for (const widget of raw.widgets) {
    if (!widget || typeof widget !== "object" || !VALID_WIDGET_IDS.has(widget.id)) {
      continue;
    }
    if (widget.overage === undefined) {
      continue;
    }
    const validOverage =
      typeof widget.overage === "number" && Number.isFinite(widget.overage) && widget.overage >= 0;
    const validBudget =
      typeof widget.budget === "number" && Number.isFinite(widget.budget) && widget.budget > 0;
    if (!BUDGET_WIDGETS.has(widget.id)) {
      issues.push(`overage on "${visible(widget.id)}" (only budget widgets use overage)`);
    } else if (!validOverage) {
      issues.push(
        `invalid overage ${visible(JSON.stringify(widget.overage))} on "${visible(widget.id)}"`
      );
    } else if (!validBudget) {
      issues.push(`overage on "${visible(widget.id)}" without a positive budget`);
    }
  }
  return issues;
}

// Widget option values the bar ignores (it falls back to the default), for
// doctor: a budgetMode it doesn't know, a visibility threshold outside 0–100,
// a cycle bucket it can't resolve, a compactionLimit it can't trust.
function widgetOptionIssues(raw) {
  const issues = [];
  const widgets = Array.isArray(raw?.widgets) ? raw.widgets : [];
  for (const widget of widgets) {
    if (!widget || typeof widget !== "object") {
      continue;
    }
    const where = `on "${visible(widget.id)}"`;
    const shown = (value) => visible(JSON.stringify(value));
    if (widget.budgetMode !== undefined && !BUDGET_MODES.includes(widget.budgetMode)) {
      issues.push(`unknown budgetMode ${shown(widget.budgetMode)} ${where} (used or remaining)`);
    }
    for (const key of ["showAbove", "showBelow"]) {
      if (widget[key] !== undefined && !isVisibilityThreshold(widget[key])) {
        issues.push(`invalid ${key} ${shown(widget[key])} ${where} (a number from 0 to 100)`);
      }
    }
    if (
      widget.compactionLimit !== undefined &&
      widget.compactionLimit !== null &&
      !isValidTokenLimit(widget.compactionLimit)
    ) {
      issues.push(
        `invalid compactionLimit ${shown(widget.compactionLimit)} ${where} ` +
          `(a whole number of tokens from ${MIN_CONTEXT_TOKENS} to ${MAX_CONTEXT_TOKENS})`
      );
    }
    if (widget.bucket !== undefined && !Object.hasOwn(CYCLE_BUCKET_ALIASES, widget.bucket)) {
      const ids = Object.keys(CYCLE_BUCKET_ALIASES).join(", ");
      issues.push(`unknown bucket ${shown(widget.bucket)} ${where} (${ids})`);
    }
  }
  return issues;
}

// Settings the raw config has that the bar can't use, so they don't come over
// on import or in the web configurator.
function droppedSettings(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return ["config is not an object"];
  }

  const dropped = [];
  for (const key of Object.keys(raw)) {
    if (!KNOWN_KEYS.has(key)) {
      dropped.push(`unknown setting "${visible(key)}"`);
    }
  }
  if (Array.isArray(raw.widgets)) {
    for (const widget of raw.widgets) {
      if (!widget || typeof widget !== "object" || !VALID_WIDGET_IDS.has(widget.id)) {
        dropped.push(`unknown widget ${visible(JSON.stringify(widget?.id ?? widget) ?? "")}`);
      }
    }
    dropped.push(...overageIssues(raw));
  } else if (raw.widgets !== undefined) {
    dropped.push("widgets (not a list)");
  }
  if (raw.theme !== undefined && !THEMES[canonicalThemeId(raw.theme)]) {
    dropped.push(`unknown theme ${visible(JSON.stringify(raw.theme))}`);
  }
  if (raw.layout !== undefined && !LAYOUTS[raw.layout]) {
    dropped.push(`unknown layout ${visible(JSON.stringify(raw.layout))}`);
  }
  if (raw.color !== undefined && !COLOR_MODES.includes(raw.color)) {
    dropped.push(`unknown color mode ${visible(JSON.stringify(raw.color))}`);
  }
  if (
    raw.gradient !== undefined &&
    raw.gradient !== null &&
    raw.gradient !== "off" &&
    !normalizeGradient(raw.gradient)
  ) {
    dropped.push(`invalid gradient ${visible(JSON.stringify(raw.gradient))}`);
  }
  if (raw.meterStyle !== undefined && !isMeterStyle(raw.meterStyle)) {
    dropped.push(`unknown meter style ${visible(JSON.stringify(raw.meterStyle))}`);
  }
  if (raw.resetFormat !== undefined && !RESET_FORMAT_ORDER.includes(raw.resetFormat)) {
    dropped.push(`unknown reset format ${visible(JSON.stringify(raw.resetFormat))}`);
  }
  if (raw.quotaMode !== undefined && !QUOTA_MODE_ORDER.includes(raw.quotaMode)) {
    dropped.push(`unknown quota mode ${visible(JSON.stringify(raw.quotaMode))}`);
  }
  if (raw.alignment !== undefined && !ALIGNMENT_ORDER.includes(raw.alignment)) {
    dropped.push(`unknown alignment ${visible(JSON.stringify(raw.alignment))}`);
  }
  if (raw.overflow !== undefined && !OVERFLOW_ORDER.includes(raw.overflow)) {
    dropped.push(`unknown overflow ${visible(JSON.stringify(raw.overflow))}`);
  }
  if (
    raw.maxWidth !== undefined &&
    raw.maxWidth !== null &&
    raw.maxWidth !== "full" &&
    resolveBarMaxWidth(raw.maxWidth) === null
  ) {
    dropped.push(`invalid maxWidth ${visible(JSON.stringify(raw.maxWidth))}`);
  }
  if (raw.pricing !== undefined) {
    for (const issue of pricingIssues(raw)) {
      dropped.push(visible(issue));
    }
  }
  return dropped;
}

module.exports = {
  KNOWN_KEYS,
  visible,
  overageIssues,
  pricingIssues,
  widgetOptionIssues,
  droppedSettings,
};
