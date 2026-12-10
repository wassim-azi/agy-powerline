// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { defaultConfig, canonicalThemeId, LAYOUTS } = require("./shared");
const { THEMES, COLOR_KEYS, normalizeGradient, themeColors } = require("./themes");
const {
  VALID_WIDGET_IDS,
  RESET_FORMAT_ORDER,
  ALIGNMENT_ORDER,
  OVERFLOW_ORDER,
  QUOTA_MODE_ORDER,
  resolveBarMaxWidth,
} = require("./config");
const { COLOR_MODES, contrastRatio } = require("./colors");
const {
  ALERT_COLOR_KEYS,
  ALERT_STYLES,
  isMeterStyle,
  isVisibilityThreshold,
  resolveColor,
} = require("./widget-style");
const { BUDGET_WIDGETS, QUOTA_WIDGETS, CONTEXT_WIDGETS, RESET_WIDGETS } = require("./widgets");
const { pricingIssues } = require("./pricing");
const { CYCLE_BUCKET_ALIASES } = require("./session");
const { MIN_CONTEXT_TOKENS, MAX_CONTEXT_TOKENS, isValidTokenLimit } = require("./context-limit");

// budgetMode values the budget widgets act on; "used" is the default.
const BUDGET_MODES = ["used", "remaining"];

// Every theme slot name, so a color option naming one counts as valid
// whatever the theme.
const SLOT_NAMES = Object.fromEntries(COLOR_KEYS.map((key) => [key, [0, 0, 0]]));

// The theme slot each alerting widget's pill normally takes in Pills.
const ALERT_BASE_SLOTS = {
  quota: "fiveHour",
  fiveHourBar: "fiveHour",
  fiveHourPct: "fiveHour",
  fiveHourReset: "fiveHour",
  weeklyBar: "weekly",
  weeklyPct: "weekly",
  weeklyReset: "weekly",
  thirdPartyFiveHour: "thirdParty",
  thirdPartyWeekly: "thirdParty",
  context: "context",
  contextPct: "context",
  contextTokens: "context",
};

// Below this an alert's text is hard to read on its pill. 3:1 is the WCAG
// minimum for bold text, which pill text is unless a widget turns bold off.
const MIN_ALERT_CONTRAST = 3;

const hex = (color) => `#${color.map((part) => part.toString(16).padStart(2, "0")).join("")}`;

function alertsWidget(id) {
  return QUOTA_WIDGETS.has(id) || CONTEXT_WIDGETS.has(id) || RESET_WIDGETS.has(id);
}

// Caution and danger color pairs a widget set itself that are hard to read in
// Pills. Theme colors aren't checked here (themes.test.js covers those), and
// in "foreground" style a theme alert color is made readable on the bar.
function alertContrastIssues(raw) {
  const layout = raw?.layout ?? "pills";
  if (layout !== "pills" || !Array.isArray(raw?.widgets)) {
    return [];
  }
  let colors;
  try {
    colors = themeColors(raw.theme ?? defaultConfig().theme, raw.customTheme);
  } catch {
    return [];
  }
  const foreground = raw.alerts?.style === "foreground";
  const issues = [];
  for (const widget of raw.widgets) {
    if (!widget || typeof widget !== "object" || !Object.hasOwn(ALERT_BASE_SLOTS, widget.id)) {
      continue;
    }
    const own = (key) => resolveColor(widget[key], colors);
    for (const [level, name, slot] of [
      ["warn", "caution", "caution"],
      ["crit", "danger", "warn"],
    ]) {
      const alert = own(`${level}Color`);
      const alertText = own(`${level}TextColor`);
      let text;
      let back;
      if (foreground) {
        if (!alert) {
          continue;
        }
        text = alert;
        back = own("color") || colors[ALERT_BASE_SLOTS[widget.id]];
      } else {
        if (!alert && !alertText) {
          continue;
        }
        text = alertText || own("textColor") || colors.text;
        back = alert || colors[slot];
      }
      if (!Array.isArray(text) || !Array.isArray(back)) {
        continue;
      }
      const ratio = contrastRatio(text, back);
      if (ratio < MIN_ALERT_CONTRAST) {
        issues.push(
          `hard-to-read ${name} colors on "${visible(widget.id)}": ${hex(text)} on ${hex(back)} ` +
            `(contrast ${ratio.toFixed(1)}:1, aim for ${MIN_ALERT_CONTRAST}:1 or more)`
        );
      }
    }
  }
  return issues;
}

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
    for (const key of ["color", "textColor", ...ALERT_COLOR_KEYS]) {
      if (widget[key] !== undefined && !resolveColor(widget[key], SLOT_NAMES)) {
        issues.push(
          `invalid ${key} ${shown(widget[key])} ${where} (a theme color, a basic name, #rrggbb or rgb(r, g, b))`
        );
      }
    }
    for (const key of ALERT_COLOR_KEYS) {
      if (widget[key] !== undefined && !alertsWidget(widget.id)) {
        issues.push(`${key} ${where} (only quota, context and reset widgets alert)`);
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
  return [...issues, ...alertContrastIssues(raw)];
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
  if (
    raw.alerts !== undefined &&
    (!raw.alerts ||
      typeof raw.alerts !== "object" ||
      (raw.alerts.style !== undefined && !ALERT_STYLES.includes(raw.alerts.style)))
  ) {
    dropped.push(
      `unknown alert style ${visible(JSON.stringify(raw.alerts?.style ?? raw.alerts))} (background or foreground)`
    );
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
