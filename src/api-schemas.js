// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Committed JSON Schemas for every public API result in src/api.js.
// Exported via `agy-powerline/schemas` so external consumers (such as Phase 2
// MCP tools) can reuse them directly as outputSchema contracts.

const { WIDGET_CATEGORY_ORDER } = require("./lib/catalog");

const SCHEMA_VERSION = 1;
const JSON_SCHEMA_DRAFT = "https://json-schema.org/draft/2020-12/schema";

function namedItemArraySchema() {
  return {
    type: "array",
    items: {
      type: "object",
      additionalProperties: false,
      required: ["id", "name", "description"],
      properties: {
        id: { type: "string", minLength: 1 },
        name: { type: "string" },
        description: { type: "string" },
      },
    },
  };
}

const PERIOD_TOTALS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "input",
    "output",
    "total",
    "cached",
    "cachedShare",
    "estimatedUsd",
    "cacheSavingsUsd",
  ],
  properties: {
    input: { type: "number", minimum: 0 },
    output: { type: "number", minimum: 0 },
    total: { type: "number", minimum: 0 },
    cached: { type: "number", minimum: 0 },
    cachedShare: { type: "number", minimum: 0 },
    estimatedUsd: { type: "number", minimum: 0 },
    cacheSavingsUsd: { type: "number", minimum: 0 },
  },
};

const VERSION_INFO_SCHEMA = {
  $schema: JSON_SCHEMA_DRAFT,
  type: "object",
  additionalProperties: false,
  required: [
    "schemaVersion",
    "cliVersion",
    "installedVersion",
    "nodeVersion",
    "sqliteAvailable",
    "platform",
    "isWsl",
  ],
  properties: {
    schemaVersion: { type: "integer", const: SCHEMA_VERSION },
    cliVersion: { type: "string", minLength: 1 },
    installedVersion: { type: ["string", "null"] },
    nodeVersion: { type: "string", minLength: 1 },
    sqliteAvailable: { type: "boolean" },
    platform: { type: "string", minLength: 1 },
    isWsl: { type: "boolean" },
  },
};

const STATUSLINE_CONFIG_SCHEMA = {
  $schema: JSON_SCHEMA_DRAFT,
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "exists", "valid", "parseError", "config", "warnings"],
  properties: {
    schemaVersion: { type: "integer", const: SCHEMA_VERSION },
    exists: { type: "boolean" },
    valid: { type: "boolean" },
    parseError: { type: ["string", "null"] },
    config: { type: ["object", "null"] },
    warnings: {
      type: "object",
      additionalProperties: false,
      required: ["unusableSettings", "overageIssues", "pricingIssues"],
      properties: {
        unusableSettings: { type: "array", items: { type: "string" } },
        overageIssues: { type: "array", items: { type: "string" } },
        pricingIssues: { type: "array", items: { type: "string" } },
      },
    },
  },
};

const AVAILABLE_WIDGETS_SCHEMA = {
  $schema: JSON_SCHEMA_DRAFT,
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "count", "categories", "widgets"],
  properties: {
    schemaVersion: { type: "integer", const: SCHEMA_VERSION },
    count: { type: "integer", minimum: 0 },
    categories: {
      type: "array",
      items: { type: "string", enum: [...WIDGET_CATEGORY_ORDER] },
    },
    widgets: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "id",
          "label",
          "summary",
          "description",
          "category",
          "unique",
          "layoutHelper",
          "requiresSqlite",
        ],
        properties: {
          id: { type: "string", minLength: 1 },
          label: { type: "string" },
          summary: { type: "string" },
          description: { type: "string" },
          category: { type: "string", enum: [...WIDGET_CATEGORY_ORDER] },
          unique: { type: "boolean" },
          layoutHelper: { type: "boolean" },
          requiresSqlite: { type: "boolean" },
          options: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["key", "label", "help"],
              properties: {
                key: { type: "string", minLength: 1 },
                label: { type: "string" },
                help: { type: "string" },
                values: {
                  type: "array",
                  items: { type: ["string", "number", "boolean", "null"] },
                },
                min: { type: "number" },
                max: { type: "number" },
                text: { type: "boolean" },
                fixed: { type: "boolean" },
              },
            },
          },
        },
      },
    },
  },
};

