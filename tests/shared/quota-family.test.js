// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const path = require("path");
const { record, ROOT } = require("../helpers");
const {
  MODEL_FAMILIES,
  bucketFamily,
  resolveQuotaFamily,
  selectBucketKeys,
} = require("../../src/lib/quota-family");
const { tightestQuota, resolveCycleWindow } = require("../../src/lib/session");
const { RUNTIME_FILES } = require("../../src/lib/paths");

const NOW = Date.parse("2026-12-10T12:00:00Z");
const DAY = 86400 * 1000;

function fixture(name) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", name), "utf8"));
}

function family(id, display_name) {
  return resolveQuotaFamily({ id, display_name });
}

function same(actual, expected) {
  return JSON.stringify(actual) === JSON.stringify(expected);
}

// A weekly bucket with an absolute reset, usable by both the quota widget and
// the quota-cycle window.
function weekly(remaining, resetInDays = 3) {
  return {
    remaining_fraction: remaining,
    reset_time: new Date(NOW + resetInDays * DAY).toISOString(),
    reset_in_seconds: resetInDays * 86400,
  };
}

function fiveHour(remaining) {
  return { remaining_fraction: remaining, reset_in_seconds: 3600 };
}

function testKnownModels() {
  const cases = [
    ["gemini-helium", "Gemini Helium (High)", "gemini", "exact"],
    ["Gemini 4 Hydrogen (High)", "Gemini 4 Hydrogen (High)", "gemini", "exact"],
    ["gemini-4-neon", undefined, "gemini", "exact"],
    ["Gemini Neon (High)", "Gemini Neon (High)", "gemini", "exact"],
    ["gemini-hydrogen", "Gemini Hydrogen", "gemini", "exact"],
    [undefined, "Gemini Carbon (Medium)", "gemini", "exact"],
    ["gemini-argon", "Gemini Argon", "gemini", "exact"],
    [undefined, "Gemini 4 Carbon (Medium)", "gemini", "exact"],
    ["Gemini 4 Argon (Low)", "Gemini 4 Argon (Low)", "gemini", "exact"],
    ["gemini-pro-orchestrator", "Orchestrator", "gemini", "exact"],
    ["Claude Opus 5.5 (High)", "Claude Opus 5.5 (High)", "3p", "exact"],
    ["claude-sonnet-5-5", undefined, "3p", "exact"],
    ["Claude Sonnet 5.5 (Low)", "Claude Sonnet 5.5 (Low)", "3p", "exact"],
  ];
  const wrong = cases.filter(([id, name, fam, match]) => {
    const got = family(id, name);
    return got.family !== fam || got.match !== match;
  });
  record(
    "quota family resolves known model IDs and display names exactly",
    wrong.length === 0,
    JSON.stringify(wrong.map(([id, name]) => [id, name, family(id, name)]))
  );

  // Every catalog entry names an existing family, and keys are already in the
  // normalized form the resolver looks up.
  const badEntries = Object.entries(MODEL_FAMILIES).filter(
    ([key, fam]) => !["gemini", "3p"].includes(fam) || key !== key.toLowerCase().trim()
  );
  record("the model catalog uses only known families", badEntries.length === 0, badEntries);

  // The fixtures of every supported agy release resolve to a family.
  const fixtures = fs
    .readdirSync(path.join(ROOT, "tests", "fixtures"))
    .filter((name) => /^antigravity-.*\.json$/.test(name));
  const unresolved = fixtures.filter((name) => !resolveQuotaFamily(fixture(name).model).family);
  record(
    "every agy fixture's model resolves to a quota family",
    fixtures.length > 0 && unresolved.length === 0,
    unresolved.join(", ")
  );
}

