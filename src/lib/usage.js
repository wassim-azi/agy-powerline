// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Tokens used today, over the last 7 days, and over the last 30 days, for the
// tokensToday, tokensWeek, and tokensMonth widgets. agy keeps each conversation
// in a SQLite database of its own; only the usage numbers, response IDs (to drop
// duplicates) and timestamps are read from it, never a message, a model prompt or a name.
// The field numbers and the way duplicates are dropped follow ccusage's
// Antigravity adapter (MIT, rust/adapters/antigravity/src/parser.rs).

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { logWarning } = require("./log");
const { writeFileAtomic, PRIVATE_FILE_MODE } = require("./paths");
const {
  MAX_MODEL_KEY_LEN,
  isLongContextRequest,
  isResolvedModel,
  resolveEntryModel,
  normalizePricingOverrides,
  estimateModelsCost,
  estimateModelsCacheSavings,
} = require("./pricing");

const USAGE_CACHE_NAME = ".usage-cache.json";
const CACHE_VERSION = 4;
// Reading databases stops for this refresh past this budget; the cache keeps
// the totals and the rest is read on the next refresh.
const READ_BUDGET_MS = 100;
const DAY_MS = 86400000;
const HOUR_MS = 3600000;
// Cap per-file model table and request array lengths so a tampered cache
// cannot blow up memory or validation time.
const MAX_MODELS_PER_FILE = 256;
const MAX_REQS_PER_FILE = 100000;
// How many days back each widget looks, today included.
const USAGE_PERIODS = {
  tokensToday: 1,
  tokensWeek: 7,
  tokensMonth: 30,
  tokensCycle: 7,
  costToday: 1,
  costWeek: 7,
  costMonth: 30,
  costCycle: 7,
};
// A gen_metadata row carries the conversation so far, so the newest row of a
// long conversation passes 4 MB (6 MB seen). Decoding only takes subarrays of
// the blob SQLite already loaded; this cap just bounds a corrupt length.
const MAX_BLOB_BYTES = 64 * 1024 * 1024;
const MAX_DEPTH = 8;
const MAX_MODELS_PER_DAY = 32;
const MODEL_BUCKET_KEYS = [
  "input",
  "output",
  "cached",
  "cacheCreate",
  "inputGt",
  "outputGt",
  "cachedGt",
  "cacheCreateGt",
];
const HEX_16 = /^[0-9a-f]{16}$/;

// Database opens, so tests can check that unchanged files aren't read again.
const stats = { opens: 0 };
let memoryCache = null;
let sqlite;
const dedupeMemo = new WeakMap();
const dayIndexMemo = new WeakMap();

// node:sqlite is built into Node 22.13 / 23.4 and newer. Node 22 prints an
// ExperimentalWarning on stderr when it loads, which must not reach the bar's
// stderr: that one warning is swallowed while it loads, every other one goes on.
function loadSqlite() {
  if (sqlite !== undefined) {
    return sqlite;
  }
  const emitWarning = process.emitWarning;
  process.emitWarning = function (warning, ...rest) {
    const type = typeof rest[0] === "string" ? rest[0] : rest[0]?.type;
    const name = type || warning?.name;
    if (name === "ExperimentalWarning" && /sqlite/i.test(String(warning?.message ?? warning))) {
      return undefined;
    }
    return emitWarning.call(this, warning, ...rest);
  };
  try {
    sqlite = require("node:sqlite");
  } catch {
    sqlite = null;
  } finally {
    process.emitWarning = emitWarning;
  }
  return sqlite;
}

function usageAvailable() {
  return Boolean(loadSqlite()?.DatabaseSync);
}

// A minimal protobuf reader: varints and length-delimited fields, fixed-width
// fields skipped. Truncated or oversized input, groups and nesting deeper
// than MAX_DEPTH throw; readDatabase then leaves out that row only.
function readVarint(buf, pos) {
  let value = 0;
  for (let shift = 0; shift < 64; shift += 7) {
    if (pos >= buf.length) {
      throw new Error("truncated varint");
    }
    const byte = buf[pos++];
    value += (byte & 0x7f) * 2 ** shift;
    if (byte < 0x80) {
      return [value, pos];
    }
  }
  throw new Error("varint too long");
}

