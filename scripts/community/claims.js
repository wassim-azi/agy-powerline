// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// `/claim` and `/unclaim` on issues labelled good first issue or help wanted,
// and the daily pass that reminds and frees claims with no linked pull request
// (.github/workflows/claim.yml). Every decision is a pure function below,
// tested in tests/shared/community.test.js; main() only fetches, decides and acts.
// Usage: node scripts/community/claims.js command|sweep

const { createClient, sameLogin, checkLogin, hasMarker, formatDay } = require("./github");

const DAY_MS = 24 * 60 * 60 * 1000;
const CLAIM_DAYS = 7;
const REMIND_DAYS = 4;
const CLAIM_LABELS = ["good first issue", "help wanted"];

// --- pure decisions ----------------------------------------------------------

// The command must open the comment, so "I'll /claim this" or "/claimed"
// don't assign anyone. `/unclaim @login` lets the maintainer free someone else.
function parseCommand(body) {
  const match = /^\/(claim|unclaim)(?:\s+([\s\S]*))?$/.exec(String(body || "").trim());
  if (!match) return null;
  if (match[1] === "claim") return { command: "claim" };
  const target = /^@([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))(?![A-Za-z0-9-])/.exec(match[2] || "");
  return { command: "unclaim", target: target ? target[1] : "" };
}

function isClaimable(labels) {
  return (labels || []).some((label) =>
    CLAIM_LABELS.includes(String((label && label.name) || label).toLowerCase())
  );
}

// The rules run in order and the first that fails decides the reply.
// `assignees` comes from a fresh read of the issue, not from the event.
// `otherClaims` are the commenter's other open, claimable issues.
function claimDecision({ commenter, commenterType, issue, assignees, otherClaims, maintainer }) {
  if (commenterType === "Bot") return { ok: false, reason: "bot" };
  if (issue.state !== "open") return { ok: false, reason: "closed" };
  if (!isClaimable(issue.labels)) return { ok: false, reason: "label" };
  if (assignees.length) {
    const self = assignees.find((login) => sameLogin(login, commenter));
    return self
      ? { ok: false, reason: "self", holder: self }
      : { ok: false, reason: "taken", holder: assignees[0] };
  }
  const others = (otherClaims || []).filter((other) => other.number !== issue.number);
  if (others.length && !sameLogin(commenter, maintainer)) {
    return { ok: false, reason: "limit", other: others[0] };
  }
  return { ok: true };
}

function unclaimDecision({ commenter, commenterType, target, assignees, maintainer }) {
  if (commenterType === "Bot") return { ok: false, reason: "bot" };
  const who = target || commenter;
  if (!sameLogin(who, commenter) && !sameLogin(commenter, maintainer)) {
    return { ok: false, reason: "not-maintainer", who };
  }
  const held = assignees.find((login) => sameLogin(login, who));
  if (!held) return { ok: false, reason: "not-assigned", who };
  return { ok: true, who: held, self: sameLogin(held, commenter) };
}

// The claim date is the latest `assigned` event for that person: an event,
// not comment text, so nobody can backdate or extend a claim by hand.
function claimedAt(events, login) {
  let latest = null;
  for (const event of events || []) {
    if (event.event !== "assigned" || !sameLogin(event.assignee && event.assignee.login, login)) {
      continue;
    }
    const at = new Date(event.created_at);
    if (!Number.isNaN(at.getTime()) && (!latest || at > latest)) latest = at;
  }
  return latest;
}

// An open pull request by the claimant that references the issue keeps the
// claim for as long as it stays open.
function hasLinkedOpenPr(timeline, login) {
  return (timeline || []).some((item) => {
    const source = item.event === "cross-referenced" && item.source && item.source.issue;
    return Boolean(
      source &&
      source.pull_request &&
      source.state === "open" &&
      sameLogin(source.user && source.user.login, login)
    );
  });
}

function claimAction({ claimedAt: claimed, now, hasLinkedOpenPr: linked, reminderPosted }) {
  if (linked) return "none";
  const days = (new Date(now).getTime() - new Date(claimed).getTime()) / DAY_MS;
  if (days >= CLAIM_DAYS) return "expire";
  if (days >= REMIND_DAYS && !reminderPosted) return "remind";
  return "none";
}

function freesOn(claimed) {
  return new Date(new Date(claimed).getTime() + CLAIM_DAYS * DAY_MS);
}

function reminderMarker(login, claimed) {
  return `<!-- agy-powerline:claim-reminder:${String(login).toLowerCase()}:${new Date(claimed).toISOString()} -->`;
}

function expiryMarker(login, claimed) {
  return `<!-- agy-powerline:claim-expired:${String(login).toLowerCase()}:${new Date(claimed).toISOString()} -->`;
}

// --- replies -----------------------------------------------------------------

