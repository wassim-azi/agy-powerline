// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { record, stripAnsi } = require("../helpers");
const {
  renderStatusline,
  defaultConfig,
  mergeConfig,
  sampleData,
} = require("../../src/lib/shared");
const { LAYOUT_ORDER } = require("../../src/lib/config");
const { themeColors, THEME_ORDER } = require("../../src/lib/themes");
const { contrastRatio } = require("../../src/lib/colors");
const { pillAlert, alertStyle, widgetColors } = require("../../src/lib/widget-style");
const { widgetOptionIssues, droppedSettings } = require("../../src/lib/config-check");
const { editFields } = require("../../src/lib/widget-options");
const { buildConfigSchema } = require("../../scripts/site/config-schema");

const THEME = themeColors("dark-aurora");
const AMBER = [245, 166, 35];
const RED = [255, 107, 107];
const SLATE = [43, 47, 58];
const WHITE = [255, 255, 255];

const fgCode = ([r, g, b]) => `\x1b[38;2;${r};${g};${b}m`;
const bgCode = ([r, g, b]) => `\x1b[48;2;${r};${g};${b}m`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hex = (c) => `#${c.map((n) => n.toString(16).padStart(2, "0")).join("")}`;

// A payload with the 5h quota and the context at the given levels.
function payload(fiveHourLeft, contextUsed) {
  const data = sampleData();
  data.terminal_width = 0;
  data.quota["gemini-5h"] = { ...data.quota["gemini-5h"], remaining_fraction: fiveHourLeft };
  data.context_window = { ...data.context_window, used_percentage: contextUsed };
  data.exceeds_200k_tokens = false;
  return data;
}

const NORMAL = payload(0.72, 40);
const CAUTION = payload(0.22, 75);
const DANGER = payload(0.06, 95);

function render(data, config) {
  return renderStatusline(data, { ...defaultConfig(), ...config }, { color: "truecolor", env: {} });
}

// The ANSI text of one widget alone on the bar.
function one(data, widget, config = {}) {
  return render(data, { ...config, widgets: [widget] });
}

function testDefaultsUnchanged() {
  const widgets = [
    { id: "fiveHourBar" },
    { id: "fiveHourPct" },
    { id: "quota" },
    { id: "context" },
    { id: "contextPct" },
    { id: "contextTokens" },
  ];
  const same = [NORMAL, CAUTION, DANGER].every((data) =>
    LAYOUT_ORDER.every(
      (layout) =>
        render(data, { layout, widgets }) ===
        render(data, { layout, widgets, alerts: { style: "background" } })
    )
  );
  record("the default alert style is background and changes nothing", same);
  record(
    "alerts.style merges to background unless it is exactly foreground",
    mergeConfig({}).alerts.style === "background" &&
      mergeConfig({ alerts: { style: "loud" } }).alerts.style === "background" &&
      mergeConfig({ alerts: "foreground" }).alerts.style === "background" &&
      mergeConfig({ alerts: { style: "foreground" } }).alerts.style === "foreground" &&
      alertStyle(undefined) === "background"
  );
}

function testBackgroundStyle() {
  const theme = one(CAUTION, { id: "fiveHourPct" });
  const own = one(CAUTION, { id: "fiveHourPct", warnColor: hex(AMBER) });
  const ownText = one(CAUTION, {
    id: "fiveHourPct",
    warnColor: hex(AMBER),
    warnTextColor: hex(SLATE),
  });
  const danger = one(DANGER, { id: "contextPct", critColor: hex(RED), critTextColor: "#ffffff" });
  record(
    "background alerts color the pill with the theme's or the widget's own caution color",
    theme.includes(bgCode(THEME.caution)) &&
      own.includes(bgCode(AMBER)) &&
      !own.includes(bgCode(THEME.caution)) &&
      own.includes(fgCode(THEME.text)),
    JSON.stringify(stripAnsi(own))
  );
  record(
    "warnTextColor and critTextColor set the text on an alert pill",
    ownText.includes(bgCode(AMBER)) &&
      ownText.includes(fgCode(SLATE)) &&
      danger.includes(bgCode(RED)) &&
      danger.includes(fgCode(WHITE))
  );
  record(
    "alert colors apply only in their own state",
    !one(NORMAL, { id: "fiveHourPct", warnColor: hex(AMBER), critColor: hex(RED) }).includes(
      bgCode(AMBER)
    ) &&
      !one(CAUTION, { id: "fiveHourPct", critColor: hex(RED) }).includes(bgCode(RED)) &&
      one(DANGER, { id: "fiveHourPct", warnColor: hex(AMBER) }).includes(bgCode(THEME.warn))
  );
}

