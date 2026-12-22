// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Offline local USD cost model for multi-day spend widgets (costToday,
// costWeek, costMonth) and `agy-powerline usage`. Zero runtime dependencies
// and zero network calls.
//
// Default rates are USD per 1M tokens: list prices of the models agy offers
// (Gemini Helium, Gemini 4 Hydrogen, Neon and Carbon, Claude Opus 5.5 and
// Sonnet 5.5) on the Gemini API Standard paid tier and the Claude API, from
// December 2026 (agy can't tell Batch from Standard, so estimates use Standard).
// None of them has an over-200K tier. Claude cache writes use the default
// 5-minute TTL multiplier (1.25x input). Starting 2027-01-12, Gemini 4 cache
// writes cost 1.25x input (Batch is excluded upstream); days before keep the
// 1.0x input rate. Carbon keeps its $2/$10/$0.10 introductory rates for days
// before 2026-12-01. Any other model uses default_fallback. Model placeholders
// map to names as agy's conversation databases record them.

const { stripControl } = require("./text-width");

const CONTEXT_TIER_THRESHOLD = 200000;
const MAX_MODEL_KEY_LEN = 64;
const MAX_PRICING_OVERRIDES = 100;
const MAX_RATE_PER_MILLION = 1e6;
const DEFAULT_RATIOS = [0.8, 0.15, 0.05];

// USD per 1M tokens. `cacheWrite` defaults to `input` when omitted. A rate set
// with `inputGt` / `outputGt` / `cachedGt` / `cacheWriteGt` (only through the
// "pricing" setting) charges a whole request at those rates once its prompt
// exceeds 200K tokens (see isLongContextRequest). `ratios` holds the blended
// [input, output, cached] weights used only when combined fallback counts
// without a split are priced.
const DEFAULT_PRICING = {
  // No cacheWrite fee: Helium's pricing row says "Implicit caching only" with
  // no storage fee, and no official page puts it under "Gemini 4 models" for
  // the 2027-01-12 1.25x cache-write change.
  "gemini-helium": { input: 1.5, output: 7.5, cached: 0.075, ratios: [0.7, 0.2, 0.1] },
  "gemini-4-hydrogen": {
    input: 1.5,
    output: 7.5,
    cached: 0.075,
    cacheWrite: 1.875,
    ratios: [0.7, 0.2, 0.1],
  },
  "gemini-4-neon": {
    input: 3.0,
    output: 15.0,
    cached: 0.15,
    cacheWrite: 3.75,
    ratios: [0.7, 0.2, 0.1],
  },
  "gemini-4-carbon": {
    input: 4.0,
    output: 20.0,
    cached: 0.2,
    cacheWrite: 5.0,
    ratios: [0.7, 0.2, 0.1],
  },
  "claude-opus-5.5": {
    input: 4.0,
    output: 20.0,
    cached: 0.2,
    cacheWrite: 5.0,
    ratios: [0.75, 0.2, 0.05],
  },
  "claude-sonnet-5.5": {
    input: 2.0,
    output: 10.0,
    cached: 0.1,
    cacheWrite: 2.5,
    ratios: [0.75, 0.2, 0.05],
  },
  default_fallback: { input: 0.75, output: 3.75, cached: 0.075, ratios: DEFAULT_RATIOS },
};

// Historical rates effective strictly before `until` ("YYYY-MM-DD").
// Keep each model's entries sorted by `until`: resolveBuiltinRates returns the
// first match with dateKey < until.
const DATED_PRICING = {
  "gemini-4-hydrogen": [
    {
      until: "2027-01-12",
      rates: { input: 1.5, output: 7.5, cached: 0.075, ratios: [0.7, 0.2, 0.1] },
    },
  ],
  "gemini-4-neon": [
    {
      until: "2027-01-12",
      rates: { input: 3.0, output: 15.0, cached: 0.15, ratios: [0.7, 0.2, 0.1] },
    },
  ],
  "gemini-4-carbon": [
    {
      until: "2026-12-01",
      rates: { input: 2.0, output: 10.0, cached: 0.1, ratios: [0.7, 0.2, 0.1] },
    },
    {
      until: "2027-01-12",
      rates: { input: 4.0, output: 20.0, cached: 0.2, ratios: [0.7, 0.2, 0.1] },
    },
  ],
};

