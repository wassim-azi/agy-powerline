// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  formatReset,
  isPlaceholderReset,
  resetInSeconds,
  firstText,
  stripControl,
} = require("./formatters");
const { isWsl, resolveInstallDir, writeFileAtomic, PRIVATE_FILE_MODE } = require("./paths");
const { logWarning } = require("./log");
const { resolveLanguage, t } = require("./i18n");
const { resolveQuotaFamily, selectBucketKeys } = require("./quota-family");
const {
  isValidTokenLimit,
  parseAutoCompactOverride,
  resolveContextWindow,
} = require("./context-limit");

const USAGE_WIDGET_IDS = new Set([
  "tokensToday",
  "tokensWeek",
  "tokensMonth",
  "tokensCycle",
  "costToday",
  "costWeek",
  "costMonth",
  "costCycle",
]);
const GIT_DETAIL_IDS = new Set(["gitChanges", "gitFiles", "gitSha", "gitStash", "gitWorktree"]);

const FIVE_HOURS = 5 * 3600;
const SEVEN_DAYS = 7 * 86400;
// The buckets Antigravity sends, with the message key of the short name the bar shows.
const QUOTA_BUCKETS = {
  "gemini-5h": { key: "tag_5h", window: FIVE_HOURS },
  "gemini-weekly": { key: "tag_7d", window: SEVEN_DAYS },
  "3p-5h": { key: "tag_3p_5h", window: FIVE_HOURS },
  "3p-weekly": { key: "tag_3p_7d", window: SEVEN_DAYS },
};
// No quota window lasts a year: a reset further out is a broken value.
const MAX_RESET_SECONDS = 366 * 86400;
const MAX_CONVERSATION_FILES = 2000;
const SESSION_IDLE_MS = 30 * 60 * 1000;
const SESSION_CACHE_NAME = ".session-cache.json";
const SESSION_CACHE_TTL_MS = 60 * 1000;
const SAMPLE_SESSION_START_MS = Symbol.for("agy-powerline.sampleSessionStartMs");
// The tasks widget names at most a few subagents; more than this many running
// at once only adds to the "+N" it shows after them.
const SUBAGENT_LIST_MAX = 10;

function sessionCachePath() {
  try {
    const dir = resolveInstallDir();
    return dir && fs.existsSync(path.join(dir, "statusline.config.json"))
      ? path.join(dir, SESSION_CACHE_NAME)
      : null;
  } catch {
    return null;
  }
}

function readSessionCache(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    if (
      data &&
      typeof data === "object" &&
      (data.startMs === null || Number.isFinite(data.startMs)) &&
      (data.newestMtimeMs === null || Number.isFinite(data.newestMtimeMs)) &&
      Number.isFinite(data.scannedAt)
    ) {
      return data;
    }
  } catch {
    // Missing or invalid cache file.
  }
  return null;
}

function writeSessionCache(file, cache) {
  try {
    writeFileAtomic(file, JSON.stringify(cache), { mode: PRIVATE_FILE_MODE });
  } catch {
    // Write failure is non-fatal.
  }
}

// A scan's result, kept for SESSION_CACHE_TTL_MS. startMs is null when the
// scan found nothing to show, so an idle or unusable folder isn't rescanned on
// every refresh either.
function scanSessionStart(nowMs) {
  const directory = require("./usage").conversationsDir();
  const listing = fs.readdirSync(directory, { withFileTypes: true });
  const entries = listing.filter((entry) => entry.isFile() && entry.name.endsWith(".db"));
  // Only stat the -wal files the listing has: a failed stat costs as much as a
  // real one, and most databases have none.
  const wals = new Set(listing.filter((e) => e.name.endsWith(".db-wal")).map((e) => e.name));

  if (entries.length > MAX_CONVERSATION_FILES) {
    logWarning("SESSION_TOO_MANY_FILES");
    return { startMs: null, newestMtimeMs: null };
  }

  let newest = null;
  for (const entry of entries) {
    const dbPath = path.join(directory, entry.name);
    const stat = fs.statSync(dbPath);
    let mtimeMs = stat.mtimeMs;
    // agy writes to the -wal file first, like signature() in usage.js.
    if (wals.has(`${entry.name}-wal`)) {
      try {
        mtimeMs = Math.max(mtimeMs, fs.statSync(`${dbPath}-wal`).mtimeMs);
      } catch {
        // Removed since the listing.
      }
    }
    if (Number.isFinite(mtimeMs) && (!newest || mtimeMs > newest.mtimeMs)) {
      newest = { mtimeMs, birthtimeMs: stat.birthtimeMs };
    }
  }

  if (!newest) {
    return { startMs: null, newestMtimeMs: null };
  }
  const startMs = newest.birthtimeMs;
  // Some Linux filesystems report no creation time: hide rather than guess.
  const valid =
    Number.isFinite(startMs) && startMs > 0 && startMs <= newest.mtimeMs && startMs <= nowMs;
  return { startMs: valid ? startMs : null, newestMtimeMs: newest.mtimeMs };
}

