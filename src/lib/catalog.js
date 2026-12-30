// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { WIDGET_CATALOG } = require("./widgets");

const WIDGET_BY_ID = Object.fromEntries(WIDGET_CATALOG.map((widget) => [widget.id, widget]));

const WIDGET_CATEGORY_ORDER = [
  "agent",
  "quota",
  "context",
  "usage",
  "git",
  "system",
  "custom",
  "layout",
];

// Explicit category for every widget in WIDGET_DEFINITIONS (enforced by tests).
const WIDGET_CATEGORIES = {
  model: "agent",
  plan: "agent",
  agent: "agent",
  agentState: "agent",
  sandbox: "agent",
  artifacts: "agent",
  tasks: "agent",
  queue: "agent",
  mode: "agent",
  title: "agent",
  sessionId: "agent",
  quota: "quota",
  fiveHourBar: "quota",
  fiveHourPct: "quota",
  fiveHourReset: "quota",
  weeklyBar: "quota",
  weeklyPct: "quota",
  weeklyReset: "quota",
  thirdPartyFiveHour: "quota",
  thirdPartyWeekly: "quota",
  context: "context",
  contextPct: "context",
  contextTokens: "context",
  cacheRead: "usage",
  cacheCreate: "usage",
  cacheHit: "usage",
  totalTokens: "usage",
  cost: "usage",
  tokensToday: "usage",
  tokensWeek: "usage",
  tokensCycle: "usage",
  tokensMonth: "usage",
  costToday: "usage",
  costWeek: "usage",
  costCycle: "usage",
  costMonth: "usage",
  git: "git",
  gitChanges: "git",
  gitFiles: "git",
  gitSha: "git",
  gitStash: "git",
  gitWorktree: "git",
  cwd: "system",
  project: "system",
  os: "system",
  host: "system",
  version: "system",
  sessionTime: "system",
  ram: "system",
  clock: "system",
  exec: "custom",
  env: "custom",
  customText: "custom",
  separator: "layout",
  lineBreak: "layout",
};

function widgetLabel(id) {
  return WIDGET_BY_ID[id]?.label ?? id;
}

function widgetCategory(id) {
  return Object.hasOwn(WIDGET_CATEGORIES, id) ? WIDGET_CATEGORIES[id] : null;
}

module.exports = {
  WIDGET_CATALOG,
  WIDGET_BY_ID,
  WIDGET_CATEGORY_ORDER,
  WIDGET_CATEGORIES,
  widgetLabel,
  widgetCategory,
};
