// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { record, stripAnsi, PAYLOAD } = require("../helpers");
const { renderStatusline, defaultConfig, mergeConfig } = require("../../src/lib/shared");
const {
  visibleWidth,
  normalizeClock,
  formatClockTime,
  formatPaceDelta,
  formatQuotaForecast,
} = require("../../src/lib/formatters");
const { editFields } = require("../../src/lib/widget-options");
const { droppedSettings, widgetOptionIssues } = require("../../src/lib/config-check");
const { SUPPORTED_LANGUAGES, t } = require("../../src/lib/i18n");
const { buildConfigSchema } = require("../../scripts/site/config-schema");
const { resolveColor } = require("../../src/lib/widget-style");
const { readQuota, tightestQuota, resolveCycleWindow } = require("../../src/lib/session");

const RESET_AT = "2026-10-08T18:33:00Z";

// 5h quota with 2h47m left (44% of the window gone) and a weekly quota with
// 1d17h left (76% gone), at fixed reset times so exact times are stable.
function payload(overrides = {}) {
  const data = JSON.parse(PAYLOAD);
  data.terminal_width = 200;
  data.quota = {
    "gemini-5h": {
      remaining_fraction: 0.72,
      reset_time: RESET_AT,
      reset_in_seconds: 2 * 3600 + 47 * 60,
    },
    "gemini-weekly": {
      remaining_fraction: 0.21,
      reset_time: "2026-10-10T14:50:00Z",
      reset_in_seconds: 86400 + 17 * 3600,
    },
  };
  return { ...data, ...overrides };
}

// Caps off so trimmed text compares cleanly.
const NO_CAPS = { ...defaultConfig().powerline, startCaps: [], endCaps: [] };

function plain(config, data = payload(), overrides = {}) {
  return stripAnsi(
    renderStatusline(
      data,
      { ...defaultConfig(), powerline: NO_CAPS, ...config },
      { env: {}, ...overrides }
    )
  );
}

function colored(config, data = payload()) {
  return renderStatusline(data, { ...defaultConfig(), ...config }, { color: "truecolor", env: {} });
}

// 5h: 28% used, 44% of the window gone -> 16 points behind. Weekly: 79% used,
// 76% gone -> 3 points ahead.
function testPaceDelta() {
  const on = (id, extra = {}) => [{ id, paceDelta: true, ...extra }];
  const layouts = ["pills", "lines", "classic"];

  record(
    "the pace delta is off unless the widget asks for it",
    layouts.every(
      (layout) =>
        !/[⇡⇣]/.test(
          plain({ layout, widgets: [{ id: "fiveHourPct" }, { id: "weeklyPct" }, { id: "quota" }] })
        )
    )
  );
  record(
    "fiveHourPct shows the headroom behind an even pace in every layout",
    layouts.every((layout) =>
      plain({ layout, widgets: on("fiveHourPct") }).includes("72.0% rem ⇣16%")
    )
  );
  record(
    "weeklyPct shows how far ahead of an even pace it is in every layout",
    layouts.every((layout) => plain({ layout, widgets: on("weeklyPct") }).includes("21.0% rem ⇡3%"))
  );
  record(
    "quota puts the delta of the tightest quota before its reset",
    layouts.every((layout) => /21\.0% rem ⇡3% · /.test(plain({ layout, widgets: on("quota") })))
  );
  record(
    "ASCII mode draws the arrows as ^ and v",
    plain({ ascii: true, widgets: on("fiveHourPct") }).includes("72.0% rem v16%") &&
      plain({ ascii: true, layout: "lines", widgets: on("weeklyPct") }).includes("21.0% rem ^3%")
  );
  record(
    "the delta follows neither pacing nor pace, and only true turns it on",
    plain({ pacing: false, widgets: on("fiveHourPct", { pace: false }) }).includes("⇣16%") &&
      !/[⇡⇣]/.test(plain({ widgets: [{ id: "fiveHourPct", paceDelta: "yes" }] }))
  );
  record(
    "the meters, which carry the marker, take no delta",
    !/[⇡⇣]/.test(plain({ widgets: on("fiveHourBar") }))
  );

  const onPace = payload();
  onPace.quota["gemini-5h"].remaining_fraction = 0.557;
  const unknown = payload();
  unknown.quota["gemini-5h"].reset_in_seconds = 9 * 3600;
  record(
    "nothing is added on pace, or when the window length is unknown",
    plain({ widgets: on("fiveHourPct") }, onPace)
      .trim()
      .endsWith("55.7% rem") &&
      plain({ widgets: on("fiveHourPct") }, unknown)
        .trim()
        .endsWith("72.0% rem")
  );
  record(
    "formatPaceDelta ignores a quota without numbers",
    formatPaceDelta(null) === "" &&
      formatPaceDelta({ remaining: 50, elapsedPct: null }) === "" &&
      formatPaceDelta({ remaining: "x", elapsedPct: 10 }) === "" &&
      formatPaceDelta({ remaining: 0, elapsedPct: 0 }) === "⇡100%" &&
      formatPaceDelta({ remaining: 100, elapsedPct: 100 }, true) === "v100%"
  );

  // Too narrow for both widgets with their deltas: the deltas go, the widgets stay.
  const narrow = payload({ terminal_width: 26 });
  const fitted = plain({ widgets: [...on("fiveHourPct"), ...on("weeklyPct")] }, narrow);
  record(
    "a row too wide for the terminal loses the delta before a widget",
    fitted.includes("72.0%") && fitted.includes("21.0%") && !/[⇡⇣]/.test(fitted),
    fitted
  );

  const fields = (id) => editFields({ id }, defaultConfig()).map((field) => field.key);
  record(
    "configure offers the pace delta on the three percentage widgets only",
    ["fiveHourPct", "weeklyPct", "quota"].every((id) => fields(id).includes("paceDelta")) &&
      !fields("fiveHourBar").includes("paceDelta") &&
      !fields("contextPct").includes("paceDelta")
  );
  record(
    "the config schema knows paceDelta",
    buildConfigSchema().definitions.widget.properties.paceDelta?.type === "boolean"
  );
}

