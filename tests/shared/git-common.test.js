// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { record } = require("../helpers");
const {
  findGitDir,
  commonGitDir,
  readRef,
  readHead,
  isSafeBranchName,
  parseRemoteWebUrl,
} = require("../../src/lib/git-common");

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-git-common-"));
  try {
    const repo = path.join(root, "repo");
    const gitDir = path.join(repo, ".git");
    const subDir = path.join(repo, "a", "b");
    fs.mkdirSync(gitDir, { recursive: true });
    fs.mkdirSync(subDir, { recursive: true });

    const foundSub = findGitDir(subDir);
    record(
      "findGitDir walks upward from a nested subfolder to repo/.git",
      foundSub === gitDir,
      foundSub
    );

    const noRepo = path.join(root, "no-repo");
    fs.mkdirSync(noRepo, { recursive: true });
    record(
      "findGitDir returns null when no .git directory exists above",
      findGitDir(noRepo) === null
    );

    const commitA = "a".repeat(40);
    fs.writeFileSync(path.join(gitDir, "HEAD"), "ref: refs/heads/main\n");
    fs.writeFileSync(
      path.join(gitDir, "packed-refs"),
      `# pack-refs with: peeled\n${commitA} refs/heads/main\n`
    );
    const refCommit = readRef(gitDir, "refs/heads/main");
    const headState = readHead(gitDir, gitDir);
    record(
      "readRef and readHead resolve a branch from packed-refs without spawning git",
      refCommit === commitA &&
        headState.branch === "main" &&
        headState.commit === commitA &&
        headState.detached === false,
      JSON.stringify({ refCommit, headState })
    );

    const commitB = "b".repeat(40);
    const detachedGitDir = path.join(root, "detached", ".git");
    fs.mkdirSync(detachedGitDir, { recursive: true });
    fs.writeFileSync(path.join(detachedGitDir, "HEAD"), `${commitB}\n`);
    const detachedHead = readHead(detachedGitDir, detachedGitDir);
    record(
      "readHead returns the 7-character short commit and detached=true for detached HEAD",
      detachedHead.branch === "bbbbbbb" &&
        detachedHead.commit === commitB &&
        detachedHead.detached === true,
      JSON.stringify(detachedHead)
    );

    const wtGitDir = path.join(gitDir, "worktrees", "wt");
    const wtDir = path.join(root, "wt");
    fs.mkdirSync(wtGitDir, { recursive: true });
    fs.mkdirSync(wtDir, { recursive: true });
    fs.writeFileSync(path.join(wtGitDir, "commondir"), "../..\n");
    fs.writeFileSync(path.join(wtGitDir, "HEAD"), "ref: refs/heads/feature/wt\n");
    fs.writeFileSync(path.join(wtDir, ".git"), `gitdir: ${wtGitDir}\n`);
    const resolvedWtGitDir = findGitDir(wtDir);
    const resolvedCommonDir = commonGitDir(resolvedWtGitDir);
    record(
      "findGitDir and commonGitDir resolve linked worktree gitdir and commondir",
      resolvedWtGitDir === wtGitDir && resolvedCommonDir === gitDir,
      JSON.stringify({ resolvedWtGitDir, resolvedCommonDir, gitDir })
    );

    record(
      "isSafeBranchName rejects unsafe ref names and accepts valid branch names",
      isSafeBranchName("") === false &&
        isSafeBranchName("-x") === false &&
        isSafeBranchName("a..b") === false &&
        isSafeBranchName("a b") === false &&
        isSafeBranchName("x.lock") === false &&
        isSafeBranchName("a@{b") === false &&
        isSafeBranchName("a\x1bb") === false &&
        isSafeBranchName(".hidden") === false &&
        isSafeBranchName("main") === true &&
        isSafeBranchName("feature/login") === true
    );

    record(
      "parseRemoteWebUrl normalizes remotes, strips credentials and SSH ports, and rejects unsafe URLs",
      parseRemoteWebUrl("https://user:tok@github.com/o/r.git") === "https://github.com/o/r" &&
        parseRemoteWebUrl("git@github.com:o/r.git") === "https://github.com/o/r" &&
        parseRemoteWebUrl("ssh://git@gitlab.com:2222/g/r.git") === "https://gitlab.com/g/r" &&
        parseRemoteWebUrl("https://github.com/o/../r") === "" &&
        parseRemoteWebUrl("https://github.com/o/r?x") === ""
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

module.exports = { run };
