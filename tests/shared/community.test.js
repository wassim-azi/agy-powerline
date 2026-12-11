// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// The decisions behind the community workflows (claims, review queue, credits,
// pull request labels, welcomes and thanks): pure functions fed plain data and
// a fixed clock, or a fake GitHub client, so no network and no GitHub.

const { record } = require("../helpers");
const { nextLink, hasMarker } = require("../../scripts/community/github");
const claims = require("../../scripts/community/claims");
const queue = require("../../scripts/community/review-queue");
const credits = require("../../scripts/community/credits");
const pulls = require("../../scripts/community/pull-requests");

const MAINTAINER = "owner";
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-12-11T12:00:00Z");

function ago(ms) {
  return new Date(NOW.getTime() - ms).toISOString();
}

function issue(overrides = {}) {
  return { number: 7, state: "open", labels: [{ name: "good first issue" }], ...overrides };
}

function claim(overrides = {}) {
  return claims.claimDecision({
    commenter: "alice",
    commenterType: "User",
    issue: issue(),
    assignees: [],
    otherClaims: [],
    maintainer: MAINTAINER,
    ...overrides,
  });
}

function pr(overrides = {}) {
  return {
    number: 12,
    url: "https://github.com/o/r/pull/12",
    author: "alice",
    authorType: "User",
    draft: false,
    createdAt: ago(30 * HOUR),
    headDate: ago(30 * HOUR),
    checkRuns: [{ status: "completed", conclusion: "success" }],
    combinedStatus: { state: "pending", total_count: 0 },
    reviews: [],
    ...overrides,
  };
}

function queued(prs) {
  return queue.selectQueue(prs, { maintainer: MAINTAINER, now: NOW }).map((p) => p.number);
}

function checkCommands() {
  const cases = [
    ["/claim", { command: "claim" }],
    ["  /claim  ", { command: "claim" }],
    ["/claim please", { command: "claim" }],
    ["\n/claim\nI'd like to try this", { command: "claim" }],
    ["/claimed", null],
    ["I'll /claim this", null],
    ["", null],
    [undefined, null],
    ["/unclaim", { command: "unclaim", target: "" }],
    ["/unclaim @Bob-2", { command: "unclaim", target: "Bob-2" }],
    ["/unclaimed", null],
  ];
  for (const [body, expected] of cases) {
    const got = claims.parseCommand(body);
    record(
      `claims: ${JSON.stringify(body)} is ${expected ? expected.command : "no command"}`,
      JSON.stringify(got) === JSON.stringify(expected),
      JSON.stringify(got)
    );
  }
}

function checkClaimDecision() {
  const cases = [
    ["a bot can't claim", claim({ commenterType: "Bot" }), "bot"],
    ["a closed issue can't be claimed", claim({ issue: issue({ state: "closed" }) }), "closed"],
    [
      "an issue without either label can't be claimed",
      claim({ issue: issue({ labels: [{ name: "bug" }] }) }),
      "label",
    ],
    [
      "help wanted can be claimed",
      claim({ issue: issue({ labels: [{ name: "Help Wanted" }] }) }),
      undefined,
    ],
    ["an assigned issue names its holder", claim({ assignees: ["bob"] }), "taken"],
    ["the holder claiming again is told they hold it", claim({ assignees: ["Alice"] }), "self"],
    [
      "someone holding another claim is refused",
      claim({ otherClaims: [{ number: 3, html_url: "https://github.com/o/r/issues/3" }] }),
      "limit",
    ],
    [
      "this issue itself doesn't count as another claim",
      claim({ otherClaims: [{ number: 7 }] }),
      undefined,
    ],
    [
      "the maintainer is exempt from the one-claim limit",
      claim({ commenter: "Owner", otherClaims: [{ number: 3 }] }),
      undefined,
    ],
    ["a free, labelled issue is assigned", claim(), undefined],
  ];
  for (const [name, decision, reason] of cases) {
    record(
      `claims: ${name}`,
      decision.reason === reason && decision.ok === (reason === undefined),
      JSON.stringify(decision)
    );
  }
  const assigned = claim({ assignees: ["bob"] });
  record("claims: the holder is reported", assigned.holder === "bob", JSON.stringify(assigned));
  // The rules run in order: a bot on a closed issue gets the bot reply.
  const order = claim({ commenterType: "Bot", issue: issue({ state: "closed" }) });
  record("claims: the first failing rule decides", order.reason === "bot", order.reason);

  const reply = claims.claimReply(
    { ok: true },
    { login: "alice", number: 7, repository: "o/r", maintainer: MAINTAINER }
  );
  record(
    "claims: the success reply gives 7 days and Closes #N",
    reply.includes("@alice") && reply.includes("`Closes #7`") && reply.includes("**7 days**"),
    reply
  );
  const held = claims.claimReply(
    { ok: false, reason: "taken", holder: "bob" },
    { login: "alice", number: 7, repository: "o/r", maintainer: MAINTAINER, holderSince: NOW }
  );
  record(
    "claims: the assigned reply says since when and when it frees up",
    held.includes("@bob") && held.includes("2026-12-11") && held.includes("2026-12-18"),
    held
  );
}

