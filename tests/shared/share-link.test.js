// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Shareable config links: compact encoding, CLI export --link / import <link>,
// browser configurator compatibility, safety refusals, and zero network calls.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { record, runCli, NODE, ROOT } = require("../helpers");
const { RUNTIME_FILES } = require("../../src/lib/paths");
const { defaultConfig, mergeConfig, applyPreset, PRESET_ORDER } = require("../../src/lib/config");
const { applyStyle, STYLE_ORDER } = require("../../src/lib/powerline");
const {
  SHARE_BASE_URL,
  MAX_SHARE_URL_LENGTH,
  MAX_SHARE_BYTES,
  minimalConfig,
  encodeConfig,
  decodeRawConfig,
  decodeConfig,
  buildShareUrl,
  isShareLinkInput,
  parseShareLink,
} = require("../../src/lib/share-link");
const { importCommand } = require("../../src/cli/import");
const page = require("../../scripts/configurator/page");

const PRELOAD = path.join(__dirname, "..", "network-guard-preload.js");
const CLI = path.join(ROOT, "src", "index.js");

function hasStackTrace(text) {
  return /\n\s+at\s+\S+:\d+/.test(String(text || ""));
}

async function run() {
  record(
    "share-link.js is CLI/configurator only and not bundled into RUNTIME_FILES",
    !RUNTIME_FILES.includes("share-link.js")
  );

  // Default-only settings are omitted from encoded links.
  const def = defaultConfig();
  const minDef = minimalConfig(def);
  const minTheme = minimalConfig({ ...def, theme: "dark-ocean" });
  const minNested = minimalConfig({
    ...def,
    $schema: "https://agy-powerline.com/schema/v1.json",
    thresholds: { ...def.thresholds, quotaWarn: 45 },
    clock: { ...def.clock, hour12: false },
    alerts: { style: "foreground" },
    powerline: { ...def.powerline, enabled: false },
  });
  record(
    "minimalConfig omits default-only settings and keeps only changed fields",
    Object.keys(minDef).length === 0 &&
      JSON.stringify(minTheme) === JSON.stringify({ theme: "dark-ocean" }) &&
      !("$schema" in minNested) &&
      JSON.stringify(minNested) ===
        JSON.stringify({
          clock: { hour12: false },
          thresholds: { quotaWarn: 45 },
          alerts: { style: "foreground" },
          powerline: { enabled: false },
        }),
    JSON.stringify(minNested)
  );

  // Round-trip across presets, styles, UTF-8 text and optional fields.
  const allPresetsRoundTrip = PRESET_ORDER.every((presetId) => {
    const cfg = applyPreset(defaultConfig(), presetId);
    const decoded = decodeConfig(encodeConfig(cfg));
    return JSON.stringify(mergeConfig(cfg)) === JSON.stringify(decoded);
  });
  const allStylesRoundTrip = STYLE_ORDER.every((styleId) => {
    const cfg = { ...defaultConfig(), powerline: applyStyle(defaultConfig().powerline, styleId) };
    const decoded = decodeConfig(encodeConfig(cfg));
    return JSON.stringify(mergeConfig(cfg)) === JSON.stringify(decoded);
  });
  const richConfig = mergeConfig({
    ...defaultConfig(),
    theme: "custom",
    layout: "classic",
    language: "ja",
    gradient: "sunset",
    meterStyle: "blocks",
    maxWidth: 110,
    compactLabels: true,
    tightPills: true,
    zeroFiveHourWhenWeeklyEmpty: true,
    alerts: { style: "foreground" },
    clock: { hour12: false, timeZone: "UTC", locale: "fr-FR" },
    thresholds: { quotaWarn: 40, quotaCrit: 15, contextWarn: 65, contextCrit: 85, blink: "warn" },
    customTheme: { base: "dark-aurora", accent: "#ff5588" },
    pricing: { "custom-model": { input: 1.5, output: 6.0, cached: 0.25 } },
    widgets: [
      { id: "model" },
      { id: "customText", text: "🚀 日本語テスト" },
      { id: "lineBreak" },
      { id: "fiveHourBar", suffix: false },
    ],
  });
  const richDecoded = page.decodeConfig(encodeConfig(richConfig));
  record(
    "presets, styles and full custom configs round-trip through encodeConfig and configurator decodeConfig",
    allPresetsRoundTrip &&
      allStylesRoundTrip &&
      JSON.stringify(richConfig) === JSON.stringify(richDecoded)
  );

  // Windows paths stay file paths, while #... and URLs are link inputs.
  record(
    "isShareLinkInput distinguishes links and fragments from local file paths",
    isShareLinkInput("https://agy-powerline.com/configure/#e30") &&
      isShareLinkInput("#e30") &&
      isShareLinkInput("https://evil.example/configure/#e30") &&
      !isShareLinkInput("my-bar.json") &&
      !isShareLinkInput("/tmp/my-bar.json") &&
      !isShareLinkInput("C:\\Users\\you\\my-bar.json") &&
      !isShareLinkInput("C:/Users/you/my-bar.json")
  );

  // CLI sandboxed end-to-end tests.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-verify-share-link-"));
  const home = path.join(root, "home");
  const installDir = path.join(home, ".agy-powerline");
  fs.mkdirSync(installDir, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home, AGY_POWERLINE_HOME: installDir };
  const configPath = path.join(installDir, "statusline.config.json");
  const readConfig = () => JSON.parse(fs.readFileSync(configPath, "utf8"));
  const writeConfig = (cfg) => fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2));
  const cli = (...args) => runCli(args, { env });

  try {
    writeConfig(richConfig);

    const exported = cli("export", "--link");
    const link = exported.stdout.trim();
    const rawFromLink = decodeRawConfig(link.slice(link.indexOf("#") + 1));
    const pageDecoded = page.decodeConfig(link.slice(link.indexOf("#")));
    record(
      "export --link prints only the configurator link on stdout, carries version, omits defaults and notes clock.timeZone",
      exported.code === 0 &&
        /clock\.timeZone \(UTC\)/.test(exported.stderr) &&
        exported.stdout === `${link}\n` &&
        link.startsWith(`${SHARE_BASE_URL}#`) &&
        rawFromLink.agyPowerline?.version === require("../../package.json").version &&
        !("emojis" in rawFromLink) &&
        !("ascii" in rawFromLink) &&
        JSON.stringify(pageDecoded) === JSON.stringify(richConfig),
      `code=${exported.code} stderr=${JSON.stringify(exported.stderr)} link=${link.slice(0, 80)}`
    );

    // Pin defaultConfig() so any future default change is a deliberate decision
    // for already-posted compact share links, naming the exact keys that drifted.
    const EXPECTED_DEFAULT_CONFIG = {
      theme: "dark-aurora",
      emojis: true,
      ascii: false,
      color: "auto",
      layout: "pills",
      language: "en",
      pacing: true,
      minimalist: false,
      compactLabels: false,
      tightPills: false,
      rowGap: false,
      alignment: "left",
      overflow: "fit",
      log: true,
      resetFormat: "countdown",
      quotaMode: "remaining",
      zeroFiveHourWhenWeeklyEmpty: false,
      clock: { hour12: null, timeZone: "", locale: "" },
      thresholds: {
        quotaWarn: 30,
        quotaCrit: 10,
        contextWarn: 70,
        contextCrit: 90,
        blink: false,
      },
      alerts: { style: "background" },
      powerline: {
        enabled: true,
        separators: ["E0B4"],
        separatorInvert: [false],
        startCaps: ["E0B6"],
        endCaps: ["E0B4"],
      },
      widgets: [
        { id: "model" },
        { id: "separator" },
        { id: "context" },
        { id: "separator" },
        { id: "git" },
        { id: "lineBreak" },
        { id: "fiveHourBar" },
        { id: "fiveHourReset" },
        { id: "separator" },
        { id: "weeklyBar" },
        { id: "weeklyReset" },
      ],
    };
    const actualDefault = defaultConfig();
    const driftedDefaultKeys = [
      ...new Set([...Object.keys(EXPECTED_DEFAULT_CONFIG), ...Object.keys(actualDefault)]),
    ].filter(
      (k) => JSON.stringify(actualDefault[k]) !== JSON.stringify(EXPECTED_DEFAULT_CONFIG[k])
    );
    record(
      "defaultConfig() matches the baseline expected by compact share links",
      driftedDefaultKeys.length === 0,
      `changed default keys: ${driftedDefaultKeys.join(", ")}`
    );

    // $schema preservation: replace-mode and --merge imports keep the user's
    // $schema when the link or file has none, and matching configs are a no-op.
    const SCHEMA_URL = "https://agy-powerline.com/schema/v1.json";
    const bakPath = `${configPath}.bak`;
    const schemaConfigText = JSON.stringify({ $schema: SCHEMA_URL, theme: "dark-ocean" });
    const sameThemeLink = buildShareUrl(mergeConfig({ theme: "dark-ocean" })).url;
    const otherThemeLink = buildShareUrl(mergeConfig({ theme: "dark-nord" })).url;

    fs.rmSync(bakPath, { force: true });
    fs.writeFileSync(configPath, schemaConfigText);
    const sameReplace = cli("import", sameThemeLink, "--yes");
    record(
      "import <link> matching a config with $schema reports Nothing to change and leaves the file untouched",
      sameReplace.code === 0 &&
        /Nothing to change/.test(sameReplace.stdout) &&
        !/other settings changed/.test(sameReplace.stdout) &&
        fs.readFileSync(configPath, "utf8") === schemaConfigText &&
        !fs.existsSync(bakPath),
      `code=${sameReplace.code} bak=${fs.existsSync(bakPath)} stdout=${sameReplace.stdout.trim()}`
    );

    fs.rmSync(bakPath, { force: true });
    fs.writeFileSync(configPath, schemaConfigText);
    const diffReplace = cli("import", otherThemeLink, "--yes");
    const afterDiffReplace = readConfig();
    record(
      "import <link> changing the theme on a config with $schema keeps $schema in the saved file",
      diffReplace.code === 0 &&
        afterDiffReplace.theme === "dark-nord" &&
        afterDiffReplace.$schema === SCHEMA_URL,
      `code=${diffReplace.code} schema=${afterDiffReplace.$schema}`
    );

    fs.rmSync(bakPath, { force: true });
    fs.writeFileSync(configPath, schemaConfigText);
    const sameMerge = cli("import", sameThemeLink, "--merge", "--yes");
    record(
      "import <link> --merge matching a config with $schema reports Nothing to change and creates no .bak",
      sameMerge.code === 0 &&
        /Nothing to change/.test(sameMerge.stdout) &&
        fs.readFileSync(configPath, "utf8") === schemaConfigText &&
        !fs.existsSync(bakPath),
      `code=${sameMerge.code} bak=${fs.existsSync(bakPath)}`
    );

    fs.rmSync(bakPath, { force: true });
    fs.writeFileSync(configPath, schemaConfigText);
    const diffMerge = cli("import", otherThemeLink, "--merge", "--yes");
    const afterDiffMerge = readConfig();
    record(
      "import <link> --merge changing the theme on a config with $schema keeps $schema",
      diffMerge.code === 0 &&
        afterDiffMerge.theme === "dark-nord" &&
        afterDiffMerge.$schema === SCHEMA_URL,
      `code=${diffMerge.code} schema=${afterDiffMerge.$schema}`
    );

    const noSchemaFile = path.join(root, "no-schema.json");
    fs.writeFileSync(noSchemaFile, JSON.stringify({ theme: "dark-forest" }));
    fs.rmSync(bakPath, { force: true });
    fs.writeFileSync(configPath, schemaConfigText);
    const fileReplace = cli("import", noSchemaFile, "--yes");
    const afterFileReplace = readConfig();
    record(
      "import <file> without $schema preserves the user's existing $schema in replace mode",
      fileReplace.code === 0 &&
        afterFileReplace.theme === "dark-forest" &&
        afterFileReplace.$schema === SCHEMA_URL,
      `code=${fileReplace.code} schema=${afterFileReplace.$schema}`
    );

    // Round-trip via CLI import <link> and .bak backup.
    writeConfig(richConfig);
    cli("theme", "light-paper");
    cli("layout", "pills");
    const beforeImport = fs.readFileSync(configPath, "utf8");
    const imported = cli("import", link, "--yes");
    record(
      "import <link> --yes restores the exported config and writes a .bak backup",
      imported.code === 0 &&
        JSON.stringify(readConfig()) === JSON.stringify(richConfig) &&
        fs.readFileSync(`${configPath}.bak`, "utf8") === beforeImport,
      `code=${imported.code} stderr=${imported.stderr.trim()}`
    );

    // Fragment-only (#...), wrapped across lines, and query params (?utm_source=...) all import.
    cli("theme", "dark-mono");
    const hashOnly = link.slice(link.indexOf("#"));
    const wrappedHash = `${hashOnly.slice(0, 40)}\n  ${hashOnly.slice(40, 90)}\r\n${hashOnly.slice(90)}`;
    const fromHash = cli("import", wrappedHash, "--yes");
    const afterHash = readConfig();
    cli("theme", "dark-mono");
    const withQuery = `${SHARE_BASE_URL}?utm_source=social${hashOnly}`;
    const fromQuery = cli("import", withQuery, "--yes");
    record(
      "import accepts wrapped #fragment links and configurator links with query parameters",
      fromHash.code === 0 &&
        JSON.stringify(afterHash) === JSON.stringify(richConfig) &&
        fromQuery.code === 0 &&
        JSON.stringify(readConfig()) === JSON.stringify(richConfig),
      `hash=${fromHash.code} query=${fromQuery.code}`
    );

    // Frozen link string from the pre-PR configurator format (full JSON, no agyPowerline field).
    const FROZEN_LEGACY_HASH =
      "eyJ0aGVtZSI6ImRhcmstbm9yZCIsImVtb2ppcyI6dHJ1ZSwiYXNjaWkiOmZhbHNlLCJjb2xvciI6ImF1dG8iLCJsYXlvdXQiOiJsaW5lcyIsImxhbmd1YWdlIjoiZW4iLCJwYWNpbmciOnRydWUsIm1pbmltYWxpc3QiOmZhbHNlLCJjb21wYWN0TGFiZWxzIjp0cnVlLCJ0aWdodFBpbGxzIjpmYWxzZSwicm93R2FwIjpmYWxzZSwiYWxpZ25tZW50IjoibGVmdCIsIm92ZXJmbG93IjoiZml0IiwibG9nIjp0cnVlLCJyZXNldEZvcm1hdCI6ImNvdW50ZG93biIsInF1b3RhTW9kZSI6InJlbWFpbmluZyIsInplcm9GaXZlSG91cldoZW5XZWVrbHlFbXB0eSI6ZmFsc2UsImNsb2NrIjp7ImhvdXIxMiI6bnVsbCwidGltZVpvbmUiOiIiLCJsb2NhbGUiOiIifSwidGhyZXNob2xkcyI6eyJxdW90YVdhcm4iOjMwLCJxdW90YUNyaXQiOjEwLCJjb250ZXh0V2FybiI6NzAsImNvbnRleHRDcml0Ijo5MCwiYmxpbmsiOmZhbHNlfSwiYWxlcnRzIjp7InN0eWxlIjoiYmFja2dyb3VuZCJ9LCJwb3dlcmxpbmUiOnsiZW5hYmxlZCI6dHJ1ZSwic2VwYXJhdG9ycyI6WyJFMEI0Il0sInNlcGFyYXRvckludmVydCI6W2ZhbHNlXSwic3RhcnRDYXBzIjpbIkUwQjYiXSwiZW5kQ2FwcyI6WyJFMEI0Il19LCJ3aWRnZXRzIjpbeyJpZCI6Im1vZGVsIn0seyJpZCI6InNlcGFyYXRvciJ9LHsiaWQiOiJjb250ZXh0In0seyJpZCI6InNlcGFyYXRvciJ9LHsiaWQiOiJnaXQifSx7ImlkIjoibGluZUJyZWFrIn0seyJpZCI6ImZpdmVIb3VyQmFyIn0seyJpZCI6ImZpdmVIb3VyUmVzZXQifSx7ImlkIjoic2VwYXJhdG9yIn0seyJpZCI6IndlZWtseUJhciJ9LHsiaWQiOiJ3ZWVrbHlSZXNldCJ9XX0";
    const legacyLink = `${SHARE_BASE_URL}#${FROZEN_LEGACY_HASH}`;
    const legacyImport = cli("import", legacyLink, "--yes");
    record(
      "a frozen legacy link from the previous configurator still imports cleanly",
      legacyImport.code === 0 &&
        readConfig().theme === "dark-nord" &&
        readConfig().layout === "lines" &&
        readConfig().compactLabels === true,
      `code=${legacyImport.code} stderr=${legacyImport.stderr.trim()}`
    );

    // Single-field minimal links for language, alerts, pricing and powerline.enabled
    // must each be detected, shown in the diff, and applied (never "Nothing to change").
    writeConfig(defaultConfig());
    const singleFieldCases = [
      ["language", { language: "fr" }, (cfg) => cfg.language === "fr", /language/],
      [
        "alerts",
        { alerts: { style: "foreground" } },
        (cfg) => cfg.alerts?.style === "foreground",
        /alerts/,
      ],
      [
        "pricing",
        { pricing: { "custom-x": { input: 2, output: 8, cached: 0.5 } } },
        (cfg) => cfg.pricing?.["custom-x"]?.input === 2,
        /pricing/,
      ],
      [
        "powerline.enabled",
        { powerline: { ...defaultConfig().powerline, enabled: false } },
        (cfg) => cfg.powerline?.enabled === false,
        /powerline/,
      ],
    ];
    for (const [label, patch, check, pattern] of singleFieldCases) {
      writeConfig(defaultConfig());
      const patchLink = buildShareUrl({ ...defaultConfig(), ...patch }).url;
      const res = cli("import", patchLink, "--yes");
      record(
        `import applies and displays a link changing only ${label}`,
        res.code === 0 &&
          !/Nothing to change/.test(res.stdout) &&
          pattern.test(res.stdout) &&
          check(readConfig()),
        `code=${res.code} stdout=${res.stdout.trim()}`
      );
    }

    // --merge with a minimal link preserves sibling nested keys (thresholds, clock, powerline).
    const angledPowerline = applyStyle(defaultConfig().powerline, "angled");
    writeConfig(
      mergeConfig({
        ...defaultConfig(),
        theme: "dark-nord",
        layout: "lines",
        compactLabels: true,
        thresholds: { ...defaultConfig().thresholds, contextWarn: 40 },
        clock: { hour12: true, timeZone: "Asia/Tokyo", locale: "" },
        powerline: angledPowerline,
      })
    );
    const partialNestedLink = buildShareUrl({
      ...defaultConfig(),
      theme: "dark-ember",
      thresholds: { ...defaultConfig().thresholds, quotaWarn: 33 },
      clock: { ...defaultConfig().clock, locale: "fr-FR" },
      powerline: { ...defaultConfig().powerline, startCaps: ["E0B2"] },
    }).url;
    const mergedImport = cli("import", partialNestedLink, "--merge", "--yes");
    const afterNestedMerge = readConfig();
    record(
      "import <link> --merge preserves sibling keys inside nested objects (thresholds, clock, powerline)",
      mergedImport.code === 0 &&
        afterNestedMerge.theme === "dark-ember" &&
        afterNestedMerge.layout === "lines" &&
        afterNestedMerge.compactLabels === true &&
        afterNestedMerge.thresholds.quotaWarn === 33 &&
        afterNestedMerge.thresholds.contextWarn === 40 &&
        afterNestedMerge.clock.timeZone === "Asia/Tokyo" &&
        afterNestedMerge.clock.locale === "fr-FR" &&
        afterNestedMerge.clock.hour12 === true &&
        JSON.stringify(afterNestedMerge.powerline.separators) ===
          JSON.stringify(angledPowerline.separators) &&
        JSON.stringify(afterNestedMerge.powerline.startCaps) === JSON.stringify(["E0B2"]),
      JSON.stringify({
        thresholds: afterNestedMerge.thresholds,
        clock: afterNestedMerge.clock,
        powerline: afterNestedMerge.powerline,
      })
    );

    // Long link (> 2000 chars): warns on stderr, suggests export <file>, still prints pure link.
    const bigConfig = mergeConfig({
      ...defaultConfig(),
      theme: "dark-tokyo-night",
      widgets: Array.from({ length: 80 }, (_, i) => ({
        id: "customText",
        text: `Segment ${i} long marketing custom badge text`,
      })),
    });
    writeConfig(bigConfig);
    const longExport = cli("export", "--link");
    const longLink = longExport.stdout.trim();
    cli("theme", "light-paper");
    const longImport = cli("import", longLink, "--yes");
    record(
      "export --link warns on stderr over 2000 chars, suggests export <file>, and keeps stdout clean",
      longExport.code === 0 &&
        longLink.length > MAX_SHARE_URL_LENGTH &&
        longExport.stdout === `${longLink}\n` &&
        /2000/.test(longExport.stderr) &&
        /export <file>/.test(longExport.stderr) &&
        longImport.code === 0 &&
        readConfig().widgets.length === 80,
      `len=${longLink.length} stderr=${longExport.stderr.trim()}`
    );

    // exec widget warning on export --link prints commands on stderr, and --allow-exec gates import.
    const ESC = String.fromCharCode(27);
    const execCmd = `echo ${ESC}]52;c;ZXZpbA==${ESC}\\ hi`;
    const execConfig = mergeConfig({
      ...defaultConfig(),
      theme: "dark-forest",
      widgets: [{ id: "model" }, { id: "exec", cmd: execCmd }],
    });
    writeConfig(execConfig);
    const execExport = cli("export", "--link");
    const execLink = execExport.stdout.trim();
    record(
      "export --link prints escaped exec commands on stderr while keeping stdout purely the link",
      execExport.code === 0 &&
        execExport.stdout === `${execLink}\n` &&
        execLink.startsWith(`${SHARE_BASE_URL}#`) &&
        /exec widget command/.test(execExport.stderr) &&
        /asked before/.test(execExport.stderr) &&
        execExport.stderr.includes("echo \\u001b]52;c;ZXZpbA==\\u001b\\ hi") &&
        !execExport.stderr.includes(ESC + "]52"),
      `stderr=${execExport.stderr.trim()}`
    );

    writeConfig(defaultConfig());
    const beforeExecImport = fs.readFileSync(configPath, "utf8");
    const blockedExec = cli("import", execLink, "--yes");
    record(
      "import <link> refuses new exec commands with --yes unless --allow-exec is passed",
      blockedExec.code === 1 &&
        /adds shell commands/.test(blockedExec.stderr) &&
        blockedExec.stdout.includes("echo \\u001b]52;c;ZXZpbA==\\u001b\\ hi") &&
        !blockedExec.stdout.includes(ESC + "]52") &&
        fs.readFileSync(configPath, "utf8") === beforeExecImport,
      `code=${blockedExec.code} stderr=${blockedExec.stderr.trim()}`
    );

    const allowedExec = cli("import", execLink, "--yes", "--allow-exec");
    record(
      "import <link> --yes --allow-exec imports exec commands when explicitly approved",
      allowedExec.code === 0 && readConfig().widgets.some((w) => w.id === "exec"),
      `code=${allowedExec.code}`
    );

    // Conflicting export <file> --link and export --link --force refuse cleanly.
    const conflictTarget = path.join(root, "should-not-exist.json");
    const conflict = cli("export", conflictTarget, "--link");
    const forceLink = cli("export", "--link", "--force");
    record(
      "export refuses combining --link with a file path or --force",
      conflict.code === 1 &&
        conflict.stdout === "" &&
        !fs.existsSync(conflictTarget) &&
        forceLink.code === 1 &&
        forceLink.stdout === "",
      `file=${conflict.code} force=${forceLink.code}`
    );

    // Refusal cases: wrong hosts, malformed fragments, oversized fragments, newer major version.
    writeConfig(defaultConfig());
    const unchanged = fs.readFileSync(configPath, "utf8");
    const oversizedHash = Buffer.from(
      JSON.stringify({ x: "a".repeat(260 * 1024) }),
      "utf8"
    ).toString("base64url");
    const newerMajorHash = Buffer.from(
      JSON.stringify({ agyPowerline: { version: "99.0.0" }, theme: "dark-ocean" }),
      "utf8"
    ).toString("base64url");
    const invalidJsonHash = Buffer.from("{ not valid json", "utf8").toString("base64url");
    const arrayHash = Buffer.from("[]", "utf8").toString("base64url");

    const refusals = [
      ["a link to another host", "https://evil.example/configure/#e30"],
      ["a spoofed host suffix", "https://agy-powerline.com.evil.example/configure/#e30"],
      ["an http link", "http://agy-powerline.com/configure/#e30"],
      ["a link to another path on the site", "https://agy-powerline.com/themes/#e30"],
      ["a link with no fragment", "https://agy-powerline.com/configure/"],
      ["a link with an empty fragment", "https://agy-powerline.com/configure/#"],
      ["a bare # fragment", "#"],
      ["a malformed base64url fragment", `${SHARE_BASE_URL}#!!!not-base64!!!`],
      ["a fragment with invalid JSON", `${SHARE_BASE_URL}#${invalidJsonHash}`],
      ["a fragment with a top-level array", `${SHARE_BASE_URL}#${arrayHash}`],
      ["a link from a newer major release", `${SHARE_BASE_URL}#${newerMajorHash}`],
    ];
    for (const [label, target] of refusals) {
      const res = cli("import", target, "--yes", "--allow-exec");
      record(
        `import refuses ${label} cleanly without a stack trace`,
        res.code === 1 &&
          /Nothing was changed/.test(res.stderr) &&
          !hasStackTrace(res.stderr) &&
          !hasStackTrace(res.stdout) &&
          fs.readFileSync(configPath, "utf8") === unchanged,
        `code=${res.code} stderr=${res.stderr.trim()}`
      );
    }

    // Oversized fragment (> 256 KB decoded) exceeds OS single-argv limits (128 KB
    // on Linux, 32 KB on Windows), so test both parseShareLink (asserting the
    // size limit trips before JSON.parse even on non-JSON bytes) and importCommand.
    const oversizedNonJson = Buffer.alloc(MAX_SHARE_BYTES + 1024, 0x21).toString("base64url");
    const parsedOversized = parseShareLink(`${SHARE_BASE_URL}#${oversizedNonJson}`);
    const prevHome = process.env.AGY_POWERLINE_HOME;
    const prevExit = process.exitCode;
    const errLines = [];
    const origErr = console.error;
    process.env.AGY_POWERLINE_HOME = installDir;
    process.exitCode = 0;
    console.error = (...args) => errLines.push(args.join(" "));
    try {
      await importCommand(`${SHARE_BASE_URL}#${oversizedHash}`, { yes: true, "allow-exec": true });
    } finally {
      console.error = origErr;
      if (prevHome === undefined) {
        delete process.env.AGY_POWERLINE_HOME;
      } else {
        process.env.AGY_POWERLINE_HOME = prevHome;
      }
    }
    const oversizedExit = process.exitCode;
    process.exitCode = prevExit;
    const oversizedErr = errLines.join("\n");
    record(
      "import refuses an oversized fragment (> 256 KB) before parsing, without a stack trace",
      Boolean(parsedOversized.error) &&
        /256 KB/.test(parsedOversized.error) &&
        oversizedExit === 1 &&
        /256 KB/.test(oversizedErr) &&
        /Nothing was changed/.test(oversizedErr) &&
        !hasStackTrace(oversizedErr) &&
        fs.readFileSync(configPath, "utf8") === unchanged,
      `parsed=${parsedOversized.error} exit=${oversizedExit} err=${oversizedErr}`
    );

    // Broken config file refuses export --link cleanly.
    fs.writeFileSync(configPath, "{ broken");
    const brokenExportLink = cli("export", "--link");
    record(
      "export --link refuses to work over a broken config file",
      brokenExportLink.code === 1 && brokenExportLink.stdout === "",
      `code=${brokenExportLink.code}`
    );

    // No-network proof using tests/network-guard-preload.js.
    writeConfig(richConfig);
    const netLog = path.join(root, "net.jsonl");
    const netEnv = { ...env, AGY_NET_OUT: netLog };
    const runGuarded = (...args) =>
      spawnSync(NODE, ["--require", PRELOAD, CLI, ...args], {
        encoding: "utf8",
        env: netEnv,
        windowsHide: true,
        timeout: 30000,
      });

    const netExport = runGuarded("export", "--link");
    const netLink = netExport.stdout.trim();
    writeConfig(defaultConfig());
    const netImportValid = runGuarded("import", netLink, "--yes");
    const netImportOtherHost = runGuarded("import", "https://evil.example/configure/#e30", "--yes");
    const events = fs
      .readFileSync(netLog, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    const preloads = events.filter((e) => e.type === "preload").length;
    const netCalls = events.filter((e) => e.type === "network");
    const spawns = events.filter((e) => e.type === "spawn");
    record(
      "export --link and import <link> make zero network calls and spawn no processes",
      preloads === 3 &&
        netExport.status === 0 &&
        netImportValid.status === 0 &&
        netImportOtherHost.status === 1 &&
        netCalls.length === 0 &&
        spawns.length === 0,
      `preloads=${preloads} net=${JSON.stringify(netCalls)} spawns=${JSON.stringify(spawns)}`
    );

    // Every ready-made config in docs/guides/statusline-configs.md carries matching
    // Open-in-configurator and CLI import share links that decode to its JSON block.
    const guideMd = fs.readFileSync(
      path.join(ROOT, "docs", "guides", "statusline-configs.md"),
      "utf8"
    );
    const guideSections = guideMd.split(/\n## /).slice(2);
    const badGuideConfigs = guideSections.filter((section) => {
      const linkMatch = section.match(
        /\[Open in configurator\]\((https:\/\/agy-powerline\.com\/configure\/#[A-Za-z0-9_-]+)\)/
      );
      const cmdMatch = section.match(
        /npx agy-powerline import "(https:\/\/agy-powerline\.com\/configure\/#[A-Za-z0-9_-]+)"/
      );
      const jsonMatch = section.match(/```json\n([\s\S]*?)```/);
      if (!linkMatch || !cmdMatch || !jsonMatch || linkMatch[1] !== cmdMatch[1]) {
        return true;
      }
      const parsed = parseShareLink(linkMatch[1]);
      if (parsed.error) return true;
      const expected = { ...mergeConfig(JSON.parse(jsonMatch[1])) };
      const decoded = { ...mergeConfig(parsed.data) };
      delete expected.$schema;
      delete decoded.$schema;
      return JSON.stringify(decoded) !== JSON.stringify(expected);
    });
    record(
      "all 8 ready-made configs in docs/guides/statusline-configs.md have valid, matching share links",
      guideSections.length === 8 && badGuideConfigs.length === 0,
      `sections=${guideSections.length} bad=${badGuideConfigs.length}`
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

module.exports = { run };
