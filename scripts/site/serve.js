// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Zero-dependency loopback preview server for the built site (_site/).
// Usage: npm run site:serve [-- --port <port>] [--build]

const fs = require("fs");
const http = require("http");
const path = require("path");
const { buildSite } = require("./build");

const HOST = "127.0.0.1";
const DEFAULT_PORT = 4173;
const DEFAULT_ROOT = path.join(__dirname, "..", "..", "_site");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

function contentType(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

function resolveRedirectPath(realRoot, targetDir) {
  if (targetDir === realRoot) {
    return "/";
  }
  const rel = path.relative(realRoot, targetDir);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    return null;
  }
  let current = realRoot;
  const segments = [];
  for (const part of rel.split(path.sep)) {
    let entries;
    try {
      entries = fs.readdirSync(current);
    } catch {
      return null;
    }
    const exact = entries.find((name) => name === part);
    if (!exact) {
      return null;
    }
    current = path.join(current, exact);
    segments.push(encodeURIComponent(exact));
  }
  return `/${segments.join("/")}/`;
}

function send(res, method, status, type, body, extraHeaders = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body, "utf8");
  res.writeHead(status, {
    "Content-Type": type,
    "Content-Length": buf.length,
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(method === "HEAD" ? undefined : buf);
}

function sendNotFound(res, method, realRoot) {
  const notFoundPath = path.join(realRoot, "404.html");
  try {
    const body = fs.readFileSync(notFoundPath);
    send(res, method, 404, "text/html; charset=utf-8", body);
  } catch {
    send(res, method, 404, "text/plain; charset=utf-8", "Not found\n");
  }
}

function createSiteServer(rootDir = DEFAULT_ROOT) {
  const realRoot = fs.realpathSync(rootDir);
  const rootPrefix = realRoot.endsWith(path.sep) ? realRoot : `${realRoot}${path.sep}`;

  return http.createServer((req, res) => {
    const method = req.method || "GET";
    if (method !== "GET" && method !== "HEAD") {
      send(res, method, 405, "text/plain; charset=utf-8", "Method Not Allowed\n", {
        Allow: "GET, HEAD",
      });
      return;
    }

    const rawPath = (req.url || "/").split(/[?#]/, 1)[0];
    let decoded;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      send(res, method, 400, "text/plain; charset=utf-8", "Bad Request\n");
      return;
    }

    if (decoded.includes("\0")) {
      send(res, method, 400, "text/plain; charset=utf-8", "Bad Request\n");
      return;
    }
    if (decoded.includes("\\")) {
      send(res, method, 403, "text/plain; charset=utf-8", "Forbidden\n");
      return;
    }

    const candidate = path.resolve(realRoot, `.${decoded}`);
    if (candidate !== realRoot && !candidate.startsWith(rootPrefix)) {
      send(res, method, 403, "text/plain; charset=utf-8", "Forbidden\n");
      return;
    }

    let realPath;
    try {
      realPath = fs.realpathSync(candidate);
    } catch (err) {
      if (err && (err.code === "ENOENT" || err.code === "ENOTDIR")) {
        sendNotFound(res, method, realRoot);
      } else {
        send(res, method, 500, "text/plain; charset=utf-8", "Internal Server Error\n");
      }
      return;
    }

    if (realPath === realRoot) {
      if (!decoded.endsWith("/")) {
        res.writeHead(301, { Location: "/", "Cache-Control": "no-store" });
        res.end();
        return;
      }
      realPath = path.join(realRoot, "index.html");
      try {
        realPath = fs.realpathSync(realPath);
      } catch (err) {
        if (err && (err.code === "ENOENT" || err.code === "ENOTDIR")) {
          sendNotFound(res, method, realRoot);
        } else {
          send(res, method, 500, "text/plain; charset=utf-8", "Internal Server Error\n");
        }
        return;
      }
    }

    if (!realPath.startsWith(rootPrefix)) {
      send(res, method, 403, "text/plain; charset=utf-8", "Forbidden\n");
      return;
    }

    let stat;
    try {
      stat = fs.statSync(realPath);
    } catch {
      send(res, method, 500, "text/plain; charset=utf-8", "Internal Server Error\n");
      return;
    }

    if (stat.isDirectory()) {
      // Build redirect from directory entries under realRoot so //example.com
      // or //example.com/%2e%2e can never redirect off-origin or emit "//".
      if (!decoded.endsWith("/")) {
        const location = resolveRedirectPath(realRoot, realPath);
        if (!location) {
          send(res, method, 403, "text/plain; charset=utf-8", "Forbidden\n");
          return;
        }
        res.writeHead(301, { Location: location, "Cache-Control": "no-store" });
        res.end();
        return;
      }
      const indexCandidate = path.join(realPath, "index.html");
      let indexReal;
      try {
        indexReal = fs.realpathSync(indexCandidate);
      } catch (err) {
        if (err && (err.code === "ENOENT" || err.code === "ENOTDIR")) {
          sendNotFound(res, method, realRoot);
        } else {
          send(res, method, 500, "text/plain; charset=utf-8", "Internal Server Error\n");
        }
        return;
      }
      if (!indexReal.startsWith(rootPrefix)) {
        send(res, method, 403, "text/plain; charset=utf-8", "Forbidden\n");
        return;
      }
      realPath = indexReal;
      try {
        stat = fs.statSync(realPath);
      } catch {
        send(res, method, 500, "text/plain; charset=utf-8", "Internal Server Error\n");
        return;
      }
    }

    if (!stat.isFile() || !realPath.startsWith(rootPrefix)) {
      sendNotFound(res, method, realRoot);
      return;
    }

    fs.readFile(realPath, (err, data) => {
      if (err) {
        send(res, method, 500, "text/plain; charset=utf-8", "Internal Server Error\n");
        return;
      }
      send(res, method, 200, contentType(realPath), data);
    });
  });
}

function parsePort(raw) {
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) {
    return null;
  }
  const num = Number(str);
  if (!Number.isInteger(num) || num < 0 || num > 65535) {
    return null;
  }
  return num;
}

function main() {
  const args = process.argv.slice(2);
  let shouldBuild = false;
  let portArg = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--build") {
      shouldBuild = true;
    } else if (arg === "--port") {
      if (i + 1 >= args.length) {
        console.error("Missing value for --port (expected a whole number from 0 to 65535).");
        process.exit(1);
      }
      portArg = args[++i];
    } else if (arg.startsWith("--port=")) {
      portArg = arg.slice("--port=".length);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(1);
    }
  }

  const rawPort = portArg !== null ? portArg : (process.env.PORT ?? String(DEFAULT_PORT));
  const port = parsePort(rawPort);
  if (port === null) {
    console.error(`Invalid port "${rawPort}": expected a whole number from 0 to 65535.`);
    process.exit(1);
  }

  if (shouldBuild || !fs.existsSync(DEFAULT_ROOT)) {
    const { pages, sitemap } = buildSite(DEFAULT_ROOT);
    console.log(`built _site/ (${pages} pages, ${sitemap} in the sitemap)`);
  } else {
    console.log("Serving existing _site/ (pass --build to rebuild first).");
  }

  const server = createSiteServer(DEFAULT_ROOT);
  server.on("error", (err) => {
    if (err && err.code === "EADDRINUSE") {
      console.error(`Port ${port} is already in use. Pick another with --port <port>.`);
    } else {
      console.error(`Server error: ${err && err.message ? err.message : err}`);
    }
    process.exit(1);
  });
  server.listen(port, HOST, () => {
    const addr = server.address();
    console.log(`Serving _site/ at http://${HOST}:${addr.port}/`);
  });
}

if (require.main === module) {
  main();
}

module.exports = { createSiteServer };
