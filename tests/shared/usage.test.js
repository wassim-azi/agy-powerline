// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { record, stripAnsi } = require("../helpers");
const { renderStatusline, defaultConfig, sampleData } = require("../../src/lib/shared");
const { LAYOUT_ORDER, getConfigDir, setConfigDir } = require("../../src/lib/config");
const { editFields } = require("../../src/lib/widget-options");
const { setLogDir, readLog, getLogPath } = require("../../src/lib/log");
const {
  USAGE_CACHE_NAME,
  CACHE_VERSION,
  MAX_MODELS_PER_FILE,
  MAX_REQS_PER_FILE,
  stats,
  loadSqlite,
  decodeMessage,
  recentDays,
  readCache,
  saveCache,
  refresh,
  coversWindow,
  sum,
  sumModels,
  sumCycle,
  validEntry,
  resolveUsage,
  clearUsageCache,
  addRequestToBucket,
} = require("../../src/lib/usage");
const {
  DEFAULT_PRICING,
  modelFromId,
  normalizeModelName,
  normalizePricingOverrides,
  pricingIssues,
  matchModelPricing,
  canonicalModelName,
  promptTokens,
  isLongContextRequest,
  estimateBucketCost,
  estimateModelsCost,
} = require("../../src/lib/pricing");
const { RUNTIME_FILES } = require("../../src/lib/paths");
const { setActiveDepth, getActiveDepth } = require("../../src/lib/colors");
const {
  parseUsageWindow,
  rollupDaily,
  computeActivityStats,
  formatUsageModelName,
  formatUsageCsv,
  collectUsageSummary,
  formatUsageSummary,
  buildQuotaReport,
} = require("../../src/cli/usage");
const { resolveCycleWindow } = require("../../src/lib/session");

const DAY = 86400000;
const NOW = Date.parse("2026-10-18T12:00:00.000Z");

// A tiny protobuf encoder for the fields usage.js reads.
function varint(n) {
  const out = [];
  do {
    let byte = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) {
      byte |= 0x80;
    }
    out.push(byte);
  } while (n > 0);
  return out;
}

function field(number, value) {
  if (typeof value === "number") {
    return [...varint(number * 8), ...varint(value)];
  }
  const bytes = typeof value === "string" ? [...Buffer.from(value)] : [...value];
  return [...varint(number * 8 + 2), ...varint(bytes.length), ...bytes];
}

const message = (...fields) => Uint8Array.from(fields.flat());
const timestamp = (ms) => message(field(1, Math.floor(ms / 1000)), field(2, (ms % 1000) * 1e6));
const usage = ({
  input = 0,
  output = 0,
  id,
  modelId,
  cacheCreate = 0,
  cached = 0,
  reasoning = 0,
  visibleOutput = 0,
}) =>
  message(
    modelId ? field(1, modelId) : [],
    input ? field(2, input) : [],
    output ? field(3, output) : [],
    cacheCreate ? field(4, cacheCreate) : [],
    cached ? field(5, cached) : [],
    reasoning ? field(9, reasoning) : [],
    visibleOutput ? field(10, visibleOutput) : [],
    id ? field(11, id) : []
  );

// gen_metadata.data: chat message (1) with optional model_id (3), usage (4),
// retries (17 → 2), generation info (9 → timestamp in 4), and model name (19).
function generator(tokens, ms, retries = [], meta = {}) {
  return message(
    field(
      1,
      message(
        meta.modelId ? field(3, meta.modelId) : [],
        field(4, usage(tokens)),
        ms ? field(9, message(field(4, timestamp(ms)))) : [],
        ...retries.map((retry) => field(17, message(field(2, usage(retry))))),
        meta.model ? field(19, meta.model) : []
      )
    )
  );
}

// A gen_metadata row whose chat message also carries `padBytes` of history
// (field 2), like the newest row of a long conversation. Built with Buffers:
// the array-based encoder above is too slow for megabytes.
function bigGenerator(tokens, ms, padBytes) {
  const head = Buffer.from(
    message(field(4, usage(tokens)), field(9, message(field(4, timestamp(ms)))))
  );
  const history = Buffer.concat([
    Buffer.from([...varint(2 * 8 + 2), ...varint(padBytes)]),
    Buffer.alloc(padBytes, 0x20),
  ]);
  const chat = Buffer.concat([head, history]);
  return Buffer.concat([Buffer.from([...varint(1 * 8 + 2), ...varint(chat.length)]), chat]);
}

// steps.metadata: usage (9), timestamp (8), optional model_info (24 → 1/12).
const step = (tokens, ms, meta = {}) =>
  message(
    field(9, usage(tokens)),
    ms ? field(8, timestamp(ms)) : [],
    meta.modelId || meta.model
      ? field(
          24,
          message(
            meta.modelId ? field(1, meta.modelId) : [],
            meta.model ? field(12, meta.model) : []
          )
        )
      : []
  );

// A conversation database the way agy lays it out, dated `mtime`.
function makeConversationDb(file, { gens = [], steps = [], trajectory, mtime = Date.now() } = {}) {
  const { DatabaseSync } = loadSqlite();
  const db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE gen_metadata (idx INTEGER, data BLOB);" +
      "CREATE TABLE steps (idx INTEGER, metadata BLOB);" +
      "CREATE TABLE trajectory_metadata_blob (data BLOB);"
  );
  db.exec("BEGIN");
  if (gens.length) {
    const stmt = db.prepare("INSERT INTO gen_metadata VALUES (?, ?)");
    for (let idx = 0; idx < gens.length; idx++) {
      stmt.run(idx, gens[idx]);
    }
  }
  if (steps.length) {
    const stmt = db.prepare("INSERT INTO steps VALUES (?, ?)");
    for (let idx = 0; idx < steps.length; idx++) {
      stmt.run(idx, steps[idx]);
    }
  }
  if (trajectory) {
    db.prepare("INSERT INTO trajectory_metadata_blob VALUES (?)").run(
      message(field(2, timestamp(trajectory)))
    );
  }
  db.exec("COMMIT");
  db.close();
  fs.utimesSync(file, new Date(mtime), new Date(mtime));
}

// Synthetic heavy-user dataset: 30 conversation DBs with 700 rows each spread
// evenly over 89 days, with every 3rd DB copying 30% (210 rows) from the
// previous DB as a fork (23,100 rows total, 2,100 fork copies).
function makeHeavyUsageDataset(dir, nowMs = Date.now(), { dbCount = 30, rowsPerDb = 700 } = {}) {
  const models = ["gemini-3-pro", "gemini-3-flash", "claude-sonnet-4-5"];
  const forkCopyCount = Math.floor(rowsPerDb * 0.3);
  const allDbGens = [];
  for (let dbIdx = 0; dbIdx < dbCount; dbIdx++) {
    const ownGens = [];
    for (let i = 0; i < rowsPerDb; i++) {
      const ts = nowMs - Math.floor((i * 89 * DAY) / Math.max(1, rowsPerDb - 1));
      ownGens.push(
        generator(
          { input: 1000 + i, output: 100 + i, cached: 5000 + i, id: `resp-${dbIdx}-${i}` },
          ts,
          [],
          { model: models[i % models.length] }
        )
      );
    }
    const gens =
      dbIdx % 3 === 2 && dbIdx > 0
        ? [...allDbGens[dbIdx - 1].slice(0, forkCopyCount), ...ownGens]
        : ownGens;
    allDbGens.push(ownGens);
    makeConversationDb(path.join(dir, `conv-${dbIdx}.db`), {
      gens,
      mtime: nowMs - dbIdx * 3600000,
    });
  }
  return {
    dbCount,
    rowsPerDb,
    forkCopyCount,
    totalRows: dbCount * rowsPerDb + Math.floor(dbCount / 3) * forkCopyCount,
  };
}

