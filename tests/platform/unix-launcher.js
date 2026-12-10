// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// statusline.sh checks shared by the macOS and Linux suites: the saved Node,
// the PATH fallback when it is gone, and what happens with no Node at all.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const { record, PAYLOAD, NODE, stageInstall, looksRendered, runCli } = require("../helpers");
const { statuslineCommand, writeUnixLauncher, quoteForSh } = require("../../src/lib/paths");

function launch(command, { PATH, cwd }) {
  const result = spawnSync("/bin/sh", ["-c", command], {
    input: PAYLOAD,
    encoding: "utf8",
    cwd,
    env: { ...process.env, PATH },
    timeout: 15000,
  });
  return { code: result.status, stdout: result.stdout || "", stderr: result.stderr || "" };
}

function detail(result) {
  return result.code !== 0 ? result.stderr.trim().slice(0, 240) : `exit ${result.code}`;
}

async function testUnixLauncher(os_) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-verify-launcher-"));
  try {
    // A Node reachable only through these folders, the way a version manager
    // puts it on PATH.
    const binDir = path.join(root, "bin $HOME 'q' x");
    fs.mkdirSync(binDir);
    fs.symlinkSync(NODE, path.join(binDir, "node"));
    const cwd = path.join(root, "project");
    fs.mkdirSync(path.join(cwd, "rel"), { recursive: true });
    fs.symlinkSync(NODE, path.join(cwd, "node"));
    fs.symlinkSync(NODE, path.join(cwd, "rel", "node"));
    const gone = path.join(root, "removed", "node");
    // A PATH with no Node on it: the launcher needs only shell builtins.
    const bare = path.join(root, "empty");
    fs.mkdirSync(bare);

    const saved = stageInstall(path.join(root, "saved"));
    writeUnixLauncher(saved, NODE);
    const savedRun = launch(statuslineCommand(saved), { PATH: bare, cwd });
    record(
      `${os_} statusline.sh runs the saved Node`,
      savedRun.code === 0 && looksRendered(savedRun.stdout),
      detail(savedRun)
    );

    const flags = launch(`${statuslineCommand(saved)} --layout pills --caps angled`, {
      PATH: bare,
      cwd,
    });
    record(
      `${os_} statusline.sh forwards render flags`,
      flags.code === 0 && looksRendered(flags.stdout) && flags.stdout !== savedRun.stdout,
      detail(flags)
    );

    // Spaces, quotes and $ in both the install folder and the PATH folder.
    const odd = stageInstall(path.join(root, "agy dir 'q' $HOME `x`"));
    writeUnixLauncher(odd, gone);
    const fallback = launch(statuslineCommand(odd), { PATH: `${bare}:${binDir}`, cwd });
    record(
      `${os_} statusline.sh falls back to node on PATH when the saved Node is gone`,
      fallback.code === 0 && looksRendered(fallback.stdout),
      detail(fallback)
    );

    const relative = launch(statuslineCommand(odd), { PATH: `rel:.::${bare}`, cwd });
    record(
      `${os_} statusline.sh never takes node from a relative PATH entry`,
      relative.code === 0 &&
        relative.stdout === "" &&
        /Node\.js not found/.test(relative.stderr) &&
        relative.stderr.trim().split("\n").length === 1,
      JSON.stringify({ code: relative.code, stdout: relative.stdout.slice(0, 80) })
    );

    // No Node anywhere, and stdin left open as agy may leave it.
    const started = Date.now();
    const open = await new Promise((resolve) => {
      const child = spawn("/bin/sh", ["-c", statuslineCommand(odd)], {
        cwd,
        env: { ...process.env, PATH: bare },
      });
      let stdout = "";
      child.stdout.on("data", (chunk) => (stdout += chunk));
      const timer = setTimeout(() => child.kill(), 5000);
      child.on("close", (code) => {
        clearTimeout(timer);
        resolve({ code, stdout });
      });
    });
    const ms = Date.now() - started;
    record(
      `${os_} statusline.sh with no Node exits 0 quickly with nothing on stdout`,
      open.code === 0 && open.stdout === "" && ms < 2000,
      `exit ${open.code} in ${ms}ms`
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

async function testUnixInit(os_) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "agy-verify-unix-init-"));
  const home = path.join(sandbox, "home");
  fs.mkdirSync(home, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.AGY_POWERLINE_HOME;
  const installDir = path.join(home, ".agy-powerline");
  const settingsPath = path.join(home, ".gemini", "antigravity-cli", "settings.json");
  const readCommand = () => {
    try {
      return JSON.parse(fs.readFileSync(settingsPath, "utf8")).statusLine?.command;
    } catch {
      return undefined;
    }
  };

  try {
    const res = runCli(["init", "--yes"], { cwd: sandbox, env });
    const launcher = path.join(installDir, "statusline.sh");
    const mode = fs.existsSync(launcher) ? fs.statSync(launcher).mode : 0;
    const command = readCommand();
    const ok =
      res.code === 0 &&
      !fs.existsSync(path.join(installDir, "statusline.cmd")) &&
      fs.existsSync(path.join(installDir, "statusline.js")) &&
      (mode & 0o111) !== 0 &&
      !fs.existsSync(path.join(installDir, "shared.js")) &&
      fs.existsSync(path.join(installDir, "install.json")) &&
      command === quoteForSh(launcher);
    record(`${os_} init writes an executable statusline.sh and points settings at it`, ok, command);

    const rendered = launch(command, { PATH: process.env.PATH, cwd: sandbox });
    record(
      `${os_} the command init saves renders the bar`,
      rendered.code === 0 && looksRendered(rendered.stdout),
      detail(rendered)
    );

    // The command installs wrote before statusline.sh, with a render flag.
    const previous = `${quoteForSh(NODE)} ${quoteForSh(path.join(installDir, "statusline.js"))}`;
    fs.writeFileSync(
      settingsPath,
      JSON.stringify({
        statusLine: { type: "command", command: `${previous} --theme light-paper` },
      }),
      "utf8"
    );
    const update = runCli(["init", "--yes"], { cwd: sandbox, env });
    record(
      `${os_} init replaces the previous command and keeps its render flags`,
      update.code === 0 && readCommand() === `${quoteForSh(launcher)} --theme light-paper`,
      readCommand()
    );

    const removed = runCli(["uninstall", "--yes", "--delete"], { cwd: sandbox, env });
    record(
      `${os_} uninstall --delete removes statusline.sh`,
      removed.code === 0 && !fs.existsSync(launcher) && readCommand() === undefined,
      `exit ${removed.code}`
    );
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
}

module.exports = { testUnixLauncher, testUnixInit };