function decodeMessage(buf, depth = 0) {
  if (depth > MAX_DEPTH) {
    throw new Error("message nested too deep");
  }
  if (!(buf instanceof Uint8Array) || buf.length > MAX_BLOB_BYTES) {
    throw new Error("not a protobuf message");
  }
  const fields = new Map();
  let pos = 0;
  while (pos < buf.length) {
    let key;
    [key, pos] = readVarint(buf, pos);
    const field = Math.floor(key / 8);
    const wire = key % 8;
    let value;
    if (wire === 0) {
      [value, pos] = readVarint(buf, pos);
    } else if (wire === 2) {
      let length;
      [length, pos] = readVarint(buf, pos);
      if (pos + length > buf.length) {
        throw new Error("truncated field");
      }
      value = buf.subarray(pos, pos + length);
      pos += length;
    } else if (wire === 1 || wire === 5) {
      pos += wire === 1 ? 8 : 4;
      if (pos > buf.length) {
        throw new Error("truncated field");
      }
      continue;
    } else {
      throw new Error("unsupported wire type");
    }
    if (field < 1) {
      throw new Error("bad field number");
    }
    if (!fields.has(field)) {
      fields.set(field, []);
    }
    fields.get(field).push(value);
  }
  return { fields, depth };
}

function nested(msg, field) {
  return (msg?.fields.get(field) ?? [])
    .filter((value) => value instanceof Uint8Array)
    .map((value) => decodeMessage(value, msg.depth + 1));
}

function child(msg, field) {
  return nested(msg, field)[0] ?? null;
}

