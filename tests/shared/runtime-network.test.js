// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// The statusline makes no network calls (README, SECURITY.md, AGENTS.md). This
// suite checks it three ways: what the runtime files can load, what the
// installed bundle tries while it renders, and the git commands it starts.
//
// Out of scope: the exec widget runs the user's own command through a shell,
// only from a trusted install folder. What that command does is the user's
// choice; here it only takes the runtime through its worker.
const fs = require("fs");
const os = require("os");
const path = require("path");
const childProcess = require("child_process");
const { builtinModules } = require("module");
const { record, stageInstall, NODE, ROOT } = require("../helpers");
const { RUNTIME_FILES } = require("../../src/lib/paths");
const { PRESETS, LAYOUT_ORDER, VALID_WIDGET_IDS } = require("../../src/lib/config");
const { loadSqlite } = require("../../src/lib/usage");
const { makeUsageDb } = require("./syscalls.test");

const PRELOAD = path.join(__dirname, "..", "network-guard-preload.js");
const FIXTURES = path.join(__dirname, "..", "fixtures");

// Adding a builtin here is a change a reviewer sees.
const ALLOWED_BUILTINS = new Set([
  "fs",
  "path",
  "os",
  "crypto",
  "util",
  "child_process",
  "worker_threads",
  "sqlite",
]);
const NETWORK_GLOBALS = /\b(fetch|WebSocket|EventSource|XMLHttpRequest|sendBeacon)\b/;
// The git subcommands the runtime runs; a new one must be added on purpose.
const GIT_SUBCOMMANDS = new Set(["status", "diff", "rev-list"]);

function runtimeSources() {
  return [
    path.join(ROOT, "src", "runtime", "statusline.js"),
    ...RUNTIME_FILES.map((file) => path.join(ROOT, "src", "lib", file)),
  ].map((file) => ({ file: path.relative(ROOT, file), text: fs.readFileSync(file, "utf8") }));
}

// Comments may name anything; only code counts. A "//" inside a string (a
// URL) is kept, since it follows a quote or a colon.
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
}

function testStaticAllowlist() {
  const problems = [];
  let requires = 0;
  for (const { file, text } of runtimeSources()) {
    const code = stripComments(text);
    for (const match of code.matchAll(/\brequire\s*\(\s*([^)]*?)\s*\)/g)) {
      requires++;
      const literal = /^"([^"]+)"$|^'([^']+)'$/.exec(match[1]);
      if (!literal) {
        problems.push(`${file}: require(${match[1]}) is not a string literal`);
        continue;
      }
      const target = literal[1] ?? literal[2];
      if (target.startsWith("./") || target.startsWith("../")) {
        continue;
      }
      const name = target.replace(/^node:/, "");
      if (!builtinModules.includes(name) && name !== "sqlite") {
        problems.push(`${file}: require("${target}") is not a Node builtin`);
      } else if (!ALLOWED_BUILTINS.has(name)) {
        problems.push(`${file}: require("${target}") is not in the allowlist`);
      }
    }
    if (/\bimport\s*\(/.test(code)) {
      problems.push(`${file}: dynamic import()`);
    }
    if (/\bprocess\s*\.\s*(binding|_linkedBinding)\b/.test(code)) {
      problems.push(`${file}: process.binding`);
    }
    const global = NETWORK_GLOBALS.exec(code);
    if (global) {
      problems.push(`${file}: uses ${global[1]}`);
    }
  }
  record(
    "the runtime files require only allowlisted builtins and use no network global",
    requires > 20 && problems.length === 0,
    problems.join("\n") || `only ${requires} require() calls found`
  );

  // The scan itself must notice what it looks for.
  const caught = [
    'require("https")',
    "require(name)",
    'import("http")',
    "process.binding('tcp_wrap')",
    "await fetch(url)",
    "new WebSocket(url)",
  ].filter((line) => {
    const code = stripComments(line);
    const req = /\brequire\s*\(\s*([^)]*?)\s*\)/.exec(code);
    const literal = req && /^"([^"]+)"$/.exec(req[1]);
    return (
      (req && (!literal || !ALLOWED_BUILTINS.has(literal[1]))) ||
      /\bimport\s*\(/.test(code) ||
      /\bprocess\s*\.\s*binding\b/.test(code) ||
      NETWORK_GLOBALS.test(code)
    );
  });
  const ignored = stripComments('// fetch the branch\nconst url = "https://x"; // require("http")');
  record(
    "the scan flags each forbidden form and ignores comments",
    caught.length === 6 && !NETWORK_GLOBALS.test(ignored) && !/require/.test(ignored),
    `caught ${caught.length} of 6`
  );
}