function testPacing() {
  const bar = [{ id: "fiveHourBar" }];

  record(
    "the 5h bar marks how much of the window has passed (44% -> cell 6 of 12)",
    plain({ ascii: true, widgets: bar }).includes("[     |      ]")
  );
  record(
    "the weekly bar marks its own window (76% -> cell 10 of 12)",
    plain({ ascii: true, widgets: [{ id: "weeklyBar" }] }).includes("[         |  ]")
  );
  record(
    "the default dotted meter draws the marker as a larger dot, cells as a heavy bar",
    plain({ widgets: bar }).includes("•••••●••••••") &&
      plain({ meterStyle: "cells", widgets: bar }).includes("┃")
  );
  record(
    "pacing: false hides every marker",
    !plain({ ascii: true, pacing: false, widgets: bar }).includes("|")
  );
  record(
    "a widget can opt out (pace: false) or back in (pace: true)",
    !plain({ ascii: true, widgets: [{ id: "fiveHourBar", pace: false }] }).includes("|") &&
      plain({ ascii: true, pacing: false, widgets: [{ id: "fiveHourBar", pace: true }] }).includes(
        "|"
      )
  );

  const unknown = payload();
  unknown.quota["gemini-5h"].reset_in_seconds = 9 * 3600;
  record(
    "no marker when the reset is further out than the window",
    !plain({ ascii: true, widgets: bar }, unknown).includes("|")
  );

  const lines = plain({ layout: "lines", ascii: true, widgets: bar });
  record(
    "the Lines dot meter gets the marker too, and stays 25 cells wide",
    /#{7}-{4}\|-{13}/.test(lines),
    lines.trim()
  );
}