function number(msg, field) {
  const value = msg?.fields.get(field)?.[0];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function text(msg, field) {
  const value = msg?.fields.get(field)?.[0];
  return value instanceof Uint8Array ? Buffer.from(value).toString("utf8") : "";
}

// Timestamp message: 1 = seconds, 2 = nanoseconds.
function timestamp(msg) {
  const seconds = number(msg, 1);
  return seconds > 0 ? seconds * 1000 + Math.floor(number(msg, 2) / 1e6) : null;
}

// ModelUsage: 1 = model ID, 2 = input, 3 = total output, 4 = cache creation,
// 5 = cache read, 9 = reasoning (thoughts), 10 = visible output; 11, 12 and 7 =
// response, provider message and message IDs, the first one present names the response.
function usageEntry(msg, ts, rowModelId = 0, rowModelName = "") {
  if (!msg) {
    return null;
  }
  const input = number(msg, 2);
  const rawOutput = number(msg, 3);
  const cacheCreate = number(msg, 4);
  const cached = number(msg, 5);
  const reasoning = number(msg, 9);
  const visibleOutput = number(msg, 10);
  const output = Math.max(rawOutput, visibleOutput + reasoning);
  return {
    input,
    output,
    cached,
    cacheCreate,
    model: resolveEntryModel(number(msg, 1), rowModelId, rowModelName),
    id: text(msg, 11) || text(msg, 12) || text(msg, 7),
    ts,
  };
}

// Antigravity's retry_infos can mirror the primary attempt without a distinct ID.
// Dropping a single exact mirror avoids double-counting while keeping real retries.
function dropPrimaryMirror(primary, retries) {
  if (!primary) {
    return retries;
  }
  const idx = retries.findIndex(
    (retry) =>
      retry &&
      retry.input === primary.input &&
      retry.output === primary.output &&
      retry.cached === primary.cached &&
      retry.cacheCreate === primary.cacheCreate &&
      (!retry.id || retry.id === primary.id)
  );
  if (idx >= 0) {
    return [...retries.slice(0, idx), ...retries.slice(idx + 1)];
  }
  return retries;
}

// gen_metadata.data: GeneratorMetadata. 1 = chat-model message, whose 3 is
// model_id, 4 is usage, 17 are retries (each with its usage in 2), 9 is
// generation info (timestamp in 4), and 19 or 21 is the model name.
function generatorEntries(data) {
  const chat = child(decodeMessage(data), 1);
  const ts = timestamp(child(child(chat, 9), 4));
  const rowModelId = number(chat, 3);
  const rowModelName = text(chat, 19) || text(chat, 21);
  const primary = usageEntry(child(chat, 4), ts, rowModelId, rowModelName);
  const retries = dropPrimaryMirror(
    primary,
    nested(chat, 17).map((r) => usageEntry(child(r, 2), ts, rowModelId, rowModelName))
  );
  return [primary, ...retries];
}

// steps.metadata: CortexStepMetadata. 9 = usage, 28 = retries (usage in 2),
// 24 = model info (1 = model_id, 12 or 8 = model name), 8 or else 1 = timestamp.
function stepEntries(data) {
  const step = decodeMessage(data);
  const ts = timestamp(child(step, 8)) ?? timestamp(child(step, 1));
  const modelInfo = child(step, 24);
  const rowModelId = number(modelInfo, 1);
  const rowModelName = text(modelInfo, 12) || text(modelInfo, 8);
  const primary = usageEntry(child(step, 9), ts, rowModelId, rowModelName);
  const retries = dropPrimaryMirror(
    primary,
    nested(step, 28).map((r) => usageEntry(child(r, 2), ts, rowModelId, rowModelName))
  );
  return [primary, ...retries];
}

function blob(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (!(value instanceof Uint8Array)) {
    throw new Error("not a blob");
  }
  return value;
}

const dayFormats = new Map();
const dayHourCache = new Map();
const utcDayCache = new Map();

function formatDay(ms, timeZone = "") {
  if (!dayFormats.has(timeZone)) {
    dayFormats.set(
      timeZone,
      new Intl.DateTimeFormat("en-US", {
        timeZone: timeZone || undefined,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
    );
  }
  const parts = {};
  for (const part of dayFormats.get(timeZone).formatToParts(new Date(ms))) {
    parts[part.type] = part.value;
  }
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// "2026-10-18" for a moment, in the time zone given (the machine's own when "").
function dayKey(ms, timeZone = "") {
  if (timeZone === "UTC" || timeZone === "Etc/UTC") {
    const utcDay = Math.floor(ms / DAY_MS);
    let formatted = utcDayCache.get(utcDay);
    if (formatted === undefined) {
      formatted = new Date(utcDay * DAY_MS).toISOString().slice(0, 10);
      if (utcDayCache.size >= 4096) {
        utcDayCache.clear();
      }
      utcDayCache.set(utcDay, formatted);
    }
    return formatted;
  }
  const hour = Math.floor(ms / HOUR_MS);
  let byHour = dayHourCache.get(timeZone);
  if (!byHour) {
    byHour = new Map();
    dayHourCache.set(timeZone, byHour);
  }
  const cached = byHour.get(hour);
  if (cached !== undefined) {
    return cached;
  }
  const startDay = formatDay(hour * HOUR_MS, timeZone);
  const endDay = formatDay(hour * HOUR_MS + HOUR_MS - 1, timeZone);
  if (startDay === endDay) {
    if (byHour.size >= 8192) {
      byHour.clear();
    }
    byHour.set(hour, startDay);
    return startDay;
  }
  return formatDay(ms, timeZone);
}

// Today and the days before it, `count` in all. Half-day steps never skip a
// day, even across a daylight saving change.
function recentDays(now, count, timeZone) {
  const keys = new Set();
  for (let t = now; keys.size < count; t -= DAY_MS / 2) {
    keys.add(dayKey(t, timeZone));
  }
  return [...keys];
}

function addBucket(target, key, amount) {
  if (amount > 0) {
    target[key] = (target[key] ?? 0) + amount;
  }
}

// Adds one deduplicated model request to its day/model bucket. The >200K tier is
// decided here, once per request, from that request's own prompt; buckets only
// keep totals, so the choice can't be made again after merging.
function addRequestToBucket(bucket, request) {
  const suffix = isLongContextRequest(request) ? "Gt" : "";
  addBucket(bucket, `input${suffix}`, request.input);
  addBucket(bucket, `output${suffix}`, request.output);
  addBucket(bucket, `cached${suffix}`, request.cached);
  addBucket(bucket, `cacheCreate${suffix}`, request.cacheCreate);
}

function hashId(id) {
  return id ? crypto.createHash("sha256").update(id).digest("hex").slice(0, 16) : "";
}

// Deduplicated per-request tuples [ts, modelIndex, input, output, cached, cacheCreate, idHash]
// and per-file model table from one conversation database, keeping requests at or after fromMs.
function readDatabase(file, fallbackMs, fromMs = 0) {
  const db = new sqlite.DatabaseSync(file, { readOnly: true });
  stats.opens += 1;
  try {
    const tables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => row.name)
    );
    if (!tables.has("gen_metadata")) {
      throw new Error("no gen_metadata table");
    }

    // The conversation's own time, for rows that carry none.
    let conversationTs = null;
    if (tables.has("trajectory_metadata_blob")) {
      for (const row of db.prepare("SELECT data FROM trajectory_metadata_blob").all()) {
        const data = blob(row.data);
        conversationTs = (data && timestamp(child(decodeMessage(data), 2))) ?? conversationTs;
      }
    }

    // A row that can't be decoded is left out, not the whole conversation:
    // the rest of its usage still counts. Logged once per database, without
    // a path or ID.
    const entries = [];
    let badRows = 0;
    const readRows = (sql, column, parse) => {
      for (const row of db.prepare(sql).all()) {
        try {
          const data = blob(row[column]);
          if (data) {
            entries.push(...parse(data));
          }
        } catch {
          badRows += 1;
        }
      }
    };
    readRows("SELECT idx, data FROM gen_metadata ORDER BY idx ASC", "data", generatorEntries);
    if (tables.has("steps")) {
      readRows("SELECT idx, metadata FROM steps ORDER BY idx ASC", "metadata", stepEntries);
    }
    if (badRows > 0) {
      logWarning("USAGE_ROW_UNREADABLE");
    }

    // The same response can appear in both tables and among retries. Merge
    // matching IDs so complementary model/token metadata from either table is kept.
    const byId = new Map();
    const records = [];
    for (const entry of entries) {
      if (!entry || entry.input + entry.output + entry.cached + entry.cacheCreate <= 0) {
        continue;
      }
      if (entry.id && byId.has(entry.id)) {
        const prev = byId.get(entry.id);
        prev.input = Math.max(prev.input, entry.input);
        prev.output = Math.max(prev.output, entry.output);
        prev.cached = Math.max(prev.cached, entry.cached);
        prev.cacheCreate = Math.max(prev.cacheCreate, entry.cacheCreate);
        if (!isResolvedModel(prev.model) && isResolvedModel(entry.model)) {
          prev.model = entry.model;
        }
        if (entry.ts !== null && (prev.ts === null || entry.ts < prev.ts)) {
          prev.ts = entry.ts;
        }
        continue;
      }
      const record = { ...entry };
      records.push(record);
      if (entry.id) {
        byId.set(entry.id, record);
      }
    }

    const minTs = Number.isFinite(fromMs) ? Math.max(0, Math.floor(fromMs)) : 0;
    const models = [];
    const modelIndexes = new Map();
    const indexModel = (model) => {
      const existing = modelIndexes.get(model);
      if (existing !== undefined) {
        return existing;
      }
      const key =
        models.length < MAX_MODELS_PER_FILE - 1 || model === "unknown" ? model : "unknown";
      const fallback = modelIndexes.get(key);
      if (fallback !== undefined) {
        return fallback;
      }
      const idx = models.length;
      models.push(key);
      modelIndexes.set(key, idx);
      return idx;
    };

    const reqs = [];
    for (const rec of records) {
      const rawTs = rec.ts ?? conversationTs ?? fallbackMs;
      const ts = Number.isFinite(rawTs) ? Math.max(0, Math.floor(rawTs)) : 0;
      if (ts < minTs) {
        continue;
      }
      reqs.push([
        ts,
        indexModel(rec.model),
        rec.input,
        rec.output,
        rec.cached,
        rec.cacheCreate,
        hashId(rec.id),
      ]);
    }
    if (reqs.length > MAX_REQS_PER_FILE) {
      reqs.splice(0, reqs.length - MAX_REQS_PER_FILE);
    }
    return { models, reqs };
  } finally {
    db.close();
  }
}

function conversationsDir() {
  return path.join(os.homedir(), ".gemini", "antigravity-cli", "conversations");
}

// agy may still have recent writes in the -wal file next to the database.
function signature(file) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) {
      return null;
    }
    // agy keeps every conversation, so this runs for each one on every refresh:
    // a missing -wal file must not cost a thrown error, which doubles the time
    // on Windows.
    let wal;
    try {
      wal = fs.statSync(`${file}-wal`, { throwIfNoEntry: false });
    } catch {
      // Unreadable write-ahead log: count the database alone.
    }
    return wal
      ? { mtimeMs: Math.max(stat.mtimeMs, wal.mtimeMs), size: stat.size + wal.size }
      : { mtimeMs: stat.mtimeMs, size: stat.size };
  } catch {
    return null;
  }
}

