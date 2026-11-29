// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Offline local USD cost model for multi-day spend widgets (costToday,
// costWeek, costMonth) and `agy-powerline usage`. Zero runtime dependencies
// and zero network calls.
//
// Default rates (USD per 1M tokens) follow alanblythe/antigravity-quota-portal
// (config/model_pricing.json); model ID and placeholder normalization follows
// ccusage's Antigravity adapter (MIT, rust/adapters/antigravity/src/parser/model.rs).

const { stripControl } = require("./text-width");

const CONTEXT_TIER_THRESHOLD = 200000;
const MAX_MODEL_KEY_LEN = 64;
const MAX_PRICING_OVERRIDES = 100;
const MAX_RATE_PER_MILLION = 1e6;
const DEFAULT_RATIOS = [0.8, 0.15, 0.05];

// USD per 1M tokens. Models with `inputGt` / `outputGt` / `cachedGt` charge
// those rates for a whole request once its prompt exceeds 200K tokens (see
// isLongContextRequest). `ratios` holds the
// blended [input, output, cached] weights used only when combined fallback
// counts without a split are priced.
const DEFAULT_PRICING = {
  "gemini-4-argon": {
    input: 1.25,
    output: 10.0,
    cached: 0.125,
    ratios: [0.7, 0.2, 0.1],
  },
  "gemini-3-pro": {
    input: 2.0,
    output: 12.0,
    cached: 0.2,
    inputGt: 4.0,
    outputGt: 18.0,
    cachedGt: 0.4,
    ratios: [0.7, 0.2, 0.1],
  },
  "gemini-3.8-flash": {
    input: 0.75,
    output: 3.75,
    cached: 0.075,
    ratios: [0.8, 0.15, 0.05],
  },
  "gemini-3.7-flash": {
    input: 0.75,
    output: 3.75,
    cached: 0.075,
    ratios: [0.8, 0.15, 0.05],
  },
  "gemini-3.6-flash": {
    input: 0.75,
    output: 3.75,
    cached: 0.075,
    ratios: [0.8, 0.15, 0.05],
  },
  "gemini-3.5-flash-lite": {
    input: 0.3,
    output: 2.5,
    cached: 0.03,
    ratios: [0.8, 0.15, 0.05],
  },
  "gemini-3.5-flash": {
    input: 1.5,
    output: 9.0,
    cached: 0.15,
    ratios: [0.75, 0.2, 0.05],
  },
  "gemini-3.1-flash-lite": {
    input: 0.25,
    output: 1.5,
    cached: 0.025,
    ratios: [0.8, 0.15, 0.05],
  },
  "gemini-3-flash": {
    input: 0.5,
    output: 3.0,
    cached: 0.05,
    ratios: [0.8, 0.15, 0.05],
  },
  "gemini-2.5-pro": {
    input: 1.25,
    output: 10.0,
    cached: 0.125,
    inputGt: 2.5,
    outputGt: 15.0,
    cachedGt: 0.25,
    ratios: [0.7, 0.2, 0.1],
  },
  "gemini-2.5-flash": {
    input: 0.3,
    output: 2.5,
    cached: 0.03,
    ratios: [0.8, 0.15, 0.05],
  },
  "claude-opus-5.5": {
    input: 4.0,
    output: 20.0,
    cached: 0.2,
    ratios: [0.75, 0.2, 0.05],
  },
  "claude-sonnet-5.5": {
    input: 2.0,
    output: 10.0,
    cached: 0.1,
    ratios: [0.75, 0.2, 0.05],
  },
  default_fallback: {
    input: 0.75,
    output: 3.75,
    cached: 0.075,
    ratios: DEFAULT_RATIOS,
  },
};

// Verified protobuf model_id enum values from ccusage's Antigravity adapter.
const MODEL_ID_MAP = {
  246: "gemini-2.5-pro",
  312: "gemini-2.5-flash",
  313: "gemini-2.5-flash-thinking",
  329: "gemini-2.5-flash-thinking",
  330: "gemini-2.5-flash-lite",
  281: "claude-sonnet-4",
  282: "claude-sonnet-4",
  290: "claude-opus-4",
  291: "claude-opus-4",
  333: "claude-4.5-sonnet",
  334: "claude-4.5-sonnet",
  340: "claude-4.5-haiku",
  341: "claude-4.5-haiku",
  342: "model_openai_gpt_oss_120b_medium",
};