function testResetTimes() {
  const utc = { timeZone: "UTC" };
  const reset = (format, clock = utc, id = "fiveHourReset") =>
    plain({ clock, emojis: false, widgets: [{ id, format }] }).trim();

  record("Pills reset widgets still default to the countdown", reset() === "Reset: 2hr 47m");
  record('format "time" shows the reset time', reset("time") === "Reset: 6:33pm");
  record('format "both" shows time and countdown', reset("both") === "Reset: 6:33pm (2hr 47m)");
  record(
    "weekly resets add the date",
    reset("time", utc, "weeklyReset") === "Reset: oct 10, 2:50pm"
  );
  record(
    "hour12: false gives 24-hour times",
    reset("time", { ...utc, hour12: false }) === "Reset: 18:33"
  );
  record(
    "timeZone converts the reset time",
    reset("time", { timeZone: "Asia/Tokyo", hour12: false }) === "Reset: 03:33"
  );
  record(
    "a locale formats times its own way unless hour12 is set",
    reset("time", { ...utc, locale: "de-DE" }) === "Reset: 18:33" &&
      /^Reset: 6:33\sPM$/.test(reset("time", { ...utc, locale: "en-US" })) &&
      /^Reset: 0?6:33\sPM$/.test(reset("time", { ...utc, locale: "de-DE", hour12: true }))
  );
  record(
    "both layouts show a countdown by default",
    ["lines", "pills"].every((layout) =>
      / Reset: \d+hr \d+m/.test(plain({ layout, clock: utc, widgets: [{ id: "fiveHourReset" }] }))
    )
  );

  // Global resetFormat fallback and per-widget format override precedence.
  const resetPayload = payload();
  for (const layout of ["pills", "lines"]) {
    const globalTime = plain(
      {
        layout,
        clock: utc,
        emojis: false,
        resetFormat: "time",
        widgets: [{ id: "fiveHourReset" }, { id: "weeklyReset" }],
      },
      resetPayload
    );
    const override = plain(
      {
        layout,
        clock: utc,
        emojis: false,
        resetFormat: "both",
        widgets: [{ id: "fiveHourReset", format: "countdown" }, { id: "weeklyReset" }],
      },
      resetPayload
    );
    record(
      `${layout}: global resetFormat sets default for reset widgets and per-widget format overrides it`,
      /Reset: 6:33pm/.test(globalTime) &&
        /Reset: oct 10, 2:50pm/.test(globalTime) &&
        /Reset: 2hr 47m/.test(override) &&
        !/6:33pm \(2hr 47m\)/.test(override) &&
        /Reset: oct 10, 2:50pm \(1d 17h\)/.test(override)
    );
  }

  const fmtField = editFields({ id: "fiveHourReset" }, { resetFormat: "time" }).find(
    (f) => f.key === "format"
  );
  record(
    "mergeConfig, config-check, schema and widget options support global resetFormat",
    defaultConfig().resetFormat === "countdown" &&
      mergeConfig({ resetFormat: "both" }).resetFormat === "both" &&
      mergeConfig({ resetFormat: "bogus" }).resetFormat === "countdown" &&
      droppedSettings({ resetFormat: "time" }).length === 0 &&
      droppedSettings({ resetFormat: "bogus" }).some((m) => m.includes("unknown reset format")) &&
      JSON.stringify(buildConfigSchema().properties.resetFormat?.enum) ===
        JSON.stringify(["countdown", "time", "both"]) &&
      fmtField?.values.includes("countdown") &&
      fmtField?.show(undefined) === "time (default)"
  );

  const noTime = payload();
  delete noTime.quota["gemini-5h"].reset_time;
  noTime.quota["gemini-5h"].reset_in_seconds = 0;
  record(
    "without a usable reset time the widget falls back to the countdown",
    plain({ emojis: false, widgets: [{ id: "fiveHourReset", format: "time" }] }, noTime).trim() ===
      "Reset: now"
  );

  // agy sends epoch 0 for buckets not used yet; Go's zero time is the other
  // unset value. Neither is a reset, disabled or not.
  for (const placeholder of ["1970-01-01T00:00:00.000Z", "0001-01-01T00:00:00Z"]) {
    for (const disabled of [false, true]) {
      const bucket = {
        remaining_fraction: 1,
        reset_time: placeholder,
        reset_in_seconds: 0,
        ...(disabled ? { disabled: true } : {}),
      };
      const quota = readQuota({ quota: { "gemini-5h": bucket } }, "gemini-5h", 5 * 3600, "en");
      record(
        `a ${placeholder.slice(0, 4)} placeholder reset time${disabled ? " (disabled)" : ""} is no reset`,
        quota.reset === "" &&
          quota.resetTime === "" &&
          quota.resetSeconds === 0 &&
          quota.elapsedPct === null &&
          quota.disabled === disabled
      );
    }

    const data = payload();
    data.quota["gemini-5h"] = {
      remaining_fraction: 1,
      reset_time: placeholder,
      reset_in_seconds: 0,
    };
    data.quota["gemini-weekly"].reset_time = placeholder;
    delete data.quota["gemini-weekly"].reset_in_seconds;
    record(
      `reset widgets show nothing for a ${placeholder.slice(0, 4)} placeholder`,
      plain(
        {
          emojis: false,
          ascii: true,
          widgets: [
            { id: "fiveHourPct" },
            { id: "fiveHourReset" },
            { id: "fiveHourReset", format: "time" },
            { id: "weeklyReset", format: "both" },
          ],
        },
        data
      ).trim() === "5h: 100.0% rem" &&
        tightestQuota(data).reset === "" &&
        resolveCycleWindow(data, "gemini-weekly") === null
    );
  }

  const placeholderWithCountdown = readQuota(
    {
      quota: {
        "gemini-5h": {
          remaining_fraction: 0.5,
          reset_time: "1970-01-01T00:00:00.000Z",
          reset_in_seconds: 3600,
        },
      },
    },
    "gemini-5h",
    5 * 3600,
    "en"
  );
  record(
    "a positive reset_in_seconds still counts next to a placeholder reset time",
    placeholderWithCountdown.reset === "1hr 0m" && placeholderWithCountdown.resetSeconds === 3600
  );

  const justPassed = payload();
  justPassed.quota["gemini-5h"] = {
    remaining_fraction: 1,
    reset_time: new Date(Date.now() - 5000).toISOString(),
    reset_in_seconds: 0,
  };
  record(
    "a real reset time that has just passed still shows now",
    plain({ emojis: false, widgets: [{ id: "fiveHourReset" }] }, justPassed).trim() === "Reset: now"
  );

  const clock = normalizeClock({ hour12: "yes", timeZone: "Mars/Olympus", locale: "??" });
  record(
    "invalid clock settings are dropped",
    clock.hour12 === null && clock.timeZone === "" && clock.locale === ""
  );
  record(
    "the config keeps a valid clock",
    JSON.stringify(mergeConfig({ clock: { hour12: false, timeZone: "Europe/Paris" } }).clock) ===
      '{"hour12":false,"timeZone":"Europe/Paris","locale":""}'
  );
  record(
    "formatClockTime handles midnight in both styles",
    formatClockTime(new Date("2026-10-08T00:05:00Z"), utc) === "12:05am" &&
      formatClockTime(new Date("2026-10-08T00:05:00Z"), { ...utc, hour12: false }) === "00:05"
  );
}

function testStyling() {
  const hex = colored({ widgets: [{ id: "model", color: "#ff0000" }] });
  record("a widget color can be hex (pill background)", hex.includes("48;2;255;0;0m"));
  record(
    "a widget color can name a theme slot",
    colored({ widgets: [{ id: "model", color: "git" }] }).includes("48;2;78;201;176m")
  );
  record(
    "a widget color can be a basic name",
    colored({ widgets: [{ id: "model", color: "cyan" }] }).includes("48;2;86;182;194m")
  );
  record(
    "textColor changes the text on the pill",
    colored({ widgets: [{ id: "model", textColor: "#010203" }] }).includes("38;2;1;2;3m")
  );

  const low = payload();
  low.quota["gemini-5h"].remaining_fraction = 0.05;
  const alert = colored({ widgets: [{ id: "fiveHourBar", color: "#00ff00" }] }, low);
  record(
    "alert colors win over the widget color",
    alert.includes("48;2;244;135;113m") && !alert.includes("48;2;0;255;0m")
  );
  record(
    "a healthy quota uses the widget color",
    colored({ widgets: [{ id: "fiveHourBar", color: "#00ff00" }] }).includes("48;2;0;255;0m")
  );

  const notBold = colored({ widgets: [{ id: "model", bold: false }] });
  record("bold: false drops bold", notBold.includes("\x1b[22m") && !notBold.includes("\x1b[1m"));

  const lines = colored({ layout: "lines", widgets: [{ id: "model", color: "cyan", bold: true }] });
  record(
    "Lines widgets take a color and bold too",
    lines.includes("38;2;86;182;194m") && lines.startsWith("\x1b[1m")
  );
  record(
    "exec keeps accepting slot and basic color names",
    colored({ widgets: [{ id: "exec", cmd: "x", color: "model" }] }).includes(
      "48;2;197;134;192m"
    ) &&
      colored({ layout: "lines", widgets: [{ id: "exec", cmd: "x", color: "blue" }] }).includes(
        "38;2;0;153;255m"
      )
  );
  record(
    "color values that aren't colors are ignored",
    resolveColor("\x1b[2J", {}) === null &&
      resolveColor("not-a-color", {}) === null &&
      !colored({ widgets: [{ id: "model", color: "\x1b[2J" }] }).includes("\x1b[2J")
  );
}