// The file name is a conversation ID: the cache only keeps a hash of the path.
function fileKey(file) {
  return crypto.createHash("sha256").update(file).digest("hex").slice(0, 16);
}

// Only next to a real install's config, like the git caches.
function cachePath() {
  try {
    const { getConfigDir } = require("./config");
    const dir = getConfigDir();
    return dir && fs.existsSync(path.join(dir, "statusline.config.json"))
      ? path.join(dir, USAGE_CACHE_NAME)
      : null;
  } catch {
    return null;
  }
}

function hasNoControlChars(str) {
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c <= 0x1f || (c >= 0x7f && c <= 0x9f)) {
      return false;
    }
  }
  return true;
}

function isHex16(str) {
  if (str.length !== 16) {
    return false;
  }
  for (let i = 0; i < 16; i++) {
    const c = str.charCodeAt(i);
    if (!((c >= 48 && c <= 57) || (c >= 97 && c <= 102))) {
      return false;
    }
  }
  return true;
}

// Each entry holds { mtimeMs, size, from, models, reqs }, where reqs are
// [timestampMs, modelIndex, input, output, cached, cacheCreate, idHash].
// idHash is the first 16 hex chars of SHA-256 of the response ID, or "" when
// the response has no ID. No message, prompt, response ID or path is persisted.
function validEntry(entry) {
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
    return false;
  }
  if (
    !Number.isFinite(entry.mtimeMs) ||
    entry.mtimeMs < 0 ||
    !Number.isFinite(entry.size) ||
    entry.size < 0 ||
    !Number.isSafeInteger(entry.from) ||
    entry.from < 0
  ) {
    return false;
  }
  const models = entry.models;
  if (!Array.isArray(models) || models.length > MAX_MODELS_PER_FILE) {
    return false;
  }
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    if (
      typeof model !== "string" ||
      model.length === 0 ||
      model.length > MAX_MODEL_KEY_LEN ||
      !hasNoControlChars(model)
    ) {
      return false;
    }
  }
  const reqs = entry.reqs;
  if (!Array.isArray(reqs) || reqs.length > MAX_REQS_PER_FILE) {
    return false;
  }
  const modelCount = models.length;
  for (let i = 0; i < reqs.length; i++) {
    const req = reqs[i];
    if (!Array.isArray(req) || req.length !== 7) {
      return false;
    }
    const ts = req[0];
    const modelIdx = req[1];
    const input = req[2];
    const output = req[3];
    const cached = req[4];
    const cacheCreate = req[5];
    const idHash = req[6];
    if (
      !Number.isSafeInteger(ts) ||
      ts < 0 ||
      !Number.isSafeInteger(modelIdx) ||
      modelIdx < 0 ||
      modelIdx >= modelCount ||
      typeof input !== "number" ||
      !Number.isFinite(input) ||
      input < 0 ||
      input > 1e15 ||
      typeof output !== "number" ||
      !Number.isFinite(output) ||
      output < 0 ||
      output > 1e15 ||
      typeof cached !== "number" ||
      !Number.isFinite(cached) ||
      cached < 0 ||
      cached > 1e15 ||
      typeof cacheCreate !== "number" ||
      !Number.isFinite(cacheCreate) ||
      cacheCreate < 0 ||
      cacheCreate > 1e15 ||
      typeof idHash !== "string" ||
      (idHash !== "" && !isHex16(idHash))
    ) {
      return false;
    }
  }
  return true;
}

