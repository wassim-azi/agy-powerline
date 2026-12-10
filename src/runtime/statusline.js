#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const path = require("path");
const { isMainThread, workerData } = require("worker_threads");
const { readConfigFile, renderStatusline, applyRenderOverrides } = require("./shared");
const { isTrustedInstallDir } = require("./paths");
const { isTruthyFlag } = require("./colors");
const {
  isLogEnabled,
  setLogDir,
  setLogContext,
  jsonErrorMessage,
  redact,
  logError,
  logWarning,
} = require("./log");

// A refresh slower than this is worth a line in the problem log.
const SLOW_RENDER_MS = 750;

// Antigravity can start the command and keep stdin open without writing to it
// (google-antigravity/antigravity-cli#698). A blocking read would wait until
// Antigravity kills the script, and a few kills in a row turn the custom
// statusline off, so the read gives up after this long.
const STDIN_TIMEOUT_MS = 1000;

// How long a crash waits for its error line to be written before exiting.
const CRASH_EXIT_MS = 500;

const RENDER_OPTIONS = {
  preset: { type: "string" },
  layout: { type: "string" },
  theme: { type: "string" },
  caps: { type: "string" },
  gradient: { type: "string" },
  language: { type: "string" },
};

let config;
let configError;

function startRuntime() {
  // AGY_POWERLINE_DISABLE=1 agy: no bar for the sessions started that way.
  // Nothing is read or written (no config, payload, git, cache or log), and
  // stdin, which agy can keep open, is let go of so the exit is immediate.
  if (isTruthyFlag(process.env.AGY_POWERLINE_DISABLE)) {
    process.stdin.destroy();
    process.exit(0);
  }

  // The config decides whether problems are logged, so it is read first. A
  // broken config can't say, so logging stays on (AGY_POWERLINE_LOG=0 still
  // turns it off).
  ({ config, error: configError } = readConfigFile());
  setLogDir(__dirname, isLogEnabled(configError ? null : config));

  // Antigravity can close the pipe before the statusline finishes writing. That
  // is a normal shutdown, so don't treat EPIPE as a runtime crash.
  process.stdout.on("error", (err) => {
    if (err?.code === "EPIPE") {
      process.exit(0);
    }

    logError("RUNTIME_CRASH", err);
    process.stderr.write(`[agy-powerline] ${redact(err?.message || err)}\n`);
    process.exit(0);
  });

  // A crash must not leave a stack trace in Antigravity's status bar.
  let crashed = false;
  process.on("uncaughtException", (err) => {
    logError("RUNTIME_CRASH", err);
    if (crashed) return;
    crashed = true;
    // A write to a pipe can still be queued when it returns, and process.exit()
    // drops it, so exit once both lines are out. The timer covers a reader that
    // never drains the pipe.
    setTimeout(() => process.exit(0), CRASH_EXIT_MS);
    // The message can quote payload text; redact also strips escape sequences.
    process.stderr.write(`[agy-powerline] ${redact(err?.message || err)}\n`, () => {
      process.stdout.write("\x1b[31m[agy-powerline: error, see agy-powerline.log]\x1b[0m\n", () =>
        process.exit(0)
      );
    });
  });

  readStdin(STDIN_TIMEOUT_MS).then(({ text, parsed, complete }) => {
    render(text.replace(/^\uFEFF/, "").trim(), complete, parsed);
  });
}

// Resolves with what stdin sent, an already-parsed object when available, and
// whether stdin finished before the deadline.
function readStdin(timeoutMs) {
  return new Promise((resolve) => {
    const chunks = [];
    let done = false;
    const rawText = () =>
      (chunks.length === 1 ? chunks[0] : Buffer.concat(chunks)).toString("utf8");
    const finish = (complete, parsed) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      // An open stdin would keep the process alive after the bar is printed.
      process.stdin.destroy();
      resolve({ text: chunks.length ? rawText() : "", parsed, complete });
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    process.stdin.on("data", (chunk) => {
      chunks.push(chunk);
      const trimmed = rawText()
        .replace(/^\uFEFF/, "")
        .trim();
      if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
        try {
          const parsed = JSON.parse(trimmed);
          finish(true, parsed);
        } catch {
          // Wait for remaining chunks or the deadline.
        }
      }
    });
    process.stdin.on("end", () => finish(true));
    process.stdin.on("error", () => finish(true));
  });
}