function checkUnclaim() {
  const base = { commenter: "alice", commenterType: "User", target: "", maintainer: MAINTAINER };
  const cases = [
    ["the holder can unclaim", { assignees: ["alice"] }, true, undefined],
    ["someone who doesn't hold it is told so", { assignees: ["bob"] }, false, "not-assigned"],
    [
      "only the maintainer can unclaim someone else",
      { target: "bob", assignees: ["bob"] },
      false,
      "not-maintainer",
    ],
    [
      "the maintainer can unclaim anyone",
      { commenter: "owner", target: "bob", assignees: ["bob"] },
      true,
      undefined,
    ],
  ];
  for (const [name, overrides, ok, reason] of cases) {
    const decision = claims.unclaimDecision({ ...base, ...overrides });
    record(
      `claims: ${name}`,
      decision.ok === ok && decision.reason === reason,
      JSON.stringify(decision)
    );
  }
  const self = claims.unclaimReply(claims.unclaimDecision({ ...base, assignees: ["alice"] }), {
    login: "alice",
  });
  record(
    "claims: the unclaim reply frees the issue",
    self === "Unassigned, thanks for letting us know. This issue is open for someone else.",
    self
  );
}

function checkClaimAction() {
  const at = (days, extra = {}) =>
    claims.claimAction({
      claimedAt: ago(days * DAY),
      now: NOW,
      hasLinkedOpenPr: false,
      reminderPosted: false,
      ...extra,
    });
  const cases = [
    ["day 3.9", at(3.9), "none"],
    ["day 4", at(4), "remind"],
    ["day 6.9", at(6.9), "remind"],
    ["day 6.9 after the reminder", at(6.9, { reminderPosted: true }), "none"],
    ["day 7", at(7), "expire"],
    ["day 7 after the reminder", at(7, { reminderPosted: true }), "expire"],
    ["day 4 with a linked PR", at(4, { hasLinkedOpenPr: true }), "none"],
    ["day 7 with a linked PR", at(7, { hasLinkedOpenPr: true }), "none"],
    ["day 30 with a linked PR", at(30, { hasLinkedOpenPr: true }), "none"],
  ];
  for (const [name, got, expected] of cases) {
    record(`claims: ${name} is ${expected}`, got === expected, got);
  }
}

function checkClaimEvents() {
  const events = [
    { event: "assigned", assignee: { login: "alice" }, created_at: "2026-12-01T10:00:00Z" },
    { event: "unassigned", assignee: { login: "alice" }, created_at: "2026-12-02T10:00:00Z" },
    { event: "assigned", assignee: { login: "Alice" }, created_at: "2026-12-05T10:00:00Z" },
    { event: "assigned", assignee: { login: "bob" }, created_at: "2026-12-09T10:00:00Z" },
    { event: "commented", created_at: "2026-12-10T10:00:00Z" },
  ];
  const at = claims.claimedAt(events, "alice");
  record(
    "claims: the claim date is the latest assigned event for that login",
    at && at.toISOString() === "2026-12-05T10:00:00.000Z",
    String(at)
  );
  record(
    "claims: no assigned event means no claim date",
    claims.claimedAt(events, "carol") === null
  );

  const ref = (issueOverrides) => ({
    event: "cross-referenced",
    source: {
      issue: {
        pull_request: { url: "x" },
        state: "open",
        user: { login: "alice" },
        ...issueOverrides,
      },
    },
  });
  const cases = [
    ["an open PR by the claimant", [ref({})], true],
    ["a closed PR", [ref({ state: "closed" })], false],
    ["a PR by someone else", [ref({ user: { login: "bob" } })], false],
    ["an issue, not a PR", [ref({ pull_request: undefined })], false],
    ["no references", [], false],
  ];
  for (const [name, timeline, expected] of cases) {
    record(
      `claims: ${name} ${expected ? "keeps" : "doesn't keep"} the claim`,
      claims.hasLinkedOpenPr(timeline, "alice") === expected
    );
  }

  const claimed = "2026-12-05T10:00:00Z";
  const reminder = claims.reminderText({ login: "alice", number: 7, claimed });
  record(
    "claims: the reminder names day 7 and carries its marker",
    reminder.includes("2026-12-12") &&
      hasMarker([{ body: reminder }], claims.reminderMarker("Alice", claimed)),
    reminder
  );
  record(
    "claims: a reminder for an older claim doesn't count for a new one",
    !hasMarker([{ body: reminder }], claims.reminderMarker("alice", "2026-12-08T10:00:00Z"))
  );
}

