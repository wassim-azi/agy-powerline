// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { record } = require("../helpers");
const { getActiveDepth, setActiveDepth } = require("../../src/lib/colors");
const {
  fishPath,
  pathLinkUrl,
  remotePageUrl,
  osc8Link,
  linkGitBranch,
  linkGitSha,
} = require("../../src/lib/links");

async function run() {
  record(
    "osc8Link wraps text in an OSC 8 escape sequence for an https URL",
    osc8Link("x", "https://a.b/c") === "\x1b]8;;https://a.b/c\x07x\x1b]8;;\x07"
  );

  const prevDepth = getActiveDepth();
  let noColorText;
  try {
    setActiveDepth("none");
    noColorText = osc8Link("x", "https://a.b/c");
  } finally {
    setActiveDepth(prevDepth);
  }
  record(
    "osc8Link returns plain text for empty, unsafe, ascii, and no-color cases",
    osc8Link("x", "") === "x" &&
      osc8Link("x", "https://a.b/\x1bc") === "x" &&
      osc8Link("x", "https://a.b\\c") === "x" &&
      osc8Link("x", "https://a.b/c", { ascii: true }) === "x" &&
      noColorText === "x"
  );

  record(
    "remotePageUrl builds branch and commit URLs for GitHub, Bitbucket, and Azure DevOps and returns empty for invalid URLs",
    remotePageUrl("https://github.com/o/r", "branch", "feature/x") ===
      "https://github.com/o/r/tree/feature/x" &&
      remotePageUrl("https://github.com/o/r", "commit", "abc") ===
        "https://github.com/o/r/commit/abc" &&
      remotePageUrl("https://bitbucket.org/o/r", "branch", "main") ===
        "https://bitbucket.org/o/r/src/main" &&
      remotePageUrl("https://bitbucket.org/o/r", "commit", "abc") ===
        "https://bitbucket.org/o/r/commits/abc" &&
      remotePageUrl("https://dev.azure.com/org/p/_git/r", "branch", "main") ===
        "https://dev.azure.com/org/p/_git/r?version=GBmain" &&
      remotePageUrl("not a url", "branch", "main") === ""
  );

  const session = { gitDetails: { remoteUrl: "https://github.com/o/r" } };
  const widget = { link: true };
  record(
    "linkGitBranch and linkGitSha wrap text in OSC 8 links only when link is true and remoteUrl is present",
    linkGitBranch("main", "main", session, widget) ===
      "\x1b]8;;https://github.com/o/r/tree/main\x07main\x1b]8;;\x07" &&
      linkGitSha("abc123", session, widget) ===
        "\x1b]8;;https://github.com/o/r/commit/abc123\x07abc123\x1b]8;;\x07" &&
      linkGitBranch("main", "main", session, {}) === "main" &&
      linkGitSha("abc123", session, {}) === "abc123" &&
      linkGitBranch("main", "main", { gitDetails: {} }, widget) === "main" &&
      linkGitSha("abc123", { gitDetails: {} }, widget) === "abc123"
  );

  record(
    "fishPath shortens parent folders to one char or two chars for dot folders and keeps the final folder",
    fishPath("/home/u/.gemini/projects/app") === "/h/u/.g/p/app"
  );

  record(
    "pathLinkUrl formats supported editor URIs and returns empty for unknown options",
    pathLinkUrl("/a/b", "vscode") === "vscode://file/a/b" && pathLinkUrl("/a/b", "bogus") === ""
  );
}

module.exports = { run };