// Verified placeholder and display-name aliases from ccusage's Antigravity adapter.
const MODEL_ALIASES = {
  "gemini 3.8 flash": "gemini-3.8-flash",
  "gemini 3.8 flash thinking": "gemini-3.8-flash",
  "gemini 3.7 flash": "gemini-3.7-flash",
  "gemini 3.7 flash thinking": "gemini-3.7-flash",
  "gemini 3.7 pro": "gemini-3.7-pro",
  "gemini 3.7 pro thinking": "gemini-3.7-pro",
  "gemini 3.6 flash": "gemini-3.6-flash",
  "gemini 3 flash": "gemini-3.6-flash",
  "gemini 3.6 pro": "gemini-3.6-pro",
  "gemini 3 pro": "gemini-3-pro",
  "gemini 3 pro thinking": "gemini-3-pro",
  "gemini 3.1 pro": "gemini-3.1-pro",
  "gemini 4 argon": "gemini-4-argon",
  "gemini 2.5 flash": "gemini-2.5-flash",
  "gemini 2.5 pro": "gemini-2.5-pro",
  "gemini 2.0 flash": "gemini-2.0-flash",
  "gemini 2 flash": "gemini-2.0-flash",
  "gemini 2.0 pro": "gemini-2.0-pro",
  "gemini 1.5 flash": "gemini-1.5-flash",
  "gemini 1.5 pro": "gemini-1.5-pro",
  model_placeholder_m318: "gemini-3.8-flash-high",
  model_placeholder_m319: "gemini-3.8-flash-medium",
  model_placeholder_m320: "gemini-3.8-flash-low",
  model_placeholder_m298: "gemini-3.7-flash-high",
  model_placeholder_m299: "gemini-3.7-flash-medium",
  model_placeholder_m300: "gemini-3.7-flash-low",
  model_placeholder_m71: "gemini-3.6-flash-high",
  model_placeholder_m72: "gemini-3.6-flash-medium",
  model_placeholder_m73: "gemini-3.6-flash-low",
  model_placeholder_m417: "gemini-4-argon",
  model_placeholder_m418: "gemini-4-argon",
  model_placeholder_m419: "gemini-4-argon",
  model_placeholder_m402: "claude-opus-5.5",
  model_placeholder_m50: "gemini-3.1-flash-lite",
  model_placeholder_m26: "claude-opus-4-6",
  model_placeholder_m35: "claude-sonnet-4-6",
  model_placeholder_m36: "gemini-3.1-pro",
  model_placeholder_m37: "gemini-3.1-pro",
  model_placeholder_m16: "gemini-3.1-pro",
  model_placeholder_m18: "gemini-3-flash-preview",
  model_placeholder_m84: "gemini-3-flash-preview",
  model_placeholder_m47: "gemini-3-flash-preview",
  model_placeholder_m132: "gemini-3.5-flash-high",
  model_placeholder_m133: "gemini-3.5-flash-high",
  model_placeholder_m187: "gemini-3.5-flash-extra-low",
  model_placeholder_m20: "gemini-3.5-flash-medium",
  model_openai_gpt_oss_120b_medium: "gpt-oss-120b-medium",
  "gemini-pro-default": "gemini-3.1-pro",
  "gemini-pro-agent": "gemini-3.1-pro",
  "gemini-3-flash-agent": "gemini-3.5-flash-high",
  "gemini-3-flash-agent-a": "gemini-3.5-flash-high",
  "gemini-3-flash-agent-b": "gemini-3.5-flash-high",
  "gemini-3-flash-a": "gemini-3.5-flash-high",
  "gemini-3-flash-b": "gemini-3.5-flash-high",
  "gemini-3-flash-c": "gemini-3-flash-preview",
  "gemini-3-flash": "gemini-3-flash-preview",
  "gemini-3.5-flash-low": "gemini-3.5-flash-medium",
  "gemini-3.1-pro-high": "gemini-3.1-pro",
  "gemini-3.1-pro-low": "gemini-3.1-pro",
  "gemini-3-pro-high": "gemini-3-pro",
  "gemini-3-pro-low": "gemini-3-pro",
  "claude 3.7 sonnet": "claude-3-7-sonnet",
  "claude 3.7 sonnet thinking": "claude-3-7-sonnet",
  "claude 3.5 sonnet": "claude-3-5-sonnet",
  "claude 3.5 haiku": "claude-3-5-haiku",
  "claude 3 opus": "claude-3-opus",
  "claude opus 5.5": "claude-opus-5.5",
  "claude sonnet 5.5": "claude-sonnet-5.5",
  "claude-opus-5-5": "claude-opus-5.5",
  "claude-sonnet-5-5": "claude-sonnet-5.5",
};