function checkReviewQueue() {
  const cases = [
    ["a green PR waiting 30 h", [pr()], [12]],
    ["a draft", [pr({ draft: true })], []],
    ["the maintainer's own PR", [pr({ author: "Owner" })], []],
    ["a bot's PR", [pr({ author: "dependabot[bot]", authorType: "Bot" })], []],
    [
      "failing CI",
      [
        pr({
          checkRuns: [
            { status: "completed", conclusion: "success" },
            { status: "completed", conclusion: "failure" },
          ],
        }),
      ],
      [],
    ],
    ["pending CI", [pr({ checkRuns: [{ status: "in_progress", conclusion: null }] })], []],
    ["no check runs", [pr({ checkRuns: [] })], []],
    [
      "neutral and skipped checks",
      [
        pr({
          checkRuns: [
            { status: "completed", conclusion: "neutral" },
            { status: "completed", conclusion: "skipped" },
          ],
        }),
      ],
      [12],
    ],
    ["a failing commit status", [pr({ combinedStatus: { state: "failure", total_count: 1 } })], []],
    [
      "a maintainer review after the last commit",
      [pr({ reviews: [{ user: { login: "owner" }, submitted_at: ago(2 * HOUR) }] })],
      [],
    ],
    [
      "a maintainer review before the last commit",
      [pr({ reviews: [{ user: { login: "owner" }, submitted_at: ago(40 * HOUR) }] })],
      [12],
    ],
    [
      "someone else's review",
      [pr({ reviews: [{ user: { login: "bob" }, submitted_at: ago(2 * HOUR) }] })],
      [12],
    ],
    ["23 h waiting", [pr({ createdAt: ago(23 * HOUR), headDate: ago(23 * HOUR) })], []],
    ["25 h waiting", [pr({ createdAt: ago(25 * HOUR), headDate: ago(25 * HOUR) })], [12]],
    [
      "an old PR with a push 23 h ago",
      [pr({ createdAt: ago(10 * DAY), headDate: ago(23 * HOUR) })],
      [],
    ],
    [
      "a PR opened 23 h ago on older commits",
      [pr({ createdAt: ago(23 * HOUR), headDate: ago(10 * DAY) })],
      [],
    ],
  ];
  for (const [name, prs, expected] of cases) {
    const got = queued(prs);
    record(
      `review queue: ${name} ${expected.length ? "is" : "isn't"} listed`,
      JSON.stringify(got) === JSON.stringify(expected),
      JSON.stringify(got)
    );
  }
  const order = queued([
    pr({ number: 20, createdAt: ago(30 * HOUR), headDate: ago(30 * HOUR) }),
    pr({ number: 15, createdAt: ago(50 * HOUR), headDate: ago(50 * HOUR) }),
  ]);
  record("review queue: the longest wait comes first", order.join() === "15,20", order.join());

  const list = queue.selectQueue([pr()], { maintainer: MAINTAINER, now: NOW });
  const body = queue.queueBody(list);
  record(
    "review queue: the body lists the PR, links the author without a mention and marks the list",
    body.includes("[#12](https://github.com/o/r/pull/12)") &&
      body.includes("[alice](https://github.com/alice)") &&
      !body.includes("@alice") &&
      body.includes("| 30 |") &&
      body.endsWith("<!-- agy-powerline:review-queue:12 -->"),
    body
  );
  const empty = queue.queueBody([]);
  record(
    "review queue: an empty list says so",
    empty.includes("Nothing waiting. 🎉") && empty.endsWith("<!-- agy-powerline:review-queue: -->"),
    empty
  );
}

