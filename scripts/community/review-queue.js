// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Keeps the "Review queue" issue listing outside pull requests with green CI
// that have waited more than a day for the maintainer's review
// (.github/workflows/review-queue.yml). The body is rewritten every run, which
// notifies nobody; a comment mentions the maintainer only when a pull request
// joins the list, so each one pings once rather than once a day.
// Usage: node scripts/community/review-queue.js

const { createClient, sameLogin, formatDay } = require("./github");

const HOUR_MS = 60 * 60 * 1000;
const ALERT_HOURS = 24;
const QUEUE_LABEL = "review-queue";
const QUEUE_TITLE = "Review queue";
const OK_CONCLUSIONS = new Set(["success", "neutral", "skipped"]);
const MARKER = /<!-- agy-powerline:review-queue:([0-9,]*) -->/;

// --- pure decisions ----------------------------------------------------------

// Green means at least one check run, all of them finished and none failed.
// Commit statuses (the older API) count too when there are any.
function ciGreen(checkRuns, combinedStatus) {
  const runs = checkRuns || [];
  if (!runs.length) return false;
  const runsOk = runs.every(
    (run) => run.status === "completed" && OK_CONCLUSIONS.has(run.conclusion)
  );
  const statusOk =
    !combinedStatus || !combinedStatus.total_count || combinedStatus.state === "success";
  return runsOk && statusOk;
}

function reviewedSince(reviews, maintainer, since) {
  const after = new Date(since).getTime();
  return (reviews || []).some(
    (review) =>
      sameLogin(review.user && review.user.login, maintainer) &&
      review.submitted_at &&
      new Date(review.submitted_at).getTime() > after
  );
}

// A new push restarts the wait: the maintainer has new code to read.
function waitingSince(createdAt, headDate) {
  const created = new Date(createdAt);
  const head = new Date(headDate);
  if (Number.isNaN(head.getTime())) return created;
  return head > created ? head : created;
}

function hoursWaiting(since, now) {
  return (new Date(now).getTime() - new Date(since).getTime()) / HOUR_MS;
}

// `prs` are open pull requests with what the API told us about each:
// { number, url, author, authorType, draft, createdAt, headDate, checkRuns,
//   combinedStatus, reviews }. Returns the ones that need an alert, oldest first.
function selectQueue(prs, { maintainer, now }) {
  return (prs || [])
    .filter(
      (pr) =>
        !pr.draft &&
        pr.authorType !== "Bot" &&
        !sameLogin(pr.author, maintainer) &&
        ciGreen(pr.checkRuns, pr.combinedStatus) &&
        !reviewedSince(pr.reviews, maintainer, pr.headDate)
    )
    .map((pr) => {
      const since = waitingSince(pr.createdAt, pr.headDate);
      return {
        number: pr.number,
        url: pr.url,
        author: pr.author,
        since,
        hours: hoursWaiting(since, now),
      };
    })
    .filter((pr) => pr.hours > ALERT_HOURS)
    .sort((a, b) => a.since - b.since || a.number - b.number);
}

function parseMarker(body) {
  const match = MARKER.exec(String(body || ""));
  if (!match) return [];
  return match[1]
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
}

function newlyQueued(previous, current) {
  const before = new Set(previous);
  return current.filter((n) => !before.has(n));
}

// Authors are linked, not @-mentioned, so the table pings nobody.
function queueBody(queue) {
  const lines = [
    `Outside pull requests with green CI that have waited more than ${ALERT_HOURS} hours for a ` +
      "maintainer review. A workflow rewrites this list every day; it isn't edited by hand.",
    "",
  ];
  if (!queue.length) {
    lines.push("Nothing waiting. 🎉");
  } else {
    lines.push(
      "| PR | Author | Waiting since (UTC) | Hours waiting |",
      "| --- | --- | --- | --: |"
    );
    for (const pr of queue) {
      lines.push(
        `| [#${pr.number}](${pr.url}) | [${pr.author}](https://github.com/${pr.author}) | ` +
          `${formatDay(pr.since)} | ${Math.floor(pr.hours)} |`
      );
    }
  }
  lines.push("", `<!-- agy-powerline:review-queue:${queue.map((pr) => pr.number).join(",")} -->`);
  return lines.join("\n");
}

