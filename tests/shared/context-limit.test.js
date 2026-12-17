// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const path = require("path");
const { record, stripAnsi, ROOT } = require("../helpers");
const {
  CONTEXT_WINDOWS,
  MIN_CONTEXT_TOKENS,
  MAX_CONTEXT_TOKENS,
  isValidTokenLimit,
  resolveContextWindow,
  resolveContextBudget,
  resolveCompactionCeiling,
  resolveContextView,
} = require("../../src/lib/context-limit");
const { extractSession } = require("../../src/lib/session");
const { renderStatusline, defaultConfig } = require("../../src/lib/shared");
const { LAYOUT_ORDER } = require("../../src/lib/config");
const { widgetOptionIssues } = require("../../src/lib/config-check");
const { RUNTIME_FILES } = require("../../src/lib/paths");

const SONNET = { id: "Claude Sonnet 5.5 (Low)", display_name: "Claude Sonnet 5.5 (Low)" };

function fixture(name) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", name), "utf8"));
}

// A payload at `used` tokens of a 1,048,576-token window, unless the window
// size is overridden.
function payload({ used = 150_000, size = 1_048_576, model, contextWindow } = {}) {
  const real = fixture("antigravity-1.3.0.json");
  return {
    ...real,
    ...(model === undefined ? {} : { model }),
    terminal_width: 0,
    exceeds_200k_tokens: used > 200_000,
    context_window: {
      ...real.context_window,
      context_window_size: size,
      used_percentage: (used * 100) / 1_048_576,
      ...contextWindow,
    },
  };
}

function session(data, widgets = [{ id: "context" }]) {
  return extractSession(data, { ...defaultConfig(), widgets });
}

function render(data, widgets, layout = "pills") {
  return stripAnsi(
    renderStatusline(data, { ...defaultConfig(), layout, widgets }, { color: "none", env: {} })
  );
}

function testValidation() {
  const valid = [MIN_CONTEXT_TOKENS, 200_000, 1_000_000, 1_048_576, MAX_CONTEXT_TOKENS];
  const invalid = [
    undefined,
    null,
    true,
    "256000",
    [256000],
    { tokens: 256000 },
    0,
    -256000,
    NaN,
    Infinity,
    -Infinity,
    1,
    MIN_CONTEXT_TOKENS - 1,
    256000.5,
    MAX_CONTEXT_TOKENS + 1,
    1e12,
  ];
  record(
    "token limits must be whole numbers in the plausible range",
    valid.every(isValidTokenLimit) && invalid.every((value) => !isValidTokenLimit(value)),
    JSON.stringify(invalid.filter(isValidTokenLimit))
  );
}