function checkMarkers() {
  const cases = [
    ["a list", "text\n<!-- agy-powerline:review-queue:12,15 -->", [12, 15]],
    ["an empty marker", "<!-- agy-powerline:review-queue: -->", []],
    ["no marker", "Review queue", []],
    ["no body", null, []],
  ];
  for (const [name, body, expected] of cases) {
    const got = queue.parseMarker(body);
    record(
      `review queue: parses ${name}`,
      JSON.stringify(got) === JSON.stringify(expected),
      JSON.stringify(got)
    );
  }
  const diffs = [
    ["from an empty marker", [], [12, 15], [12, 15]],
    ["only new PRs", [12], [12, 15], [15]],
    ["nothing new", [12, 15], [15], []],
    ["a PR that left and nothing joined", [12], [], []],
  ];
  for (const [name, previous, current, expected] of diffs) {
    const got = queue.newlyQueued(previous, current);
    record(
      `review queue: alerts ${name}`,
      JSON.stringify(got) === JSON.stringify(expected),
      JSON.stringify(got)
    );
  }
  const alert = queue.alertText("owner", [12, 15]);
  record(
    "review queue: the alert mentions the maintainer once",
    alert === "@owner: waiting for review for over 24 hours: #12, #15",
    alert
  );
  record(
    "github: follows the Link header to the next page",
    nextLink(
      '<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=5>; rel="last"'
    ) === "https://api.github.com/x?page=2" && nextLink(null) === ""
  );
}

function checkCredits() {
  const cases = [
    ["docs/i18n/README.fr.md", ["translation"]],
    ["src/lib/i18n.js", ["translation"]],
    ["src/cli/usage-i18n.js", ["translation"]],
    ["src/lib/themes.js", ["design"]],
    ["tests/shared/themes.test.js", ["test"]],
    ["docs/configuration.md", ["doc"]],
    ["README.md", ["doc"]],
    [".github/CONTRIBUTING.md", ["doc"]],
    [".github/workflows/ci.yml", ["infra"]],
    ["scripts/site/build.js", ["infra"]],
    ["src/lib/widgets.js", ["code"]],
    ["package.json", ["code"]],
  ];
  for (const [file, expected] of cases) {
    const got = credits.suggestTypes([file]);
    record(
      `credits: ${file} suggests ${expected.join(",")}`,
      got.join(",") === expected.join(","),
      got.join(",")
    );
  }
  const mixed = [
    ["docs and tests", ["docs/faq.md", "tests/shared/cli.test.js", "CHANGELOG.md"], "doc,test"],
    ["only CHANGELOG.md", ["CHANGELOG.md"], "code"],
    ["no files", [], "code"],
    [
      "a theme with its tests and README lists",
      ["src/lib/themes.js", "tests/snapshots/x.txt", "README.md", "src/lib/themes.js"],
      "design,doc,test",
    ],
  ];
  for (const [name, files, expected] of mixed) {
    const got = credits.suggestTypes(files).join(",");
    record(`credits: ${name} suggests ${expected}`, got === expected, got);
  }

  const changelog = [
    "### Added",
    "- `dark-x` theme (#42, Thanks @Alice)",
    "- Clock widget (#7, thanks @alice-b)",
    "- Battery widget (#99, thanks @other)",
    "- Fixed thing (#420, thanks @carol)",
  ].join("\n");
  const credited = [
    ["a credit in a different case", 42, "alice", true],
    ["a different PR number on the same line", 43, "alice", false],
    ["a login that only starts the same", 7, "alice", false],
    ["thanks @other doesn't credit the author", 99, "alice", false],
    ["#42 doesn't match #420", 42, "carol", false],
    ["no line at all", 5, "alice", false],
  ];
  for (const [name, number, author, expected] of credited) {
    record(
      `credits: ${name} ${expected ? "counts" : "doesn't count"}`,
      credits.alreadyCredited(changelog, number, author) === expected
    );
  }
  record(
    "credits: the claude account is never credited, in any case",
    credits.isAgentLogin("claude") &&
      credits.isAgentLogin("Claude") &&
      !credits.isAgentLogin("alice")
  );
  const text = credits.checklistText({
    maintainer: "owner",
    author: "alice",
    number: 42,
    types: ["doc", "test"],
  });
  record(
    "credits: the checklist lists both steps for the maintainer, with its marker",
    text.startsWith(credits.MARKER) &&
      text.includes("@owner: credit checklist for this pull request:") &&
      text.includes("- [ ] Add `, thanks @alice` to this PR's line in `CHANGELOG.md`") &&
      text.includes("`(#42, thanks @alice)`") &&
      text.includes("- [ ] Run `npx all-contributors-cli@6.26.1 add alice doc,test`"),
    text
  );
}