const THEMES_CATALOG_SCHEMA = {
  $schema: JSON_SCHEMA_DRAFT,
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "themes", "presets", "layouts", "caps", "gradients"],
  properties: {
    schemaVersion: { type: "integer", const: SCHEMA_VERSION },
    themes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "kind", "description", "aliases"],
        properties: {
          id: { type: "string", minLength: 1 },
          name: { type: "string" },
          kind: { type: "string", enum: ["dark", "light", "colorblind"] },
          description: { type: "string" },
          aliases: { type: "array", items: { type: "string" } },
        },
      },
    },
    presets: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "description", "widgetIds"],
        properties: {
          id: { type: "string", minLength: 1 },
          name: { type: "string" },
          description: { type: "string" },
          widgetIds: { type: "array", items: { type: "string" } },
        },
      },
    },
    layouts: namedItemArraySchema(),
    caps: namedItemArraySchema(),
    gradients: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "stops"],
        properties: {
          id: { type: "string", minLength: 1 },
          name: { type: "string" },
          stops: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

const USAGE_REPORT_SCHEMA = {
  $schema: JSON_SCHEMA_DRAFT,
  type: "object",
  additionalProperties: false,
  required: [
    "schemaVersion",
    "available",
    "reason",
    "nodeVersion",
    "timeZone",
    "days",
    "totals",
    "daily",
    "heatmapDays",
    "heatmap",
    "models",
    "knownModels",
    "meta",
    "costNote",
  ],
  properties: {
    schemaVersion: { type: "integer", const: SCHEMA_VERSION },
    available: { type: "boolean" },
    reason: { type: ["string", "null"], enum: ["sqlite_unavailable", null] },
    nodeVersion: { type: "string", minLength: 1 },
    timeZone: { type: "string", minLength: 1 },
    days: { type: "integer", enum: [7, 14, 30, 90] },
    totals: {
      type: ["object", "null"],
      additionalProperties: false,
      required: ["today", "week", "month"],
      properties: {
        today: PERIOD_TOTALS_SCHEMA,
        week: PERIOD_TOTALS_SCHEMA,
        month: PERIOD_TOTALS_SCHEMA,
      },
    },
    daily: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["date", ...PERIOD_TOTALS_SCHEMA.required],
        properties: {
          date: { type: "string" },
          ...PERIOD_TOTALS_SCHEMA.properties,
        },
      },
    },
    heatmapDays: { type: ["integer", "null"] },
    heatmap: {
      type: ["array", "null"],
      items: {
        type: "object",
        additionalProperties: false,
        required: ["date", "total"],
        properties: {
          date: { type: "string" },
          total: { type: "number", minimum: 0 },
        },
      },
    },
    models: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "model",
          "input",
          "output",
          "cached",
          "total",
          "share",
          "estimatedUsd",
          "cacheSavingsUsd",
        ],
        properties: {
          model: { type: "string" },
          input: { type: "number", minimum: 0 },
          output: { type: "number", minimum: 0 },
          cached: { type: "number", minimum: 0 },
          total: { type: "number", minimum: 0 },
          share: { type: "number", minimum: 0 },
          estimatedUsd: { type: "number", minimum: 0 },
          cacheSavingsUsd: { type: "number", minimum: 0 },
        },
      },
    },
    knownModels: { type: "array", items: { type: "string" } },
    meta: {
      type: ["object", "null"],
      additionalProperties: false,
      required: ["conversations", "scanned", "cached", "skipped", "truncated"],
      properties: {
        conversations: { type: "integer", minimum: 0 },
        scanned: { type: "integer", minimum: 0 },
        cached: { type: "integer", minimum: 0 },
        skipped: { type: "integer", minimum: 0 },
        truncated: { type: "boolean" },
      },
    },
    costNote: { type: "string", minLength: 1 },
  },
};