function testMinimalist() {
  const widgets = [
    { id: "model" },
    { id: "fiveHourBar" },
    { id: "fiveHourReset" },
    { id: "contextPct" },
    { id: "git" },
  ];
  const full = plain({ widgets });
  const minimal = plain({ minimalist: true, widgets });

  record(
    "minimalist drops icons and labels",
    !/[⏳💾🌿🤖]|Reset|Context/u.test(minimal) && /72\.0% rem/.test(minimal),
    minimal.trim()
  );
  record(
    "minimalist makes the bar narrower",
    visibleWidth(minimal.trim()) < visibleWidth(full.trim()) - 15
  );
  record(
    "raw works per widget",
    plain({ widgets: [{ id: "model", raw: true }] }).trim() === "Gemini 4 Hydrogen (High)"
  );
  record(
    "raw: false keeps one widget labeled in minimalist mode",
    /Context/.test(
      plain({ minimalist: true, emojis: false, widgets: [{ id: "contextPct", raw: false }] })
    )
  );

  const lines = plain({
    layout: "lines",
    minimalist: true,
    widgets: [{ id: "fiveHourBar" }, { id: "lineBreak" }, { id: "fiveHourReset", format: "time" }],
    clock: { timeZone: "UTC" },
  });
  record(
    "minimalist works in the Lines layout",
    !/5h|⏳|🔄|Reset/.test(lines) && /6:33pm/.test(lines),
    lines.trim()
  );
  record(
    "the config keeps minimalist and pacing",
    mergeConfig({ minimalist: true, pacing: false }).minimalist === true &&
      mergeConfig({ minimalist: true, pacing: false }).pacing === false &&
      mergeConfig({}).pacing === true &&
      mergeConfig({}).minimalist === false
  );
}

// #334: every option only drops characters around values that stay.
function testCompactFormatting() {
  const layouts = ["pills", "lines", "classic"];
  const quotaWidgets = [
    "quota",
    "fiveHourBar",
    "fiveHourPct",
    "weeklyBar",
    "weeklyPct",
    "thirdPartyFiveHour",
    "thirdPartyWeekly",
  ];
  const quotaData = payload({
    quota: {
      ...payload().quota,
      "3p-5h": { remaining_fraction: 0.65, reset_time: RESET_AT, reset_in_seconds: 3600 },
      "3p-weekly": { remaining_fraction: 0.4, reset_time: RESET_AT, reset_in_seconds: 86400 },
    },
  });
  const quotaRow = (extra = {}) => quotaWidgets.map((id) => ({ id, ...extra }));

  record(
    "suffix: false drops the rem / used word from every quota widget in every layout",
    layouts.every((layout) => {
      const rem = plain({ layout, widgets: quotaRow({ suffix: false }) }, quotaData);
      const used = plain(
        { layout, quotaMode: "used", widgets: quotaRow({ suffix: false }) },
        quotaData
      );
      return (
        !/rem|used/.test(rem) &&
        /72\.0%/.test(rem) &&
        /40\.0%/.test(rem) &&
        !/rem|used/.test(used) &&
        /28\.0%/.test(used)
      );
    })
  );
  record(
    "the rem / used word stays by default and with any other suffix value",
    layouts.every((layout) =>
      plain({ layout, widgets: [{ id: "fiveHourPct", suffix: "no" }] }).includes("72.0% rem")
    )
  );
  record(
    "suffix: false keeps the pace delta and forecast after the percentage",
    plain({ widgets: [{ id: "fiveHourPct", suffix: false, paceDelta: true }] }).includes(
      "72.0% ⇣16%"
    )
  );

  const over = payload({ exceeds_200k_tokens: true });
  const contextRow = (extra = {}) => [
    { id: "context", ...extra },
    { id: "contextPct", ...extra },
  ];
  record(
    "badge: false hides the >200k badge on context and contextPct in every layout",
    layouts.every(
      (layout) =>
        plain({ layout, widgets: contextRow() }, over).split(">200k").length === 3 &&
        !plain({ layout, widgets: contextRow({ badge: false }) }, over).includes(">200k")
    )
  );
  const withBadge = colored({ widgets: contextRow() }, over);
  const withoutBadge = colored({ widgets: contextRow({ badge: false }) }, over);
  record(
    "badge: false keeps the danger color past 200K tokens",
    withoutBadge === withBadge.split(" >200k").join("") && withBadge !== withoutBadge
  );

  const labeled = [{ id: "fiveHourPct" }, { id: "fiveHourReset" }, { id: "contextPct" }];
  record(
    "compactLabels separates labels from values with a space in every layout",
    layouts.every((layout) => {
      const text = plain({ layout, compactLabels: true, widgets: labeled });
      return (
        text.includes("5h 72.0% rem") &&
        text.includes("Context ") &&
        !text.includes(": ") &&
        plain({ layout, widgets: labeled }).includes("5h: 72.0% rem")
      );
    })
  );
  record(
    "compactLabels applies to the env widget's label",
    plain({ compactLabels: true, widgets: [{ id: "env", var: "AGY_TEST_STAGE" }] }, payload(), {
      env: { AGY_TEST_STAGE: "dev" },
    }).includes("AGY_TEST_STAGE dev")
  );

  const row = [{ id: "fiveHourPct" }, { id: "weeklyBar" }, { id: "contextPct" }];
  const loose = plain({ widgets: row });
  const tight = plain({ tightPills: true, widgets: row });
  record(
    "tightPills drops the space at each end of every pill, two columns per widget",
    visibleWidth(loose) - visibleWidth(tight) === 2 * row.length &&
      loose.startsWith(" ⏳") &&
      tight.startsWith("⏳") &&
      tight.endsWith("12.0%") &&
      tight.includes("•• 21.0% rem"),
    tight
  );
  record(
    "tightPills leaves Lines and Classic unchanged",
    ["lines", "classic"].every(
      (layout) =>
        plain({ layout, tightPills: true, widgets: row }) === plain({ layout, widgets: row })
    )
  );
  record(
    "the config keeps compactLabels and tightPills, off by default",
    mergeConfig({ compactLabels: true, tightPills: true }).compactLabels === true &&
      mergeConfig({ compactLabels: true, tightPills: true }).tightPills === true &&
      mergeConfig({}).compactLabels === false &&
      mergeConfig({ tightPills: "yes" }).tightPills === false
  );

  const fields = (id) => editFields({ id }, defaultConfig()).map((field) => field.key);
  record(
    "configure offers suffix on quota widgets and badge on context and contextPct only",
    quotaWidgets.every((id) => fields(id).includes("suffix")) &&
      !fields("contextPct").includes("suffix") &&
      fields("context").includes("badge") &&
      fields("contextPct").includes("badge") &&
      !fields("contextTokens").includes("badge") &&
      !fields("fiveHourPct").includes("badge")
  );
  const schema = buildConfigSchema();
  record(
    "the config schema knows the compact options",
    schema.definitions.widget.properties.suffix?.type === "boolean" &&
      schema.definitions.widget.properties.badge?.type === "boolean" &&
      schema.properties.compactLabels?.type === "boolean" &&
      schema.properties.tightPills?.type === "boolean"
  );
  record(
    "the compact options are not reported as dropped settings",
    droppedSettings({
      compactLabels: true,
      tightPills: true,
      widgets: [
        { id: "fiveHourPct", suffix: false },
        { id: "contextPct", badge: false },
      ],
    }).length === 0
  );
}

