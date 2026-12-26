// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { PassThrough } = require("stream");
const { record } = require("../helpers");
const { configureCommand, renderFrame, tabAfter, isQuitKey } = require("../../src/cli/configure");
const {
  applyPreset,
  defaultConfig,
  renderStatusline,
  sampleData,
  themeColors,
} = require("../../src/lib/shared");
const { GRADIENT_ORDER } = require("../../src/lib/themes");
const { SETTINGS_ROWS } = require("../../src/cli/tui/settings-screen");
const { createState } = require("../../src/cli/tui/state");
const { openAdd, onAdd } = require("../../src/cli/tui/widgets-screen");
const { visibleWidth } = require("../../src/lib/formatters");
const { WIDGET_CATALOG } = require("../../src/lib/catalog");
const { editFields: widgetEditFields } = require("../../src/lib/widget-options");

const settingIdx = (id) => SETTINGS_ROWS.findIndex((row) => row.id === id);

const SCREENS = [
  "main",
  "add",
  "presets",
  "themes",
  "customTheme",
  "layout",
  "powerline",
  "glyphs",
  "settings",
  "usage",
  "edit",
];

const strip = (text) => text.replace(/\x1b\[[0-9;]*m/g, "").replace(/\x1b\]8;;[^\x07]*\x07/g, "");
const widest = (text) => Math.max(...strip(text).split("\n").map(visibleWidth));

async function run() {
  testEveryScreenFits();
  testFillsWideTerminal();
  testShortWindows();
  testWidthTiers();
  testAsciiAndNoColor();
  testScreenContent();
  testStateCues();
  testWidgetEditor();
  testDepthIsRestored();
  testTabKeys();
  await testSettingsInteractions();
  await testAddPosition();
  await testPreviewControls();
  await testModernUiPolish();
}

// Numbers, badges and the preview title say what is a widget, what is in
// use and what is only previewed.
function testStateCues() {
  const main = strip(renderFrame({ config: defaultConfig() }));
  record(
    "only widgets are numbered, so the numbers match the widget count",
    /Your widgets · 7 widgets/.test(main) &&
      /\b7 🔄 +7d Reset Timer/.test(main) &&
      !/\b11 /.test(main)
  );

  const long = WIDGET_CATALOG.filter((widget) => widget.summary.split(" ").length > 6);
  const wide = strip(renderFrame({ config: defaultConfig(), columns: 160 }));
  record(
    "the lists show each widget's summary (six words at most), the details its description",
    !long.length &&
      /VCS Branch +branch, changes and ahead\/behind/.test(main) &&
      !/marked when there are uncommitted changes/.test(main) &&
      /The model in use\./.test(wide),
    long.map((widget) => widget.id).join(", ")
  );

  const presets = strip(renderFrame({ config: defaultConfig(), screen: "presets", columns: 160 }));
  const same = strip(renderFrame({ config: defaultConfig(), screen: "presets" }));
  record(
    "the preset matching the widgets is marked current, and its rows show the widget icons",
    /Default\S* +● current/.test(presets) &&
      /Minimal/.test(presets) &&
      /🤖 Model · 💾 Context Bar/.test(presets)
  );
  const costEdit = strip(
    renderFrame({
      config: { ...defaultConfig(), widgets: [{ id: "cost", budget: 5 }] },
      screen: "edit",
      columns: 160,
    })
  );
  const costNoBudgetEdit = strip(
    renderFrame({
      config: { ...defaultConfig(), widgets: [{ id: "cost" }] },
      screen: "edit",
      columns: 160,
    })
  );
  record(
    "the edit screen exposes Budget display, Show above, and budget-gated Overage buffer for cost",
    /Budget display/.test(costEdit) &&
      /used \(default\)/.test(costEdit) &&
      /Overage buffer/.test(costEdit) &&
      !/Overage buffer/.test(costNoBudgetEdit) &&
      /Show above/.test(costEdit) &&
      /always/.test(costEdit)
  );
  record(
    "the preview title says when it shows a preset, theme or layout that isn't applied",
    !/preview, enter to apply/.test(same) &&
      /preset preview, enter to apply/.test(
        strip(renderFrame({ config: defaultConfig(), screen: "presets", cursor: 1 }))
      ) &&
      /theme preview, enter to apply/.test(
        strip(renderFrame({ config: defaultConfig(), screen: "themes", cursor: 3 }))
      ) &&
      !/preview, enter to apply/.test(
        strip(renderFrame({ config: defaultConfig(), screen: "themes", cursor: 0 }))
      )
  );

  // Each layout's details: three lines under 90 columns, a blank line between them.
  const layoutDetails = [0, 1, 2].map((cursor) => {
    const frame = strip(
      renderFrame({ config: defaultConfig(), screen: "layout", cursor, columns: 200 })
    );
    const rows = frame.split("\n");
    const top = rows.findIndex((line) => /╮ ╭─ /.test(line));
    const bottom = rows.findIndex((line, i) => i > top && /╰/.test(line));
    return rows
      .slice(top + 1, bottom)
      .map((line) => line.slice(line.indexOf("│ │") + 4, -1).trim());
  });
  record(
    "each layout's details are three lines under 90 columns, separated by blank lines",
    layoutDetails.every(
      (panel) =>
        panel.length === 5 &&
        [0, 2, 4].every((i) => panel[i].length > 0 && panel[i].length <= 90) &&
        [1, 3].every((i) => panel[i] === "")
    ),
    JSON.stringify(layoutDetails)
  );

  const themes = strip(renderFrame({ config: defaultConfig(), screen: "themes", columns: 160 }));
  record(
    "the theme details show a sample of the editor in that theme",
    /SAMPLE/.test(themes) &&
      /Selected item/.test(themes) &&
      /● ok +● caution +● danger/.test(themes)
  );
}

function testWidgetEditor() {
  const widgets = [
    { id: "model", short: true },
    { id: "fiveHourBar", warn: 25 },
    { id: "fiveHourReset" },
    { id: "customText", text: "Prod" },
    { id: "exec", cmd: "echo hi" },
  ];
  const config = { ...defaultConfig(), widgets };
  const edit = (editIndex, extra = {}) =>
    strip(renderFrame({ config, screen: "edit", editIndex, columns: 160, ...extra }));

  // A selected label sits between the pill's round ends, hence the `.?`.
  const model = edit(0);
  // Color, Label, Label text and Icon come first on every widget.
  const bar = edit(1, { cursor: 4 });
  const labelText = edit(0, { cursor: 2 });
  const icon = edit(0, { cursor: 3 });
  const typedIcon = edit(0, { cursor: 3, textInput: "🔋" });
  const cwd = strip(
    renderFrame({
      config: { ...defaultConfig(), widgets: [{ id: "cwd" }] },
      screen: "edit",
      editIndex: 0,
      cursor: 4,
      columns: 160,
    })
  );
  const maxWidth = strip(
    renderFrame({
      config: { ...defaultConfig(), widgets: [{ id: "model" }] },
      screen: "edit",
      editIndex: 0,
      cursor: 5,
      columns: 160,
    })
  );
  const showBelow = edit(1, { cursor: 7 });
  const context = strip(
    renderFrame({
      config: { ...defaultConfig(), widgets: [{ id: "contextPct" }] },
      screen: "edit",
      editIndex: 0,
      cursor: 7,
      columns: 160,
    })
  );
  record(
    "Enter on a widget opens its options, with the values it has set",
    /Edit · 🤖 Model/.test(model) &&
      /Short name.? +● on/.test(model) &&
      /Color.? +theme default/.test(model) &&
      /Caution at.? +25%/.test(bar) &&
      /Danger at.? +default \(10%\)/.test(bar) &&
      /Pace marker/.test(bar) &&
      /Meter.? +default \(pips\)/.test(bar) &&
      /Format.? +countdown/.test(edit(2)) &&
      /Text.? +Prod/.test(edit(3)) &&
      /Command.? +echo hi/.test(edit(4))
  );
  record(
    "configure offers a label text and an icon after Label, with their defaults",
    /Label text.? +default \(Model\)/.test(labelText) &&
      /Icon.? +default \(🤖\)/.test(labelText) &&
      /up to 20 columns/.test(labelText) &&
      /one emoji or up to two characters/.test(icon) &&
      /Icon.? +🔋/.test(typedIcon) &&
      !/Label text/.test(edit(3)) &&
      !/Label text/.test(edit(4))
  );
  const contextLimit = strip(
    renderFrame({
      config: { ...defaultConfig(), widgets: [{ id: "contextPct", compactionLimit: 256_000 }] },
      screen: "edit",
      editIndex: 0,
      cursor: 8,
      columns: 160,
    })
  );
  record(
    "configure shows the quota and context visibility options and help",
    /Show below.? +always/.test(showBelow) &&
      /this share or less is left/.test(showBelow) &&
      /Show above.? +always/.test(context) &&
      /this share or more is used/.test(context) &&
      /Compaction limit.? +256\.0K/.test(contextLimit) &&
      /soft token ceiling/.test(contextLimit)
  );
  record(
    "the editor explains the selected option and draws the widget with it",
    /╭─ Caution at ─/.test(bar) && /share left/.test(bar) && /PREVIEW/.test(bar)
  );
  record(
    "configure shows cwd depth and per-widget max width options and help",
    /Folder depth.? +full path/.test(cwd) &&
      /Keeps the root and last folders/.test(cwd) &&
      /Max width.? +no limit/.test(maxWidth) &&
      /Limits the displayed value/.test(maxWidth)
  );
  const fullIdx = widgetEditFields({ id: "sessionId" }).findIndex((f) => f.key === "full");
  const sessionIdOff = strip(
    renderFrame({
      config: { ...defaultConfig(), widgets: [{ id: "sessionId" }] },
      screen: "edit",
      editIndex: 0,
      cursor: fullIdx,
      columns: 160,
    })
  );
  const sessionIdOn = strip(
    renderFrame({
      config: { ...defaultConfig(), widgets: [{ id: "sessionId", full: true }] },
      screen: "edit",
      editIndex: 0,
      cursor: fullIdx,
      columns: 160,
    })
  );
  record(
    "configure edit screen renders sessionId Full ID toggle, help, and short vs full preview",
    fullIdx >= 0 &&
      /Edit · 🧵 Session ID/.test(sessionIdOff) &&
      /Label text.? +default \(Session ID\)/.test(sessionIdOff) &&
      /Icon.? +default \(🧵\)/.test(sessionIdOff) &&
      /Full ID.? +○ off/.test(sessionIdOff) &&
      /first 8 columns/.test(sessionIdOff) &&
      /Max width.? +no limit/.test(sessionIdOff) &&
      sessionIdOff.includes("a1b2c3d4") &&
      !sessionIdOff.includes("a1b2c3d4-e5f6") &&
      /Full ID.? +● on/.test(sessionIdOn) &&
      sessionIdOn.includes("a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d"),
    JSON.stringify({ fullIdx, sessionIdOff, sessionIdOn }).slice(0, 600)
  );
  record(
    "typing into a text option shows the text and keeps q for typing",
    /Text.? +Prodx/.test(edit(3, { cursor: 2, textInput: "Prodx" })) &&
      /enter.? +keep/.test(edit(3, { cursor: 2, textInput: "Prodx" })) &&
      isQuitKey({ name: "q" }, false) &&
      !isQuitKey({ name: "q" }, true)
  );
}

