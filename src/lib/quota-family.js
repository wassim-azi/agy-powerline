// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Which quota family (the gemini-* or the 3p-* buckets) the model in use draws
// on, decided from the current payload's model.id and model.display_name and
// the static tables below. No I/O, no state: the same payload always gives the
// same answer, and the quota widget and the quota-cycle widgets share it.
//
// A name is matched in this order:
//   1. exact: the whole name (effort level in parentheses removed) is a model
//      ID or display name in MODEL_FAMILIES;
//   2. alias: Orchestrator, or a whole-word model codename (hydrogen, opus...);
//   3. family: a whole-word maker or family name (gemini, claude...).
// Words are whole words only, so "neonate" or "carbonara" match nothing.
// Words that point to both families make the name ambiguous. An exact match
// from one field outranks a word match from the other; two fields that
// disagree at the same strength are ambiguous. Ambiguous, unknown and missing
// models resolve to no family, and selectBucketKeys then uses every bucket
// rather than guess which one applies.

const { stripControl } = require("./text-width");

const QUOTA_FAMILIES = ["gemini", "3p"];

const MAX_MODEL_NAME_LEN = 120;

// Model IDs and display names as agy sends them, lowercased, without the
// effort level ("Gemini 4 Hydrogen (High)" -> "gemini 4 hydrogen").
const MODEL_FAMILIES = {
  "gemini helium": "gemini",
  "gemini-helium": "gemini",
  "gemini 4 hydrogen": "gemini",
  "gemini-4-hydrogen": "gemini",
  "gemini 4 neon": "gemini",
  "gemini-4-neon": "gemini",
  "gemini 4 carbon": "gemini",
  "gemini-4-carbon": "gemini",
  // Newer names of the same models, without the "4" (agy 1.6.1).
  "gemini hydrogen": "gemini",
  "gemini-hydrogen": "gemini",
  "gemini neon": "gemini",
  "gemini-neon": "gemini",
  "gemini carbon": "gemini",
  "gemini-carbon": "gemini",
  "gemini argon": "gemini",
  "gemini-argon": "gemini",
  // Retired from agy, but older payloads still name it; it drew on the Gemini
  // buckets like the other Gemini models.
  "gemini 4 argon": "gemini",
  "gemini-4-argon": "gemini",
  // Orchestrator's executor is a Gemini model (Hydrogen, or Helium where the
  // plan allows) whatever model plans.
  orchestrator: "gemini",
  "gemini-pro-orchestrator": "gemini",
  "claude opus 5.5": "3p",
  "claude-opus-5.5": "3p",
  "claude-opus-5-5": "3p",
  "claude sonnet 5.5": "3p",
  "claude-sonnet-5.5": "3p",
  "claude-sonnet-5-5": "3p",
};

// Orchestrator runs on Gemini whatever its planner, so it settles the family
// even when the planner's name ("Orchestrator (Claude Opus 5.5)") says otherwise.
const ORCHESTRATOR_WORD = "orchestrator";

// Whole-word model codenames.
const ALIAS_WORDS = {
  helium: "gemini",
  hydrogen: "gemini",
  neon: "gemini",
  carbon: "gemini",
  argon: "gemini",
  opus: "3p",
  sonnet: "3p",
  haiku: "3p",
};

// Whole-word maker and family names.
const FAMILY_WORDS = {
  gemini: "gemini",
  claude: "3p",
  anthropic: "3p",
};

// Stronger matches outrank weaker ones across model.id and model.display_name.
const STRENGTH = { exact: 3, alias: 2, family: 1 };

function cleanName(value) {
  if (typeof value !== "string") {
    return "";
  }
  return stripControl(value.slice(0, MAX_MODEL_NAME_LEN)).toLowerCase().replace(/\s+/g, " ").trim();
}

// Drops a trailing "(...)": the effort level, or Orchestrator's planner.
function withoutSuffix(name) {
  return name.replace(/\s*\([^()]*\)\s*$/, "").trim();
}