function alertText(maintainer, numbers) {
  const refs = numbers.map((n) => `#${n}`).join(", ");
  return `@${maintainer}: waiting for review for over ${ALERT_HOURS} hours: ${refs}`;
}

// --- GitHub ------------------------------------------------------------------

async function describePr(gh, pr) {
  const base = gh.repoPath;
  const sha = pr.head.sha;
  const [checkRuns, combinedStatus, reviews, commits] = await Promise.all([
    gh.list(`${base}/commits/${sha}/check-runs?per_page=100`, (data) => data.check_runs),
    gh.get(`${base}/commits/${sha}/status`),
    gh.list(`${base}/pulls/${pr.number}/reviews?per_page=100`),
    gh.list(`${base}/pulls/${pr.number}/commits?per_page=100`),
  ]);
  const head = commits[commits.length - 1];
  return {
    number: pr.number,
    url: pr.html_url,
    author: pr.user.login,
    authorType: pr.user.type,
    draft: pr.draft,
    createdAt: pr.created_at,
    headDate: head && head.commit && head.commit.committer && head.commit.committer.date,
    checkRuns,
    combinedStatus,
    reviews,
  };
}

async function findQueueIssue(gh) {
  const route = `${gh.repoPath}/issues?state=open&labels=${QUEUE_LABEL}&sort=created&direction=asc&per_page=100`;
  const issues = (await gh.list(route)).filter((issue) => !issue.pull_request);
  return issues[0] || null;
}

async function main(env = process.env, now = new Date(), gh = createClient()) {
  const maintainer = env.GITHUB_REPOSITORY_OWNER;
  if (!maintainer) throw new Error("GITHUB_REPOSITORY_OWNER is not set");

  const open = await gh.list(`${gh.repoPath}/pulls?state=open&per_page=100`);
  // Only describe the pull requests that could qualify, to spare API calls.
  const candidates = open.filter(
    (pr) => !pr.draft && pr.user.type !== "Bot" && !sameLogin(pr.user.login, maintainer)
  );
  const described = [];
  for (const pr of candidates) described.push(await describePr(gh, pr));
  const queue = selectQueue(described, { maintainer, now });
  const numbers = queue.map((pr) => pr.number);
  const body = queueBody(queue);

  let issue = await findQueueIssue(gh);
  const previous = issue ? parseMarker(issue.body) : [];
  if (!issue) {
    await gh.request(
      "POST",
      `${gh.repoPath}/labels`,
      {
        name: QUEUE_LABEL,
        color: "fbca04",
        description: "Pull requests waiting for a maintainer review",
      },
      { allow: [422] } // the label already exists
    );
    const res = await gh.request("POST", `${gh.repoPath}/issues`, {
      title: QUEUE_TITLE,
      body,
      labels: [QUEUE_LABEL],
    });
    issue = res.data;
    console.log(`Created the queue issue #${issue.number}.`);
  } else if (issue.body !== body) {
    await gh.request("PATCH", `${gh.repoPath}/issues/${issue.number}`, { body });
  }
  console.log(`Waiting over ${ALERT_HOURS} h: ${numbers.length ? numbers.join(", ") : "none"}.`);

  const joined = newlyQueued(previous, numbers);
  if (joined.length) await gh.comment(issue.number, alertText(maintainer, joined));
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}

module.exports = {
  main,
  ALERT_HOURS,
  QUEUE_LABEL,
  ciGreen,
  reviewedSince,
  waitingSince,
  hoursWaiting,
  selectQueue,
  parseMarker,
  newlyQueued,
  queueBody,
  alertText,
};