// Display names and model placeholders (model_id - 1000) as agy records them.
// Placeholders were confirmed against the model names stored next to them in
// real conversations.
const MODEL_ALIASES = {
  "gemini helium": "gemini-helium",
  "gemini 4 hydrogen": "gemini-4-hydrogen",
  "gemini 4 neon": "gemini-4-neon",
  "gemini 4 carbon": "gemini-4-carbon",
  // Newer names of the same models, without the "4" (agy 1.6.1).
  "gemini-hydrogen": "gemini-4-hydrogen",
  "gemini-neon": "gemini-4-neon",
  "gemini-carbon": "gemini-4-carbon",
  "gemini-argon": "gemini-4-argon",
  "claude opus 5.5": "claude-opus-5.5",
  "claude sonnet 5.5": "claude-sonnet-5.5",
  "claude-opus-5-5": "claude-opus-5.5",
  "claude-sonnet-5-5": "claude-sonnet-5.5",
  model_placeholder_m427: "gemini-4-carbon",
  model_placeholder_m437: "gemini-4-carbon",
  model_placeholder_m525: "gemini-4-hydrogen",
  model_placeholder_m530: "gemini-4-hydrogen",
  model_placeholder_m532: "gemini-4-neon",
  model_placeholder_m533: "gemini-4-neon",
  model_placeholder_m534: "gemini-4-neon",
  model_placeholder_m535: "gemini-4-neon",
  model_placeholder_m401: "claude-opus-5.5",
  model_placeholder_m402: "claude-opus-5.5",
};

// Ordered match rules from model names (with effort suffixes such as
// "-tiered-high" or "-5-medium") to their rates.
const BUILTIN_MATCHERS = [
  [/(?:^|[-_ ])helium(?:$|[-_ ])/, "gemini-helium"],
  [/4[-_ ]hydrogen|gemini[-_ ]hydrogen(?![a-z])/, "gemini-4-hydrogen"],
  [/4[-_ ]neon|gemini[-_ ]neon(?![a-z])/, "gemini-4-neon"],
  [/4[-_ ]carbon|gemini[-_ ]carbon(?![a-z])/, "gemini-4-carbon"],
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
  if (dashed.startsWith("gemini-") || dashed.startsWith("claude-")) {
    return dashed.slice(0, MAX_MODEL_KEY_LEN);
  }
  return lower.slice(0, MAX_MODEL_KEY_LEN);
}

function modelFromId(id) {
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    return "";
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
    validRate(pricing?.inputGt) ||
    validRate(pricing?.outputGt) ||
    validRate(pricing?.cachedGt) ||
    validRate(pricing?.cacheWriteGt)
  );
}

// Prompt size of one model request. Antigravity's ModelUsage reports input (2),
// cache creation (4) and cache read (5) as separate, additive counts, so the
// prompt is their sum.
function promptTokens(request) {
  return nonNeg(request?.input) + nonNeg(request?.cached) + nonNeg(request?.cacheCreate);
}

// Gemini picks the long-context tier per request, from that request's own prompt
// (strictly more than 200K tokens), and then bills the whole request, output
// included, at the tier rates. Usage summed over a conversation or a day never
// selects the tier.
function isLongContextRequest(request) {
  return promptTokens(request) > CONTEXT_TIER_THRESHOLD;
}

