// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Preload (node --require) for syscalls.test.js: records each path the
// process passes to fs and each child process or worker it starts, and writes
// them as JSON to AGY_TRACE_OUT when it exits.
const fs = require("fs");
const childProcess = require("child_process");
const workerThreads = require("worker_threads");

const out = process.env.AGY_TRACE_OUT;
const writeFileSync = fs.writeFileSync;
const trace = { paths: [], spawns: 0, workers: 0 };

const FS_CALLS = [
  "readFileSync",
  "openSync",
  "statSync",
  "lstatSync",
  "existsSync",
  "readdirSync",
  "accessSync",
  "realpathSync",
  "writeFileSync",
  "appendFileSync",
  "mkdirSync",
  "renameSync",
  "readFile",
  "open",
  "stat",
  "lstat",
  "readdir",
  "writeFile",
  "appendFile",
];

for (const name of FS_CALLS) {
  const original = fs[name];
  if (typeof original === "function") {
    fs[name] = function (target, ...rest) {
      trace.paths.push(`${name} ${String(target)}`);
      return original.call(this, target, ...rest);
    };
  }
}

for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"]) {
  const original = childProcess[name];
  childProcess[name] = function (...args) {
    trace.spawns += 1;
    return original.apply(this, args);
  };
}

const Worker = workerThreads.Worker;
workerThreads.Worker = class extends Worker {
  constructor(...args) {
    trace.workers += 1;
    super(...args);
  }
};

process.on("exit", () => {
  if (out) {
    writeFileSync(out, JSON.stringify(trace));
  }
});
