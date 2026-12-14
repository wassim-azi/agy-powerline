// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Live account quotas for `agy-powerline usage`, from the user's own
// `agy usage --json` (agy 1.5.22+). agy-powerline opens no connection itself:
// agy asks Google's servers with the user's sign-in. Only `npx agy-powerline
// usage` runs this module (the programmatic API loads it transitively via
// `src/cli/usage.js` for shared helpers, but never runs it); the statusline
// runtime never loads it (it isn't in RUNTIME_FILES), so the bar never starts agy.

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { stripControl, sanitizeDeep } = require("../lib/formatters");

// agy asks Google's servers, about 2.5 s measured; past this the dashboard
// prints without quotas rather than keep the user waiting.
const AGY_TIMEOUT_MS = 5000;
// `agy usage --json` prints about 3 KB; this only bounds a broken reply.
const AGY_MAX_BUFFER = 1024 * 1024;
// agy sends four buckets today; more than this is not a quota list.
const MAX_BUCKETS = 16;
const MAX_ID_LENGTH = 40;
// No quota window lasts a year: a reset further out is a broken value.
const MAX_RESET_MS = 366 * 86400 * 1000;
const WINDOWS = new Set(["weekly", "5h"]);
const DEFAULT_PATHEXT = ".COM;.EXE;.BAT;.CMD";

// Why there are no quotas, for the card's one line and `--json`.
const QUOTA_ERRORS = ["not_installed", "too_old", "timeout", "failed"];

function isFile(file, fsImpl) {
  try {
    return fsImpl.statSync(file).isFile();
  } catch {
    return false;
  }
}

function isExecutable(file, fsImpl) {
  try {
    fsImpl.accessSync(file, fs.constants.X_OK);
    return isFile(file, fsImpl);
  } catch {
    return false;
  }
}

function pathDirs(env, platform) {
  const raw = env?.PATH ?? env?.Path ?? env?.path ?? "";
  return String(raw)
    .split(platform === "win32" ? ";" : ":")
    .map((dir) => dir.trim().replace(/^"(.*)"$/, "$1"))
    .filter((dir) => dir && (platform === "win32" ? path.win32 : path.posix).isAbsolute(dir));
}

// The JS file an npm `.cmd` shim starts with node, or "". npm writes
// `"%dp0%\node_modules\<pkg>\bin\agy.js" %*` (older npm: `"%~dp0\..."`).
function shimEntry(cmdFile, fsImpl) {
  let text;
  try {
    text = fsImpl.readFileSync(cmdFile, "utf8");
  } catch {
    return "";
  }
  const match = /"%(?:~dp0|dp0%)\\([^"%\r\n]+\.[cm]?js)"/i.exec(text);
  if (!match) {
    return "";
  }
  const entry = path.win32.join(path.win32.dirname(cmdFile), match[1]);
  return isFile(entry, fsImpl) ? entry : "";
}

// How to start agy without a shell: { file, args }, or null when it isn't on
// PATH or can only be started through one (a `.bat`, or a `.cmd` that isn't
// an npm shim). Like a shell, the first match on PATH wins, so a `.cmd` we
// can't run is never passed over for some other `agy` further down PATH.
function resolveAgy({
  env = process.env,
  platform = process.platform,
  fsImpl = fs,
  execPath,
} = {}) {
  const node = execPath || process.execPath;
  const dirs = pathDirs(env, platform);
  if (platform !== "win32") {
    for (const dir of dirs) {
      const file = path.posix.join(dir, "agy");
      if (isExecutable(file, fsImpl)) {
        return { file, args: [] };
      }
    }
    return null;
  }
  const exts = String(env?.PATHEXT || DEFAULT_PATHEXT)
    .split(";")
    .map((ext) => ext.trim().toLowerCase())
    .filter((ext) => /^\.[a-z0-9]+$/.test(ext));
  for (const dir of dirs) {
    for (const ext of exts) {
      const file = path.win32.join(dir, `agy${ext}`);
      if (!isFile(file, fsImpl)) {
        continue;
      }
      if (ext === ".exe" || ext === ".com") {
        return { file, args: [] };
      }
      if (ext === ".cmd") {
        const entry = shimEntry(file, fsImpl);
        return entry ? { file: node, args: [entry] } : null;
      }
      // .bat, .ps1, .js...: Node can only start them through a shell.
      return null;
    }
  }
  return null;
}

// An old agy answers `agy usage` with its usage text or an unknown-command
// error; these are the words such answers use.
function looksTooOld(text) {
  return /unknown (sub)?command|unrecognized (sub)?command|no such (sub)?command|invalid choice|unknown flag|unknown option|flag provided but not defined/i.test(
    String(text || "")
  );
}

