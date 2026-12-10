// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// The context limits the context widgets measure against, worked out from the
// current payload, the widget's own settings and the static table below. No
// I/O, no state, no cache: the same inputs always give the same answer.
//
// Two limits, kept apart:
//
// - The context window, the model's hard limit. Antigravity's own
//   used_percentage is measured against it and is never changed here.
//   Precedence: the payload's context_window_size, then CONTEXT_WINDOWS for a
//   model named exactly, then none.
// - The compaction ceiling, a soft limit below the window where auto-compaction
//   starts. agy 1.5.26 sends no compaction threshold and doesn't publish them,
//   so agy-powerline ships none: the only source is the widget's own
//   compactionLimit, which counts only below the window (a ceiling at or past
//   the window is no ceiling). Without one there is no estimate.
//
// A percentage measured against the compaction ceiling is an estimate, marked
// `estimate: true` so the bar can show it apart from Antigravity's own figure.

const { modelNameKeys } = require("./quota-family");

// No model has a context window this small, nor compacts this early: smaller
// values are broken. Nor does any come near 100M tokens.
const MIN_CONTEXT_TOKENS = 1024;
const MAX_CONTEXT_TOKENS = 100_000_000;

// Context windows confirmed by an agy payload capture in tests/fixtures/,
// keyed by the lowercased model name without its effort level. Used only when
// the payload's own context_window_size is missing or unusable. Add a model
// here only with a capture that shows its window.
const CONTEXT_WINDOWS = {
  // antigravity-1.3.0.json
  "gemini 3.8 flash": 1048576,
  // antigravity-1.5.16.json
  "gemini 4 argon": 1048576,
  // antigravity-1.5.20.json
  "claude sonnet 5.5": 1000000,
};

// A token limit the bar can trust: a whole number of tokens in range.
function isValidTokenLimit(value) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_CONTEXT_TOKENS &&
    value <= MAX_CONTEXT_TOKENS
  );
}

function clampPct(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : 0;
}

// The window of a model named exactly in CONTEXT_WINDOWS. Every name the
// payload gives (model.id and model.display_name) must be in the table and
// agree: one unknown or conflicting name and the model isn't identified.
function catalogWindow(model) {
  const names = modelNameKeys(model);
  if (!names.length || !names.every((name) => Object.hasOwn(CONTEXT_WINDOWS, name))) {
    return null;
  }
  const sizes = new Set(names.map((name) => CONTEXT_WINDOWS[name]));
  return sizes.size === 1 ? [...sizes][0] : null;
}

// { tokens, source: "payload" | "catalog" } or null when unknown.
function resolveContextWindow(payloadSize, model) {
  if (isValidTokenLimit(payloadSize)) {
    return { tokens: payloadSize, source: "payload" };
  }
  const tokens = catalogWindow(model);
  return tokens ? { tokens, source: "catalog" } : null;
}

// { tokens, source: "config" } or null: the widget's compactionLimit when it
// is valid and below the window (any valid value when the window is unknown).
function resolveCompactionCeiling(widget, window) {
  const limit = widget?.compactionLimit;
  if (!isValidTokenLimit(limit)) {
    return null;
  }
  if (window && limit >= window.tokens) {
    return null;
  }
  return { tokens: limit, source: "config" };
}

// What a context widget shows. pct and size are what the widget displays;
// officialPct is always Antigravity's own percentage. With a compaction
// ceiling, pct is the estimate against it (estimate: true) and the fixed
// exceeds_200k_tokens danger flag gives way to the widget's thresholds.
function resolveContextView(widget, session) {
  const officialPct = clampPct(session?.contextPct);
  const window = session?.contextWindow ?? null;
  const ceiling = resolveCompactionCeiling(widget, window);
  const usedTokens = Number(session?.usedTokens);

  if (ceiling && Number.isFinite(usedTokens) && usedTokens >= 0) {
    return {
      size: ceiling.tokens,
      pct: clampPct((usedTokens * 100) / ceiling.tokens),
      officialPct,
      estimate: true,
      window,
      ceiling,
      exceeds200k: false,
    };
  }

  return {
    // The denominator only ever comes from the payload: a window from the
    // table bounds the ceiling but is never shown as Antigravity's.
    size: window?.source === "payload" ? window.tokens : 0,
    pct: officialPct,
    officialPct,
    estimate: false,
    window,
    ceiling: null,
    exceeds200k: Boolean(session?.exceeds200k),
  };
}

module.exports = {
  MIN_CONTEXT_TOKENS,
  MAX_CONTEXT_TOKENS,
  CONTEXT_WINDOWS,
  isValidTokenLimit,
  resolveContextWindow,
  resolveCompactionCeiling,
  resolveContextView,
};
