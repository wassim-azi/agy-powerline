// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const {
  resolveQuotaThresholds,
  resolveContextThresholds,
  formatTokens,
  isValidDepth,
  isValidMaxWidth,
} = require("./formatters");
const {
  METER_STYLE_IDS,
  isMeterStyle,
  meterStyle,
  QUOTA_WIDGETS,
  PACE_DELTA_WIDGETS,
  CONTEXT_WIDGETS,
  RESET_WIDGETS,
  isVisibilityThreshold,
  isValidCompactionLimit,
  WIDGET_TAGS,
  LABEL_MAX,
} = require("./widget-style");
const {
  WIDGET_DEF_BY_ID,
  PACED_WIDGETS,
  METER_WIDGETS,
  USAGE_TOTAL_WIDGETS,
  BUDGET_WIDGETS,
  MAX_WIDTH_WIDGETS,
} = require("./widgets");

// contextTokens shows no percentage, so it never carries the >200k badge.
const CONTEXT_BADGE_WIDGETS = new Set(["context", "contextPct"]);

const COLOR_SLOTS = ["model", "context", "git", "weekly", "thirdParty", "fiveHour", "meta"];

const onOff = (value) => (value ? "on" : "off");

// Declarative option builders referenced by each widget's `options` array in
// src/lib/widgets.js. Keeping them in one map avoids scattering per-id checks.
const OPTION_BUILDERS = {
  short: () => [
    {
      key: "short",
      label: "Short name",
      values: [undefined, true],
      show: (value) => onOff(value),
      help: "4 Hydrogen·High instead of Gemini 4 Hydrogen (High).",
    },
  ],
  fullSessionId: () => [
    {
      key: "full",
      label: "Full ID",
      values: [undefined, true],
      show: (value) => onOff(value),
      help: "Show the full session ID instead of the first 8 columns (8 characters for a UUID).",
    },
  ],
  showDisabled: () => [
    {
      key: "showDisabled",
      label: "Show disabled",
      values: [undefined, true],
      show: (value) => onOff(value),
      help: "Keep showing the 3P 5h bar when Antigravity marks quota.3p-5h disabled.",
    },
  ],
  fixedWidth: () => [
    {
      key: "fixedWidth",
      label: "Fixed width",
      values: [undefined, true],
      show: (value) => onOff(value),
      help: "Keep the state text 10 columns wide, so widgets after it don't move when the state changes. A confirmation shows as confirm.",
    },
  ],
  coldWarn: () => [
    {
      key: "coldWarn",
      label: "Cold-cache alert",
      values: [undefined, true],
      show: (value) => onOff(value),
      help: "Warn when a large prompt (>= 80K tokens) has a low cache hit rate (< 25%).",
    },
  ],
  subagentNames: () => [
    {
      key: "names",
      label: "Subagent names",
      values: [undefined, true],
      show: (value) => onOff(value),
      help: "Names parallel subagents (research: List files… · review: Check tests…) instead of 2 subagents; a narrow terminal keeps names, then the count.",
    },
  ],
  splitTokens: () => [
    {
      key: "split",
      label: "Split",
      values: [undefined, true],
      show: (value) => onOff(value),
      help: "Input and output tokens apart (123.1K↑ 355.0K↓) instead of one total.",
    },
  ],
  splitUsage: () => [
    {
      key: "split",
      label: "Split",
      values: [undefined, true],
      show: (value) => onOff(value),
      help: "Input and output tokens apart (1.0M↑ 245.3K↓) instead of one total.",
    },
  ],
  cycleBucket: () => [
    {
      key: "bucket",
      label: "Quota cycle",
      values: ["auto", "gemini-weekly", "3p-weekly"],
      show: (value) =>
        ({
          auto: "auto (active model)",
          "gemini-weekly": "Gemini 7d",
          "3p-weekly": "third-party 7d",
        })[value || "auto"] || "auto (active model)",
      help: "The weekly quota reset that defines this cycle. Auto follows the active model and chooses its tightest valid weekly quota.",
    },
  ],
  budgetTokens: (widget) => [
    {
      key: "budget",
      label: "Budget",
      values: [undefined, 500000, 1000000, 2000000, 5000000, 10000000],
      show: (value) =>
        typeof value === "number" && Number.isFinite(value) && value > 0
          ? formatTokens(value)
          : "off",
      help: "Token budget: adds the % used and turns to caution and danger colors as usage approaches it.",
    },
    ...(typeof widget?.budget === "number" && Number.isFinite(widget.budget) && widget.budget > 0
      ? [
          {
            key: "overage",
            label: "Overage buffer",
            values: [undefined, 100000, 250000, 500000, 1000000, 2000000],
            show: (value) =>
              typeof value === "number" && Number.isFinite(value) && value > 0
                ? formatTokens(value)
                : "off",
            help: "Soft-target buffer in tokens: exceeding Budget warns; exceeding Budget + Overage triggers danger.",
          },
        ]
      : []),
  ],
  splitCost: () => [
    {
      key: "split",
      label: "Split",
      values: [undefined, true],
      show: (value) => onOff(value),
      help: "Includes subagent spend ($0.42 · subagents $0.13) when subagents were used.",
    },
  ],
  budgetCost: (widget) => [
    {
      key: "budget",
      label: "Budget",
      values: [undefined, 1, 2, 5, 10, 20, 50],
      show: (value) =>
        typeof value === "number" && Number.isFinite(value) && value > 0
          ? `$${value.toFixed(2)}`
          : "off",
      help:
        widget.id === "cost"
          ? "Session spend budget in USD: adds the % used and turns to caution and danger colors as spend approaches it."
          : "Spend budget in USD: adds the % used and turns to caution and danger colors as estimated spend approaches it.",
    },
    ...(typeof widget?.budget === "number" && Number.isFinite(widget.budget) && widget.budget > 0
      ? [
          {
            key: "overage",
            label: "Overage buffer",
            values: [undefined, 0.5, 1, 2, 5, 10],
            show: (value) =>
              typeof value === "number" && Number.isFinite(value) && value > 0
                ? `$${value.toFixed(2)}`
                : "off",
            help: "Soft-target buffer in USD: exceeding Budget warns; exceeding Budget + Overage triggers danger.",
          },
        ]
      : []),
  ],
  text: () => [
    {
      key: "text",
      label: "Text",
      text: true,
      show: (value) => value || "(empty: hidden)",
      help: "The badge's text. Enter to type, Enter again to keep it, Esc to cancel.",
    },
  ],
  envVar: () => [
    {
      key: "var",
      label: "Variable",
      text: true,
      show: (value) => value || "(unset: hidden)",
      help: "Environment variable name (e.g. NODE_ENV, AWS_PROFILE). Enter to type, Enter again to keep it.",
    },
  ],
  exec: (_widget, options) => {
    const isFixed = !options.editableCmd;
    return [
      {
        key: "cmd",
        label: "Command",
        fixed: isFixed,
        text: !isFixed,
        show: (value) => value || "(none)",
        help: options.cmdHelp
          ? options.cmdHelp
          : "The command runs only in agy, from your install folder.",
      },
      {
        key: "payload",
        label: "Session JSON",
        values: [undefined, true],
        show: (value) => onOff(value),
        help: "Sends the session JSON to the command on stdin, without your email or session IDs.",
      },
      {
        key: "colors",
        label: "Keep colors",
        values: [undefined, true],
        show: (value) => onOff(value),
        help: "Keeps the colors the command prints; other escape sequences are still removed.",
      },
    ];
  },
  depth: () => [
    {
      key: "depth",
      label: "Folder depth",
      values: [undefined, 1, 2, 3, 4],
      show: (value) =>
        !isValidDepth(value) ? "full path" : `${value} folder${value === 1 ? "" : "s"}`,
      help: "Keeps the root and last folders, replacing the middle with an ellipsis.",
    },
  ],
  fish: (widget) => [
    {
      key: "fish",
      label: "Fish style",
      values: [undefined, true],
      show: (value) => onOff(value),
      help:
        widget.id === "cwd"
          ? "Abbreviates parent folders to their first letter (~/D/r/app)."
          : "Abbreviates branch prefixes before / to their first letter (f/a/login).",
    },
  ],
  pathLink: () => [
    {
      key: "link",
      label: "Hyperlink",
      values: [undefined, true, "vscode", "cursor", "zed"],
      show: (value) => (value === true || value === "file" ? "file" : value || "off"),
      help: "Makes the path a clickable OSC 8 terminal link (file manager or editor). Ignored in ASCII or NO_COLOR mode.",
    },
  ],
  gitLink: () => [
    {
      key: "link",
      label: "Hyperlink",
      values: [undefined, true],
      show: (value) => onOff(value),
      help: "Links to the branch or commit on origin (read from .git/config with zero spawns).",
    },
  ],
};