// Read file metadata only. Conversation database names are IDs and never enter
// the session object, cache or log.
function readSessionStartMs(nowMs = Date.now()) {
  try {
    if (!Number.isFinite(nowMs)) {
      return null;
    }
    const cacheFile = sessionCachePath();
    let result = cacheFile ? readSessionCache(cacheFile) : null;
    if (!result || nowMs - result.scannedAt >= SESSION_CACHE_TTL_MS || result.scannedAt > nowMs) {
      result = { ...scanSessionStart(nowMs), scannedAt: nowMs };
      if (cacheFile) {
        writeSessionCache(cacheFile, result);
      }
    }
    if (result.startMs === null || nowMs - result.newestMtimeMs > SESSION_IDLE_MS) {
      return null;
    }
    return result.startMs;
  } catch {
    // A missing or unreadable conversations folder only hides this widget.
    return null;
  }
}

// Node's platform ids, spelled the way people write them.
const OS_NAMES = {
  win32: "Windows",
  darwin: "macOS",
  linux: "Linux",
  android: "Android",
  freebsd: "FreeBSD",
  openbsd: "OpenBSD",
  sunos: "SunOS",
  aix: "AIX",
};

function currentOsName() {
  if (process.platform === "linux" && isWsl()) {
    return "WSL";
  }
  return OS_NAMES[process.platform] || process.platform;
}

function currentUserAndHost() {
  let userInfoName = "";
  try {
    userInfoName = os.userInfo().username;
  } catch {
    // Some containers have no passwd entry for the current user.
  }
  const username =
    [userInfoName, process.env.USER, process.env.USERNAME]
      .map((name) => stripControl(name).trim())
      .find(Boolean) || "";

  let hostname = "";
  try {
    hostname = stripControl(os.hostname()).split(".")[0].trim();
  } catch {
    // The host widget hides when the OS cannot provide a name.
  }
  return { username, hostname };
}

function extractCost(raw) {
  const rawTotal = raw && typeof raw === "object" ? (raw.total_usd ?? raw.total_cost_usd) : null;
  if (rawTotal == null) {
    return null;
  }
  const totalUsd = Number(rawTotal);
  if (!Number.isFinite(totalUsd) || totalUsd < 0 || totalUsd > Number.MAX_SAFE_INTEGER) {
    return null;
  }
  return {
    totalUsd,
    subagentUsd: count(raw.subagent_usd),
    estimated: raw.estimated === true,
  };
}

// Payload numbers can be strings, negative or absurd. The bar must never show
// NaN, a negative count or more than 100%.
function count(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER ? n : 0;
}

function percent(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
}

// Missing payload values must not become zero through JavaScript coercion.
function finiteNumber(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    (typeof value === "string" && !value.trim())
  ) {
    return NaN;
  }
  return Number(value);
}

function readQuota(data, key, windowSeconds, lang) {
  const quota = data?.quota?.[key];

  if (!quota || typeof quota !== "object") {
    return null;
  }

  // Without a usable fraction there is nothing to show, not "0% left".
  const fraction = finiteNumber(quota.remaining_fraction);

  if (!Number.isFinite(fraction)) {
    return null;
  }

  const remaining = percent(fraction * 100);
  const untilReset = resetInSeconds(quota);
  // A placeholder reset time is no reset at all: no "now", no exact time.
  const resetValid = untilReset <= MAX_RESET_SECONDS && !isPlaceholderReset(quota);
  const resetSeconds = resetValid ? untilReset : 0;
  const hasReset =
    resetValid &&
    (untilReset > 0 ||
      typeof quota.reset_in_seconds === "number" ||
      Number.isFinite(Date.parse(quota.reset_time)));
  // How far into the quota window we are; the pace marker sits there. A reset
  // further out than the window itself means the window length is unknown.
  const elapsedPct =
    resetSeconds > 0 && resetSeconds <= windowSeconds
      ? ((windowSeconds - resetSeconds) / windowSeconds) * 100
      : null;

  return {
    remaining,
    reset: hasReset ? formatReset(resetSeconds, lang) : "",
    resetSeconds,
    windowSeconds: elapsedPct !== null ? windowSeconds : 0,
    elapsedPct,
    resetTime: resetValid && quota.reset_time ? String(quota.reset_time) : "",
    disabled: quota.disabled === true,
  };
}