function testContextWindow() {
  record(
    "a valid payload window comes first, whatever the model",
    JSON.stringify(resolveContextWindow(1_048_576, SONNET)) ===
      JSON.stringify({ tokens: 1_048_576, source: "payload" })
  );

  const missing = [0, undefined, NaN, 500, 1048576.5, 1e12].map((size) =>
    resolveContextWindow(size, SONNET)
  );
  record(
    "without a usable payload window, an exactly named model's window comes from the table",
    missing.every((window) => window?.tokens === 1_000_000 && window.source === "catalog"),
    JSON.stringify(missing)
  );

  // Every catalog entry is a plausible window, and every fixture that names
  // a catalog model reports that same window.
  const badEntries = Object.entries(CONTEXT_WINDOWS).filter(
    ([name, size]) => !isValidTokenLimit(size) || name !== name.toLowerCase().trim()
  );
  const fixtures = fs
    .readdirSync(path.join(ROOT, "tests", "fixtures"))
    .filter((name) => /^antigravity-.*\.json$/.test(name))
    .map(fixture);
  const disagree = fixtures.filter((data) => {
    const fromTable = resolveContextWindow(0, data.model);
    return fromTable && fromTable.tokens !== data.context_window.context_window_size;
  });
  const covered = new Set(
    fixtures.map((data) => resolveContextWindow(0, data.model)?.tokens).filter(Boolean)
  );
  record(
    "the context window table matches the fixtures it comes from",
    badEntries.length === 0 && disagree.length === 0 && covered.size > 0,
    JSON.stringify({ badEntries, disagree: disagree.map((data) => data.model) })
  );

  // Removing context_window_size from the Hydrogen and Neon captures falls back
  // to their 1,048,576 catalog window.
  for (const name of [
    "antigravity-1.5.28.json",
    "antigravity-1.5.30-gemini-4-neon.json",
    "antigravity-1.5.32.json",
  ]) {
    const data = fixture(name);
    const contextWindow = { ...data.context_window };
    delete contextWindow.context_window_size;
    const stripped = { ...data, context_window: contextWindow };
    const resolved = session(stripped);
    const fromTable = resolveContextWindow(stripped.context_window.context_window_size, data.model);
    record(
      `${name} falls back to 1,048,576 when context_window_size is removed`,
      fromTable?.tokens === 1_048_576 &&
        fromTable.source === "catalog" &&
        resolved.contextWindow?.tokens === 1_048_576 &&
        resolved.contextWindow.source === "catalog" &&
        resolveCompactionCeiling(
          { compactionLimit: 256_000 },
          resolved.contextWindow,
          resolved.contextBudget
        )?.tokens === 256_000 &&
        resolveCompactionCeiling(
          { compactionLimit: 1_048_576 },
          resolved.contextWindow,
          resolved.contextBudget
        ) === null,
      JSON.stringify({ fromTable, contextWindow: resolved.contextWindow })
    );
  }

  // Loose, partial, conflicting or unknown names never borrow a window.
  const unidentified = [
    null,
    {},
    { display_name: "Sonnet" },
    { display_name: "Claude Sonnet 5.5 Turbo" },
    { display_name: "Claude Sonnet" },
    { display_name: "Gemini 4" },
    { display_name: "Hydrogen" },
    { display_name: "Neon" },
    { id: "Gemini 4 Hydrogen (High)", display_name: "Claude Sonnet 5.5 (Low)" },
    { id: "Gemini 4 Neon (High)", display_name: "Claude Sonnet 5.5 (Low)" },
    { id: "custom-build", display_name: "Claude Sonnet 5.5" },
    { id: "custom-build", display_name: "Gemini 4 Hydrogen (High)" },
    { id: "Gemini 4 Neon (High)", display_name: "custom-build" },
    { display_name: "Xenon (High)" },
    { id: "Gemini 4 Xenon (High)", display_name: "Gemini 4 Xenon (High)" },
  ].map((model) => resolveContextWindow(0, model));
  record(
    "a model that isn't named exactly gets no window",
    unidentified.every((window) => window === null),
    JSON.stringify(unidentified)
  );

  // The payload's own window always wins over the table.
  const fromPayload = session(payload({ size: 2_000_000, model: SONNET }));
  record(
    "the session keeps the payload window over the table's",
    fromPayload.contextWindow?.tokens === 2_000_000 &&
      fromPayload.contextWindow.source === "payload" &&
      fromPayload.contextSize === 2_000_000,
    JSON.stringify(fromPayload.contextWindow)
  );
}

function testCompactionCeiling() {
  const window = { tokens: 1_048_576, source: "payload" };
  record(
    "a valid compactionLimit below the window is the ceiling",
    JSON.stringify(resolveCompactionCeiling({ compactionLimit: 256_000 }, window)) ===
      JSON.stringify({ tokens: 256_000, source: "config" })
  );
  record(
    "a compactionLimit at or past the window, or invalid, is no ceiling",
    [1_048_576, 2_000_000, 0, -1, 1, 256000.5, "256000", null, undefined].every(
      (compactionLimit) => resolveCompactionCeiling({ compactionLimit }, window) === null
    ) && resolveCompactionCeiling(undefined, window) === null
  );
  record(
    "the table's window bounds the ceiling like the payload's",
    resolveCompactionCeiling(
      { compactionLimit: 1_000_000 },
      { tokens: 1_000_000, source: "catalog" }
    ) === null &&
      resolveCompactionCeiling(
        { compactionLimit: 256_000 },
        { tokens: 1_000_000, source: "catalog" }
      )?.tokens === 256_000
  );
  record(
    "with no known window, an explicit compactionLimit still counts",
    resolveCompactionCeiling({ compactionLimit: 256_000 }, null)?.tokens === 256_000
  );
}