// Ordered match rules mirroring antigravity-quota-portal's pricing matrix.
// More specific variants (e.g. flash-lite) come before broader families.
const BUILTIN_MATCHERS = [
  [/4[-_ ]argon/, "gemini-4-argon"],
  [/3\.1[-_ ]pro|3[-_ ]pro/, "gemini-3-pro"],
  [/3\.8[-_ ]flash/, "gemini-3.8-flash"],
  [/3\.7[-_ ]flash/, "gemini-3.7-flash"],
  [/3\.6[-_ ]flash/, "gemini-3.6-flash"],
  [/3\.5[-_ ]flash[-_ ]lite/, "gemini-3.5-flash-lite"],
  [/3\.5[-_ ]flash/, "gemini-3.5-flash"],
  [/3\.1[-_ ]flash[-_ ]lite/, "gemini-3.1-flash-lite"],
  [/3[-_ ]flash/, "gemini-3-flash"],
  [/2\.5[-_ ]pro/, "gemini-2.5-pro"],
  [/2\.5[-_ ]flash/, "gemini-2.5-flash"],
  [/opus[-_ ]?5[.-]5/, "claude-opus-5.5"],
  [/sonnet[-_ ]?5[.-]5/, "claude-sonnet-5.5"],
];

function sanitizeModelKey(raw) {
  if (typeof raw !== "string") {
    return "";
  }
  return stripControl(raw).replace(/\s+/g, " ").trim().slice(0, MAX_MODEL_KEY_LEN);
}

function normalizeModelName(raw) {
  const cleaned = sanitizeModelKey(raw);
  if (!cleaned) {
    return "";
  }
  const lower = cleaned.toLowerCase();
  const paren = lower.indexOf("(");
  const base = (paren >= 0 ? lower.slice(0, paren) : lower).trim();
  if (Object.hasOwn(MODEL_ALIASES, base)) {
    return MODEL_ALIASES[base];
  }
  const dashed = base.replace(/\s+/g, "-");
  if (Object.hasOwn(MODEL_ALIASES, dashed)) {
    return MODEL_ALIASES[dashed];
  }
  if (dashed.startsWith("gemini-") || dashed.startsWith("claude-") || dashed.startsWith("gpt-")) {
    return dashed.slice(0, MAX_MODEL_KEY_LEN);
  }
  return lower.slice(0, MAX_MODEL_KEY_LEN);
}

function modelFromId(id) {
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    return "";
  }
  if (Object.hasOwn(MODEL_ID_MAP, id)) {
    return normalizeModelName(MODEL_ID_MAP[id]);
  }
  if (id >= 1000 && id <= 100000) {
    return normalizeModelName(`model_placeholder_m${id - 1000}`);
  }
  return "";
}

function isResolvedModel(name) {
  return Boolean(name && name !== "unknown" && !name.startsWith("model_placeholder_m"));
}

// Resolves the best sanitized model identifier from a ModelUsage message and
// its enclosing generator/step row metadata.
function resolveEntryModel(usageModelId, rowModelId, rowModelName) {
  const fromUsageId = modelFromId(usageModelId);
  const fromRowId = modelFromId(rowModelId);
  const fromRowName = normalizeModelName(rowModelName);
  const sameId = !usageModelId || !rowModelId || usageModelId === rowModelId;

  if (isResolvedModel(fromUsageId)) {
    return fromUsageId;
  }
  if (sameId && isResolvedModel(fromRowName)) {
    return fromRowName;
  }
  if (isResolvedModel(fromRowId)) {
    return fromRowId;
  }
  return fromUsageId || fromRowName || fromRowId || "unknown";
}

function validRate(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_RATE_PER_MILLION
  );
}

function hasTierRates(pricing) {
  return (
    validRate(pricing?.inputGt) || validRate(pricing?.outputGt) || validRate(pricing?.cachedGt)
  );
}

// Prompt size of one model request. Antigravity's ModelUsage reports input (2),
// cache creation (4) and cache read (5) as separate, additive counts, so the
// prompt is their sum. ccusage's Antigravity adapter adds them the same way.
function promptTokens(request) {
  return nonNeg(request?.input) + nonNeg(request?.cached) + nonNeg(request?.cacheCreate);
}