// When a 7d quota is exhausted (0% left), Antigravity can leave its paired 5h
// bucket at 100% (often marked disabled: true). When opted in, treat that 5h
// bucket as 0% remaining so the bar doesn't show 100% capacity left.
function applyWeeklyEmptyZero(fiveHour, weekly, enabled) {
  if (!enabled || !weekly || weekly.remaining > 0) {
    return fiveHour;
  }
  if (!fiveHour) {
    return {
      remaining: 0,
      reset: "",
      resetSeconds: 0,
      windowSeconds: 0,
      elapsedPct: null,
      resetTime: "",
      disabled: false,
    };
  }
  return {
    ...fiveHour,
    remaining: 0,
    disabled: false,
  };
}

const CYCLE_BUCKETS = ["gemini-weekly", "3p-weekly"];
const CYCLE_BUCKET_ALIASES = {
  auto: "auto",
  "gemini-weekly": "gemini-weekly",
  "3p-weekly": "3p-weekly",
};

// A cycle requires an absolute upcoming reset_time. reset_in_seconds is used
// only as an additional sanity check; reset_time gives the exact UTC boundary.
function cycleResetMs(data, key, nowMs) {
  const quota = data?.quota?.[key];
  if (!quota || typeof quota !== "object" || quota.disabled === true) {
    return null;
  }
  if (typeof quota.reset_time !== "string" || !quota.reset_time.trim()) {
    return null;
  }
  const resetMs = Date.parse(quota.reset_time);
  const untilMs = resetMs - nowMs;
  if (!Number.isFinite(resetMs) || untilMs <= 0 || untilMs > MAX_RESET_SECONDS * 1000) {
    return null;
  }
  const declaredSeconds = finiteNumber(quota.reset_in_seconds);
  if (Number.isFinite(declaredSeconds) && declaredSeconds > MAX_RESET_SECONDS) {
    return null;
  }
  return resetMs;
}

// Resolve the same quota family as tightestQuota, then choose its lowest
// remaining valid weekly bucket: never the other family's, and any of them
// when the model can't be identified. Explicit widget selections bypass auto.
function resolveCycleWindow(data, preference = "auto", nowMs = Date.now()) {
  if (!Number.isFinite(nowMs)) {
    return null;
  }
  const selected =
    typeof preference === "string" && Object.hasOwn(CYCLE_BUCKET_ALIASES, preference)
      ? CYCLE_BUCKET_ALIASES[preference]
      : "auto";
  let candidates;

  if (selected !== "auto") {
    candidates = [selected];
  } else {
    const { family } = resolveQuotaFamily(data?.model);
    const available = CYCLE_BUCKETS.filter((key) => cycleResetMs(data, key, nowMs) !== null);
    candidates = selectBucketKeys(available, family);
    candidates.sort((a, b) => {
      const aRemaining = finiteNumber(data?.quota?.[a]?.remaining_fraction);
      const bRemaining = finiteNumber(data?.quota?.[b]?.remaining_fraction);
      if (Number.isFinite(aRemaining) && Number.isFinite(bRemaining)) {
        return aRemaining - bRemaining;
      }
      if (Number.isFinite(aRemaining)) {
        return -1;
      }
      if (Number.isFinite(bRemaining)) {
        return 1;
      }
      return CYCLE_BUCKETS.indexOf(a) - CYCLE_BUCKETS.indexOf(b);
    });
  }

  const bucket = candidates.find((key) => cycleResetMs(data, key, nowMs) !== null);
  if (!bucket) {
    return null;
  }
  const resetMs = cycleResetMs(data, bucket, nowMs);
  const startMs = resetMs - SEVEN_DAYS * 1000;
  if (startMs > nowMs) {
    return null;
  }
  return { bucket, resetMs, startMs, endMs: nowMs };
}

function resolveCycleWindows(data, widgets, nowMs = Date.now()) {
  const windows = {};
  if (!Array.isArray(widgets) || !Number.isFinite(nowMs)) {
    return windows;
  }
  for (const widget of widgets) {
    if (widget?.id !== "tokensCycle" && widget?.id !== "costCycle") {
      continue;
    }
    windows[widget.id] = resolveCycleWindow(data, widget.bucket ?? "auto", nowMs);
  }
  return windows;
}