function coversWindow(cache, startMs) {
  if (cache?.complete !== true || !Number.isFinite(startMs)) {
    return false;
  }
  const files = cache.files;
  if (!files || typeof files !== "object" || Array.isArray(files)) {
    return false;
  }
  const neededFrom = Math.max(0, startMs);
  for (const entry of Object.values(files)) {
    if (!Number.isFinite(entry?.from) || entry.from > neededFrom) {
      return false;
    }
  }
  return true;
}

// The cache file can be edited or torn like any file: bad entries are dropped.
function readCache(file) {
  let data = memoryCache;
  if (file) {
    try {
      data = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      data = null;
    }
  }
  const currentVersion = data?.v === CACHE_VERSION;
  const hasFilesMap = Boolean(
    currentVersion && data?.files && typeof data.files === "object" && !Array.isArray(data.files)
  );
  const files = {};
  let rawCount = 0;
  let keptCount = 0;
  if (hasFilesMap) {
    for (const [key, entry] of Object.entries(data.files)) {
      rawCount += 1;
      if (HEX_16.test(key) && validEntry(entry)) {
        files[key] = entry;
        keptCount += 1;
      }
    }
  }
  return {
    v: currentVersion ? CACHE_VERSION : 1,
    tz: typeof data?.tz === "string" ? data.tz : "",
    files,
    complete: hasFilesMap && data?.complete === true && rawCount === keptCount,
  };
}

function saveCache(file, cache) {
  memoryCache = cache;
  if (!file) {
    return;
  }
  try {
    writeFileAtomic(file, JSON.stringify(cache), { mode: PRIVATE_FILE_MODE });
  } catch {
    // Best effort: the next refresh reads the databases again.
  }
}