// Gemini picks the long-context tier per request, from that request's own prompt
// (strictly more than 200K tokens), and then bills the whole request, output
// included, at the tier rates. Usage summed over a conversation or a day never
// selects the tier. ccusage-core does the same (cost.rs, LongContextMode::WholeRequest).
function isLongContextRequest(request) {
  return promptTokens(request) > CONTEXT_TIER_THRESHOLD;
}

// Gemini's cached-input rate follows the selected input tier, so an omitted
// `cachedGt` scales the base cached rate by inputGt / input.
function scaledCachedGt(cached, input, inputGt) {
  return input > 0 ? (cached * inputGt) / input : cached;
}

// Validates and normalizes user `pricing` overrides from statusline.config.json.
// Invalid entries are dropped so hand-edited configs never produce NaN or crash.
function normalizePricingOverrides(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const out = Object.create(null);
  let count = 0;
  for (const [rawKey, spec] of Object.entries(raw)) {
    if (count >= MAX_PRICING_OVERRIDES) {
      break;
    }
    const key = sanitizeModelKey(rawKey).toLowerCase();
    if (!key || !spec || typeof spec !== "object" || Array.isArray(spec)) {
      continue;
    }
    if (!validRate(spec.input) || !validRate(spec.output)) {
      continue;
    }
    const cached = spec.cached === undefined ? 0 : spec.cached;
    if (!validRate(cached)) {
      continue;
    }
    const entry = { input: spec.input, output: spec.output, cached };
    const hasGt =
      spec.inputGt !== undefined || spec.outputGt !== undefined || spec.cachedGt !== undefined;
    if (hasGt) {
      const inputGt = spec.inputGt === undefined ? entry.input : spec.inputGt;
      const outputGt = spec.outputGt === undefined ? entry.output : spec.outputGt;
      if (!validRate(inputGt) || !validRate(outputGt)) {
        continue;
      }
      const cachedGt =
        spec.cachedGt === undefined
          ? scaledCachedGt(entry.cached, entry.input, inputGt)
          : spec.cachedGt;
      if (!validRate(cachedGt)) {
        continue;
      }
      entry.inputGt = inputGt;
      entry.outputGt = outputGt;
      entry.cachedGt = cachedGt;
    }
    out[key] = entry;
    count += 1;
  }
  return count > 0 ? out : null;
}

// Reports misconfigured `pricing` settings for doctor / config-check.
function pricingIssues(raw) {
  if (raw?.pricing === undefined) {
    return [];
  }
  if (!raw.pricing || typeof raw.pricing !== "object" || Array.isArray(raw.pricing)) {
    return ["pricing (not an object)"];
  }
  const issues = [];
  for (const [rawKey, spec] of Object.entries(raw.pricing)) {
    const key = sanitizeModelKey(rawKey) || "(empty)";
    if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
      issues.push(`pricing["${key}"] (not an object)`);
      continue;
    }
    if (!validRate(spec.input) || !validRate(spec.output)) {
      issues.push(`pricing["${key}"] (input and output must be finite numbers >= 0)`);
      continue;
    }
    if (spec.cached !== undefined && !validRate(spec.cached)) {
      issues.push(`pricing["${key}"].cached (must be a finite number >= 0)`);
    }
    for (const field of ["inputGt", "outputGt", "cachedGt"]) {
      if (spec[field] !== undefined && !validRate(spec[field])) {
        issues.push(`pricing["${key}"].${field} (must be a finite number >= 0)`);
      }
    }
    // The tier is split per request when conversations are read and then
    // cached, so a per-model threshold can't apply: report it rather than ignore it silently.
    if (spec.threshold !== undefined) {
      issues.push(
        `pricing["${key}"].threshold (not configurable: the >200K tier is fixed at ${CONTEXT_TIER_THRESHOLD} prompt tokens per request)`
      );
    }
  }
  return issues;
}

