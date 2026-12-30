// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// The JSON Schema for statusline.config.json, served at
// https://agy-powerline.com/schema/v1.json. Editors that read "$schema" (VS
// Code, JetBrains...) then complete and check the file. Every list in it comes
// from the code, so it can't drift: tests/shared/site.test.js also checks its
// top-level keys against the ones the bar reads.

const path = require("path");

const repo = path.join(__dirname, "..", "..");
const {
  VALID_WIDGET_IDS,
  LAYOUT_ORDER,
  RESET_FORMAT_ORDER,
  ALIGNMENT_ORDER,
  OVERFLOW_ORDER,
  QUOTA_MODE_ORDER,
  CONFIG_SCHEMA_URL: SCHEMA_URL,
} = require(path.join(repo, "src/lib/config"));
const { THEME_ORDER, THEME_ALIASES, GRADIENT_ORDER, COLOR_KEYS } = require(
  path.join(repo, "src/lib/themes")
);
const { COLOR_MODES } = require(path.join(repo, "src/lib/colors"));
const { METER_STYLE_IDS } = require(path.join(repo, "src/lib/widget-style"));
const { MIN_CONTEXT_TOKENS, MAX_CONTEXT_TOKENS } = require(
  path.join(repo, "src/lib/context-limit")
);
const { SUPPORTED_LANGUAGES } = require(path.join(repo, "src/lib/i18n"));

const DOCS = "https://agy-powerline.com/docs/configuration/";

const percent = (description) => ({ type: "number", minimum: 0, maximum: 100, description });
const color = {
  type: "string",
  description:
    "A theme color slot (model, git, meta, caution...), a basic name (blue, green...), a hex color or rgb(r, g, b).",
};
const themeColor = {
  oneOf: [
    { type: "string", description: "A hex color or rgb(r, g, b)." },
    {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: { type: "integer", minimum: 0, maximum: 255 },
      description: "[r, g, b]",
    },
  ],
};
const glyphs = {
  type: "array",
  maxItems: 16,
  items: { type: "string", description: "A code point in hex (E0B4) or one character." },
};