// A GitHub client that answers from plain data and keeps what was posted.
function fakeGitHub({ pulls: prs = [], files = [], search = [], comments = [], changelog = "" }) {
  const posted = { labels: [], comments: [] };
  const repoPath = "/repos/owner/agy-powerline";
  const gh = {
    repository: "owner/agy-powerline",
    repoPath,
    posted,
    list: async (route) => {
      if (route.startsWith(`${repoPath}/pulls?`)) {
        const head = decodeURIComponent(/head=([^&]+)/.exec(route)[1]);
        return prs.filter((p) => `${p.head.user.login}:${p.head.ref}` === head);
      }
      if (/\/pulls\/\d+\/files/.test(route)) return files.map((filename) => ({ filename }));
      throw new Error(`unexpected list ${route}`);
    },
    get: async (route) => {
      if (route.startsWith("/search/issues")) return { items: search };
      if (route.includes("/contents/CHANGELOG.md")) {
        return { content: Buffer.from(changelog).toString("base64") };
      }
      throw new Error(`unexpected get ${route}`);
    },
    request: async (method, route, body) => {
      posted.labels.push(...body.labels);
      return { status: 200, data: [] };
    },
    comments: async () => [...comments, ...posted.comments.map((body) => ({ body }))],
    comment: async (number, body) => {
      posted.comments.push(body);
      return {};
    },
  };
  return gh;
}

function pullRequest(overrides = {}) {
  return {
    number: 12,
    state: "open",
    merged_at: null,
    merge_commit_sha: null,
    labels: [],
    user: { login: "alice", type: "User" },
    head: { ref: "feat/battery", sha: "a".repeat(40), user: { login: "alice" } },
    ...overrides,
  };
}

async function quietly(fn) {
  const log = console.log;
  console.log = () => {};
  try {
    return await fn();
  } finally {
    console.log = log;
  }
}