function testForegroundStyle() {
  const fg = { alerts: { style: "foreground" } };
  const pct = one(CAUTION, { id: "fiveHourPct", color: hex(SLATE), warnColor: hex(AMBER) }, fg);
  record(
    "foreground alerts keep a widget's own pill color and color its text with its own alert color",
    pct.includes(bgCode(SLATE)) &&
      pct.includes(fgCode(AMBER)) &&
      !pct.includes(bgCode(AMBER)) &&
      !pct.includes(bgCode(THEME.caution)),
    JSON.stringify(pct)
  );

  // Without its own color a widget's alert pill turns to its text color, where
  // every built-in theme's caution and danger colors read as they are.
  const theme = one(CAUTION, { id: "fiveHourPct" }, fg);
  const readable = THEME_ORDER.filter((id) => id !== "custom").every((id) => {
    const colors = themeColors(id);
    return [
      ["warn", colors.caution],
      ["crit", colors.warn],
    ].every(([level, alert]) => {
      const state = pillAlert(level, colors.fiveHour, alert, colors, fg, {});
      return (
        same(state.color, colors.text) &&
        same(state.textColor, alert) &&
        contrastRatio(state.textColor, state.color) >= 4.5
      );
    });
  });
  record(
    "a foreground alert without its own pill color sits on the widget's text color",
    theme.includes(bgCode(THEME.text)) &&
      theme.includes(fgCode(THEME.caution)) &&
      !theme.includes(bgCode(THEME.fiveHour)) &&
      readable,
    JSON.stringify(theme)
  );

  const ownText = pillAlert("warn", THEME.fiveHour, THEME.caution, { ...THEME, text: WHITE }, fg, {
    textColor: "#ffffff",
  });
  const dim = { ...THEME, text: [40, 40, 40], caution: [70, 60, 20] };
  const nudged = pillAlert("warn", THEME.fiveHour, dim.caution, dim, fg, {});
  record(
    "a theme alert color is made readable on the neutral pill when a custom theme needs it",
    same(ownText.color, WHITE) &&
      same(nudged.color, dim.text) &&
      !same(nudged.textColor, dim.caution) &&
      contrastRatio(nudged.textColor, dim.text) >= 4.5,
    JSON.stringify({ ownText, nudged })
  );

  // An explicit color is used as set, even when it reads poorly.
  const poor = pillAlert("crit", WHITE, [255, 255, 102], { ...THEME, warn: [255, 255, 102] }, fg, {
    color: "#ffffff",
    critColor: "#ffff66",
  });
  record(
    "a widget's own pill and alert colors are never second-guessed",
    same(poor.textColor, [255, 255, 102]) && same(poor.color, WHITE)
  );

  const bar = one(DANGER, { id: "fiveHourBar", color: hex(SLATE), critColor: hex(RED) }, fg);
  record(
    "a foreground meter keeps its own pill color and fills with the alert color",
    bar.includes(bgCode(SLATE)) && bar.includes(fgCode(RED)) && !bar.includes(bgCode(RED)),
    JSON.stringify(bar)
  );

  const normal = one(NORMAL, { id: "fiveHourPct", color: hex(SLATE), warnColor: hex(AMBER) }, fg);
  record(
    "foreground style changes nothing outside an alert",
    normal === one(NORMAL, { id: "fiveHourPct", color: hex(SLATE), warnColor: hex(AMBER) })
  );

  // With a gradient the alert text color stays.
  const gradient = one(
    CAUTION,
    { id: "fiveHourPct", warnColor: hex(AMBER) },
    { ...fg, gradient: "ocean" }
  );
  record(
    "a gradient keeps a foreground alert's text color",
    gradient.includes(fgCode(AMBER)),
    JSON.stringify(gradient)
  );
}