async function run() {
  testPacing();
  testPaceDelta();
  testResetTimes();
  testStyling();
  testQuotaMode();
  testMinimalist();
  testCompactFormatting();
}

function testQuotaMode() {
  const quotaData = payload({
    model: { display_name: "Gemini 4 Hydrogen (High)" },
    quota: {
      ...payload().quota,
      "3p-5h": {
        remaining_fraction: 0.65,
        reset_time: RESET_AT,
        reset_in_seconds: 3600,
      },
      "3p-weekly": {
        remaining_fraction: 0.4,
        reset_time: RESET_AT,
        reset_in_seconds: 86400,
      },
    },
  });

  const quotaWidgets = [
    { id: "quota" },
    { id: "fiveHourBar" },
    { id: "fiveHourPct" },
    { id: "weeklyBar" },
    { id: "weeklyPct" },
    { id: "thirdPartyFiveHour" },
    { id: "thirdPartyWeekly" },
  ];

  for (const layout of ["pills", "lines", "classic"]) {
    const usedText = plain(
      { layout, emojis: false, ascii: true, quotaMode: "used", widgets: quotaWidgets },
      quotaData
    );
    const remText = plain(
      { layout, emojis: false, ascii: true, quotaMode: "remaining", widgets: quotaWidgets },
      quotaData
    );

    record(
      `${layout}: quotaMode "used" flips all quota widgets from % rem to % used`,
      /7d 79\.0% used/.test(usedText) &&
        /28\.0% used/.test(usedText) &&
        /35\.0% used/.test(usedText) &&
        /60\.0% used/.test(usedText) &&
        !/% rem/.test(usedText) &&
        /7d 21\.0% rem/.test(remText) &&
        /72\.0% rem/.test(remText),
      usedText.trim()
    );
  }

  // Color thresholds and Lines meter fill stay identical between remaining and used modes
  // (e.g. 21% remaining === 79% used still triggers caution at quotaWarn=30).
  const remColorBar = stripAnsi(
    renderStatusline(
      quotaData,
      {
        ...defaultConfig(),
        layout: "lines",
        ascii: true,
        quotaMode: "remaining",
        widgets: [{ id: "weeklyBar" }],
      },
      { color: "truecolor" }
    )
  ).replace("21.0% rem", "");
  const usedColorBar = stripAnsi(
    renderStatusline(
      quotaData,
      {
        ...defaultConfig(),
        layout: "lines",
        ascii: true,
        quotaMode: "used",
        widgets: [{ id: "weeklyBar" }],
      },
      { color: "truecolor" }
    )
  ).replace("79.0% used", "");
  const usedWarnRaw = renderStatusline(
    quotaData,
    {
      ...defaultConfig(),
      layout: "lines",
      quotaMode: "used",
      widgets: [{ id: "weeklyPct" }],
    },
    { color: "truecolor" }
  );
  const remWarnRaw = renderStatusline(
    quotaData,
    {
      ...defaultConfig(),
      layout: "lines",
      quotaMode: "remaining",
      widgets: [{ id: "weeklyPct" }],
    },
    { color: "truecolor" }
  );
  // Extract RGB color prefix before percentage text to ensure caution color matches.
  const warnColorHex = (rendered) => rendered.match(/\x1b\[38;2;[0-9;]+m(?=\d)/g)?.[0];
  record(
    'quotaMode "used" keeps meter fill, pace marker, and warning color thresholds aligned',
    remColorBar === usedColorBar &&
      Boolean(warnColorHex(usedWarnRaw)) &&
      warnColorHex(usedWarnRaw) === warnColorHex(remWarnRaw)
  );

  // Translation check across languages (e.g. French "util.", Japanese "使用", German "verbr.").
  const frUsed = plain(
    { language: "fr", quotaMode: "used", emojis: false, widgets: [{ id: "fiveHourPct" }] },
    quotaData
  );
  const jaUsed = plain(
    { language: "ja", quotaMode: "used", emojis: false, widgets: [{ id: "fiveHourPct" }] },
    quotaData
  );
  record(
    'quotaMode "used" localizes quota suffix via i18n',
    /28\.0% util\./.test(frUsed) && /28\.0% 使用/.test(jaUsed)
  );

  // Config, config-check, and JSON schema validation.
  record(
    "config, config-check, and schema validate quotaMode values",
    mergeConfig({}).quotaMode === "remaining" &&
      mergeConfig({ quotaMode: "used" }).quotaMode === "used" &&
      mergeConfig({ quotaMode: "bogus" }).quotaMode === "remaining" &&
      droppedSettings({ quotaMode: "used" }).length === 0 &&
      droppedSettings({ quotaMode: "bogus" }).some((msg) => msg.includes("unknown quota mode")) &&
      JSON.stringify(buildConfigSchema().properties.quotaMode?.enum) ===
        JSON.stringify(["remaining", "used"])
  );

  // Global zeroFiveHourWhenWeeklyEmpty: 0% remaining on 5h widgets when 7d is 0% (even if disabled).
  const weeklyEmptyPayload = {
    quota: {
      "gemini-5h": {
        remaining_fraction: 0.72,
        reset_time: RESET_AT,
        reset_in_seconds: 7200,
      },
      "gemini-weekly": {
        remaining_fraction: 0,
        reset_time: RESET_AT,
        reset_in_seconds: 86400,
      },
      "3p-5h": {
        remaining_fraction: 1,
        reset_time: "1970-01-01T00:00:00.000Z",
        reset_in_seconds: 0,
        disabled: true,
      },
      "3p-weekly": {
        remaining_fraction: 0,
        reset_time: RESET_AT,
        reset_in_seconds: 86400,
      },
    },
  };
  const zeroOff = plain(
    {
      emojis: false,
      ascii: true,
      widgets: [{ id: "fiveHourPct" }, { id: "thirdPartyFiveHour" }],
    },
    weeklyEmptyPayload
  );
  const zeroOn = plain(
    {
      emojis: false,
      ascii: true,
      zeroFiveHourWhenWeeklyEmpty: true,
      widgets: [{ id: "fiveHourBar" }, { id: "fiveHourPct" }, { id: "thirdPartyFiveHour" }],
    },
    weeklyEmptyPayload
  );
  const zeroOnUsed = plain(
    {
      emojis: false,
      ascii: true,
      quotaMode: "used",
      zeroFiveHourWhenWeeklyEmpty: true,
      widgets: [{ id: "fiveHourPct" }, { id: "thirdPartyFiveHour" }],
    },
    weeklyEmptyPayload
  );
  const zeroOnNonEmpty = plain(
    {
      emojis: false,
      ascii: true,
      zeroFiveHourWhenWeeklyEmpty: true,
      widgets: [{ id: "fiveHourPct" }, { id: "thirdPartyFiveHour" }],
    },
    {
      quota: {
        ...weeklyEmptyPayload.quota,
        "gemini-weekly": { remaining_fraction: 0.1, reset_time: RESET_AT, reset_in_seconds: 86400 },
        "3p-weekly": { remaining_fraction: 0.2, reset_time: RESET_AT, reset_in_seconds: 86400 },
      },
    }
  );
  const zeroOnMissing5h = plain(
    {
      emojis: false,
      ascii: true,
      zeroFiveHourWhenWeeklyEmpty: true,
      widgets: [{ id: "thirdPartyFiveHour" }],
    },
    {
      quota: {
        "3p-5h": { disabled: true },
        "3p-weekly": { remaining_fraction: 0, reset_time: RESET_AT, reset_in_seconds: 86400 },
      },
    }
  );
  record(
    "zeroFiveHourWhenWeeklyEmpty shows 0% rem (100% used) on all 5h widgets when 7d is 0%, including disabled 3p-5h",
    /5h: 72\.0% rem/.test(zeroOff) &&
      !/3P 5h/.test(zeroOff) &&
      /5h: \[[^\]]+\] 0\.0% rem/.test(zeroOn) &&
      /5h: 0\.0% rem/.test(zeroOn) &&
      /3P 5h: \[[^\]]+\] 0\.0% rem/.test(zeroOn) &&
      /5h: 100\.0% used/.test(zeroOnUsed) &&
      /3P 5h: \[[^\]]+\] 100\.0% used/.test(zeroOnUsed) &&
      /5h: 72\.0% rem/.test(zeroOnNonEmpty) &&
      !/3P 5h/.test(zeroOnNonEmpty) &&
      /3P 5h: \[[^\]]+\] 0\.0% rem/.test(zeroOnMissing5h) &&
      mergeConfig({}).zeroFiveHourWhenWeeklyEmpty === false &&
      mergeConfig({ zeroFiveHourWhenWeeklyEmpty: true }).zeroFiveHourWhenWeeklyEmpty === true &&
      droppedSettings({ zeroFiveHourWhenWeeklyEmpty: true }).length === 0 &&
      buildConfigSchema().properties.zeroFiveHourWhenWeeklyEmpty?.type === "boolean",
    `${zeroOff} / ${zeroOn} / ${zeroOnUsed}`
  );

  // Quota run-out forecast (#251): countdown & exact time, auto-hide guards, compact drop, and configure options.
  const ahead5h = payload();
  // 5h window = 18000s. reset_in_seconds = 10800s -> 7200s elapsed (40%).
  // remaining = 0.25 -> used = 75%. runsOut = 25 * 7200 / 75 = 2400s (40m).
  ahead5h.quota["gemini-5h"] = {
    remaining_fraction: 0.25,
    reset_in_seconds: 10800,
    reset_time: RESET_AT,
  };
  const countdownPills = plain(
    { widgets: [{ id: "fiveHourPct", forecast: "countdown" }] },
    ahead5h
  );
  const countdownLines = plain(
    { layout: "lines", widgets: [{ id: "fiveHourPct", forecast: true }] },
    ahead5h
  );
  const countdownQuotaClassic = plain(
    { layout: "classic", widgets: [{ id: "quota", forecast: "countdown" }] },
    ahead5h
  );
  const timeLines = plain(
    {
      layout: "lines",
      clock: { timeZone: "UTC", hour12: false },
      widgets: [{ id: "fiveHourPct", forecast: "time" }],
    },
    ahead5h
  );
  const timeMatch = timeLines.match(/~(\d{2}:\d{2})/);
  const lastsWeekly = plain(
    {
      widgets: [{ id: "fiveHourPct", forecast: "countdown" }],
    },
    payload() // default 5h: 72% remaining, 44% elapsed -> lasts until reset
  );
  const compactDrop = plain(
    { widgets: [{ id: "fiveHourPct", forecast: "countdown", compact: true }] },
    ahead5h
  );
  const asciiWeekly = plain(
    {
      ascii: true,
      widgets: [{ id: "weeklyPct", forecast: "countdown" }],
    },
    ahead5h // 21% remaining, 76% elapsed -> runs out in ~122170s = ~1d 9h
  );
  const frForecast = plain(
    { language: "fr", widgets: [{ id: "fiveHourPct", forecast: "countdown" }] },
    ahead5h
  );

  const earlyFresh = formatQuotaForecast({
    remaining: 50,
    resetSeconds: 17900,
    windowSeconds: 18000,
    elapsedPct: (100 / 18000) * 100,
  });
  const unknownWin = formatQuotaForecast({
    remaining: 20,
    resetSeconds: 20000,
    windowSeconds: 0,
    elapsedPct: null,
  });

  const fiveHourFields = editFields({ id: "fiveHourPct" });
  const forecastField = fiveHourFields.find((f) => f.key === "forecast");
  const forecastSchema = buildConfigSchema().definitions.widget.properties.forecast;

  record(
    "forecast renders countdown and exact time across layouts, auto-hides safely, and is exposed in configure/schema",
    countdownPills.includes("· ~40m") &&
      countdownLines.includes("· ~40m") &&
      countdownQuotaClassic.includes("7d 21.0% rem · ~1d 9h · 1d 17h") &&
      Boolean(timeMatch) &&
      !lastsWeekly.includes("~") &&
      !compactDrop.includes("~") &&
      asciiWeekly.includes(", ~1d 9h") &&
      frForecast.includes("· ~40m") &&
      earlyFresh === "" &&
      unknownWin === "" &&
      Boolean(forecastField) &&
      JSON.stringify(forecastSchema?.enum) ===
        JSON.stringify([true, false, "countdown", "time", "rate"]),
    JSON.stringify({
      countdownPills,
      countdownLines,
      countdownQuotaClassic,
      timeLines,
      lastsWeekly,
      compactDrop,
      asciiWeekly,
      earlyFresh,
      unknownWin,
    })
  );

  // Burn-rate forecast mode (#452): exact math, rounding/bounds, guards, layouts, i18n, narrow fit, and validation.
  const rateOf = (remaining, elapsedSeconds, windowSeconds, lang) =>
    formatQuotaForecast(
      {
        remaining,
        resetSeconds: windowSeconds - elapsedSeconds,
        windowSeconds,
        elapsedPct: (elapsedSeconds / windowSeconds) * 100,
      },
      { format: "rate", lang }
    );

  const FIVE_H = 18000;
  const SEVEN_D = 604800;
  const rateMathCases = [
    ["5h 75% in 2h", rateOf(25, 7200, FIVE_H), "38%/h"],
    ["5h 5% in 2h", rateOf(95, 7200, FIVE_H), "2.5%/h"],
    ["7d 79% in 7d-1d17h", rateOf(21, SEVEN_D - (86400 + 17 * 3600), SEVEN_D), "15%/d"],
    ["5h <0.1", rateOf(99.9, 7200, FIVE_H), "<0.1%/h"],
    ["5h 4.0", rateOf(92, 7200, FIVE_H), "4.0%/h"],
    ["5h 9.9", rateOf(80.12, 7200, FIVE_H), "9.9%/h"],
    ["5h 9.96 rounds to 10", rateOf(80.08, 7200, FIVE_H), "10%/h"],
    ["7d >999", rateOf(87, 1000, SEVEN_D), ">999%/d"],
    ["5h 600s boundary", rateOf(50, 600, FIVE_H), "300%/h"],
    ["5h 599s hidden", rateOf(50, 599, FIVE_H), ""],
    ["5h 100% left hidden", rateOf(100, 7200, FIVE_H), ""],
    ["5h 0% left hidden", rateOf(0, 7200, FIVE_H), ""],
    [
      "unknown window hidden",
      formatQuotaForecast(
        { remaining: 20, resetSeconds: 20000, windowSeconds: 0, elapsedPct: null },
        { format: "rate" }
      ),
      "",
    ],
    [
      "no reset time left hidden",
      formatQuotaForecast(
        { remaining: 20, resetSeconds: 0, windowSeconds: FIVE_H, elapsedPct: 100 },
        { format: "rate" }
      ),
      "",
    ],
  ];
  const badRateMath = rateMathCases.filter(([, actual, expected]) => actual !== expected);
  record(
    "forecast rate formats %/h and %/d with rounding, bounds, and auto-hide guards",
    badRateMath.length === 0,
    JSON.stringify(badRateMath)
  );

  const rateWidgets = [
    { id: "fiveHourPct", forecast: "rate" },
    { id: "weeklyPct", forecast: "rate" },
    { id: "quota", forecast: "rate" },
  ];
  const ratePills = plain({ layout: "pills", widgets: rateWidgets });
  const rateLines = plain({ layout: "lines", widgets: rateWidgets });
  const rateClassic = plain({ layout: "classic", widgets: rateWidgets });
  const noWeekly = payload();
  delete noWeekly.quota["gemini-weekly"];
  const rateQuota5h = plain({ widgets: [{ id: "quota", forecast: "rate" }] }, noWeekly);
  const rateAscii = plain({ ascii: true, widgets: [{ id: "fiveHourPct", forecast: "rate" }] });
  const ratePaceDelta = plain({
    widgets: [{ id: "fiveHourPct", paceDelta: true, forecast: "rate" }],
  });
  const countdownUnderPace = plain({ widgets: [{ id: "fiveHourPct", forecast: "countdown" }] });
  const allRateLayoutsOk = [ratePills, rateLines, rateClassic].every(
    (out) =>
      out.includes("72.0% rem · 13%/h") &&
      out.includes("21.0% rem · 15%/d") &&
      out.includes("7d 21.0% rem · 15%/d · 1d 17h")
  );
  record(
    "forecast rate renders across all layouts, stays shown under pace, and handles quota/ASCII/paceDelta",
    allRateLayoutsOk &&
      !countdownUnderPace.includes("~") &&
      !countdownUnderPace.includes("%/h") &&
      rateQuota5h.includes("5h 72.0% rem · 13%/h · 2hr 47m") &&
      rateAscii.includes("72.0% rem, 13%/h") &&
      ratePaceDelta.includes("72.0% rem ⇣16% · 13%/h"),
    JSON.stringify({
      ratePills,
      rateLines,
      rateClassic,
      rateQuota5h,
      rateAscii,
      ratePaceDelta,
      countdownUnderPace,
    })
  );

  const badLangUnits = SUPPORTED_LANGUAGES.flatMap((lang) => {
    const h = rateOf(25, 7200, FIVE_H, lang);
    const d = rateOf(21, SEVEN_D - (86400 + 17 * 3600), SEVEN_D, lang);
    const expectedH = `38%/${t("unit_h", lang)}`;
    const expectedD = `15%/${t("unit_d", lang)}`;
    const misses = [];
    if (h !== expectedH) {
      misses.push([lang, "h", h, expectedH]);
    }
    if (d !== expectedD) {
      misses.push([lang, "d", d, expectedD]);
    }
    return misses;
  });
  record(
    "forecast rate uses localized unit_h and unit_d across all supported languages",
    badLangUnits.length === 0,
    JSON.stringify(badLangUnits)
  );

  const narrowRate = plain({ widgets: rateWidgets }, payload({ terminal_width: 45 }));
  record(
    "forecast rate drops before any widget on a narrow terminal",
    !narrowRate.includes("%/h") &&
      !narrowRate.includes("%/d") &&
      narrowRate.includes("72.0%") &&
      narrowRate.includes("21.0%") &&
      narrowRate.includes("7d 21.0%"),
    narrowRate
  );

  const validForecastIssues = [true, false, "countdown", "time", "rate"].flatMap((forecast) =>
    widgetOptionIssues({ widgets: [{ id: "weeklyPct", forecast }] })
  );
  const badForecastIssues = widgetOptionIssues({ widgets: [{ id: "weeklyPct", forecast: "rat" }] });
  const badForecastOut = plain({ widgets: [{ id: "fiveHourPct", forecast: "rat" }] });
  record(
    "forecast rate is exposed in editor/schema and validated by widgetOptionIssues",
    Boolean(forecastField?.values?.includes("rate")) &&
      validForecastIssues.length === 0 &&
      badForecastIssues.length === 1 &&
      badForecastIssues[0].includes('unknown forecast "rat"') &&
      !badForecastOut.includes("%/h") &&
      !badForecastOut.includes("~"),
    JSON.stringify({
      values: forecastField?.values,
      validForecastIssues,
      badForecastIssues,
      badForecastOut,
    })
  );
}

module.exports = { run };
