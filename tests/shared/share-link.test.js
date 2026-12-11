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
      "export --link prints only the configurator link on stdout and omits default-only settings",
      exported.code === 0 &&
        exported.stderr === "" &&
        exported.stdout === `${link}\n` &&
        link.startsWith(`${SHARE_BASE_URL}#`) &&
        !("emojis" in rawFromLink) &&
        !("ascii" in rawFromLink) &&
        JSON.stringify(pageDecoded) === JSON.stringify(richConfig),
      `code=${exported.code} stderr=${JSON.stringify(exported.stderr)} link=${link.slice(0, 80)}`
    );

    // Round-trip via CLI import <link> and .bak backup.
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

    // Fragment-only (#...) and marketing query params (?utm_source=...) also import.
    cli("theme", "dark-mono");
    const hashOnly = link.slice(link.indexOf("#"));
    const fromHash = cli("import", hashOnly, "--yes");
    const afterHash = readConfig();
    cli("theme", "dark-mono");
    const withQuery = `${SHARE_BASE_URL}?utm_source=social${hashOnly}`;
    const fromQuery = cli("import", withQuery, "--yes");
    record(
      "import accepts #fragment links and configurator links with query parameters",
      fromHash.code === 0 &&
        JSON.stringify(afterHash) === JSON.stringify(richConfig) &&
        fromQuery.code === 0 &&
        JSON.stringify(readConfig()) === JSON.stringify(richConfig),
      `hash=${fromHash.code} query=${fromQuery.code}`
    );

    // Links created by the previous configurator (full JSON including defaults) still import.
    const legacyPayload = mergeConfig({
      ...defaultConfig(),
      theme: "dark-nord",
      layout: "lines",
      compactLabels: true,
    });
    const legacyHash = Buffer.from(JSON.stringify(legacyPayload), "utf8").toString("base64url");
    const legacyLink = `${SHARE_BASE_URL}#${legacyHash}`;
    const legacyImport = cli("import", legacyLink, "--yes");
    record(
      "links made by the previous configurator (full JSON) still import cleanly",
      legacyImport.code === 0 &&
        readConfig().theme === "dark-nord" &&
        readConfig().layout === "lines" &&
        readConfig().compactLabels === true,
      `code=${legacyImport.code} stderr=${legacyImport.stderr.trim()}`
    );

    // --merge with a compact share link updates only the changed keys.
    const themeOnlyLink = buildShareUrl({ ...defaultConfig(), theme: "dark-ember" }).url;
    const mergedImport = cli("import", themeOnlyLink, "--merge", "--yes");
    record(
      "import <link> --merge changes only the settings in the link",
      mergedImport.code === 0 &&
        readConfig().theme === "dark-ember" &&
        readConfig().layout === "lines" &&
        readConfig().compactLabels === true,
      `code=${mergedImport.code}`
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

    // exec widget warning on export --link and --allow-exec gate on import <link>.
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
      "export --link warns on stderr for exec widgets while keeping stdout purely the link",
      execExport.code === 0 &&
        execExport.stdout === `${execLink}\n` &&
        execLink.startsWith(`${SHARE_BASE_URL}#`) &&
        /exec widget command/.test(execExport.stderr) &&
        /asked before/.test(execExport.stderr),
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

    // Conflicting export <file> --link refuses cleanly.
    const conflictTarget = path.join(root, "should-not-exist.json");
    const conflict = cli("export", conflictTarget, "--link");
    record(
      "export <file> --link fails cleanly without writing a file",
      conflict.code === 1 && conflict.stdout === "" && !fs.existsSync(conflictTarget),
      `code=${conflict.code}`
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
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

module.exports = { run };