function testOfficialPercentage() {
  const data = payload({ used: 150_000 });
  const official = data.context_window.used_percentage;
  const plain = session(data);
  const limited = session(data, [{ id: "context", compactionLimit: 256_000 }]);
  const view = resolveContextView({ compactionLimit: 256_000 }, limited);
  const plainView = resolveContextView({}, plain);

  record(
    "the official percentage is never replaced, even with a ceiling",
    plain.contextPct === official &&
      limited.contextPct === official &&
      view.officialPct === official &&
      plainView.officialPct === official &&
      plainView.pct === official,
    JSON.stringify({ official, view, plainView })
  );
  record(
    "a ceiling's percentage is marked as an estimate, Antigravity's isn't",
    view.estimate === true &&
      view.ceiling?.source === "config" &&
      Math.abs(view.pct - 58.59375) < 1e-9 &&
      plainView.estimate === false &&
      plainView.ceiling === null
  );

  for (const layout of LAYOUT_ORDER) {
    const bar = render(
      data,
      [{ id: "context" }, { id: "contextPct" }, { id: "contextTokens" }],
      layout
    );
    const estimated = render(
      data,
      [
        { id: "context", compactionLimit: 256_000 },
        { id: "contextPct", compactionLimit: 256_000 },
        { id: "contextTokens", compactionLimit: 256_000 },
      ],
      layout
    );
    record(
      `${layout} shows Antigravity's figures plainly and the ceiling's with a ~`,
      !bar.includes("~") &&
        bar.includes("14.3%") &&
        bar.includes("150.0K/1.0M") &&
        estimated.includes("~58.6%") &&
        estimated.includes("150.0K/~256.0K") &&
        !estimated.includes("14.3%"),
      `${bar} | ${estimated}`
    );
  }
}

// agy 1.5.30 measures Gemini 4 Neon's used_percentage against its 512,000
// auto-compact point, not the 1,048,576 window it reports (#416). The 1.5.32
// capture, also Gemini 4 Neon, does the same.
const BUDGET_CAPTURES = {
  "antigravity-1.5.30-gemini-4-neon.json": 512_000,
  "antigravity-1.5.32.json": 512_000,
};