function testAliasesAndFamilies() {
  const aliases = [
    ["helium-high", "Helium (High)", "gemini"],
    ["gemini-helium-xhigh", undefined, "gemini"],
    ["neon-medium", "4 Neon (Medium)", "gemini"],
    ["hydrogen-high", "Hydrogen (High)", "gemini"],
    ["gemini-4-hydrogen-tiered-high", undefined, "gemini"],
    [undefined, "Opus 5.5", "3p"],
    [undefined, "Claude Haiku", "3p"],
  ];
  const wrongAliases = aliases.filter(([id, name, fam]) => {
    const got = family(id, name);
    return got.family !== fam || got.match !== "alias";
  });
  record(
    "quota family resolves model codenames as aliases",
    wrongAliases.length === 0,
    JSON.stringify(wrongAliases.map(([id, name]) => [id, name, family(id, name)]))
  );

  const families = [
    ["Gemini 3.8 Flash (High)", "gemini"],
    ["gemini-5-ultra", "gemini"],
    ["Claude Next", "3p"],
    ["anthropic/claude-x", "3p"],
  ];
  const wrongFamilies = families.filter(([name, fam]) => {
    const got = family(undefined, name);
    return got.family !== fam || got.match !== "family";
  });
  record(
    "quota family falls back to maker names for models it doesn't list",
    wrongFamilies.length === 0,
    JSON.stringify(wrongFamilies.map(([name]) => [name, family(undefined, name)]))
  );

  // Orchestrator runs on Gemini whatever plans, even a Claude planner.
  const planners = [
    family("gemini-pro-orchestrator-neon", "Orchestrator (Neon)"),
    family(undefined, "Orchestrator (Claude Opus 5.5)"),
    family("orchestrator-claude", undefined),
  ];
  record(
    "Orchestrator resolves to the Gemini family whatever its planner",
    planners.every((got) => got.family === "gemini"),
    JSON.stringify(planners)
  );
}

function testPrecedenceAndAmbiguity() {
  // An exact ID outranks a codename word in the display name.
  const exactWins = family("claude-opus-5-5", "Custom Neon build");
  const exactWinsOther = family("gemini-4-carbon", "Custom Claude-style Carbon");
  record(
    "an exact model ID outranks alias and family words",
    exactWins.family === "3p" &&
      exactWins.match === "exact" &&
      exactWinsOther.family === "gemini" &&
      exactWinsOther.match === "exact",
    JSON.stringify({ exactWins, exactWinsOther })
  );

  // A codename outranks a maker name in the other field.
  const aliasWins = family("neon-medium", "Anthropic proxy");
  record(
    "an alias outranks a family word in the other field",
    aliasWins.family === "gemini" && aliasWins.match === "alias",
    JSON.stringify(aliasWins)
  );

  const ambiguous = [
    family(undefined, "Claude Neon"),
    family(undefined, "Gemini Opus"),
    family("gemini-4-hydrogen", "Claude Sonnet 5.5"),
    family("neon-high", "opus-high"),
    family("hydrogen", "Claude Neon"),
  ];
  record(
    "names that point to both families resolve to no family",
    ambiguous.every((got) => got.family === null && got.match === "ambiguous"),
    JSON.stringify(ambiguous)
  );

  // Substrings never match: whole words only.
  const loose = [
    family(undefined, "Neonate 2"),
    family(undefined, "Carbonara"),
    family(undefined, "Hydrogenated"),
    family(undefined, "Geminid"),
    family(undefined, "Opusculum"),
  ];
  record(
    "loose substring matches resolve to no family",
    loose.every((got) => got.family === null && got.match === "unknown"),
    JSON.stringify(loose)
  );
}

