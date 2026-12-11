// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Labels pull requests, welcomes a person's first one and thanks an outside
// contributor once theirs is merged (.github/workflows/pull-requests.yml).
// That workflow runs on workflow_run after "Pull request events", because
// GitHub blocks pull_request_target by default in public repositories: it runs
// this script as it is on the default branch, with a token that can label and
// comment on fork pull requests too. Nothing from the pull request runs here.
// The run only names a branch and a commit; the pull request is looked up
// through the API and must have that commit as its head, so a fork can't point
// this script at another pull request.
// Usage: node scripts/community/pull-requests.js

const { createClient, checkLogin, sameLogin, hasMarker } = require("./github");
const credits = require("./credits");

const WELCOME_MARKER = "<!-- agy-powerline:welcome -->";
const THANKS_MARKER = "<!-- agy-powerline:thanks -->";

// Release notes group pull requests by these labels (.github/release.yml).
// A label applies when the branch name or any changed file matches.
const DOC_FILES = [".github/CONTRIBUTING.md", "SECURITY.md", ".github/CODE_OF_CONDUCT.md"];
const LABEL_RULES = [
  ["bug", { branch: /^fix\// }],
  ["enhancement", { branch: /^feat\// }],
  [
    "documentation",
    {
      branch: /^docs\//,
      file: (f) => f.startsWith("docs/") || /^README[^/]*\.md$/.test(f) || DOC_FILES.includes(f),
    },
  ],
  ["theme", { file: (f) => f === "src/lib/themes.js" }],
  ["widget", { file: (f) => f === "src/lib/catalog.js" }],
  ["github_actions", { file: (f) => f.startsWith(".github/workflows/") }],
  ["platform: windows", { file: (f) => f === "tests/platform/windows.test.js" }],
  ["platform: macos", { file: (f) => f === "tests/platform/macos.test.js" }],
  ["platform: linux", { file: (f) => f === "tests/platform/linux.test.js" }],
];

const WELCOME_TEXT = [
  WELCOME_MARKER,
  "Thanks for your first pull request to agy-powerline!",
  "",
  "A few things that help it get merged quickly:",
  "",
  "- `npm test`, `npm run lint` and `npm run format:check` pass. If the bar's output changed on purpose, run `npm run test:update` and check the snapshot diff.",
  "- User-visible changes have a line in `CHANGELOG.md` under `[Unreleased]`.",
  "- The pull request template is filled in.",
  "- Branch names are `<type>/<topic>`, for example `fix/quota-reset` or `feat/battery-widget`. Commit messages follow Conventional Commits (`feat: …`, `fix: …`, at most 100 characters). `npm install` installs a hook that checks commit messages before each commit, and CI checks every commit message and the pull request title.",
  "",
  "[CONTRIBUTING.md](https://github.com/wassim-azi/agy-powerline/blob/main/.github/CONTRIBUTING.md) has the details, including how to add a widget or a theme.",
  "",
  "The maintainer aims to review new pull requests within 1 day.",
].join("\n");

function thanksText(author) {
  return [
    THANKS_MARKER,
    `Merged, thanks @${author}! You'll be credited in the next release notes.`,
    "",
    "If agy-powerline is useful to you, a ⭐ helps other agy users find it.",
  ].join("\n");
}

function labelsFor({ branch, files }) {
  const names = (files || []).map((f) => String(f).replace(/\\/g, "/"));
  return LABEL_RULES.filter(
    ([, rule]) =>
      (rule.branch && rule.branch.test(String(branch || ""))) ||
      (rule.file && names.some(rule.file))
  ).map(([label]) => label);
}

// Bots, AI agent accounts and the maintainer get labels but no welcome and no
// thanks.
function isOutsideAuthor(user, maintainer) {
  const login = user && user.login;
  return (
    Boolean(login) &&
    user.type !== "Bot" &&
    !credits.isAgentLogin(login) &&
    !sameLogin(login, maintainer)
  );
}

// What to do for a pull request, from plain data: which labels to add, and
// whether to welcome or thank its author. earlierPullRequests counts the
// author's other pull requests in this repository.
function planFor({ pr, files, maintainer, earlierPullRequests = 0 }) {
  const outside = isOutsideAuthor(pr.user, maintainer);
  if (pr.state === "open") {
    const have = new Set((pr.labels || []).map((l) => l.name));
    return {
      labels: labelsFor({ branch: pr.head && pr.head.ref, files }).filter((l) => !have.has(l)),
      welcome: outside && earlierPullRequests === 0,
      thanks: false,
    };
  }
  return { labels: [], welcome: false, thanks: outside && Boolean(pr.merged_at) };
}

// A branch name reaches only a URL query (encoded) and a concurrency group.
function checkBranch(branch) {
  const name = String(branch || "");
  if (!name || name.length > 255 || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new Error("HEAD_BRANCH is not a branch name");
  }
  return name;
}

async function findPullRequest(gh, { headOwner, headBranch, headSha }) {
  const head = encodeURIComponent(`${headOwner}:${headBranch}`);
  const prs = await gh.list(`${gh.repoPath}/pulls?state=all&head=${head}&per_page=100`);
  return prs.find((p) => p.head && p.head.sha === headSha) || null;
}

async function countEarlierPullRequests(gh, author, number) {
  const q = encodeURIComponent(`repo:${gh.repository} is:pr author:${author}`);
  const found = await gh.get(`/search/issues?q=${q}&per_page=100`);
  return ((found && found.items) || []).filter((item) => item.number !== number).length;
}

async function main(env = process.env, gh = createClient()) {
  const headSha = String(env.HEAD_SHA || "");
  if (!/^[0-9a-f]{40}$/.test(headSha)) throw new Error("HEAD_SHA is not set");
  const headOwner = checkLogin(env.HEAD_OWNER);
  const headBranch = checkBranch(env.HEAD_BRANCH);
  const maintainer = checkLogin(env.GITHUB_REPOSITORY_OWNER);

  const pr = await findPullRequest(gh, { headOwner, headBranch, headSha });
  if (!pr) return console.log(`No pull request has ${headOwner}:${headBranch} at ${headSha}.`);
  const number = pr.number;
  const author = checkLogin(pr.user && pr.user.login);

  const open = pr.state === "open";
  const files = open
    ? (await gh.list(`${gh.repoPath}/pulls/${number}/files?per_page=100`)).map((f) => f.filename)
    : [];
  const earlierPullRequests =
    open && isOutsideAuthor(pr.user, maintainer)
      ? await countEarlierPullRequests(gh, author, number)
      : 0;
  const plan = planFor({ pr, files, maintainer, earlierPullRequests });

  if (plan.labels.length) {
    await gh.request("POST", `${gh.repoPath}/issues/${number}/labels`, { labels: plan.labels });
    console.log(`#${number}: labeled ${plan.labels.join(", ")}.`);
  }
  if (!plan.welcome && !plan.thanks) return;

  const comments = await gh.comments(number);
  if (plan.welcome && !hasMarker(comments, WELCOME_MARKER)) {
    await gh.comment(number, WELCOME_TEXT);
    console.log(`#${number}: welcomed @${author}.`);
  }
  if (plan.thanks) {
    if (!hasMarker(comments, THANKS_MARKER)) {
      await gh.comment(number, thanksText(author));
      console.log(`#${number}: thanked @${author}.`);
    }
    await credits.main(
      { ...env, PR_NUMBER: String(number), PR_AUTHOR: author, MERGE_SHA: pr.merge_commit_sha },
      gh
    );
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}

module.exports = {
  WELCOME_MARKER,
  THANKS_MARKER,
  WELCOME_TEXT,
  thanksText,
  labelsFor,
  planFor,
  checkBranch,
  main,
};