if (!isMainThread && workerData?.__agyExecWorker) {
  require("./exec").runExecWorker(workerData);
} else {
  startRuntime();
}

function render(input, complete, parsedData) {
  if (!input) {
    if (!complete) {
      logWarning("STDIN_TIMEOUT", { ms: STDIN_TIMEOUT_MS });
    }
    process.exit(0);
  }

  // Debug dumps keep only the fields the bar renders, never personal ones.
  if (process.env.AGY_POWERLINE_DUMP_PAYLOAD || process.env.AGY_POWERLINE_DEBUG) {
    const { dumpTarget, writePayloadDump } = require("./payload-dump");
    const dumpPath =
      dumpTarget(process.env.AGY_POWERLINE_DUMP_PAYLOAD, __dirname) ||
      (process.env.AGY_POWERLINE_DEBUG ? path.join(__dirname, "last-payload.json") : null);
    if (dumpPath) {
      writePayloadDump(dumpPath, input);
    }
  }

  let data = parsedData;

  if (data === undefined) {
    try {
      data = JSON.parse(input);
    } catch (err) {
      // Stdin was cut off by the deadline: nothing worth showing.
      if (!complete) {
        logWarning("STDIN_TIMEOUT", { ms: STDIN_TIMEOUT_MS });
        process.exit(0);
      }
      logWarning("PAYLOAD_INVALID_JSON", { message: jsonErrorMessage(err.message) });
      // Node's message quotes the bad input; only say where it broke.
      process.stderr.write(`[agy-powerline] ${jsonErrorMessage(err.message)} on stdin\n`);
      process.stdout.write("\x1b[31m[agy-powerline: invalid JSON]\x1b[0m\n");
      // Return rather than exit: stdin is closed and no timer is left, so Node
      // exits once both lines are written, and process.exit() could cut them off.
      return;
    }
  }

  // The one payload value the log keeps: Antigravity's version number.
  if (typeof data?.version === "string" && /^\d[\w.+-]{0,30}$/.test(data.version)) {
    setLogContext({ antigravity: data.version });
  }

  // The config lives next to this script. A copy anywhere other than the
  // global install or AGY_POWERLINE_HOME (e.g. committed inside a repo) may be
  // edited by someone else, so its exec widgets stay off.
  const exec = isTrustedInstallDir(__dirname) ? "run" : "blocked";

  if (configError) {
    logWarning("CONFIG_INVALID", {
      message: /JSON/.test(configError) ? jsonErrorMessage(configError) : redact(configError),
    });
    process.stderr.write(`[agy-powerline] invalid statusline.config.json: ${configError}\n`);
  }

  const started = Date.now();
  const parsed = parseRenderOptions(process.argv.slice(2));
  const applied = applyRenderOverrides(config, parsed.values);
  const invalid = [...new Set([...parsed.invalid, ...applied.invalid])];

  if (invalid.length) {
    const labels = invalid.map((name) => (name === "unknown" ? "unknown option" : `--${name}`));
    logWarning("BAD_RUNTIME_FLAG", { options: invalid });
    process.stderr.write(
      `[agy-powerline] ignored invalid render override(s): ${labels.join(", ")}\n`
    );
  }

  const output = renderStatusline(data, applied.config, { exec, configError, usage: "read" });
  const elapsed = Date.now() - started;

  if (elapsed > SLOW_RENDER_MS) {
    logWarning("SLOW_RENDER", { ms: elapsed, widgets: config.widgets.map((widget) => widget.id) });
  }

  process.stdout.write(output);
}

function parseRenderOptions(args) {
  if (!args.length) {
    return { values: {}, invalid: [] };
  }
  try {
    const { parseArgs } = require("util");
    const parsed = parseArgs({
      args,
      options: RENDER_OPTIONS,
      strict: false,
      allowPositionals: true,
      tokens: true,
    });
    const known = new Set(Object.keys(RENDER_OPTIONS));
    const unknown = parsed.tokens.some(
      (token) => token.kind === "option" && !known.has(token.name)
    );
    return { values: parsed.values, invalid: unknown ? ["unknown"] : [] };
  } catch {
    return { values: {}, invalid: ["unknown"] };
  }
}