function buildConfigSchema() {
  return {
    $schema: "http://json-schema.org/draft-07/schema#",
    $id: SCHEMA_URL,
    title: "agy-powerline statusline.config.json",
    description: `Config of the agy-powerline statusline for Google Antigravity CLI. ${DOCS}`,
    type: "object",
    additionalProperties: false,
    properties: {
      $schema: { type: "string", description: "This schema's URL, for editors." },
      agyPowerline: {
        type: "object",
        description: "Written by npx agy-powerline export: the release that wrote the file.",
        properties: { version: { type: "string" } },
      },
      theme: {
        description: "Theme id, or dark, light or colorblind.",
        enum: [...THEME_ORDER, ...Object.keys(THEME_ALIASES)],
      },
      layout: { description: "pills, lines or classic.", enum: [...LAYOUT_ORDER] },
      language: {
        description:
          "Language of the bar's own labels and units (default en). Dates follow clock.locale.",
        enum: [...SUPPORTED_LANGUAGES],
      },
      emojis: { type: "boolean", description: "Show emoji icons (default true)." },
      ascii: {
        type: "boolean",
        description: "Plain-text caps, separators and meters for terminals without a Nerd Font.",
      },
      color: { description: "Color depth.", enum: [...COLOR_MODES] },
      pacing: { type: "boolean", description: "Show the quota pace marker (default true)." },
      minimalist: { type: "boolean", description: "Values only, without icons or labels." },
      compactLabels: {
        type: "boolean",
        description: "A space instead of a colon between a label and its value (5h 72.0%).",
      },
      tightPills: {
        type: "boolean",
        description: "Pills layout: no space at either end of a pill's text.",
      },
      rowGap: { type: "boolean", description: "A blank line between rows." },
      alignment: {
        description:
          'How widgets align across each row: "left" (default, stretches only at separator items), "center" (compact centered row), or "spread" (even gaps across the row).',
        enum: [...ALIGNMENT_ORDER],
      },
      overflow: {
        description:
          'How rows wider than terminal_width behave: "fit" (default, shrink labels and drop low-priority widgets) or "wrap" (keep every widget and wrap onto continuation rows).',
        enum: [...OVERFLOW_ORDER],
      },
      maxWidth: {
        description:
          'Maximum bar width in columns (positive integer), or "full" / null for the full terminal width.',
        oneOf: [
          { type: "integer", minimum: 1, maximum: 1000 },
          { type: "null" },
          { const: "full" },
        ],
      },
      log: { type: "boolean", description: "Keep the local problem log (default true)." },
      resetFormat: {
        description:
          'Default format for reset timer widgets without their own "format" (default "countdown").',
        enum: [...RESET_FORMAT_ORDER],
      },
      quotaMode: {
        description:
          'Show quota bars and percentages as remaining capacity ("remaining", default) or consumed usage ("used").',
        enum: [...QUOTA_MODE_ORDER],
      },
      zeroFiveHourWhenWeeklyEmpty: {
        type: "boolean",
        description:
          "Show 0% remaining (100% used) on 5-hour quota widgets whenever the matching 7-day quota is 0% (even if 3p-5h is marked disabled).",
      },
      meterStyle: { description: "Meter style for every meter.", enum: [...METER_STYLE_IDS] },
      gradient: {
        type: "string",
        description: `A gradient preset (${GRADIENT_ORDER.join(", ")}), hex stops like #ff5f6d-#ffc371, or off.`,
      },
      clock: {
        type: "object",
        additionalProperties: false,
        description: "How times look, for the clock and the reset widgets.",
        properties: {
          hour12: { type: ["boolean", "null"], description: "true for 6:33pm, false for 18:33." },
          timeZone: { type: "string", description: "An IANA time zone, such as Europe/Paris." },
          locale: { type: "string", description: "A language tag, such as fr-FR." },
        },
      },
      thresholds: {
        type: "object",
        additionalProperties: false,
        description: "When quota and context widgets turn to the caution and danger colors.",
        properties: {
          quotaWarn: percent("Remaining quota % for the caution color (default 30)."),
          quotaCrit: percent("Remaining quota % for the danger color (default 10)."),
          contextWarn: percent("Used context % for the caution color (default 70)."),
          contextCrit: percent("Used context % for the danger color (default 90)."),
          blink: {
            enum: [true, false, "warn"],
            description: 'true blinks danger-level widgets; "warn" caution-level ones too.',
          },
        },
      },
      alerts: {
        type: "object",
        additionalProperties: false,
        description: "How quota, context and reset widgets show the caution and danger colors.",
        properties: {
          style: {
            enum: ["background", "foreground"],
            description:
              'Pills: "background" (default) colors the pill; "foreground" turns the pill neutral and colors its text. Lines and Classic always color the text.',
          },
        },
      },
      powerline: {
        type: "object",
        additionalProperties: false,
        description: "Pills layout caps and separators.",
        properties: {
          enabled: { type: "boolean" },
          separators: glyphs,
          separatorInvert: { type: "array", items: { type: "boolean" } },
          startCaps: glyphs,
          endCaps: glyphs,
        },
      },
      customTheme: {
        type: "object",
        description: 'The "custom" theme: a built-in base and the colors that differ from it.',
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          base: {
            enum: [...THEME_ORDER, ...Object.keys(THEME_ALIASES)].filter((id) => id !== "custom"),
            description: "Built-in theme the other colors come from (default dark-aurora).",
          },
          colors: {
            type: "object",
            additionalProperties: false,
            properties: Object.fromEntries(COLOR_KEYS.map((key) => [key, themeColor])),
          },
        },
      },
      pricing: {
        type: "object",
        description:
          "Optional local USD per-1M-token pricing overrides for costToday, costWeek, costMonth, and agy-powerline usage.",
        additionalProperties: {
          type: "object",
          required: ["input", "output"],
          additionalProperties: false,
          properties: {
            input: {
              type: "number",
              minimum: 0,
              description: "Input price in USD per 1M tokens.",
            },
            output: {
              type: "number",
              minimum: 0,
              description: "Output (including thinking) price in USD per 1M tokens.",
            },
            cached: {
              type: "number",
              minimum: 0,
              description: "Cached input read price in USD per 1M tokens (default 0).",
            },
            cacheWrite: {
              type: "number",
              minimum: 0,
              description: "Cache-write input price in USD per 1M tokens (default: input).",
            },
            inputGt: {
              type: "number",
              minimum: 0,
              description:
                "Input price in USD per 1M tokens for a request whose own prompt (input + cached + cache creation) exceeds 200K tokens.",
            },
            outputGt: {
              type: "number",
              minimum: 0,
              description:
                "Output price in USD per 1M tokens for a request over the 200K prompt tier.",
            },
            cachedGt: {
              type: "number",
              minimum: 0,
              description:
                "Cached input read price in USD per 1M tokens for a request over the 200K prompt tier (default: cached scaled by inputGt / input).",
            },
            cacheWriteGt: {
              type: "number",
              minimum: 0,
              description:
                "Cache-write input price in USD per 1M tokens for a request over the 200K prompt tier (default: cacheWrite scaled by inputGt / input).",
            },
          },
        },
      },
      widgets: {
        type: "array",
        description: `The widgets, in order. ${DOCS}#widgets`,
        items: { $ref: "#/definitions/widget" },
      },
    },
    definitions: {
      widget: {
        type: "object",
        required: ["id"],
        // Each widget takes its own options; the common ones are listed.
        additionalProperties: true,
        properties: {
          id: { description: "Widget id.", enum: [...VALID_WIDGET_IDS] },
          color,
          textColor: color,
          warnColor: {
            ...color,
            description: `Quota, context, reset and cacheHit widgets: this widget's caution color. ${color.description}`,
          },
          critColor: {
            ...color,
            description: `Quota, context and reset widgets: this widget's danger color. ${color.description}`,
          },
          warnTextColor: {
            ...color,
            description: `Pills, "background" alerts: the text on this widget's caution pill. ${color.description}`,
          },
          critTextColor: {
            ...color,
            description: `Pills, "background" alerts: the text on this widget's danger pill. ${color.description}`,
          },
          bold: { type: "boolean" },
          raw: { type: "boolean", description: "Value only, without icon or label." },
          label: { type: "string", maxLength: 20, description: "Your own name before the value." },
          icon: {
            type: "string",
            description: "Your own icon: one emoji or up to two characters.",
          },
          maxWidth: { type: "integer", minimum: 4, maximum: 200 },
          depth: { type: "integer", minimum: 1, maximum: 10, description: "cwd only." },
          fish: {
            type: "boolean",
            description:
              "cwd and git: abbreviate parent folders or branch prefixes to their first letter.",
          },
          link: {
            enum: [true, false, "file", "vscode", "cursor", "zed"],
            description:
              "cwd, project (file/vscode/cursor/zed/true) and git, gitSha (true/false): opt-in OSC 8 clickable hyperlink.",
          },
          warn: percent("Caution level for this widget."),
          crit: percent("Danger level for this widget."),
          blink: { enum: [true, false, "warn"] },
          showBelow: percent("Quota widgets: hide while more than this % is left."),
          suffix: {
            type: "boolean",
            description:
              "Quota widgets (quota, fiveHourBar, fiveHourPct, weeklyBar, weeklyPct, thirdPartyFiveHour, thirdPartyWeekly): false drops the rem / used word after the percentage.",
          },
          badge: {
            type: "boolean",
            description:
              "context and contextPct: false hides the >200k badge; the danger color stays.",
          },
          showDisabled: {
            type: "boolean",
            description:
              "thirdPartyFiveHour: keep showing the 3P 5h bar when Antigravity marks quota.3p-5h disabled.",
          },
          coldWarn: {
            type: "boolean",
            description:
              "cacheHit: warn when a large prompt (>= 80K tokens by default) has a low cache hit rate (< 25% by default).",
          },
          coldBelow: percent(
            "cacheHit: cache hit percentage below which the cold-cache warning triggers (default 25)."
          ),
          coldMinTokens: {
            type: "integer",
            minimum: 0,
            description:
              "cacheHit: minimum prompt tokens for the cold-cache warning to trigger (default 80000).",
          },
          showAbove: percent(
            "Context and budget widgets (cost, costToday, costWeek, costMonth, costCycle, tokensToday, tokensWeek, tokensMonth, tokensCycle with budget): hide while less than this % is used."
          ),
          compactionLimit: {
            type: "integer",
            minimum: MIN_CONTEXT_TOKENS,
            maximum: MAX_CONTEXT_TOKENS,
            description:
              "Context widgets: soft token ceiling (e.g. 256000 or 512000) where auto-compaction starts below context_window_size. The percentage, meter and thresholds then measure against it, shown with a ~ as an estimate; ignored at or past the context window.",
          },
          pace: { type: "boolean", description: "Quota meters: show the pace marker." },
          paceDelta: {
            type: "boolean",
            description:
              "quota, fiveHourPct, weeklyPct: show how far usage is ahead of or behind an even pace.",
          },
          forecast: {
            enum: [true, false, "countdown", "time", "rate"],
            description:
              "quota, fiveHourPct, weeklyPct: estimate when quota runs out at your current pace (true follows resetFormat), or with rate show the average burn so far (%/h on 5h, %/d on 7d).",
          },
          meter: {
            enum: [...METER_STYLE_IDS],
            description:
              "context, fiveHourBar, weeklyBar, thirdPartyFiveHour, thirdPartyWeekly: meter style for this widget.",
          },
          format: { enum: ["countdown", "time", "both"], description: "Reset widgets." },
          short: { type: "boolean", description: "model: the short model name." },
          full: {
            type: "boolean",
            description:
              "sessionId: show the full session ID instead of the default 8-column prefix.",
          },
          fixedWidth: {
            type: "boolean",
            description:
              "agentState: keep the state text 10 columns wide, so later widgets don't move when the state changes.",
          },
          names: {
            type: "boolean",
            description:
              "tasks: name each subagent running in parallel (name: role), not just a lone one.",
          },
          split: {
            type: "boolean",
            description: "Token widgets (input/output apart) or cost (include subagent spend).",
          },
          bucket: {
            enum: ["auto", "gemini-weekly", "3p-weekly"],
            description:
              "tokensCycle and costCycle: weekly quota bucket whose reset_time defines the active cycle. auto (default) follows the active model and its tightest valid weekly quota.",
          },
          budget: {
            type: "number",
            minimum: 0.01,
            description:
              "tokensToday, tokensWeek, tokensMonth, tokensCycle (tokens), or cost, costToday, costWeek, costMonth, costCycle (USD).",
          },
          overage: {
            type: "number",
            minimum: 0,
            description:
              "cost, costToday, costWeek, costMonth, costCycle, tokensToday, tokensWeek, tokensMonth, tokensCycle (with budget): soft-target grace buffer above budget (warns past budget, danger at budget + overage).",
          },
          budgetMode: {
            enum: ["used", "remaining"],
            description:
              "cost, costToday, costWeek, costMonth, costCycle, tokensToday, tokensWeek, tokensMonth, tokensCycle (with budget): show spent/used (default) or remaining balance (+overage when exceeded).",
          },
          operation: {
            type: "boolean",
            description: "git: false hides the rebase or merge label (default true).",
          },
          cmd: {
            type: "string",
            description: "exec: the shell command to run (required for that widget).",
          },
          interval: {
            type: "number",
            minimum: 0,
            description: "exec: seconds the output is reused (default 10).",
          },
          timeout: {
            type: "number",
            exclusiveMinimum: 0,
            description:
              "exec: timeout in milliseconds (default 500; values higher than 5000 are treated as 5000).",
          },
          payload: {
            type: "boolean",
            description: "exec: send the session JSON on stdin (default false).",
          },
          colors: {
            type: "boolean",
            description: "exec: keep the command's ANSI colors (default false).",
          },
          text: { type: "string", description: "customText: the text to show." },
          var: {
            type: "string",
            pattern: "^[A-Za-z_][A-Za-z0-9_]{0,127}$",
            description: "env: environment variable name to display (hidden when unset).",
          },
        },
      },
    },
  };
}

module.exports = { buildConfigSchema, SCHEMA_URL };
