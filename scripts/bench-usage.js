// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Fresh-process benchmark for usage cache performance on a synthetic heavy user.
// Never touches the user's real ~/.gemini or ~/.agy-powerline directories.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { performance } = require("perf_hooks");
const { makeHeavyUsageDataset } = require("../tests/shared/usage.test");

const NOW = Date.parse("2026-10-18T12:00:00.000Z");
const WIDGETS = [
  { id: "tokensToday" },
  { id: "tokensWeek" },
  { id: "tokensMonth" },
  { id: "costToday" },
  { id: "costWeek" },
  { id: "costMonth" },
];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function runFresh(repoRoot, env, script) {
  const t0 = performance.now();
  const res = spawnSync(process.execPath, ["-e", script], {
    cwd: repoRoot,
    env,
    encoding: "utf8",
    windowsHide: true,
  });
  const elapsed = performance.now() - t0;
  if (res.status !== 0) {
    throw new Error(`child exited ${res.status}: ${res.stderr || res.stdout}`);
  }
  return { elapsed, stdout: res.stdout.trim() };
}

function benchRepo(repoRoot, label, runs = 7, warmups = 2) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-heavy-bench-"));
  const home = path.join(root, "home");
  const convDir = path.join(home, ".gemini", "antigravity-cli", "conversations");
  const install = path.join(root, "install");
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(install, { recursive: true });
  fs.writeFileSync(path.join(install, "statusline.config.json"), "{}");

  try {
    const info = makeHeavyUsageDataset(convDir, NOW);
    const env = {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      AGY_POWERLINE_HOME: install,
    };

    const resolveScript = `
      Date.now = () => ${NOW};
      const { defaultConfig, setConfigDir } = require(${JSON.stringify(path.join(repoRoot, "src/lib/config"))});
      const { resolveUsage } = require(${JSON.stringify(path.join(repoRoot, "src/lib/usage"))});
      setConfigDir(${JSON.stringify(install)});
      const cfg = { ...defaultConfig(), clock: { timeZone: "UTC" }, widgets: ${JSON.stringify(WIDGETS)} };
      const res = resolveUsage(cfg, { read: true });
      process.stdout.write(JSON.stringify(res));
    `;

    // Cold populate (may span >1 refresh under READ_BUDGET_MS = 100ms), then warm-up.
    let lastResolve = null;
    for (let i = 0; i < 20; i++) {
      lastResolve = JSON.parse(runFresh(repoRoot, env, resolveScript).stdout);
      if (lastResolve && lastResolve.month !== null) {
        break;
      }
    }
    if (!lastResolve || lastResolve.month === null) {
      throw new Error(`Cache did not complete during cold populate for ${label}`);
    }
    for (let i = 0; i < warmups; i++) {
      lastResolve = JSON.parse(runFresh(repoRoot, env, resolveScript).stdout);
    }

    const cachePath = path.join(install, ".usage-cache.json");
    const cacheBytes = fs.statSync(cachePath).size;

    const warmTimes = [];
    for (let i = 0; i < runs; i++) {
      const r = runFresh(repoRoot, env, resolveScript);
      warmTimes.push(r.elapsed);
    }

    const activeDb = path.join(convDir, "conv-0.db");
    const activeTimes = [];
    for (let i = 0; i < runs; i++) {
      const mtime = new Date(NOW + (i + 1) * 1000);
      fs.utimesSync(activeDb, mtime, mtime);
      const r = runFresh(repoRoot, env, resolveScript);
      activeTimes.push(r.elapsed);
    }

    // 90-day `usage` scan: cold (no cache) then warm (after cold populated 90d cache).
    const usageScript = `
      Date.now = () => ${NOW};
      const { defaultConfig, setConfigDir } = require(${JSON.stringify(path.join(repoRoot, "src/lib/config"))});
      const { collectUsageSummary } = require(${JSON.stringify(path.join(repoRoot, "src/cli/usage"))});
      setConfigDir(${JSON.stringify(install)});
      const cfg = { ...defaultConfig(), clock: { timeZone: "UTC" } };
      const summary = collectUsageSummary(cfg, { days: 90, now: ${NOW}, save: true });
      process.stdout.write(JSON.stringify({ totals: summary.totals, meta: summary.meta }));
    `;
    fs.rmSync(cachePath, { force: true });
    const usageCold = runFresh(repoRoot, env, usageScript);
    const usageWarmTimes = [];
    for (let i = 0; i < 3; i++) {
      usageWarmTimes.push(runFresh(repoRoot, env, usageScript).elapsed);
    }

    return {
      label,
      dataset: info,
      cacheBytes,
      cacheKB: Math.round(cacheBytes / 1024),
      warmMedianMs: Math.round(median(warmTimes)),
      activeMedianMs: Math.round(median(activeTimes)),
      usageColdMs: Math.round(usageCold.elapsed),
      usageWarmMedianMs: Math.round(median(usageWarmTimes)),
      resolveTotals: lastResolve,
      usageResult: JSON.parse(usageCold.stdout),
    };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function main() {
  const args = process.argv.slice(2);
  const targets = [];
  for (let i = 0; i < args.length; i += 2) {
    targets.push([args[i], path.resolve(args[i + 1] || ".")]);
  }
  if (targets.length === 0) {
    targets.push(["current", path.resolve(__dirname, "..")]);
  }
  const results = targets.map(([label, dir]) => benchRepo(dir, label));
  console.log(JSON.stringify(results, null, 2));
}

main();