const QUOTA_REPORT_SCHEMA = {
  $schema: JSON_SCHEMA_DRAFT,
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "ok", "error", "fetchedAt", "buckets", "cycle", "display"],
  properties: {
    schemaVersion: { type: "integer", const: SCHEMA_VERSION },
    ok: { type: "boolean" },
    error: {
      type: ["string", "null"],
      enum: ["disabled_by_policy", "not_installed", "too_old", "timeout", "failed", null],
    },
    fetchedAt: { type: ["string", "null"], format: "date-time" },
    buckets: {
      type: ["object", "null"],
      additionalProperties: {
        type: "object",
        additionalProperties: false,
        required: [
          "group",
          "window",
          "disabled",
          "remainingFraction",
          "remainingPct",
          "usedPct",
          "elapsedPct",
          "resetTime",
          "resetInSeconds",
          "display",
        ],
        properties: {
          group: { type: "string" },
          window: { type: ["string", "null"], enum: ["5h", "weekly", null] },
          disabled: { type: "boolean" },
          remainingFraction: { type: ["number", "null"] },
          remainingPct: { type: ["number", "null"] },
          usedPct: { type: ["number", "null"] },
          elapsedPct: { type: ["number", "null"] },
          resetTime: { type: ["string", "null"], format: "date-time" },
          resetInSeconds: { type: ["integer", "null"], minimum: 0 },
          display: {
            type: "object",
            additionalProperties: false,
            required: ["resetFormatted", "paceDelta", "forecastCountdown"],
            properties: {
              resetFormatted: { type: ["string", "null"] },
              paceDelta: { type: ["string", "null"] },
              forecastCountdown: { type: ["string", "null"] },
            },
          },
        },
      },
    },
    cycle: {
      type: ["object", "null"],
      additionalProperties: false,
      required: ["bucket", "start", "reset", "input", "output", "total", "estimatedUsd"],
      properties: {
        bucket: { type: "string" },
        start: { type: "string", format: "date-time" },
        reset: { type: "string", format: "date-time" },
        input: { type: "number", minimum: 0 },
        output: { type: "number", minimum: 0 },
        total: { type: "number", minimum: 0 },
        estimatedUsd: { type: "number", minimum: 0 },
      },
    },
    display: {
      type: "object",
      additionalProperties: false,
      required: ["language", "status"],
      properties: {
        language: { type: "string", minLength: 1 },
        status: { type: ["string", "null"] },
      },
    },
  },
};