// Lowest remaining first; on a tie, the known buckets in QUOTA_BUCKETS order,
// then other bucket names in code-point order, so payload key order never
// changes the result.
const BUCKET_ORDER = Object.keys(QUOTA_BUCKETS);

function compareBuckets(a, b) {
  if (a.remaining !== b.remaining) {
    return a.remaining - b.remaining;
  }
  const rank = (key) => (BUCKET_ORDER.includes(key) ? BUCKET_ORDER.indexOf(key) : Infinity);
  if (rank(a.key) !== rank(b.key)) {
    return rank(a.key) < rank(b.key) ? -1 : 1;
  }
  if (a.key === b.key) {
    return 0;
  }
  return a.key < b.key ? -1 : 1;
}

// The bucket closest to running out for the model in use (see
// quota-family.js): gemini-* buckets for Gemini models and for Orchestrator,
// whose executor runs on Gemini 4 Hydrogen whatever its planner; 3p-*
// (third-party) buckets for Claude. A known model never borrows the other
// family's buckets; a missing, unknown or ambiguous model gets the tightest
// of every bucket. Disabled and malformed buckets never count.
function tightestQuota(data, lang) {
  const buckets =
    data?.quota && typeof data.quota === "object" && !Array.isArray(data.quota) ? data.quota : {};
  const usable = new Map();

  for (const key of Object.keys(buckets)) {
    const known = Object.hasOwn(QUOTA_BUCKETS, key) ? QUOTA_BUCKETS[key] : null;
    const quota = readQuota(data, key, known ? known.window : 0, lang);
    if (quota && !quota.disabled) {
      usable.set(key, { ...quota, key, label: known ? t(known.key, lang) : key.slice(0, 20) });
    }
  }

  const { family } = resolveQuotaFamily(data?.model);
  const pool = selectBucketKeys([...usable.keys()], family).map((key) => usable.get(key));
  return pool.sort(compareBuckets)[0] ?? null;
}

function contextUsedPercent(data) {
  const used = finiteNumber(data.context_window?.used_percentage);

  if (Number.isFinite(used)) {
    return used;
  }

  const remaining = finiteNumber(data.context_window?.remaining_percentage);

  if (Number.isFinite(remaining)) {
    return 100 - remaining;
  }

  const size = Number(data.context_window?.context_window_size ?? 0);
  const usage = data.context_window?.current_usage ?? {};
  const current =
    Number(usage.input_tokens ?? 0) +
    Number(usage.cache_creation_input_tokens ?? 0) +
    Number(usage.cache_read_input_tokens ?? 0);

  if (!size || size <= 0) {
    return 0;
  }

  return (current * 100) / size;
}

