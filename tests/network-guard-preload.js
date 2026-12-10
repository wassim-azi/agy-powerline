// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Preload (node --require) for runtime-network.test.js. Before the runtime
// starts, it makes every network module throw when loaded and every network
// global throw when used, and records each child process. Each event is
// appended to AGY_NET_OUT as one JSON line at once, so an attempt the runtime
// catches and hides still reaches the test. Workers inherit the parent's
// execArgv, so this file runs in the exec widget's worker too; it says so
// with a "preload" event.
const fs = require("fs");
const Module = require("module");
const childProcess = require("child_process");
const { isMainThread } = require("worker_threads");

const out = process.env.AGY_NET_OUT;
const appendFileSync = fs.appendFileSync;

function note(event) {
  if (out) {
    appendFileSync(out, `${JSON.stringify({ ...event, main: isMainThread })}\n`);
  }
}

note({ type: "preload" });

const BLOCKED_MODULES = new Set([
  "net",
  "http",
  "https",
  "http2",
  "dns",
  "dns/promises",
  "tls",
  "dgram",
  "inspector",
  "inspector/promises",
  "undici",
]);

const load = Module._load;
Module._load = function (request, ...rest) {
  const name = String(request).replace(/^node:/, "");
  if (BLOCKED_MODULES.has(name)) {
    note({ type: "network", what: `require(${JSON.stringify(String(request))})` });
    throw new Error(`network module blocked in this test: ${request}`);
  }
  return load.call(this, request, ...rest);
};

for (const name of ["fetch", "WebSocket", "EventSource", "XMLHttpRequest"]) {
  const blocked = function () {
    note({ type: "network", what: name });
    throw new Error(`network global blocked in this test: ${name}`);
  };
  Object.defineProperty(globalThis, name, {
    configurable: true,
    enumerable: false,
    get() {
      note({ type: "network", what: name });
      return blocked;
    },
  });
}

for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"]) {
  const original = childProcess[name];
  childProcess[name] = function (file, args, ...rest) {
    note({
      type: "spawn",
      call: name,
      file: String(file),
      args: Array.isArray(args) ? args.map(String) : [],
    });
    return original.call(this, file, args, ...rest);
  };
}
