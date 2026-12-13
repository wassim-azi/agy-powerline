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
  parseAutoCompactOverride,
  resolveContextWindow,
  resolveContextBudget,
  resolveCompactionCeiling,
  resolveContextView,
} = require("../../src/lib/context-limit");
const { extractSession } = require("../../src/lib/session");
const { renderStatusline, defaultConfig } = require("../../src/lib/shared");
const { LAYOUT_ORDER, mergeConfig } = require("../../src/lib/config");
const { widgetOptionIssues, droppedSettings } = require("../../src/lib/config-check");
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

function session(data, widgets = [{ id: "context" }], env = {}) {
  return extractSession(data, { ...defaultConfig(), widgets }, { env });
}

function render(data, widgets, layout = "pills", overrides = {}) {
  return stripAnsi(
    renderStatusline(
      data,
      { ...defaultConfig(), layout, widgets },
      { color: "none", ...overrides, env: overrides.env ?? {} }
    )
  );
}

// The 1.5.30 capture: 53.1K used of a 1.0M window, used_percentage 5.068359375.
const NEON = "antigravity-1.5.30-gemini-4-neon.json";

function neon(overrides = {}) {
  const real = fixture(NEON);
  return {
    ...real,
    terminal_width: 0,
    context_window: { ...real.context_window, ...overrides },
  };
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

  // Loose, partial, conflicting or unknown names never borrow a window.
  const unidentified = [
    null,
    {},
    { display_name: "Sonnet" },
    { display_name: "Claude Sonnet 5.5 Turbo" },
    { display_name: "Claude Sonnet" },
    { id: "Gemini 4 Hydrogen (High)", display_name: "Claude Sonnet 5.5 (Low)" },
    { id: "custom-build", display_name: "Claude Sonnet 5.5" },
    { display_name: "Xenon (High)" },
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

function testParseAutoCompactOverride() {
  const window = { tokens: 1_048_576, source: "payload" };
  const parsed = (value, known = window) => parseAutoCompactOverride(value, known);
  const accepted = {
    800000: 800_000,
    1048576: 1_048_576,
    "800K": 800_000,
    "512k": 512_000,
    "512.0k": 512_000,
    "1M": 1_000_000,
    "1.0m": 1_000_000,
  };
  const wrong = Object.entries(accepted).filter(
    ([value, tokens]) => parsed(value)?.tokens !== tokens || parsed(value)?.source !== "env"
  );
  record(
    "agy's token override formats: whole counts and decimal K/M suffixes",
    wrong.length === 0 && Object.keys(accepted).every((value) => parsed(value, null)?.tokens),
    JSON.stringify(wrong)
  );

  record(
    "agy's percentage override is a share of the known window",
    parsed("80%")?.tokens === Math.round((1_048_576 * 80) / 100) &&
      parsed("50%")?.tokens === 524_288 &&
      parsed("100%")?.tokens === 1_048_576 &&
      parsed("80%", { tokens: 512_000, source: "payload" })?.tokens === 409_600
  );

  const invalid = [
    undefined,
    null,
    800_000,
    [800_000],
    { tokens: 800_000 },
    "",
    "   ",
    "0",
    "-1",
    "-800K",
    "0%",
    "101%",
    "80",
    "256000.5",
    "1e6",
    "0x10",
    "800 K",
    " 800K",
    "800KiB",
    "NaN",
    "Infinity",
    String(MIN_CONTEXT_TOKENS - 1),
    String(MAX_CONTEXT_TOKENS + 1),
    "100000001",
    "200M",
    "1048577",
  ];
  const wronglyAccepted = invalid.filter((value) => parsed(value) !== null);
  const percentWithoutWindow = [parsed("80%", null), parsed("80%", { tokens: 0 })];
  record(
    "malformed, zero, negative, out-of-range or past-the-window overrides are no budget",
    wronglyAccepted.length === 0 &&
      percentWithoutWindow.every((budget) => budget === null) &&
      parsed("2000000", null)?.tokens === 2_000_000,
    JSON.stringify(wronglyAccepted)
  );
}

function testContextBudgetPrecedence() {
  const window = { tokens: 1_048_576, source: "payload" };
  const envBudget = { tokens: 800_000, source: "env" };
  record(
    "the widget's contextBudget comes first and reads as config",
    JSON.stringify(resolveContextBudget({ contextBudget: 512_000 }, window, envBudget)) ===
      JSON.stringify({ tokens: 512_000, source: "config" })
  );
  record(
    "without a widget budget the session's override is used",
    JSON.stringify(resolveContextBudget({}, window, envBudget)) === JSON.stringify(envBudget) &&
      JSON.stringify(resolveContextBudget(undefined, window, envBudget)) ===
        JSON.stringify(envBudget)
  );
  record(
    "without any budget there is none",
    resolveContextBudget({}, window, null) === null &&
      resolveContextBudget(undefined, undefined, null) === null
  );

  // An invalid widget budget falls back to the session's, then to none.
  const invalid = ["512000", 256_000.5, 1, 0, null, NaN, -1, MAX_CONTEXT_TOKENS + 1];
  record(
    "an invalid or past-the-window contextBudget falls back or is dropped",
    invalid.every(
      (contextBudget) =>
        JSON.stringify(resolveContextBudget({ contextBudget }, window, envBudget)) ===
          JSON.stringify(envBudget) &&
        resolveContextBudget({ contextBudget }, window, null) === null
    ) &&
      JSON.stringify(resolveContextBudget({ contextBudget: 2_000_000 }, window, envBudget)) ===
        JSON.stringify(envBudget) &&
      resolveContextBudget({ contextBudget: 2_000_000 }, window, null) === null
  );
  record(
    "a contextBudget at the window is still a budget",
    JSON.stringify(resolveContextBudget({ contextBudget: 1_048_576 }, window, null)) ===
      JSON.stringify({ tokens: 1_048_576, source: "config" })
  );
  record(
    "an invalid session budget is no budget",
    resolveContextBudget({}, window, { tokens: 512_000.5, source: "env" }) === null &&
      resolveContextBudget({}, window, { tokens: 2_000_000, source: "env" }) === null &&
      resolveContextBudget({}, null, { tokens: 512_000.5, source: "env" }) === null
  );
  record(
    "without a known window any valid budget counts",
    JSON.stringify(resolveContextBudget({ contextBudget: 256_000 }, null, null)) ===
      JSON.stringify({ tokens: 256_000, source: "config" }) &&
      JSON.stringify(resolveContextBudget({}, null, envBudget)) === JSON.stringify(envBudget)
  );

  // A compactionLimit counts only below the budget when there is one.
  record(
    "the budget bounds the compaction ceiling",
    resolveCompactionCeiling({ compactionLimit: 256_000 }, window, { tokens: 512_000 })?.tokens ===
      256_000 &&
      resolveCompactionCeiling({ compactionLimit: 512_000 }, window, { tokens: 512_000 }) ===
        null &&
      resolveCompactionCeiling({ compactionLimit: 256_000 }, window)?.tokens === 256_000
  );
}

// The 1.5.30 capture without any percentage: only current_usage speaks, and
// it lists 125000 tokens of context.
function countedPayload({ size } = { size: 1_000_000 }) {
  const data = neon();
  if (size === undefined) {
    delete data.context_window.context_window_size;
  } else {
    data.context_window.context_window_size = size;
  }
  delete data.context_window.used_percentage;
  delete data.context_window.remaining_percentage;
  data.context_window.current_usage = {
    input_tokens: 90_000,
    cache_read_input_tokens: 35_000,
    cache_creation_input_tokens: 0,
  };
  return data;
}

function testMissingOfficialPercentage() {
  const listed = 125_000;
  const data = countedPayload();
  const env = { AGY_CLI_AUTO_COMPACT_OVERRIDE: "500000" };

  const plain = session(data);
  record(
    "without used_percentage or remaining_percentage, current_usage is the used count",
    plain.hasOfficialContextPct === false &&
      plain.currentContextTokens === listed &&
      plain.usedTokens === listed &&
      plain.contextPct === 12.5,
    JSON.stringify({ pct: plain.contextPct, used: plain.usedTokens })
  );

  const budgetSession = session(data, [{ id: "context", contextBudget: 500_000 }]);
  const budgetView = resolveContextView({ contextBudget: 500_000 }, budgetSession);
  record(
    "a current_usage fallback is never inverted against a widget contextBudget",
    budgetView.usedTokens === listed &&
      budgetView.size === 500_000 &&
      budgetView.pct === 25 &&
      budgetView.officialPct === 25 &&
      budgetView.estimate === false &&
      budgetSession.contextPct === 12.5,
    JSON.stringify(budgetView)
  );

  const envSession = session(data, [{ id: "context" }], env);
  const envView = resolveContextView({}, envSession);
  record(
    "a current_usage fallback counts once with AGY_CLI_AUTO_COMPACT_OVERRIDE",
    envSession.hasOfficialContextPct === false &&
      envSession.usedTokens === listed &&
      envView.usedTokens === listed &&
      envView.size === 500_000 &&
      envView.pct === 25 &&
      envView.budget?.source === "env",
    JSON.stringify(envView)
  );

  for (const layout of LAYOUT_ORDER) {
    const widgetBar = render(data, [{ id: "context", contextBudget: 500_000 }], layout);
    const envBar = render(data, [{ id: "context" }], layout, { env });
    record(
      `${layout} shows counted tokens, not pct x budget, without an official percentage`,
      widgetBar.includes("125.0K/500.0K (25.0%)") && envBar.includes("125.0K/500.0K (25.0%)"),
      `${widgetBar} | ${envBar}`
    );
  }

  for (const [kind, size] of [
    ["zero", 0],
    ["missing", undefined],
  ]) {
    const noWindow = countedPayload({ size });
    const missingFieldOk =
      kind !== "missing" || !Object.hasOwn(noWindow.context_window, "context_window_size");
    const widgetView = resolveContextView(
      { contextBudget: 500_000 },
      session(noWindow, [{ id: "context", contextBudget: 500_000 }])
    );
    const envViewNoWindow = resolveContextView({}, session(noWindow, [{ id: "context" }], env));
    const bar = render(noWindow, [{ id: "context", contextBudget: 500_000 }], "lines");
    record(
      `with a ${kind} window, current_usage still fills a 500K budget at 25%`,
      missingFieldOk &&
        widgetView.usedTokens === listed &&
        widgetView.size === 500_000 &&
        widgetView.pct === 25 &&
        envViewNoWindow.usedTokens === listed &&
        envViewNoWindow.size === 500_000 &&
        envViewNoWindow.pct === 25 &&
        bar.includes("125.0K/500.0K (25.0%)"),
      `${JSON.stringify(widgetView)} | ${bar}`
    );
  }

  const ceilingWidget = { contextBudget: 500_000, compactionLimit: 250_000 };
  const ceilingView = resolveContextView(ceilingWidget, budgetSession);
  record(
    "a compactionLimit below the budget still estimates from the counted tokens",
    ceilingView.usedTokens === listed &&
      ceilingView.size === 250_000 &&
      ceilingView.pct === 50 &&
      ceilingView.officialPct === 25 &&
      ceilingView.estimate === true,
    JSON.stringify(ceilingView)
  );
  for (const layout of LAYOUT_ORDER) {
    const bar = render(data, [{ id: "context", ...ceilingWidget }], layout);
    record(
      `${layout} marks counted-token estimates against a compactionLimit with a ~`,
      bar.includes("125.0K/~250.0K (~50.0%)"),
      bar
    );
  }

  const shown = render(
    data,
    [{ id: "contextPct", contextBudget: 500_000, showAbove: 20 }],
    "lines"
  );
  const hidden = render(
    data,
    [{ id: "contextPct", contextBudget: 500_000, showAbove: 30 }],
    "lines"
  );
  record(
    "showAbove reads the counted 25%, not the window share",
    shown.includes("25.0%") && hidden.trim() === "",
    `${shown} | ${hidden}`
  );

  const raw = (widget) =>
    renderStatusline(
      data,
      { ...defaultConfig(), layout: "lines", widgets: [widget] },
      { color: "none", env: {} }
    );
  record(
    "context alert thresholds read the counted 25%",
    raw({ id: "contextPct", contextBudget: 500_000, warn: 20, blink: "warn" }).includes(
      "\u001b[5m"
    ) &&
      !raw({ id: "contextPct", contextBudget: 500_000, warn: 30, blink: "warn" }).includes(
        "\u001b[5m"
      )
  );

  // Hand-built partial sessions (no official flag) keep the old official path.
  record(
    "a hand-built session without the official flag still reads as official",
    resolveContextView(
      { contextBudget: 500_000 },
      { contextPct: 12.5, contextWindow: { tokens: 1_000_000, source: "payload" } }
    ).usedTokens === 62_500
  );
}

function testNeonFixture() {
  const data = neon();
  const plain = session(data);
  const budgeted = session(data, [{ id: "context", contextBudget: 512_000 }]);
  const budgetView = resolveContextView({ contextBudget: 512_000 }, budgeted);

  record(
    "the 1.5.30 capture keeps Antigravity's own figures without a budget",
    plain.contextBudget === null &&
      plain.usedTokens === 53_146 &&
      resolveContextView({}, plain).estimate === false &&
      resolveContextView({}, plain).budget === null
  );
  record(
    "a contextBudget re-bases used tokens without guessing a ceiling",
    budgetView.usedTokens === 25_950 &&
      budgetView.size === 512_000 &&
      budgetView.estimate === false &&
      budgetView.ceiling === null &&
      budgetView.budget?.source === "config" &&
      budgetView.pct === plain.contextPct &&
      plain.contextPct === data.context_window.used_percentage
  );

  for (const layout of LAYOUT_ORDER) {
    const widgets = [{ id: "context" }];
    const plainBar = render(data, widgets, layout);
    const budgetBar = render(data, [{ id: "context", contextBudget: 512_000 }], layout);
    const ceilingBar = render(
      data,
      [{ id: "context", contextBudget: 512_000, compactionLimit: 256_000 }],
      layout
    );
    const ceilingAtBudgetBar = render(
      data,
      [{ id: "context", contextBudget: 512_000, compactionLimit: 512_000 }],
      layout
    );
    record(
      `${layout} shows the window plainly and a contextBudget without a ~`,
      plainBar.includes("53.1K/1.0M (5.1%)") &&
        budgetBar.includes("25.9K/512.0K (5.1%)") &&
        !budgetBar.includes("~"),
      `${plainBar} | ${budgetBar}`
    );
    record(
      `${layout} estimates against a compaction ceiling below the contextBudget`,
      ceilingBar.includes("25.9K/~256.0K (~10.1%)"),
      ceilingBar
    );
    const tokensBar = render(
      data,
      [{ id: "contextTokens", contextBudget: 512_000, compactionLimit: 256_000 }],
      layout
    );
    record(
      `${layout} contextTokens reads its numerator back from the budget`,
      tokensBar.includes("25.9K/~256.0K") && !tokensBar.includes("53.1K"),
      tokensBar
    );
    record(
      `${layout} ignores a compactionLimit at the contextBudget`,
      ceilingAtBudgetBar.includes("25.9K/512.0K (5.1%)") && !ceilingAtBudgetBar.includes("~"),
      ceilingAtBudgetBar
    );
  }

  // AGY_CLI_AUTO_COMPACT_OVERRIDE moves the base for the whole session.
  const overrideData = neon({ used_percentage: 3.24375, remaining_percentage: 96.75625 });
  const env = { AGY_CLI_AUTO_COMPACT_OVERRIDE: "800000" };
  const overrideSession = session(overrideData, [{ id: "context" }], env);
  const overrideView = resolveContextView({}, overrideSession);
  record(
    "AGY_CLI_AUTO_COMPACT_OVERRIDE re-bases session tokens and the context view",
    overrideSession.contextBudget?.tokens === 800_000 &&
      overrideSession.usedTokens === 25_950 &&
      overrideView.usedTokens === 25_950 &&
      overrideView.size === 800_000 &&
      overrideView.estimate === false &&
      overrideView.budget?.source === "env"
  );
  for (const layout of LAYOUT_ORDER) {
    const bar = render(overrideData, [{ id: "context" }], layout, { env });
    record(
      `${layout} shows an env context budget without a ~`,
      bar.includes("25.9K/800.0K (3.2%)"),
      bar
    );
  }

  // The widget's own budget wins over the session's override.
  const bothView = resolveContextView({ contextBudget: 512_000 }, overrideSession);
  record(
    "an explicit contextBudget overrides AGY_CLI_AUTO_COMPACT_OVERRIDE",
    bothView.budget?.source === "config" &&
      bothView.size === 512_000 &&
      bothView.usedTokens === 16_608 &&
      Math.abs(bothView.pct - 3.24375) < 1e-9
  );

  // An empty env isolates the host's AGY_CLI_AUTO_COMPACT_OVERRIDE.
  const previous = process.env.AGY_CLI_AUTO_COMPACT_OVERRIDE;
  process.env.AGY_CLI_AUTO_COMPACT_OVERRIDE = "800000";
  try {
    const isolated = render(data, [{ id: "context" }], "pills", { env: {} });
    record(
      "an empty env keeps the host's override out of the render",
      isolated.includes("53.1K/1.0M (5.1%)"),
      isolated
    );
    const hostSession = extractSession(data, { ...defaultConfig(), widgets: [{ id: "context" }] });
    record(
      "without an options.env the session reads the real environment",
      hostSession.contextBudget?.tokens === 800_000,
      JSON.stringify(hostSession.contextBudget)
    );
  } finally {
    if (previous === undefined) {
      delete process.env.AGY_CLI_AUTO_COMPACT_OVERRIDE;
    } else {
      process.env.AGY_CLI_AUTO_COMPACT_OVERRIDE = previous;
    }
  }
}

function testAsciiContextBudget() {
  const data = neon();
  const plain = render(data, [{ id: "context" }], "pills", { ascii: true });
  const budgeted = render(data, [{ id: "context", contextBudget: 512_000 }], "lines", {
    ascii: true,
  });
  const ceiling = render(
    data,
    [{ id: "context", contextBudget: 512_000, compactionLimit: 256_000 }],
    "classic",
    { ascii: true }
  );
  record(
    "--ascii renders context budgets and their estimates plainly",
    plain.includes("53.1K/1.0M (5.1%)") &&
      budgeted.includes("25.9K/512.0K (5.1%)") &&
      ceiling.includes("25.9K/~256.0K (~10.1%)") &&
      ![plain, budgeted, ceiling].some((out) => out.includes("\u001b")),
    `${plain} | ${budgeted} | ${ceiling}`
  );
}

function testContextBudgetDoctor() {
  const issues = widgetOptionIssues({
    widgets: [
      { id: "context", contextBudget: 512_000 },
      { id: "contextPct", contextBudget: null },
      { id: "contextTokens" },
      { id: "context", contextBudget: 1 },
      { id: "contextPct", contextBudget: "512000" },
      { id: "contextTokens", contextBudget: 512_000.5 },
    ],
  });
  record(
    "doctor accepts valid contextBudget values and reports the rest",
    issues.length === 3 &&
      issues.every(
        (issue) =>
          issue.startsWith("invalid contextBudget") &&
          issue.includes(`${MIN_CONTEXT_TOKENS} to ${MAX_CONTEXT_TOKENS}`)
      ),
    JSON.stringify(issues)
  );
  const kept = mergeConfig({ widgets: [{ id: "context", contextBudget: 512_000 }] }).widgets[0];
  record(
    "a contextBudget survives config merging and import instead of being dropped",
    kept.contextBudget === 512_000 &&
      droppedSettings({ widgets: [{ id: "context", contextBudget: 512_000 }] }).length === 0
  );
}

async function run() {
  testValidation();
  testContextWindow();
  testParseAutoCompactOverride();
  testContextBudgetPrecedence();
  testCompactionCeiling();
  testOfficialPercentage();
  testClamping();
  testMissingWindow();
  testMissingOfficialPercentage();
  testNeonFixture();
  testAsciiContextBudget();
  testDoctor();
  testContextBudgetDoctor();
  testRuntimeBundle();
}

module.exports = { run };