function testUnknownAndMalformedModels() {
  const missing = [
    resolveQuotaFamily(null),
    resolveQuotaFamily(undefined),
    resolveQuotaFamily("Gemini 4 Hydrogen"),
    resolveQuotaFamily({}),
    resolveQuotaFamily({ id: "", display_name: "   " }),
    resolveQuotaFamily({ id: 42, display_name: ["gemini"] }),
  ];
  record(
    "a missing or non-string model resolves to no family",
    missing.every((got) => got.family === null && got.match === "missing"),
    JSON.stringify(missing)
  );

  const unknown = [family("gpt-oss-120b", "GPT-OSS 120B (Medium)"), family(undefined, "Xenon")];
  record(
    "an unknown model resolves to no family",
    unknown.every((got) => got.family === null && got.match === "unknown"),
    JSON.stringify(unknown)
  );

  // Control characters and huge names never break or slow the match.
  const control = family(undefined, "\u001b[31mGemini 4 Hydrogen\u001b[0m (High)");
  const huge = family(undefined, `${"x ".repeat(100000)}gemini`);
  record(
    "model names are cleaned and capped before matching",
    control.family === "gemini" && huge.family === null,
    JSON.stringify({ control, huge })
  );
}

function testBucketSelection() {
  record(
    "bucket names map to their family, unknown names to none",
    bucketFamily("gemini-5h") === "gemini" &&
      bucketFamily("gemini-weekly") === "gemini" &&
      bucketFamily("3p-5h") === "3p" &&
      bucketFamily("3p-weekly") === "3p" &&
      bucketFamily("new-bucket") === null &&
      bucketFamily(undefined) === null
  );

  const all = ["3p-5h", "gemini-weekly", "new-bucket", "3p-weekly", "gemini-5h"];
  record(
    "a known family keeps its own buckets, and never the other family's",
    same(selectBucketKeys(all, "gemini"), ["gemini-weekly", "gemini-5h"]) &&
      same(selectBucketKeys(all, "3p"), ["3p-5h", "3p-weekly"]) &&
      same(selectBucketKeys(["gemini-5h", "new-bucket"], "3p"), ["new-bucket"]) &&
      same(selectBucketKeys(["gemini-5h"], "3p"), []),
    JSON.stringify(selectBucketKeys(all, "3p"))
  );
  record(
    "no family keeps every bucket",
    same(selectBucketKeys(all, null), all) &&
      same(selectBucketKeys(all, "other"), all) &&
      same(selectBucketKeys(null, "gemini"), [])
  );
}

function testTightestQuota() {
  const quota = {
    "gemini-5h": fiveHour(0.9),
    "gemini-weekly": weekly(0.05),
    "3p-5h": fiveHour(0.8),
    "3p-weekly": weekly(0.6),
  };
  const pick = (model, buckets = quota) => tightestQuota({ model, quota: buckets }, "en")?.key;

  record(
    "quota picks the tightest bucket of the model's own family",
    pick({ display_name: "Gemini 4 Hydrogen (High)" }) === "gemini-weekly" &&
      pick({ display_name: "Claude Opus 5.5 (High)" }) === "3p-weekly"
  );

  // The old matcher put every model it didn't recognize as Gemini on the 3p
  // buckets, so an unknown model (or none yet) showed 60% left while a Gemini
  // bucket it might draw on was at 5%. Now it gets the tightest of them all.
  record(
    "a missing, unknown or ambiguous model gets the tightest of every bucket",
    pick(null) === "gemini-weekly" &&
      pick({ display_name: "Xenon" }) === "gemini-weekly" &&
      pick({ display_name: "Claude Neon" }) === "gemini-weekly",
    JSON.stringify([pick(null), pick({ display_name: "Xenon" })])
  );

  // The old matcher fell back to every bucket when the model's own were gone,
  // so a Claude model showed a Gemini quota as its own.
  const noThirdParty = {
    "gemini-5h": fiveHour(0.1),
    "3p-5h": { ...fiveHour(1), disabled: true },
    "3p-weekly": { remaining_fraction: "broken" },
  };
  const unknownBucket = { "gemini-5h": fiveHour(0.1), "3p-next": fiveHour(0.7) };
  record(
    "a known model never shows the other family's bucket when its own are disabled or malformed",
    pick({ display_name: "Claude Sonnet 5.5" }, noThirdParty) === undefined &&
      pick({ display_name: "Claude Sonnet 5.5" }, unknownBucket) === "3p-next",
    JSON.stringify(
      tightestQuota({ model: { display_name: "Claude Sonnet 5.5" }, quota: noThirdParty })
    )
  );

  const malformed = [
    pick({ display_name: "Gemini 4 Hydrogen" }, null),
    pick({ display_name: "Gemini 4 Hydrogen" }, []),
    pick({ display_name: "Gemini 4 Hydrogen" }, "full"),
    pick({ display_name: "Gemini 4 Hydrogen" }, { "gemini-5h": null, "gemini-weekly": 7 }),
    pick({ display_name: "Gemini 4 Hydrogen" }, { "gemini-5h": { remaining_fraction: NaN } }),
    pick({ display_name: "Gemini 4 Hydrogen" }, { "gemini-5h": { remaining_fraction: true } }),
    pick(
      { display_name: "Gemini 4 Hydrogen" },
      { constructor: fiveHour(0.1), ["__proto__"]: fiveHour(0.1) }
    ),
  ];
  record(
    "missing and malformed quota values show no bucket",
    malformed.slice(0, 6).every((key) => key === undefined) && malformed[6] === "__proto__",
    JSON.stringify(malformed)
  );

  // Equal buckets: the result doesn't depend on the payload's key order.
  const tied = { "gemini-weekly": weekly(0.5), "gemini-5h": fiveHour(0.5) };
  const tiedReversed = { "gemini-5h": fiveHour(0.5), "gemini-weekly": weekly(0.5) };
  const unknownTie = { "z-bucket": fiveHour(0.5), "a-bucket": fiveHour(0.5) };
  record(
    "tied buckets resolve the same whatever the payload order",
    pick({ display_name: "Gemini 4 Neon" }, tied) === "gemini-5h" &&
      pick({ display_name: "Gemini 4 Neon" }, tiedReversed) === "gemini-5h" &&
      pick(null, unknownTie) === "a-bucket",
    JSON.stringify([pick({ display_name: "Gemini 4 Neon" }, tied), pick(null, unknownTie)])
  );
}

