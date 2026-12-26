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
const { redact: redactText } = require("./log");

// budgetMode values the budget widgets act on; "used" is the default.
const BUDGET_MODES = ["used", "remaining"];
const FORECAST_MODES = [true, false, "countdown", "time", "rate"];

// Only short identifier-like strings and rgb(...) colors that contain no URLs,
// paths, or secret-like prefixes are echoed in safe structured diagnostics.
const SAFE_IDENTIFIER = /^[A-Za-z0-9_#-]{1,48}$/;
const SAFE_SETTING_KEY = /^\$?[A-Za-z0-9_-]{1,48}$/;
const SAFE_RGB_COLOR = /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/;
const SAFE_PRICING_KEY = /^[A-Za-z0-9_.-]{1,48}$/;
const SECRET_PREFIX_PATTERN =
  /(?:^|[_-])(?:sk|pk|rk|gh[pousr]|glpat|xox[baprs]|aiza|akia|token|secret|password|passwd|bearer|auth|canary)(?:[_-]|$)/i;

// Every theme slot name, so a color option naming one counts as valid
// whatever the theme.
const SLOT_NAMES = Object.fromEntries(COLOR_KEYS.map((key) => [key, [0, 0, 0]]));

// Below this an alert's text is hard to read on its pill. 3:1 is the WCAG
// minimum for bold text, which pill text is unless a widget turns bold off.
const MIN_ALERT_CONTRAST = 3;

const hex = (color) => `#${color.map((part) => part.toString(16).padStart(2, "0")).join("")}`;

const CAUTION_COLOR_KEYS = new Set(["warnColor", "warnTextColor"]);

function alertsWidget(id) {
  return QUOTA_WIDGETS.has(id) || CONTEXT_WIDGETS.has(id) || RESET_WIDGETS.has(id);
}

function supportsAlertLevel(id, level) {
  return alertsWidget(id) || (level === "warn" && id === "cacheHit");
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
    if (!widget || typeof widget !== "object") {
      continue;
    }
    const own = (key) => resolveColor(widget[key], colors);
    for (const [level, name, slot] of [
      ["warn", "caution", "caution"],
      ["crit", "danger", "warn"],
    ]) {
      if (!supportsAlertLevel(widget.id, level)) {
        continue;
      }
      const alert = own(`${level}Color`);
      const alertText = own(`${level}TextColor`);
      let text;
      let back;
      if (foreground) {
        if (!alert) {
          continue;
        }
        text = alert;
        back = own("color") || own("textColor") || colors.text;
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

function isSafeString(value, pattern) {
  return (
    typeof value === "string" &&
    pattern.test(value) &&
    !SECRET_PREFIX_PATTERN.test(value) &&
    redactText(value) === value
  );
}

function safeShownValue(value) {
  if (value === undefined) {
    return "undefined";
  }
  if (value === null) {
    return "null";
  }
  if (typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "(number)";
  }
  if (Array.isArray(value)) {
    return "(array)";
  }
  if (typeof value === "object") {
    return "(object)";
  }
  if (typeof value === "string") {
    if (isSafeString(value, SAFE_IDENTIFIER) || SAFE_RGB_COLOR.test(value)) {
      return visible(JSON.stringify(value));
    }
    return "(invalid string)";
  }
  return `(${typeof value})`;
}

function shownValue(value, safe) {
  return safe ? safeShownValue(value) : visible(JSON.stringify(value));
}

function safePricingIssues(raw) {
  return pricingIssues(raw).map((issue) => {
    const redacted = issue.replace(/^pricing\["([^"]*)"\]/, (_m, key) =>
      isSafeString(key, SAFE_PRICING_KEY) ? `pricing["${visible(key)}"]` : 'pricing["[redacted]"]'
    );
    return redactText(redacted);
  });
}

// Warnings for misconfigured `overage` fields on widgets (non-budget widget,
// negative/non-number value, or set without a positive `budget`).
function overageIssues(raw, options = {}) {
  if (!Array.isArray(raw?.widgets)) {
    return [];
  }
  const safe = options.safe === true;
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
      issues.push(`invalid overage ${shownValue(widget.overage, safe)} on "${visible(widget.id)}"`);
    } else if (!validBudget) {
      issues.push(`overage on "${visible(widget.id)}" without a positive budget`);
    }
  }
  return issues;
}

// Widget option values the bar ignores (it falls back to the default), for
// doctor: a budgetMode it doesn't know, a visibility threshold outside 0–100,
// a cycle bucket it can't resolve, a compactionLimit it can't trust.
function widgetOptionIssues(raw, options = {}) {
  const safe = options.safe === true;
  const issues = [];
  const widgets = Array.isArray(raw?.widgets) ? raw.widgets : [];
  for (let i = 0; i < widgets.length; i += 1) {
    const widget = widgets[i];
    if (!widget || typeof widget !== "object") {
      continue;
    }
    const where =
      !safe || VALID_WIDGET_IDS.has(widget.id) ? `on "${visible(widget.id)}"` : `at index ${i}`;
    const shown = (value) => shownValue(value, safe);
    if (widget.budgetMode !== undefined && !BUDGET_MODES.includes(widget.budgetMode)) {
      issues.push(`unknown budgetMode ${shown(widget.budgetMode)} ${where} (used or remaining)`);
    }
    if (widget.forecast !== undefined && !FORECAST_MODES.includes(widget.forecast)) {
      issues.push(
        `unknown forecast ${shown(widget.forecast)} ${where} (true, false, countdown, time or rate)`
      );
    }
    if (widget.fixedWidth !== undefined && typeof widget.fixedWidth !== "boolean") {
      issues.push(`invalid fixedWidth ${shown(widget.fixedWidth)} ${where} (true or false)`);
    }
    if (widget.coldWarn !== undefined && typeof widget.coldWarn !== "boolean") {
      issues.push(`invalid coldWarn ${shown(widget.coldWarn)} ${where} (true or false)`);
    }
    if (widget.coldBelow !== undefined && !isVisibilityThreshold(widget.coldBelow)) {
      issues.push(`invalid coldBelow ${shown(widget.coldBelow)} ${where} (a number from 0 to 100)`);
    }
    if (
      widget.coldMinTokens !== undefined &&
      !(Number.isInteger(widget.coldMinTokens) && widget.coldMinTokens >= 0)
    ) {
      issues.push(
        `invalid coldMinTokens ${shown(widget.coldMinTokens)} ${where} (a whole number of tokens, 0 or more)`
      );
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
      const level = CAUTION_COLOR_KEYS.has(key) ? "warn" : "crit";
      if (widget[key] !== undefined && !supportsAlertLevel(widget.id, level)) {
        const reason =
          level === "warn"
            ? "only quota, context, reset and cacheHit widgets alert"
            : "only quota, context and reset widgets have a danger alert";
        issues.push(`${key} ${where} (${reason})`);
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
function droppedSettings(raw, options = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return ["config is not an object"];
  }

  const safe = options.safe === true;
  const shown = (value) => shownValue(value, safe);
  const dropped = [];
  for (const key of Object.keys(raw)) {
    if (!KNOWN_KEYS.has(key)) {
      if (safe && !isSafeString(key, SAFE_SETTING_KEY)) {
        dropped.push("unknown setting (redacted key)");
      } else {
        dropped.push(`unknown setting "${visible(key)}"`);
      }
    }
  }
  if (Array.isArray(raw.widgets)) {
    for (let i = 0; i < raw.widgets.length; i += 1) {
      const widget = raw.widgets[i];
      if (!widget || typeof widget !== "object" || !VALID_WIDGET_IDS.has(widget.id)) {
        if (typeof widget?.id === "string" && widget.id.length > 0) {
          if (safe) {
            dropped.push(
              isSafeString(widget.id, SAFE_IDENTIFIER)
                ? `unknown widget "${visible(widget.id)}" at index ${i}`
                : `unknown widget at index ${i}`
            );
          } else {
            dropped.push(`unknown widget ${visible(JSON.stringify(widget.id))}`);
          }
        } else {
          // Never serialize the full unknown widget object (which may carry `cmd`).
          dropped.push(`unknown widget at index ${i}`);
        }
      }
    }
    dropped.push(...overageIssues(raw, { safe }));
  } else if (raw.widgets !== undefined) {
    dropped.push("widgets (not a list)");
  }
  if (raw.theme !== undefined && !THEMES[canonicalThemeId(raw.theme)]) {
    dropped.push(`unknown theme ${shown(raw.theme)}`);
  }
  if (raw.layout !== undefined && !LAYOUTS[raw.layout]) {
    dropped.push(`unknown layout ${shown(raw.layout)}`);
  }
  if (raw.color !== undefined && !COLOR_MODES.includes(raw.color)) {
    dropped.push(`unknown color mode ${shown(raw.color)}`);
  }
  if (
    raw.gradient !== undefined &&
    raw.gradient !== null &&
    raw.gradient !== "off" &&
    !normalizeGradient(raw.gradient)
  ) {
    dropped.push(`invalid gradient ${shown(raw.gradient)}`);
  }
  if (raw.meterStyle !== undefined && !isMeterStyle(raw.meterStyle)) {
    dropped.push(`unknown meter style ${shown(raw.meterStyle)}`);
  }
  if (raw.resetFormat !== undefined && !RESET_FORMAT_ORDER.includes(raw.resetFormat)) {
    dropped.push(`unknown reset format ${shown(raw.resetFormat)}`);
  }
  if (
    raw.alerts !== undefined &&
    (!raw.alerts ||
      typeof raw.alerts !== "object" ||
      Array.isArray(raw.alerts) ||
      (raw.alerts.style !== undefined && !ALERT_STYLES.includes(raw.alerts.style)))
  ) {
    const alertVal =
      raw.alerts && typeof raw.alerts === "object" && !Array.isArray(raw.alerts)
        ? raw.alerts.style
        : raw.alerts;
    dropped.push(`unknown alert style ${shown(alertVal)} (background or foreground)`);
  }
  if (raw.quotaMode !== undefined && !QUOTA_MODE_ORDER.includes(raw.quotaMode)) {
    dropped.push(`unknown quota mode ${shown(raw.quotaMode)}`);
  }
  if (raw.alignment !== undefined && !ALIGNMENT_ORDER.includes(raw.alignment)) {
    dropped.push(`unknown alignment ${shown(raw.alignment)}`);
  }
  if (raw.overflow !== undefined && !OVERFLOW_ORDER.includes(raw.overflow)) {
    dropped.push(`unknown overflow ${shown(raw.overflow)}`);
  }
  if (
    raw.maxWidth !== undefined &&
    raw.maxWidth !== null &&
    raw.maxWidth !== "full" &&
    resolveBarMaxWidth(raw.maxWidth) === null
  ) {
    dropped.push(`invalid maxWidth ${shown(raw.maxWidth)}`);
  }
  if (raw.pricing !== undefined) {
    const list = safe ? safePricingIssues(raw) : pricingIssues(raw);
    for (const issue of list) {
      dropped.push(visible(issue));
    }
  }
  return dropped;
}

module.exports = {
  KNOWN_KEYS,
  SAFE_IDENTIFIER,
  SAFE_RGB_COLOR,
  isSafeString,
  visible,
  overageIssues,
  pricingIssues,
  safePricingIssues,
  widgetOptionIssues,
  droppedSettings,
};