function goodFirstIssuesUrl(repository) {
  return `https://github.com/${repository}/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22+no%3Aassignee`;
}

function contributingUrl(repository) {
  return `https://github.com/${repository}/blob/main/.github/CONTRIBUTING.md`;
}

function claimReply(decision, { login, number, repository, maintainer, holderSince }) {
  switch (decision.reason) {
    case undefined:
      return (
        `It's yours, @${login}! Please open a pull request (a draft is fine) that says ` +
        `\`Closes #${number}\` within **${CLAIM_DAYS} days**. If you need more time, just comment ` +
        "here. If you change your mind, comment `/unclaim`. Setup and rules: " +
        `[CONTRIBUTING.md](${contributingUrl(repository)}).`
      );
    case "bot":
      return "Bots can't claim issues.";
    case "closed":
      return (
        `@${login}, this issue is closed, so it can't be claimed. ` +
        `The [good first issues](${goodFirstIssuesUrl(repository)}) are open and free to pick up.`
      );
    case "label":
      return (
        `@${login}, \`/claim\` works on issues labelled \`good first issue\` or \`help wanted\`. ` +
        "For this one, say in a comment what you'd like to do and wait for the maintainer to " +
        "assign it to you."
      );
    case "self":
      return (
        `@${login}, you already hold this issue` +
        (holderSince ? `, since ${formatDay(holderSince)}` : "") +
        `. A pull request that says \`Closes #${number}\` keeps it yours.`
      );
    case "taken": {
      if (sameLogin(decision.holder, maintainer) || !holderSince) {
        return `@${login}, @${decision.holder} holds this issue. Please pick another one.`;
      }
      return (
        `@${login}, @${decision.holder} holds this issue, since ${formatDay(holderSince)}. ` +
        `If there's no linked pull request by ${formatDay(freesOn(holderSince))}, it frees up ` +
        "and you can `/claim` it then."
      );
    }
    case "limit":
      return (
        `@${login}, you already hold [#${decision.other.number}](${decision.other.html_url}). ` +
        "One claim at a time keeps issues free for others: open a pull request for that one, " +
        "or comment `/unclaim` on it, then claim this one."
      );
    default:
      return "";
  }
}

function unclaimReply(decision, { login }) {
  if (decision.ok) {
    return decision.self
      ? "Unassigned, thanks for letting us know. This issue is open for someone else."
      : `Unassigned @${decision.who}. This issue is open for someone else.`;
  }
  switch (decision.reason) {
    case "bot":
      return "Bots can't claim issues.";
    case "not-maintainer":
      return `@${login}, only the maintainer can unclaim an issue for someone else.`;
    case "not-assigned":
      return sameLogin(decision.who, login)
        ? `@${login}, you don't hold this issue, so there's nothing to unclaim.`
        : `\`${decision.who}\` doesn't hold this issue.`;
    default:
      return "";
  }
}

function reminderText({ login, number, claimed }) {
  return (
    `@${login}, how is it going? If you're still on it, opening a draft pull request with ` +
    `\`Closes #${number}\` keeps the issue yours. Without one, the issue frees up on ` +
    `${formatDay(freesOn(claimed))}.\n\n${reminderMarker(login, claimed)}`
  );
}

function expiryText({ login, claimed }) {
  return (
    `This issue is free again, since there's no linked pull request after ${CLAIM_DAYS} days. ` +
    `Thanks for looking at it, @${login}. You're welcome to \`/claim\` it again if you come ` +
    `back to it.\n\n${expiryMarker(login, claimed)}`
  );
}

// --- GitHub ------------------------------------------------------------------

async function openClaims(gh, login) {
  const found = new Map();
  for (const label of CLAIM_LABELS) {
    const q = `repo:${gh.repository} is:issue is:open assignee:${checkLogin(login)} label:"${label}"`;
    const data = await gh.get(`/search/issues?q=${encodeURIComponent(q)}&per_page=100`);
    for (const item of data.items || []) found.set(item.number, item);
  }
  return [...found.values()];
}