const DIAGNOSTICS_SCHEMA = {
  $schema: JSON_SCHEMA_DRAFT,
  type: "object",
  additionalProperties: false,
  required: [
    "schemaVersion",
    "status",
    "cliVersion",
    "installedVersion",
    "platform",
    "isWsl",
    "windowsNodeOnWsl",
    "nodeVersion",
    "nodePath",
    "sqliteAvailable",
    "term",
    "colorterm",
    "colorDepth",
    "installDir",
    "configPath",
    "settingsPath",
    "hasStatuslineScript",
    "hasLauncher",
    "launcherNode",
    "settings",
    "config",
    "env",
    "cmdBreakingChars",
    "problemLog",
    "checks",
    "failedCount",
    "warningCount",
  ],
  properties: {
    schemaVersion: { type: "integer", const: SCHEMA_VERSION },
    status: { type: "string", enum: ["ok", "warn", "fail"] },
    cliVersion: { type: "string", minLength: 1 },
    installedVersion: { type: ["string", "null"] },
    platform: { type: "string", minLength: 1 },
    isWsl: { type: "boolean" },
    windowsNodeOnWsl: { type: "boolean" },
    nodeVersion: { type: "string", minLength: 1 },
    nodePath: { type: "string" },
    sqliteAvailable: { type: "boolean" },
    term: { type: "string" },
    colorterm: { type: "string" },
    colorDepth: { type: "string" },
    installDir: { type: "string" },
    configPath: { type: "string" },
    settingsPath: { type: "string" },
    hasStatuslineScript: { type: "boolean" },
    hasLauncher: { type: "boolean" },
    launcherNode: {
      type: ["object", "null"],
      additionalProperties: false,
      required: ["path", "fromPath", "missing"],
      properties: {
        path: { type: ["string", "null"] },
        fromPath: { type: "boolean" },
        missing: { type: "boolean" },
      },
    },
    settings: {
      type: "object",
      additionalProperties: false,
      required: [
        "configured",
        "overrides",
        "stackWithDefault",
        "padding",
        "enabled",
        "matchesInstall",
        "legacyDirectNode",
      ],
      properties: {
        configured: { type: "boolean" },
        overrides: { type: "string" },
        stackWithDefault: { type: "boolean" },
        padding: { type: ["number", "null"] },
        enabled: { type: "boolean" },
        matchesInstall: { type: "boolean" },
        legacyDirectNode: { type: "boolean" },
      },
    },
    config: {
      type: "object",
      additionalProperties: false,
      required: [
        "exists",
        "valid",
        "error",
        "unsupportedLanguage",
        "missingUsageSqlite",
        "unusableSettings",
        "overageIssues",
        "pricingIssues",
      ],
      properties: {
        exists: { type: "boolean" },
        valid: { type: "boolean" },
        error: { type: ["string", "null"] },
        unsupportedLanguage: { type: ["string", "null"] },
        missingUsageSqlite: { type: "boolean" },
        unusableSettings: { type: "array", items: { type: "string" } },
        overageIssues: { type: "array", items: { type: "string" } },
        pricingIssues: { type: "array", items: { type: "string" } },
      },
    },
    env: {
      type: "object",
      additionalProperties: false,
      required: ["disabled"],
      properties: {
        disabled: { type: "boolean" },
      },
    },
    cmdBreakingChars: { type: "array", items: { type: "string" } },
    problemLog: {
      type: "object",
      additionalProperties: false,
      required: ["count", "entries"],
      properties: {
        count: { type: "integer", minimum: 0 },
        entries: { type: ["array", "null"], items: { type: "object" } },
      },
    },
    checks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "status", "summary", "fix"],
        properties: {
          id: { type: "string" },
          status: { type: "string", enum: ["pass", "warn", "fail"] },
          summary: { type: "string" },
          fix: { type: ["string", "null"] },
        },
      },
    },
    failedCount: { type: "integer", minimum: 0 },
    warningCount: { type: "integer", minimum: 0 },
  },
};

const API_SCHEMAS = {
  getVersionInfo: VERSION_INFO_SCHEMA,
  getStatuslineConfig: STATUSLINE_CONFIG_SCHEMA,
  getAvailableWidgets: AVAILABLE_WIDGETS_SCHEMA,
  getThemesCatalog: THEMES_CATALOG_SCHEMA,
  getUsageReport: USAGE_REPORT_SCHEMA,
  getQuotaReport: QUOTA_REPORT_SCHEMA,
  runDiagnostics: DIAGNOSTICS_SCHEMA,
};

module.exports = {
  SCHEMA_VERSION,
  VERSION_INFO_SCHEMA,
  STATUSLINE_CONFIG_SCHEMA,
  AVAILABLE_WIDGETS_SCHEMA,
  THEMES_CATALOG_SCHEMA,
  USAGE_REPORT_SCHEMA,
  QUOTA_REPORT_SCHEMA,
  DIAGNOSTICS_SCHEMA,
  API_SCHEMAS,
};