// The options of one widget: cycle fields step through values, number fields
// step by 5 with the arrows, text fields take typing, and fixed ones only show
// their value. undefined means "not set": the widget follows the global
// setting or its default.
function editFields(widget, config = {}, options = {}) {
  const quota = QUOTA_WIDGETS.has(widget.id);
  const context = CONTEXT_WIDGETS.has(widget.id);
  const usageTotal = USAGE_TOTAL_WIDGETS.has(widget.id);
  const budget = BUDGET_WIDGETS.has(widget.id);
  const thresholds = quota
    ? resolveQuotaThresholds({}, config)
    : context || usageTotal
      ? resolveContextThresholds({}, config)
      : null;

  const colorShow = options.colorName
    ? options.colorName
    : (value) => (value === undefined ? "theme default" : String(value));

  const fields = [
    {
      key: "color",
      label: "Color",
      values: [undefined, ...COLOR_SLOTS],
      show: colorShow,
      help: "Draws this widget in another of the theme's colors. Caution and danger colors still take over when a quota or the context runs low.",
    },
    {
      key: "raw",
      label: "Label",
      values: [undefined, false, true],
      show: (value) =>
        value === undefined
          ? `default (${config.minimalist ? "hidden" : "shown"})`
          : value
            ? "hidden, value only"
            : "shown",
      help: "Shows or hides the icon and label before the value. Default follows Minimalist mode in Settings.",
    },
  ];

  // exec and customText have their own text options.
  const tag = WIDGET_TAGS[widget.id];
  if (tag && widget.id !== "exec" && widget.id !== "customText") {
    fields.push(
      {
        key: "label",
        label: "Label text",
        text: true,
        maxLength: LABEL_MAX,
        show: (value) =>
          typeof value === "string" ? value || "(none)" : `default (${tag.name || "none"})`,
        help: `Your own name before the value, up to ${LABEL_MAX} columns. Enter to type, Enter again to keep it; empty or x goes back to the default.`,
      },
      {
        key: "icon",
        label: "Icon",
        text: true,
        maxLength: 4,
        // ASCII mode and emojis off draw no icons, so none is shown here.
        show: (value) =>
          config.ascii || config.emojis === false
            ? "(icons are off)"
            : typeof value === "string"
              ? value || "(none)"
              : `default (${tag.icon})`,
        help: "Your own icon: one emoji or up to two characters. Enter to type, Enter again to keep it; empty or x goes back to the default.",
      }
    );
  }

  const def = WIDGET_DEF_BY_ID[widget.id];
  if (def?.options) {
    for (const optionKey of def.options) {
      const builder = OPTION_BUILDERS[optionKey];
      if (builder) {
        fields.push(...builder(widget, options));
      }
    }
  }

  if (RESET_WIDGETS.has(widget.id)) {
    fields.push({
      key: "format",
      label: "Format",
      values: [undefined, "countdown", "time", "both"],
      show: (value) => value ?? `${config.resetFormat || "countdown"} (default)`,
      help: "countdown (2hr 47m), time (6:33pm) or both (6:33pm (2hr 47m)). Default follows Reset format in Settings.",
    });
  }
  if (MAX_WIDTH_WIDGETS.has(widget.id)) {
    fields.push({
      key: "maxWidth",
      label: "Max width",
      number: 10,
      step: 5,
      min: 10,
      max: 80,
      show: (value) => (isValidMaxWidth(value) ? `${value} columns` : "no limit"),
      help:
        widget.id === "title"
          ? "Limits the title, replacing its default 30-column limit."
          : "Limits the displayed value; the icon and label stay the same.",
    });
  }
  if (thresholds) {
    const what = quota ? "left" : "used";
    fields.push(
      {
        key: "warn",
        label: "Caution at",
        number: thresholds.warn,
        show: (value) => (value === undefined ? `default (${thresholds.warn}%)` : `${value}%`),
        help: `Turns to the caution color at this share ${what}.`,
      },
      {
        key: "crit",
        label: "Danger at",
        number: thresholds.crit,
        show: (value) => (value === undefined ? `default (${thresholds.crit}%)` : `${value}%`),
        help: `Turns to the danger color at this share ${what}.`,
      },
      {
        key: "blink",
        label: "Blink",
        values: [undefined, true, "warn", false],
        show: (value) =>
          value === undefined
            ? `default (${thresholds.blink ? "on" : "off"})`
            : { true: "at danger", warn: "at caution and danger", false: "off" }[String(value)],
        help: "Makes the widget blink when it reaches the danger (or caution) level. ASCII mode never blinks.",
      }
    );
  }
  if (QUOTA_WIDGETS.has(widget.id) || RESET_WIDGETS.has(widget.id)) {
    fields.push({
      key: "showBelow",
      label: "Show below",
      number: 50,
      show: (value) => (isVisibilityThreshold(value) ? `${value}%` : "always"),
      help: "Shows the widget only when this share or less is left.",
    });
  }
  if (budget) {
    fields.push({
      key: "budgetMode",
      label: "Budget display",
      values: [undefined, "remaining"],
      show: (value) => (value === "remaining" ? "remaining" : "used (default)"),
      help: "Shows spent/used ($3.50 (70%)) or remaining budget ($1.50 left (30%), or +$1.20 over when exceeded). Requires Budget.",
    });
  }
  if (context || budget) {
    fields.push({
      key: "showAbove",
      label: "Show above",
      number: 50,
      show: (value) => (isVisibilityThreshold(value) ? `${value}%` : "always"),
      help: budget
        ? "Shows the widget only when this share or more of the budget is used (requires Budget)."
        : "Shows the widget only when this share or more is used.",
    });
  }
  if (context) {
    fields.push({
      key: "compactionLimit",
      label: "Compaction limit",
      values: [undefined, 200000, 256000, 512000],
      show: (value) => (isValidCompactionLimit(value) ? formatTokens(value) : "off (full window)"),
      help: "Measures context %, meter and thresholds against a soft token ceiling (e.g. 256K or 512K) instead of the full 1M window, shown with a ~ as an estimate.",
    });
  }
  if (METER_WIDGETS.has(widget.id)) {
    fields.push({
      key: "meter",
      label: "Meter",
      values: [undefined, ...METER_STYLE_IDS],
      show: (value) =>
        isMeterStyle(value) ? value : `default (${meterStyle(widget, config, config.layout)})`,
      help: "Meter style; ASCII mode always uses # and -",
    });
  }
  if (PACED_WIDGETS.has(widget.id)) {
    fields.push({
      key: "pace",
      label: "Pace marker",
      values: [undefined, false, true],
      show: (value) =>
        value === undefined ? `default (${onOff(config.pacing !== false)})` : onOff(value),
      help: "Marks where usage would be if it were spread evenly over the window. Default follows Quota pace marker in Settings.",
    });
  }
  if (PACE_DELTA_WIDGETS.has(widget.id)) {
    fields.push(
      {
        key: "paceDelta",
        label: "Pace delta",
        values: [undefined, true],
        show: (value) => onOff(value),
        help: "Adds how far usage is ahead of (⇡) or behind (⇣) an even pace over the window, in points.",
      },
      {
        key: "forecast",
        label: "Run-out forecast",
        values: [undefined, "countdown", "time", "rate"],
        show: (value) => (value === true ? "on (follows reset format)" : value || "off"),
        help: "Estimates when quota runs out at current pace (hides when it lasts until reset), or with rate shows the average burn so far (%/h on 5h, %/d on 7d).",
      }
    );
  }
  if (quota) {
    fields.push({
      key: "suffix",
      label: "Rem/used word",
      values: [undefined, false],
      show: (value) => (value === false ? "hidden" : "shown"),
      help: "Drops the rem or used word after the percentage (72.0% instead of 72.0% rem). Quota display in Settings still picks the share shown.",
    });
  }
  if (CONTEXT_BADGE_WIDGETS.has(widget.id)) {
    fields.push({
      key: "badge",
      label: ">200k badge",
      values: [undefined, false],
      show: (value) => (value === false ? "hidden" : "shown"),
      help: "Hides the >200k badge after the percentage. The widget still turns to the danger color past 200K tokens.",
    });
  }
  // Quota, context and reset widgets alert; each can have its own caution and
  // danger color (hex values and the Pills text colors are set in the file).
  if (quota || context || RESET_WIDGETS.has(widget.id)) {
    const alertValues = [undefined, "caution", "warn", ...COLOR_SLOTS];
    fields.push(
      {
        key: "warnColor",
        label: "Caution color",
        values: alertValues,
        show: colorShow,
        help: "This widget's caution color: the pill, or its text with Alert style set to foreground and in Lines and Classic.",
      },
      {
        key: "critColor",
        label: "Danger color",
        values: alertValues,
        show: colorShow,
        help: "This widget's danger color: the pill, or its text with Alert style set to foreground and in Lines and Classic.",
      }
    );
  }

  return fields;
}

function stepNumberField(field, current, direction) {
  const from = Number.isFinite(current) ? current : field.number;
  const min = Number.isFinite(field.min) ? field.min : 0;
  const max = Number.isFinite(field.max) ? field.max : 100;
  const step = Number.isFinite(field.step) ? field.step : 5;
  return Math.max(min, Math.min(max, from + direction * step));
}

module.exports = {
  QUOTA_WIDGETS,
  PACED_WIDGETS,
  CONTEXT_WIDGETS,
  METER_WIDGETS,
  RESET_WIDGETS,
  MAX_WIDTH_WIDGETS,
  COLOR_SLOTS,
  editFields,
  stepNumberField,
};