function testContextBudget() {
  const window = { tokens: 1_048_576, source: "payload" };
  const neon = fixture("antigravity-1.5.30-gemini-4-neon.json");
  const fixtures = fs
    .readdirSync(path.join(ROOT, "tests", "fixtures"))
    .filter((name) => /^antigravity-.*\.json$/.test(name));
  const budgets = Object.fromEntries(
    fixtures.map((name) => [name, session(fixture(name)).contextBudget?.tokens ?? null])
  );
  record(
    "a capture whose percentage is a share of less than the window gets that budget",
    Object.entries(budgets).every(([name, tokens]) => tokens === (BUDGET_CAPTURES[name] ?? null)),
    JSON.stringify(budgets)
  );

  // agy measures the same 25,950 tokens against AGY_CLI_AUTO_COMPACT_OVERRIDE.
  const overridden = {
    ...neon,
    context_window: { ...neon.context_window, used_percentage: 3.24375 },
  };
  const plain = session(neon);
  const moved = session(overridden);
  const plainView = resolveContextView({}, plain);
  record(
    "the tokens are agy's own count, and the budget is the denominator",
    plain.usedTokens === 25_950 &&
      plain.contextPct === neon.context_window.used_percentage &&
      plainView.size === 512_000 &&
      plainView.pct === neon.context_window.used_percentage &&
      plainView.estimate === false &&
      moved.usedTokens === 25_950 &&
      moved.contextBudget?.tokens === 800_000 &&
      resolveContextView({}, moved).size === 800_000,
    JSON.stringify({ plainView, moved: moved.contextBudget })
  );

  const below = resolveContextView({ compactionLimit: 256_000 }, plain);
  const atOrPast = [512_000, 800_000].map((compactionLimit) =>
    resolveContextView({ compactionLimit }, plain)
  );
  record(
    "a compactionLimit counts only below the budget, and measures agy's own count",
    below.estimate === true &&
      below.size === 256_000 &&
      Math.abs(below.pct - (25_950 * 100) / 256_000) < 1e-9 &&
      atOrPast.every((view) => view.estimate === false && view.size === 512_000),
    JSON.stringify({ below, atOrPast })
  );

  const neon1532 = fixture("antigravity-1.5.32.json");
  for (const layout of LAYOUT_ORDER) {
    const bar = render(
      neon,
      [{ id: "context" }, { id: "contextPct" }, { id: "contextTokens" }],
      layout
    );
    const bar1532 = render(
      neon1532,
      [{ id: "context" }, { id: "contextPct" }, { id: "contextTokens" }],
      layout
    );
    record(
      `${layout} shows the tokens and budget agy's /context shows`,
      bar.includes("25.9K/512.0K") &&
        bar.includes("5.1%") &&
        !bar.includes("1.0M") &&
        bar1532.includes("17.9K/512.0K") &&
        bar1532.includes("3.5%") &&
        !bar1532.includes("1.0M"),
      `${bar} | ${bar1532}`
    );
  }

  // Only a percentage agy computed from total_input_tokens comes back
  // exactly: made-up, rounded or inconsistent figures keep the window.
  const none = [
    [25_950, 5.07],
    [88_244, 14.24],
    [88_244, 42],
    [25_950, 0],
    [25_950, -5],
    [25_950, 150],
    [25_950, NaN],
    [0, 5.068359375],
    [25_950.5, 5.068359375],
    [1_000, 100],
    [41_943, 4],
    [2_000_000, 91.2],
  ].map(([tokens, pct]) => resolveContextBudget(tokens, pct, window));
  record(
    "a budget must be a whole number below the window that gives the percentage back",
    none.every((budget) => budget === null) &&
      resolveContextBudget(25_950, 5.068359375, null) === null &&
      resolveContextBudget(25_950, 5.068359375, { tokens: 512_000, source: "payload" }) === null &&
      resolveContextBudget(25_950, 5.068359375, window)?.tokens === 512_000,
    JSON.stringify(none)
  );

  // The previews set made-up percentages; each keeps the payload consistent,
  // so every whole percentage still measures against the full window.
  const { sampleData } = require("../../src/lib/mock-data");
  const { PREVIEW_SCENARIOS } = require("../../src/cli/tui/preview");
  const page = require("../../scripts/configurator/page");
  const previews = [
    sampleData(),
    ...PREVIEW_SCENARIOS.map((scenario) => scenario.build(sampleData())),
    ...[75, 95].map((contextUsed) => page.withQuota(sampleData(), 0.22, 0.25, contextUsed)),
  ];
  for (let pct = 1; pct <= 100; pct++) {
    const data = sampleData();
    previews.push({
      ...data,
      context_window: {
        ...data.context_window,
        total_input_tokens: Math.round((data.context_window.context_window_size * pct) / 100),
        used_percentage: pct,
      },
    });
  }
  const budgeted = previews.filter((data) => session(data).contextBudget !== null);
  record(
    "the demo and preview payloads measure against the full window",
    budgeted.length === 0,
    JSON.stringify(budgeted.map((data) => data.context_window))
  );
}