// The model's non-empty model.id and model.display_name, cleaned and without
// the effort level: the form the model tables here and in context-limit.js use.
function modelNameKeys(model) {
  if (!model || typeof model !== "object") {
    return [];
  }
  return [model.id, model.display_name]
    .map((value) => withoutSuffix(cleanName(value)))
    .filter(Boolean);
}

function words(name) {
  return name.split(/[^a-z0-9]+/).filter(Boolean);
}

// One field's verdict: { family, match } with match "exact", "alias",
// "family", "ambiguous" or "unknown", or null for an empty field.
function resolveName(value) {
  const name = cleanName(value);
  if (!name) {
    return null;
  }

  for (const candidate of [name, withoutSuffix(name)]) {
    if (candidate && Object.hasOwn(MODEL_FAMILIES, candidate)) {
      return { family: MODEL_FAMILIES[candidate], match: "exact" };
    }
  }

  const list = words(name);
  if (list.includes(ORCHESTRATOR_WORD)) {
    return { family: "gemini", match: "alias" };
  }

  const found = new Set();
  let match = null;
  for (const word of list) {
    if (Object.hasOwn(ALIAS_WORDS, word)) {
      found.add(ALIAS_WORDS[word]);
      match = "alias";
    } else if (Object.hasOwn(FAMILY_WORDS, word)) {
      found.add(FAMILY_WORDS[word]);
      match = match || "family";
    }
  }

  if (found.size > 1) {
    return { family: null, match: "ambiguous" };
  }
  if (found.size === 1) {
    return { family: [...found][0], match };
  }
  return { family: null, match: "unknown" };
}

// The quota family of the model in the payload: { family, match }. family is
// "gemini", "3p", or null when the model is missing ("missing"), unknown
// ("unknown") or ambiguous ("ambiguous").
function resolveQuotaFamily(model) {
  const fields =
    model && typeof model === "object" ? [model.id, model.display_name].map(resolveName) : [];
  const verdicts = fields.filter(Boolean);

  if (!verdicts.length) {
    return { family: null, match: "missing" };
  }

  const known = verdicts.filter((verdict) => verdict.family);
  if (!known.length) {
    const ambiguous = verdicts.some((verdict) => verdict.match === "ambiguous");
    return { family: null, match: ambiguous ? "ambiguous" : "unknown" };
  }

  const best = Math.max(...known.map((verdict) => STRENGTH[verdict.match]));
  const strongest = known.filter((verdict) => STRENGTH[verdict.match] === best);
  const families = new Set(strongest.map((verdict) => verdict.family));
  // Only an exact match outranks a field whose own words disagree.
  const doubted =
    best < STRENGTH.exact && verdicts.some((verdict) => verdict.match === "ambiguous");

  if (families.size > 1 || doubted) {
    return { family: null, match: "ambiguous" };
  }
  return { family: strongest[0].family, match: strongest[0].match };
}

// The quota family a bucket belongs to, from its name, or null for a bucket
// name agy-powerline doesn't know.
function bucketFamily(key) {
  if (typeof key !== "string") {
    return null;
  }
  if (key.startsWith("gemini-")) {
    return "gemini";
  }
  return key.startsWith("3p-") ? "3p" : null;
}

// Which of the usable bucket names count for a family. For a known family:
// its own buckets, else buckets of no known family (a bucket name agy adds
// later), never the other family's. For no family (missing, unknown or
// ambiguous model): every bucket, so the result is the tightest of them all
// rather than a guess.
function selectBucketKeys(keys, family) {
  const list = Array.isArray(keys) ? keys.filter((key) => typeof key === "string") : [];
  if (!QUOTA_FAMILIES.includes(family)) {
    return list;
  }
  const own = list.filter((key) => bucketFamily(key) === family);
  return own.length ? own : list.filter((key) => bucketFamily(key) === null);
}

module.exports = {
  QUOTA_FAMILIES,
  MODEL_FAMILIES,
  bucketFamily,
  modelNameKeys,
  resolveQuotaFamily,
  selectBucketKeys,
};