function matchModelPricing(modelName, rawOverrides) {
  const overrides = normalizePricingOverrides(rawOverrides);
  const norm = normalizeModelName(modelName) || sanitizeModelKey(modelName).toLowerCase();
  const dotted = norm.replace(/-(\d+)-(\d+)(?=$|-)/g, "-$1.$2");

  if (overrides) {
    if (norm && Object.hasOwn(overrides, norm)) {
      return { ...DEFAULT_PRICING.default_fallback, ...overrides[norm] };
    }
    if (dotted && Object.hasOwn(overrides, dotted)) {
      return { ...DEFAULT_PRICING.default_fallback, ...overrides[dotted] };
    }
    const overrideKeys = Object.keys(overrides)
      .filter((key) => key !== "default_fallback")
      .sort((a, b) => b.length - a.length);
    for (const key of overrideKeys) {
      if ((norm && norm.includes(key)) || (dotted && dotted.includes(key))) {
        return { ...DEFAULT_PRICING.default_fallback, ...overrides[key] };
      }
    }
  }

  if (norm && Object.hasOwn(DEFAULT_PRICING, norm)) {
    return DEFAULT_PRICING[norm];
  }
  if (dotted && Object.hasOwn(DEFAULT_PRICING, dotted)) {
    return DEFAULT_PRICING[dotted];
  }
  if (norm) {
    for (const [pattern, target] of BUILTIN_MATCHERS) {
      if (pattern.test(norm) || pattern.test(dotted)) {
        return DEFAULT_PRICING[target];
      }
    }
  }

  if (overrides && Object.hasOwn(overrides, "default_fallback")) {
    return { ...DEFAULT_PRICING.default_fallback, ...overrides.default_fallback };
  }
  return DEFAULT_PRICING.default_fallback;
}

function nonNeg(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// Estimates USD spend for one model's token bucket.
// Granular tokens use exact per-category rates (and >200K tier rates when
// applicable). Any unsplit `fallback` count uses the model's blended ratios.
function estimateBucketCost(bucket, pricing = DEFAULT_PRICING.default_fallback) {
  if (!bucket || typeof bucket !== "object") {
    return 0;
  }
  const pIn = nonNeg(pricing.input);
  const pOut = nonNeg(pricing.output);
  const pCache = nonNeg(pricing.cached);
  // `*Gt` buckets hold whole requests whose own prompt exceeded 200K tokens;
  // models without tier rates bill them at base rates.
  const hasTier = hasTierRates(pricing);
  const pInGt = hasTier && validRate(pricing.inputGt) ? pricing.inputGt : pIn;
  const pOutGt = hasTier && validRate(pricing.outputGt) ? pricing.outputGt : pOut;
  const pCacheGt =
    hasTier && validRate(pricing.cachedGt) ? pricing.cachedGt : scaledCachedGt(pCache, pIn, pInGt);

  const input = nonNeg(bucket.input);
  const output = nonNeg(bucket.output);
  const cached = nonNeg(bucket.cached);
  const cacheCreate = nonNeg(bucket.cacheCreate);
  const inputGt = nonNeg(bucket.inputGt);
  const outputGt = nonNeg(bucket.outputGt);
  const cachedGt = nonNeg(bucket.cachedGt);
  const cacheCreateGt = nonNeg(bucket.cacheCreateGt);
  const fallback = nonNeg(bucket.fallback);

  const baseSpend = ((input + cacheCreate) * pIn + cached * pCache + output * pOut) / 1e6;
  const gtSpend =
    ((inputGt + cacheCreateGt) * pInGt + cachedGt * pCacheGt + outputGt * pOutGt) / 1e6;

  let fallbackSpend = 0;
  if (fallback > 0) {
    const [wIn, wOut, wCache] =
      Array.isArray(pricing.ratios) && pricing.ratios.length === 3
        ? pricing.ratios
        : DEFAULT_RATIOS;
    const blendedRate = nonNeg(wIn) * pIn + nonNeg(wOut) * pOut + nonNeg(wCache) * pCache;
    fallbackSpend = (fallback * blendedRate) / 1e6;
  }

  const total = baseSpend + gtSpend + fallbackSpend;
  return Number.isFinite(total) && total > 0 ? total : 0;
}

function estimateModelsCost(models, rawOverrides) {
  if (!models || typeof models !== "object") {
    return 0;
  }
  const overrides = normalizePricingOverrides(rawOverrides);
  let total = 0;
  for (const [model, bucket] of Object.entries(models)) {
    total += estimateBucketCost(bucket, matchModelPricing(model, overrides));
  }
  return Number.isFinite(total) && total > 0 ? total : 0;
}

module.exports = {
  CONTEXT_TIER_THRESHOLD,
  MAX_MODEL_KEY_LEN,
  DEFAULT_RATIOS,
  DEFAULT_PRICING,
  MODEL_ID_MAP,
  MODEL_ALIASES,
  sanitizeModelKey,
  normalizeModelName,
  modelFromId,
  isResolvedModel,
  resolveEntryModel,
  normalizePricingOverrides,
  pricingIssues,
  matchModelPricing,
  promptTokens,
  isLongContextRequest,
  estimateBucketCost,
  estimateModelsCost,
};