// Reads the databases changed since the cache was written (or needing a wider
// history horizon), within the time budget. Returns whether the cache changed.
function refresh(cache, periodDays, options = {}) {
  const budgetMs = Number.isFinite(options.budgetMs) ? options.budgetMs : READ_BUDGET_MS;
  const force = options.force === true;
  const maxFiles = Number.isFinite(options.maxFiles) ? options.maxFiles : Infinity;
  const scanStats = options.scanStats || null;
  const previousComplete = cache.complete === true;
  const previousCacheVersion = cache.v;
  // False once the time budget or the file limit cuts the scan short: some
  // conversations are then missing or out of date, so totals would be low.
  let complete = true;

  let names;
  try {
    names = fs.readdirSync(conversationsDir());
  } catch {
    names = [];
  }

  const clockStart = Date.now();
  const now = Number.isFinite(options.now) ? options.now : clockStart;
  // A day of margin for time zones.
  const from = Math.max(0, Math.floor(now - (periodDays + 1) * DAY_MS));
  const cutoff = now - (periodDays + 1) * DAY_MS;
  const previousFileCount = Object.keys(cache.files).length;
  const files = {};
  let changed = false;
  let seen = 0;

  for (const name of names) {
    if (!name.endsWith(".db")) {
      continue;
    }
    const file = path.join(conversationsDir(), name);
    const sig = signature(file);
    if (!sig || sig.mtimeMs < cutoff) {
      continue;
    }
    const key = fileKey(file);
    const old = cache.files[key];
    if (seen >= maxFiles) {
      complete = false;
      if (scanStats) {
        scanStats.truncated = true;
      }
      if (old) {
        files[key] = old;
      }
      continue;
    }
    seen += 1;
    if (
      !force &&
      old &&
      old.mtimeMs === sig.mtimeMs &&
      old.size === sig.size &&
      Number.isSafeInteger(old.from) &&
      old.from <= from &&
      Array.isArray(old.models) &&
      Array.isArray(old.reqs)
    ) {
      files[key] = old;
      if (scanStats) {
        scanStats.cached += 1;
      }
      continue;
    }
    if (Date.now() - clockStart > budgetMs) {
      complete = false;
      if (scanStats) {
        scanStats.truncated = true;
      }
      if (old) {
        files[key] = old;
      }
      continue;
    }
    try {
      files[key] = { ...sig, from, ...readDatabase(file, sig.mtimeMs, from) };
      changed = true;
      if (scanStats) {
        scanStats.scanned += 1;
      }
    } catch (err) {
      // Busy, locked, not agy's format: skipped until it changes again, and
      // left out of every total like the daily ones. Only a scan cut short
      // (time budget or file limit) leaves the totals incomplete. No path or
      // ID in the log.
      const code = typeof err?.code === "string" && /^[A-Z_]{1,40}$/.test(err.code) ? err.code : "";
      logWarning("USAGE_DB_UNREADABLE", code ? { code } : {});
      if (scanStats) {
        scanStats.skipped += 1;
      }
      if (
        old &&
        Number.isSafeInteger(old.from) &&
        Array.isArray(old.models) &&
        Array.isArray(old.reqs)
      ) {
        files[key] = old;
      }
    }
  }

  cache.v = CACHE_VERSION;
  cache.files = files;
  cache.complete = complete;
  changed =
    changed ||
    Object.keys(files).length !== previousFileCount ||
    previousCacheVersion !== CACHE_VERSION ||
    previousComplete !== cache.complete;
  if (scanStats) {
    scanStats.conversations = Object.keys(files).length;
  }
  return changed;
}

// Merges cached per-request tuples across all conversation files in the cache.
// Forked conversations copy earlier turns with the same response ID (and thus
// the same idHash), so merging by non-empty idHash prevents double counting.
// Memoized on cache.files (replaced by refresh()).
function deduplicatedRequests(cache) {
  const files = cache?.files;
  if (!files || typeof files !== "object") {
    return [];
  }
  const memoized = dedupeMemo.get(files);
  if (memoized) {
    return memoized;
  }
  const byId = new Map();
  const list = [];
  for (const entry of Object.values(files)) {
    const models = entry?.models;
    const reqs = entry?.reqs;
    if (!Array.isArray(models) || !Array.isArray(reqs)) {
      continue;
    }
    for (let i = 0; i < reqs.length; i++) {
      const req = reqs[i];
      const model = models[req[1]] ?? "unknown";
      const idHash = req[6];
      if (idHash) {
        const prevIdx = byId.get(idHash);
        if (prevIdx !== undefined) {
          const prev = list[prevIdx];
          if (req[0] < prev[0]) {
            prev[0] = req[0];
          }
          if (!isResolvedModel(prev[1]) && isResolvedModel(model)) {
            prev[1] = model;
          }
          if (req[2] > prev[2]) {
            prev[2] = req[2];
          }
          if (req[3] > prev[3]) {
            prev[3] = req[3];
          }
          if (req[4] > prev[4]) {
            prev[4] = req[4];
          }
          if (req[5] > prev[5]) {
            prev[5] = req[5];
          }
          continue;
        }
        byId.set(idHash, list.length);
      }
      // Known limitation: responses without an ID have idHash === "" and
      // cannot be matched across forked conversations, so each copy counts.
      list.push([req[0], model, req[2], req[3], req[4], req[5], idHash]);
    }
  }
  dedupeMemo.set(files, list);
  return list;
}

