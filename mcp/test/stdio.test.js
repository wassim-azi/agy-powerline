// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { execFileSync, spawn } = require("child_process");

const agyApi = require("agy-powerline");
const { API_SCHEMAS } = require("agy-powerline/schemas");
const { InMemoryTransport, fromJsonSchema } = require("@modelcontextprotocol/server");
const { Client } = require("@modelcontextprotocol/client");
const { StdioClientTransport } = require("@modelcontextprotocol/client/stdio");
const {
  createServer,
  READ_ONLY_ANNOTATIONS,
  SERVER_INSTRUCTIONS,
  TOOL_SPECS,
} = require("../src/server");

const MCP_DIR = path.resolve(__dirname, "..");

const EXPECTED_TOOLS = [
  "get_diagnostics",
  "get_statusline_config",
  "get_themes_catalog",
  "get_usage_report",
  "list_widgets",
];

const FORBIDDEN_ARG_NAMES = new Set([
  "installDir",
  "save",
  "refresh",
  "includeHeatmap",
  "includeProblemLog",
  "includeOptions",
  "settingsPath",
  "includeSpawn",
  "env",
  "redact",
  "path",
  "command",
  "cmd",
]);

function npmBin() {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}

// Pure-Node tar.gz extractor so tests work identically on Linux, macOS, and Windows
// without spawning external archive utilities.
function extractTarGz(tgzPath, destDir) {
  const tar = zlib.gunzipSync(fs.readFileSync(tgzPath));
  let offset = 0;
  let nextLongPath = null;

  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    offset += 512;
    if (header.every((byte) => byte === 0)) {
      break;
    }

    const rawName = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const rawPrefix = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
    const typeFlag = String.fromCharCode(header[156]);
    const sizeText = header.subarray(124, 136).toString("utf8").replace(/\0.*$/, "").trim();
    const size = sizeText ? parseInt(sizeText, 8) : 0;
    const data = tar.subarray(offset, offset + size);
    offset += Math.ceil(size / 512) * 512;

    if (typeFlag === "L") {
      nextLongPath = data.toString("utf8").replace(/\0.*$/, "");
      continue;
    }
    if (typeFlag === "x" || typeFlag === "g") {
      continue;
    }

    const entryPath = nextLongPath || (rawPrefix ? `${rawPrefix}/${rawName}` : rawName);
    nextLongPath = null;

    // Strip npm pack's leading `package/` prefix.
    const rel = entryPath.replace(/^package\//, "");
    if (!rel || rel.includes("..")) {
      continue;
    }
    const target = path.join(destDir, rel);
    if (typeFlag === "5" || entryPath.endsWith("/")) {
      fs.mkdirSync(target, { recursive: true });
    } else if (typeFlag === "0" || typeFlag === "\0") {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data);
    }
  }
}

// Collects the runtime-only dependency tree from mcp/node_modules so the packed
// package runs offline with zero devDependencies exposed.
function collectRuntimePackages(nodeModulesDir, rootNames) {
  const seen = new Set();
  const queue = [...rootNames];
  while (queue.length > 0) {
    const name = queue.shift();
    if (seen.has(name)) {
      continue;
    }
    const pkgDir = path.join(nodeModulesDir, ...name.split("/"));
    const pkgJsonPath = path.join(pkgDir, "package.json");
    if (!fs.existsSync(pkgJsonPath)) {
      continue;
    }
    seen.add(name);
    const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
    for (const dep of Object.keys(pkg.dependencies || {})) {
      queue.push(dep);
    }
    for (const dep of Object.keys(pkg.optionalDependencies || {})) {
      queue.push(dep);
    }
  }
  return seen;
}

