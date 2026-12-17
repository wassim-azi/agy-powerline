// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const MCP_DIR = path.resolve(__dirname, "..");
// When running inside a §7 staged copy, AGY_POWERLINE_REPO_ROOT points at the
// real repository so committed manifests and root files are checked directly.
const REPO_ROOT = process.env.AGY_POWERLINE_REPO_ROOT
  ? path.resolve(process.env.AGY_POWERLINE_REPO_ROOT)
  : path.resolve(MCP_DIR, "..");
const COMMITTED_MCP_DIR = path.join(REPO_ROOT, "mcp");

const EXPECTED_ROOT_API_VERSION = "3.1.0";
const EXACT_SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const EXPECTED_MCP_PACK_FILES = [
  "CHANGELOG.md",
  "LICENSE",
  "README.md",
  "bin/agy-powerline-mcp.js",
  "package.json",
  "src/server.js",
  "src/tools.js",
];

function npmBin() {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}

function runNpmPackInfo(cwd) {
  // Node >= 20 refuses to spawn .cmd/.bat directly without a shell (CVE-2024-27980);
  // safe here because npmBin() and all pack flags are fixed constants.
  const out = execFileSync(npmBin(), ["pack", "--dry-run", "--json", "--ignore-scripts"], {
    cwd,
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const start = out.search(/[[{]/);
  const parsed = JSON.parse(start >= 0 ? out.slice(start) : out);
  return Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
}

function listJsFiles(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listJsFiles(full));
    } else if (entry.name.endsWith(".js")) {
      results.push(full);
    }
  }
  return results;
}

describe("package isolation and boundaries", () => {
  it("keeps root package runtime dependencies at zero", () => {
    const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
    const deps = Object.keys(rootPkg.dependencies || {});
    assert.deepEqual(deps, [], "Root package must have zero runtime dependencies");
  });

  it("pins mcp runtime dependencies strictly to @modelcontextprotocol/server and exact ROOT_API_VERSION", () => {
    const mcpPkg = JSON.parse(
      fs.readFileSync(path.join(COMMITTED_MCP_DIR, "package.json"), "utf8")
    );
    const deps = mcpPkg.dependencies || {};
    assert.deepEqual(
      Object.keys(deps).sort(),
      ["@modelcontextprotocol/server", "agy-powerline"],
      "mcp/package.json dependencies may contain only @modelcontextprotocol/server and agy-powerline"
    );
    assert.equal(
      deps["agy-powerline"],
      EXPECTED_ROOT_API_VERSION,
      `agy-powerline dependency must be pinned exactly to ${EXPECTED_ROOT_API_VERSION}`
    );
    assert.match(
      deps["@modelcontextprotocol/server"],
      EXACT_SEMVER,
      "@modelcontextprotocol/server must be pinned to an exact version"
    );

    const devDeps = mcpPkg.devDependencies || {};
    assert.ok("@modelcontextprotocol/client" in devDeps, "MCP client must be a devDependency");
    for (const [name, version] of Object.entries(devDeps)) {
      assert.match(version, EXACT_SEMVER, `devDependency ${name} must be an exact version`);
      assert.ok(!version.startsWith("file:"), `devDependency ${name} must not use file:`);
    }

    const scripts = mcpPkg.scripts || {};
    for (const hook of ["preinstall", "install", "postinstall", "prepare"]) {
      assert.equal(hook in scripts, false, `mcp/package.json must not define ${hook}`);
    }
  });

  it("pins every agy-powerline-mcp@<version> in docs and README to mcp/package.json", () => {
    const { version } = JSON.parse(
      fs.readFileSync(path.join(COMMITTED_MCP_DIR, "package.json"), "utf8")
    );
    for (const docPath of [
      path.join(COMMITTED_MCP_DIR, "README.md"),
      path.join(REPO_ROOT, "docs", "guides", "antigravity-cli-mcp-servers.md"),
    ]) {
      const text = fs.readFileSync(docPath, "utf8");
      // Ending on a word character keeps sentence punctuation out of the match, while a
      // dist-tag such as @latest still counts and fails: setup must name an exact release.
      const pinned = [...text.matchAll(/agy-powerline-mcp@([\w.+-]*\w)/g)].map((m) => m[1]);
      assert.ok(pinned.length > 0, `${docPath} must pin agy-powerline-mcp@<version> in setup`);
      for (const found of pinned) {
        assert.equal(
          found,
          version,
          `${path.relative(REPO_ROOT, docPath)} pins agy-powerline-mcp@${found}, but mcp/package.json is ${version}`
        );
      }
    }
  });

  it("keeps mcp/server.json aligned with mcp/package.json and MCP Registry limits", () => {
    const mcpPkg = JSON.parse(
      fs.readFileSync(path.join(COMMITTED_MCP_DIR, "package.json"), "utf8")
    );
    const serverJson = JSON.parse(
      fs.readFileSync(path.join(COMMITTED_MCP_DIR, "server.json"), "utf8")
    );
    assert.equal(
      mcpPkg.mcpName,
      "io.github.wassim-azi/agy-powerline-mcp",
      "mcp/package.json must set mcpName for MCP Registry ownership verification"
    );
    assert.equal(
      serverJson.name,
      mcpPkg.mcpName,
      "server.json name must match package.json mcpName"
    );
    assert.equal(
      serverJson.version,
      mcpPkg.version,
      "server.json version must match package.json version"
    );
    assert.ok(
      typeof serverJson.description === "string" &&
        serverJson.description.length > 0 &&
        serverJson.description.length <= 100,
      "server.json description must be 1-100 characters"
    );
    const npmPkg = (serverJson.packages || []).find((entry) => entry.registryType === "npm");
    assert.ok(npmPkg, "server.json must declare an npm package");
    assert.equal(npmPkg.identifier, mcpPkg.name);
    assert.equal(npmPkg.version, mcpPkg.version);
    assert.equal(npmPkg.transport?.type, "stdio");
  });

  it("pins agy-powerline in mcp/package-lock.json to the npm registry with no local or git URLs", () => {
    const mcpPkg = JSON.parse(
      fs.readFileSync(path.join(COMMITTED_MCP_DIR, "package.json"), "utf8")
    );
    const lockPath = path.join(COMMITTED_MCP_DIR, "package-lock.json");
    assert.equal(fs.existsSync(lockPath), true, "mcp/package-lock.json must exist");

    const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    const packages = lock.packages || {};
    const agyEntry = packages["node_modules/agy-powerline"];
    const pinnedVersion = mcpPkg.dependencies?.["agy-powerline"];

    assert.ok(agyEntry, "mcp/package-lock.json must resolve node_modules/agy-powerline");
    assert.equal(
      agyEntry.version,
      pinnedVersion,
      `lockfile agy-powerline version must match mcp/package.json (${pinnedVersion})`
    );
    assert.match(
      String(agyEntry.resolved || ""),
      /^https:\/\/registry\.npmjs\.org\/agy-powerline\/-\//,
      "lockfile agy-powerline entry must resolve from https://registry.npmjs.org/"
    );
    assert.match(
      String(agyEntry.integrity || ""),
      /^sha(?:256|384|512)-[A-Za-z0-9+/=]+$/,
      "lockfile agy-powerline entry must carry an integrity hash"
    );

    const forbiddenSpec = /^(?:file:|link:|git(?:\+|:)|github:|ssh:\/\/)/i;
    for (const [pkgPath, entry] of Object.entries(packages)) {
      if (!pkgPath) {
        continue;
      }
      assert.notEqual(entry.link, true, `lockfile entry ${pkgPath} must not be a link`);
      assert.equal(
        forbiddenSpec.test(String(entry.resolved || "")),
        false,
        `lockfile entry ${pkgPath} has disallowed resolved URL: ${entry.resolved}`
      );
      assert.equal(
        forbiddenSpec.test(String(entry.version || "")),
        false,
        `lockfile entry ${pkgPath} has disallowed version spec: ${entry.version}`
      );
    }
  });

  it("uses only public agy-powerline entry points and SPDX headers in mcp source files", () => {
    const files = listJsFiles(COMMITTED_MCP_DIR);
    assert.ok(files.length >= 4, "Expected bin, src, and test JS files in mcp/");

    for (const file of files) {
      const text = fs.readFileSync(file, "utf8");
      const rel = path.relative(COMMITTED_MCP_DIR, file);
      const head = text.split("\n").slice(0, 6).join("\n");
      assert.ok(
        head.includes("SPDX-License-Identifier: MIT") &&
          head.includes("Copyright (c) 2026 agy-powerline contributors"),
        `${rel} is missing SPDX license/copyright header`
      );

      if (rel.startsWith(`src${path.sep}`) || rel.startsWith(`bin${path.sep}`)) {
        const relRequires = [...text.matchAll(/require\(\s*["'](\.[^"']+)["']\s*\)/g)];
        for (const match of relRequires) {
          const resolved = path.resolve(path.dirname(file), match[1]);
          const withinMcp =
            resolved === COMMITTED_MCP_DIR ||
            resolved.startsWith(`${COMMITTED_MCP_DIR}${path.sep}`);
          assert.ok(withinMcp, `${rel} imports outside /mcp via relative path ${match[1]}`);
        }
        const agyRequires = [
          ...text.matchAll(/require\(\s*["'](agy-powerline(?:\/[^"']+)?)["']\s*\)/g),
        ];
        for (const match of agyRequires) {
          assert.ok(
            match[1] === "agy-powerline" || match[1] === "agy-powerline/schemas",
            `${rel} imports disallowed subpath ${match[1]}`
          );
        }
      }
    }
  });

  it("never imports or requires anything under mcp/ from root src/", () => {
    const rootSrcDir = path.join(REPO_ROOT, "src");
    const srcFiles = listJsFiles(rootSrcDir);
    assert.ok(srcFiles.length >= 20, "Expected root src/ JS files");

    for (const file of srcFiles) {
      const text = fs.readFileSync(file, "utf8");
      const rel = path.relative(REPO_ROOT, file);
      const specs = [
        ...text.matchAll(/(?:require|import)\s*\(\s*["']([^"']+)["']\s*\)/g),
        ...text.matchAll(/\bimport\s+[^"'\n]+from\s+["']([^"']+)["']/g),
      ];
      for (const match of specs) {
        const spec = match[1];
        assert.equal(
          spec === "agy-powerline-mcp" ||
            spec.startsWith("agy-powerline-mcp/") ||
            /(?:^|[\\/])mcp(?:[\\/]|$)/.test(spec) ||
            (spec.startsWith(".") &&
              path.resolve(path.dirname(file), spec).startsWith(`${COMMITTED_MCP_DIR}${path.sep}`)),
          false,
          `${rel} must never import MCP code (${spec})`
        );
      }
    }
  });

  it("keeps root npm pack free of mcp/ files", () => {
    const packed = runNpmPackInfo(REPO_ROOT);
    const files = packed.files.map((entry) => entry.path);
    const leaked = files.filter((entry) => entry === "mcp" || entry.startsWith("mcp/"));
    assert.deepEqual(leaked, [], `Root tarball leaked mcp files: ${leaked.join(", ")}`);
  });

  it("packs only the intended files in mcp tarball and keeps LICENSE identical to root", () => {
    const packed = runNpmPackInfo(COMMITTED_MCP_DIR);
    const files = packed.files.map((entry) => entry.path).sort();
    assert.deepEqual(files, EXPECTED_MCP_PACK_FILES);

    const rootLicense = fs.readFileSync(path.join(REPO_ROOT, "LICENSE"), "utf8");
    const mcpLicense = fs.readFileSync(path.join(COMMITTED_MCP_DIR, "LICENSE"), "utf8");
    assert.equal(mcpLicense, rootLicense, "mcp/LICENSE must match root LICENSE byte-for-byte");
  });

  it("does not add any auto-discovered MCP config file at the repository root", () => {
    const forbidden = [
      "mcp_config.json",
      path.join("com.google.antigravity", "mcp_config.json"),
      "mcp.json",
      ".mcp.json",
    ];
    for (const rel of forbidden) {
      assert.equal(
        fs.existsSync(path.join(REPO_ROOT, rel)),
        false,
        `Forbidden root MCP config file exists: ${rel}`
      );
    }
  });

  it("does not start a server or emit stdout when requiring the main module", () => {
    const out = execFileSync(
      process.execPath,
      [
        "-e",
        "const mod = require('./src/server.js'); if (typeof mod.createServer !== 'function') process.exit(2);",
      ],
      {
        cwd: MCP_DIR,
        encoding: "utf8",
        timeout: 5000,
        stdio: ["pipe", "pipe", "pipe"],
      }
    );
    assert.equal(out, "", "Requiring main module must not write anything to stdout");
  });
});