function readEvents(file) {
  if (!fs.existsSync(file)) {
    return [];
  }
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

// One render of the installed bundle under the guard preload.
function guardedRun(bundle, args, input, env, outFile) {
  return new Promise((resolve) => {
    const child = childProcess.spawn(NODE, ["--require", PRELOAD, bundle, ...args], {
      env: { ...env, AGY_NET_OUT: outFile },
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    const timer = setTimeout(() => child.kill(), 20000);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, events: readEvents(outFile) });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

async function runAll(jobs, limit) {
  const results = new Array(jobs.length);
  let next = 0;
  const lane = async () => {
    while (next < jobs.length) {
      const index = next++;
      results[index] = await jobs[index]();
    }
  };
  await Promise.all(Array.from({ length: limit }, lane));
  return results;
}

function makeRepo(dir, env) {
  const git = (...args) =>
    childProcess.execFileSync(
      "git",
      [
        "-c",
        "user.name=test",
        "-c",
        "user.email=",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "init.defaultBranch=main",
        ...args,
      ],
      { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" }
    );
  fs.mkdirSync(dir, { recursive: true });
  git("init", "-q");
  fs.writeFileSync(path.join(dir, "a.txt"), "one\n");
  git("add", "a.txt");
  git("commit", "-q", "-m", "one");
  git("branch", "up");
  fs.writeFileSync(path.join(dir, "a.txt"), "one\ntwo\n");
  git("commit", "-q", "-am", "two");
  // main tracks the local branch "up", so the runtime counts ahead/behind
  // with rev-list; a changed and an untracked file give status and diff work.
  git("config", "branch.main.remote", ".");
  git("config", "branch.main.merge", "refs/heads/up");
  fs.writeFileSync(path.join(dir, "a.txt"), "one\ntwo\nthree\n");
  fs.writeFileSync(path.join(dir, "b.txt"), "new\n");
}

function hasGit() {
  try {
    childProcess.execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

// The subcommand is the first word that is neither an option nor the value
// of a -c.
function gitSubcommand(args) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-c") {
      i++;
    } else if (!args[i].startsWith("-")) {
      return args[i];
    }
  }
  return "";
}

function isGit(file) {
  return /^git(\.exe)?$/i.test(path.basename(file));
}

function badGitCall(args) {
  const local = args.some((arg, i) => arg === "-c" && args[i + 1] === "protocol.allow=never");
  const sub = gitSubcommand(args);
  if (!local) {
    return `git ${args.join(" ")}: no -c protocol.allow=never`;
  }
  return GIT_SUBCOMMANDS.has(sub) ? "" : `git ${args.join(" ")}: subcommand "${sub}" not allowed`;
}

async function testGuardedRenders() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-network-"));
  try {
    const home = path.join(root, "home");
    const repo = path.join(root, "repo");
    const events = path.join(root, "events");
    fs.mkdirSync(home, { recursive: true });
    fs.mkdirSync(events, { recursive: true });
    const install = stageInstall(path.join(root, "install"));
    const bundle = path.join(install, "statusline.js");
    const env = {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      AGY_POWERLINE_HOME: install,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: path.join(home, "no-global-config"),
      GIT_TERMINAL_PROMPT: "0",
      AGY_POWERLINE_DISABLE: "",
      NO_COLOR: "",
    };
    const withGit = hasGit();
    if (withGit) {
      makeRepo(repo, env);
    }
    const usageDb = Boolean(loadSqlite()?.DatabaseSync);
    if (usageDb) {
      const convDir = path.join(home, ".gemini", "antigravity-cli", "conversations");
      fs.mkdirSync(convDir, { recursive: true });
      makeUsageDb(path.join(convDir, "conv-1.db"), Date.now());
    }

    // The guard itself must see a caught attempt and run in a worker.
    const probe = path.join(root, "probe.js");
    fs.writeFileSync(
      probe,
      [
        'try { require("node:https"); } catch {}',
        'try { fetch("http://127.0.0.1:9"); } catch {}',
        'const { Worker } = require("worker_threads");',
        'new Worker("1", { eval: true });',
      ].join("\n")
    );
    const probed = await guardedRun(probe, [], "", env, path.join(events, "probe.jsonl"));
    const seen = probed.events.filter((e) => e.type === "network").map((e) => e.what);
    record(
      "the guard records a caught require('node:https') and fetch(), and runs in workers",
      seen.includes('require("node:https")') &&
        seen.includes("fetch") &&
        probed.events.some((e) => e.type === "preload" && e.main === false),
      JSON.stringify(probed.events)
    );

    // Every fixture with every preset and layout, in the sandbox repo so the
    // git widgets run git.
    const payloads = fs
      .readdirSync(FIXTURES)
      .filter((name) => name.endsWith(".json"))
      .map((name) => {
        const data = JSON.parse(fs.readFileSync(path.join(FIXTURES, name), "utf8"));
        data.cwd = repo;
        data.workspace = { ...data.workspace, current_dir: repo, project_dir: repo };
        return { name, input: JSON.stringify(data) };
      });
    const jobs = [];
    let n = 0;
    for (const { name, input } of payloads) {
      for (const preset of Object.keys(PRESETS)) {
        for (const layout of LAYOUT_ORDER) {
          const out = path.join(events, `${n++}.jsonl`);
          const label = `${name} --preset ${preset} --layout ${layout}`;
          jobs.push(async () => ({
            label,
            ...(await guardedRun(
              bundle,
              ["--preset", preset, "--layout", layout],
              input,
              env,
              out
            )),
          }));
        }
      }
    }

    // Every widget but exec, the usage widgets over the sandbox database.
    const everyWidget = path.join(root, "every-widget");
    fs.mkdirSync(everyWidget);
    fs.copyFileSync(bundle, path.join(everyWidget, "statusline.js"));
    fs.writeFileSync(
      path.join(everyWidget, "statusline.config.json"),
      JSON.stringify({
        layout: "lines",
        widgets: [...VALID_WIDGET_IDS]
          .filter((id) => id !== "exec")
          .map((id) => (id === "git" || id === "gitSha" ? { id, link: true } : { id })),
      })
    );
    const latest = payloads.find((p) => p.name === "antigravity-1.5.28.json") || payloads[0];
    jobs.push(async () => ({
      label: "every widget but exec",
      ...(await guardedRun(
        path.join(everyWidget, "statusline.js"),
        [],
        latest.input,
        { ...env, AGY_POWERLINE_HOME: everyWidget },
        path.join(events, "every-widget.jsonl")
      )),
    }));

    const limit = Math.max(2, Math.min(8, os.availableParallelism?.() ?? os.cpus().length));
    const results = await runAll(jobs, limit);
    const failed = results.filter((r) => r.code !== 0 || !r.stdout.trim());
    const network = results.flatMap((r) =>
      r.events.filter((e) => e.type === "network").map((e) => `${r.label}: ${e.what}`)
    );
    const spawns = results.flatMap((r) =>
      r.events.filter((e) => e.type === "spawn").map((e) => ({ ...e, label: r.label }))
    );
    const notGit = spawns.filter((e) => !isGit(e.file));
    const badGit = spawns
      .filter((e) => isGit(e.file))
      .map((e) => badGitCall(e.args) && `${e.label}: ${badGitCall(e.args)}`)
      .filter(Boolean);
    const subcommands = new Set(
      spawns.filter((e) => isGit(e.file)).map((e) => gitSubcommand(e.args))
    );

    record(
      `${results.length} renders (every fixture, preset and layout, and every widget but exec) load no network module and touch no network global`,
      results.length === payloads.length * Object.keys(PRESETS).length * LAYOUT_ORDER.length + 1 &&
        failed.length === 0 &&
        network.length === 0 &&
        results.every((r) => r.events.some((e) => e.type === "preload")),
      network.slice(0, 10).join("\n") ||
        failed
          .slice(0, 3)
          .map((r) => `${r.label}: exit ${r.code} ${r.stderr.slice(0, 300)}`)
          .join("\n")
    );
    record(
      "those renders start no process but git",
      notGit.length === 0,
      notGit
        .slice(0, 5)
        .map((e) => `${e.label}: ${e.file}`)
        .join("\n")
    );
    if (withGit) {
      record(
        "every git call has -c protocol.allow=never and an allowlisted subcommand (status, diff, rev-list all seen)",
        badGit.length === 0 && [...GIT_SUBCOMMANDS].every((sub) => subcommands.has(sub)),
        badGit.slice(0, 5).join("\n") || `seen: ${[...subcommands].join(", ")}`
      );
    } else {
      record("git call checks skipped: git not found", true);
    }
    if (!usageDb) {
      record("usage database renders skipped: needs node:sqlite", true);
    }

    // The exec widget's command runs in a worker; the guard must run there too.
    const execDir = path.join(root, "exec");
    fs.mkdirSync(execDir);
    fs.copyFileSync(bundle, path.join(execDir, "statusline.js"));
    fs.writeFileSync(
      path.join(execDir, "statusline.config.json"),
      JSON.stringify({
        layout: "lines",
        widgets: [{ id: "model" }, { id: "exec", cmd: "echo exec-ok", timeout: 5000 }],
      })
    );
    const exec = await guardedRun(
      path.join(execDir, "statusline.js"),
      [],
      latest.input,
      { ...env, AGY_POWERLINE_HOME: execDir },
      path.join(events, "exec.jsonl")
    );
    record(
      "with an exec widget, the guard runs in the worker that starts the command, and sees no network use",
      /exec-ok/.test(exec.stdout) &&
        exec.events.some((e) => e.type === "preload" && e.main === false) &&
        exec.events.some((e) => e.type === "spawn" && e.main === false) &&
        !exec.events.some((e) => e.type === "network"),
      JSON.stringify(exec.events) + exec.stderr
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

async function run() {
  testStaticAllowlist();
  await testGuardedRenders();
}

module.exports = { run };