// Packs mcp/ via `npm pack`, extracts the tarball into an isolated consumer
// directory, and copies only runtime dependencies (no devDependencies, no network).
function installPackedMcpOffline() {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-mcp-packed-"));
  // Node >= 20 refuses to spawn .cmd/.bat directly without a shell (CVE-2024-27980);
  // safe here because npmBin() and all pack flags are fixed constants.
  const packOut = execFileSync(
    npmBin(),
    ["pack", "--pack-destination", workDir, "--json", "--ignore-scripts"],
    {
      cwd: MCP_DIR,
      encoding: "utf8",
      shell: process.platform === "win32",
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
  const parsedPack = JSON.parse(packOut.slice(packOut.search(/[[{]/)));
  const packInfo = Array.isArray(parsedPack) ? parsedPack[0] : Object.values(parsedPack)[0];
  const tgzPath = path.join(workDir, packInfo.filename);
  assert.ok(fs.existsSync(tgzPath), `Expected packed tarball at ${tgzPath}`);

  const consumerDir = path.join(workDir, "consumer");
  const consumerNodeModules = path.join(consumerDir, "node_modules");
  const pkgInstallDir = path.join(consumerNodeModules, "agy-powerline-mcp");
  fs.mkdirSync(pkgInstallDir, { recursive: true });
  extractTarGz(tgzPath, pkgInstallDir);

  const srcNodeModules = path.join(MCP_DIR, "node_modules");
  const runtimePackages = collectRuntimePackages(srcNodeModules, [
    "@modelcontextprotocol/server",
    "agy-powerline",
  ]);
  assert.equal(
    runtimePackages.has("@modelcontextprotocol/client"),
    false,
    "Runtime dependency closure must not include devDependency @modelcontextprotocol/client"
  );

  for (const name of runtimePackages) {
    const src = path.join(srcNodeModules, ...name.split("/"));
    const dst = path.join(consumerNodeModules, ...name.split("/"));
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.cpSync(src, dst, { recursive: true });
  }

  const binPath = path.join(pkgInstallDir, "bin", "agy-powerline-mcp.js");
  assert.ok(fs.existsSync(binPath), `Expected bin entry inside extracted tarball: ${binPath}`);
  return { workDir, consumerDir, pkgInstallDir, binPath };
}

function createSandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-mcp-sandbox-"));
  const home = path.join(root, "home");
  const installDir = path.join(home, ".agy-powerline");
  const agySettingsDir = path.join(home, ".gemini", "antigravity-cli");
  fs.mkdirSync(installDir, { recursive: true });
  fs.mkdirSync(agySettingsDir, { recursive: true });
  return {
    root,
    home,
    installDir,
    agySettingsDir,
    env(extra = {}) {
      const merged = {
        ...process.env,
        HOME: home,
        USERPROFILE: home,
        AGY_POWERLINE_HOME: installDir,
        ...extra,
      };
      // Ensure every value is a string (StdioClientTransport expects Record<string, string>).
      const clean = {};
      for (const [k, v] of Object.entries(merged)) {
        if (typeof v === "string") {
          clean[k] = v;
        }
      }
      return clean;
    },
  };
}

function hashDirectoryFiles(rootDir) {
  const hashes = {};
  function walk(dir) {
    if (!fs.existsSync(dir)) {
      return;
    }
    for (const entry of fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(rootDir, full).replace(/\\/g, "/");
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const digest = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
        hashes[rel] = digest;
      }
    }
  }
  walk(rootDir);
  return hashes;
}

function validateAgainstSchema(schema, data, label) {
  const validator = fromJsonSchema(schema);
  const res = validator["~standard"].validate(data);
  assert.equal(
    "issues" in res ? res.issues : undefined,
    undefined,
    `${label} failed schema validation: ${JSON.stringify(res.issues)}`
  );
}

function runDirectApiInSandbox(env, fnName, arg) {
  const script = `
    const api = require("agy-powerline");
    const arg = process.env.TEST_API_ARG ? JSON.parse(process.env.TEST_API_ARG) : undefined;
    (async () => {
      const result = arg === undefined ? await api[process.env.TEST_API_FN]() : await api[process.env.TEST_API_FN](arg);
      process.stdout.write(JSON.stringify(result));
    })().catch((err) => {
      process.stderr.write(err.stack || String(err));
      process.exit(1);
    });
  `;
  const out = execFileSync(process.execPath, ["-e", script], {
    cwd: MCP_DIR,
    env: {
      ...env,
      TEST_API_FN: fnName,
      ...(arg !== undefined ? { TEST_API_ARG: JSON.stringify(arg) } : {}),
    },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(out);
}

async function withStdioClient(binPath, env, fn, extraArgs = []) {
  const stderrChunks = [];
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [...extraArgs, binPath],
    env,
    stderr: "pipe",
  });
  if (transport.stderr) {
    transport.stderr.on("data", (chunk) => stderrChunks.push(chunk.toString("utf8")));
  }
  const client = new Client({ name: "agy-powerline-mcp-test-client", version: "1.0.0" });
  await client.connect(transport);
  try {
    return await fn(client, stderrChunks);
  } finally {
    await client.close();
  }
}

function installFakeAgy(binDir, markerFile) {
  fs.mkdirSync(binDir, { recursive: true });
  if (process.platform === "win32") {
    const cmdPath = path.join(binDir, "agy.cmd");
    fs.writeFileSync(cmdPath, `@echo off\r\necho invoked > "${markerFile}"\r\nexit /b 0\r\n`);
    const exeShim = path.join(binDir, "agy");
    fs.writeFileSync(exeShim, `#!/bin/sh\necho invoked > "${markerFile}"\n`);
  } else {
    const shPath = path.join(binDir, "agy");
    fs.writeFileSync(shPath, `#!/bin/sh\necho invoked > "${markerFile}"\nexit 0\n`);
    fs.chmodSync(shPath, 0o755);
  }
}

function createNetworkBlockerScript(filePath, logFile) {
  const code = `
"use strict";
const fs = require("fs");
const Module = require("module");
const logFile = ${JSON.stringify(logFile)};
const BLOCKED = new Set(["http", "https", "http2", "net", "tls", "dns", "dgram", "node:http", "node:https", "node:http2", "node:net", "node:tls", "node:dns", "node:dgram"]);
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (BLOCKED.has(request)) {
    fs.appendFileSync(logFile, "module:" + request + "\\n");
    throw new Error("Network module blocked in test: " + request);
  }
  return origLoad.apply(this, arguments);
};
for (const globalName of ["fetch", "WebSocket", "EventSource"]) {
  if (globalName in globalThis) {
    Object.defineProperty(globalThis, globalName, {
      configurable: true,
      value() {
        fs.appendFileSync(logFile, "global:" + globalName + "\\n");
        throw new Error("Network global blocked in test: " + globalName);
      },
    });
  }
}
`;
  fs.writeFileSync(filePath, code);
}

function createProcessBlockerScript(filePath, logFile) {
  const code = `
"use strict";
const fs = require("fs");
const cp = require("child_process");
const logFile = ${JSON.stringify(logFile)};
for (const method of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) {
  Object.defineProperty(cp, method, {
    configurable: true,
    enumerable: true,
    value() {
      fs.appendFileSync(logFile, "child_process." + method + "\\n");
      throw new Error("Process spawn blocked in test: child_process." + method);
    },
  });
}
`;
  fs.writeFileSync(filePath, code);
}

describe("agy-powerline-mcp end-to-end over stdio", () => {
  let packed;

  before(() => {
    packed = installPackedMcpOffline();
  });

  after(() => {
    if (packed?.workDir) {
      fs.rmSync(packed.workDir, { recursive: true, force: true });
    }
  });

  it("lists exactly the five read-only tools with strict schemas and expected annotations", async () => {
    const box = createSandbox();
    try {
      await withStdioClient(packed.binPath, box.env(), async (client) => {
        const caps = client.getServerCapabilities();
        assert.ok(caps?.tools, "Server must advertise tools capability");
        assert.equal(caps?.resources, undefined, "Server must not advertise resources");
        assert.equal(caps?.prompts, undefined, "Server must not advertise prompts");

        const { tools } = await client.listTools();
        const names = tools.map((t) => t.name).sort();
        assert.deepEqual(names, EXPECTED_TOOLS);

        const schemaByTool = {
          get_statusline_config: API_SCHEMAS.getStatuslineConfig,
          list_widgets: API_SCHEMAS.getAvailableWidgets,
          get_themes_catalog: API_SCHEMAS.getThemesCatalog,
          get_usage_report: API_SCHEMAS.getUsageReport,
          get_diagnostics: API_SCHEMAS.runDiagnostics,
        };

        for (const tool of tools) {
          assert.deepEqual(tool.annotations, READ_ONLY_ANNOTATIONS);
          assert.equal(
            tool.inputSchema?.additionalProperties,
            false,
            `${tool.name} inputSchema must disallow additionalProperties`
          );
          for (const prop of Object.keys(tool.inputSchema?.properties || {})) {
            assert.equal(
              FORBIDDEN_ARG_NAMES.has(prop),
              false,
              `${tool.name} must not expose forbidden argument ${prop}`
            );
          }
          assert.deepEqual(
            tool.outputSchema,
            schemaByTool[tool.name],
            `${tool.name} outputSchema must match Phase 1 API_SCHEMAS`
          );
        }
      });
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it("sends short server instructions that name only real tools", async () => {
    const box = createSandbox();
    try {
      await withStdioClient(packed.binPath, box.env(), async (client) => {
        const instructions = client.getInstructions();
        assert.equal(instructions, SERVER_INSTRUCTIONS);
        assert.ok(
          instructions.length <= 800,
          `Instructions use context in every session, keep them short (${instructions.length})`
        );

        const named = new Set(instructions.match(/\b[a-z]+(?:_[a-z]+)+\b/g));
        assert.ok(named.size > 0, "Instructions must name the tools they explain");
        for (const name of named) {
          assert.ok(EXPECTED_TOOLS.includes(name), `Instructions name an unknown tool: ${name}`);
        }
        for (const { name, description } of TOOL_SPECS) {
          assert.equal(
            instructions.includes(description),
            false,
            `Instructions must not repeat the description of ${name}`
          );
        }
      });
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it("calls all five tools over stdio, validates schemas, matches direct API, and keeps list_widgets shapes", async () => {
    const box = createSandbox();
    try {
      fs.writeFileSync(
        path.join(box.installDir, "statusline.config.json"),
        JSON.stringify(
          {
            theme: "dark-ocean",
            layout: "pills",
            widgets: [{ id: "model" }, { id: "context" }, { id: "git" }],
          },
          null,
          2
        )
      );
      const env = box.env();

      await withStdioClient(packed.binPath, env, async (client) => {
        const cases = [
          {
            tool: "get_statusline_config",
            args: {},
            apiFn: "getStatuslineConfig",
            schema: API_SCHEMAS.getStatuslineConfig,
          },
          {
            tool: "list_widgets",
            args: {},
            apiFn: "getAvailableWidgets",
            apiArg: {},
            schema: API_SCHEMAS.getAvailableWidgets,
          },
          {
            tool: "list_widgets",
            args: { category: "quota" },
            apiFn: "getAvailableWidgets",
            apiArg: { category: "quota" },
            schema: API_SCHEMAS.getAvailableWidgets,
          },
          {
            tool: "list_widgets",
            args: { id: "context" },
            apiFn: "getAvailableWidgets",
            apiArg: { id: "context" },
            schema: API_SCHEMAS.getAvailableWidgets,
          },
          {
            tool: "get_themes_catalog",
            args: {},
            apiFn: "getThemesCatalog",
            apiArg: {},
            schema: API_SCHEMAS.getThemesCatalog,
          },
          {
            tool: "get_themes_catalog",
            args: { kind: "light" },
            apiFn: "getThemesCatalog",
            apiArg: { kind: "light" },
            schema: API_SCHEMAS.getThemesCatalog,
          },
          {
            tool: "get_themes_catalog",
            args: { kind: "colorblind" },
            apiFn: "getThemesCatalog",
            apiArg: { kind: "colorblind" },
            schema: API_SCHEMAS.getThemesCatalog,
          },
          {
            tool: "get_usage_report",
            args: {},
            apiFn: "getUsageReport",
            apiArg: {},
            schema: API_SCHEMAS.getUsageReport,
          },
          {
            tool: "get_usage_report",
            args: { window: "7d" },
            apiFn: "getUsageReport",
            apiArg: { window: "7d" },
            schema: API_SCHEMAS.getUsageReport,
          },
          {
            tool: "get_diagnostics",
            args: {},
            apiFn: "runDiagnostics",
            schema: API_SCHEMAS.runDiagnostics,
          },
        ];

        for (const testCase of cases) {
          const result = await client.callTool({
            name: testCase.tool,
            arguments: testCase.args,
          });
          assert.notEqual(
            result.isError,
            true,
            `${testCase.tool}(${JSON.stringify(testCase.args)}) returned unexpected error: ${JSON.stringify(result.content)}`
          );
          assert.ok(result.structuredContent, `${testCase.tool} must return structuredContent`);
          validateAgainstSchema(
            testCase.schema,
            result.structuredContent,
            `${testCase.tool}(${JSON.stringify(testCase.args)})`
          );

          assert.equal(result.content.length, 1, `${testCase.tool} must include one text block`);
          assert.equal(result.content[0].type, "text");
          assert.deepEqual(
            JSON.parse(result.content[0].text),
            result.structuredContent,
            `${testCase.tool} text content must match structuredContent`
          );

          const expected = runDirectApiInSandbox(env, testCase.apiFn, testCase.apiArg);
          assert.deepEqual(
            result.structuredContent,
            expected,
            `${testCase.tool}(${JSON.stringify(testCase.args)}) must deep-equal direct API result`
          );

          if (testCase.tool === "get_themes_catalog" && testCase.args.kind) {
            assert.ok(
              result.structuredContent.themes.length > 0,
              `get_themes_catalog(${JSON.stringify(testCase.args)}) must return at least one theme`
            );
            for (const theme of result.structuredContent.themes) {
              assert.equal(
                theme.kind,
                testCase.args.kind,
                `Expected theme ${theme.id} to have kind ${testCase.args.kind}`
              );
            }
          }
        }

        // Explicitly verify both list_widgets shapes.
        const compact = await client.callTool({ name: "list_widgets", arguments: {} });
        assert.ok(compact.structuredContent.widgets.length > 10);
        for (const widget of compact.structuredContent.widgets) {
          assert.equal(
            "options" in widget,
            false,
            `Compact list_widgets must omit options on ${widget.id}`
          );
        }

        const detailed = await client.callTool({
          name: "list_widgets",
          arguments: { id: "context" },
        });
        assert.equal(detailed.structuredContent.widgets.length, 1);
        assert.equal(detailed.structuredContent.widgets[0].id, "context");
        assert.ok(
          Array.isArray(detailed.structuredContent.widgets[0].options) &&
            detailed.structuredContent.widgets[0].options.length > 0,
          "list_widgets with id must include widget options"
        );
      });
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it("rejects invalid arguments before invoking the API and keeps serving valid requests", async () => {
    const box = createSandbox();
    const huge = "a".repeat(10000);
    try {
      // 1. Over stdio against the real packed binary.
      await withStdioClient(packed.binPath, box.env(), async (client) => {
        const invalidCases = [
          { name: "get_themes_catalog", arguments: { kind: "neon" } },
          { name: "get_usage_report", arguments: { window: "365d" } },
          { name: "list_widgets", arguments: { category: "invalid_category" } },
          { name: "list_widgets", arguments: { id: 123 } },
          { name: "get_themes_catalog", arguments: { kind: true } },
          { name: "get_usage_report", arguments: { window: 30 } },
          { name: "get_statusline_config", arguments: { installDir: "/tmp" } },
          { name: "get_usage_report", arguments: { save: true } },
          { name: "get_usage_report", arguments: { refresh: true } },
          { name: "get_usage_report", arguments: { includeHeatmap: true } },
          { name: "get_diagnostics", arguments: { includeProblemLog: true } },
          { name: "list_widgets", arguments: { includeOptions: true } },
          { name: "list_widgets", arguments: { id: huge } },
          { name: "list_widgets", arguments: { id: "notARealWidget" } },
        ];

        for (const bad of invalidCases) {
          const res = await client.callTool(bad);
          assert.equal(
            res.isError,
            true,
            `Expected isError: true for ${bad.name}(${JSON.stringify(bad.arguments).slice(0, 80)})`
          );
          assert.equal(res.structuredContent, undefined);
          const text = res.content.map((c) => c.text || "").join("\n");
          assert.ok(text.length > 0, "Error response must include descriptive text");
          assert.equal(text.includes("at "), false, `Error text leaked stack frame: ${text}`);
          assert.equal(text.includes(huge), false, "Error text must not echo huge input strings");
        }

        // Server must keep working normally after invalid calls.
        const healthy = await client.callTool({
          name: "get_themes_catalog",
          arguments: { kind: "dark" },
        });
        assert.notEqual(healthy.isError, true);
        validateAgainstSchema(
          API_SCHEMAS.getThemesCatalog,
          healthy.structuredContent,
          "post-error recovery"
        );
      });

      // 2. Verify schema-invalid arguments are rejected strictly before the API handler runs,
      // and unexpected API errors never leak stack traces or absolute paths.
      let apiCallCount = 0;
      const spyApi = {
        async getStatuslineConfig() {
          apiCallCount += 1;
          throw new Error(`Read failed for ${path.join(box.home, "secret-dir", "config.json")}`);
        },
        async getAvailableWidgets() {
          apiCallCount += 1;
          return agyApi.getAvailableWidgets();
        },
        async getThemesCatalog() {
          apiCallCount += 1;
          return agyApi.getThemesCatalog();
        },
        async getUsageReport() {
          apiCallCount += 1;
          return agyApi.getUsageReport();
        },
        async runDiagnostics() {
          apiCallCount += 1;
          return agyApi.runDiagnostics();
        },
      };

      const server = createServer({ api: spyApi });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "spy-test-client", version: "1.0.0" });
      await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
      try {
        const preHandlerInvalid = [
          { name: "get_themes_catalog", arguments: { kind: "bad" } },
          { name: "get_usage_report", arguments: { window: "1y" } },
          { name: "get_usage_report", arguments: { save: true } },
          { name: "list_widgets", arguments: { category: "nope" } },
          { name: "list_widgets", arguments: { id: 42 } },
          { name: "list_widgets", arguments: { id: huge } },
          { name: "list_widgets", arguments: { includeOptions: true } },
          { name: "get_diagnostics", arguments: { includeProblemLog: true } },
          { name: "get_statusline_config", arguments: { installDir: "/etc" } },
        ];
        for (const bad of preHandlerInvalid) {
          const res = await client.callTool(bad);
          assert.equal(res.isError, true);
        }
        assert.equal(
          apiCallCount,
          0,
          `Schema-invalid arguments must never invoke API handlers (got ${apiCallCount} calls)`
        );

        // Unexpected handler error must be sanitized: no stack trace, no absolute path.
        const errRes = await client.callTool({ name: "get_statusline_config", arguments: {} });
        assert.equal(errRes.isError, true);
        const errText = errRes.content[0].text;
        assert.match(errText, /^INTERNAL_ERROR: /);
        assert.equal(errText.includes(box.home), false, `Error leaked home path: ${errText}`);
        assert.equal(
          errText.includes("secret-dir"),
          false,
          `Error leaked absolute path: ${errText}`
        );
        assert.equal(errText.includes("\n"), false, `Error leaked multiline stack: ${errText}`);
      } finally {
        await client.close();
        await server.close();
      }
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it("enforces security boundaries: no canaries, no child_process/agy spawn, no writes, no network", async () => {
    const box = createSandbox();
    try {
      const canaries = [
        "CANARY_EXEC_CMD_9911",
        "CANARY_LEGACY_CMD_9912",
        "CANARY_IDLESS_WIDGET_9913",
        "CANARY_IDLESS_CMD_9914",
        "CANARY_PROBLEMLOG_9915",
      ];

      fs.writeFileSync(
        path.join(box.installDir, "statusline.config.json"),
        JSON.stringify(
          {
            theme: "dark-aurora",
            layout: "pills",
            widgets: [
              { id: "model" },
              { id: "git" },
              {
                id: "exec",
                cmd: `echo ${canaries[0]}`,
                command: `echo ${canaries[1]}`,
              },
              {
                secretField: canaries[2],
                cmd: `echo ${canaries[3]}`,
              },
            ],
          },
          null,
          2
        )
      );
      fs.writeFileSync(
        path.join(box.installDir, "agy-powerline.log"),
        `${JSON.stringify({
          code: "render_error",
          message: `failed near ${canaries[4]}`,
          count: 1,
        })}\n`
      );

      // Put fake agy first on PATH and verify it is never executed.
      const fakeBinDir = path.join(box.root, "fake-bin");
      const agyMarker = path.join(box.root, "agy-was-run");
      installFakeAgy(fakeBinDir, agyMarker);

      // Install preload hooks that block Node network APIs and all child_process spawners
      // (without blocking require("child_process"), which src/lib/exec.js loads at startup).
      const blockerPath = path.join(box.root, "block-net.js");
      const netLogPath = path.join(box.root, "net-attempts.log");
      createNetworkBlockerScript(blockerPath, netLogPath);

      const procBlockerPath = path.join(box.root, "block-proc.js");
      const procLogPath = path.join(box.root, "proc-attempts.log");
      createProcessBlockerScript(procBlockerPath, procLogPath);

      const preloadArgs = ["-r", blockerPath, "-r", procBlockerPath];

      const env = box.env({
        PATH: `${fakeBinDir}${path.delimiter}${process.env.PATH || ""}`,
      });

      const beforeHashes = hashDirectoryFiles(box.home);

      await withStdioClient(
        packed.binPath,
        env,
        async (client) => {
          const calls = [
            { name: "get_statusline_config", arguments: {} },
            { name: "list_widgets", arguments: {} },
            { name: "list_widgets", arguments: { id: "exec" } },
            { name: "get_themes_catalog", arguments: {} },
            { name: "get_usage_report", arguments: {} },
            { name: "get_diagnostics", arguments: {} },
          ];
          for (const call of calls) {
            const res = await client.callTool(call);
            assert.notEqual(res.isError, true, `${call.name} failed under boundary guards`);
            const serialized = JSON.stringify(res);
            for (const canary of canaries) {
              assert.equal(
                serialized.includes(canary),
                false,
                `Canary ${canary} leaked in ${call.name} output`
              );
            }
          }
        },
        preloadArgs
      );

      const afterHashes = hashDirectoryFiles(box.home);
      assert.deepEqual(
        afterHashes,
        beforeHashes,
        "Calling all MCP tools must not create, modify, or delete any file in sandbox HOME"
      );
      assert.equal(fs.existsSync(agyMarker), false, "Fake agy binary on PATH must never be run");
      assert.equal(
        fs.existsSync(netLogPath),
        false,
        "MCP server must not load network modules or call network globals"
      );
      assert.equal(
        fs.existsSync(procLogPath),
        false,
        "MCP server must not invoke any child_process spawn/exec/fork method"
      );

      // Second pass: malformed config canary must not leak into config or diagnostics output.
      const malformedCanary = "CANARY_MALFORMED_JSON_9916";
      fs.writeFileSync(
        path.join(box.installDir, "statusline.config.json"),
        `{ "theme": "${malformedCanary}", invalid json`
      );
      const beforeMalformed = hashDirectoryFiles(box.home);

      await withStdioClient(
        packed.binPath,
        env,
        async (client) => {
          for (const name of ["get_statusline_config", "get_diagnostics"]) {
            const res = await client.callTool({ name, arguments: {} });
            assert.notEqual(res.isError, true);
            const serialized = JSON.stringify(res);
            assert.equal(
              serialized.includes(malformedCanary),
              false,
              `Malformed config canary leaked in ${name}`
            );
          }
        },
        preloadArgs
      );

      assert.deepEqual(hashDirectoryFiles(box.home), beforeMalformed);
      assert.equal(
        fs.existsSync(procLogPath),
        false,
        "MCP server must not invoke child_process on malformed configs"
      );
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it("writes only valid MCP JSON-RPC messages to stdout and exits cleanly on stdin close", async () => {
    const box = createSandbox();
    try {
      const child = spawn(process.execPath, [packed.binPath], {
        env: box.env(),
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdoutBuf = "";
      let stderrBuf = "";
      child.stdout.on("data", (chunk) => {
        stdoutBuf += chunk.toString("utf8");
      });
      child.stderr.on("data", (chunk) => {
        stderrBuf += chunk.toString("utf8");
      });

      // Wait briefly to confirm no startup banner is printed to stdout.
      await new Promise((resolve) => setTimeout(resolve, 150));
      assert.equal(stdoutBuf, "", `Server emitted startup output on stdout: ${stdoutBuf}`);

      // Send a standard initialize request over stdio.
      const initReq = {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "raw-stdio-test", version: "1.0.0" },
        },
      };
      child.stdin.write(`${JSON.stringify(initReq)}\n`);

      // Wait until we receive the initialize response line.
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Timed out waiting for initialize")), 5000);
        child.stdout.on("data", () => {
          if (stdoutBuf.includes("\n")) {
            clearTimeout(timer);
            resolve();
          }
        });
      });

      // Close stdin and verify the server exits cleanly without hanging.
      child.stdin.end();
      const exitCode = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          reject(new Error("Server hung after stdin closed"));
        }, 5000);
        child.once("exit", (code) => {
          clearTimeout(timer);
          resolve(code);
        });
      });

      assert.equal(
        exitCode,
        0,
        `Expected exit code 0 on stdin EOF, got ${exitCode} (stderr: ${stderrBuf})`
      );

      const lines = stdoutBuf.split(/\r?\n/).filter((line) => line.length > 0);
      assert.ok(lines.length >= 1, "Expected at least one MCP JSON-RPC line on stdout");
      for (const line of lines) {
        const parsed = JSON.parse(line);
        assert.equal(parsed.jsonrpc, "2.0", `Invalid JSON-RPC line on stdout: ${line}`);
      }
      assert.equal(JSON.parse(lines[0]).id, 1);
      assert.ok(JSON.parse(lines[0]).result?.serverInfo?.name === "agy-powerline-mcp");
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it(
    "exits cleanly on SIGTERM without stdout noise",
    { skip: process.platform === "win32" },
    async () => {
      const box = createSandbox();
      try {
        const child = spawn(process.execPath, [packed.binPath], {
          env: box.env(),
          stdio: ["pipe", "pipe", "pipe"],
        });
        let stdoutBuf = "";
        child.stdout.on("data", (chunk) => {
          stdoutBuf += chunk.toString("utf8");
        });

        const initReq = {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            capabilities: {},
            clientInfo: { name: "sigterm-test", version: "1.0.0" },
          },
        };
        child.stdin.write(`${JSON.stringify(initReq)}\n`);
        await new Promise((resolve, reject) => {
          const timer = setTimeout(
            () => reject(new Error("Timed out waiting for initialize")),
            5000
          );
          child.stdout.on("data", () => {
            if (stdoutBuf.includes("\n")) {
              clearTimeout(timer);
              resolve();
            }
          });
        });

        child.kill("SIGTERM");
        const exitCode = await new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            child.kill("SIGKILL");
            reject(new Error("Server hung after SIGTERM"));
          }, 5000);
          child.once("exit", (code) => {
            clearTimeout(timer);
            resolve(code);
          });
        });

        assert.equal(exitCode, 0, `Expected exit code 0 on SIGTERM, got ${exitCode}`);
        const lines = stdoutBuf.split(/\r?\n/).filter((line) => line.length > 0);
        for (const line of lines) {
          assert.equal(JSON.parse(line).jsonrpc, "2.0");
        }
      } finally {
        fs.rmSync(box.root, { recursive: true, force: true });
      }
    }
  );
});