// options.readUsage: the live statusline may read conversation metadata and
// databases; previews use the usage cache and a synthetic sample start time.
function extractSession(data, config, options = {}) {
  // The bar's own words follow config.language; payload text never changes.
  const lang = resolveLanguage(config?.language);
  // Only agy's auto-compact override is read, never the rest of the environment.
  const env = options.env || process.env;
  const widgets = Array.isArray(config?.widgets) ? config.widgets : [];
  const uses = (id) => widgets.some((widget) => widget?.id === id);
  const wantsGit = config?.layout === "lines" || uses("git");
  const wantsGitDetails = widgets.some(
    (widget) =>
      GIT_DETAIL_IDS.has(widget?.id) ||
      ((widget?.id === "git" || widget?.id === "gitSha") && widget.link === true)
  );
  const wantsUsage = widgets.some((widget) => USAGE_WIDGET_IDS.has(widget?.id));
  const git = wantsGit ? require("./git").resolveGit(data, config) : null;
  const gitDetails = wantsGitDetails
    ? require("./git-details").resolveGitDetails(data, config)
    : null;
  // Once git status has been read for gitFiles, the branch's dirty marker can
  // count uncommitted files too, not only an unfinished merge or rebase.
  const files = gitDetails?.files;
  if (git && files && gitDetails.branch === git.branch) {
    git.dirty = git.dirty || files.staged + files.modified + files.conflicts > 0;
  }
  const contextPctSent = percent(contextUsedPercent(data));
  // A window size the bar can't trust (0, a fraction, 5 tokens, 1e12) is no
  // window: the context widgets then show tokens without a denominator.
  const rawContextSize = Number(data.context_window?.context_window_size);
  const contextSize = isValidTokenLimit(rawContextSize) ? rawContextSize : 0;
  // The window the compaction ceiling must stay under: the payload's, else
  // the model's from context-limit.js. Never replaces contextPctSent.
  const contextWindow = resolveContextWindow(contextSize, data.model);
  // agy measures used_percentage against the size it auto-compacts at, which
  // AGY_CLI_AUTO_COMPACT_OVERRIDE can move below the window.
  const contextBudget = parseAutoCompactOverride(env?.AGY_CLI_AUTO_COMPACT_OVERRIDE, contextWindow);
  const current = data.context_window?.current_usage;
  const currentContextTokens =
    count(current?.input_tokens) +
    count(current?.cache_read_input_tokens) +
    count(current?.cache_creation_input_tokens);
  // Antigravity's percentage is only official when the payload sends one: the
  // share derived from current_usage is the bar's own figure, so it must never
  // be read back as if agy had measured it against a context budget.
  const hasOfficialContextPct =
    Number.isFinite(finiteNumber(data.context_window?.used_percentage)) ||
    Number.isFinite(finiteNumber(data.context_window?.remaining_percentage));
  const effectiveBase = contextBudget ? contextBudget.tokens : contextSize;
  // Without an official percentage, the tokens current_usage lists are the
  // used count, and the percentage is their share of the size in use.
  const contextPct = hasOfficialContextPct
    ? contextPctSent
    : percent(effectiveBase > 0 ? (currentContextTokens * 100) / effectiveBase : 0);
  // Context tokens are the used share of the size the percentage is measured
  // against, so they always agree with the percentage next to them: agy's
  // percentage also counts cached tokens and its own system prompt and tools,
  // which no sum of current_usage reproduces. Without an official percentage,
  // they are that sum as it is.
  const usedTokens = hasOfficialContextPct
    ? effectiveBase > 0
      ? Math.round((contextPct * effectiveBase) / 100)
      : currentContextTokens
    : currentContextTokens;
  const requestTokens = count(current?.input_tokens) + count(current?.output_tokens);

  // RAM is measured here only when the ram widget is on the bar.
  let ramPct = 0;
  if (uses("ram")) {
    try {
      const totalMem = os.totalmem();
      const usedMem = Math.max(0, totalMem - os.freemem());
      ramPct = totalMem > 0 ? Math.round((usedMem * 100) / totalMem) : 0;
    } catch {
      // Leave RAM at 0 when the OS won't say.
    }
  }

  const usage = data.context_window?.current_usage;
  const inputTokens = count(data.context_window?.total_input_tokens);
  const outputTokens = count(data.context_window?.total_output_tokens);
  const sessionTokens = inputTokens + outputTokens;
  const totalTokens = sessionTokens > 0 ? sessionTokens : requestTokens;

  // Share of the prompt served from cache in the latest request.
  const cacheReadTokens = count(usage?.cache_read_input_tokens);
  const cacheTotal = cacheReadTokens + count(usage?.input_tokens);
  const cacheHitPct = cacheTotal > 0 ? Math.round((cacheReadTokens * 100) / cacheTotal) : 0;

  const modelName = firstText(data.model?.display_name, data.model?.id);
  const running = Array.isArray(data.subagents)
    ? data.subagents.filter((agent) => agent?.status === "running")
    : [];
  const oneLine = (value) => stripControl(firstText(value).replace(/\s+/g, " ")).trim();
  const osName = uses("os") ? currentOsName() : "";
  const { username, hostname } = uses("host") ? currentUserAndHost() : {};
  let sessionStartMs = null;
  if (uses("sessionTime")) {
    if (options.readUsage === true) {
      sessionStartMs = readSessionStartMs();
    } else if (Number.isFinite(data?.[SAMPLE_SESSION_START_MS])) {
      sessionStartMs = data[SAMPLE_SESSION_START_MS];
    }
  }

  const zeroWhenWeeklyEmpty = config?.zeroFiveHourWhenWeeklyEmpty === true;
  const rawFiveHour = readQuota(data, "gemini-5h", FIVE_HOURS, lang);
  const weekly = readQuota(data, "gemini-weekly", SEVEN_DAYS, lang);
  const rawThirdPartyFiveHour = readQuota(data, "3p-5h", FIVE_HOURS, lang);
  const thirdPartyWeekly = readQuota(data, "3p-weekly", SEVEN_DAYS, lang);

  return {
    lang,
    os: osName,
    ramPct,
    username: username || "",
    hostname: hostname || "",
    model: modelName,
    contextPct,
    contextSize,
    // Whether the payload itself sent used_percentage or remaining_percentage:
    // the current_usage fallback share is the bar's own figure, not agy's.
    hasOfficialContextPct,
    // Input plus cached tokens of the latest request, the used count when the
    // payload sends no percentage.
    currentContextTokens,
    // The size used_percentage is measured against when agy auto-compacts
    // early (AGY_CLI_AUTO_COMPACT_OVERRIDE), else null.
    contextBudget,
    // The window the compaction ceiling must stay under: the payload's, else
    // the model's from context-limit.js. Never replaces contextPct.
    contextWindow,
    usedTokens,
    totalTokens,
    inputTokens,
    outputTokens,
    cacheHitPct,
    // Without a context_window the context widgets hide instead of showing 0/0.
    hasContext: Boolean(data.context_window && typeof data.context_window === "object"),
    // Cache widgets hide without usage from the latest request.
    hasUsage: Boolean(usage && typeof usage === "object"),
    exceeds200k: data.exceeds_200k_tokens === true,
    cacheRead: count(data.context_window?.current_usage?.cache_read_input_tokens),
    cacheCreate: count(data.context_window?.current_usage?.cache_creation_input_tokens),
    fiveHour: applyWeeklyEmptyZero(rawFiveHour, weekly, zeroWhenWeeklyEmpty),
    weekly,
    thirdPartyFiveHour: applyWeeklyEmptyZero(
      rawThirdPartyFiveHour,
      thirdPartyWeekly,
      zeroWhenWeeklyEmpty
    ),
    thirdPartyWeekly,
    tightestQuota: tightestQuota(data, lang),
    cwd: firstText(data.cwd, data.workspace?.current_dir),
    project: firstText(data.workspace?.project_dir),
    plan: firstText(data.plan_tier),
    agentName: oneLine(data.agent?.name),
    agentState: firstText(data.agent_state),
    toolConfirmation: data.tool_confirmation_pending === true,
    artifacts: Math.floor(count(data.artifact_count)),
    // Finished subagents stay in the list Antigravity sends; only running ones count.
    subagents: running.length,
    // Running subagents by name, role and model, each kept to one line: the
    // tasks widget names a lone one, or each of them with "names". Capped so a
    // bogus payload with thousands of entries costs nothing; `subagents` keeps
    // the full count.
    subagentList: running.slice(0, SUBAGENT_LIST_MAX).map((agent) => ({
      name: oneLine(agent.name),
      role: oneLine(agent.role),
      model: oneLine(agent.model),
    })),
    tasks: Math.floor(count(data.task_count)),
    pendingInputs: Math.floor(count(data.pending_input_count)),
    cost: extractCost(data.cost),
    // Left out in the default mode, and with Vim editing off.
    approvalMode: firstText(data.cycle_mode),
    vimMode: firstText(data.vim?.mode),
    // Left out until the conversation has a title; kept to one line.
    title: firstText(data.conversation_title).replace(/\s+/g, " ").trim(),
    sessionStartMs,
    version: firstText(data.version),
    sandbox: data.sandbox?.enabled === true,
    sandboxNet: data.sandbox?.allow_network === true,
    git,
    gitDetails,
    // Only loaded and read when tokensToday/Week/Month/Cycle or costToday/Week/Month/Cycle is on the bar.
    usage: wantsUsage
      ? require("./usage").resolveUsage(config, {
          read: options.readUsage === true,
          cycleWindows: resolveCycleWindows(data, widgets),
        })
      : null,
    terminalWidth: terminalWidth(
      data.terminal_width ?? process.stdout.columns ?? 0,
      config?.maxWidth
    ),
  };
}

// The flex padding repeats spaces up to this width, so a bogus value (1e12,
// "Infinity") must not reach it. Anything unusable means unknown: no padding.
function terminalWidth(value, maxWidth) {
  const width = Math.floor(Number(value));
  const clamped = Number.isFinite(width) && width > 0 ? Math.min(width, 1000) : 0;
  const cap = Number.isInteger(maxWidth) && maxWidth > 0 ? maxWidth : 0;
  return clamped > 0 && cap > 0 ? Math.min(clamped, cap) : clamped;
}

module.exports = {
  currentOsName,
  readQuota,
  tightestQuota,
  resolveCycleWindow,
  CYCLE_BUCKET_ALIASES,
  contextUsedPercent,
  currentUserAndHost,
  readSessionStartMs,
  extractSession,
};