// The configurator redraws the whole screen: a line wider than the terminal
// would wrap, and a frame taller than it would scroll, pushing everything out
// of place.
const SIZES = [
  [60, 16],
  [60, 20],
  [80, 24],
  [100, 30],
  [140, 30],
  [160, 40],
  [220, 50],
];

function testEveryScreenFits() {
  const overflows = [];
  const full = applyPreset(defaultConfig(), "full");

  for (const screen of SCREENS) {
    for (const [columns, rows] of SIZES) {
      for (const ascii of [false, true]) {
        const cursors =
          screen === "settings"
            ? [
                0,
                1,
                2,
                3,
                settingIdx("meterStyle"),
                settingIdx("sensitivity"),
                settingIdx("maxWidth"),
                settingIdx("quotaMode"),
                settingIdx("overflow"),
              ]
            : [0, 12];
        for (const cursor of cursors) {
          const out = renderFrame({ config: { ...full, ascii }, screen, columns, rows, cursor });
          const height = out.split("\n").length;
          if (widest(out) > columns - 1 || height > rows - 1) {
            const size = `${columns}x${rows}${ascii ? "/ascii" : ""}@${cursor}`;
            overflows.push(`${screen} ${size}: ${widest(out)} wide, ${height} tall`);
          }
        }
      }
    }
  }
  for (const [columns, rows] of SIZES) {
    for (const ascii of [false, true]) {
      const helpOut = renderFrame({
        config: { ...full, ascii },
        screen: "main",
        columns,
        rows,
        showHelp: true,
      });
      const helpHeight = helpOut.split("\n").length;
      if (widest(helpOut) > columns - 1 || helpHeight > rows - 1) {
        overflows.push(
          `help ${columns}x${rows}${ascii ? "/ascii" : ""}: ${widest(helpOut)} wide, ${helpHeight} tall`
        );
      }
    }
  }

  record(
    "every configurator screen fits windows from 60x16 to 220x50",
    !overflows.length,
    overflows.join(", ")
  );
}

// No upper limit: on a wide terminal the panels reach the right edge.
function testFillsWideTerminal() {
  const out = renderFrame({ config: defaultConfig(), columns: 220 });
  record("the configurator fills a 220-column terminal", widest(out) === 219, `${widest(out)}`);
}

function testShortWindows() {
  const tall = strip(renderFrame({ config: defaultConfig(), rows: 50 }));
  const short = strip(renderFrame({ config: defaultConfig(), rows: 24 }));
  record(
    "a short window drops the preview prompt cue and blank line before the list scrolls",
    /│ +› _/.test(tall) &&
      !/│ +› _/.test(short) &&
      /7d Reset Timer/.test(short) &&
      !/\d+ more/.test(short)
  );

  // Each screen gets just enough rows to show its whole list without
  // compacting the header: Settings has one row more than Widgets shows.
  const header = (columns, screen = "main", rows = 30) =>
    strip(renderFrame({ config: defaultConfig(), screen, columns, rows }))
      .split("\n")
      .slice(0, 4);
  // At 120 columns the panels are 119 wide; brand + breathing line + tabs sit
  // at the same rows across Widgets and Settings, with Star on GitHub (g) and ? Help right-aligned.
  const [brand, blank, tabs] = header(120, "main");
  const [settingsBrand, settingsBlank, settingsTabs] = header(120, "settings", 31);
  const narrowTabs = header(60)[2];
  record(
    "the airy header separates brand and tabs with a blank line and aligns Star (g) and ? Help at the right end",
    /Star on GitHub g.?$/.test(brand) &&
      visibleWidth(brand) === 118 &&
      blank === "" &&
      /\? Help.?$/.test(tabs) &&
      visibleWidth(tabs) === 118 &&
      !/\? Help/.test(narrowTabs) &&
      /Star on GitHub g.?$/.test(settingsBrand) &&
      settingsBlank === "" &&
      /\? Help.?$/.test(settingsTabs)
  );

  const first = strip(renderFrame({ config: defaultConfig(), screen: "add", rows: 24 }));
  const middle = strip(
    renderFrame({ config: defaultConfig(), screen: "add", rows: 24, cursor: 20 })
  );
  const last = strip(renderFrame({ config: defaultConfig(), screen: "add", rows: 24, cursor: 99 }));
  record(
    "a long list scrolls inside its panel with a scrollbar thumb and counts rows out of view",
    /↓ \d+ more ─╯/.test(first) &&
      !/↑ \d+ more/.test(first) &&
      /↑ \d+ more ─╮/.test(middle) &&
      /↓ \d+ more ─╯/.test(middle) &&
      /▎ /.test(middle) &&
      /┃/.test(middle) &&
      /New Line/.test(last) &&
      !/↓ \d+ more/.test(last)
  );

  const kept = strip(
    renderFrame({ config: defaultConfig(), screen: "add", rows: 24, scroll: 5, cursor: 7 })
  );
  record("moving the cursor within the visible rows keeps the scroll", /↑ 5 more/.test(kept));
}

// The column where each row's description starts, for the given labels.
function descriptionColumns(out, labels) {
  const columns = [];
  for (const line of strip(out).split("\n")) {
    for (const label of labels) {
      const match = line.match(new RegExp(`${label}[ \\ue0b4] +\\S`));
      if (match) {
        columns.push(visibleWidth(line.slice(0, match.index + match[0].length - 1)));
      }
    }
  }
  return columns;
}

function testWidthTiers() {
  const labels = ["Model", "Context Bar", "VCS Branch", "5h Remaining Bar"];
  const medium = descriptionColumns(renderFrame({ config: defaultConfig(), columns: 100 }), labels);
  record(
    "from 80 columns the descriptions line up in one column",
    medium.length === labels.length && new Set(medium).size === 1,
    medium.join(",")
  );

  const wide = strip(renderFrame({ config: defaultConfig(), columns: 112 }));
  const narrow = strip(renderFrame({ config: defaultConfig(), columns: 107 }));
  record(
    "from 108 columns a details panel shows the selected item next to the list",
    /╮ ╭─ 🤖 Model ─/.test(wide) &&
      /The model in use\./.test(wide) &&
      /IN PRESETS/.test(wide) &&
      /\ue0b6Default\ue0b4/.test(wide) &&
      !/IN PRESETS/.test(narrow)
  );

  const top = wide.split("\n").find((line) => line.includes("╮ ╭─"));
  const [left, right] = top.split("╮ ").map(visibleWidth);
  record(
    "the list and the details panel share a wide window evenly, with the widget drawn alone",
    Math.abs(left + 1 - right) <= 1 &&
      (wide.match(/Gemini 4 Hydrogen \(High\)/g) || []).length >= 2 &&
      /Lines layout/.test(wide) &&
      /the model in use/.test(wide),
    `${left + 1} / ${right}`
  );

  const presets = strip(renderFrame({ config: defaultConfig(), screen: "presets", columns: 160 }));
  const themes = strip(renderFrame({ config: defaultConfig(), screen: "themes", columns: 160 }));
  record(
    "the details panel lists a preset's rows and a theme's colors",
    /1 {2}🤖 Model · 💾 Context Bar · 🌿 VCS Branch/.test(presets) &&
      /2 {2}⏳ 5h Remaining Bar/.test(presets) &&
      /Caution +\ue0b4 +#[0-9a-f]{6}/.test(themes)
  );

  const widgets = [{ id: "exec", cmd: "echo \x1b[31mhi" }];
  const exec = strip(renderFrame({ config: { ...defaultConfig(), widgets }, columns: 160 }));
  record(
    "the details panel shows a widget's options without control characters",
    /cmd: echo hi/.test(exec) && !/31m/.test(exec) && /previews here show \[cmd\]/.test(exec)
  );
}