// Runs fn with the clock at NOW and HOME at `home`, so the real conversations
// are never read.
function inHome(home, fn) {
  const realNow = Date.now;
  const env = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  Date.now = () => NOW;
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  try {
    return fn();
  } finally {
    Date.now = realNow;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

function conversations(home) {
  const dir = path.join(home, ".gemini", "antigravity-cli", "conversations");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function run() {
  if (!loadSqlite()?.DatabaseSync) {
    record(`usage widgets skipped: needs node:sqlite (Node ${process.version})`, true);
    return;
  }

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-usage-"));
  const previousConfigDir = getConfigDir();
  try {
    const home = path.join(root, "home");
    const dir = conversations(home);
    const install = path.join(root, "install");
    fs.mkdirSync(install);
    fs.writeFileSync(path.join(install, "statusline.config.json"), "{}");
    setConfigDir(install);

    const at = (hoursAgo) => NOW - hoursAgo * 3600000;
    // Today (UTC): 1000+200 and a retry of 300+50; r1 again in steps is the
    // same response. 02:00 UTC is still yesterday in Los Angeles.
    makeConversationDb(path.join(dir, "a.db"), {
      gens: [
        generator({ input: 1000, output: 200, id: "r1" }, at(2), [
          { input: 300, output: 50, id: "r3" },
        ]),
        generator({ input: 4000, output: 1000, id: "r2" }, at(30)),
        generator({ input: 900, output: 0, id: "early" }, Date.parse("2026-10-18T02:00:00Z")),
      ],
      steps: [
        step({ input: 1000, output: 200, id: "r1" }, at(2)),
        step({ input: 70000, output: 0, id: "old" }, NOW - 7 * DAY - 3600000),
        step({ input: 600, output: 0, id: "sixdays" }, NOW - 6 * DAY),
      ],
      mtime: at(1),
    });
    // A row without a timestamp takes the conversation's own time.
    makeConversationDb(path.join(dir, "b.db"), {
      gens: [generator({ input: 5, output: 5, id: "b1" })],
      trajectory: at(3),
      mtime: at(1),
    });
    // Older than the 7-day window plus margin: never opened.
    makeConversationDb(path.join(dir, "old.db"), {
      gens: [generator({ input: 999999, output: 0, id: "o" }, NOW - 20 * DAY)],
      mtime: NOW - 20 * DAY,
    });

    const widgets = [{ id: "tokensToday" }, { id: "tokensWeek" }];
    const config = (extra = {}, list = widgets) => ({
      ...defaultConfig(),
      widgets: list,
      clock: { timeZone: "UTC" },
      ...extra,
    });
    const render = (cfg = config(), read = true) =>
      stripAnsi(
        renderStatusline({ ...sampleData(), terminal_width: 0 }, cfg, {
          color: "none",
          env: {},
          ...(read ? { usage: "read" } : {}),
        })
      );

    const renderPayload = (payload, cfg = config(), read = true) =>
      stripAnsi(
        renderStatusline({ ...payload, terminal_width: 0 }, cfg, {
          color: "none",
          env: {},
          ...(read ? { usage: "read" } : {}),
        })
      );

    clearUsageCache();
    const opensBefore = stats.opens;
    const out = inHome(home, () => render());
    // today: 1000+200 + 300+50 + 900 + 10 (b) = 2460; the week adds 5000 and 600.
    record(
      "tokensToday and tokensWeek add input and output, once per response, retries included",
      out.includes("📈 Today: 2.5K") && out.includes("📊 7d: 8.1K"),
      out
    );
    record(
      "databases older than the 7-day window aren't opened",
      stats.opens - opensBefore === 2,
      `${stats.opens - opensBefore} opens`
    );

    const exact = inHome(home, () =>
      render(
        config({}, [
          { id: "tokensToday", split: true },
          { id: "tokensWeek", split: true },
        ])
      )
    );
    record(
      '"split": true shows input and output apart',
      exact.includes("Today: 2.2K↑ 255↓") && exact.includes("7d: 6.8K↑ 1.3K↓"),
      exact
    );

    const la = inHome(home, () => render(config({ clock: { timeZone: "America/Los_Angeles" } })));
    record("days are counted in the configured time zone", la.includes("Today: 1.6K"), la);

    // Unchanged databases are read from the cache, also by the next process.
    inHome(home, () => render());
    clearUsageCache();
    const cached = stats.opens;
    const again = inHome(home, () => render());
    record(
      "a second refresh opens no database: totals come from the cache file",
      stats.opens === cached && again.includes("Today: 2.5K"),
      `${stats.opens - cached} opens`
    );
    const cacheText = fs.readFileSync(path.join(install, USAGE_CACHE_NAME), "utf8");
    const parsedCache = JSON.parse(cacheText);
    record(
      `${USAGE_CACHE_NAME} holds request tuples and numbers only, keyed by a hash of each path`,
      !/a\.db|b\.db|r1|r2|r3|early|old|sixdays|conversations/.test(cacheText) &&
        parsedCache.v === CACHE_VERSION &&
        Object.values(parsedCache.files).every(
          (entry) =>
            Array.isArray(entry.reqs) &&
            entry.reqs.every((req) => req.length === 7 && /^[0-9a-f]{16}$/.test(req[6]))
        ),
      cacheText.slice(0, 200)
    );
    fs.utimesSync(path.join(dir, "b.db"), new Date(at(0.5)), new Date(at(0.5)));
    inHome(home, () => render());
    record("a changed database is read again, alone", stats.opens === cached + 1);

    const preview = inHome(home, () => render(config(), false));
    record(
      "previews show the cached totals without opening a database",
      preview.includes("Today: 2.5K") && stats.opens === cached + 1,
      preview
    );

    const budget = inHome(home, () =>
      render(config({}, [{ id: "tokensToday", budget: 3000, warn: 70, crit: 90 }]))
    );
    record("a budget adds the share used", budget.includes("Today: 2.5K (82%)"), budget);
    const colored = inHome(home, () =>
      renderStatusline(
        { ...sampleData(), terminal_width: 0 },
        config({}, [{ id: "tokensToday", budget: 3000 }]),
        { color: "truecolor", env: {}, usage: "read" }
      )
    );
    const plainColor = inHome(home, () =>
      renderStatusline(
        { ...sampleData(), terminal_width: 0 },
        config({}, [{ id: "tokensToday" }]),
        { color: "truecolor", env: {}, usage: "read" }
      )
    );
    record("past the caution share the widget takes the caution color", colored !== plainColor);

    const wrong = inHome(home, () =>
      ["2000", { x: 1 }, -5, null, [1]].map((value) =>
        render(config({}, [{ id: "tokensToday", budget: value }]))
      )
    );
    record(
      "a budget of the wrong type is ignored",
      wrong.every((text) => text.includes("Today: 2.5K") && !text.includes("%")),
      wrong.join(" / ")
    );

    // 30-day window includes old.db (20d) while still skipping veryold.db (40d).
    makeConversationDb(path.join(dir, "veryold.db"), {
      gens: [generator({ input: 500000, output: 0, id: "vo" }, NOW - 40 * DAY)],
      mtime: NOW - 40 * DAY,
    });
    // tokensMonth sums the last 30 days across all layouts; widening from 7d
    // to 30d re-reads a.db and b.db (8d -> 31d horizon) plus old.db, and still
    // skips veryold.db (>31d).
    const opensBeforeMonth = stats.opens;
    const monthOut = inHome(home, () => render(config({}, [{ id: "tokensMonth" }])));
    const monthSplit = inHome(home, () =>
      render(config({}, [{ id: "tokensMonth", split: true, budget: 2000000 }]))
    );
    const monthLayouts = LAYOUT_ORDER.every((layout) =>
      inHome(home, () => render(config({ layout }, [{ id: "tokensMonth" }]))).includes("30d: 1.1M")
    );
    const monthFields = new Set(editFields({ id: "tokensMonth" }).map((f) => f.key));
    record(
      "tokensMonth sums the last 30 days, supports split/budget across layouts, and skips >31d databases",
      stats.opens - opensBeforeMonth === 3 &&
        monthOut.includes("🗓️ 30d: 1.1M") &&
        monthSplit.includes("30d: 1.1M↑ 1.3K↓ (54%)") &&
        monthLayouts &&
        ["split", "budget", "warn", "crit", "blink", "showAbove"].every((key) =>
          monthFields.has(key)
        ),
      `${stats.opens - opensBeforeMonth} opens | ${monthOut} | ${monthSplit}`
    );

    // Budget-backed showAbove gates tokensToday/Week/Month across layouts and is ignored without budget.
    const gatedTodayHidden = inHome(home, () =>
      render(config({}, [{ id: "tokensToday", budget: 10000, showAbove: 50 }]))
    );
    const gatedTodayShown = inHome(home, () =>
      render(config({}, [{ id: "tokensToday", budget: 3000, showAbove: 80 }]))
    );
    const gatedTodayNoBudget = inHome(home, () =>
      render(config({}, [{ id: "tokensToday", showAbove: 90 }]))
    );
    const gatedWeekHidden = inHome(home, () =>
      render(config({ layout: "lines" }, [{ id: "tokensWeek", budget: 100000, showAbove: 50 }]))
    );
    const gatedMonthHidden = inHome(home, () =>
      render(config({ layout: "classic" }, [{ id: "tokensMonth", budget: 5000000, showAbove: 50 }]))
    );
    const gatedMonthShown = inHome(home, () =>
      render(config({ layout: "classic" }, [{ id: "tokensMonth", budget: 2000000, showAbove: 50 }]))
    );
    record(
      "tokensToday, tokensWeek and tokensMonth obey showAbove when budget is set and ignore it otherwise",
      gatedTodayHidden.trim() === "" &&
        gatedTodayShown.includes("Today: 2.5K (82%)") &&
        gatedTodayNoBudget.includes("Today: 2.5K") &&
        gatedWeekHidden.trim() === "" &&
        gatedMonthHidden.trim() === "" &&
        gatedMonthShown.includes("30d: 1.1M (54%)"),
      `${gatedTodayHidden} | ${gatedTodayShown} | ${gatedTodayNoBudget} | ${gatedMonthShown}`
    );

    // Remaining budget display mode (#293) for cross-conversation token widgets.
    const remToday = inHome(home, () =>
      render(config({}, [{ id: "tokensToday", budget: 3000, budgetMode: "remaining" }]))
    );
    const remTodaySplit = inHome(home, () =>
      render(
        config({}, [{ id: "tokensToday", budget: 3000, budgetMode: "remaining", split: true }])
      )
    );
    const remTodayAscii = inHome(home, () =>
      render(
        config({ ascii: true }, [
          { id: "tokensToday", budget: 3000, budgetMode: "remaining", split: true },
        ])
      )
    );
    const remAtCap = inHome(home, () =>
      render(config({}, [{ id: "tokensToday", budget: 2460, budgetMode: "remaining" }]))
    );
    const remOver = inHome(home, () =>
      render(config({}, [{ id: "tokensToday", budget: 1000, budgetMode: "remaining" }]))
    );
    const remOverBuf = inHome(home, () =>
      render(
        config({}, [
          { id: "tokensToday", budget: 1000, overage: 2000, budgetMode: "remaining", split: true },
        ])
      )
    );
    const remOverBufAscii = inHome(home, () =>
      render(
        config({ ascii: true }, [
          { id: "tokensToday", budget: 1000, overage: 2000, budgetMode: "remaining", split: true },
        ])
      )
    );
    const remOverFrench = inHome(home, () =>
      render(
        config({ language: "fr" }, [{ id: "tokensToday", budget: 1000, budgetMode: "remaining" }])
      )
    );
    const remSoftNoBlink = inHome(home, () =>
      renderStatusline(
        { ...sampleData(), terminal_width: 0 },
        config({}, [
          { id: "tokensToday", budget: 1000, overage: 2000, budgetMode: "remaining", blink: true },
        ]),
        { color: "truecolor", env: {}, usage: "read" }
      )
    );
    const remHardBlink = inHome(home, () =>
      renderStatusline(
        { ...sampleData(), terminal_width: 0 },
        config({}, [
          { id: "tokensToday", budget: 1000, overage: 1000, budgetMode: "remaining", blink: true },
        ]),
        { color: "truecolor", env: {}, usage: "read" }
      )
    );
    const remNoBudget = inHome(home, () =>
      render(config({}, [{ id: "tokensToday", budgetMode: "remaining" }]))
    );
    const remMonth = inHome(home, () =>
      render(config({}, [{ id: "tokensMonth", budget: 2000000, budgetMode: "remaining" }]))
    );
    const remFrench = inHome(home, () =>
      render(
        config({ language: "fr" }, [{ id: "tokensToday", budget: 3000, budgetMode: "remaining" }])
      )
    );
    const remColored = inHome(home, () =>
      renderStatusline(
        { ...sampleData(), terminal_width: 0 },
        config({}, [{ id: "tokensToday", budget: 3000, budgetMode: "remaining" }]),
        { color: "truecolor", env: {}, usage: "read" }
      )
    );
    record(
      "token widgets support budgetMode remaining, net overage, soft/hard buffer, split, ASCII, localization, and alerts",
      remToday.includes("Today: 540 left (18%)") &&
        remTodaySplit.includes("Today: 540 left (18%) · 2.2K↑ 255↓") &&
        remTodayAscii.includes("Today: 540 left (18%), 2.2K in 255 out") &&
        !/[^\x00-\x7f]/.test(remTodayAscii) &&
        remAtCap.includes("Today: 0 left (0%)") &&
        remOver.includes("Today: +1.5K over") &&
        remOverBuf.includes("Today: +1.5K / 2.0K over · 2.2K↑ 255↓") &&
        remOverBufAscii.includes("Today: +1.5K / 2.0K over, 2.2K in 255 out") &&
        !/[^\x00-\x7f]/.test(remOverBufAscii) &&
        remOverFrench.includes("+1.5K dépassé") &&
        !remSoftNoBlink.includes("\x1b[5m") &&
        remHardBlink.includes("\x1b[5m") &&
        remNoBudget.includes("Today: 2.5K") &&
        !remNoBudget.includes("left") &&
        remMonth.includes("30d: 921.9K left (46%)") &&
        remFrench.includes("540 restant (18%)") &&
        remColored !== plainColor &&
        monthFields.has("budgetMode"),
      JSON.stringify({ remToday, remAtCap, remOver, remOverBuf, remOverFrench, remMonth })
    );
    // Clean up veryold.db and old.db cache entry before subsequent exact checks.
    fs.rmSync(path.join(dir, "veryold.db"), { force: true });
    clearUsageCache();
    fs.rmSync(path.join(install, USAGE_CACHE_NAME), { force: true });

    // Locked, corrupt or foreign databases are skipped and logged, without a
    // path; a row that does not decode (badblob.db) leaves out only that row.
    setLogDir(install, true);
    try {
      fs.writeFileSync(path.join(dir, "corrupt.db"), "not a database at all");
      makeConversationDb(path.join(dir, "badblob.db"), {
        gens: [Uint8Array.from([0x0f, 0x01])],
        mtime: at(1),
      });
      makeConversationDb(path.join(dir, "locked.db"), {
        gens: [generator({ input: 50000, output: 0, id: "l" }, at(1))],
        mtime: at(1),
      });
      const { DatabaseSync } = loadSqlite();
      const holder = new DatabaseSync(path.join(dir, "locked.db"));
      holder.exec("BEGIN EXCLUSIVE");
      let skipped;
      try {
        skipped = inHome(home, () => render());
      } finally {
        holder.exec("ROLLBACK");
        holder.close();
      }
      const logged = readLog(getLogPath()).filter((entry) => entry.code === "USAGE_DB_UNREADABLE");
      const logText = fs.readFileSync(getLogPath(), "utf8");
      record(
        "a locked, corrupt or foreign database is skipped and logged without its name",
        skipped.includes("Today: 2.5K") &&
          logged.length > 0 &&
          !/corrupt|locked|badblob|conversations/.test(logText),
        `${skipped} / ${logText.slice(0, 400)}`
      );
      const unlocked = inHome(home, () => render());
      record(
        "once unlocked it is read on the next refresh",
        unlocked.includes("Today: 52.5K"),
        unlocked
      );
    } finally {
      setLogDir(null);
    }

    // A row that can't be decoded leaves out that row only, and a row past
    // 4 MB (the newest row of a long conversation carries its history) counts.
    const rowsHome = path.join(root, "rows-home");
    const rowsDir = conversations(rowsHome);
    const rowsInstall = path.join(root, "rows-install");
    fs.mkdirSync(rowsInstall);
    fs.writeFileSync(path.join(rowsInstall, "statusline.config.json"), "{}");
    setConfigDir(rowsInstall);
    setLogDir(rowsInstall, true);
    try {
      makeConversationDb(path.join(rowsDir, "mixed.db"), {
        gens: [
          generator({ input: 1000, output: 100, id: "m1" }, at(2)),
          Uint8Array.from([0x0f, 0x01]),
          bigGenerator({ input: 2000, output: 200, id: "m2" }, at(1), 5 * 1024 * 1024),
        ],
        mtime: at(1),
      });
      const mixed = inHome(rowsHome, () => render(config({}, [{ id: "tokensToday" }])));
      const codes = readLog(getLogPath()).map((entry) => entry.code);
      record(
        "an undecodable row leaves out only that row, and a row past 4 MB still counts",
        mixed.includes("Today: 3.3K") &&
          codes.includes("USAGE_ROW_UNREADABLE") &&
          !codes.includes("USAGE_DB_UNREADABLE"),
        `${mixed} / ${codes.join(",")}`
      );
    } finally {
      setLogDir(null);
      setConfigDir(install);
      clearUsageCache();
    }

    const empty = path.join(root, "empty-home");
    fs.mkdirSync(empty);
    const install2 = path.join(root, "install2");
    fs.mkdirSync(install2);
    fs.writeFileSync(path.join(install2, "statusline.config.json"), "{}");
    setConfigDir(install2);
    clearUsageCache();
    const none = inHome(empty, () => render());
    record("with no conversations folder both widgets hide", none.trim() === "", none);
    clearUsageCache();
    setConfigDir(install2);
    record(
      "with no cache, previews hide the widgets",
      inHome(home, () => render(config(), false)).trim() === ""
    );

    let rejected = 0;
    let deep = [];
    for (let i = 0; i < 12; i++) {
      deep = field(1, deep);
    }
    for (const bad of [[0x0a, 0x05, 0x01], [0xff, 0xff, 0xff], [0x0b], deep]) {
      try {
        let msg = decodeMessage(Uint8Array.from(bad));
        for (let i = 0; i < 10; i++) {
          msg = decodeMessage(msg.fields.get(1)?.[0], msg.depth + 1);
        }
      } catch {
        rejected += 1;
      }
    }
    record("truncated, malformed or too deeply nested protobuf is rejected", rejected === 4);

    // On-demand `agy-powerline usage` CLI helpers (#297).
    record(
      "src/cli/usage.js stays outside RUNTIME_FILES (zero runtime bundle overhead)",
      !RUNTIME_FILES.some((file) => /cli[\\/]usage\.js/.test(file))
    );
    record(
      "parseUsageWindow accepts only 7d, 14d, 30d and 90d and defaults to 90 days",
      parseUsageWindow(undefined) === 90 &&
        parseUsageWindow("7d") === 7 &&
        parseUsageWindow("14d") === 14 &&
        parseUsageWindow("30d") === 30 &&
        parseUsageWindow("90d") === 90 &&
        ["7", "3d", "60d", "91d", "007d", "7D", " 7d", "7d ", "d", "", "7.5d"].every(
          (v) => parseUsageWindow(v) === null
        )
    );

    // Build a clean sandbox with a known filename to check both accuracy and privacy.
    const cliHome = path.join(root, "cli-usage-home");
    const cliDir = conversations(cliHome);
    const cliInstall = path.join(root, "cli-usage-install");
    fs.mkdirSync(cliInstall, { recursive: true });
    fs.writeFileSync(path.join(cliInstall, "statusline.config.json"), "{}");
    const secretFile = "secret-conv-deadbeef.db";
    makeConversationDb(path.join(cliDir, secretFile), {
      gens: [
        generator({ input: 10000, output: 5000, id: "cli-today" }, NOW - 2 * 3600 * 1000),
        generator({ input: 40000, output: 10000, id: "cli-3d" }, NOW - 3 * DAY),
      ],
      mtime: NOW - 3600 * 1000,
    });
    makeConversationDb(path.join(cliDir, "older-conv-cafebabe.db"), {
      gens: [generator({ input: 200000, output: 50000, id: "cli-20d" }, NOW - 20 * DAY)],
      mtime: NOW - 20 * DAY,
    });

    setConfigDir(cliInstall);
    clearUsageCache();
    const cfgUtc = { ...defaultConfig(), clock: { ...defaultConfig().clock, timeZone: "UTC" } };
    const opensBeforeSummary = stats.opens;
    const first = inHome(cliHome, () => collectUsageSummary(cfgUtc, { days: 7, now: NOW }));
    const second = inHome(cliHome, () => collectUsageSummary(cfgUtc, { days: 3, now: NOW }));
    const refreshed = inHome(cliHome, () =>
      collectUsageSummary(cfgUtc, { days: 7, now: NOW, forceRefresh: true })
    );
    const cacheFile = path.join(cliInstall, USAGE_CACHE_NAME);
    record(
      "collectUsageSummary aggregates today/7d/30d and chronological daily rows, caches, and rescans with forceRefresh",
      first.available === true &&
        first.timeZone === "UTC" &&
        first.totals.today.total === 15000 &&
        first.totals.week.total === 65000 &&
        first.totals.month.total === 315000 &&
        first.daily.length === 7 &&
        first.daily[0].date === "2026-10-12" &&
        first.daily[6].date === "2026-10-18" &&
        first.daily[6].total === 15000 &&
        first.daily[3].total === 50000 &&
        first.meta.scanned === 2 &&
        first.meta.cached === 0 &&
        second.meta.scanned === 0 &&
        second.meta.cached === 2 &&
        second.totals.month.total === 315000 &&
        second.daily.length === 3 &&
        refreshed.meta.scanned === 2 &&
        refreshed.meta.cached === 0 &&
        stats.opens - opensBeforeSummary === 4 &&
        fs.existsSync(cacheFile),
      JSON.stringify({ first: first.meta, second: second.meta, refreshed: refreshed.meta })
    );

    const prevDepth = getActiveDepth();
    let plainText;
    let asciiText;
    let narrowText;
    let longWindowText;
    try {
      setActiveDepth("none");
      plainText = formatUsageSummary(first, { width: 80 });
      asciiText = formatUsageSummary(first, { ascii: true, width: 80 });
      narrowText = formatUsageSummary(first, { width: 50 });
      const thirty = inHome(cliHome, () => collectUsageSummary(cfgUtc, { days: 30, now: NOW }));
      longWindowText = formatUsageSummary(thirty, { width: 80 });
    } finally {
      setActiveDepth(prevDepth);
    }
    const jsonText = JSON.stringify(first);
    record(
      "formatUsageSummary supports plain/NO_COLOR, pure ASCII, narrow widths, 4-day rows over 30 days, and leaks no filenames or paths",
      !/\x1b\[/.test(plainText) &&
        plainText.includes("Today") &&
        plainText.includes("15.0K") &&
        plainText.includes("2026-10-18") &&
        !/[^\x00-\x7f]/.test(asciiText) &&
        /^\+-/m.test(asciiText) &&
        narrowText.includes("2026-10-18") &&
        // 30 days in 8 rows of 4 days ending today (19 Sep to 18 Oct), the
        // oldest holding the 2 days left over, an empty span faded with
        // dashes; Highlights counts the active days.
        /│ Dates +Total/.test(longWindowText) &&
        (
          longWindowText.match(/^│ \d{1,2}(–\d{1,2})? [A-Z][a-z]{2}(–\d{1,2} [A-Z][a-z]{2})? /gm) ||
          []
        ).length === 8 &&
        /│ 19–20 Sep +— /.test(longWindowText) &&
        /│ 25–28 Sep +250\.0K /.test(longWindowText) &&
        /│ 29 Sep–2 Oct +— /.test(longWindowText) &&
        /│ 15–18 Oct +65\.0K /.test(longWindowText) &&
        !/^│ \d{4}-\d\d-\d\d /m.test(longWindowText) &&
        /Active days +3\/30 +10% of days/.test(longWindowText) &&
        ![plainText, asciiText, jsonText].some(
          (out) =>
            out.includes(secretFile) ||
            out.includes("cafebabe") ||
            out.includes(cliHome) ||
            out.includes("cli-usage-home")
        ),
      `${plainText.slice(0, 120)} | ${longWindowText.slice(-80)}`
    );

    // Node < 22.13 (node:sqlite unavailable) fallback and maxFiles truncation guard.
    const unavailable = collectUsageSummary(cfgUtc, { isAvailable: () => false, days: 7 });
    const unavailableText = formatUsageSummary(unavailable);
    const truncated = inHome(cliHome, () =>
      collectUsageSummary(cfgUtc, { days: 7, now: NOW, maxFiles: 1, save: false })
    );
    const truncatedText = formatUsageSummary(truncated);
    record(
      "usage summary handles missing node:sqlite and maxFiles truncation cleanly",
      unavailable.available === false &&
        unavailable.reason === "sqlite_unavailable" &&
        /Node\.js 22\.13\+/.test(unavailableText) &&
        truncated.meta.truncated === true &&
        /partial results/i.test(truncatedText)
    );

    // Offline local pricing model (#294): granular, >200K tier, blended fallback, normalization, and overrides.
    const approx = (a, b) => Math.abs(a - b) < 1e-9;
    // No model agy offers has a >200K tier, so the tier is tested through a
    // "pricing" override that has one: base 2 / 12 / 0.2, tier 4 / 18 / 0.4.
    const TIER_RATES = {
      input: 2,
      output: 12,
      cached: 0.2,
      inputGt: 4,
      outputGt: 18,
      cachedGt: 0.4,
    };
    const tierPricing = { "gemini-4-hydrogen": TIER_RATES };
    const granularPro = estimateBucketCost(
      { input: 100_000, cached: 50_000, cacheCreate: 50_000, output: 10_000 },
      TIER_RATES
    );
    const tieredPro = estimateBucketCost(
      { inputGt: 250_000, cachedGt: 50_000, outputGt: 100_000 },
      TIER_RATES
    );
    const blendedFallback = estimateBucketCost(
      { fallback: 1_000_000 },
      DEFAULT_PRICING.default_fallback
    );
    const overrideCost = estimateModelsCost(
      { "custom-model": { input: 500_000, output: 100_000, cached: 200_000 } },
      {
        "custom-model": { input: 10, output: 20, cached: 1 },
        badNeg: { input: -1, output: 5 },
        badNan: { input: NaN, output: 5 },
      }
    );
    record(
      "offline pricing calculates granular, >200K tier, blended fallback, model IDs, and validates overrides",
      approx(granularPro, 0.43) &&
        approx(tieredPro, 2.82) &&
        approx(blendedFallback, 1.16625) &&
        approx(overrideCost, 7.2) &&
        modelFromId(246) === "" &&
        modelFromId(1036) === "model_placeholder_m36" &&
        modelFromId(1402) === "claude-opus-5.5" &&
        modelFromId(1427) === "gemini-4-carbon" &&
        modelFromId(1437) === "gemini-4-carbon" &&
        modelFromId(1525) === "gemini-4-hydrogen" &&
        modelFromId(1530) === "gemini-4-hydrogen" &&
        modelFromId(1532) === "gemini-4-neon" &&
        modelFromId(1533) === "gemini-4-neon" &&
        modelFromId(1534) === "gemini-4-neon" &&
        modelFromId(1535) === "gemini-4-neon" &&
        matchModelPricing("model_placeholder_m427").input === 4.0 &&
        matchModelPricing("model_placeholder_m532").input === 3.0 &&
        matchModelPricing("model_placeholder_m535").input === 3.0 &&
        modelFromId(1401) === "claude-opus-5.5" &&
        matchModelPricing("gemini-helium").input === 1.5 &&
        matchModelPricing("gemini-helium").output === 7.5 &&
        matchModelPricing("gemini-helium").cached === 0.075 &&
        matchModelPricing("gemini-helium-xhigh").output === 7.5 &&
        matchModelPricing("Gemini Helium (High)").input === 1.5 &&
        matchModelPricing("parahelium").input === DEFAULT_PRICING.default_fallback.input &&
        matchModelPricing("gemini-4-hydrogen-tiered-high").output === 7.5 &&
        matchModelPricing("Gemini 4 Neon (High)").input === 3.0 &&
        matchModelPricing("Gemini Neon (High)").input === 3.0 &&
        matchModelPricing("gemini-neon-high").output === 15.0 &&
        matchModelPricing("Gemini Hydrogen").output === 7.5 &&
        matchModelPricing("Gemini Carbon (High)").input === 4.0 &&
        matchModelPricing("Gemini Neon", null, "2027-01-12").cacheWrite === 3.75 &&
        matchModelPricing("Gemini Neon", { "gemini-4-neon": { input: 9, output: 9 } }).input ===
          9 &&
        matchModelPricing("gemini-4-neon", { "Gemini Neon": { input: 9, output: 9 } }).input ===
          9 &&
        matchModelPricing("gemini-neonate").input === DEFAULT_PRICING.default_fallback.input &&
        matchModelPricing("gemini-4-neon@001").input === 3.0 &&
        matchModelPricing("gemini-neon@001").input === 3.0 &&
        matchModelPricing("models/gemini-4-hydrogen:free").input === 1.5 &&
        matchModelPricing("models/gemini-carbon").input === 4.0 &&
        matchModelPricing("gemini-4-carbon").cached === 0.2 &&
        matchModelPricing("gemini-4-carbon").input === 4.0 &&
        matchModelPricing("Claude Sonnet 5.5").input === 2.0 &&
        DEFAULT_PRICING["gemini-3.1-pro"] === undefined &&
        matchModelPricing("gemini-2.5-pro").input === DEFAULT_PRICING.default_fallback.input &&
        Object.values(DEFAULT_PRICING).every((rates) => rates.inputGt === undefined) &&
        matchModelPricing("unknown-future-model").input ===
          DEFAULT_PRICING.default_fallback.input &&
        normalizeModelName("Gemini\x1b[31m 4 Carbon\x07") === "gemini-4-carbon" &&
        normalizePricingOverrides({ bad: { input: -1, output: 2 } }) === null &&
        pricingIssues({ pricing: { bad: { input: -1, output: 2 } } }).length === 1 &&
        approx(
          estimateBucketCost({ cacheCreate: 1_000_000 }, matchModelPricing("claude-opus-5.5")),
          5.0
        ) &&
        approx(
          estimateBucketCost({ cacheCreate: 1_000_000 }, matchModelPricing("claude-sonnet-5.5")),
          2.5
        ) &&
        approx(
          estimateBucketCost(
            { cacheCreate: 1_000_000 },
            matchModelPricing("gemini-helium", null, "2027-01-11")
          ),
          1.5
        ) &&
        approx(
          estimateBucketCost(
            { cacheCreate: 1_000_000 },
            matchModelPricing("gemini-helium", null, "2027-01-12")
          ),
          1.5
        ) &&
        approx(
          estimateBucketCost(
            { cacheCreate: 1_000_000 },
            matchModelPricing("gemini-4-hydrogen", null, "2027-01-11")
          ),
          1.5
        ) &&
        approx(
          estimateBucketCost(
            { cacheCreate: 1_000_000 },
            matchModelPricing("gemini-4-hydrogen", null, "2027-01-12")
          ),
          1.875
        ) &&
        approx(
          estimateBucketCost(
            { cacheCreate: 1_000_000 },
            matchModelPricing("gemini-4-neon", null, "2027-01-11")
          ),
          3.0
        ) &&
        approx(
          estimateBucketCost(
            { cacheCreate: 1_000_000 },
            matchModelPricing("gemini-4-neon", null, "2027-01-12")
          ),
          3.75
        ) &&
        approx(
          estimateBucketCost(
            { cacheCreate: 1_000_000 },
            matchModelPricing("gemini-4-carbon", null, "2026-11-30")
          ),
          2.0
        ) &&
        approx(
          estimateBucketCost(
            { cacheCreate: 1_000_000 },
            matchModelPricing("gemini-4-carbon", null, "2026-12-01")
          ),
          4.0
        ) &&
        approx(
          estimateBucketCost(
            { cacheCreate: 1_000_000 },
            matchModelPricing("gemini-4-carbon", null, "2027-01-11")
          ),
          4.0
        ) &&
        approx(
          estimateBucketCost(
            { cacheCreate: 1_000_000 },
            matchModelPricing("gemini-4-carbon", null, "2027-01-12")
          ),
          5.0
        ) &&
        matchModelPricing("gemini-4-carbon", null, "2026-11-30").input === 2.0 &&
        matchModelPricing("gemini-4-carbon", null, "2026-11-30").output === 10.0 &&
        matchModelPricing("gemini-4-carbon", null, "2026-11-30").cached === 0.1 &&
        matchModelPricing("gemini-4-carbon", null, "2026-12-01").input === 4.0 &&
        matchModelPricing("gemini-4-carbon", null, "2026-12-01").output === 20.0 &&
        matchModelPricing("gemini-4-carbon", null, "2026-12-01").cached === 0.2 &&
        matchModelPricing("gemini-4-carbon", null, "2027-01-12").input === 4.0 &&
        matchModelPricing("gemini-4-carbon", null, "2027-01-12").output === 20.0 &&
        matchModelPricing("gemini-4-carbon", null, "2027-01-12").cached === 0.2 &&
        matchModelPricing("gemini-4-carbon", null, "2027-01-12").cacheWrite === 5.0 &&
        matchModelPricing(
          "gemini-4-carbon",
          { "gemini-4-carbon": { input: 9, output: 30, cached: 0.9 } },
          "2026-11-30"
        ).input === 9 &&
        pricingIssues({
          pricing: { bad: { input: 2, output: 10, cacheWrite: -1, cacheWriteGt: "nope" } },
        }).length === 2,
      JSON.stringify({ granularPro, tieredPro, blendedFallback, overrideCost })
    );

    // Multi-day estimated USD spend widgets (costToday, costWeek, costMonth) (#294).
    const costHome = path.join(root, "cost-home");
    const costDir = conversations(costHome);
    const costInstall = path.join(root, "cost-install");
    fs.mkdirSync(costInstall, { recursive: true });
    fs.writeFileSync(path.join(costInstall, "statusline.config.json"), "{}");
    setConfigDir(costInstall);
    clearUsageCache();

    makeConversationDb(path.join(costDir, "today-cost.db"), {
      gens: [
        // Request 1: gemini-4-hydrogen (m525 -> 1525) at the tiered override,
        // <=200K prompt, mirror retry without ID -> $0.81
        generator(
          { input: 100_000, cached: 50_000, output: 50_000, id: "c1", modelId: 1525 },
          at(2),
          [{ input: 100_000, cached: 50_000, output: 50_000 }]
        ),
        // Request 2: gemini-4-hydrogen, >200K prompt (250K) + reasoning tokens -> $2.62
        generator(
          {
            input: 200_000,
            cached: 50_000,
            visibleOutput: 40_000,
            reasoning: 60_000,
            id: "c2",
          },
          at(1),
          [],
          { model: "Gemini 4 Hydrogen (High)" }
        ),
        // Request 3: unrecognized model with control chars -> sanitized & fallback rates -> $1.20
        generator({ input: 1_000_000, output: 120_000, id: "c3" }, at(1), [], {
          model: "evil\x1b[31m-model\x07",
        }),
      ],
      steps: [
        // Duplicate of c1 in steps: must not double-count.
        step({ input: 100_000, cached: 50_000, output: 50_000, id: "c1" }, at(2)),
      ],
      mtime: at(1),
    });
    makeConversationDb(path.join(costDir, "week-cost.db"), {
      gens: [
        // claude-opus-5.5 (m402 -> 1402): $6.00
        generator({ input: 500_000, output: 200_000, id: "w1", modelId: 1402 }, NOW - 3 * DAY),
      ],
      mtime: NOW - 3 * DAY,
    });
    makeConversationDb(path.join(costDir, "month-cost.db"), {
      gens: [
        // gemini-4-carbon on 2026-09-28 (introductory $2/$10 rates before 2026-12-01): $5.60
        generator({ input: 800_000, output: 400_000, id: "m1" }, NOW - 20 * DAY, [], {
          model: "Gemini 4 Carbon (Medium)",
        }),
      ],
      mtime: NOW - 20 * DAY,
    });

    const costWidgets = [{ id: "costToday" }, { id: "costWeek" }, { id: "costMonth" }];
    const costOut = inHome(costHome, () => render(config({ pricing: tierPricing }, costWidgets)));
    const costLayoutsOk = LAYOUT_ORDER.every((layout) => {
      const text = inHome(costHome, () =>
        render(config({ layout, pricing: tierPricing }, costWidgets))
      );
      return text.includes("~$4.63") && text.includes("~$10.63") && text.includes("~$16.23");
    });
    const costAscii = inHome(costHome, () =>
      render(config({ ascii: true, pricing: tierPricing }, costWidgets))
    );
    const costFrench = inHome(costHome, () =>
      render(config({ language: "fr", pricing: tierPricing }, costWidgets))
    );
    const costCacheRaw = fs.readFileSync(path.join(costInstall, USAGE_CACHE_NAME), "utf8");
    record(
      "costToday, costWeek, and costMonth estimate granular/>200K/fallback USD across layouts, ASCII, i18n, and sanitize model names",
      costOut.includes("💵 Today: ~$4.63") &&
        costOut.includes("💰 7d: ~$10.63") &&
        costOut.includes("💳 30d: ~$16.23") &&
        costLayoutsOk &&
        costAscii.includes("Today: ~$4.63") &&
        !/[^\x00-\x7f]/.test(costAscii) &&
        costFrench.includes("Aujourd'hui: ~$4.63") &&
        costFrench.includes("7j: ~$10.63") &&
        costFrench.includes("30j: ~$16.23") &&
        !/\x1b|\x07|today-cost|week-cost|month-cost/.test(costCacheRaw) &&
        JSON.parse(costCacheRaw).v === CACHE_VERSION,
      `${costOut} | ${costFrench}`
    );

    // Budgets, remaining mode, overage buffer, showAbove, custom pricing overrides, and CLI usage USD.
    const costBudget = inHome(costHome, () =>
      render(
        config({ pricing: tierPricing }, [
          { id: "costToday", budget: 10 },
          { id: "costWeek", budget: 10, overage: 5, budgetMode: "remaining" },
          { id: "costMonth", budget: 100, showAbove: 50 },
        ])
      )
    );
    const costRemainingUnder = inHome(costHome, () =>
      render(
        config({ pricing: tierPricing }, [{ id: "costToday", budget: 10, budgetMode: "remaining" }])
      )
    );
    const costOverride = inHome(costHome, () =>
      render(
        config(
          {
            pricing: {
              ...tierPricing,
              "evil-model": { input: 10, output: 50, cached: 1 },
              invalid: { input: -5, output: "bad" },
            },
          },
          [{ id: "costToday" }]
        )
      )
    );
    const cliCostSummary = inHome(costHome, () =>
      collectUsageSummary(
        {
          ...cfgUtc,
          pricing: { ...tierPricing, "evil-model": { input: 10, output: 50, cached: 1 } },
        },
        { days: 7, now: NOW }
      )
    );
    let cliCostText;
    try {
      setActiveDepth("none");
      cliCostText = formatUsageSummary(cliCostSummary, { ascii: true, width: 80 });
    } finally {
      setActiveDepth(prevDepth);
    }
    const costFields = new Set(editFields({ id: "costToday", budget: 10 }).map((f) => f.key));
    record(
      "costToday/Week/Month support budgets, overage, remaining mode, showAbove, custom pricing overrides, TUI fields, and CLI usage USD",
      costBudget.includes("Today: ~$4.63 (46%)") &&
        costBudget.includes("7d: ~+$0.63 / $5.00 over") &&
        !costBudget.includes("30d:") &&
        costRemainingUnder.includes("Today: ~$5.37 left (54%)") &&
        costOverride.includes("Today: ~$19.43") &&
        approx(cliCostSummary.totals.today.estimatedUsd, 19.43) &&
        cliCostText.includes("~$19.43") &&
        !/[^\x00-\x7f]/.test(cliCostText) &&
        ["budget", "overage", "budgetMode", "showAbove", "warn", "crit", "blink"].every((k) =>
          costFields.has(k)
        ),
      JSON.stringify({ costBudget, costRemainingUnder, costOverride })
    );

    // `usage` per model (most used first, with share and cost), daily cost,
    // cache-hit share, and what "skipped" means.
    let skippedText;
    try {
      setActiveDepth("none");
      skippedText = formatUsageSummary(
        { ...cliCostSummary, meta: { ...cliCostSummary.meta, skipped: 2 } },
        { ascii: true, width: 80 }
      );
    } finally {
      setActiveDepth(prevDepth);
    }
    const cliModels = cliCostSummary.models;
    const byName = Object.fromEntries(cliModels.map((row) => [row.model, row]));
    record(
      "usage lists models with tokens, share and cost, a daily cost column, cache-hit share, and explains skipped",
      cliModels.map((row) => row.model).join(",") ===
        "evil-model,claude-opus-5.5,gemini-4-hydrogen" &&
        byName["evil-model"].total === 1_120_000 &&
        approx(byName["evil-model"].estimatedUsd, 16) &&
        approx(byName["claude-opus-5.5"].estimatedUsd, 6) &&
        byName["gemini-4-hydrogen"].total === 450_000 &&
        byName["gemini-4-hydrogen"].cached === 100_000 &&
        approx(byName["gemini-4-hydrogen"].estimatedUsd, 3.43) &&
        // Shares are rounded to 0.1%, so they add up to 100 within rounding.
        Math.abs(cliModels.reduce((acc, row) => acc + row.share, 0) - 100) < 0.2 &&
        cliCostSummary.totals.today.cached === 100_000 &&
        approx(cliCostSummary.totals.today.cachedShare, 7.1) &&
        /Models \(7 days\)/.test(cliCostText) &&
        /evil-model\s+1\.1M\s+49%\s+~\$16\.00/.test(cliCostText) &&
        /Claude Opus 5\.5\s+700\.0K/.test(cliCostText) &&
        /Gemini 4 Hydrogen\s+450\.0K/.test(cliCostText) &&
        /2026-10-18 .*~\$19\.43/.test(cliCostText) &&
        /7% cache hit/.test(cliCostText) &&
        !cliCostText.includes("skipped") &&
        /2 conversations skipped: locked, busy or not in agy's format/.test(skippedText) &&
        !/\x1b|\x07/.test(JSON.stringify(cliCostSummary)),
      `${JSON.stringify(cliModels)}\n${cliCostText}`
    );

    const canonical = {
      "gemini-helium": canonicalModelName("gemini-helium"),
      "gemini-helium-xhigh": canonicalModelName("gemini-helium-xhigh"),
      "Gemini Helium (High)": canonicalModelName("Gemini Helium (High)"),
      "gemini-4-hydrogen": canonicalModelName("gemini-4-hydrogen"),
      "gemini-4-hydrogen-tiered-high": canonicalModelName("gemini-4-hydrogen-tiered-high"),
      "Gemini 4 Neon (Low)": canonicalModelName("Gemini 4 Neon (Low)"),
      "Gemini Neon (High)": canonicalModelName("Gemini Neon (High)"),
      "gemini-hydrogen-xhigh": canonicalModelName("gemini-hydrogen-xhigh"),
      "Gemini Carbon": canonicalModelName("Gemini Carbon"),
      "Gemini Argon (Low)": canonicalModelName("Gemini Argon (Low)"),
      "claude-sonnet-5-5-low": canonicalModelName("claude-sonnet-5-5-low"),
      "claude-opus-5-5-xhigh": canonicalModelName("claude-opus-5-5-xhigh"),
      "gemini-4-argon-trial": canonicalModelName("gemini-4-argon-trial"),
      "gemini-9-xenon-tiered-medium": canonicalModelName("gemini-9-xenon-tiered-medium"),
      "claude-haiku-4-5-high": canonicalModelName("claude-haiku-4-5-high"),
      model_placeholder_m417: canonicalModelName("model_placeholder_m417"),
      parahelium: canonicalModelName("parahelium"),
      "evil-model": canonicalModelName("evil-model"),
    };
    record(
      "canonicalModelName folds effort and trial variants into the base model and keeps other names",
      canonical["gemini-helium"] === "gemini-helium" &&
        canonical["gemini-helium-xhigh"] === "gemini-helium" &&
        canonical["Gemini Helium (High)"] === "gemini-helium" &&
        canonical["gemini-4-hydrogen"] === "gemini-4-hydrogen" &&
        canonical["gemini-4-hydrogen-tiered-high"] === "gemini-4-hydrogen" &&
        canonical["Gemini 4 Neon (Low)"] === "gemini-4-neon" &&
        canonical["Gemini Neon (High)"] === "gemini-4-neon" &&
        canonical["gemini-hydrogen-xhigh"] === "gemini-4-hydrogen" &&
        canonical["Gemini Carbon"] === "gemini-4-carbon" &&
        canonical["Gemini Argon (Low)"] === "gemini-4-argon" &&
        canonical["claude-sonnet-5-5-low"] === "claude-sonnet-5.5" &&
        canonical["claude-opus-5-5-xhigh"] === "claude-opus-5.5" &&
        canonical["gemini-4-argon-trial"] === "gemini-4-argon" &&
        canonical["gemini-9-xenon-tiered-medium"] === "gemini-9-xenon" &&
        canonical["claude-haiku-4-5-high"] === "claude-haiku-4.5" &&
        canonical.model_placeholder_m417 === "model_placeholder_m417" &&
        canonical.parahelium === "parahelium" &&
        canonical["evil-model"] === "evil-model",
      JSON.stringify(canonical)
    );

    record(
      "formatUsageModelName title-cases Gemini/Claude IDs and keeps custom keys",
      formatUsageModelName("gemini-helium") === "Gemini Helium" &&
        formatUsageModelName("gemini-4-hydrogen") === "Gemini 4 Hydrogen" &&
        formatUsageModelName("gemini-4-argon") === "Gemini 4 Argon" &&
        formatUsageModelName("claude-opus-5.5") === "Claude Opus 5.5" &&
        formatUsageModelName("claude-sonnet-5.5") === "Claude Sonnet 5.5" &&
        formatUsageModelName("evil-model") === "evil-model"
    );

    // Effort and trial variants of one model share a row in the Models card,
    // each priced on its own; usage without a model name gets no row but still
    // counts toward the shares.
    const variantHome = path.join(root, "variant-home");
    const variantInstall = path.join(root, "variant-install");
    fs.mkdirSync(variantInstall, { recursive: true });
    fs.writeFileSync(path.join(variantInstall, "statusline.config.json"), "{}");
    setConfigDir(variantInstall);
    clearUsageCache();
    makeConversationDb(path.join(conversations(variantHome), "variants.db"), {
      gens: [
        // gemini-4-hydrogen (m525 -> 1525), no effort in the name: $0.225
        generator({ input: 100_000, output: 10_000, id: "v1", modelId: 1525 }, at(1)),
        // The same model with the effort agy recorded in the name: $0.225
        generator({ input: 100_000, output: 10_000, id: "v2" }, at(1), [], {
          model: "gemini-4-hydrogen-tiered-high",
        }),
        // claude-sonnet-5.5 at low effort: $0.30
        generator({ input: 100_000, output: 10_000, id: "v3" }, at(1), [], {
          model: "claude-sonnet-5-5-low",
        }),
        // A trial of Gemini 4 Argon, which Google retired: no row
        generator({ input: 20_000, output: 2_000, id: "v4" }, at(1), [], {
          model: "gemini-4-argon-trial",
        }),
        // Gemini 3.8 Flash, retired too: no row
        generator({ input: 5_000, output: 500, id: "v6" }, at(1), [], {
          model: "gemini-3-8-flash",
        }),
        // An id agy-powerline has no name for (1417 -> m417): no row
        generator({ input: 10_000, output: 1_000, id: "v5", modelId: 1417 }, at(1)),
      ],
      mtime: at(1),
    });
    const variantSummary = inHome(variantHome, () =>
      collectUsageSummary(cfgUtc, { days: 7, now: NOW })
    );
    setConfigDir(costInstall);
    clearUsageCache();
    let variantText;
    try {
      setActiveDepth("none");
      variantText = formatUsageSummary(variantSummary, { ascii: true, width: 80 });
    } finally {
      setActiveDepth(prevDepth);
    }
    const variantRows = Object.fromEntries(variantSummary.models.map((row) => [row.model, row]));
    record(
      "usage Models card merges effort and trial variants into one row per base model and hides unnamed and retired models",
      variantSummary.models.map((row) => row.model).join(",") ===
        "gemini-4-hydrogen,claude-sonnet-5.5" &&
        // Retired models' tokens still count in the totals...
        variantSummary.totals.today.total === 368_500 &&
        // ...but not in the shares: 220K of the 341K left, unnamed usage
        // included.
        approx(variantRows["gemini-4-hydrogen"].share, 64.5) &&
        variantRows["gemini-4-hydrogen"].total === 220_000 &&
        approx(variantRows["gemini-4-hydrogen"].estimatedUsd, 0.45) &&
        approx(variantRows["claude-sonnet-5.5"].estimatedUsd, 0.3) &&
        /Gemini 4 Hydrogen\s+220\.0K/.test(variantText) &&
        /Claude Sonnet 5\.5\s+110\.0K/.test(variantText) &&
        !/tiered|trial|placeholder|unknown|m417|argon|flash|\b(low|high)\b/i.test(variantText),
      `${JSON.stringify(variantSummary.models)}\n${variantText}`
    );

    // Cache savings, weekly/monthly rollups, activity stats/streaks, heatmap,
    // and CSV export.
    const multiDaySummary = inHome(costHome, () =>
      collectUsageSummary(
        {
          ...cfgUtc,
          pricing: { ...tierPricing, "evil-model": { input: 10, output: 50, cached: 1 } },
        },
        { days: 30, now: NOW }
      )
    );
    const heatSummary = inHome(costHome, () =>
      collectUsageSummary(cfgUtc, { days: 7, heatmapDays: 90, now: NOW })
    );
    let heatSummaryText;
    try {
      setActiveDepth("none");
      heatSummaryText = formatUsageSummary(heatSummary, { width: 84 });
    } finally {
      setActiveDepth(prevDepth);
    }
    record(
      "collectUsageSummary adds a fixed 90-day heatmap apart from the breakdown window",
      heatSummary.daily.length === 7 &&
        heatSummary.heatmapDays === 90 &&
        heatSummary.heatmap.length === 90 &&
        heatSummary.heatmap.reduce((acc, row) => acc + row.total, 0) ===
          heatSummary.totals.month.total &&
        /─ Activity heatmap ─/.test(heatSummaryText) &&
        !/Less|More|across \d+ active/.test(heatSummaryText) &&
        /Usage breakdown \(7 days\)/.test(heatSummaryText) &&
        ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].every((d) =>
          new RegExp(`\\b${d} `).test(heatSummaryText)
        ),
      `${heatSummary.heatmap?.length}\n${heatSummaryText}`
    );
    const weeklyRollup = rollupDaily(multiDaySummary.daily, "weekly");
    const monthlyRollup = rollupDaily(multiDaySummary.daily, "monthly");
    const actStats = computeActivityStats([
      { date: "2026-10-14", total: 100, estimatedUsd: 1 },
      { date: "2026-10-15", total: 200, estimatedUsd: 2 },
      { date: "2026-10-16", total: 0, estimatedUsd: 0 },
      { date: "2026-10-17", total: 300, estimatedUsd: 3 },
      { date: "2026-10-18", total: 0, estimatedUsd: 0 },
    ]);
    let weeklyText;
    let monthlyText;
    let heatmapAsciiText;
    try {
      setActiveDepth("none");
      weeklyText = formatUsageSummary(multiDaySummary, {
        view: "weekly",
        ascii: true,
        width: 84,
      });
      monthlyText = formatUsageSummary(multiDaySummary, {
        view: "monthly",
        ascii: true,
        width: 84,
      });
      heatmapAsciiText = formatUsageSummary(multiDaySummary, {
        view: "heatmap",
        ascii: true,
        width: 84,
      });
    } finally {
      setActiveDepth(prevDepth);
    }
    const dailyCsv = formatUsageCsv(multiDaySummary, { view: "daily" });
    const monthlyCsv = formatUsageCsv(multiDaySummary, { view: "monthly" });
    record(
      "usage computes cache savings, ISO weekly/monthly rollups, streaks, heatmap, and CSV",
      // 100K cached tokens on gemini-4-hydrogen: 50K base ($1.50 - $0.075) + 50K >200K ($3.00 - $0.15) = $0.21375
      cliCostSummary.totals.today.cacheSavingsUsd > 0 &&
        !cliCostText.includes("saved ~$") &&
        weeklyRollup.length >= 4 &&
        weeklyRollup.every((r) => /^\d{4}-W\d{2}$/.test(r.period)) &&
        monthlyRollup.length >= 2 &&
        monthlyRollup.every((r) => /^\d{4}-\d{2}$/.test(r.period)) &&
        actStats.activeDays === 3 &&
        actStats.avgTokens === 200 &&
        actStats.longestStreak === 2 &&
        actStats.currentStreak === 1 &&
        /Usage breakdown \(30 days\)/.test(weeklyText) &&
        /Usage breakdown \(30 days\)/.test(monthlyText) &&
        /Models \(30 days\)/.test(weeklyText) &&
        /Activity heatmap/.test(heatmapAsciiText) &&
        !/[^\x00-\x7f]/.test(heatmapAsciiText) &&
        dailyCsv.startsWith(
          "date,total,input,output,cached,cache_hit_pct,estimated_usd,cache_savings_usd\n"
        ) &&
        monthlyCsv.startsWith("month,total,input,output,cached,"),
      JSON.stringify({
        saved: cliCostSummary.totals.today.cacheSavingsUsd,
        weekly: weeklyRollup.length,
        monthly: monthlyRollup.length,
        actStats,
      })
    );

    // Graceful legacy v1/v3 -> v4 cache migration and corrupt entry rejection.
    const cacheFileCost = path.join(costInstall, USAGE_CACHE_NAME);
    const parsedV4 = JSON.parse(fs.readFileSync(cacheFileCost, "utf8"));
    const v1Files = {};
    for (const [k, entry] of Object.entries(parsedV4.files)) {
      v1Files[k] = {
        mtimeMs: entry.mtimeMs,
        size: entry.size,
        days: { "2026-10-18": { input: 1, output: 1 } },
      };
    }
    fs.writeFileSync(cacheFileCost, JSON.stringify({ tz: "UTC", files: v1Files }));
    clearUsageCache();
    const opensBeforeMigration = stats.opens;
    const v1Preview = inHome(costHome, () =>
      render(config({ pricing: tierPricing }, [{ id: "costToday" }]), false)
    );
    const opensAfterPreview = stats.opens;
    const v1Upgraded = inHome(costHome, () =>
      render(config({ pricing: tierPricing }, [{ id: "costToday" }]), true)
    );
    const opensAfterUpgrade = stats.opens;
    clearUsageCache();
    const v4Steady = inHome(costHome, () =>
      render(config({ pricing: tierPricing }, [{ id: "costToday" }]), true)
    );
    const opensAfterSteady = stats.opens;

    // A scan cut short (here by the file limit) leaves the cache incomplete:
    // the day totals hide rather than show a total that is too low, until a
    // refresh reads every conversation.
    const partialCache = { v: CACHE_VERSION, tz: "UTC", files: {} };
    inHome(costHome, () => refresh(partialCache, 30, { maxFiles: 1 }));
    saveCache(cacheFileCost, partialCache);
    clearUsageCache();
    const dayWidgets = [{ id: "costToday" }, { id: "tokensMonth" }];
    const partialPreview = inHome(costHome, () =>
      render(config({ pricing: tierPricing }, dayWidgets), false)
    );
    const partialLive = inHome(costHome, () =>
      render(config({ pricing: tierPricing }, dayWidgets), true)
    );
    record(
      "a scan cut short hides the day totals until every conversation is read",
      partialCache.complete === false &&
        Object.keys(partialCache.files).length === 1 &&
        !/Today:|30d:/.test(partialPreview) &&
        partialLive.includes("Today: ~$4.63") &&
        partialLive.includes("30d:") &&
        readCache(cacheFileCost).complete === true,
      `${partialPreview} | ${partialLive}`
    );

    // Corrupt request entries in v4 cache are dropped cleanly.
    const corruptCacheFile = path.join(costInstall, "corrupt-usage-cache.json");
    fs.writeFileSync(
      corruptCacheFile,
      JSON.stringify({
        v: CACHE_VERSION,
        tz: "UTC",
        complete: true,
        files: {
          "0123456789abcdef": {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["bad\x1b"],
            reqs: [[NOW, 0, 1, 1, 0, 0, ""]],
          },
          fedcba9876543210: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["ok"],
            reqs: [[NOW, 0, -5, 1, 0, 0, ""]],
          },
          1111111111111111: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["ok"],
            reqs: [[NOW, 0, 10, 5, 0, 0, "0123456789abcdef"]],
          },
        },
      })
    );
    const cleanedCache = readCache(corruptCacheFile);
    record(
      "legacy .usage-cache.json hides in previews without opening DBs, upgrades to v4 on live refresh, caches steadily, and drops corrupt entries",
      // A cache from before v4 can't say it was fully read.
      !v1Preview.includes("Today:") &&
        opensAfterPreview === opensBeforeMigration &&
        v1Upgraded.includes("Today: ~$4.63") &&
        opensAfterUpgrade > opensAfterPreview &&
        v4Steady.includes("Today: ~$4.63") &&
        opensAfterSteady === opensAfterUpgrade &&
        cleanedCache.complete === false &&
        Object.keys(cleanedCache.files).length === 1 &&
        Boolean(cleanedCache.files["1111111111111111"]),
      JSON.stringify({
        v1Preview,
        opensBeforeMigration,
        opensAfterPreview,
        opensAfterUpgrade,
        opensAfterSteady,
        cleanedKeys: Object.keys(cleanedCache.files),
      })
    );

    // >200K tier regression: decided per request from that request's own prompt
    // (input + cached + cache creation), strictly above 200,000, never from
    // conversation or daily totals. Output tokens never count toward the prompt.
    const tierBelow = { input: 150_000, cached: 49_999, output: 10_000 };
    const tierAt = { input: 150_000, cached: 40_000, cacheCreate: 10_000, output: 10_000 };
    const tierAbove = { input: 150_000, cached: 40_000, cacheCreate: 10_001, output: 10_000 };
    const unitBucket = {};
    for (const req of [tierBelow, tierAt, tierAbove, { input: 150_000 }, { input: 150_000 }]) {
      addRequestToBucket(unitBucket, { cached: 0, cacheCreate: 0, output: 0, ...req });
    }
    const expectedTierBucket = {
      input: 600_000,
      cached: 89_999,
      cacheCreate: 10_000,
      output: 20_000,
      inputGt: 150_000,
      cachedGt: 40_000,
      cacheCreateGt: 10_001,
      outputGt: 10_000,
    };
    const sameBucket = (a, b) =>
      Object.keys(a).length === Object.keys(b).length &&
      Object.entries(b).every(([k, v]) => a[k] === v);
    const proRates = TIER_RATES;
    const costBelow = estimateBucketCost(
      { input: 150_000, cached: 49_999, output: 10_000 },
      proRates
    );
    const costAt = estimateBucketCost(
      { input: 150_000, cached: 40_000, cacheCreate: 10_000, output: 10_000 },
      proRates
    );
    const costAbove = estimateBucketCost(
      { inputGt: 150_000, cachedGt: 40_000, cacheCreateGt: 10_001, outputGt: 10_000 },
      proRates
    );
    const scaledOverride = normalizePricingOverrides({
      "tier-model": { input: 2, output: 12, cached: 0.2, inputGt: 4, outputGt: 18 },
    });
    const thresholdIssues = pricingIssues({
      pricing: { "tier-model": { input: 2, output: 12, threshold: 100_000 } },
    });
    record(
      ">200K tier is chosen per request from input + cached + cache creation (below/at/above 200K)",
      promptTokens(tierBelow) === 199_999 &&
        !isLongContextRequest(tierBelow) &&
        promptTokens(tierAt) === 200_000 &&
        !isLongContextRequest(tierAt) &&
        promptTokens(tierAbove) === 200_001 &&
        isLongContextRequest(tierAbove) &&
        // Cache reads alone can cross the tier; output never does.
        isLongContextRequest({ input: 1_000, cached: 199_001 }) &&
        isLongContextRequest({ input: 1_000, cacheCreate: 199_001 }) &&
        !isLongContextRequest({ input: 199_999, output: 5_000_000 }) &&
        // 600K of base-tier prompts summed in one bucket stay at base rates.
        sameBucket(unitBucket, expectedTierBucket) &&
        approx(costBelow, (150_000 * 2 + 49_999 * 0.2 + 10_000 * 12) / 1e6) &&
        approx(costAt, (160_000 * 2 + 40_000 * 0.2 + 10_000 * 12) / 1e6) &&
        approx(costAbove, (160_001 * 4 + 40_000 * 0.4 + 10_000 * 18) / 1e6) &&
        approx(scaledOverride["tier-model"].cachedGt, 0.4) &&
        !("threshold" in scaledOverride["tier-model"]) &&
        thresholdIssues.length === 1 &&
        /threshold \(not configurable/.test(thresholdIssues[0]),
      JSON.stringify({ unitBucket, costBelow, costAt, costAbove, thresholdIssues })
    );

    // Same boundaries end to end through the SQLite reader: the at-200K request is
    // also in `steps` under the same ID (merged, not summed into 400K), and two
    // 150K requests in one conversation (300K together) stay at base rates.
    const tierHome = path.join(root, "tier-home");
    const tierDir = conversations(tierHome);
    const tierInstall = path.join(root, "tier-install");
    fs.mkdirSync(tierInstall, { recursive: true });
    fs.writeFileSync(path.join(tierInstall, "statusline.config.json"), "{}");
    setConfigDir(tierInstall);
    clearUsageCache();
    const pro = { modelId: 1525 }; // model_placeholder_m525 -> gemini-4-hydrogen -> tierPricing
    makeConversationDb(path.join(tierDir, "tier-boundary.db"), {
      gens: [
        generator({ ...tierBelow, id: "t-below", ...pro }, at(3)),
        generator({ ...tierAt, id: "t-at", ...pro }, at(2)),
        generator({ ...tierAbove, id: "t-above", ...pro }, at(2)),
        generator({ input: 150_000, id: "t-small-1", ...pro }, at(1)),
        generator({ input: 150_000, id: "t-small-2", ...pro }, at(1)),
      ],
      steps: [step({ ...tierAt, id: "t-at" }, at(2), pro)],
      mtime: at(1),
    });
    const tierOut = inHome(tierHome, () =>
      render(config({ pricing: tierPricing }, [{ id: "costToday" }]))
    );
    const tierCache = readCache(path.join(tierInstall, USAGE_CACHE_NAME));
    const tierModelBucket = sumModels(tierCache, recentDays(NOW, 1, "UTC")).models?.[
      "gemini-4-hydrogen"
    ];
    const expectedTierUsd =
      (600_000 * 2 + 10_000 * 2 + 89_999 * 0.2 + 20_000 * 12) / 1e6 +
      (160_001 * 4 + 40_000 * 0.4 + 10_000 * 18) / 1e6;
    record(
      "conversation reader buckets >200K tier per request: below/at stay base, above is tiered, totals never tier",
      Boolean(tierModelBucket) &&
        sameBucket(tierModelBucket, expectedTierBucket) &&
        approx(
          estimateModelsCost({ "gemini-4-hydrogen": tierModelBucket }, tierPricing),
          expectedTierUsd
        ) &&
        tierOut.includes(`Today: ~$${expectedTierUsd.toFixed(2)}`),
      JSON.stringify({ tierOut, tierModelBucket, expectedTierUsd })
    );

    // cacheWrite and cacheWriteGt overrides (including >200K scaling).
    const writeScaled = normalizePricingOverrides({
      "write-scaled": {
        input: 2,
        output: 10,
        cached: 0.1,
        cacheWrite: 2.5,
        inputGt: 4,
        outputGt: 15,
      },
      "write-explicit": {
        input: 2,
        output: 10,
        cached: 0.1,
        cacheWrite: 2.5,
        inputGt: 4,
        outputGt: 15,
        cacheWriteGt: 6.0,
      },
    });
    const writeScaledCost = estimateBucketCost(
      { cacheCreate: 1_000_000, cacheCreateGt: 1_000_000 },
      writeScaled["write-scaled"]
    );
    const writeExplicitCost = estimateBucketCost(
      { cacheCreate: 1_000_000, cacheCreateGt: 1_000_000 },
      writeScaled["write-explicit"]
    );
    record(
      "cacheWrite overrides bill base and >200K cache writes and scale omitted cacheWriteGt by inputGt / input",
      approx(writeScaled["write-scaled"].cacheWriteGt, 5.0) &&
        approx(writeScaledCost, 7.5) &&
        approx(writeExplicitCost, 8.5),
      JSON.stringify({ writeScaled, writeScaledCost, writeExplicitCost })
    );

    // Dated Carbon pricing across Nov 30 ($2/$10/$0.10) and Dec 1 ($4/$20/$0.20) in
    // statusline cost widgets, quota-cycle cost, and CLI usage summary.
    const dec1Now = Date.parse("2026-12-01T15:00:00.000Z");
    const nov30Ts = Date.parse("2026-11-30T12:00:00.000Z");
    const dec1Ts = Date.parse("2026-12-01T12:00:00.000Z");
    const carbonHome = path.join(root, "carbon-dated-home");
    const carbonDir = conversations(carbonHome);
    const carbonInstall = path.join(root, "carbon-dated-install");
    fs.mkdirSync(carbonInstall, { recursive: true });
    fs.writeFileSync(path.join(carbonInstall, "statusline.config.json"), "{}");
    setConfigDir(carbonInstall);
    clearUsageCache();

    makeConversationDb(path.join(carbonDir, "nov30.db"), {
      gens: [
        generator(
          { input: 1_000_000, cached: 500_000, output: 100_000, id: "nov30-1" },
          nov30Ts,
          [],
          { model: "Gemini 4 Carbon (Medium)" }
        ),
      ],
      mtime: nov30Ts,
    });
    makeConversationDb(path.join(carbonDir, "dec1.db"), {
      gens: [
        generator(
          { input: 1_000_000, cached: 500_000, output: 100_000, id: "dec1-1" },
          dec1Ts,
          [],
          { model: "Gemini 4 Carbon (Medium)" }
        ),
      ],
      mtime: dec1Ts,
    });
    const inDec1 = (fn) => {
      const realNow = Date.now;
      const env = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
      Date.now = () => dec1Now;
      process.env.HOME = carbonHome;
      process.env.USERPROFILE = carbonHome;
      try {
        return fn();
      } finally {
        Date.now = realNow;
        for (const [k, v] of Object.entries(env)) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
      }
    };
    const dec1Config = (widgets) => ({
      ...cfgUtc,
      widgets,
    });
    const dec1Payload = {
      ...sampleData(),
      model: { id: "Gemini 4 Carbon (Medium)", display_name: "Gemini 4 Carbon (Medium)" },
      quota: {
        "gemini-weekly": {
          remaining_fraction: 0.5,
          reset_time: new Date(dec1Now + 3 * DAY).toISOString(),
          reset_in_seconds: (3 * DAY) / 1000,
        },
      },
    };
    const carbonBar = inDec1(() =>
      renderPayload(
        dec1Payload,
        dec1Config([{ id: "costToday" }, { id: "costWeek" }, { id: "costCycle" }])
      )
    );
    const carbonSummary = inDec1(() => collectUsageSummary(cfgUtc, { days: 7, now: dec1Now }));
    const carbonDays = Object.fromEntries(carbonSummary.daily.map((d) => [d.date, d.estimatedUsd]));
    record(
      "dated Carbon pricing bills Nov 30 at $2/$10/$0.10 and Dec 1 at $4/$20/$0.20 across widgets, cycle, and CLI usage",
      carbonBar.includes("Today: ~$6.10") &&
        carbonBar.includes("7d: ~$9.15") &&
        carbonBar.includes("Cycle: ~$9.15") &&
        approx(carbonSummary.totals.today.estimatedUsd, 6.1) &&
        approx(carbonSummary.totals.week.estimatedUsd, 9.15) &&
        approx(carbonDays["2026-11-30"], 3.05) &&
        approx(carbonDays["2026-12-01"], 6.1) &&
        approx(carbonSummary.models[0].estimatedUsd, 9.15),
      JSON.stringify({
        carbonBar,
        totals: carbonSummary.totals,
        carbonDays,
        models: carbonSummary.models,
      })
    );
    // Model identifiers are untrusted keys; special property names must not
    // mutate object prototypes or make the v2 cache reject its own 32-bucket output.
    const unsafeHome = path.join(root, "unsafe-model-home");
    const unsafeDir = conversations(unsafeHome);
    const unsafeInstall = path.join(root, "unsafe-model-install");
    fs.mkdirSync(unsafeInstall, { recursive: true });
    fs.writeFileSync(path.join(unsafeInstall, "statusline.config.json"), "{}");
    setConfigDir(unsafeInstall);
    clearUsageCache();

    const unsafeModels = [
      "__proto__",
      "constructor",
      "toString",
      "valueOf",
      ...Array.from({ length: 36 }, (_, index) => `unlisted-model-${index}`),
    ];
    makeConversationDb(path.join(unsafeDir, "unsafe-models.db"), {
      gens: unsafeModels.map((model, index) =>
        generator({ input: 100, output: 10, id: `unsafe-${index}` }, at(1), [], { model })
      ),
      mtime: at(1),
    });
    const objectPrototypeBefore = Object.getOwnPropertyNames(Object.prototype).sort().join("|");
    const unsafeOutput = inHome(unsafeHome, () => render(config({}, [{ id: "costToday" }])));
    const objectPrototypeAfter = Object.getOwnPropertyNames(Object.prototype).sort().join("|");
    const unsafeCacheFile = path.join(unsafeInstall, USAGE_CACHE_NAME);
    const unsafeCache = readCache(unsafeCacheFile);
    const unsafeEntries = Object.values(unsafeCache.files);
    const unsafeToday = recentDays(NOW, 1, "UTC");
    const unsafeModelBuckets = sumModels(unsafeCache, unsafeToday).models;
    const unsafeModelNames = Object.keys(unsafeModelBuckets || {});
    const unsafeInputSum = sum(unsafeCache, unsafeToday).input;
    const protoPricing = normalizePricingOverrides(
      JSON.parse('{"__proto__":{"input":1,"output":2}}')
    );
    const opensBeforeCacheReuse = stats.opens;
    clearUsageCache();
    const unsafeCachedOutput = inHome(unsafeHome, () => render(config({}, [{ id: "costToday" }])));
    const opensAfterCacheReuse = stats.opens;
    record(
      "untrusted model keys are prototype-safe and overflow keeps the cache within 32 model buckets",
      objectPrototypeBefore === objectPrototypeAfter &&
        unsafeOutput.includes("Today: ~$") &&
        unsafeCachedOutput.includes("Today: ~$") &&
        unsafeEntries.length === 1 &&
        unsafeEntries[0].reqs.length === unsafeModels.length &&
        unsafeModelNames.length === 32 &&
        ["__proto__", "constructor", "tostring", "valueof", "unknown"].every((name) =>
          Object.hasOwn(unsafeModelBuckets, name)
        ) &&
        unsafeInputSum === unsafeModels.length * 100 &&
        Object.getPrototypeOf(protoPricing) === null &&
        Object.hasOwn(protoPricing, "__proto__") &&
        opensAfterCacheReuse === opensBeforeCacheReuse,
      JSON.stringify({
        bucketCount: unsafeModelNames.length,
        specialKeysPreserved: ["__proto__", "constructor", "tostring", "valueof"].every((name) =>
          Object.hasOwn(unsafeModelBuckets || {}, name)
        ),
        overflowBucket: Object.hasOwn(unsafeModelBuckets || {}, "unknown"),
        prototypeUnchanged: objectPrototypeBefore === objectPrototypeAfter,
        cacheReused: opensAfterCacheReuse === opensBeforeCacheReuse,
      })
    );

    // Cycle widgets use the active weekly quota reset_time, not a rolling
    // seven-day window. A half-hour boundary proves that request timestamps
    // are filtered by each request's exact UTC epoch ms.
    const cycleHome = path.join(root, "cycle-home");
    const cycleDir = conversations(cycleHome);
    const cycleInstall = path.join(root, "cycle-install");
    fs.mkdirSync(cycleInstall, { recursive: true });
    fs.writeFileSync(path.join(cycleInstall, "statusline.config.json"), "{}");
    setConfigDir(cycleInstall);
    clearUsageCache();

    const cycleStartMs = NOW - 3 * DAY + 30 * 60 * 1000;
    const cycleResetMs = cycleStartMs + 7 * DAY;
    makeConversationDb(path.join(cycleDir, "cycle.db"), {
      gens: [
        generator({ input: 100, output: 10, id: "before-cycle" }, cycleStartMs - 1000, [], {
          model: "cycle-model",
        }),
        generator({ input: 200, output: 20, id: "at-cycle" }, cycleStartMs, [], {
          model: "cycle-model",
        }),
        generator({ input: 300, output: 30, id: "inside-cycle" }, cycleStartMs + 3600000, [], {
          model: "cycle-model",
        }),
        generator({ input: 400, output: 40, id: "now-cycle" }, NOW, [], {
          model: "cycle-model",
        }),
        generator({ input: 500, output: 50, id: "future-cycle" }, NOW + 1000, [], {
          model: "cycle-model",
        }),
      ],
      mtime: at(1),
    });

    const cyclePayload = {
      ...sampleData(),
      model: { id: "Gemini 4 Hydrogen", display_name: "Gemini 4 Hydrogen" },
      quota: {
        "gemini-weekly": {
          remaining_fraction: 0.5,
          reset_time: new Date(cycleResetMs).toISOString(),
          reset_in_seconds: 4 * 86400 + 1800,
        },
        "3p-weekly": {
          remaining_fraction: 0.01,
          reset_time: new Date(NOW + 3 * DAY + 30 * 60 * 1000).toISOString(),
          reset_in_seconds: 3 * 86400 + 1800,
        },
      },
    };
    const cycleConfig = config(
      {
        pricing: { "cycle-model": { input: 10, output: 20, cached: 1 } },
      },
      [{ id: "tokensCycle", split: true }, { id: "costCycle" }]
    );
    const cycleOut = inHome(cycleHome, () => renderPayload(cyclePayload, cycleConfig));
    const cycleCacheFile = path.join(cycleInstall, USAGE_CACHE_NAME);
    const cycleCache = readCache(cycleCacheFile);
    const cycleEntries = Object.values(cycleCache.files);
    const cycleEntry = cycleEntries[0];
    const cycleReqs = cycleEntry?.reqs;
    const cycleTotals = sumCycle(cycleCache, cycleStartMs, NOW, cycleConfig.pricing);
    const cycleTokens = cycleTotals?.tokens;
    const cycleCost = cycleTotals?.cost?.totalUsd;
    const cycleFields = new Set(
      [
        ...editFields({ id: "tokensCycle", budget: 1000 }),
        ...editFields({ id: "costCycle", budget: 5 }),
      ].map((field) => field.key)
    );
    record(
      "tokensCycle and costCycle use the exact selected 7-day reset boundary and cache request timestamps",
      resolveCycleWindow(cyclePayload, "auto", NOW)?.bucket === "gemini-weekly" &&
        cycleTokens?.input === 900 &&
        cycleTokens?.output === 90 &&
        approx(cycleCost, 0.0108) &&
        cycleCache.complete === true &&
        sumCycle({ ...cycleCache, complete: false }, cycleStartMs, NOW, cycleConfig.pricing) ===
          null &&
        JSON.parse(fs.readFileSync(cycleCacheFile, "utf8")).v === CACHE_VERSION &&
        validEntry(cycleEntry) &&
        cycleOut.includes("Cycle") &&
        cycleOut.includes("900") &&
        cycleOut.includes("~$0.01") &&
        ["bucket", "budget", "split", "overage", "budgetMode", "showAbove"].every((key) =>
          cycleFields.has(key)
        ),
      JSON.stringify({
        cycleOut,
        cycleTokens,
        cycleCost,
        reqs: cycleReqs?.length ?? 0,
      })
    );

    // Auto picks the matching quota family for the active model; explicit
    // selectors are deterministic, and stale/missing/far-future resets hide.
    const claudePayload = {
      ...cyclePayload,
      model: { id: "Claude Sonnet", display_name: "Claude Sonnet" },
    };
    const noResetPayload = { ...cyclePayload, quota: {} };
    const badResetPayload = {
      ...cyclePayload,
      quota: {
        "gemini-weekly": {
          remaining_fraction: 0.5,
          reset_time: "not-a-date",
          reset_in_seconds: 3600,
        },
      },
    };
    const staleResetPayload = {
      ...cyclePayload,
      quota: {
        "gemini-weekly": {
          remaining_fraction: 0.5,
          reset_time: new Date(NOW - 1000).toISOString(),
          reset_in_seconds: 0,
        },
      },
    };
    const tooFarPayload = {
      ...cyclePayload,
      quota: {
        "gemini-weekly": {
          remaining_fraction: 0.5,
          reset_time: new Date(NOW + 367 * DAY).toISOString(),
          reset_in_seconds: 367 * 86400,
        },
      },
    };
    const hiddenCycle = inHome(cycleHome, () =>
      renderPayload(noResetPayload, config({}, [{ id: "tokensCycle" }]), false)
    );
    record(
      "cycle bucket auto/explicit selection and invalid reset_time handling",
      resolveCycleWindow(claudePayload, "auto", NOW)?.bucket === "3p-weekly" &&
        resolveCycleWindow(claudePayload, "gemini-weekly", NOW)?.bucket === "gemini-weekly" &&
        resolveCycleWindow(claudePayload, "unknown-bucket", NOW)?.bucket === "3p-weekly" &&
        resolveCycleWindow(cyclePayload, "3p-weekly", NOW)?.bucket === "3p-weekly" &&
        resolveCycleWindow(noResetPayload, "auto", NOW) === null &&
        resolveCycleWindow(badResetPayload, "auto", NOW) === null &&
        resolveCycleWindow(staleResetPayload, "auto", NOW) === null &&
        resolveCycleWindow(tooFarPayload, "auto", NOW) === null &&
        !hiddenCycle.includes("Cycle"),
      JSON.stringify({
        gemini: resolveCycleWindow(cyclePayload, "auto", NOW)?.bucket,
        thirdParty: resolveCycleWindow(claudePayload, "auto", NOW)?.bucket,
        hiddenWithoutReset: !hiddenCycle.includes("Cycle"),
      })
    );

    // The cached request history survives clock.timeZone changes without
    // reopening DBs and a preview without a reset never degrades into a rolling 7-day total.
    const laCycleOut = inHome(cycleHome, () =>
      renderPayload(
        cyclePayload,
        config({ clock: { timeZone: "America/Los_Angeles" }, pricing: cycleConfig.pricing }, [
          { id: "tokensCycle", split: true },
        ])
      )
    );
    record(
      "quota-cycle totals are independent of clock.timeZone",
      laCycleOut.includes("Cycle") && laCycleOut.includes("900"),
      laCycleOut
    );

    // A database that can't be opened is left out, as in the daily totals,
    // and must not hide the cycle on every refresh.
    const cycleBadDb = path.join(cycleDir, "corrupt.db");
    fs.writeFileSync(cycleBadDb, "not a database at all");
    fs.utimesSync(cycleBadDb, new Date(at(1)), new Date(at(1)));
    const badKey = crypto.createHash("sha256").update(cycleBadDb).digest("hex").slice(0, 16);
    const legacyCycleCache = JSON.parse(fs.readFileSync(cycleCacheFile, "utf8"));
    legacyCycleCache.files[badKey] = { mtimeMs: 1, size: 1, days: {} };
    fs.writeFileSync(cycleCacheFile, JSON.stringify(legacyCycleCache));
    clearUsageCache();
    const unreadableOuts = [1, 2].map(() =>
      inHome(cycleHome, () => renderPayload(cyclePayload, cycleConfig))
    );
    const unreadableCache = readCache(cycleCacheFile);
    record(
      "an unreadable database or a legacy entry doesn't hide the cycle",
      unreadableOuts.every((out) => out.includes("Cycle") && out.includes("900")) &&
        unreadableCache.complete === true &&
        !unreadableCache.files[badKey],
      JSON.stringify({ unreadableOuts, complete: unreadableCache.complete })
    );

    // Cross-file deduplication for forked agy conversations (#427).
    const forkHome = path.join(root, "fork-home");
    const forkDir = conversations(forkHome);
    const forkInstall = path.join(root, "fork-install");
    fs.mkdirSync(forkInstall, { recursive: true });
    fs.writeFileSync(path.join(forkInstall, "statusline.config.json"), "{}");
    setConfigDir(forkInstall);
    clearUsageCache();

    const forkModel = { model: "gemini-4-hydrogen" };
    const sharedReq = { input: 10_000, output: 1_000, cached: 5_000, id: "fork-shared-r1" };
    const sharedTs = at(2);
    makeConversationDb(path.join(forkDir, "orig.db"), {
      gens: [generator(sharedReq, sharedTs, [], forkModel)],
      mtime: at(1),
    });
    makeConversationDb(path.join(forkDir, "fork-1.db"), {
      gens: [generator(sharedReq, sharedTs, [], forkModel)],
      mtime: at(1),
    });
    const forkAllWidgets = [
      { id: "tokensToday" },
      { id: "tokensWeek" },
      { id: "tokensMonth" },
      { id: "costToday" },
      { id: "costWeek" },
      { id: "costMonth" },
      { id: "tokensCycle" },
      { id: "costCycle" },
    ];
    const forkCycleWin = {
      tokensCycle: { startMs: NOW - 3 * DAY, endMs: NOW },
      costCycle: { startMs: NOW - 3 * DAY, endMs: NOW },
    };
    const forkCfg = config({}, forkAllWidgets);
    const twoDbRes = inHome(forkHome, () =>
      resolveUsage(forkCfg, { read: true, cycleWindows: forkCycleWin })
    );
    // Expected USD: 10K * $1.50/M + 1K * $7.50/M + 5K * $0.075/M = 0.015 + 0.0075 + 0.000375 = 0.022875
    const expectedOneUsd = 0.022875;
    record(
      "two DBs holding the same response count it once across resolveUsage period, cost, and cycle widgets",
      twoDbRes?.today?.input === 10_000 &&
        twoDbRes?.today?.output === 1_000 &&
        twoDbRes?.week?.input === 10_000 &&
        twoDbRes?.month?.input === 10_000 &&
        approx(twoDbRes?.costToday?.totalUsd, expectedOneUsd) &&
        approx(twoDbRes?.costWeek?.totalUsd, expectedOneUsd) &&
        approx(twoDbRes?.costMonth?.totalUsd, expectedOneUsd) &&
        twoDbRes?.cycle?.input === 10_000 &&
        twoDbRes?.cycle?.output === 1_000 &&
        approx(twoDbRes?.costCycle?.totalUsd, expectedOneUsd),
      JSON.stringify(twoDbRes)
    );

    // 3 DBs sharing the same response: still counted once.
    makeConversationDb(path.join(forkDir, "fork-2.db"), {
      gens: [generator(sharedReq, sharedTs, [], forkModel)],
      mtime: at(1),
    });
    const threeDbRes = inHome(forkHome, () =>
      resolveUsage(forkCfg, { read: true, cycleWindows: forkCycleWin })
    );
    record(
      "three DBs sharing the same response count it once",
      threeDbRes?.today?.input === 10_000 &&
        threeDbRes?.today?.output === 1_000 &&
        approx(threeDbRes?.costToday?.totalUsd, expectedOneUsd) &&
        threeDbRes?.cycle?.input === 10_000,
      JSON.stringify(threeDbRes)
    );

    const forkCacheFile = path.join(forkInstall, USAGE_CACHE_NAME);
    const resetDb = (file, opts) => {
      fs.rmSync(file, { force: true });
      fs.rmSync(forkCacheFile, { force: true });
      makeConversationDb(file, opts);
    };

    // Divergent fork turns: A has r1 + r2, fork B has r1 + r2 + r3, A gains r4 -> totals = r1+r2+r3+r4.
    fs.rmSync(path.join(forkDir, "fork-2.db"), { force: true });
    const r1 = { input: 1000, output: 100, cached: 500, id: "div-r1" };
    const r2 = { input: 2000, output: 200, id: "div-r2" };
    const r3 = { input: 3000, output: 300, id: "div-r3" };
    const r4 = { input: 4000, output: 400, id: "div-r4" };
    resetDb(path.join(forkDir, "orig.db"), {
      gens: [
        generator(r1, at(5), [], forkModel),
        generator(r2, at(4), [], forkModel),
        generator(r4, at(1), [], forkModel),
      ],
      mtime: at(1),
    });
    resetDb(path.join(forkDir, "fork-1.db"), {
      gens: [
        generator(r1, at(5), [], forkModel),
        generator(r2, at(4), [], forkModel),
        generator(r3, at(2), [], forkModel),
      ],
      mtime: at(2),
    });
    clearUsageCache();
    const divRes = inHome(forkHome, () =>
      resolveUsage(forkCfg, { read: true, cycleWindows: forkCycleWin })
    );
    record(
      "divergent forks after branching count shared turns once and unique turns in each branch",
      divRes?.today?.input === 10_000 &&
        divRes?.today?.output === 1_000 &&
        divRes?.cycle?.input === 10_000 &&
        divRes?.cycle?.output === 1_000,
      JSON.stringify(divRes)
    );

    // Deleting original or fork leaves the remaining conversation's copy counted once.
    fs.rmSync(path.join(forkDir, "orig.db"), { force: true });
    const afterOrigDeleted = inHome(forkHome, () =>
      resolveUsage(forkCfg, { read: true, cycleWindows: forkCycleWin })
    );
    // Recreate orig (r1, r2 only) and delete fork-1 -> counts r1 + r2 once.
    resetDb(path.join(forkDir, "orig.db"), {
      gens: [generator(r1, at(5), [], forkModel), generator(r2, at(4), [], forkModel)],
      mtime: at(3),
    });
    fs.rmSync(path.join(forkDir, "fork-1.db"), { force: true });
    const afterForkDeleted = inHome(forkHome, () =>
      resolveUsage(forkCfg, { read: true, cycleWindows: forkCycleWin })
    );
    record(
      "deleting the original keeps the fork copy counted once, and deleting the fork keeps the original once",
      afterOrigDeleted?.today?.input === 6_000 &&
        afterOrigDeleted?.today?.output === 600 &&
        afterForkDeleted?.today?.input === 3_000 &&
        afterForkDeleted?.today?.output === 300,
      JSON.stringify({ afterOrigDeleted, afterForkDeleted })
    );

    // Same id with different counts/timestamps/model resolution across two DBs:
    // merged with max per field, earliest timestamp, and resolved model wins.
    resetDb(path.join(forkDir, "orig.db"), {
      gens: [
        generator(
          { input: 1000, output: 500, cached: 100, cacheCreate: 50, id: "merge-id-1" },
          at(2)
        ),
      ],
      mtime: at(1),
    });
    resetDb(path.join(forkDir, "fork-1.db"), {
      gens: [
        generator(
          { input: 2000, output: 300, cached: 400, cacheCreate: 20, id: "merge-id-1" },
          at(4),
          [],
          { model: "gemini-4-neon" }
        ),
      ],
      mtime: at(1),
    });
    clearUsageCache();
    const mergedRes = inHome(forkHome, () =>
      resolveUsage(forkCfg, { read: true, cycleWindows: forkCycleWin })
    );
    const mergedCache = readCache(path.join(forkInstall, USAGE_CACHE_NAME));
    const mergedModels = sumModels(mergedCache, recentDays(NOW, 1, "UTC")).models;
    const mergedCycle = sumCycle(mergedCache, at(5), at(3));
    record(
      "same response ID across DBs merges with max per field, earliest timestamp, and resolved model",
      mergedRes?.today?.input === 2000 &&
        mergedRes?.today?.output === 500 &&
        mergedModels["gemini-4-neon"]?.input === 2000 &&
        mergedModels["gemini-4-neon"]?.output === 500 &&
        mergedModels["gemini-4-neon"]?.cached === 400 &&
        mergedModels["gemini-4-neon"]?.cacheCreate === 50 &&
        mergedCycle?.tokens?.input === 2000,
      JSON.stringify({ mergedRes, mergedModels, mergedCycle })
    );

    // Known limitation: responses without an ID (idHash === "") cannot be
    // matched across forked DBs and are counted in each database.
    resetDb(path.join(forkDir, "orig.db"), {
      gens: [generator({ input: 700, output: 70 }, at(2), [], forkModel)],
      mtime: at(1),
    });
    resetDb(path.join(forkDir, "fork-1.db"), {
      gens: [generator({ input: 700, output: 70 }, at(2), [], forkModel)],
      mtime: at(1),
    });
    clearUsageCache();
    const noIdRes = inHome(forkHome, () => resolveUsage(forkCfg, { read: true }));
    record(
      "known limitation: responses without an ID in two DBs are counted in each",
      noIdRes?.today?.input === 1400 && noIdRes?.today?.output === 140,
      JSON.stringify(noIdRes)
    );

    // collectUsageSummary (CLI `usage`) + buildQuotaReport cycle summary deduplicate across forks,
    // and saved .usage-cache.json contains no raw response IDs (only 16-char SHA-256 hex hashes).
    const cliForkSummary = inHome(forkHome, () => {
      resetDb(path.join(forkDir, "orig.db"), {
        gens: [
          generator(
            { input: 100_000, output: 10_000, cached: 50_000, id: "secret-resp-id-alpha" },
            at(3),
            [],
            { model: "gemini-4-hydrogen" }
          ),
          generator(
            { input: 20_000, output: 2_000, id: "secret-resp-id-beta" },
            NOW - 2 * DAY,
            [],
            { model: "claude-opus-5.5" }
          ),
        ],
        mtime: at(1),
      });
      resetDb(path.join(forkDir, "fork-1.db"), {
        gens: [
          generator(
            { input: 100_000, output: 10_000, cached: 50_000, id: "secret-resp-id-alpha" },
            at(3),
            [],
            { model: "gemini-4-hydrogen" }
          ),
          generator(
            { input: 20_000, output: 2_000, id: "secret-resp-id-beta" },
            NOW - 2 * DAY,
            [],
            { model: "claude-opus-5.5" }
          ),
          generator({ input: 10_000, output: 1_000, id: "secret-resp-id-gamma" }, at(1), [], {
            model: "gemini-4-hydrogen",
          }),
        ],
        mtime: at(1),
      });
      clearUsageCache();
      return collectUsageSummary(cfgUtc, { days: 7, now: NOW });
    });
    const forkQuotaReport = buildQuotaReport(
      cliForkSummary,
      {
        ok: true,
        fetchedAt: new Date(NOW).toISOString(),
        buckets: {
          "gemini-weekly": {
            group: "gemini",
            window: "weekly",
            remaining_fraction: 0.5,
            reset_time: new Date(NOW + 4 * DAY).toISOString(),
            reset_in_seconds: 4 * 86400,
          },
        },
      },
      cfgUtc,
      NOW
    );
    const forkCacheRaw = fs.readFileSync(forkCacheFile, "utf8");
    const forkCacheObj = JSON.parse(forkCacheRaw);
    const forkHashes = Object.values(forkCacheObj.files).flatMap((entry) =>
      entry.reqs.map((req) => req[6])
    );
    const cliForkModels = Object.fromEntries(cliForkSummary.models.map((m) => [m.model, m]));
    const todayRow = cliForkSummary.daily.find((d) => d.date === "2026-10-18");
    const twoDaysRow = cliForkSummary.daily.find((d) => d.date === "2026-10-16");
    record(
      "collectUsageSummary totals, daily, models, and cycle summary count forked responses once and cache hashes only",
      cliForkSummary.totals.today.input === 110_000 &&
        cliForkSummary.totals.today.output === 11_000 &&
        cliForkSummary.totals.week.input === 130_000 &&
        cliForkSummary.totals.week.output === 13_000 &&
        todayRow?.total === 121_000 &&
        twoDaysRow?.total === 22_000 &&
        cliForkModels["gemini-4-hydrogen"]?.total === 121_000 &&
        cliForkModels["claude-opus-5.5"]?.total === 22_000 &&
        forkQuotaReport.cycle?.total === 143_000 &&
        !forkCacheRaw.includes("secret-resp-id") &&
        forkHashes.length === 5 &&
        forkHashes.every((h) => /^[0-9a-f]{16}$/.test(h)),
      JSON.stringify({
        totals: cliForkSummary.totals,
        models: cliForkSummary.models,
        cycle: forkQuotaReport.cycle,
      })
    );

    // v3 cache migration: a v3 cache on disk triggers a clean re-read without throwing.
    const v3Cache = {
      v: 3,
      tz: "UTC",
      complete: true,
      hourlyComplete: true,
      files: {
        "0123456789abcdef": {
          mtimeMs: 1,
          size: 1,
          days: { "2026-10-18": { input: 999, output: 999, models: {} } },
          hours: { 497868: [[at(2), "gemini-4-hydrogen", 999, 999, 0, 0]] },
        },
      },
    };
    fs.writeFileSync(forkCacheFile, JSON.stringify(v3Cache));
    clearUsageCache();
    const v3Preview = inHome(forkHome, () => resolveUsage(forkCfg, { read: false }));
    const v3Migrated = inHome(forkHome, () => resolveUsage(forkCfg, { read: true }));
    record(
      "a v3 cache on disk is treated as cold, re-reads cleanly, and computes deduplicated v4 totals",
      v3Preview?.today === null &&
        v3Migrated?.today?.input === 110_000 &&
        v3Migrated?.today?.output === 11_000 &&
        JSON.parse(fs.readFileSync(forkCacheFile, "utf8")).v === CACHE_VERSION,
      JSON.stringify({ v3Preview, v3Migrated })
    );

    // Tampered cache entries (wrong tuple length, bad idHash, negative counts, oversized array) are dropped.
    const tamperedFile = path.join(forkInstall, "tampered-usage-cache.json");
    const validTuple = [at(2), 0, 100, 10, 0, 0, "0123456789abcdef"];
    fs.writeFileSync(
      tamperedFile,
      JSON.stringify({
        v: CACHE_VERSION,
        tz: "UTC",
        complete: true,
        files: {
          1111111111111111: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["a"],
            reqs: [[at(2), 0, 1, 1, 0, 0]],
          }, // length 6
          2222222222222222: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["a"],
            reqs: [[at(2), 0, 1, 1, 0, 0, "not-16-hex"]],
          },
          3333333333333333: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["a"],
            reqs: [[at(2), 0, 1, -1, 0, 0, ""]],
          },
          4444444444444444: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["gemini-4-hydrogen"],
            reqs: Array.from({ length: MAX_REQS_PER_FILE + 1 }, () => validTuple),
          },
          5555555555555555: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["gemini-4-hydrogen"],
            reqs: [validTuple],
          },
        },
      })
    );
    const tamperedParsed = readCache(tamperedFile);
    record(
      "tampered cache drops wrong tuple length, bad hash, negative count, and oversized array",
      tamperedParsed.complete === false &&
        Object.keys(tamperedParsed.files).length === 1 &&
        Boolean(tamperedParsed.files["5555555555555555"]),
      JSON.stringify(Object.keys(tamperedParsed.files))
    );

    // Incremental refresh + clock.timeZone change: 0 DB opens on unchanged files,
    // and changing clock.timeZone opens 0 DBs while keeping totals visible.
    clearUsageCache();
    inHome(forkHome, () => resolveUsage(forkCfg, { read: true }));
    const opensBeforeIncremental = stats.opens;
    clearUsageCache();
    const steadyRes = inHome(forkHome, () => resolveUsage(forkCfg, { read: true }));
    const opensAfterSteadyFork = stats.opens;
    clearUsageCache();
    const laForkRes = inHome(forkHome, () =>
      resolveUsage({ ...forkCfg, clock: { timeZone: "America/Los_Angeles" } }, { read: true })
    );
    const opensAfterTzChange = stats.opens;
    record(
      "warm refresh and clock.timeZone change open zero databases and keep totals visible",
      opensAfterSteadyFork === opensBeforeIncremental &&
        opensAfterTzChange === opensBeforeIncremental &&
        steadyRes?.today?.input === 110_000 &&
        laForkRes?.today?.input === 110_000 &&
        laForkRes?.week?.input === 130_000,
      JSON.stringify({
        opensDeltaSteady: opensAfterSteadyFork - opensBeforeIncremental,
        opensDeltaTz: opensAfterTzChange - opensBeforeIncremental,
        steadyRes,
        laForkRes,
      })
    );

    // Coverage horizon, no partial windows, per-file model table, and PR-head v4 rejection.
    const horizonHome = path.join(root, "horizon-home");
    const horizonInstall = path.join(root, "horizon-install");
    const horizonDir = path.join(horizonHome, ".gemini", "antigravity-cli", "conversations");
    fs.mkdirSync(horizonDir, { recursive: true });
    fs.mkdirSync(horizonInstall, { recursive: true });
    fs.writeFileSync(path.join(horizonInstall, "statusline.config.json"), "{}");
    setConfigDir(horizonInstall);

    resetDb(path.join(horizonDir, "conv-a.db"), {
      gens: [
        generator({ input: 1000, output: 100, id: "horizon-today" }, at(1), [], {
          model: "gemini-4-hydrogen",
        }),
        generator({ input: 2000, output: 200, id: "horizon-10d" }, NOW - 10 * DAY, [], {
          model: "gemini-4-hydrogen",
        }),
        generator({ input: 3000, output: 300, id: "horizon-25d" }, NOW - 25 * DAY, [], {
          model: "claude-opus-5.5",
        }),
      ],
      mtime: at(1),
    });
    resetDb(path.join(horizonDir, "conv-fork.db"), {
      gens: [
        generator({ input: 2000, output: 200, id: "horizon-10d" }, NOW - 10 * DAY, [], {
          model: "gemini-4-hydrogen",
        }),
        generator({ input: 500, output: 50, id: "horizon-fork-today" }, NOW - 1800000, [], {
          model: "gemini-4-hydrogen",
        }),
      ],
      mtime: NOW - 1800000,
    });
    resetDb(path.join(horizonDir, "conv-old.db"), {
      gens: [
        generator({ input: 4000, output: 400, id: "horizon-old-10d" }, NOW - 10 * DAY, [], {
          model: "gemini-4-hydrogen",
        }),
      ],
      mtime: NOW - 10 * DAY,
    });

    const horizonCacheFile = path.join(horizonInstall, USAGE_CACHE_NAME);
    const todayCfg = config({}, [{ id: "costToday" }]);
    const monthCfg = config({}, [{ id: "costToday" }, { id: "tokensMonth" }, { id: "costMonth" }]);
    clearUsageCache();
    const horizonToday = inHome(horizonHome, () => resolveUsage(todayCfg, { read: true }));
    const savedTodayCache = JSON.parse(fs.readFileSync(horizonCacheFile, "utf8"));
    const cachedTodayEntries = Object.values(savedTodayCache.files);
    const cachedTodayReqs = cachedTodayEntries.flatMap((e) => e.reqs);

    clearUsageCache();
    const horizonPreview = inHome(horizonHome, () => resolveUsage(monthCfg, { read: false }));
    const previewCoversMonth = coversWindow(readCache(horizonCacheFile), NOW - 30 * DAY);
    const previewCycle = sumCycle(readCache(horizonCacheFile), NOW - 10 * DAY, NOW);

    clearUsageCache();
    const opensBeforeCliHorizon = stats.opens;
    const cli30 = inHome(horizonHome, () => collectUsageSummary(todayCfg, { days: 30, now: NOW }));
    const cli30Opens = stats.opens - opensBeforeCliHorizon;
    const cliSavedCache = JSON.parse(fs.readFileSync(horizonCacheFile, "utf8"));

    clearUsageCache();
    const opensBeforeWideRuntime = stats.opens;
    const runtimeMonthAfterCli = inHome(horizonHome, () =>
      resolveUsage(config({}, [{ id: "tokensMonth" }]), { read: true })
    );
    const runtimeTodayAfterCli = inHome(horizonHome, () => resolveUsage(todayCfg, { read: true }));
    const runtimeOpensAfterCli = stats.opens - opensBeforeWideRuntime;

    record(
      "coverage horizon retains only needed days on bar, hides uncovered preview windows, and re-reads widened entries cleanly",
      cachedTodayEntries.length === 2 &&
        cachedTodayEntries.every((e) => e.from === NOW - 2 * DAY) &&
        cachedTodayReqs.length === 2 &&
        cachedTodayReqs.every((req) => req[0] >= NOW - 2 * DAY) &&
        horizonToday?.today?.input === 1500 &&
        horizonPreview?.today?.input === 1500 &&
        horizonPreview?.costToday !== null &&
        horizonPreview?.week === null &&
        horizonPreview?.costWeek === null &&
        horizonPreview?.month === null &&
        horizonPreview?.costMonth === null &&
        previewCoversMonth === false &&
        previewCycle === null &&
        cli30Opens === 3 &&
        cli30.meta.truncated === false &&
        cli30.totals.today.input === 1500 &&
        cli30.totals.month.input === 10500 &&
        cli30.totals.month.output === 1050 &&
        runtimeOpensAfterCli === 0 &&
        runtimeMonthAfterCli?.month?.input === 10500 &&
        runtimeTodayAfterCli?.today?.input === 1500,
      JSON.stringify({
        cachedTodayEntries: cachedTodayEntries.length,
        cachedTodayReqs: cachedTodayReqs.length,
        horizonPreview,
        previewCoversMonth,
        cli30Opens,
        cli30Totals: cli30.totals,
        runtimeOpensAfterCli,
      })
    );

    const cliSavedEntries = Object.values(cliSavedCache.files);
    const badModelFile = path.join(horizonInstall, "bad-models-cache.json");
    fs.writeFileSync(
      badModelFile,
      JSON.stringify({
        v: CACHE_VERSION,
        tz: "UTC",
        complete: true,
        files: {
          1000000000000001: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["a"],
            reqs: [[NOW, -1, 1, 1, 0, 0, ""]],
          },
          1000000000000002: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["a"],
            reqs: [[NOW, 1, 1, 1, 0, 0, ""]],
          },
          1000000000000003: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["a"],
            reqs: [[NOW, 0.5, 1, 1, 0, 0, ""]],
          },
          1000000000000004: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["a"],
            reqs: [[NOW, "a", 1, 1, 0, 0, ""]],
          },
          1000000000000005: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: [""],
            reqs: [[NOW, 0, 1, 1, 0, 0, ""]],
          },
          1000000000000006: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["bad\x1b"],
            reqs: [[NOW, 0, 1, 1, 0, 0, ""]],
          },
          1000000000000007: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: Array.from({ length: MAX_MODELS_PER_FILE + 1 }, (_, i) => `m${i}`),
            reqs: [[NOW, 0, 1, 1, 0, 0, ""]],
          },
          1000000000000008: {
            mtimeMs: 1,
            size: 1,
            from: -1,
            models: ["a"],
            reqs: [[NOW, 0, 1, 1, 0, 0, ""]],
          },
          ffffffffffffffff: {
            mtimeMs: 1,
            size: 1,
            from: 0,
            models: ["a"],
            reqs: [[NOW, 0, 1, 1, 0, 0, ""]],
          },
        },
      })
    );
    const badModelParsed = readCache(badModelFile);
    record(
      "model table stores unique names per file with integer indexes and drops tampered tables/indexes",
      cliSavedEntries.length === 3 &&
        cliSavedEntries.every(
          (entry) =>
            Array.isArray(entry.models) &&
            entry.models.length > 0 &&
            new Set(entry.models).size === entry.models.length &&
            entry.reqs.every(
              (req) => Number.isSafeInteger(req[1]) && req[1] >= 0 && req[1] < entry.models.length
            )
        ) &&
        badModelParsed.complete === false &&
        Object.keys(badModelParsed.files).length === 1 &&
        Boolean(badModelParsed.files.ffffffffffffffff),
      JSON.stringify({
        cliSavedEntries: cliSavedEntries.length,
        keptKeys: Object.keys(badModelParsed.files),
      })
    );

    // PR-head v4 cache (no from, no models, model names inside tuples) is rejected cleanly and re-read.
    fs.writeFileSync(
      horizonCacheFile,
      JSON.stringify({
        v: CACHE_VERSION,
        tz: "UTC",
        complete: true,
        files: {
          "0123456789abcdef": {
            mtimeMs: 1,
            size: 1,
            reqs: [[at(1), "gemini-4-hydrogen", 999, 999, 0, 0, "0123456789abcdef"]],
          },
        },
      })
    );
    clearUsageCache();
    const prHeadParsed = readCache(horizonCacheFile);
    const prHeadPreview = inHome(horizonHome, () => resolveUsage(todayCfg, { read: false }));
    const prHeadMigrated = inHome(horizonHome, () => resolveUsage(todayCfg, { read: true }));
    const prHeadRewritten = JSON.parse(fs.readFileSync(horizonCacheFile, "utf8"));
    record(
      "PR-head v4 cache format is rejected cleanly and re-read into model-table format",
      prHeadParsed.complete === false &&
        Object.keys(prHeadParsed.files).length === 0 &&
        prHeadPreview?.today === null &&
        prHeadMigrated?.today?.input === 1500 &&
        Object.values(prHeadRewritten.files).every(
          (entry) =>
            Number.isSafeInteger(entry.from) &&
            Array.isArray(entry.models) &&
            entry.reqs.every((req) => Number.isSafeInteger(req[1]))
        ),
      JSON.stringify({ prHeadPreview, prHeadMigrated })
    );

    // Size guard: with a 30-day bar (horizon filtering + per-file model table),
    // the serialized cache stays well under 45 bytes per dataset row (measured
    // ~22.15 B/row on this 9x300 subset and ~21.8 B/row on 30x700; main's daily
    // buckets use ~34 B/row on 30x700 while PR head b34dfe2's 156d per-tuple
    // format with inline model strings used ~68 B/row).
    const sizeHome = path.join(root, "size-home");
    const sizeInstall = path.join(root, "size-install");
    const sizeConvDir = conversations(sizeHome);
    fs.mkdirSync(sizeConvDir, { recursive: true });
    fs.mkdirSync(sizeInstall, { recursive: true });
    fs.writeFileSync(path.join(sizeInstall, "statusline.config.json"), "{}");
    setConfigDir(sizeInstall);
    const sizeDataset = makeHeavyUsageDataset(sizeConvDir, NOW, { dbCount: 9, rowsPerDb: 300 });
    clearUsageCache();
    const sizeRes = inHome(sizeHome, () =>
      resolveUsage(
        config({}, [
          { id: "tokensToday" },
          { id: "tokensWeek" },
          { id: "tokensMonth" },
          { id: "costToday" },
          { id: "costWeek" },
          { id: "costMonth" },
        ]),
        { read: true }
      )
    );
    const sizeBytes = fs.statSync(path.join(sizeInstall, USAGE_CACHE_NAME)).size;
    const bytesPerRow = sizeBytes / sizeDataset.totalRows;
    record(
      "serialized cache stays under 45 bytes per dataset row on a multi-month forked workload",
      sizeRes?.month?.input > 0 && bytesPerRow < 45,
      JSON.stringify({ sizeBytes, totalRows: sizeDataset.totalRows, bytesPerRow })
    );
  } catch (err) {
    record("usage suite ran without errors", false, String(err.stack || err));
  } finally {
    setConfigDir(previousConfigDir);
    clearUsageCache();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

module.exports = { run, makeConversationDb, makeHeavyUsageDataset, generator };