function testClamping() {
  const over = session(payload({ contextWindow: { used_percentage: 150 } }));
  const under = session(payload({ contextWindow: { used_percentage: -5 } }));
  const broken = session(payload({ contextWindow: { used_percentage: "lots" } }));
  record(
    "official percentages are clamped to 0-100",
    over.contextPct === 100 &&
      resolveContextView({}, over).pct === 100 &&
      under.contextPct === 0 &&
      resolveContextView({}, { ...under, contextPct: -5 }).pct === 0 &&
      resolveContextView({}, { contextPct: NaN }).pct === 0 &&
      Number.isFinite(broken.contextPct),
    JSON.stringify([over.contextPct, under.contextPct, broken.contextPct])
  );

  const past = resolveContextView(
    { compactionLimit: 256_000 },
    session(payload({ used: 300_000 }))
  );
  record("an estimate past the ceiling is clamped to 100", past.pct === 100 && past.estimate);
}

function testMissingWindow() {
  // agy reports 0 when it doesn't know the window: Antigravity's percentage
  // stays as sent, tokens come from current_usage, and the table's window
  // only bounds a compactionLimit, never shows up as a denominator.
  const unknownWindow = payload({ size: 0, model: SONNET });
  const plain = session(unknownWindow);
  const plainView = resolveContextView({}, plain);
  const usage = unknownWindow.context_window.current_usage;
  const listed =
    usage.input_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens;
  record(
    "without a payload window the bar shows Antigravity's percentage and no table denominator",
    plain.contextSize === 0 &&
      plain.contextWindow?.source === "catalog" &&
      plainView.size === 0 &&
      plainView.pct === unknownWindow.context_window.used_percentage &&
      plain.usedTokens === listed,
    JSON.stringify({ plainView, usedTokens: plain.usedTokens, listed })
  );

  const limitedView = resolveContextView({ compactionLimit: 256_000 }, plain);
  const tooHigh = resolveContextView({ compactionLimit: 1_000_000 }, plain);
  record(
    "without a payload window, a compactionLimit below the table's window still estimates",
    limitedView.estimate === true &&
      Math.abs(limitedView.pct - (listed * 100) / 256_000) < 1e-9 &&
      tooHigh.estimate === false,
    JSON.stringify({ limitedView, tooHigh })
  );

  // An implausible payload window is treated as missing, not trusted.
  const bogus = session(payload({ size: 12, model: { display_name: "Xenon" } }));
  const bogusView = resolveContextView({}, bogus);
  record(
    "an implausible payload window counts as no window",
    bogus.contextSize === 0 && bogus.contextWindow === null && bogusView.size === 0,
    JSON.stringify(bogus.contextWindow)
  );

  const noContext = { ...payload(), context_window: undefined };
  record(
    "without a context_window the context widgets still hide",
    render(noContext, [{ id: "context", compactionLimit: 256_000 }]).trim() === ""
  );
}

function testDoctor() {
  const issues = widgetOptionIssues({
    widgets: [
      { id: "context", compactionLimit: 256_000 },
      { id: "contextPct", compactionLimit: 1 },
      { id: "contextTokens", compactionLimit: "256000" },
      { id: "context", compactionLimit: 256000.5 },
      { id: "context", compactionLimit: null },
    ],
  });
  record(
    "doctor reports compactionLimit values the bar ignores",
    issues.length === 3 &&
      issues.every((issue) => issue.startsWith("invalid compactionLimit")) &&
      issues[0].includes('"contextPct"') &&
      issues[0].includes(`${MIN_CONTEXT_TOKENS} to ${MAX_CONTEXT_TOKENS}`),
    JSON.stringify(issues)
  );
}

function testRuntimeBundle() {
  record(
    "context-limit.js ships in the installed runtime bundle",
    RUNTIME_FILES.includes("context-limit.js")
  );
}

async function run() {
  testValidation();
  testContextWindow();
  testCompactionCeiling();
  testOfficialPercentage();
  testContextBudget();
  testClamping();
  testMissingWindow();
  testDoctor();
  testRuntimeBundle();
}

module.exports = { run };
