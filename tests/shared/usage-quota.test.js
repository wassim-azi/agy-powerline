// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Live quotas in `agy-powerline usage` (from `agy usage --json`): parsing,
// starting agy safely, the Quotas card, the cycle figures and budgets, and
// that the editor's Usage tab, `--csv` and `--no-quota` never ask agy. A fake
// agy stands in for the real one everywhere: no test ever starts the user's.

const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { record, stripAnsi, runCli } = require("../helpers");
const { defaultConfig, themeColors } = require("../../src/lib/shared");
const { SUPPORTED_LANGUAGES } = require("../../src/lib/i18n");
const { visibleWidth, budgetLevel } = require("../../src/lib/formatters");
const { setActiveDepth, getActiveDepth, fg } = require("../../src/lib/colors");
const { readQuota, resolveCycleWindow } = require("../../src/lib/session");
const { sumCycle } = require("../../src/lib/usage");
const { deriveLinesPalette } = require("../../src/lib/layouts/lines");
const { usageMessages } = require("../../src/cli/usage-i18n");
const {
  AGY_TIMEOUT_MS,
  resolveAgy,
  parseAgyUsage,
  fetchAgyQuota,
} = require("../../src/cli/agy-quota");
const {
  formatUsageSummary,
  formatUsageCsv,
  buildQuotaReport,
  usageBudgets,
  usageCommand,
  SUMMARY_CACHE,
} = require("../../src/cli/usage");
const { sampleUsageSummary } = require("../../src/cli/tui/usage-screen");
const { renderFrame } = require("../../src/cli/configure");

// In a folder of its own: every .json directly in tests/fixtures is a
// statusline payload that the snapshot and fuzz suites render.
const FIXTURE = path.join(__dirname, "..", "fixtures", "agy-usage", "agy-usage-1.5.22.json");
const FIXTURE_TEXT = fs.readFileSync(FIXTURE, "utf8");
const NOW = Date.parse("2026-10-18T12:00:00.000Z");
const HOUR = 3600000;
const WIDTHS = [50, 60, 74, 80, 100, 120];
// The editor's Usage tab, rendered by the code before live quotas existed
// (every language, both glyph sets, three widths, two windows, color on and
// off). The tab must look exactly as it did: this digest changes only when
// someone changes the tab itself.
const EDITOR_USAGE_TAB_SHA256 = "84573040e9be40d06e6cf447b620ef73749c77dd8cd494d976cca54d13b80216";
// The editor's header shows the package version; the digest was taken at
// 2.1.2, so a release must not change it. A version of another length shifts
// the header's spacing and needs a new digest.
const DIGEST_VERSION = "v2.1.2";
const PACKAGE_VERSION = `v${require("../../package.json").version}`;

function withDepth(depth, fn) {
  const before = getActiveDepth();
  setActiveDepth(depth);
  try {
    return fn();
  } finally {
    setActiveDepth(before);
  }
}

function fixtureBuckets() {
  return parseAgyUsage(FIXTURE_TEXT, NOW);
}

// A fake agy for the real process tests: a Node script, started through a
// `sh` launcher on macOS and Linux and through an npm-style `.cmd` shim on
// Windows (the shape `npm install -g` writes), which agy-quota.js has to
// unwrap to start it without a shell. FAKE_AGY_MODE picks its answer and
// every run is logged, so a test can prove agy was never started.
function fakeAgy(root) {
  const bin = path.join(root, "bin");
  const pkg = path.join(bin, "node_modules", "fake-agy", "bin");
  fs.mkdirSync(pkg, { recursive: true });
  const script = path.join(pkg, "agy.js");
  fs.writeFileSync(
    script,
    `"use strict";
const fs = require("fs");
fs.appendFileSync(process.env.FAKE_AGY_LOG, JSON.stringify(process.argv.slice(2)) + "\\n");
const mode = process.env.FAKE_AGY_MODE || "success";
const fixture = JSON.parse(fs.readFileSync(${JSON.stringify(FIXTURE)}, "utf8"));
// Resets a day and three days from now, so they're always in the future.
for (const group of fixture.command.data.groups) {
  for (const bucket of group.buckets) {
    if (bucket.reset_time) {
      const days = bucket.id.endsWith("weekly") ? 3 : 0.1;
      bucket.reset_time = new Date(Date.now() + days * 86400000).toISOString();
    }
  }
}
if (mode === "exit") {
  process.stderr.write("Error: not signed in\\n");
  process.exit(1);
} else if (mode === "old") {
  process.stderr.write('Error: unknown command "usage" for "agy"\\n');
  process.exit(1);
} else if (mode === "invalid") {
  process.stdout.write("Gemini Models\\tWeekly Limit Remaining\\t44%\\n");
} else if (mode === "sleep") {
  setTimeout(() => {}, 60000);
} else if (mode === "escapes") {
  const bucket = fixture.command.data.groups[0].buckets[0];
  bucket.id = "gemini-weekly\\u001b[2J\\u001b]52;c;aGk=\\u0007";
  bucket.window = "weekly\\u001b[31m";
  process.stdout.write(JSON.stringify(fixture));
} else {
  process.stdout.write(JSON.stringify(fixture));
}
`,
    "utf8"
  );
  if (process.platform === "win32") {
    fs.writeFileSync(
      path.join(bin, "agy.cmd"),
      [
        "@ECHO off",
        "GOTO start",
        ":find_dp0",
        "SET dp0=%~dp0",
        "EXIT /b",
        ":start",
        "SETLOCAL",
        "CALL :find_dp0",
        'IF EXIST "%dp0%\\node.exe" (',
        '  SET "_prog=%dp0%\\node.exe"',
        ") ELSE (",
        '  SET "_prog=node"',
        "  SET PATHEXT=%PATHEXT:;.JS;=;%",
        ")",
        'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\fake-agy\\bin\\agy.js" %*',
        "",
      ].join("\r\n"),
      "utf8"
    );
  } else {
    const launcher = path.join(bin, "agy");
    fs.writeFileSync(
      launcher,
      `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(script)} "$@"\n`,
      "utf8"
    );
    fs.chmodSync(launcher, 0o755);
  }
  return bin;
}

function sandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-quota-"));
  const home = path.join(root, "home");
  const empty = path.join(root, "empty");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(empty, { recursive: true });
  const bin = fakeAgy(root);
  const log = path.join(root, "agy-runs.log");
  const env = (extra = {}) => {
    const out = {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      AGY_POWERLINE_HOME: path.join(home, ".agy-powerline"),
      PATH: bin,
      FAKE_AGY_LOG: log,
      NO_COLOR: "1",
      ...extra,
    };
    delete out.Path;
    return out;
  };
  const runs = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n") : []);
  const clearRuns = () => fs.rmSync(log, { force: true });
  return {
    root,
    bin,
    empty,
    env,
    runs,
    clearRuns,
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

// A minimal fs for resolveAgy() on a pretend Windows: a map of file -> text.
function fakeFs(files) {
  const has = (file) => Object.hasOwn(files, file);
  return {
    statSync(file) {
      if (!has(file)) {
        throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
      }
      return { isFile: () => true };
    },
    accessSync(file) {
      if (!has(file)) {
        throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
      }
    },
    readFileSync(file) {
      if (!has(file)) {
        throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
      }
      return files[file];
    },
  };
}

function checkParsing() {
  const buckets = fixtureBuckets();
  const ids = Object.keys(buckets || {}).sort();
  record(
    "agy usage --json: the four buckets become the payload's quota shape, keyed by id",
    JSON.stringify(ids) === JSON.stringify(["3p-5h", "3p-weekly", "gemini-5h", "gemini-weekly"]),
    JSON.stringify(buckets)
  );
  const weekly = buckets["gemini-weekly"];
  record(
    "a bucket keeps its fraction, window and reset time, and gets reset_in_seconds from reset_time",
    weekly.remaining_fraction === 0.44 &&
      weekly.window === "weekly" &&
      weekly.group === "gemini" &&
      weekly.reset_time === "2026-10-20T08:00:00.000Z" &&
      weekly.reset_in_seconds === (Date.parse("2026-10-20T08:00:00Z") - NOW) / 1000,
    JSON.stringify(weekly)
  );
  const disabled = buckets["3p-5h"];
  record(
    "a disabled bucket stays disabled, with no reset time",
    disabled.disabled === true && !("reset_time" in disabled) && !("reset_in_seconds" in disabled),
    JSON.stringify(disabled)
  );
  record(
    "the reply's top-level usage block (the command's own zero cost) is ignored",
    !JSON.stringify(buckets).includes("total_tokens") && !("usage" in buckets)
  );
  const realNow = Date.now;
  Date.now = () => NOW;
  let quota;
  try {
    quota = readQuota({ quota: buckets }, "gemini-weekly", 7 * 86400, "en");
  } finally {
    Date.now = realNow;
  }
  record(
    "readQuota() reads the converted buckets unchanged, as it reads the statusline payload",
    quota && quota.remaining === 44 && quota.reset === "1d 20h" && quota.elapsedPct > 0,
    JSON.stringify(quota)
  );
  const window = resolveCycleWindow({ quota: buckets }, "gemini-weekly", NOW);
  record(
    "resolveCycleWindow() finds the weekly cycle in them: reset minus seven days to now",
    window &&
      window.resetMs === Date.parse("2026-10-20T08:00:00Z") &&
      window.startMs === Date.parse("2026-10-13T08:00:00Z") &&
      window.endMs === NOW,
    JSON.stringify(window)
  );

  const fixture = JSON.parse(FIXTURE_TEXT);
  const failing = [
    ["not JSON", "Gemini Models\tWeekly Limit Remaining\t44%"],
    ["an empty reply", ""],
    ["a status other than SUCCESS", JSON.stringify({ ...fixture, status: "ERROR" })],
    ["no groups", JSON.stringify({ ...fixture, command: { name: "usage", data: {} } })],
    ["groups that aren't a list", JSON.stringify({ ...fixture, command: { data: { groups: 3 } } })],
  ];
  for (const [what, text] of failing) {
    record(`a reply with ${what} is no quota list`, parseAgyUsage(text, NOW) === null);
  }

  const hostile = JSON.parse(FIXTURE_TEXT);
  const first = hostile.command.data.groups[0].buckets[0];
  first.id = "gemini-weekly\u001b[2J\u001b]52;c;aGk=\u0007";
  first.window = "weekly\u001b[31m";
  first.reset_time = "2026-10-20T08:00:00Z\u001b[0m";
  hostile.command.data.groups[1].buckets[0].remaining_fraction = "0.5";
  hostile.command.data.groups[1].buckets[1].id = "__proto__";
  const cleaned = parseAgyUsage(JSON.stringify(hostile), NOW);
  record(
    "escape sequences and control characters in agy's reply never get through",
    cleaned &&
      !/[\x00-\x1f\x7f-\x9f]/.test(JSON.stringify(cleaned).replace(/\\[nrt"\\]/g, "")) &&
      !JSON.stringify(cleaned).includes("\\u001b") &&
      Object.hasOwn(cleaned, "gemini-weekly"),
    JSON.stringify(cleaned)
  );
  record(
    "a bucket with no numeric fraction or a __proto__ id is dropped, a broken reset time ignored",
    !Object.hasOwn(cleaned, "3p-weekly") &&
      Object.keys(cleaned).length === 2 &&
      !("reset_time" in cleaned["gemini-weekly"]),
    JSON.stringify(cleaned)
  );
}

function checkFetchWithStubs() {
  const box = { file: "/opt/agy/bin/agy" };
  const posixFs = fakeFs({ [box.file]: "" });
  const base = {
    env: { PATH: "/opt/agy/bin" },
    platform: "linux",
    fsImpl: posixFs,
    now: () => NOW,
  };
  const calls = [];
  const ok = fetchAgyQuota({
    ...base,
    execFile: (file, args, options) => {
      calls.push({ file, args, options });
      return FIXTURE_TEXT;
    },
  });
  record(
    "fetchAgyQuota returns the buckets and when they were fetched",
    ok.ok === true &&
      ok.fetchedAt === new Date(NOW).toISOString() &&
      Object.keys(ok.buckets).length === 4,
    JSON.stringify(ok)
  );
  const call = calls[0] || {};
  record(
    "agy is started without a shell: an argument array, stdin closed, a 5 s timeout, hidden window",
    calls.length === 1 &&
      call.file === box.file &&
      JSON.stringify(call.args) === JSON.stringify(["usage", "--json"]) &&
      JSON.stringify(call.options.stdio) === JSON.stringify(["ignore", "pipe", "pipe"]) &&
      call.options.timeout === AGY_TIMEOUT_MS &&
      AGY_TIMEOUT_MS === 5000 &&
      call.options.windowsHide === true &&
      call.options.maxBuffer > 0 &&
      !("shell" in call.options),
    JSON.stringify(call)
  );

  const failWith = (err) =>
    fetchAgyQuota({
      ...base,
      execFile: () => {
        throw err;
      },
    });
  const cases = [
    [
      "a missing agy (ENOENT) is 'not_installed'",
      Object.assign(new Error("spawn agy ENOENT"), { code: "ENOENT" }),
      "not_installed",
    ],
    [
      "a timeout is 'timeout'",
      Object.assign(new Error("spawnSync agy ETIMEDOUT"), {
        code: "ETIMEDOUT",
        signal: "SIGTERM",
        status: null,
      }),
      "timeout",
    ],
    [
      "an agy that doesn't know `usage` is 'too_old'",
      Object.assign(new Error("Command failed"), {
        status: 1,
        stderr: 'Error: unknown command "usage" for "agy"',
        stdout: "",
      }),
      "too_old",
    ],
    [
      "any other non-zero exit is 'failed'",
      Object.assign(new Error("Command failed"), {
        status: 1,
        stderr: "Not signed in",
        stdout: "",
      }),
      "failed",
    ],
    ["something that isn't an Error is 'failed'", "boom", "failed"],
  ];
  for (const [name, err, expected] of cases) {
    const result = failWith(err);
    record(name, result.ok === false && result.error === expected, JSON.stringify(result));
  }
  const invalid = fetchAgyQuota({ ...base, execFile: () => "not json" });
  record(
    "output that isn't JSON is 'failed'",
    invalid.ok === false && invalid.error === "failed",
    JSON.stringify(invalid)
  );
  const missing = fetchAgyQuota({
    ...base,
    fsImpl: fakeFs({}),
    execFile: () => {
      throw new Error("must not run");
    },
  });
  record(
    "with no agy on PATH, nothing is started and the reason is 'not_installed'",
    missing.ok === false && missing.error === "not_installed",
    JSON.stringify(missing)
  );
}

function checkWindowsResolution() {
  const dir = "C:\\Users\\you\\AppData\\Roaming\\npm";
  const exe = "C:\\Program Files\\Antigravity\\bin";
  const shim = [
    "@ECHO off",
    "GOTO start",
    ":find_dp0",
    "SET dp0=%~dp0",
    "EXIT /b",
    ":start",
    "SETLOCAL",
    "CALL :find_dp0",
    'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@google\\antigravity-cli\\bin\\agy.js" %*',
  ].join("\r\n");
  const entry = `${dir}\\node_modules\\@google\\antigravity-cli\\bin\\agy.js`;
  const node = "C:\\Program Files\\nodejs\\node.exe";
  const win = (files, PATH, extra = {}) =>
    resolveAgy({
      env: { PATH, ...extra },
      platform: "win32",
      fsImpl: fakeFs(files),
      execPath: node,
    });

  const real = win({ [`${exe}\\agy.exe`]: "" }, `${exe};${dir}`);
  record(
    "Windows: a real agy.exe is started directly",
    real && real.file === `${exe}\\agy.exe` && real.args.length === 0,
    JSON.stringify(real)
  );
  const viaShim = win({ [`${dir}\\agy.cmd`]: shim, [entry]: "" }, dir);
  record(
    "Windows: an npm agy.cmd shim is unwrapped and its JS entry started with this Node",
    viaShim && viaShim.file === node && JSON.stringify(viaShim.args) === JSON.stringify([entry]),
    JSON.stringify(viaShim)
  );
  const oldShim = win(
    {
      [`${dir}\\agy.cmd`]: '@"%~dp0\\node_modules\\agy\\bin\\agy.js" %*',
      [`${dir}\\node_modules\\agy\\bin\\agy.js`]: "",
    },
    dir
  );
  record(
    "Windows: an older npm shim (%~dp0) is unwrapped too",
    oldShim && oldShim.file === node && oldShim.args[0].endsWith("agy.js"),
    JSON.stringify(oldShim)
  );
  record(
    "Windows: a .cmd that isn't an npm shim, or whose entry is gone, counts as no agy",
    win({ [`${dir}\\agy.cmd`]: "@echo off\r\nagy-real.exe %*" }, dir) === null &&
      win({ [`${dir}\\agy.cmd`]: shim }, dir) === null
  );
  record(
    "Windows: a .bat agy (only a shell can start it) counts as no agy, with no shell fallback",
    win({ [`${dir}\\agy.bat`]: "@echo off" }, dir) === null
  );
  record(
    "Windows: the first match on PATH wins, so a .cmd we can't run hides no other agy",
    win({ [`${dir}\\agy.cmd`]: "@echo off", [`${exe}\\agy.exe`]: "" }, `${dir};${exe}`) === null
  );
  const both = { [`${dir}\\agy.exe`]: "", [`${dir}\\agy.cmd`]: shim, [entry]: "" };
  const byDefault = win(both, dir);
  const cmdFirst = win(both, dir, { PATHEXT: ".CMD;.EXE" });
  record(
    "Windows: PATHEXT sets which extension is tried first",
    byDefault?.file === `${dir}\\agy.exe` && cmdFirst?.file === node,
    JSON.stringify({ byDefault, cmdFirst })
  );
  record(
    "Windows: relative or empty PATH entries are skipped",
    win({ "agy.exe": "", "bin\\agy.exe": "" }, ";bin;.") === null
  );
}

function checkRealProcess(box) {
  const run = (mode, extra = {}) =>
    fetchAgyQuota({ env: box.env({ FAKE_AGY_MODE: mode }), ...extra });
  box.clearRuns();
  const ok = run("success");
  record(
    `a fake agy on PATH (${process.platform === "win32" ? "npm .cmd shim" : "sh launcher"}) answers with the quotas`,
    ok.ok === true && Object.keys(ok.buckets).length === 4 && ok.buckets["3p-5h"].disabled === true,
    JSON.stringify(ok)
  );
  record(
    "agy is asked exactly `agy usage --json`",
    JSON.stringify(box.runs()) === JSON.stringify([JSON.stringify(["usage", "--json"])]),
    JSON.stringify(box.runs())
  );
  const expected = [
    ["exit", "failed", "a fake agy exiting 1 gives 'failed'"],
    ["old", "too_old", "a fake agy that doesn't know `usage` gives 'too_old'"],
    ["invalid", "failed", "a fake agy printing text instead of JSON gives 'failed'"],
  ];
  for (const [mode, reason, name] of expected) {
    const result = run(mode);
    record(name, result.ok === false && result.error === reason, JSON.stringify(result));
  }
  const started = Date.now();
  const slow = run("sleep", { timeoutMs: 500 });
  record(
    "a fake agy that never answers is stopped at the timeout: 'timeout'",
    slow.ok === false && slow.error === "timeout" && Date.now() - started < 15000,
    JSON.stringify(slow)
  );
  const escapes = run("escapes");
  record(
    "escape sequences from a real agy process are stripped",
    escapes.ok === true &&
      !JSON.stringify(escapes).includes("\\u001b") &&
      !JSON.stringify(escapes).includes("\\u0007"),
    JSON.stringify(escapes)
  );
  const absent = fetchAgyQuota({ env: { ...box.env(), PATH: box.empty } });
  record(
    "with no agy on PATH the reason is 'not_installed'",
    absent.ok === false && absent.error === "not_installed",
    JSON.stringify(absent)
  );
}

function checkCli(box) {
  const cli = (args, mode = "success", extra = {}) =>
    runCli(["usage", ...args], { env: box.env({ FAKE_AGY_MODE: mode, ...extra }), cwd: box.root });

  box.clearRuns();
  const dashboard = cli([]);
  const L = usageMessages("en");
  const text = stripAnsi(dashboard.stdout);
  record(
    "`usage` asks agy once and prints the Quotas card",
    dashboard.code === 0 &&
      box.runs().length === 1 &&
      text.includes(`─ ${L.msg("quotas")} `) &&
      text.includes("Gemini 7d") &&
      text.includes(`${L.msg("quota_3p")} 5h ${L.msg("quota_off")}`),
    `${dashboard.code} ${dashboard.stderr}\n${text}`
  );
  record(
    "without a terminal, no 'asking agy' note is written to stderr",
    !dashboard.stderr.includes(L.msg("quota_asking")),
    dashboard.stderr
  );

  box.clearRuns();
  const json = cli(["--json"]);
  let parsed = null;
  try {
    parsed = JSON.parse(json.stdout);
  } catch {
    // Reported below.
  }
  record(
    "`usage --json` asks agy and adds quota: { fetchedAt, buckets, cycle }",
    json.code === 0 &&
      box.runs().length === 1 &&
      typeof parsed?.quota?.fetchedAt === "string" &&
      Object.keys(parsed.quota.buckets).length === 4 &&
      "cycle" in parsed.quota &&
      !("cycles" in parsed.quota),
    json.stdout.slice(0, 2000)
  );

  const failedJson = cli(["--json"], "exit");
  let failedParsed = null;
  try {
    failedParsed = JSON.parse(failedJson.stdout);
  } catch {
    // Reported below.
  }
  record(
    "when agy fails, `--json` has quota: { error } and the exit code stays 0",
    failedJson.code === 0 &&
      JSON.stringify(failedParsed?.quota) === JSON.stringify({ error: "failed" }),
    failedJson.stdout.slice(0, 500)
  );

  box.clearRuns();
  const noQuota = cli(["--no-quota"]);
  const noQuotaJson = cli(["--json", "--no-quota"]);
  record(
    "`--no-quota` never starts agy, shows no Quotas card and leaves quota out of --json",
    noQuota.code === 0 &&
      noQuotaJson.code === 0 &&
      box.runs().length === 0 &&
      !stripAnsi(noQuota.stdout).includes(`─ ${L.msg("quotas")} `) &&
      !("quota" in JSON.parse(noQuotaJson.stdout)),
    `${box.runs().join(",")}\n${noQuota.stdout.slice(0, 500)}`
  );

  box.clearRuns();
  const csv = cli(["--csv"]);
  const csvNoQuota = cli(["--csv", "--no-quota"]);
  // Without node:sqlite (Node 20) `--csv` exits 1 with its own error, as
  // before; either way it must answer exactly as with `--no-quota`.
  record(
    "`--csv` never starts agy and answers the same as before",
    box.runs().length === 0 &&
      csv.code === csvNoQuota.code &&
      csv.stdout === csvNoQuota.stdout &&
      csv.stderr === csvNoQuota.stderr,
    `${box.runs().join(",")}\n${csv.code} ${csv.stdout.slice(0, 300)} ${csv.stderr.slice(0, 300)}`
  );

  const missing = runCli(["usage"], { env: { ...box.env(), PATH: box.empty }, cwd: box.root });
  record(
    "with no agy installed the dashboard still prints, says why in one line, and exits 0",
    missing.code === 0 &&
      stripAnsi(missing.stdout).includes(L.msg("quota_err_not_installed").slice(0, 30)) &&
      stripAnsi(missing.stdout).includes(`─ ${L.msg("today")} `) ===
        stripAnsi(noQuota.stdout).includes(`─ ${L.msg("today")} `),
    `${missing.code}\n${missing.stdout.slice(0, 1500)}`
  );

  const help = runCli(["usage", "--help"], { env: box.env(), cwd: box.root });
  record(
    "`usage --help` lists --no-quota",
    help.code === 0 && /--no-quota\s+don't ask agy for live quotas/.test(help.stdout),
    help.stdout
  );
}

function checkTerminalNote() {
  const L = usageMessages("en");
  const writes = [];
  const tty = (name) => ({
    isTTY: true,
    columns: 100,
    write: (text) => {
      writes.push([name, text]);
      return true;
    },
  });
  const pipe = (name) => ({ isTTY: false, write: (text) => writes.push([name, text]) });
  const stub = () => ({ ok: false, error: "not_installed" });
  const restore = process.env.NO_COLOR;
  process.env.NO_COLOR = "1";
  try {
    usageCommand(undefined, {}, { fetchQuota: stub, stdout: tty("out"), stderr: tty("err") });
    const err = writes.filter(([name]) => name === "err").map(([, text]) => text);
    record(
      "in a terminal a muted 'asking agy' note goes to stderr and is erased before the dashboard",
      err.length === 2 &&
        stripAnsi(err[0]).includes(L.msg("quota_asking")) &&
        err[1] === "\r\x1b[2K" &&
        writes.findIndex(([name]) => name === "out") > writes.findIndex(([, t]) => t === err[1]),
      JSON.stringify(writes.map(([name, text]) => [name, text.slice(0, 40)]))
    );
    writes.length = 0;
    usageCommand(undefined, {}, { fetchQuota: stub, stdout: pipe("out"), stderr: tty("err") });
    usageCommand(undefined, {}, { fetchQuota: stub, stdout: tty("out"), stderr: pipe("err") });
    record(
      "the note is never written when stdout or stderr isn't a terminal",
      writes.every(([name]) => name === "out"),
      JSON.stringify(writes.map(([name, text]) => [name, text.slice(0, 40)]))
    );
    writes.length = 0;
    const throwing = () => {
      throw new Error("boom");
    };
    usageCommand(undefined, {}, { fetchQuota: throwing, stdout: pipe("out"), stderr: pipe("err") });
    record(
      "a fetch that throws still prints the dashboard, with the general reason",
      writes.some(
        ([name, text]) => name === "out" && stripAnsi(text).includes(L.msg("quota_err_failed"))
      ) && !process.exitCode
    );
  } finally {
    if (restore === undefined) {
      delete process.env.NO_COLOR;
    } else {
      process.env.NO_COLOR = restore;
    }
  }
}

function okReport(summary, config, buckets = fixtureBuckets()) {
  return buildQuotaReport(
    summary,
    { ok: true, fetchedAt: new Date(NOW).toISOString(), buckets },
    config,
    NOW
  );
}

function checkRendering() {
  const realNow = Date.now;
  Date.now = () => NOW;
  try {
    const summary = sampleUsageSummary(7, NOW);
    const overflows = [];
    const missing = [];
    for (const language of SUPPORTED_LANGUAGES) {
      const L = usageMessages(language);
      const config = { ...defaultConfig(), language };
      const report = okReport(summary, config);
      report.cycle = {
        bucket: "gemini-weekly",
        start: "2026-10-13T08:00:00.000Z",
        reset: "2026-10-20T08:00:00.000Z",
        input: 600000,
        output: 634567,
        total: 1234567,
        estimatedUsd: 3.21,
      };
      for (const width of WIDTHS) {
        for (const ascii of [false, true]) {
          const reports = [
            report,
            ...["not_installed", "too_old", "timeout", "failed"].map((error) => ({ error })),
          ];
          for (const quota of reports) {
            const text = withDepth("none", () =>
              formatUsageSummary(summary, { width, ascii, config, quota })
            );
            const lines = text.split("\n");
            const widest = Math.max(
              ...lines.filter((line) => !line.startsWith(" ")).map(visibleWidth)
            );
            if (widest > Math.max(width - 1, 46)) {
              overflows.push(`${language} ${width} ${ascii ? "ascii" : "unicode"}: ${widest}`);
            }
            if (/\x1b/.test(text)) {
              overflows.push(`${language} ${width}: color with color off`);
            }
            const flat = lines.join(" ");
            const want = quota.error
              ? [L.msg("quotas"), L.msg(`quota_err_${quota.error}`).slice(0, 6)]
              : [
                  L.msg("quotas"),
                  "Gemini",
                  L.msg("quota_3p"),
                  L.msg("quota_off"),
                  L.msg("this_cycle"),
                  "1.2M",
                  "44.0%",
                ];
            for (const piece of want) {
              if (!flat.includes(piece)) {
                missing.push(`${language} ${width} ${ascii}: ${piece}`);
              }
            }
          }
        }
      }
    }
    record(
      "the Quotas card fits 50 to 120 columns in every language, ASCII or not, with color off",
      overflows.length === 0,
      overflows.slice(0, 10).join("; ")
    );
    record(
      "every row, the disabled line, the cycle figure and each failure reason show in every language",
      missing.length === 0,
      missing.slice(0, 10).join("; ")
    );

    const config = { ...defaultConfig(), thresholds: { quotaWarn: 50, quotaCrit: 45 } };
    const colors = themeColors(config.theme);
    const palette = deriveLinesPalette(colors);
    // 80 columns: one row per quota, each labeled with its group and window.
    const colored = withDepth("truecolor", () =>
      formatUsageSummary(summary, { width: 80, config, quota: okReport(summary, config) })
    );
    const row = (label) =>
      colored.split("\n").find((line) => stripAnsi(line).includes(label)) || "";
    record(
      "rows take the bar's quota colors and thresholds.quotaWarn / quotaCrit",
      withDepth(
        "truecolor",
        () =>
          row("Gemini 7d").includes(fg(palette.quotaCrit)) &&
          row("Gemini 5h").includes(fg(palette.quotaLow)) &&
          !row("Gemini 5h").includes(fg(palette.quotaCrit))
      ),
      JSON.stringify([row("Gemini 7d"), row("Gemini 5h")])
    );
    const ascii = withDepth("none", () =>
      formatUsageSummary(summary, {
        width: 80,
        ascii: true,
        config,
        quota: okReport(summary, config),
      })
    );
    const asciiRow = ascii.split("\n").find((line) => line.includes("Gemini 7d")) || "";
    record(
      "ASCII rows draw the meter and pace marker in ASCII",
      /[#-]+\|[#-]*/.test(asciiRow) && !/[^\x20-\x7e]/.test(asciiRow),
      asciiRow
    );
    const usedMode = withDepth("none", () =>
      formatUsageSummary(summary, {
        width: 100,
        config: { ...config, quotaMode: "used" },
        quota: okReport(summary, config),
      })
    );
    record(
      'quotaMode "used" shows the share used, like the bar',
      usedMode.includes("56.0% used"),
      usedMode.split("\n").find((line) => line.includes("Gemini 7d"))
    );
    const idleBuckets = {
      ...fixtureBuckets(),
      // A window that hasn't started: full, no reset time, not disabled.
      "gemini-5h": { group: "gemini", window: "5h", remaining_fraction: 1 },
    };
    const idleText = withDepth("none", () =>
      formatUsageSummary(summary, {
        width: 80,
        config,
        quota: okReport(summary, config, idleBuckets),
      })
    );
    const idleRow = idleText.split("\n").find((line) => line.includes("Gemini 5h")) || "";
    record(
      "a full window with no reset time yet gets one muted line, not an empty meter",
      idleRow.includes(usageMessages("en").msg("quota_idle")) && !idleRow.includes("%"),
      idleRow
    );
    const deltaText = withDepth("none", () =>
      formatUsageSummary(summary, { width: 120, config, quota: okReport(summary, config) })
    );
    record(
      "no pace delta (⇡ / ⇣) in the card, as on the bar by default",
      !/[⇡⇣]/.test(deltaText) && /44\.0% rem +resets in/.test(deltaText),
      deltaText.split("\n").find((line) => line.includes("Gemini 7d"))
    );
    // The widest dashboard: a grid, a row per group and a column per window,
    // filling the card instead of leaving its right side empty.
    const gridText = withDepth("none", () =>
      formatUsageSummary(summary, { width: 120, config, quota: okReport(summary, config) })
    );
    const gridLines = gridText.split("\n");
    const top = gridLines.findIndex((line) => line.includes("─ Quotas "));
    const card = gridLines.slice(
      top,
      gridLines.indexOf(gridLines.find((l, i) => i > top && l.startsWith("╰"))) + 1
    );
    const inside = card.slice(1, -1).map((line) => line.slice(2, -2).trimEnd());
    const cardInner = visibleWidth(card[0]) - 4;
    const L = usageMessages("en");
    const fiveRow = inside.find((line) => line.startsWith("5h ")) || "";
    const weekRow = inside.find((line) => line.startsWith("7d ")) || "";
    const header = inside[0] || "";
    const thirdCol = header.indexOf(L.msg("quota_3p"));
    record(
      "a wide card lays the quotas out as a grid: a column per provider, 5h above 7d",
      /^ +Gemini +Third-party$/.test(header) &&
        fiveRow.includes("100.0% rem") &&
        fiveRow.indexOf(L.msg("quota_off")) === thirdCol &&
        (weekRow.match(/% rem/g) || []).length === 2 &&
        weekRow.indexOf("0.0% rem", weekRow.indexOf("44.0% rem") + 9) > thirdCol &&
        !inside.some((line) => /Gemini [57]/.test(line)),
      card.join("\n")
    );
    record(
      "each provider's 5h and 7d quotas line up in the same column",
      header.indexOf("Gemini") === fiveRow.search(/[●┃]/) &&
        fiveRow.search(/[●┃]/) === weekRow.search(/[●┃]/) &&
        fiveRow.indexOf("% rem") === weekRow.indexOf("% rem"),
      card.join("\n")
    );
    record(
      "the grid's rows reach the card's right edge, with meters stretched to fill",
      visibleWidth(weekRow) >= cardInner - 4 && /[●┃]{16,}/.test(weekRow),
      `${visibleWidth(weekRow)} of ${cardInner}\n${card.join("\n")}`
    );
    const listText = withDepth("none", () =>
      formatUsageSummary(summary, { width: 90, config, quota: okReport(summary, config) })
    );
    const listRow = listText.split("\n").find((line) => line.includes("Gemini 7d")) || "";
    record(
      "a narrower card lists one quota per row, its meter stretched past the bar's 25 cells",
      /[●┃]{26,}/.test(listRow),
      listRow
    );
    record(
      "the 'This cycle' row names the quota whose cycle it is",
      /This cycle .* · Gemini 7d/.test(
        withDepth("none", () =>
          formatUsageSummary(summary, {
            width: 120,
            config,
            quota: {
              ...okReport(summary, config),
              cycle: {
                bucket: "gemini-weekly",
                start: "2026-10-13T08:00:00.000Z",
                reset: "2026-10-20T08:00:00.000Z",
                input: 1,
                output: 1,
                total: 2,
                estimatedUsd: 0,
              },
            },
          })
        )
      )
    );
    const unavailable = {
      available: false,
      nodeVersion: "v20.0.0",
      days: 7,
      totals: null,
      daily: [],
      models: [],
      meta: null,
    };
    const old = withDepth("none", () =>
      formatUsageSummary(unavailable, { width: 80, config, quota: okReport(unavailable, config) })
    );
    record(
      "without node:sqlite the quotas still show, under the 'Unavailable' card",
      old.includes("Gemini 7d") && old.includes(usageMessages("en").msg("unavailable")),
      old
    );
  } finally {
    Date.now = realNow;
  }
}

// A usage cache with exact request times, the way refresh() keeps them for
// the cycle widgets.
function cycleCache() {
  const at = (iso) => Date.parse(iso);
  const requests = [
    [at("2026-10-12T10:00:00Z"), "gemini-4-hydrogen", 1000, 100, 0, 0],
    [at("2026-10-14T09:00:00Z"), "gemini-4-hydrogen", 2000, 200, 500, 0],
    [at("2026-10-15T18:30:00Z"), "claude-opus-5.5", 3000, 300, 0, 0],
    [at("2026-10-18T11:00:00Z"), "gemini-4-hydrogen", 4000, 400, 0, 0],
  ];
  const hours = {};
  for (const request of requests) {
    const key = String(Math.floor(request[0] / HOUR));
    (hours[key] = hours[key] || []).push(request);
  }
  return { hourlyComplete: true, files: { conversation: { hours } } };
}

function cycleSummary(cache = cycleCache()) {
  const summary = {
    ...sampleUsageSummary(7, NOW),
    models: [{ model: "gemini-4-hydrogen", total: 1 }],
  };
  Object.defineProperty(summary, SUMMARY_CACHE, { value: cache });
  return summary;
}

function checkCycles() {
  const cache = cycleCache();
  const summary = cycleSummary(cache);
  const config = {
    ...defaultConfig(),
    widgets: [
      { id: "tokensCycle", budget: 5000 },
      { id: "costCycle", budget: 0.01, bucket: "3p-weekly" },
    ],
  };
  const report = okReport(summary, config);
  const buckets = fixtureBuckets();
  const expect = (pref, model) => {
    const window = resolveCycleWindow({ quota: buckets, model }, pref, NOW);
    return { window, sums: sumCycle(cache, window.startMs, window.endMs, config.pricing) };
  };
  const gemini = expect("auto", { id: "gemini-4-hydrogen" });
  const thirdParty = expect("3p-weekly");
  const total = (sums) => sums.tokens.input + sums.tokens.output;
  record(
    "'This cycle' equals sumCycle() over the weekly bucket the bar would pick",
    report.cycle &&
      report.cycle.bucket === "gemini-weekly" &&
      gemini.window.bucket === "gemini-weekly" &&
      report.cycle.total === total(gemini.sums) &&
      report.cycle.total === 2000 + 200 + 3000 + 300 + 4000 + 400 &&
      Math.abs(report.cycle.estimatedUsd - gemini.sums.cost.totalUsd) < 0.0001,
    JSON.stringify({ cycle: report.cycle, sums: gemini.sums })
  );
  record(
    "a cycle widget's own `bucket` is honored: costCycle on 3p-weekly sums from that reset",
    report.cycles.costCycle?.bucket === "3p-weekly" &&
      report.cycles.costCycle.start === new Date(thirdParty.window.startMs).toISOString() &&
      report.cycles.costCycle.total === total(thirdParty.sums) &&
      report.cycles.costCycle.total === 3000 + 300 + 4000 + 400 &&
      Math.abs(report.cycles.costCycle.estimatedUsd - thirdParty.sums.cost.totalUsd) < 0.0001,
    JSON.stringify(report.cycles)
  );

  const L = usageMessages("en");
  const rows = usageBudgets(summary, config, L, report.cycles);
  const tokensRow = rows.find((row) => row.id === "tokensCycle");
  const costRow = rows.find((row) => row.id === "costCycle");
  record(
    "the tokensCycle and costCycle budgets use those totals, at the bar's alert level",
    tokensRow &&
      costRow &&
      tokensRow.used === total(gemini.sums) &&
      tokensRow.level === budgetLevel(tokensRow.used, config.widgets[0], config) &&
      tokensRow.level === "crit" &&
      Math.abs(costRow.used - thirdParty.sums.cost.totalUsd) < 0.0001 &&
      costRow.label === L.msg("this_cycle"),
    JSON.stringify(rows)
  );
  record(
    "with no cycle known (no quotas, the editor), the cycle budgets are left out",
    usageBudgets(summary, config, L).every((row) => !row.id.endsWith("Cycle")) &&
      usageBudgets(
        summary,
        config,
        L,
        buildQuotaReport(summary, { ok: false, error: "timeout" }, config, NOW).cycles
      ).every((row) => !row.id.endsWith("Cycle"))
  );
  const incomplete = buildQuotaReport(
    cycleSummary({ ...cache, hourlyComplete: false }),
    { ok: true, fetchedAt: "", buckets },
    config,
    NOW
  );
  record(
    "a usage history not fully read yet gives no cycle figure, rather than one too low",
    incomplete.cycle === null && Object.keys(incomplete.cycles).length === 0,
    JSON.stringify(incomplete.cycle)
  );
  const quiet = buildQuotaReport(
    cycleSummary({ hourlyComplete: true, files: {} }),
    { ok: true, fetchedAt: "", buckets },
    config,
    NOW
  );
  record(
    "a cycle with no requests yet is zero",
    quiet.cycle && quiet.cycle.total === 0 && quiet.cycle.estimatedUsd === 0,
    JSON.stringify(quiet.cycle)
  );
  const noWeekly = Object.fromEntries(
    Object.entries(buckets).filter(([id]) => !id.endsWith("weekly"))
  );
  const none = buildQuotaReport(
    summary,
    { ok: true, fetchedAt: "", buckets: noWeekly },
    config,
    NOW
  );
  record(
    "without a weekly reset there is no cycle and no cycle budget",
    none.cycle === null && Object.keys(none.cycles).length === 0,
    JSON.stringify(none)
  );

  const text = withDepth("none", () =>
    formatUsageSummary(summary, { width: 120, config, quota: report })
  );
  record(
    "the Highlights card lists both cycle budgets beside the others",
    text.split("\n").filter((line) => line.includes(L.msg("this_cycle"))).length >= 3,
    text
  );
}

function checkEditorUnchanged() {
  const NOW_TAB = Date.UTC(2026, 11, 1, 12);
  const hash = crypto.createHash("sha256");
  for (const depth of ["truecolor", "none"]) {
    withDepth(depth, () => {
      for (const language of SUPPORTED_LANGUAGES) {
        for (const ascii of [false, true]) {
          for (const columns of [60, 100, 140]) {
            for (const days of [7, 90]) {
              const config = {
                ...defaultConfig(),
                language,
                ascii,
                widgets: [
                  { id: "tokensToday", budget: 100000 },
                  { id: "costCycle", budget: 5 },
                  { id: "tokensCycle", budget: 1e6 },
                ],
              };
              hash.update(
                renderFrame({
                  config,
                  screen: "usage",
                  usageDays: days,
                  usageSummary: sampleUsageSummary(days, NOW_TAB),
                  columns,
                  rows: 80,
                }).replaceAll(PACKAGE_VERSION, DIGEST_VERSION)
              );
            }
          }
        }
      }
    });
  }
  const digest = hash.digest("hex");
  record(
    "the editor's Usage tab is byte-for-byte what it was before live quotas",
    digest === EDITOR_USAGE_TAB_SHA256,
    digest
  );
  const source = fs.readFileSync(
    path.join(__dirname, "..", "..", "src", "cli", "tui", "usage-screen.js"),
    "utf8"
  );
  record(
    "the editor's Usage tab never asks agy and passes no quota to the dashboard",
    !/agy-quota|fetchAgyQuota|quota:/.test(source)
  );
}

function checkCsvUnchanged() {
  const summary = sampleUsageSummary(14, NOW);
  record(
    "formatUsageCsv has no quota columns",
    formatUsageCsv(summary).split("\n")[0] ===
      "date,total,input,output,cached,cache_hit_pct,estimated_usd,cache_savings_usd"
  );
}

async function run() {
  const box = sandbox();
  // In-process checks run usageCommand(), which reads the install folder and
  // agy's conversations: both from the sandbox, never the real home.
  const sandboxEnv = box.env();
  for (const key of ["HOME", "USERPROFILE", "AGY_POWERLINE_HOME"]) {
    process.env[key] = sandboxEnv[key];
  }
  try {
    checkParsing();
    checkFetchWithStubs();
    checkWindowsResolution();
    checkRealProcess(box);
    checkCli(box);
    checkTerminalNote();
    checkRendering();
    checkCycles();
    checkEditorUnchanged();
    checkCsvUnchanged();
  } catch (err) {
    record("usage quota suite ran without errors", false, String(err.stack || err));
  } finally {
    box.cleanup();
  }
}

module.exports = { run };