// Secondary input rates (`cached`, `cacheWrite`) scale with the >200K input
// tier when their tier-specific override is omitted.
function scaledRateGt(rate, input, inputGt) {
  return input > 0 ? (rate * inputGt) / input : rate;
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
    // Either name of a model works as a key ("gemini-neon", "gemini-4-neon").
    const name = sanitizeModelKey(rawKey).toLowerCase();
    const alias = [name, name.replace(/ /g, "-")].find((k) => Object.hasOwn(MODEL_ALIASES, k));
    const key = alias ? MODEL_ALIASES[alias] : name;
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
    if (spec.cacheWrite !== undefined) {
      if (!validRate(spec.cacheWrite)) {
        continue;
      }
      entry.cacheWrite = spec.cacheWrite;
    }
    const hasGt =
      spec.inputGt !== undefined ||
      spec.outputGt !== undefined ||
      spec.cachedGt !== undefined ||
      spec.cacheWriteGt !== undefined;
    if (hasGt) {
      const inputGt = spec.inputGt === undefined ? entry.input : spec.inputGt;
      const outputGt = spec.outputGt === undefined ? entry.output : spec.outputGt;
      if (!validRate(inputGt) || !validRate(outputGt)) {
        continue;
      }
      const cachedGt =
        spec.cachedGt === undefined
          ? scaledRateGt(entry.cached, entry.input, inputGt)
          : spec.cachedGt;
      if (!validRate(cachedGt)) {
        continue;
      }
      if (spec.cacheWriteGt !== undefined || entry.cacheWrite !== undefined) {
        const cacheWriteGt =
          spec.cacheWriteGt === undefined
            ? scaledRateGt(entry.cacheWrite, entry.input, inputGt)
            : spec.cacheWriteGt;
        if (!validRate(cacheWriteGt)) {
          continue;
        }
        entry.cacheWriteGt = cacheWriteGt;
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
    for (const field of [
      "cached",
      "cacheWrite",
      "inputGt",
      "outputGt",
      "cachedGt",
      "cacheWriteGt",
    ]) {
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

function resolveBuiltinRates(targetKey, dateKey) {
  if (
    typeof dateKey === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(dateKey) &&
    Object.hasOwn(DATED_PRICING, targetKey)
  ) {
    const dated = DATED_PRICING[targetKey].find((entry) => dateKey < entry.until);
    if (dated) {
      return dated.rates;
    }
  }
  return DEFAULT_PRICING[targetKey];
}

function matchModelPricing(modelName, rawOverrides, dateKey) {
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
    return resolveBuiltinRates(norm, dateKey);
  }
  if (dotted && Object.hasOwn(DEFAULT_PRICING, dotted)) {
    return resolveBuiltinRates(dotted, dateKey);
  }
  if (norm) {
    for (const [pattern, target] of BUILTIN_MATCHERS) {
      if (pattern.test(norm) || pattern.test(dotted)) {
        return resolveBuiltinRates(target, dateKey);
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
  const hasWrite = validRate(pricing.cacheWrite);
  const pWrite = hasWrite ? pricing.cacheWrite : pIn;
  // `*Gt` buckets hold whole requests whose own prompt exceeded 200K tokens;
  // models without tier rates bill them at base rates.
  const hasTier = hasTierRates(pricing);
  const pInGt = hasTier && validRate(pricing.inputGt) ? pricing.inputGt : pIn;
  const pOutGt = hasTier && validRate(pricing.outputGt) ? pricing.outputGt : pOut;
  const pCacheGt =
    hasTier && validRate(pricing.cachedGt) ? pricing.cachedGt : scaledRateGt(pCache, pIn, pInGt);
  const pWriteGt =
    hasTier && validRate(pricing.cacheWriteGt)
      ? pricing.cacheWriteGt
      : hasWrite
        ? scaledRateGt(pWrite, pIn, pInGt)
        : pInGt;

  const input = nonNeg(bucket.input);
  const output = nonNeg(bucket.output);
  const cached = nonNeg(bucket.cached);
  const cacheCreate = nonNeg(bucket.cacheCreate);
  const inputGt = nonNeg(bucket.inputGt);
  const outputGt = nonNeg(bucket.outputGt);
  const cachedGt = nonNeg(bucket.cachedGt);
  const cacheCreateGt = nonNeg(bucket.cacheCreateGt);
  const fallback = nonNeg(bucket.fallback);

  const baseSpend = (input * pIn + cacheCreate * pWrite + cached * pCache + output * pOut) / 1e6;
  const gtSpend =
    (inputGt * pInGt + cacheCreateGt * pWriteGt + cachedGt * pCacheGt + outputGt * pOutGt) / 1e6;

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

function estimateModelsCost(models, rawOverrides, dateKey) {
  if (!models || typeof models !== "object") {
    return 0;
  }
  const overrides = normalizePricingOverrides(rawOverrides);
  let total = 0;
  for (const [model, bucket] of Object.entries(models)) {
    total += estimateBucketCost(bucket, matchModelPricing(model, overrides, dateKey));
  }
  return Number.isFinite(total) && total > 0 ? total : 0;
}

// Estimates USD saved by prompt caching: what cached tokens would have cost at
// the model's full input rate minus what they cost at the cached-read rate.
function estimateBucketCacheSavings(bucket, pricing = DEFAULT_PRICING.default_fallback) {
  if (!bucket || typeof bucket !== "object") {
    return 0;
  }
  const pIn = nonNeg(pricing.input);
  const pCache = nonNeg(pricing.cached);
  const hasTier = hasTierRates(pricing);
  const pInGt = hasTier && validRate(pricing.inputGt) ? pricing.inputGt : pIn;
  const pCacheGt =
    hasTier && validRate(pricing.cachedGt) ? pricing.cachedGt : scaledRateGt(pCache, pIn, pInGt);
  const cached = nonNeg(bucket.cached);
  const cachedGt = nonNeg(bucket.cachedGt);
  const saved =
    (cached * Math.max(0, pIn - pCache) + cachedGt * Math.max(0, pInGt - pCacheGt)) / 1e6;
  return Number.isFinite(saved) && saved > 0 ? saved : 0;
}

function estimateModelsCacheSavings(models, rawOverrides, dateKey) {
  if (!models || typeof models !== "object") {
    return 0;
  }
  const overrides = normalizePricingOverrides(rawOverrides);
  let total = 0;
  for (const [model, bucket] of Object.entries(models)) {
    total += estimateBucketCacheSavings(bucket, matchModelPricing(model, overrides, dateKey));
  }
  return Number.isFinite(total) && total > 0 ? total : 0;
}

const VARIANT_SUFFIX = /(?:-(?:tiered|trial|minimal|low|medium|high|xhigh|max))+$/;

// The base model a raw name stands for, so the usage report shows one row per
// model: agy records the effort level in the name only when it knows it (a
// placeholder id resolves without it), so the same usage could otherwise land
// on either row. A trial is the same model too. Unresolved placeholders and
// custom names stay as they are.
// Models Google has retired from agy: Gemini 4 Argon (and its trial
// variants) and the Gemini Flash models. Old conversations still hold their
// usage; the usage dashboard lists no row for them.
const RETIRED_MODELS = [/^gemini-4-argon$/, /^gemini-[\d.]+-flash(?:-lite)?$/];

function isRetiredModel(name) {
  const canonical = canonicalModelName(name);
  return Boolean(canonical) && RETIRED_MODELS.some((pattern) => pattern.test(canonical));
}

function canonicalModelName(raw) {
  const norm = normalizeModelName(raw);
  if (!norm) {
    return "";
  }
  if (Object.hasOwn(DEFAULT_PRICING, norm) && norm !== "default_fallback") {
    return norm;
  }
  const dotted = norm.replace(/-(\d+)-(\d+)(?=$|-)/g, "-$1.$2");
  for (const [pattern, target] of BUILTIN_MATCHERS) {
    if (pattern.test(norm) || pattern.test(dotted)) {
      return target;
    }
  }
  if (dotted.startsWith("gemini-") || dotted.startsWith("claude-")) {
    return dotted.replace(VARIANT_SUFFIX, "") || dotted;
  }
  return norm;
}

module.exports = {
  CONTEXT_TIER_THRESHOLD,
  MAX_MODEL_KEY_LEN,
  DEFAULT_RATIOS,
  DEFAULT_PRICING,
  DATED_PRICING,
  MODEL_ALIASES,
  sanitizeModelKey,
  normalizeModelName,
  canonicalModelName,
  modelFromId,
  isResolvedModel,
  isRetiredModel,
  resolveEntryModel,
  normalizePricingOverrides,
  pricingIssues,
  matchModelPricing,
  promptTokens,
  isLongContextRequest,
  estimateBucketCost,
  estimateModelsCost,
  estimateBucketCacheSavings,
  estimateModelsCacheSavings,
};