function testLinesLayouts() {
  for (const layout of ["lines", "classic"]) {
    const own = one(CAUTION, { id: "contextPct", warnColor: hex(AMBER) }, { layout });
    const ownCrit = one(DANGER, { id: "fiveHourPct", critColor: hex(RED) }, { layout });
    const styles = ["background", "foreground"].map((style) =>
      one(
        CAUTION,
        { id: "fiveHourPct", warnColor: hex(AMBER), warnTextColor: "#000000" },
        { layout, alerts: { style } }
      )
    );
    record(
      `${layout} colors the text with the widget's own alert colors, whatever the alert style`,
      own.includes(fgCode(AMBER)) &&
        ownCrit.includes(fgCode(RED)) &&
        styles[0] === styles[1] &&
        styles[0].includes(fgCode(AMBER)) &&
        !styles[0].includes(fgCode([0, 0, 0])),
      JSON.stringify([own, ownCrit])
    );
  }
}

function testResetTimers() {
  for (const layout of LAYOUT_ORDER) {
    const at = (data, widget = { id: "fiveHourReset" }) => one(data, widget, { layout });
    const normal = at(NORMAL);
    const caution = at(CAUTION);
    const danger = at(DANGER);
    const own = at(DANGER, { id: "fiveHourReset", critColor: hex(RED), blink: true });
    const pills = layout === "pills";
    const paint = pills ? bgCode : fgCode;
    record(
      `${layout} reset timers turn to their quota's caution and danger colors without blinking`,
      !normal.includes(paint(THEME.caution)) &&
        !normal.includes(paint(THEME.warn)) &&
        caution.includes(paint(THEME.caution)) &&
        danger.includes(paint(THEME.warn)) &&
        own.includes(paint(RED)) &&
        !own.includes("\x1b[5m") &&
        stripAnsi(caution) === stripAnsi(normal),
      JSON.stringify([normal, caution, danger])
    );
  }

  // A reset uses its own thresholds, like its quota's widgets.
  const early = one(payload(0.45, 40), { id: "fiveHourReset", warn: 50 });
  record(
    "a reset timer follows its own warn and crit",
    early.includes(bgCode(THEME.caution)) &&
      !one(payload(0.45, 40), { id: "fiveHourReset" }).includes(bgCode(THEME.caution))
  );
}

