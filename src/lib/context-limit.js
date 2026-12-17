// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// The context limits the context widgets measure against, worked out from the
// current payload, the widget's own settings and the static table below. No
// I/O, no state, no cache: the same inputs always give the same answer.
//
// Three limits, kept apart:
//
// - The context window, the model's hard limit. Precedence: the payload's
//   context_window_size, then CONTEXT_WINDOWS for a model named exactly, then
//   none.
// - The context budget, the size Antigravity's own used_percentage is
//   measured against when that is less than the window: agy then counts
//   against the point where it auto-compacts (Gemini 4 Neon's server default
//   on agy 1.5.30 is 512,000 of a 1,048,576 window, and
//   AGY_CLI_AUTO_COMPACT_OVERRIDE moves it). The payload names no such size,
//   but used_percentage is total_input_tokens as a share of it, so the two
//   give it back. Without one, used_percentage is a share of the window.
//   Antigravity's percentage itself is never changed here.
// - The compaction ceiling, a soft limit below that size where the user wants
//   the bar to measure instead. The only source is the widget's own
//   compactionLimit, which counts only below the budget, else the window (a
//   ceiling at or past it is no ceiling). Without one there is no estimate.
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
  // antigravity-1.5.28.json
  "gemini 4 hydrogen": 1048576,
  // antigravity-1.5.30-gemini-4-neon.json, antigravity-1.5.32.json
  "gemini 4 neon": 1048576,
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

// How far a percentage worked back from a whole-token budget may sit from the
// one agy sent. agy sends the full double it computed (5.068359375), so its
// own share comes back to within rounding; a share it didn't compute that way
// (a preview's made-up 42%, a rounded figure) lands far outside this.
const BUDGET_PCT_TOLERANCE = 1e-9;

// A budget within 1% of the window is the window: a token count rounded from
// the window's share (4% of 1,048,576 is 41,943) can give back an exact
// budget a few tokens short of it.
const BUDGET_WINDOW_SHARE = 0.99;

// { tokens, source: "payload" } or null: the size agy measured usedPct
// against, when it is less than the window. inputTokens is the payload's
// total_input_tokens and usedPct the percentage it sent (not one the bar
// worked out). The budget must be a whole number of tokens below the window
// (by more than 1%) that gives back usedPct exactly; otherwise usedPct is a
// share of the window.
function resolveContextBudget(inputTokens, usedPct, window) {
  if (!window || !Number.isSafeInteger(inputTokens) || inputTokens <= 0) {
    return null;
  }
  if (typeof usedPct !== "number" || !Number.isFinite(usedPct) || usedPct <= 0 || usedPct > 100) {
    return null;
  }
  const tokens = Math.round((inputTokens * 100) / usedPct);
  if (!isValidTokenLimit(tokens) || tokens >= window.tokens * BUDGET_WINDOW_SHARE) {
    return null;
  }
  if (Math.abs((inputTokens * 100) / tokens - usedPct) > BUDGET_PCT_TOLERANCE) {
    return null;
  }
  return { tokens, source: "payload" };
}

// { tokens, source: "config" } or null: the widget's compactionLimit when it
// is valid and below the budget, else the window (any valid value when
// neither is known).
function resolveCompactionCeiling(widget, window, budget = null) {
  const limit = widget?.compactionLimit;
  if (!isValidTokenLimit(limit)) {
    return null;
  }
  const upper = budget ?? window;
  if (upper && limit >= upper.tokens) {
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
  const budget = session?.contextBudget ?? null;
  const ceiling = resolveCompactionCeiling(widget, window, budget);
  const usedTokens = Number(session?.usedTokens);

  if (ceiling && Number.isFinite(usedTokens) && usedTokens >= 0) {
    return {
      size: ceiling.tokens,
      pct: clampPct((usedTokens * 100) / ceiling.tokens),
      officialPct,
      estimate: true,
      window,
      budget,
      ceiling,
      exceeds200k: false,
    };
  }

  return {
    // The denominator is what Antigravity's percentage is a share of, and
    // only ever comes from the payload: a window from the table bounds the
    // ceiling but is never shown as Antigravity's.
    size: budget ? budget.tokens : window?.source === "payload" ? window.tokens : 0,
    pct: officialPct,
    officialPct,
    estimate: false,
    window,
    budget,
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
  resolveContextBudget,
  resolveCompactionCeiling,
  resolveContextView,
};
