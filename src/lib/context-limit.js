// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// The context limits the context widgets measure against, worked out from the
// current payload, the widget's own settings, agy's auto-compact override and
// the static table below. No I/O, no state, no cache: the same inputs always
// give the same answer.
//
// Three limits, kept apart:
//
// - The context window, the model's hard limit. Precedence: the payload's
//   context_window_size, then CONTEXT_WINDOWS for a model named exactly, then
//   none.
// - The context budget, the size used_percentage is actually measured against
//   when agy auto-compacts before the window: the widget's own contextBudget,
//   else agy's documented AGY_CLI_AUTO_COMPACT_OVERRIDE (a whole token count,
//   a K/M suffixed one, or a percentage of the window). With a budget, used
//   tokens are read back from used_percentage as a share of the budget.
// - The compaction ceiling, a soft limit below the budget (or the window when
//   there is no budget) where auto-compaction starts. agy 1.5.28 sends no
//   compaction threshold and doesn't publish them, so agy-powerline ships
//   none: the only source is the widget's own compactionLimit, which counts
//   only below that upper bound (a ceiling at or past it is no ceiling).
//   Without one there is no estimate.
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

// The suffixes agy documents for AGY_CLI_AUTO_COMPACT_OVERRIDE, in decimal
// multipliers: "800K" is 800000 tokens, not 819200.
const OVERRIDE_SUFFIXES = { k: 1_000, m: 1_000_000 };

// agy's AGY_CLI_AUTO_COMPACT_OVERRIDE as a token budget: a whole token count
// ("800000"), a decimal with a K or M suffix ("800K", "512.0k", "1M"), or a
// percentage of the known window ("80%"). { tokens, source: "env" } or null:
// a non-string, malformed, zero, negative, non-finite or out-of-range value,
// or one past the window when the window is known, is no budget.
function parseAutoCompactOverride(value, window) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  let tokens = NaN;
  if (/^[0-9]+$/.test(value)) {
    tokens = Number(value);
  } else {
    const suffixed = /^([0-9]+(?:\.[0-9]+)?)([kKmM])$/.exec(value);
    const relative = /^([0-9]+(?:\.[0-9]+)?)%$/.exec(value);
    if (suffixed) {
      tokens = Math.round(Number(suffixed[1]) * OVERRIDE_SUFFIXES[suffixed[2].toLowerCase()]);
    } else if (relative) {
      const pct = Number(relative[1]);
      const size = Number(window?.tokens);
      // A share needs a window to be a share of.
      if (!(Number.isFinite(size) && size > 0 && pct > 0 && pct <= 100)) {
        return null;
      }
      tokens = Math.round((size * pct) / 100);
    }
  }

  if (!isValidTokenLimit(tokens) || (window && tokens > window.tokens)) {
    return null;
  }
  return { tokens, source: "env" };
}

// The budget used_percentage is measured against: { tokens, source: "config" }
// for the widget's own contextBudget, else the session's budget (agy's
// AGY_CLI_AUTO_COMPACT_OVERRIDE, source "env"), else null. A budget past the
// window is no budget: agy's percentage would then be a share of more tokens
// than the model can hold.
function resolveContextBudget(widget, window, sessionBudget = null) {
  const limit = widget?.contextBudget;
  if (isValidTokenLimit(limit) && (!window || limit <= window.tokens)) {
    return { tokens: limit, source: "config" };
  }
  const sessionTokens = sessionBudget?.tokens;
  if (isValidTokenLimit(sessionTokens) && (!window || sessionTokens <= window.tokens)) {
    return sessionBudget;
  }
  return null;
}

// { tokens, source: "config" } or null: the widget's compactionLimit when it
// is valid and below the upper bound, the budget when there is one (else the
// window); any valid value when neither is known.
function resolveCompactionCeiling(widget, window, budget = null) {
  const limit = widget?.compactionLimit;
  if (!isValidTokenLimit(limit)) {
    return null;
  }
  const upper = budget ? budget.tokens : window?.tokens;
  if (upper && limit >= upper) {
    return null;
  }
  return { tokens: limit, source: "config" };
}

// What a context widget shows. pct and size are what the widget displays;
// officialPct is always Antigravity's own percentage. With a compaction
// ceiling, pct is the estimate against it (estimate: true) and the fixed
// exceeds_200k_tokens danger flag gives way to the widget's thresholds.
function resolveContextView(widget, session) {
  const window = session?.contextWindow ?? null;
  const budget = resolveContextBudget(widget, window, session?.contextBudget ?? null);
  const effectiveSize = budget ? budget.tokens : window?.source === "payload" ? window.tokens : 0;
  // Without a percentage from the payload, the tokens current_usage lists are
  // the used count itself: inverting the bar's own fallback share against a
  // budget would count those tokens twice.
  const official = session?.hasOfficialContextPct !== false;
  const sessionTokens = Number(session?.usedTokens);
  const countedTokens = Number(session?.currentContextTokens);
  const fallbackTokens =
    Number.isFinite(countedTokens) && countedTokens >= 0
      ? countedTokens
      : Number.isFinite(sessionTokens) && sessionTokens >= 0
        ? sessionTokens
        : 0;
  const officialPct = official
    ? clampPct(session?.contextPct)
    : effectiveSize > 0
      ? clampPct((fallbackTokens * 100) / effectiveSize)
      : 0;
  // With a budget, used_percentage is a share of it, not of the window: the
  // tokens are that same share of the budget.
  const usedTokens = official
    ? budget
      ? Math.round((officialPct * budget.tokens) / 100)
      : Number.isFinite(sessionTokens) && sessionTokens >= 0
        ? sessionTokens
        : 0
    : fallbackTokens;
  const ceiling = resolveCompactionCeiling(widget, window, budget);

  if (ceiling && usedTokens >= 0) {
    return {
      usedTokens,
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
    // The denominator is the budget agy measures against when there is one;
    // otherwise only ever the payload's window: a window from the table bounds
    // the ceiling but is never shown as Antigravity's.
    usedTokens,
    size: effectiveSize,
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
  parseAutoCompactOverride,
  resolveContextWindow,
  resolveContextBudget,
  resolveCompactionCeiling,
  resolveContextView,
};