async function checkPullRequests() {
  const labelCases = [
    ["a fix/ branch", { branch: "fix/quota-reset", files: ["src/lib/fit.js"] }, "bug"],
    ["a feat/ branch", { branch: "feat/battery", files: [] }, "enhancement"],
    ["a docs/ branch", { branch: "docs/faq", files: [] }, "documentation"],
    ["a translated README", { branch: "x", files: ["docs/i18n/README.fr.md"] }, "documentation"],
    ["a root README", { branch: "x", files: ["README.md"] }, "documentation"],
    ["a README in a subfolder", { branch: "x", files: ["scripts/README.md"] }, ""],
    ["CONTRIBUTING.md", { branch: "x", files: [".github/CONTRIBUTING.md"] }, "documentation"],
    [
      "a theme on a feat/ branch",
      { branch: "feat/x", files: ["src/lib/themes.js"] },
      "enhancement,theme",
    ],
    ["the widget catalog", { branch: "x", files: ["src/lib/catalog.js"] }, "widget"],
    ["a workflow", { branch: "ci/x", files: [".github/workflows/ci.yml"] }, "github_actions"],
    [
      "Windows paths",
      { branch: "x", files: ["tests\\platform\\windows.test.js"] },
      "platform: windows",
    ],
    ["a branch that only contains fix/", { branch: "feat/fix/x", files: [] }, "enhancement"],
    ["nothing that matches", { branch: "chore/deps", files: ["package.json"] }, ""],
  ];
  for (const [name, input, expected] of labelCases) {
    const got = pulls.labelsFor(input).join(",");
    record(`pull requests: ${name} is labeled "${expected}"`, got === expected, got);
  }

  const plan = (pr, extra = {}) =>
    pulls.planFor({ pr: pullRequest(pr), files: [], maintainer: MAINTAINER, ...extra });
  const plans = [
    ["a first outside pull request is welcomed", plan({}), { welcome: true, thanks: false }],
    ["a second one isn't", plan({}, { earlierPullRequests: 1 }), { welcome: false, thanks: false }],
    [
      "the maintainer's isn't",
      plan({ user: { login: "Owner", type: "User" } }),
      { welcome: false, thanks: false },
    ],
    [
      "a bot's isn't",
      plan({ user: { login: "dependabot[bot]", type: "Bot" } }),
      { welcome: false, thanks: false },
    ],
    [
      "an AI agent account's isn't",
      plan({ user: { login: "claude", type: "User" } }),
      { welcome: false, thanks: false },
    ],
    [
      "a merged outside pull request is thanked",
      plan({ state: "closed", merged_at: "2026-12-11T12:00:00Z" }),
      { welcome: false, thanks: true },
    ],
    ["a closed, unmerged one isn't", plan({ state: "closed" }), { welcome: false, thanks: false }],
    [
      "the maintainer's merged one isn't",
      plan({
        state: "closed",
        merged_at: "2026-12-11T12:00:00Z",
        user: { login: "owner", type: "User" },
      }),
      { welcome: false, thanks: false },
    ],
  ];
  for (const [name, got, expected] of plans) {
    record(
      `pull requests: ${name}`,
      got.welcome === expected.welcome && got.thanks === expected.thanks,
      JSON.stringify(got)
    );
  }
  const labeled = plan({ labels: [{ name: "enhancement" }] });
  record(
    "pull requests: a label the pull request already has isn't added again",
    labeled.labels.length === 0,
    JSON.stringify(labeled.labels)
  );
  record(
    "pull requests: a closed pull request gets no labels",
    plan({ state: "closed" }).labels.length === 0
  );

  const branchOk = ["feat/x", "fix/a b", "x".repeat(255)].every((b) => {
    try {
      return pulls.checkBranch(b) === b;
    } catch {
      return false;
    }
  });
  const branchBad = ["", "a\nb", "a\u0007", "x".repeat(256)].every((b) => {
    try {
      pulls.checkBranch(b);
      return false;
    } catch {
      return true;
    }
  });
  record("pull requests: branch names with control characters are refused", branchOk && branchBad);

  const env = {
    HEAD_SHA: "a".repeat(40),
    HEAD_OWNER: "alice",
    HEAD_BRANCH: "feat/battery",
    GITHUB_REPOSITORY_OWNER: MAINTAINER,
  };

  const other = fakeGitHub({
    pulls: [pullRequest({ head: { ...pullRequest().head, sha: "b".repeat(40) } })],
  });
  await quietly(() => pulls.main(env, other));
  record(
    "pull requests: a run whose commit isn't the pull request's head does nothing",
    other.posted.labels.length === 0 && other.posted.comments.length === 0,
    JSON.stringify(other.posted)
  );

  const first = fakeGitHub({
    pulls: [pullRequest()],
    files: ["src/lib/themes.js"],
    search: [{ number: 12 }],
  });
  await quietly(() => pulls.main(env, first));
  await quietly(() => pulls.main(env, first));
  record(
    "pull requests: a first pull request is labeled and welcomed once",
    first.posted.labels.join(",") === "enhancement,theme,enhancement,theme" &&
      first.posted.comments.length === 1 &&
      first.posted.comments[0] === pulls.WELCOME_TEXT,
    JSON.stringify(first.posted)
  );

  const merged = pullRequest({
    state: "closed",
    merged_at: "2026-12-11T12:00:00Z",
    merge_commit_sha: "c".repeat(40),
  });
  const thanked = fakeGitHub({ pulls: [merged], files: ["docs/faq.md"], changelog: "- x (#12)" });
  await quietly(() => pulls.main(env, thanked));
  await quietly(() => pulls.main(env, thanked));
  const [thanks, checklist, ...extra] = thanked.posted.comments;
  record(
    "pull requests: a merged outside pull request is thanked once, then gets the credit checklist once",
    thanked.posted.labels.length === 0 &&
      thanks === pulls.thanksText("alice") &&
      String(checklist).startsWith(credits.MARKER) &&
      String(checklist).includes("add alice doc") &&
      extra.length === 0,
    JSON.stringify(thanked.posted.comments.map((c) => c.slice(0, 60)))
  );
}

async function run() {
  checkCommands();
  checkClaimDecision();
  checkUnclaim();
  checkClaimAction();
  checkClaimEvents();
  checkReviewQueue();
  checkMarkers();
  checkCredits();
  await checkPullRequests();
}

module.exports = { run };
