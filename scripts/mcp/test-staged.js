// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// §7 staging runner: tests /mcp against the root agy-powerline package from the
// same commit inside a temporary directory without touching any committed file.
// Usage: node scripts/mcp/test-staged.js

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const ROOT_COPY_SKIP = new Set([
  ".git",
  "node_modules",
  "mcp",
  "dist",
  "_site",
  "screenshots",
  "gallery.html",
]);

function npmBin() {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}

function runNpm(args, cwd, env = process.env) {
  // Node >= 20 refuses to spawn .cmd/.bat directly without a shell (CVE-2024-27980);
  // safe here because npmBin() and every args entry passed by this script are constants.
  return execFileSync(npmBin(), args, {
    cwd,
    env,
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "inherit"],
  });
}

function copyFiltered(srcDir, dstDir, skipNames) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (skipNames.has(entry.name) || entry.name.endsWith(".tgz")) {
      continue;
    }
    const src = path.join(srcDir, entry.name);
    const dst = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyFiltered(src, dst, new Set(["node_modules"]));
    } else if (entry.isFile()) {
      fs.copyFileSync(src, dst);
    }
  }
}

function main() {
  const committedMcpPkg = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "mcp", "package.json"), "utf8")
  );
  const rootApiVersion = committedMcpPkg.dependencies?.["agy-powerline"];
  if (!rootApiVersion || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(rootApiVersion)) {
    throw new Error(
      `mcp/package.json must pin dependencies["agy-powerline"] to an exact version (got ${JSON.stringify(rootApiVersion)})`
    );
  }

  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-powerline-mcp-stage-"));
  const rootCopy = path.join(stageDir, "root");
  const mcpCopy = path.join(stageDir, "mcp");

  try {
    // 1. Copy the root package and /mcp into a temp directory.
    copyFiltered(REPO_ROOT, rootCopy, ROOT_COPY_SKIP);
    copyFiltered(
      path.join(REPO_ROOT, "mcp"),
      mcpCopy,
      new Set(["node_modules", "package-lock.json"])
    );

    // 2. In the temp root copy only, set version to ROOT_API_VERSION and npm pack it.
    const rootPkgPath = path.join(rootCopy, "package.json");
    const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf8"));
    rootPkg.version = rootApiVersion;
    if (rootPkg.scripts) {
      delete rootPkg.scripts.prepare;
    }
    fs.writeFileSync(rootPkgPath, `${JSON.stringify(rootPkg, null, 2)}\n`);

    const rawPack = runNpm(["pack", "--json", "--ignore-scripts"], rootCopy);
    const parsedPack = JSON.parse(rawPack.slice(rawPack.search(/[[{]/)));
    const packInfo = Array.isArray(parsedPack) ? parsedPack[0] : Object.values(parsedPack)[0];
    const rootTarball = path.join(rootCopy, packInfo.filename);
    if (!fs.existsSync(rootTarball)) {
      throw new Error(`Expected packed root tarball at ${rootTarball}`);
    }

    // 3. Install the root tarball into the MCP copy in place of the npm dependency,
    // generating a throwaway lockfile inside the temp directory only.
    const mcpPkgPath = path.join(mcpCopy, "package.json");
    const mcpPkg = JSON.parse(fs.readFileSync(mcpPkgPath, "utf8"));
    mcpPkg.dependencies["agy-powerline"] = `file:${rootTarball}`;
    fs.writeFileSync(mcpPkgPath, `${JSON.stringify(mcpPkg, null, 2)}\n`);

    runNpm(["install", "--no-audit", "--no-fund", "--ignore-scripts"], mcpCopy);

    // Verify the published-root contract checker against the staged install.
    execFileSync(
      process.execPath,
      [path.join(REPO_ROOT, "scripts", "mcp", "verify-root-api.js"), mcpCopy],
      { stdio: "inherit" }
    );

    // 4. Run the MCP test suite against the staged copy, pointing isolation checks
    // at the real repository root so committed files are verified directly.
    // Same CVE-2024-27980 shell requirement on Windows; both `npmBin()` and `["test"]` are constants.
    execFileSync(npmBin(), ["test"], {
      cwd: mcpCopy,
      env: {
        ...process.env,
        AGY_POWERLINE_REPO_ROOT: REPO_ROOT,
      },
      shell: process.platform === "win32",
      stdio: "inherit",
    });
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
}

main();