function testInvalidColors() {
  const bad = one(CAUTION, { id: "fiveHourPct", warnColor: "nope", warnTextColor: 42 });
  record(
    "invalid alert colors fall back to the theme",
    bad === one(CAUTION, { id: "fiveHourPct" }) &&
      widgetColors({ warnColor: "nope" }, THEME) === THEME
  );

  const issues = widgetOptionIssues({
    widgets: [
      { id: "fiveHourPct", warnColor: "nope" },
      { id: "git", critColor: "red" },
      { id: "context", textColor: "#12345" },
      { id: "quota", warnColor: "caution", critColor: "rgb(200, 40, 40)" },
    ],
  });
  record(
    "doctor reports unreadable colors and alert colors on widgets that don't alert",
    issues.length === 3 &&
      issues.some((issue) => issue.startsWith('invalid warnColor "nope" on "fiveHourPct"')) &&
      issues.some((issue) => issue.startsWith('critColor on "git"')) &&
      issues.some((issue) => issue.startsWith('invalid textColor "#12345" on "context"')),
    JSON.stringify(issues)
  );

  const contrast = widgetOptionIssues({
    widgets: [
      { id: "fiveHourPct", warnColor: "#ffff00", warnTextColor: "#ffffff" },
      { id: "weeklyPct", warnColor: "#f5a623", warnTextColor: "#16161c" },
    ],
  });
  const foreground = widgetOptionIssues({
    alerts: { style: "foreground" },
    widgets: [
      { id: "quota", color: "#2b2f3a", warnColor: "#f5a623" },
      { id: "contextPct", color: "#ffffff", critColor: "#ffff66" },
      { id: "weeklyPct", critColor: "#202020" },
    ],
  });
  const lines = widgetOptionIssues({
    layout: "lines",
    widgets: [{ id: "fiveHourPct", warnColor: "#ffff00", warnTextColor: "#ffffff" }],
  });
  record(
    "doctor reports hard-to-read alert pairs a widget sets, in Pills only",
    contrast.length === 1 &&
      contrast[0].startsWith('hard-to-read caution colors on "fiveHourPct": #ffffff on #ffff00') &&
      foreground.length === 2 &&
      foreground[0].startsWith('hard-to-read danger colors on "contextPct": #ffff66 on #ffffff') &&
      foreground[1].startsWith('hard-to-read danger colors on "weeklyPct": #202020 on #16161c') &&
      lines.length === 0,
    JSON.stringify({ contrast, foreground, lines })
  );

  const cacheHitValid = widgetOptionIssues({
    widgets: [{ id: "cacheHit", coldWarn: true, warnColor: "#f5a623", warnTextColor: "#16161c" }],
  });
  const cacheHitCrit = widgetOptionIssues({
    widgets: [{ id: "cacheHit", coldWarn: true, critColor: "#ffff00", critTextColor: "#ffffff" }],
  });
  const cacheHitContrast = widgetOptionIssues({
    widgets: [{ id: "cacheHit", coldWarn: true, warnColor: "#ffff00", warnTextColor: "#ffffff" }],
  });
  const cacheHitForeground = widgetOptionIssues({
    alerts: { style: "foreground" },
    widgets: [{ id: "cacheHit", coldWarn: true, color: "#ffffff", warnColor: "#ffff66" }],
  });
  const cacheHitLines = widgetOptionIssues({
    layout: "lines",
    widgets: [{ id: "cacheHit", coldWarn: true, warnColor: "#ffff00", warnTextColor: "#ffffff" }],
  });
  const gitWarn = widgetOptionIssues({
    widgets: [{ id: "git", warnColor: "red" }],
  });
  record(
    "doctor accepts caution colors on cacheHit, rejects danger colors, and checks caution contrast",
    cacheHitValid.length === 0 &&
      cacheHitCrit.length === 2 &&
      cacheHitCrit.every((issue) => issue.includes("danger alert")) &&
      cacheHitCrit.some((issue) => issue.startsWith('critColor on "cacheHit"')) &&
      cacheHitCrit.some((issue) => issue.startsWith('critTextColor on "cacheHit"')) &&
      cacheHitContrast.length === 1 &&
      cacheHitContrast[0].startsWith(
        'hard-to-read caution colors on "cacheHit": #ffffff on #ffff00'
      ) &&
      cacheHitForeground.length === 1 &&
      cacheHitForeground[0].startsWith(
        'hard-to-read caution colors on "cacheHit": #ffff66 on #ffffff'
      ) &&
      cacheHitLines.length === 0 &&
      gitWarn.length === 1 &&
      gitWarn[0].startsWith('warnColor on "git"') &&
      gitWarn[0].includes("cacheHit"),
    JSON.stringify({
      cacheHitValid,
      cacheHitCrit,
      cacheHitContrast,
      cacheHitForeground,
      cacheHitLines,
      gitWarn,
    })
  );

  record(
    "doctor reports an unknown alert style",
    droppedSettings({ alerts: { style: "loud" } }).some((issue) =>
      issue.startsWith('unknown alert style "loud"')
    ) &&
      droppedSettings({ alerts: "foreground" }).some((issue) =>
        issue.startsWith("unknown alert style")
      ) &&
      !droppedSettings({ alerts: { style: "foreground" } }).some((issue) =>
        issue.startsWith("unknown alert style")
      )
  );
}

function testEditorAndSchema() {
  const keys = (id) => editFields({ id }).map((field) => field.key);
  record(
    "the editor offers caution and danger colors on alerting widgets only",
    ["fiveHourBar", "quota", "contextPct", "weeklyReset"].every(
      (id) => keys(id).includes("warnColor") && keys(id).includes("critColor")
    ) &&
      !keys("git").includes("warnColor") &&
      !keys("model").includes("critColor")
  );

  const schema = buildConfigSchema();
  const widget = schema.definitions.widget.properties;
  record(
    "the config schema documents alerts and the alert color keys",
    JSON.stringify(schema.properties.alerts?.properties?.style?.enum) ===
      JSON.stringify(["background", "foreground"]) &&
      ["warnColor", "critColor", "warnTextColor", "critTextColor"].every(
        (key) => widget[key]?.type === "string"
      )
  );
}

async function run() {
  testDefaultsUnchanged();
  testBackgroundStyle();
  testForegroundStyle();
  testLinesLayouts();
  testResetTimers();
  testInvalidColors();
  testEditorAndSchema();
}

module.exports = { run };
