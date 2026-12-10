// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { record } = require("../helpers");
const {
  isWsl,
  isWindowsNodeOnWsl,
  windowsNodeOnWslMessage,
  writeWindowsLauncher,
  windowsLauncherBody,
  unixLauncherBody,
  launcherNode,
  readSettingsForUpdate,
} = require("../../src/lib/paths");
const { homePath } = require("../../src/lib/formatters");

function withHome(platform, homedir, run) {
  const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform");
  const prevHomedir = os.homedir;
  Object.defineProperty(process, "platform", { ...platformDescriptor, value: platform });
  os.homedir = () => homedir;
  try {
    return run();
  } finally {
    Object.defineProperty(process, "platform", platformDescriptor);
    os.homedir = prevHomedir;
  }
}

function withTempDir(name, run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `agy-paths-${name}-`));
  try {
    run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function withProcVersion(value, run) {
  const readFileSync = fs.readFileSync;
  fs.readFileSync = function (file, ...args) {
    if (file === "/proc/version") {
      if (value instanceof Error) {
        throw value;
      }
      return value;
    }
    return readFileSync.call(this, file, ...args);
  };
  try {
    return run();
  } finally {
    fs.readFileSync = readFileSync;
  }
}

async function run() {
  const wslByEnv = isWsl({ env: { WSL_DISTRO_NAME: "Ubuntu" }, platform: "win32" });
  const notLinux = isWsl({ env: {}, platform: "darwin", procVersion: "Microsoft WSL" });
  const wslByMicrosoft = isWsl({ env: {}, platform: "linux", procVersion: "Microsoft" });
  const wslByName = isWsl({ env: {}, platform: "linux", procVersion: "WSL2" });
  const plainLinux = isWsl({ env: {}, platform: "linux", procVersion: "Linux" });
  const fallbackMicrosoft = withProcVersion("Linux Microsoft", () =>
    isWsl({ env: {}, platform: "linux" })
  );
  const unreadableProcVersion = withProcVersion(new Error("permission denied"), () =>
    isWsl({ env: {}, platform: "linux" })
  );
  record(
    "isWsl detects its environment flag and Microsoft/WSL proc versions only on Linux",
    wslByEnv &&
      !notLinux &&
      wslByMicrosoft &&
      wslByName &&
      !plainLinux &&
      fallbackMicrosoft &&
      !unreadableProcVersion,
    JSON.stringify({
      wslByEnv,
      notLinux,
      wslByMicrosoft,
      wslByName,
      plainLinux,
      fallbackMicrosoft,
      unreadableProcVersion,
    })
  );

  const onWslWindowsNode = isWindowsNodeOnWsl({
    env: { WSL_DISTRO_NAME: "Ubuntu" },
    platform: "linux",
    execPath: "/mnt/c/Program Files/node.exe",
  });
  const onWslLinuxNode = isWindowsNodeOnWsl({
    env: { WSL_DISTRO_NAME: "Ubuntu" },
    platform: "linux",
    execPath: "/usr/bin/node",
  });
  const outsideWsl = isWindowsNodeOnWsl({
    env: {},
    platform: "linux",
    procVersion: "Linux",
    execPath: "/mnt/c/node.exe",
  });
  record(
    "isWindowsNodeOnWsl recognizes Windows executables under /mnt only in WSL",
    onWslWindowsNode && !onWslLinuxNode && !outsideWsl,
    JSON.stringify({ onWslWindowsNode, onWslLinuxNode, outsideWsl })
  );

  const message = windowsNodeOnWslMessage("/mnt/c/Program Files/node.exe");
  record(
    "windowsNodeOnWslMessage names the executable and Linux Node remedy",
    message.includes("/mnt/c/Program Files/node.exe") &&
      message.includes("Install Node.js 20 or newer inside WSL") &&
      message.includes("agy-powerline init --yes")
  );

  withTempDir("launcher", (root) => {
    const nodePath = "C:\\Program Files\\nodejs\\node.exe";
    const launcher = path.join(root, "statusline.cmd");
    writeWindowsLauncher(root, nodePath);
    const before = fs.readFileSync(launcher, "utf8");
    const writeFileSync = fs.writeFileSync;
    let writes = 0;
    fs.writeFileSync = function (...args) {
      if (args[0] === launcher) {
        writes += 1;
      }
      return writeFileSync.apply(this, args);
    };
    try {
      writeWindowsLauncher(root, nodePath);
    } finally {
      fs.writeFileSync = writeFileSync;
    }

    record(
      "writeWindowsLauncher leaves an identical launcher untouched",
      writes === 0 && fs.readFileSync(launcher, "utf8") === before,
      `writes: ${writes}`
    );
    record(
      "Windows launcher forwards statusline arguments",
      before.includes('"%~dp0statusline.js" %*')
    );
  });

  const winBody = windowsLauncherBody('C:\\Node "x" 100%\\node.exe');
  record(
    "Windows launcher saves the Node path with quotes dropped and % doubled",
    winBody.includes('set "AGY_POWERLINE_NODE=C:\\Node x 100%%\\node.exe"') &&
      winBody.includes('if /i "%%~fD"=="%%~D"') &&
      winBody.includes("exit /b 0") &&
      winBody.split("\r\n").every((row) => !row.includes("\n")),
    winBody
  );

  const shBody = unixLauncherBody("/home/you/it's $here", "/opt/node $v/bin/node", {
    env: {},
    platform: "linux",
    procVersion: "Linux",
  });
  const wslBody = unixLauncherBody("/home/you/.agy-powerline", "/usr/bin/node", {
    env: { WSL_DISTRO_NAME: "Ubuntu" },
    platform: "linux",
  });
  record(
    "statusline.sh quotes the saved Node and script, and execs Node with every argument",
    shBody.startsWith("#!/bin/sh\n") &&
      shBody.includes("node='/opt/node $v/bin/node'\n") &&
      shBody.includes(`exec "$node" '/home/you/it'\\''s $here/statusline.js' "$@"\n`) &&
      !shBody.includes("\r"),
    shBody
  );
  record(
    "statusline.sh skips relative PATH entries, and Windows folders only under WSL",
    shBody.includes("*) continue ;;") &&
      !shBody.includes("/mnt/") &&
      wslBody.includes("/mnt/[a-zA-Z]/*) continue ;;")
  );

  withTempDir("launcher-node", (root) => {
    const saved = path.join(root, "saved", "node");
    const binDir = path.join(root, "bin");
    const relDir = "rel";
    fs.mkdirSync(path.dirname(saved));
    fs.mkdirSync(binDir);
    for (const file of [saved, path.join(binDir, "node"), path.join(binDir, "node.exe")]) {
      fs.writeFileSync(file, "", { mode: 0o755 });
    }
    const gone = path.join(root, "gone", "node");
    const env = { PATH: [relDir, "", binDir].join(path.delimiter) };
    const options = { env, platform: process.platform, procVersion: "Linux" };
    const name = process.platform === "win32" ? "node.exe" : "node";
    const fromSaved = launcherNode(saved, options);
    const fromPath = launcherNode(gone, options);
    const none = launcherNode(gone, { ...options, env: { PATH: relDir } });
    record(
      "launcherNode finds the saved Node, else the first node in an absolute PATH folder",
      fromSaved?.path === saved &&
        fromSaved.fromPath === false &&
        fromPath?.path === path.join(binDir, name) &&
        fromPath.fromPath === true &&
        none === null,
      JSON.stringify({ fromSaved, fromPath, none })
    );
    const wsl = launcherNode(gone, {
      env: { PATH: "/mnt/c/Program Files/nodejs", WSL_DISTRO_NAME: "Ubuntu" },
      platform: "linux",
    });
    record("launcherNode never picks a Windows folder's Node under WSL", wsl === null);
  });

  withTempDir("settings", (root) => {
    const settings = path.join(root, "settings.json");
    fs.writeFileSync(settings, "", "utf8");
    const empty = readSettingsForUpdate(settings);
    record(
      "readSettingsForUpdate treats an empty settings file as an empty object",
      empty.exists &&
        empty.settings &&
        Object.keys(empty.settings).length === 0 &&
        empty.error === undefined,
      JSON.stringify(empty)
    );

    for (const [name, text] of [
      ["array", "[]"],
      ["number", "42"],
    ]) {
      fs.writeFileSync(settings, text, "utf8");
      const result = readSettingsForUpdate(settings);
      record(
        `readSettingsForUpdate rejects a top-level JSON ${name}`,
        result.exists &&
          result.error === "top-level value is not a JSON object" &&
          result.settings === undefined,
        JSON.stringify(result)
      );
    }
  });

  withHome("linux", "/home/al", () => {
    record(
      "homePath shortens POSIX home and subpaths without matching sibling home prefixes",
      homePath("/home/al") === "~" &&
        homePath("/home/al/repo") === "~/repo" &&
        homePath("/home/alex/repo") === "/home/alex/repo"
    );
  });

  withHome("win32", "C:\\Users\\al", () => {
    record(
      "homePath shortens Windows home and subpaths without matching sibling home prefixes",
      homePath("C:\\Users\\al") === "~" &&
        homePath("c:\\users\\al\\repo") === "~\\repo" &&
        homePath("C:\\Users\\alex\\repo") === "C:\\Users\\alex\\repo"
    );
  });

  withHome("linux", "/", () => {
    record(
      "homePath handles root HOME=/ without turning /app into ~app",
      homePath("/") === "~" && homePath("/app") === "/app"
    );
  });
}

module.exports = { run };