function indexedByDay(cache) {
  const files = cache?.files;
  if (!files || typeof files !== "object") {
    return Object.create(null);
  }
  const tz = typeof cache?.tz === "string" ? cache.tz : "";
  const cached = dayIndexMemo.get(files);
  if (cached && cached.tz === tz) {
    return cached.byDay;
  }
  const byDay = Object.create(null);
  const reqs = deduplicatedRequests(cache);
  for (let i = 0; i < reqs.length; i++) {
    const req = reqs[i];
    const ts = req[0];
    const model = req[1];
    const input = req[2];
    const output = req[3];
    const cachedTok = req[4];
    const cacheCreate = req[5];
    const day = dayKey(ts, tz);
    let entry = byDay[day];
    if (!entry) {
      entry = { input: 0, output: 0, models: Object.create(null), modelCount: 0 };
      byDay[day] = entry;
    }
    entry.input += input;
    entry.output += output;
    if (input + output + cachedTok + cacheCreate > 0) {
      const models = entry.models;
      let bucket;
      if (Object.hasOwn(models, model)) {
        bucket = models[model];
      } else {
        const modelKey = entry.modelCount < MAX_MODELS_PER_DAY - 1 ? model : "unknown";
        if (Object.hasOwn(models, modelKey)) {
          bucket = models[modelKey];
        } else {
          bucket = Object.create(null);
          models[modelKey] = bucket;
          entry.modelCount += 1;
        }
      }
      addRequestToBucket(bucket, { input, output, cached: cachedTok, cacheCreate });
    }
  }
  dayIndexMemo.set(files, { tz, byDay });
  return byDay;
}

function sum(cache, days) {
  const total = { input: 0, output: 0 };
  const byDay = indexedByDay(cache);
  for (const day of days) {
    const entry = byDay[day];
    if (entry) {
      total.input += entry.input;
      total.output += entry.output;
    }
  }
  return total;
}

function mergeDayModels(models, dayData) {
  if (!dayData?.models) {
    return false;
  }
  let hasUsage = false;
  for (const [model, bucket] of Object.entries(dayData.models)) {
    if (!Object.hasOwn(models, model)) {
      models[model] = Object.create(null);
    }
    const target = models[model];
    for (const key of MODEL_BUCKET_KEYS) {
      const amount = bucket[key] ?? 0;
      if (amount > 0) {
        target[key] = (target[key] ?? 0) + amount;
        hasUsage = true;
      }
    }
  }
  return hasUsage;
}

function sumModels(cache, days) {
  const models = Object.create(null);
  const byDay = indexedByDay(cache);
  let hasUsage = false;
  for (const day of days) {
    if (mergeDayModels(models, byDay[day])) {
      hasUsage = true;
    }
  }
  return { models, hasUsage };
}

function sumCostByDay(cache, days, pricingOverrides) {
  const byDayIndex = indexedByDay(cache);
  const activeDays = [];
  for (const day of new Set(days)) {
    const dayData = byDayIndex[day];
    if (dayData?.models && Object.keys(dayData.models).length > 0) {
      activeDays.push([day, dayData.models]);
    }
  }
  if (activeDays.length === 0) {
    return {
      hasUsage: false,
      totalUsd: 0,
      byModelUsd: Object.create(null),
      cacheSavingsUsd: 0,
      byModelSavingsUsd: Object.create(null),
    };
  }
  const overrides = normalizePricingOverrides(pricingOverrides);
  let totalUsd = 0;
  let cacheSavingsUsd = 0;
  const byModelUsd = Object.create(null);
  const byModelSavingsUsd = Object.create(null);
  for (const [day, models] of activeDays) {
    for (const [model, bucket] of Object.entries(models)) {
      const usd = estimateModelsCost({ [model]: bucket }, overrides, day);
      const saved = estimateModelsCacheSavings({ [model]: bucket }, overrides, day);
      totalUsd += usd;
      cacheSavingsUsd += saved;
      byModelUsd[model] = (byModelUsd[model] ?? 0) + usd;
      byModelSavingsUsd[model] = (byModelSavingsUsd[model] ?? 0) + saved;
    }
  }
  return { hasUsage: true, totalUsd, byModelUsd, cacheSavingsUsd, byModelSavingsUsd };
}

