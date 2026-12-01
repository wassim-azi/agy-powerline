// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Writes a usage history for the demo recording (scripts/demo/demo.tape):
// agy conversation databases in the format agy-powerline's usage reader
// reads, so the editor's Usage tab has something to show. It runs only
// against a temporary HOME, never a real one, and needs Node 22.13+
// (node:sqlite), like the reader.
//
// The history is fixed, not random, so every take looks the same: weekdays
// on, every other Saturday and one Sunday in four, a week off in the
// middle, about 2-9M tokens a day that grow over the months. Each day splits
// across agy's current models like real use (mostly Gemini 4 Hydrogen), with
// output about a tenth of input and cache reads about eleven times input.

const fs = require("fs");
const os = require("os");
const path = require("path");

const DAY_MS = 86400000;
const HISTORY_DAYS = 155;

const home = process.env.HOME || process.env.USERPROFILE || "";
const tmp = fs.realpathSync(os.tmpdir());
const resolvedHome = home && fs.existsSync(home) ? fs.realpathSync(home) : "";
if (!resolvedHome || !resolvedHome.startsWith(tmp + path.sep)) {
  console.error("seed-usage: HOME must be a temporary folder (see scripts/demo/demo.tape)");
  process.exit(1);
}
const dir = path.join(resolvedHome, ".gemini", "antigravity-cli", "conversations");
if (fs.existsSync(dir) && fs.readdirSync(dir).length) {
  console.error(`seed-usage: ${dir} already has conversations`);
  process.exit(1);
}

let DatabaseSync;
try {
  ({ DatabaseSync } = require("node:sqlite"));
} catch {
  console.error(`seed-usage: needs node:sqlite (Node 22.13+), not ${process.version}`);
  process.exit(1);
}

// The few protobuf fields the reader takes from gen_metadata.data: a chat
// message (1) with usage (4: input 2, output 3, cache reads 5, response id
// 11), generation time (9 -> 4) and the model name (19).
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
function generation({ model, input, output, cached, id }, ms) {
  const usage = message(field(2, input), field(3, output), field(5, cached), field(11, id));
  return message(
    field(1, message(field(4, usage), field(9, message(field(4, timestamp(ms)))), field(19, model)))
  );
}

// Share of a day's tokens per model, on a 4-day rotation, so the Models
// card shows every current model with Hydrogen well ahead.
const MIXES = [
  { "gemini-4-hydrogen": 0.78, "gemini-4-neon": 0.12, "claude-opus-5.5": 0.1 },
  { "gemini-4-hydrogen": 0.84, "gemini-4-carbon": 0.16 },
  { "gemini-4-hydrogen": 0.7, "gemini-4-neon": 0.18, "claude-sonnet-5.5": 0.12 },
  { "gemini-4-hydrogen": 0.88, "claude-opus-5.5": 0.12 },
];
// Day sizes in millions of tokens, cycled; 7 entries against a 7-day week
// would repeat on the same weekday, so 5 keeps the heatmap varied.
const SIZES = [3.2, 6.8, 2.1, 8.6, 4.5];

const now = Date.now();
const midnight = new Date(now);
midnight.setHours(0, 0, 0, 0);
const weeks = new Map();
let active = 0;
for (let ago = HISTORY_DAYS - 1; ago >= 0; ago -= 1) {
  const start = new Date(midnight.getTime() - ago * DAY_MS);
  const weekday = start.getDay();
  const week = Math.floor(ago / 7);
  const off =
    (ago >= 60 && ago < 67) ||
    (weekday === 0 && week % 4 !== 1) ||
    (weekday === 6 && week % 2 === 1);
  if (off && ago > 0) {
    continue;
  }
  // Busier as the months go on: 60% of the size at the oldest day.
  const growth = 0.6 + 0.4 * ((HISTORY_DAYS - ago) / HISTORY_DAYS);
  const tokens = SIZES[active % SIZES.length] * growth * 1e6;
  const mix = MIXES[active % MIXES.length];
  active += 1;
  // Requests between 09:00 and 18:00; today's end an hour before now.
  const latest =
    ago === 0 ? Math.max(start.getTime(), now - 3600000) : start.getTime() + 18 * 3600000;
  const models = Object.entries(mix);
  const rows = weeks.get(week) || [];
  models.forEach(([model, share], idx) => {
    const total = Math.round(tokens * share);
    const output = Math.round(total * 0.095);
    const input = total - output;
    const at = Math.min(latest, start.getTime() + (9 + idx * 3) * 3600000);
    rows.push({
      at,
      data: generation({ model, input, output, cached: input * 11, id: `demo-${ago}-${idx}` }, at),
    });
  });
  weeks.set(week, rows);
}

// One conversation per week, its file dated like its last request.
fs.mkdirSync(dir, { recursive: true });
for (const [week, rows] of weeks) {
  const file = path.join(dir, `demo-week-${String(week).padStart(2, "0")}.db`);
  const db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE gen_metadata (idx INTEGER, data BLOB);" +
      "CREATE TABLE steps (idx INTEGER, metadata BLOB);" +
      "CREATE TABLE trajectory_metadata_blob (data BLOB);"
  );
  const insert = db.prepare("INSERT INTO gen_metadata VALUES (?, ?)");
  rows.forEach((row, idx) => insert.run(idx, row.data));
  db.close();
  const last = new Date(Math.max(...rows.map((row) => row.at)));
  fs.utimesSync(file, last, last);
}
console.log(`seed-usage: ${active} days in ${weeks.size} conversations`);