function classifyFailure(err) {
  if (err?.code === "ENOENT") {
    return "not_installed";
  }
  if (err?.code === "ETIMEDOUT" || (err?.signal && err.status === null)) {
    return "timeout";
  }
  const output = `${err?.stderr || ""}\n${err?.stdout || ""}`;
  return looksTooOld(output) ? "too_old" : "failed";
}

function finiteFraction(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return Math.min(1, Math.max(0, value));
}

// Short group of a bucket: its id prefix, as the bar groups them; else the
// group's own name (agy's free text never reaches the screen).
function bucketGroup(id, groupName) {
  if (id.startsWith("gemini-")) {
    return "gemini";
  }
  if (id.startsWith("3p-")) {
    return "3p";
  }
  return /gemini/i.test(groupName)
    ? "gemini"
    : /claude|gpt|third/i.test(groupName)
      ? "3p"
      : "other";
}

function bucketWindow(raw, id) {
  if (WINDOWS.has(raw)) {
    return raw;
  }
  if (/-weekly$|-7d$/.test(id)) {
    return "weekly";
  }
  return /-5h$/.test(id) ? "5h" : null;
}

// `agy usage --json` to `{ "<id>": bucket }`, the shape the statusline
// payload's `quota` has, so readQuota() and resolveCycleWindow() read it
// unchanged. The top-level `usage` block is the command's own (zero) cost and
// is ignored. null when the reply isn't a quota list.
function parseAgyUsage(text, nowMs) {
  let data;
  try {
    data = JSON.parse(String(text || ""));
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || data.status !== "SUCCESS") {
    return null;
  }
  const groups = data.command?.data?.groups;
  if (!Array.isArray(groups)) {
    return null;
  }
  const buckets = {};
  let count = 0;
  for (const group of groups) {
    if (!group || typeof group !== "object" || !Array.isArray(group.buckets)) {
      continue;
    }
    const groupName = typeof group.name === "string" ? stripControl(group.name) : "";
    for (const raw of group.buckets) {
      if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || count >= MAX_BUCKETS) {
        continue;
      }
      const id = stripControl(raw.id).trim().slice(0, MAX_ID_LENGTH);
      if (!id || Object.hasOwn(buckets, id) || id === "__proto__") {
        continue;
      }
      const disabled = raw.disabled === true;
      const fraction = finiteFraction(raw.remaining_fraction);
      if (fraction === null && !disabled) {
        continue;
      }
      const resetMs = typeof raw.reset_time === "string" ? Date.parse(raw.reset_time) : NaN;
      const resetValid =
        !disabled && Number.isFinite(resetMs) && resetMs > nowMs && resetMs - nowMs <= MAX_RESET_MS;
      const window = bucketWindow(typeof raw.window === "string" ? raw.window : "", id);
      buckets[id] = {
        group: bucketGroup(id, groupName),
        ...(window ? { window } : {}),
        remaining_fraction: fraction ?? 1,
        ...(resetValid
          ? {
              reset_time: new Date(resetMs).toISOString(),
              reset_in_seconds: Math.max(0, Math.floor((resetMs - nowMs) / 1000)),
            }
          : {}),
        ...(disabled ? { disabled: true } : {}),
      };
      count += 1;
    }
  }
  return sanitizeDeep(buckets);
}

// Asks the installed agy for the account's quotas. Never throws: the result
// is { ok: true, fetchedAt, buckets } or { ok: false, error } with one of
// QUOTA_ERRORS. Dependencies are injectable so tests never start a real agy.
function fetchAgyQuota({
  execFile = execFileSync,
  env = process.env,
  platform = process.platform,
  now = Date.now,
  fsImpl = fs,
  execPath = process.execPath,
  timeoutMs = AGY_TIMEOUT_MS,
} = {}) {
  try {
    const agy = resolveAgy({ env, platform, fsImpl, execPath });
    if (!agy) {
      return { ok: false, error: "not_installed" };
    }
    let stdout;
    try {
      stdout = execFile(agy.file, [...agy.args, "usage", "--json"], {
        env,
        encoding: "utf8",
        // stdin closed, so a signed-out agy can never wait for an answer.
        stdio: ["ignore", "pipe", "pipe"],
        timeout: timeoutMs,
        maxBuffer: AGY_MAX_BUFFER,
        windowsHide: true,
      });
    } catch (err) {
      return { ok: false, error: classifyFailure(err) };
    }
    const nowMs = now();
    const buckets = parseAgyUsage(stdout, nowMs);
    if (!buckets) {
      return { ok: false, error: looksTooOld(stdout) ? "too_old" : "failed" };
    }
    return { ok: true, fetchedAt: new Date(nowMs).toISOString(), buckets };
  } catch {
    return { ok: false, error: "failed" };
  }
}

module.exports = {
  AGY_TIMEOUT_MS,
  AGY_MAX_BUFFER,
  QUOTA_ERRORS,
  resolveAgy,
  shimEntry,
  parseAgyUsage,
  fetchAgyQuota,
};
