// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// After an outside pull request is merged (.github/workflows/pull-requests.yml),
// reminds the maintainer to credit its author in both places: the
// CHANGELOG.md line and the contributors list (.all-contributorsrc, which
// feeds the README tables and agy-powerline.com/contributors/). It only
// comments: crediting stays the maintainer's job, so it edits no file.
// Usage: node scripts/community/credits.js

const { createClient, checkLogin, hasMarker } = require("./github");

const MARKER = "<!-- agy-powerline:credit-checklist -->";

// AI agent accounts are never credited (AGENTS.md): GitHub links some agents'
// commit trailers to a user account, so they can't be told apart by type.
const AGENT_LOGINS = ["claude"];
const ALL_CONTRIBUTORS = "npx all-contributors-cli@6.26.1";

// First matching rule wins for each file. CHANGELOG.md is skipped: nearly
// every pull request adds a line to it, so it says nothing about the work.
const TYPE_RULES = [
  [
    "translation",
    (f) => f.startsWith("docs/i18n/") || f === "src/lib/i18n.js" || f === "src/cli/usage-i18n.js",
  ],
  ["design", (f) => f === "src/lib/themes.js"],
  ["test", (f) => f.startsWith("tests/")],
  ["doc", (f) => f.startsWith("docs/") || f.endsWith(".md")],
  ["infra", (f) => f.startsWith(".github/") || f.startsWith("scripts/")],
  ["code", (f) => f.startsWith("src/")],
];

// --- pure decisions ----------------------------------------------------------

function isAgentLogin(login) {
  return AGENT_LOGINS.includes(String(login || "").toLowerCase());
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// A line that names this pull request and thanks its author, in any case.
function alreadyCredited(changelog, number, author) {
  const pr = new RegExp(`#${number}(?!\\d)`);
  const thanks = new RegExp(`thanks @${escapeRegExp(author)}(?![A-Za-z0-9-])`, "i");
  return String(changelog || "")
    .split(/\r?\n/)
    .some((line) => pr.test(line) && thanks.test(line));
}

// all-contributors types suggested by the changed files, sorted; `code` when
// no file says anything more specific.
function suggestTypes(files) {
  const types = new Set();
  for (const file of files || []) {
    const name = String(file).replace(/\\/g, "/");
    if (name === "CHANGELOG.md") continue;
    const rule = TYPE_RULES.find(([, matches]) => matches(name));
    if (rule) types.add(rule[0]);
  }
  return types.size ? [...types].sort() : ["code"];
}

function checklistText({ maintainer, author, number, types }) {
  return [
    MARKER,
    `@${maintainer}: credit checklist for this pull request:`,
    `- [ ] Add \`, thanks @${author}\` to this PR's line in \`CHANGELOG.md\` (\`(#${number}, thanks @${author})\`)`,
    `- [ ] Run \`${ALL_CONTRIBUTORS} add ${author} ${types.join(",")}\``,
  ].join("\n");
}

// --- GitHub ------------------------------------------------------------------

async function main(env = process.env, gh = createClient()) {
  const number = Number(env.PR_NUMBER);
  if (!Number.isInteger(number) || number < 1) throw new Error("PR_NUMBER is not set");
  const author = checkLogin(env.PR_AUTHOR);
  const maintainer = checkLogin(env.GITHUB_REPOSITORY_OWNER);
  const sha = String(env.MERGE_SHA || "");
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("MERGE_SHA is not set");
  if (isAgentLogin(author)) {
    return console.log(`#${number}: ${author} is an AI agent, not credited.`);
  }

  const file = await gh.get(`${gh.repoPath}/contents/CHANGELOG.md?ref=${sha}`);
  const changelog = Buffer.from(file.content || "", "base64").toString("utf8");
  if (alreadyCredited(changelog, number, author)) {
    return console.log(`#${number}: CHANGELOG.md already thanks @${author}.`);
  }
  if (hasMarker(await gh.comments(number), MARKER)) {
    return console.log(`#${number}: the credit checklist is already posted.`);
  }
  const files = await gh.list(`${gh.repoPath}/pulls/${number}/files?per_page=100`);
  const types = suggestTypes(files.map((f) => f.filename));
  await gh.comment(number, checklistText({ maintainer, author, number, types }));
  console.log(`#${number}: posted the credit checklist (${types.join(",")}).`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}

module.exports = {
  MARKER,
  AGENT_LOGINS,
  isAgentLogin,
  main,
  alreadyCredited,
  suggestTypes,
  checklistText,
};