function testCycleWindow() {
  const quota = { "gemini-weekly": weekly(0.05, 2), "3p-weekly": weekly(0.6, 4) };
  const cycle = (model, buckets = quota) =>
    resolveCycleWindow({ model, quota: buckets }, "auto", NOW)?.bucket ?? null;

  // The quota widget and the cycle widgets agree on the family.
  const models = [
    { display_name: "Gemini 4 Hydrogen (High)" },
    { display_name: "Claude Opus 5.5" },
    { display_name: "Orchestrator (Claude Opus 5.5)" },
    { display_name: "Xenon" },
    null,
  ];
  const disagree = models.filter(
    (model) => cycle(model) !== tightestQuota({ model, quota }, "en")?.key
  );
  record(
    "quota and quota-cycle widgets pick the same weekly bucket",
    disagree.length === 0,
    JSON.stringify(disagree)
  );

  // A Claude model without a valid 3p-weekly reset no longer counts its cycle
  // from the Gemini reset.
  const onlyGemini = { "gemini-weekly": weekly(0.5) };
  record(
    "the cycle window never borrows the other family's weekly reset",
    cycle({ display_name: "Claude Sonnet 5.5" }, onlyGemini) === null &&
      cycle({ display_name: "Xenon" }, onlyGemini) === "gemini-weekly" &&
      resolveCycleWindow(
        { model: { display_name: "Claude Sonnet 5.5" }, quota: onlyGemini },
        "gemini-weekly",
        NOW
      )?.bucket === "gemini-weekly"
  );
}

function testRuntimeBundle() {
  record(
    "quota-family.js ships in the installed runtime bundle",
    RUNTIME_FILES.includes("quota-family.js")
  );
}

async function run() {
  testKnownModels();
  testAliasesAndFamilies();
  testPrecedenceAndAmbiguity();
  testUnknownAndMalformedModels();
  testBucketSelection();
  testTightestQuota();
  testCycleWindow();
  testRuntimeBundle();
}

module.exports = { run };