async function handleCommand(gh, env) {
  const command = parseCommand(env.COMMENT_BODY);
  // The workflow's `if:` can't trim, so it lets through any comment that
  // contains a command; only one that opens the comment counts.
  if (!command) return console.log("Not a /claim or /unclaim comment.");
  const number = Number(env.ISSUE_NUMBER);
  if (!Number.isInteger(number) || number < 1) throw new Error("ISSUE_NUMBER is not set");
  const login = checkLogin(env.COMMENTER);
  const maintainer = env.GITHUB_REPOSITORY_OWNER;
  const issuePath = `${gh.repoPath}/issues/${number}`;
  // Read again right before deciding: another claim may have landed since the
  // event fired.
  const issue = await gh.get(issuePath);
  const assignees = (issue.assignees || []).map((a) => a.login);

  if (command.command === "unclaim") {
    const decision = unclaimDecision({
      commenter: login,
      commenterType: env.COMMENTER_TYPE,
      target: command.target,
      assignees,
      maintainer,
    });
    if (decision.ok) {
      await gh.request("DELETE", `${issuePath}/assignees`, { assignees: [decision.who] });
    }
    console.log(`#${number} /unclaim by ${login}: ${decision.ok ? "unassigned" : decision.reason}`);
    return gh.comment(number, unclaimReply(decision, { login }));
  }

  const otherClaims =
    env.COMMENTER_TYPE === "Bot" || assignees.length ? [] : await openClaims(gh, login);
  const decision = claimDecision({
    commenter: login,
    commenterType: env.COMMENTER_TYPE,
    issue,
    assignees,
    otherClaims,
    maintainer,
  });
  let holderSince = null;
  if (decision.holder) {
    const events = await gh.list(`${issuePath}/events?per_page=100`);
    holderSince = claimedAt(events, decision.holder);
  }
  if (decision.ok) {
    const res = await gh.request("POST", `${issuePath}/assignees`, { assignees: [login] });
    // GitHub answers 201 even when it silently drops an assignee it won't accept.
    const assigned = ((res.data && res.data.assignees) || []).some((a) =>
      sameLogin(a.login, login)
    );
    if (!assigned) {
      console.log(`#${number} /claim by ${login}: GitHub did not accept the assignee`);
      return gh.comment(
        number,
        `@${login}, GitHub didn't let me assign this issue to you. The maintainer will take a look.`
      );
    }
  }
  console.log(`#${number} /claim by ${login}: ${decision.ok ? "assigned" : decision.reason}`);
  return gh.comment(
    number,
    claimReply(decision, {
      login,
      number,
      repository: gh.repository,
      maintainer,
      holderSince,
    })
  );
}

async function sweep(gh, env, now = new Date()) {
  const maintainer = env.GITHUB_REPOSITORY_OWNER;
  const issues = new Map();
  for (const label of CLAIM_LABELS) {
    const route = `${gh.repoPath}/issues?state=open&labels=${encodeURIComponent(label)}&per_page=100`;
    for (const issue of await gh.list(route)) {
      if (!issue.pull_request) issues.set(issue.number, issue);
    }
  }
  let failed = false;
  for (const issue of issues.values()) {
    const holders = (issue.assignees || [])
      .map((a) => a.login)
      .filter((login) => !sameLogin(login, maintainer));
    if (!holders.length) continue;
    const issuePath = `${gh.repoPath}/issues/${issue.number}`;
    try {
      const [events, timeline, comments] = await Promise.all([
        gh.list(`${issuePath}/events?per_page=100`),
        gh.list(`${issuePath}/timeline?per_page=100`),
        gh.comments(issue.number),
      ]);
      for (const login of holders) {
        const claimed = claimedAt(events, login);
        if (!claimed) {
          console.log(`#${issue.number} ${login}: no assigned event, skipped`);
          continue;
        }
        const action = claimAction({
          claimedAt: claimed,
          now,
          hasLinkedOpenPr: hasLinkedOpenPr(timeline, login),
          reminderPosted: hasMarker(comments, reminderMarker(login, claimed)),
        });
        console.log(`#${issue.number} ${login}: ${action}`);
        if (action === "remind") {
          await gh.comment(issue.number, reminderText({ login, number: issue.number, claimed }));
        } else if (action === "expire") {
          // The comment goes first, guarded by its marker, so a failed
          // unassign is retried next run without a second comment.
          if (!hasMarker(comments, expiryMarker(login, claimed))) {
            await gh.comment(issue.number, expiryText({ login, claimed }));
          }
          await gh.request("DELETE", `${issuePath}/assignees`, { assignees: [login] });
        }
      }
    } catch (err) {
      failed = true;
      console.error(`#${issue.number}: ${err.message}`);
    }
  }
  if (failed) process.exitCode = 1;
}

async function main(mode, env = process.env, gh = createClient()) {
  if (mode === "command") return handleCommand(gh, env);
  if (mode === "sweep") return sweep(gh, env);
  throw new Error("usage: node scripts/community/claims.js command|sweep");
}

if (require.main === module) {
  main(process.argv[2]).catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}

module.exports = {
  main,
  CLAIM_DAYS,
  REMIND_DAYS,
  CLAIM_LABELS,
  parseCommand,
  isClaimable,
  claimDecision,
  unclaimDecision,
  claimedAt,
  hasLinkedOpenPr,
  claimAction,
  freesOn,
  reminderMarker,
  expiryMarker,
  claimReply,
  unclaimReply,
  reminderText,
  expiryText,
};
