// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Computes the list of IndexNow URLs to announce for a Pages build by comparing
// the newly built site against the currently live sitemap.xml and llms*.txt
// before deploy overwrites them. Only added, updated, or removed URLs are
// emitted; unchanged pages are skipped per IndexNow guidelines.
// Usage: node scripts/site/indexnow-urls.js <_site> <https://agy-powerline.com>

const fs = require("fs");
const path = require("path");

const EXTRA_FILES = ["llms.txt", "llms-full.txt"];
const FETCH_TIMEOUT_MS = 10000;

const XML_ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};

function unescapeXml(value) {
  return value.replace(/&(amp|lt|gt|quot|#39);/g, (entity) => XML_ENTITIES[entity]);
}

function parseSitemapEntries(xml) {
  const entries = new Map();
  if (!xml) return entries;
  const urlBlockRe = /<url>([\s\S]*?)<\/url>/g;
  let match;
  while ((match = urlBlockRe.exec(xml)) !== null) {
    // Strip nested <image:image> blocks so <image:loc> is never mistaken for <loc>.
    const body = match[1].replace(/<image:image>[\s\S]*?<\/image:image>/g, "");
    const locMatch = body.match(/<loc>([^<]+)<\/loc>/);
    if (!locMatch) continue;
    const url = unescapeXml(locMatch[1].trim());
    const lastmodMatch = body.match(/<lastmod>([^<]*)<\/lastmod>/);
    const lastmod = lastmodMatch ? unescapeXml(lastmodMatch[1].trim()) : "";
    entries.set(url, lastmod);
  }
  return entries;
}

function diffSitemapUrls(liveXml, builtXml) {
  const live = parseSitemapEntries(liveXml);
  const built = parseSitemapEntries(builtXml);
  const changed = [];
  for (const [url, lastmod] of built) {
    if (!live.has(url) || live.get(url) !== lastmod) {
      changed.push(url);
    }
  }
  for (const url of live.keys()) {
    if (!built.has(url)) {
      changed.push(url);
    }
  }
  return changed;
}

function normalizeSiteUrl(siteUrl) {
  return String(siteUrl || "").replace(/\/+$/, "");
}

function collectIndexNowUrls({ builtDir, siteUrl, liveSitemapXml, liveExtras = {} }) {
  const baseUrl = normalizeSiteUrl(siteUrl);
  const builtSitemapXml = fs.readFileSync(path.join(builtDir, "sitemap.xml"), "utf8");
  const urls = new Set();

  if (typeof liveSitemapXml === "string") {
    for (const url of diffSitemapUrls(liveSitemapXml, builtSitemapXml)) {
      urls.add(url);
    }
    for (const file of EXTRA_FILES) {
      const builtPath = path.join(builtDir, file);
      if (!fs.existsSync(builtPath)) continue;
      if (!(file in liveExtras)) continue;
      const liveText = liveExtras[file];
      if (liveText === null) {
        urls.add(`${baseUrl}/${file}`);
        continue;
      }
      const builtText = fs.readFileSync(builtPath, "utf8");
      if (builtText !== liveText) {
        urls.add(`${baseUrl}/${file}`);
      }
    }
  } else {
    // Live sitemap unavailable (initial deploy or fetch error): fall back to all built URLs.
    for (const url of parseSitemapEntries(builtSitemapXml).keys()) {
      urls.add(url);
    }
    for (const file of EXTRA_FILES) {
      if (fs.existsSync(path.join(builtDir, file))) {
        urls.add(`${baseUrl}/${file}`);
      }
    }
  }

  return [...urls];
}

async function fetchLiveText(url, allowMissing = false) {
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (res.ok) return await res.text();
  if (allowMissing && res.status === 404) return null;
  throw new Error(`HTTP ${res.status} for ${url}`);
}

async function resolveChangedUrls(builtDir, siteUrl) {
  const baseUrl = normalizeSiteUrl(siteUrl);
  let liveSitemapXml;
  try {
    liveSitemapXml = await fetchLiveText(`${baseUrl}/sitemap.xml`);
  } catch (err) {
    process.stderr.write(`indexnow-urls: fallback to full list (${err.message})\n`);
    return collectIndexNowUrls({ builtDir, siteUrl: baseUrl, liveSitemapXml: null });
  }

  const liveExtras = {};
  for (const file of EXTRA_FILES) {
    if (!fs.existsSync(path.join(builtDir, file))) continue;
    try {
      liveExtras[file] = await fetchLiveText(`${baseUrl}/${file}`, true);
    } catch (err) {
      process.stderr.write(`indexnow-urls: skipping ${file} diff (${err.message})\n`);
    }
  }

  return collectIndexNowUrls({ builtDir, siteUrl: baseUrl, liveSitemapXml, liveExtras });
}

if (require.main === module) {
  const builtDir = path.resolve(process.argv[2] || "_site");
  const siteUrl = process.argv[3] || "https://agy-powerline.com";
  resolveChangedUrls(builtDir, siteUrl)
    .then((urls) => {
      process.stderr.write(`indexnow-urls: ${urls.length} changed/new/removed URL(s)\n`);
      process.stdout.write(`${JSON.stringify(urls)}\n`);
    })
    .catch((err) => {
      process.stderr.write(`indexnow-urls: ${err.message}\n`);
      process.exitCode = 1;
    });
}

module.exports = {
  EXTRA_FILES,
  parseSitemapEntries,
  diffSitemapUrls,
  collectIndexNowUrls,
  resolveChangedUrls,
};