function testAsciiAndNoColor() {
  const nonAscii = [];
  const colored = [];

  for (const screen of SCREENS) {
    const config = { ...defaultConfig(), ascii: true };
    const out = strip(renderFrame({ config, screen, columns: 60, color: "none" }));
    const found = out.match(/[^\x00-\x7f]/g);
    if (found) {
      nonAscii.push(`${screen}: ${[...new Set(found)].join("")}`);
    }

    const plain = renderFrame({ config: defaultConfig(), screen, color: "none" });
    if (/\x1b\[[34]8;/.test(plain)) {
      colored.push(screen);
    }
  }

  for (const cursor of [
    0,
    1,
    2,
    3,
    settingIdx("meterStyle"),
    settingIdx("sensitivity"),
    settingIdx("maxWidth"),
  ]) {
    const out = strip(
      renderFrame({
        config: { ...defaultConfig(), ascii: true, gradient: "sunset" },
        screen: "settings",
        cursor,
        columns: 160,
        color: "none",
      })
    );
    const found = out.match(/[^\x00-\x7f]/g);
    if (found) {
      nonAscii.push(`settings@${cursor}: ${[...new Set(found)].join("")}`);
    }

    const plain = renderFrame({
      config: { ...defaultConfig(), gradient: "sunset" },
      screen: "settings",
      cursor,
      columns: 160,
      color: "none",
    });
    if (/\x1b\[[34]8;/.test(plain)) {
      colored.push(`settings@${cursor}`);
    }
  }

  record("ASCII mode draws every screen in plain ASCII", !nonAscii.length, nonAscii.join("; "));
  record(
    "no-color mode draws every screen without color codes",
    !colored.length,
    colored.join(", ")
  );
}

function testScreenContent() {
  const main = strip(renderFrame({ config: defaultConfig() }));
  record(
    "main screen shows the brand, tabs, widgets, live preview and keys",
    /agy-powerline {2}v\d/.test(main) &&
      /Widgets.*Presets.*Themes.*Layout.*Powerline.*Settings.*Usage/.test(main) &&
      /Your widgets · 7 widgets/.test(main) &&
      /flex space/.test(main) &&
      /Live preview/.test(main) &&
      /save & quit/.test(main) &&
      !/● emojis/.test(main) &&
      !/emojis e/.test(main)
  );

  const settings = strip(
    renderFrame({ config: defaultConfig(), screen: "settings", columns: 160 })
  );
  record(
    "settings screen shows bar-wide options, values and details instead of preview chips",
    /Bar language.? +English \(en\)/.test(settings) &&
      /Clock format.? +auto \(locale\)/.test(settings) &&
      /Reset format.? +countdown/.test(settings) &&
      /Bar gradient.? +off/.test(settings) &&
      /Emojis.? +● on/.test(settings) &&
      /Minimalist mode.? +○ off/.test(settings) &&
      /Quota pace marker.? +● on/.test(settings) &&
      /Warning sensitivity.? +default/.test(settings) &&
      /Alert blink.? +○ off/.test(settings) &&
      /Space between rows.? +○ off/.test(settings) &&
      /Max bar width.? +full/.test(settings) &&
      /ASCII mode.? +○ off/.test(settings) &&
      /English \(en\)/.test(settings) &&
      /toggle \/ cycle/.test(settings)
  );

  const clockDetails = strip(
    renderFrame({ config: defaultConfig(), screen: "settings", cursor: 1, columns: 160 })
  );
  const resetDetails = strip(
    renderFrame({ config: defaultConfig(), screen: "settings", cursor: 2, columns: 160 })
  );
  const gradientDetails = strip(
    renderFrame({
      config: { ...defaultConfig(), gradient: "#ff5f6d-#ffc371" },
      screen: "settings",
      cursor: 3,
      columns: 160,
    })
  );
  const sensitivityCustom = strip(
    renderFrame({
      config: {
        ...defaultConfig(),
        thresholds: { quotaWarn: 25, quotaCrit: 12, contextWarn: 65, contextCrit: 85 },
      },
      screen: "settings",
      cursor: settingIdx("sensitivity"),
      columns: 160,
    })
  );
  const meterStyleDetails = strip(
    renderFrame({
      config: { ...defaultConfig(), meterStyle: "squares" },
      screen: "settings",
      cursor: settingIdx("meterStyle"),
      columns: 160,
    })
  );
  const maxWidthCustom = strip(
    renderFrame({
      config: { ...defaultConfig(), maxWidth: 110 },
      screen: "settings",
      cursor: settingIdx("maxWidth"),
      columns: 160,
    })
  );
  const alignmentDetails = strip(
    renderFrame({
      config: { ...defaultConfig(), alignment: "center" },
      screen: "settings",
      cursor: settingIdx("alignment"),
      columns: 160,
    })
  );
  const quotaModeDetails = strip(
    renderFrame({
      config: { ...defaultConfig(), quotaMode: "used" },
      screen: "settings",
      cursor: settingIdx("quotaMode"),
      columns: 160,
    })
  );
  const overflowDetails = strip(
    renderFrame({
      config: { ...defaultConfig(), overflow: "wrap" },
      screen: "settings",
      cursor: settingIdx("overflow"),
      columns: 160,
    })
  );
  record(
    "settings details panel explains clock format, reset format, gradient, meterStyle, sensitivity, maxWidth, alignment, quotaMode and overflow options",
    /● auto \(locale\)/.test(clockDetails) &&
      /○ 24h/.test(clockDetails) &&
      /○ 12h/.test(clockDetails) &&
      /● countdown +2hr 47m/.test(resetDetails) &&
      /○ time +6:33pm/.test(resetDetails) &&
      /○ both +6:33pm \(2hr 47m\)/.test(resetDetails) &&
      /Bar gradient.? +custom \(#ff5f6d-#ffc371\)/.test(gradientDetails) &&
      /● custom \(#ff5f6d-#ffc371\)/.test(gradientDetails) &&
      /Aurora/.test(gradientDetails) &&
      /Meter style.? +squares/.test(meterStyleDetails) &&
      /● squares/.test(meterStyleDetails) &&
      /■■■■■□□□□□/.test(meterStyleDetails) &&
      /Warning sensitivity.? +custom/.test(sensitivityCustom) &&
      /Active: quota 25% \/ 12% left, context 65% \/ 85% used/.test(sensitivityCustom) &&
      /● custom +quota 25%\/12%, context 65%\/85%/.test(sensitivityCustom) &&
      /Max bar width.? +110 cols \(custom\)/.test(maxWidthCustom) &&
      /○ full \(no cap\)/.test(maxWidthCustom) &&
      /● 110 cols \(custom\)/.test(maxWidthCustom) &&
      /Row alignment.? +center/.test(alignmentDetails) &&
      /○ left/.test(alignmentDetails) &&
      /● center/.test(alignmentDetails) &&
      /○ spread/.test(alignmentDetails) &&
      /Quota display.? +used/.test(quotaModeDetails) &&
      /○ remaining +72\.0% rem/.test(quotaModeDetails) &&
      /● used +28\.0% used/.test(quotaModeDetails) &&
      /Row overflow.? +wrap/.test(overflowDetails) &&
      /○ fit/.test(overflowDetails) &&
      /● wrap/.test(overflowDetails)
  );

  const search = strip(renderFrame({ config: defaultConfig(), screen: "add", search: "quo" }));
  record(
    "add screen filters widgets by the search text",
    /Tightest Quota/.test(search) && !/Context Bar/.test(search)
  );

  const presets = strip(renderFrame({ config: defaultConfig(), screen: "presets", cursor: 1 }));
  record(
    "presets screen previews the hovered preset",
    /Compact/.test(presets) && /Quota: 7d/.test(presets)
  );

  const ok = strip(renderFrame({ config: defaultConfig(), flash: "Saved" }));
  const warn = strip(renderFrame({ config: defaultConfig(), flash: "⚠ At most 8 glyphs" }));
  record(
    "messages show as a success or a warning toast",
    /✓ Saved/.test(ok) && /⚠ At most 8 glyphs/.test(warn) && !/⚠ ⚠/.test(warn)
  );

  const empty = strip(renderFrame({ config: defaultConfig(), widgets: [] }));
  record("an empty widget list invites adding one", /Press a to add your first widget/.test(empty));
}

// Drawing a frame must not change how the bar renders afterwards.
function testDepthIsRestored() {
  const before = renderStatusline(sampleData(), defaultConfig());
  renderFrame({ config: defaultConfig(), color: "none" });
  const after = renderStatusline(sampleData(), defaultConfig());
  record("drawing a configurator frame leaves the bar's colors unchanged", before === after);
}

function testTabKeys() {
  const right = { name: "right" };
  const left = { name: "left" };
  record(
    "right arrow and Tab move to the next tab, wrapping around",
    tabAfter("main", right) === "presets" &&
      tabAfter("presets", { name: "tab" }) === "themes" &&
      tabAfter("powerline", right) === "settings" &&
      tabAfter("settings", right) === "usage" &&
      tabAfter("usage", right) === "main"
  );
  record(
    "left arrow and Shift+Tab move to the previous tab, wrapping around",
    tabAfter("themes", left) === "presets" &&
      tabAfter("layout", { name: "tab", shift: true }) === "themes" &&
      tabAfter("main", left) === "usage"
  );
  record(
    "a tab's letter opens it from any tab, and does nothing on its own tab",
    tabAfter("main", { name: "t" }) === "themes" &&
      tabAfter("presets", { name: "w" }) === "main" &&
      tabAfter("powerline", { name: "o" }) === "presets" &&
      tabAfter("main", { name: "i" }) === "settings" &&
      tabAfter("main", { name: "u" }) === "usage" &&
      tabAfter("main", { name: "w" }) === null &&
      tabAfter("main", { name: "p", ctrl: true }) === null
  );
  record(
    "sub-screens keep their letters for typing",
    tabAfter("add", { name: "t" }) === null && tabAfter("glyphs", { name: "o" }) === null
  );
  record(
    "sub-screens keep the arrows, and other keys never switch tabs",
    tabAfter("add", right) === null &&
      tabAfter("customTheme", left) === null &&
      tabAfter("glyphs", right) === null &&
      tabAfter("main", { name: "up" }) === null
  );
}

async function runConfigureKeys(initialConfig, keys) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-tui-settings-"));
  const configPath = path.join(dir, "statusline.config.json");
  fs.writeFileSync(configPath, JSON.stringify(initialConfig, null, 2));

  const stdin = new PassThrough();
  const stdout = new PassThrough();
  stdin.isTTY = true;
  stdin.setRawMode = () => {};
  stdout.isTTY = true;
  stdout.columns = 160;
  stdout.rows = 40;

  let output = "";
  const frames = [];
  stdout.on("data", (chunk) => {
    output += chunk.toString("utf8");
  });

  try {
    const done = configureCommand({ stdin, stdout, configDir: dir });
    await new Promise((r) => setImmediate(r));
    for (const seq of keys) {
      const before = output.length;
      stdin.write(seq);
      await new Promise((r) => setImmediate(r));
      frames.push(strip(output.slice(before)));
    }
    stdin.write("q");
    await done;
    const saved = JSON.parse(fs.readFileSync(configPath, "utf8"));
    return { saved, frames };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Add (a) puts the new widget after the selected one, wherever the Add list's
// own cursor was, and Esc leaves the selection where it was.
async function testAddPosition() {
  const DOWN = "\x1b[B";
  const widgets = [{ id: "model" }, { id: "plan" }, { id: "sandbox" }, { id: "project" }];
  const ids = (config) => config.widgets.map((w) => w.id).join(",");

  const added = await runConfigureKeys({ widgets }, [DOWN, DOWN, "a", ..."weeklyreset", "\r"]);
  record(
    "Add inserts the picked widget after the selected one, not after the Add list's row",
    ids(added.saved).startsWith("model,plan,sandbox,weeklyReset,project")
  );

  const listMoved = await runConfigureKeys({ widgets }, [DOWN, "a", DOWN, DOWN, DOWN, "\r"]);
  const listIds = ids(listMoved.saved).split(",");
  record(
    "moving down the Add list doesn't change where the widget goes",
    listIds.length === 5 &&
      listIds.slice(0, 2).join(",") === "model,plan" &&
      listIds[3] === "sandbox"
  );

  // A lone ESC through stdin waits on readline's escape timeout, so drive the
  // screen directly.
  const state = createState({ config: { widgets }, cursor: 3 });
  openAdd(state);
  onAdd(state, { name: "down" });
  onAdd(state, { name: "down" });
  onAdd(state, { name: "escape" });
  record(
    "Esc from Add puts the cursor back on the selected widget",
    state.screen === "main" && state.cursor === 3
  );
}

async function testSettingsInteractions() {
  const DOWN = "\x1b[B";

  // #208: Clock format cycles auto -> 24h -> 12h and resets to auto with x.
  const clockCycle = await runConfigureKeys(
    {
      widgets: [{ id: "clock" }, { id: "fiveHourReset", format: "time" }],
      clock: { hour12: null, timeZone: "UTC", locale: "" },
    },
    ["i", DOWN, "\r", "\r"]
  );
  const clock24Preview = clockCycle.frames[2] || "";
  const clock12Preview = clockCycle.frames[3] || "";
  const clockReset = await runConfigureKeys(
    { clock: { hour12: false, timeZone: "UTC", locale: "" } },
    ["i", DOWN, "x"]
  );
  record(
    "Settings Clock format cycles auto -> 24h -> 12h, updates preview, and resets on x",
    clockCycle.saved.clock.hour12 === true &&
      clockCycle.saved.clock.timeZone === "UTC" &&
      /\b\d{2}:\d{2}\b/.test(clock24Preview) &&
      /\b\d{1,2}:\d{2}(am|pm)\b/.test(clock12Preview) &&
      clockReset.saved.clock.hour12 === null &&
      clockReset.saved.clock.timeZone === "UTC"
  );

  // #212: Reset format cycles countdown -> time -> both and resets to countdown on x.
  const rfSteps = ["i", DOWN, DOWN];
  const rfToTime = await runConfigureKeys(
    { widgets: [{ id: "fiveHourReset" }], clock: { timeZone: "UTC", hour12: true, locale: "" } },
    [...rfSteps, "\r"]
  );
  const rfToBoth = await runConfigureKeys({}, [...rfSteps, "\r", "\r"]);
  const rfReset = await runConfigureKeys({ resetFormat: "both" }, [...rfSteps, "x"]);
  record(
    "Settings Reset format cycles countdown -> time -> both, updates preview, and resets on x",
    rfToTime.saved.resetFormat === "time" &&
      /\b\d{1,2}:\d{2}(am|pm)\b/.test(rfToTime.frames[3] || "") &&
      rfToBoth.saved.resetFormat === "both" &&
      rfReset.saved.resetFormat === "countdown"
  );

  // #209: Bar gradient cycles off + built-in presets while preserving custom hex gradient.
  const customGrad = "#ff5f6d-#ffc371";
  const gradSteps = ["i", ...Array(3).fill(DOWN)];
  // From custom -> off -> all presets -> back to custom.
  const toAurora = await runConfigureKeys({ gradient: customGrad }, [...gradSteps, "\r", "\r"]);
  const backToCustom = await runConfigureKeys({ gradient: customGrad }, [
    ...gradSteps,
    ...Array(GRADIENT_ORDER.length + 2).fill("\r"),
  ]);
  const gradReset = await runConfigureKeys({ gradient: "sunset" }, [...gradSteps, "x"]);
  record(
    "Settings Bar gradient cycles presets, preserves custom gradient in cycle, and resets to off",
    toAurora.saved.gradient === GRADIENT_ORDER[0] &&
      backToCustom.saved.gradient === customGrad &&
      gradReset.saved.gradient === undefined
  );

  // #213: Warning sensitivity keeps custom values untouched until cycled, and preserves blink.
  const customThresholds = {
    quotaWarn: 25,
    quotaCrit: 12,
    contextWarn: 65,
    contextCrit: 85,
    blink: true,
  };
  const sensDown = Array(settingIdx("sensitivity")).fill(DOWN);
  const keepCustom = await runConfigureKeys({ thresholds: customThresholds }, ["i", ...sensDown]);
  const toEarly = await runConfigureKeys({ thresholds: customThresholds }, [
    "i",
    ...sensDown,
    "\r",
    "\r",
  ]);
  const resetSens = await runConfigureKeys(
    { thresholds: { quotaWarn: 40, quotaCrit: 20, contextWarn: 60, contextCrit: 80, blink: true } },
    ["i", ...sensDown, "x"]
  );
  record(
    "Settings Warning sensitivity preserves custom thresholds and blink, cycles presets, and resets",
    keepCustom.saved.thresholds.quotaWarn === 25 &&
      keepCustom.saved.thresholds.contextCrit === 85 &&
      toEarly.saved.thresholds.quotaWarn === 40 &&
      toEarly.saved.thresholds.quotaCrit === 20 &&
      toEarly.saved.thresholds.contextWarn === 60 &&
      toEarly.saved.thresholds.contextCrit === 80 &&
      toEarly.saved.thresholds.blink === true &&
      resetSens.saved.thresholds.quotaWarn === 30 &&
      resetSens.saved.thresholds.contextCrit === 90 &&
      resetSens.saved.thresholds.blink === true
  );

  // #210: Max bar width cycles full -> 100 -> 120 -> 140 -> 160 -> full and resets on x.
  const mwSteps = ["i", ...Array(settingIdx("maxWidth")).fill(DOWN)];
  const mwTo100 = await runConfigureKeys({}, [...mwSteps, "\r"]);
  const mwTo120 = await runConfigureKeys({ maxWidth: 100 }, [...mwSteps, "\r"]);
  const mwCustomToFull = await runConfigureKeys({ maxWidth: 110 }, [...mwSteps, "\r"]);
  const mwReset = await runConfigureKeys({ maxWidth: 140 }, [...mwSteps, "x"]);
  record(
    "Settings Max bar width cycles presets and resets to full on x",
    mwTo100.saved.maxWidth === 100 &&
      mwTo120.saved.maxWidth === 120 &&
      mwCustomToFull.saved.maxWidth === undefined &&
      mwReset.saved.maxWidth === undefined
  );

  // #214: Row alignment cycles left -> center -> spread -> left and resets on x.
  const alignSteps = ["i", ...Array(settingIdx("alignment")).fill(DOWN)];
  const alignCenter = await runConfigureKeys({}, [...alignSteps, "\r"]);
  const alignSpread = await runConfigureKeys({ alignment: "center" }, [...alignSteps, "\r"]);
  const alignReset = await runConfigureKeys({ alignment: "spread" }, [...alignSteps, "x"]);
  const alignPreviewCenter = strip(alignCenter.frames[alignCenter.frames.length - 1] || "");
  const firstPreviewRow = alignPreviewCenter
    .split("\n")
    .find((line) => line.includes("Gemini") || line.includes("Claude"));
  const leadingPad = firstPreviewRow ? /^│\s{4,}/.test(firstPreviewRow) : false;
  record(
    "Settings Row alignment cycles left -> center -> spread, centers preview, and resets on x",
    alignCenter.saved.alignment === "center" &&
      alignSpread.saved.alignment === "spread" &&
      alignReset.saved.alignment === "left" &&
      leadingPad
  );

  // #211: Quota display cycles remaining -> used -> remaining, updates preview, and resets on x.
  const qmSteps = ["i", ...Array(settingIdx("quotaMode")).fill(DOWN)];
  const qmUsed = await runConfigureKeys({}, [...qmSteps, "\r"]);
  const qmBack = await runConfigureKeys({ quotaMode: "used" }, [...qmSteps, "\r"]);
  const qmReset = await runConfigureKeys({ quotaMode: "used" }, [...qmSteps, "x"]);
  const qmUsedPreview = strip(qmUsed.frames[qmUsed.frames.length - 1] || "");
  record(
    "Settings Quota display cycles remaining -> used, updates preview, and resets on x",
    qmUsed.saved.quotaMode === "used" &&
      /28\.0% used/.test(qmUsedPreview) &&
      qmBack.saved.quotaMode === "remaining" &&
      qmReset.saved.quotaMode === "remaining"
  );

  const zSteps = ["i", ...Array(settingIdx("zeroFiveHourWhenWeeklyEmpty")).fill(DOWN)];
  const zOn = await runConfigureKeys({}, [...zSteps, "\r"]);
  const zOff = await runConfigureKeys({ zeroFiveHourWhenWeeklyEmpty: true }, [...zSteps, "x"]);
  const zOnScreen = strip(zOn.frames[zOn.frames.length - 1] || "");
  record(
    "Settings Zero 5h when 7d is 0% toggles on and x resets to false",
    zOn.saved.zeroFiveHourWhenWeeklyEmpty === true &&
      /Zero 5h when 7d is 0%:\s+on/.test(zOnScreen) &&
      zOff.saved.zeroFiveHourWhenWeeklyEmpty === false
  );

  // #215: Row overflow cycles fit -> wrap -> fit and resets on x.
  const ovSteps = ["i", ...Array(settingIdx("overflow")).fill(DOWN)];
  const ovWrap = await runConfigureKeys({}, [...ovSteps, "\r"]);
  const ovBack = await runConfigureKeys({ overflow: "wrap" }, [...ovSteps, "\r"]);
  const ovReset = await runConfigureKeys({ overflow: "wrap" }, [...ovSteps, "x"]);
  record(
    "Settings Row overflow cycles fit -> wrap -> fit and resets on x",
    ovWrap.saved.overflow === "wrap" &&
      ovBack.saved.overflow === "fit" &&
      ovReset.saved.overflow === "fit"
  );

  // #247: Backspace in text input deletes whole grapheme clusters (ZWJ, skin tone, VS16, combining mark).
  const bsSteps = ["\r", DOWN, DOWN, "\r"];
  const afterOne = await runConfigureKeys(
    { widgets: [{ id: "customText", text: "a👩\u200d💻👍🏽❤️e\u0301" }] },
    [...bsSteps, "\x7f", "\r", "\x1b"]
  );
  const afterFour = await runConfigureKeys(
    { widgets: [{ id: "customText", text: "a👩\u200d💻👍🏽❤️e\u0301" }] },
    [...bsSteps, "\x7f", "\x7f", "\x7f", "\x7f", "\r", "\x1b"]
  );
  record(
    "Widget text Backspace deletes whole grapheme clusters",
    afterOne.saved.widgets[0].text === "a👩\u200d💻👍🏽❤️" && afterFour.saved.widgets[0].text === "a"
  );
}

async function testPreviewControls() {
  const alertConfig = {
    ...defaultConfig(),
    widgets: [{ id: "fiveHourPct" }, { id: "contextPct" }, { id: "mode" }, { id: "sandbox" }],
  };
  const wideRowConfig = {
    ...defaultConfig(),
    widgets: [{ id: "model" }, { id: "contextBar" }, { id: "git" }, { id: "title" }],
  };
  const normal = strip(renderFrame({ config: alertConfig, columns: 160 }));
  const alerts = strip(renderFrame({ config: alertConfig, columns: 160, scenario: "alerts" }));
  const agent = strip(renderFrame({ config: alertConfig, columns: 160, scenario: "agent" }));
  const wideBar = strip(renderFrame({ config: wideRowConfig, columns: 160 }));
  const narrowed = strip(renderFrame({ config: wideRowConfig, columns: 160, previewWidth: 60 }));

  const previewHeader = (frame) =>
    frame.split("\n").find((line) => /Live preview/.test(line)) || "";
  record(
    "preview scenario option renders alerts and agent & modes without changing default output",
    !/Near limits/.test(previewHeader(normal)) &&
      /Live preview .* · Near limits/.test(alerts) &&
      /91\.0%/.test(alerts) &&
      /8\.0% rem/.test(alerts) &&
      /Live preview .* · Agent & modes/.test(agent) &&
      /NORMAL/.test(agent) &&
      /sandbox \(net\)/.test(agent)
  );

  const parallelTasksConfig = { ...defaultConfig(), widgets: [{ id: "tasks", names: true }] };
  const parallelAgent = strip(
    renderFrame({ config: parallelTasksConfig, columns: 160, scenario: "agent" })
  );
  record(
    "agent preview scenario renders parallel subagent names when tasks.names is enabled",
    /research: Find where/.test(parallelAgent) && /review: Check the error/.test(parallelAgent)
  );

  const previewRow = (frame) => {
    const lines = frame.split("\n");
    const start = lines.findIndex((line) => /Live preview/.test(line));
    return lines.slice(start + 1).find((line) => /Gemini 4 Hydrogen/.test(line)) || "";
  };
  const fullPreviewRow = previewRow(wideBar);
  const narrowPreviewRow = previewRow(narrowed);
  record(
    "preview width override updates the preview header and fits the bar within the requested width",
    !/\b60 cols\b/.test(wideBar) &&
      /Live preview .* · 60 cols/.test(narrowed) &&
      /Fix the config loader/.test(fullPreviewRow) &&
      !/Fix the config loader/.test(narrowPreviewRow)
  );

  // Interactive keypresses: . / , cycle scenarios; - / + step preview width; typing in Add stays intact.
  const cycled = await runConfigureKeys(alertConfig, [".", ".", ",", "-", "-", "+", "+"]);
  const [toAlerts, toAgent, backAlerts, w120, w100, back120, backFull] = cycled.frames;
  record(
    "interactive , / . and - / + keys cycle preview scenario and width without altering saved config",
    /Preview scenario: Near limits/.test(toAlerts) &&
      /· Near limits/.test(toAlerts) &&
      /Preview scenario: Agent & modes/.test(toAgent) &&
      /· Near limits/.test(backAlerts) &&
      /Preview width: 120 cols/.test(w120) &&
      /· 120 cols/.test(w120) &&
      /Preview width: 100 cols/.test(w100) &&
      /· 100 cols/.test(w100) &&
      /Preview width: 120 cols/.test(back120) &&
      /Preview width: full panel/.test(backFull) &&
      !/\bcols\b/.test(backFull) &&
      cycled.saved.widgets.length === alertConfig.widgets.length
  );

  const searchKeys = await runConfigureKeys(alertConfig, ["a", "-", ".", "\x7f", "\x7f", "\r"]);
  const addFrame = searchKeys.frames[2] || "";
  record(
    "typing - or . while filtering widgets in Add stays search input instead of switching preview",
    !/Preview width:/.test(addFrame) && !/Preview scenario:/.test(addFrame)
  );
}

async function testModernUiPolish() {
  const DOWN = "\x1b[B";

  // Row grouping, distinct OS vs RAM icons, uniform tab keys, and stage status pills.
  const mainFull = strip(renderFrame({ config: defaultConfig(), columns: 160 }));
  const mainOsRam = strip(
    renderFrame({
      config: { ...defaultConfig(), widgets: [{ id: "ram" }, { id: "lineBreak" }, { id: "os" }] },
      columns: 160,
    })
  );
  const mainAscii = strip(
    renderFrame({ config: { ...defaultConfig(), ascii: true }, columns: 160 })
  );
  record(
    "Your widgets groups rows visually and distinguishes OS and RAM icons",
    /ROW 1/.test(mainFull) &&
      /ROW 2/.test(mainFull) &&
      /ROW 1/.test(mainOsRam) &&
      /ROW 2/.test(mainOsRam) &&
      /-- Row 1 --/.test(mainAscii) &&
      /💻\s+RAM Usage/.test(mainOsRam) &&
      !/💻\s+Operating System/.test(mainOsRam)
  );

  // Connected pill-ended theme swatches, live filter match badge, full-row highlight, and modal scrim.
  const themeFiltered = strip(
    renderFrame({
      config: defaultConfig(),
      screen: "themes",
      columns: 120,
      search: "drac",
      filterActive: true,
    })
  );
  const selectedRowRaw = renderFrame({
    config: defaultConfig(),
    columns: 112,
    color: "truecolor",
  })
    .split("\n")
    .find((line) => strip(line).includes("▎") && strip(line).includes("Model"));
  const helpScrimRaw = renderFrame({
    config: defaultConfig(),
    columns: 112,
    rows: 28,
    showHelp: true,
    color: "truecolor",
  });
  record(
    "themes use connected color swatches and match counts, selected rows tint full width, and help modal dims its backdrop",
    /\ue0b6███\ue0b4/.test(themeFiltered) &&
      /1\/\d+/.test(themeFiltered) &&
      Boolean(selectedRowRaw && /\x1b\[48;2;/.test(selectedRowRaw)) &&
      /\x1b\[2m/.test(helpScrimRaw) &&
      /Keyboard & Mouse Shortcuts/.test(strip(helpScrimRaw))
  );

  record(
    "active and inactive tabs keep keycap hints and every tab shares help & quit footer keys",
    /Widgets w/.test(mainFull) &&
      ["presets", "themes", "layout", "powerline", "settings"].every((screen) => {
        const out = strip(renderFrame({ config: defaultConfig(), screen, columns: 160 }));
        return /\?.*all keys/.test(out) && /q.*save & quit/.test(out);
      })
  );

  // Stale OPTIONS hint gone, quick actions + multi-state mini-preview present.
  const quotaDetails = strip(renderFrame({ config: defaultConfig(), cursor: 4, columns: 160 }));
  record(
    "widget details show Enter customization hint, multi-state preview, and quick actions strip",
    !/docs\/configuration\.md/.test(quotaDetails) &&
      /Press Enter to customize/.test(quotaDetails) &&
      (/Near limits/.test(quotaDetails) || /Lines layout/.test(quotaDetails)) &&
      /enter Edit · ⇧↑↓ Reorder/.test(quotaDetails)
  );

  // Stage right-border status + light-theme truecolor background tinting with 256/none/ASCII fallback.
  const lightRaw = renderFrame({
    config: { ...defaultConfig(), theme: "light-paper" },
    columns: 120,
    color: "truecolor",
  });
  const light256 = renderFrame({
    config: { ...defaultConfig(), theme: "light-paper" },
    columns: 120,
    color: "256",
  });
  const lightPlain = renderFrame({
    config: { ...defaultConfig(), theme: "light-paper" },
    columns: 120,
    color: "none",
  });
  const lightAscii = renderFrame({
    config: { ...defaultConfig(), theme: "light-paper", ascii: true },
    columns: 120,
    color: "truecolor",
  });
  record(
    "Live preview shows stage status on its top border and tints truecolor canvas for light themes",
    /Scenario · Normal \(, \/ \.\) {2}Width · full \(- \/ \+\)/.test(strip(lightRaw)) &&
      lightRaw.includes("\x1b[48;2;245;245;240m") &&
      !light256.includes("\x1b[48;2;245;245;240m") &&
      !/\x1b\[[34]8;/.test(lightPlain) &&
      !lightAscii.includes("\x1b[48;2;245;245;240m")
  );

  // dark-mono healthy context renders gray (#c8c8c8) rather than fiveHour green (#73c991).
  const monoContext = renderStatusline(
    sampleData(),
    { ...defaultConfig(), theme: "dark-mono", layout: "lines", widgets: [{ id: "context" }] },
    { color: "truecolor", env: {} }
  );
  record(
    "dark-mono renders healthy Context Bar in context gray rather than fiveHour green",
    monoContext.includes("\x1b[38;2;200;200;200m") &&
      !monoContext.includes("\x1b[38;2;115;201;145m")
  );

  // Settings Meter style cycling & reset, Space in Edit, ? modal, / filter, and SGR mouse click/wheel.
  const msSteps = ["i", ...Array(settingIdx("meterStyle")).fill(DOWN)];
  const msPips = await runConfigureKeys({}, [...msSteps, "\r"]);
  const msReset = await runConfigureKeys({ meterStyle: "rings" }, [...msSteps, "x"]);
  const editSpace = await runConfigureKeys({ widgets: [{ id: "model" }] }, [
    "\r",
    ...Array(4).fill(DOWN),
    " ",
  ]);
  const helpFlow = await runConfigureKeys({}, ["?", "\x1b"]);
  const themeFilter = await runConfigureKeys({}, ["t", "/", "d", "r", "a", "c", "\r"]);
  const presetFilter = await runConfigureKeys({}, ["o", "/", "q", "u", "o", "\r"]);
  const mouseFlow = await runConfigureKeys({ widgets: [{ id: "model" }, { id: "cwd" }] }, [
    "\x1b[<65;10;12M", // wheel down -> cursor 1 (cwd)
    "\x1b[<0;18;3M", // left click Presets tab (row 3, col 18)
    "\x1b[<0;155;3M", // left click ? Help chip (row 3, right edge)
  ]);

  record(
    "Settings meterStyle cycles & resets, Space cycles Edit, ? shows help, / filters Themes & Presets, and SGR mouse navigates",
    msPips.saved.meterStyle === "pips" &&
      msReset.saved.meterStyle === undefined &&
      editSpace.saved.widgets[0].short === true &&
      /Keyboard & Mouse Shortcuts/.test(helpFlow.frames[0] || "") &&
      !/Keyboard & Mouse Shortcuts/.test(helpFlow.frames[1] || "") &&
      themeFilter.saved.theme === "dark-dracula" &&
      presetFilter.saved.widgets.some((w) => w.id === "fiveHourBar") &&
      /Working Directory/.test(mouseFlow.frames[0] || "") &&
      /Presets/.test(mouseFlow.frames[1] || "") &&
      /Keyboard & Mouse Shortcuts/.test(mouseFlow.frames[2] || "")
  );

  // Undo (z and Ctrl+Z) restores deleted widgets and reverts changes; clickable preview controls cycle scenario and width.
  const undoFlow = await runConfigureKeys({ widgets: [{ id: "model" }, { id: "cwd" }] }, [
    "x",
    "z",
    "x",
    "\x1a",
  ]);
  const clickPreview = await runConfigureKeys({ widgets: [{ id: "model" }, { id: "cwd" }] }, [
    "\x1b[<0;120;20M", // click Scenario on preview top border (row 20)
    "\x1b[<0;145;20M", // click Width on preview top border (row 20)
  ]);
  const usageView = strip(
    renderFrame({ config: defaultConfig(), screen: "usage", columns: 120, rows: 60 })
  );
  // Unused models are drawn whole in the theme's track (border) color.
  const usageTrack = themeColors(defaultConfig().theme).track.join(";");
  const usageIdleFaded = renderFrame({
    config: defaultConfig(),
    screen: "usage",
    columns: 120,
    rows: 60,
  }).includes(`\x1b[38;2;${usageTrack}m◆ Gemini 4 Carbon `);
  // `npx agy-powerline usage` prints the tab's panel line for line, only
  // without the frame, at a short and a long window.
  const usageCliMatches = [7, 90].every((days) => {
    const panel = strip(
      renderFrame({
        config: defaultConfig(),
        screen: "usage",
        columns: 120,
        rows: 200,
        usageDays: days,
      })
    )
      .split("\n")
      .filter((line) => line.startsWith("│ "))
      .map((line) =>
        line
          .slice(2)
          .replace(/ *[│┃]$/, "")
          .trimEnd()
      );
    const { formatUsageSummary } = require("../../src/cli/usage");
    const { setActiveDepth: setDepth, getActiveDepth: getDepth } = require("../../src/lib/colors");
    const before = getDepth();
    let cli;
    try {
      setDepth("truecolor");
      cli = strip(
        formatUsageSummary(
          require("../../src/cli/tui/usage-screen").sampleUsageSummary(
            days,
            Date.UTC(2026, 11, 1, 12)
          ),
          { width: 120, config: defaultConfig() }
        )
      )
        .split("\n")
        .map((line) => line.trimEnd());
    } finally {
      setDepth(before);
    }
    const trim = (rows) => {
      while (rows.length && !rows[rows.length - 1]) rows.pop();
      return rows;
    };
    return JSON.stringify(trim(panel)) === JSON.stringify(trim(cli));
  });
  // The heatmap uses five clearly apart shades like GitHub's: a dark empty
  // cell, then the theme's green at four strengths, each used by a quarter
  // of the active days. A light theme blends from white instead.
  const heatShades = (theme) => {
    const raw = renderFrame({
      config: { ...defaultConfig(), theme },
      screen: "usage",
      columns: 120,
      rows: 60,
    });
    return new Set([...raw.matchAll(/\x1b\[38;2;(\d+;\d+;\d+)m■/g)].map((m) => m[1]));
  };
  const darkShades = heatShades("dark-aurora");
  const lightShades = heatShades("light-paper");
  const usageHeatShades =
    darkShades.size === 5 &&
    ["45;45;45", "48;84;61", "71;125;90", "94;165;119", "115;201;145"].every((c) =>
      darkShades.has(c)
    ) &&
    lightShades.size === 5 &&
    ["222;222;222", "155;200;155", "16;124;16"].every((c) => lightShades.has(c));
  // Budgets set on four usage widgets, at normal, caution and danger levels.
  const budgetConfig = defaultConfig();
  budgetConfig.widgets = [
    ...budgetConfig.widgets,
    { id: "tokensToday", budget: 500000 },
    { id: "costWeek", budget: 20 },
    { id: "tokensMonth", budget: 6000000 },
    { id: "costMonth", budget: 60, overage: 50 },
  ];
  const usageBudgetsRaw = renderFrame({
    config: budgetConfig,
    screen: "usage",
    columns: 120,
    rows: 60,
  });
  const usageBudgets = strip(usageBudgetsRaw);
  // A token budget under 1,000 is a bare number: only a ".00" is trimmed
  // from a cap, never its last digits.
  const smallBudgetConfig = defaultConfig();
  smallBudgetConfig.widgets = [...smallBudgetConfig.widgets, { id: "tokensToday", budget: 500 }];
  const usageSmallBudget = strip(
    renderFrame({ config: smallBudgetConfig, screen: "usage", columns: 120, rows: 60 })
  );
  // Highlights is one grid: every row's first value ends on the same column,
  // its second value on the next, and the budget bars start together.
  const hlLines = usageBudgets.split("\n");
  const endOf = (pattern, value) => {
    const line = hlLines.find((l) => pattern.test(l)) || "";
    const at = line.indexOf(value);
    return at < 0 ? -1 : at + value.length;
  };
  const firstEnds = [
    endOf(/Today +310\.0K/, "310.0K"),
    endOf(/Last 7d +~\$19\.42/, "~$19.42"),
    endOf(/Last 30d +8\.0M/, "8.0M"),
    endOf(/Daily avg/, "286.7K"),
    endOf(/Busiest/, "500.0K"),
    endOf(/Active days/, "6/7"),
  ];
  const secondEnds = [
    endOf(/Today +310\.0K/, "/ 500.0K"),
    endOf(/Last 7d +~\$19\.42/, "/ $20"),
    endOf(/Daily avg/, "~$2.64"),
    endOf(/Cost per 1M/, "~$9.20"),
  ];
  const usageHighlightsAligned =
    firstEnds[0] > 0 &&
    new Set(firstEnds).size === 1 &&
    secondEnds[0] > 0 &&
    new Set(secondEnds).size === 1;
  // One model used: the Total row still shows, and the Claude models stay
  // listed, faded.
  const { formatUsageBodyLines } = require("../../src/cli/usage");
  const { sampleUsageSummary } = require("../../src/cli/tui/usage-screen");
  const geminiOnly = sampleUsageSummary(7, Date.UTC(2026, 11, 1, 12));
  geminiOnly.models = [{ ...geminiOnly.models[1], share: 100 }];
  // renderFrame picks truecolor itself; called directly, the formatter needs it set.
  const { setActiveDepth, getActiveDepth } = require("../../src/lib/colors");
  const depthBefore = getActiveDepth();
  let geminiOnlyRaw;
  try {
    setActiveDepth("truecolor");
    geminiOnlyRaw = formatUsageBodyLines(geminiOnly, { width: 120, maxWidth: 120 }).join("\n");
  } finally {
    setActiveDepth(depthBefore);
  }
  const geminiOnlyText = strip(geminiOnlyRaw);
  const withRetired = sampleUsageSummary(7, Date.UTC(2026, 11, 1, 12));
  withRetired.knownModels = [...withRetired.knownModels, "gemini-4-argon", "gemini-3.8-flash"];
  const usageRetiredText = strip(
    formatUsageBodyLines(withRetired, { width: 120, maxWidth: 120 }).join("\n")
  );
  const withHelium = sampleUsageSummary(7, Date.UTC(2026, 11, 1, 12));
  withHelium.models = [
    ...withHelium.models,
    { model: "gemini-helium", total: 200_000, share: 10, estimatedUsd: 0.75 },
  ];
  const usageWithHeliumText = strip(
    formatUsageBodyLines(withHelium, { width: 120, maxWidth: 120 }).join("\n")
  );
  const usageSingleModel =
    /│ +Total +700\.0K +~\$5\.12/.test(geminiOnlyText) &&
    geminiOnlyRaw.includes(`\x1b[38;2;${usageTrack}m● Claude Opus 5.5 `) &&
    /● Claude Opus 5\.5 +— +— +— /.test(geminiOnlyText) &&
    !/Gemini \d+% · /.test(geminiOnlyText);
  // The tab doesn't scroll: the heatmap sits right under the cards so a
  // common terminal height still shows it whole.
  const usageShort = strip(
    renderFrame({ config: defaultConfig(), screen: "usage", columns: 120, rows: 36 })
  );
  const usage14 = strip(
    renderFrame({ config: defaultConfig(), screen: "usage", usageDays: 14, columns: 120, rows: 36 })
  );
  const usage90 = strip(
    renderFrame({ config: defaultConfig(), screen: "usage", usageDays: 90, columns: 120, rows: 60 })
  );
  const usageHeatmap = usageView;
  const usageHeatmapAscii = strip(
    renderFrame({
      config: { ...defaultConfig(), ascii: true },
      screen: "usage",
      columns: 120,
      rows: 60,
      color: "none",
    })
  );
  record(
    "z and Ctrl+Z undo saved TUI edits, clicking preview controls works, and Usage tab renders its heatmap, models and usage breakdown",
    undoFlow.saved.widgets.length === 2 &&
      undoFlow.saved.widgets[0].id === "model" &&
      /Undid last change/.test(undoFlow.frames[1] || "") &&
      /Undid last change/.test(undoFlow.frames[3] || "") &&
      /Preview scenario: Near limits/.test(clickPreview.frames[0] || "") &&
      /Preview width: 120 cols/.test(clickPreview.frames[1] || "") &&
      // The tab's panel has no title: no window, time zone or read-only label.
      !/last \d+ days|UTC|read-only/.test(usageView) &&
      /^╭─+╮$/m.test(usageView) &&
      /Today/.test(usageView) &&
      !/saved ~\$/.test(usageView) &&
      /Usage breakdown \(7 days\)/.test(usageView) &&
      /Models \(7 days\)/.test(usageView) &&
      // The cards carry no change against an earlier period.
      !/vs yesterday|vs prev|▲|▼/.test(usageView) &&
      // Models: a mark per provider and a total row, no provider split line.
      /● Claude Opus 5\.5/.test(usageView) &&
      /◆ Gemini 4 Hydrogen/.test(usageView) &&
      /│ +Total +1\.7M +~\$17\.27/.test(usageView) &&
      !/Claude \d+% · |Gemini \d+% · /.test(usageView) &&
      // Two rows of cards: Models beside the usage breakdown, then the
      // heatmap beside Highlights.
      /╭─ Models \(7 days\) ─+╮ ╭─ Usage breakdown \(7 days\) ─+╮/.test(usageView) &&
      /╭─ Activity heatmap ─+╮ ╭─ Highlights ─+╮/.test(usageView) &&
      usageView.indexOf("╭─ Models") < usageView.indexOf("╭─ Activity heatmap") &&
      // Each pair ends level: the heatmap's footer shares the hint's last row.
      /streak \(best \d+d\) +busiest [A-Z][a-z]{2} │ │ Widgets › a Tokens or Cost widget › Budget +│/.test(
        usageView
      ) &&
      // Highlights without budgets: the pace rows alone, in aligned columns.
      /│ Pace \(7 days\) ─+ │/.test(usageView) &&
      // No budget yet: the section stays, faded, with a hint at the bottom.
      /│ Budget ─+ │/.test(usageView) &&
      /│ None set +│/.test(usageView) &&
      /Set one in the editor \(npx agy-powerline\): +│/.test(usageView) &&
      /│ Widgets › a Tokens or Cost widget › Budget +│ +│\n│ ╰/.test(usageView) &&
      !/None set|Set one in the editor/.test(usageBudgets) &&
      /Daily avg +286\.7K +~\$2\.64 +per active day/.test(usageView) &&
      /Cost per 1M +~\$9\.20/.test(usageView) &&
      /Busiest +500\.0K +~\$4\.60 +Mon 30 Nov/.test(usageView) &&
      /Active days +6\/7 +86% of days/.test(usageView) &&
      !/30-day pace|Quietest|Last used/.test(usageView) &&
      // With budgets on the usage widgets: one row each, above the pace,
      // colored by the bar's alert level (normal, caution, danger).
      /│ Budget ─+ │/.test(usageBudgets) &&
      usageBudgets.indexOf("Budget ─") < usageBudgets.indexOf("Pace (7 days) ─") &&
      /Today +310\.0K +\/ 500\.0K +━+╸?─+ +62%/.test(usageBudgets) &&
      /Last 7d +~\$19\.42 +\/ \$20 +━+╸?─* +97%/.test(usageBudgets) &&
      /Last 30d +8\.0M +\/ 6\.0M +━+ +133%/.test(usageBudgets) &&
      /Last 30d +~\$74\.18 +\/ \$60 +━+ +124%/.test(usageBudgets) &&
      /Today +310\.0K +\/ 500 +━+ +62000%/.test(usageSmallBudget) &&
      usageHighlightsAligned &&
      usageBudgetsRaw.includes(
        `\x1b[38;2;${themeColors("dark-aurora").fiveHour.join(";")}m\x1b[1m310.0K`
      ) &&
      usageBudgetsRaw.includes(
        `\x1b[38;2;${themeColors("dark-aurora").warn.join(";")}m\x1b[1m8.0M`
      ) &&
      usageBudgetsRaw.includes(
        `\x1b[38;2;${themeColors("dark-aurora").caution.join(";")}m\x1b[1m~$19.42`
      ) &&
      // $74 against $60 with a $50 overage: over the budget but under the
      // $110 cap, so caution rather than danger, as on the bar.
      usageBudgetsRaw.includes(
        `\x1b[38;2;${themeColors("dark-aurora").caution.join(";")}m\x1b[1m~$74.18`
      ) &&
      // The 7-day list keeps every day: Sat 28 Nov has no usage, so its row
      // is faded with no numbers.
      /│ 2026-11-28 +— +— +— +— +│/.test(usageView) &&
      renderFrame({ config: defaultConfig(), screen: "usage", columns: 120, rows: 60 }).includes(
        `\x1b[38;2;${usageTrack}m2026-11-28 `
      ) &&
      (usageView.match(/│ 2026-\d\d-\d\d /g) || []).length === 7 &&
      // Longer windows fill 7 or 8 rows of equal spans ending today, so the
      // card stays small and has no blank rows: 2 days each over 14 days,
      // 12 over 90 (the oldest span the 6 days left over).
      /│ Dates +Total/.test(usage14) &&
      (usage14.match(/│ │ \d{1,2}(–\d{1,2})? [A-Z][a-z]{2}(–\d{1,2} [A-Z][a-z]{2})? /g) || [])
        .length === 7 &&
      /│ │ 18–19 Nov +\d/.test(usage14) &&
      /│ │ 30 Nov–1 Dec +\d/.test(usage14) &&
      !/│ 2026-\d\d-\d\d /.test(usage14) &&
      /│ Dates +Total/.test(usage90) &&
      (usage90.match(/│ │ \d{1,2}(–\d{1,2})? [A-Z][a-z]{2}(–\d{1,2} [A-Z][a-z]{2})? /g) || [])
        .length === 8 &&
      /│ │ 3–8 Sep +/.test(usage90) &&
      /│ │ 20 Nov–1 Dec +\d/.test(usage90) &&
      !/│ 2026-\d\d-\d\d /.test(usage90) &&
      // So the heatmap and Highlights still fit a 36-row terminal at 14 days.
      /╭─ Activity heatmap ─+╮ ╭─ Highlights ─+╮/.test(usage14) &&
      /2026-11-27/.test(usageView) &&
      // No Mix bars: the Share column says it, and Cost ends the row.
      /Share +Cost {2}│/.test(usageView) &&
      !/Mix/.test(usageView) &&
      // Models agy offers but the window didn't use follow, with no numbers.
      /◆ Gemini 4 Neon +— +— +— /.test(usageView) &&
      /◆ Gemini 4 Carbon +— +— +— /.test(usageView) &&
      /● Claude Sonnet 5\.5 +— +— +— /.test(usageView) &&
      usageView.indexOf("Gemini 4 Hydrogen") < usageView.indexOf("Gemini 4 Neon") &&
      usageIdleFaded &&
      usageCliMatches &&
      usageHeatShades &&
      // Models Google retired get no row, even when old days used them.
      !/Argon|Flash/.test(usageView) &&
      !/Argon|Flash/.test(usageRetiredText) &&
      /◆ Gemini 4 Neon +— +— +— /.test(usageRetiredText) &&
      // Priced models without a confirmed agy placeholder ID get no idle row,
      // but still appear normally when the window actually used them.
      !/Gemini Helium/.test(usageView) &&
      /◆ Gemini Helium +200\.0K +10% +~\$0\.75/.test(usageWithHeliumText) &&
      usageSingleModel &&
      // Every weekday row is a whole set of weeks: Wed to Sun of the current
      // week (after Tue 1 Dec) are hollow cells, not gaps.
      new Set(
        ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
          (d) => (usageView.match(new RegExp(`│ │ ${d} ([■□] )+`)) || [""])[0].length
        )
      ).size === 1 &&
      /│ │ Tue (■ )+ /.test(usageView) &&
      /│ │ Wed (■ )+□ /.test(usageView) &&
      /│ │ Sun (■ )+□ /.test(usageView) &&
      // The heatmap's footer: streak on the left, busiest weekday on the right.
      /│ \d+d streak \(best \d+d\) +busiest (Mon|Tue|Wed|Thu|Fri|Sat|Sun) │/.test(usageView) &&
      // No view switching: one breakdown, no `v` key.
      !/Daily breakdown|Weekly|Monthly|v view/.test(usageView) &&
      /enter\W* 7\/14\/30\/90d/.test(usageView) &&
      /Activity heatmap/.test(usageShort) &&
      /╭─ Models \(7 days\) ─+╮ ╭─ Usage breakdown \(7 days\) ─+╮/.test(usageShort) &&
      // A fixed 155 days up to 2026-12-01: July through November, whatever
      // the Enter window.
      /│ │ +Jul .*Nov/.test(usageShort) &&
      /│ │ +Jul .*Nov/.test(usage14) &&
      !/Live preview/.test(usageView) &&
      // The breakdown and Models titles follow the Enter window together.
      /Usage breakdown \(14 days\)/.test(usage14) &&
      /Models \(14 days\)/.test(usage14) &&
      /Usage breakdown \(90 days\)/.test(usage90) &&
      /Models \(90 days\)/.test(usage90) &&
      /─ Activity heatmap ─/.test(usageHeatmap) &&
      ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].every((d) =>
        new RegExp(`│ +${d} `).test(usageHeatmap)
      ) &&
      // Only the card title says heatmap: no `h` key, no Heatmap view.
      (usageHeatmap.match(/heatmap/gi) || []).length === 1 &&
      // No legend and no window total: the streak on the left, the busiest
      // weekday on the right.
      !/Less|More|across \d+ active/.test(usageHeatmap) &&
      /│ │ \d+d streak \(best \d+d\) +busiest [A-Z][a-z]{2} │/.test(usageHeatmap) &&
      /Activity heatmap/.test(usageHeatmapAscii) &&
      !/[^\x00-\x7f]/.test(usageHeatmapAscii)
  );

  // Flash toasts (like "⭐ Opened repo in browser") auto-clear after their timeout.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-tui-flash-"));
  fs.writeFileSync(path.join(dir, "statusline.config.json"), JSON.stringify(defaultConfig()));
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  stdin.isTTY = true;
  stdin.setRawMode = () => {};
  stdout.isTTY = true;
  stdout.columns = 120;
  stdout.rows = 30;
  let flashOut = "";
  stdout.on("data", (chunk) => {
    flashOut += chunk.toString("utf8");
  });
  try {
    const done = configureCommand({
      stdin,
      stdout,
      configDir: dir,
      flash: "⭐ Opened repo in browser",
      flashTtlMs: 25,
    });
    await new Promise((r) => setImmediate(r));
    const beforeClear = strip(flashOut);
    const offset = flashOut.length;
    await new Promise((r) => setTimeout(r, 60));
    const afterClear = strip(flashOut.slice(offset));
    stdin.write("q");
    await done;
    record(
      "non-warning flash toasts like Opened repo in browser auto-clear after their timeout",
      /Opened repo in browser/.test(beforeClear) &&
        afterClear.length > 0 &&
        !/Opened repo in browser/.test(afterClear)
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { run };