// Returns null until every cached conversation has been read and covers the
// cycle window, so migrated or truncated caches never silently present a partial total.
function sumCycle(cache, startMs, endMs, pricingOverrides) {
  if (
    !coversWindow(cache, startMs) ||
    !Number.isFinite(startMs) ||
    !Number.isFinite(endMs) ||
    startMs > endMs
  ) {
    return null;
  }

  const tokens = { input: 0, output: 0 };
  const byDay = Object.create(null);
  let hasRequests = false;

  for (const [ts, model, input, output, cached, cacheCreate] of deduplicatedRequests(cache)) {
    if (ts < startMs || ts > endMs) {
      continue;
    }
    hasRequests = true;
    tokens.input += input;
    tokens.output += output;
    const utcDay = new Date(ts).toISOString().slice(0, 10);
    if (!Object.hasOwn(byDay, utcDay)) {
      byDay[utcDay] = Object.create(null);
    }
    if (!Object.hasOwn(byDay[utcDay], model)) {
      byDay[utcDay][model] = Object.create(null);
    }
    addRequestToBucket(byDay[utcDay][model], { input, output, cached, cacheCreate });
  }

  if (!hasRequests) {
    return null;
  }
  const hasTokens = tokens.input + tokens.output > 0;
  const dayKeys = Object.keys(byDay);
  const hasCostTokens = dayKeys.length > 0;
  let totalUsd = 0;
  if (hasCostTokens) {
    const overrides = normalizePricingOverrides(pricingOverrides);
    for (const day of dayKeys) {
      totalUsd += estimateModelsCost(byDay[day], overrides, day);
    }
  }
  return {
    tokens: hasTokens ? tokens : null,
    cost: hasCostTokens ? { totalUsd, estimated: true } : null,
  };
}

function sumCost(cache, days, pricingOverrides) {
  const { hasUsage, totalUsd } = sumCostByDay(cache, days, pricingOverrides);
  if (!hasUsage) {
    return null;
  }
  return {
    totalUsd,
    estimated: true,
  };
}

function machineZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

// { today, week, month, costToday, costWeek, costMonth }, or null when no usage
// widget is on the bar or node:sqlite is missing. Only the statusline itself
// reads databases (read: true); previews use what the cache holds.
function resolveUsage(config, { read = false, cycleWindows = {} } = {}) {
  const periodDays = Math.max(
    0,
    ...(config?.widgets ?? []).map((widget) => USAGE_PERIODS[widget?.id] ?? 0)
  );
  if (!periodDays) {
    return null;
  }

  try {
    const timeZone = config?.clock?.timeZone || "";
    const zone = timeZone || machineZone();
    const file = cachePath();
    const cache = readCache(file);
    // Requests are stored with UTC timestamps and grouped into calendar days at
    // read time, so changing clock.timeZone keeps the cache valid without re-reading DBs.
    const zoneChanged = cache.tz !== zone;
    if (zoneChanged) {
      cache.tz = zone;
    }

    const now = Date.now();
    if (read) {
      if (!usageAvailable()) {
        return null;
      }
      const refreshed = refresh(cache, periodDays, { now });
      if (zoneChanged || refreshed) {
        saveCache(file, cache);
      }
    }

    const todayDays = recentDays(now, 1, timeZone);
    const weekDays = recentDays(now, 7, timeZone);
    const monthDays = recentDays(now, 30, timeZone);
    const pricing = normalizePricingOverrides(config?.pricing);
    const cycleFor = (key) => {
      const window = cycleWindows?.[key];
      return window ? sumCycle(cache, window.startMs, window.endMs, pricing) : null;
    };
    // A cold, half-read, or shorter-horizon cache hides any window it does not
    // cover instead of showing partial totals.
    const todayOk = coversWindow(cache, now - DAY_MS);
    const weekOk = coversWindow(cache, now - 7 * DAY_MS);
    const monthOk = coversWindow(cache, now - 30 * DAY_MS);
    return {
      today: todayOk ? sum(cache, todayDays) : null,
      week: weekOk ? sum(cache, weekDays) : null,
      month: monthOk ? sum(cache, monthDays) : null,
      costToday: todayOk ? sumCost(cache, todayDays, pricing) : null,
      costWeek: weekOk ? sumCost(cache, weekDays, pricing) : null,
      costMonth: monthOk ? sumCost(cache, monthDays, pricing) : null,
      cycle: cycleFor("tokensCycle")?.tokens ?? null,
      costCycle: cycleFor("costCycle")?.cost ?? null,
    };
  } catch {
    return null;
  }
}

function clearUsageCache() {
  memoryCache = null;
}

module.exports = {
  USAGE_CACHE_NAME,
  CACHE_VERSION,
  MAX_MODELS_PER_FILE,
  MAX_REQS_PER_FILE,
  USAGE_PERIODS,
  READ_BUDGET_MS,
  stats,
  loadSqlite,
  usageAvailable,
  decodeMessage,
  dayKey,
  recentDays,
  conversationsDir,
  cachePath,
  readCache,
  saveCache,
  refresh,
  coversWindow,
  deduplicatedRequests,
  sum,
  sumModels,
  sumCostByDay,
  addRequestToBucket,
  sumCost,
  sumCycle,
  validEntry,
  machineZone,
  resolveUsage,
  clearUsageCache,
};
