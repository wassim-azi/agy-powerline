// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// agy-powerline.com is built from the repo by scripts/site/build.js and
// published on GitHub Pages (.github/workflows/pages.yml). Every page must be
// complete, load nothing from other sites, link only to pages that exist, and
// the sitemap must list exactly the pages search engines should index.

const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { runInNewContext } = require("vm");
const { spawnSync } = require("child_process");
const { record, ROOT, NODE } = require("../helpers");
const { KNOWN_KEYS } = require("../../src/lib/config-check");
const { VALID_WIDGET_IDS, defaultConfig, mergeConfig } = require("../../src/lib/config");
const { COLOR_KEYS } = require("../../src/lib/themes");
const { editFields } = require("../../src/lib/widget-options");
const { INDEXNOW_KEY, cardPages } = require("../../scripts/site/build");
const { createSiteServer } = require("../../scripts/site/serve");
const { buildConfigSchema } = require("../../scripts/site/config-schema");
const { HOME_TEXT } = require("../../scripts/site/home-text");
const { LOCAL_GUIDES, localGuideNext } = require("../../scripts/site/pages-config");
const {
  parseSitemapEntries,
  diffSitemapUrls,
  collectIndexNowUrls,
} = require("../../scripts/site/indexnow-urls");
const { cardHash, stripWebpMetadata, ART_PROMPTS } = require("../../scripts/site/images");
const { SCREENSHOTS } = require("../../scripts/gallery/build");
const { decodePng, resizePng, encodePng } = require("../../scripts/site/png");
const { cardSlug, SITE_SCRIPT } = require("../../scripts/site/layout");
const { quotaPace, formatDuration } = require("../../scripts/site/quota-pace");
const { faqPageData } = require("../../scripts/site/doc-page");
const { renderMarkdown, stripTags } = require("../../scripts/site/markdown");
const {
  rateVital,
  createClsTracker,
  createInpTracker,
  initWebVitals,
} = require("../../scripts/site/web-vitals");

const SITE_URL = "https://agy-powerline.com/";

// Every HTML file under dir, as site paths: "index.html", "docs/faq/index.html"...
function htmlFiles(dir, prefix = "") {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return htmlFiles(path.join(dir, entry.name), rel);
    return entry.name.endsWith(".html") ? [rel] : [];
  });
}

// What a page loads from elsewhere: src/srcset, stylesheets and icons, CSS
// url() and @import. Google Analytics (gtag.js) is allowed on the site;
// links people click (<a href>) and the canonical and alternate URLs only name
// pages, so they don't count.
function externalLoads(html) {
  const remote = (url) => /^(?:https?:)?\/\//i.test(url.trim());
  const found = [];
  for (const m of html.matchAll(/\s(?:src|srcset)="([^"]*)"/g)) {
    if (remote(m[1]) && !m[1].startsWith("https://www.googletagmanager.com/")) found.push(m[1]);
  }
  for (const m of html.matchAll(/<link\b[^>]*>/g)) {
    const rel = (m[0].match(/\brel="([^"]*)"/) || [])[1] || "";
    const href = (m[0].match(/\bhref="([^"]*)"/) || [])[1] || "";
    if (!/^(canonical|alternate)$/.test(rel) && remote(href)) found.push(href);
  }
  for (const m of html.matchAll(/url\(\s*['"]?([^'")]+)/g)) {
    if (remote(m[1])) found.push(m[1]);
  }
  for (const m of html.matchAll(/@import\s+(?:url\()?['"]?([^'");]+)/g)) {
    if (remote(m[1])) found.push(m[1]);
  }
  return found;
}

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-verify-site-"));
  // A folder that doesn't exist yet, like _site/ on a fresh checkout.
  const out = path.join(root, "_site");

  try {
    const built = spawnSync(NODE, [path.join(ROOT, "scripts", "site", "build.js"), out], {
      encoding: "utf8",
      windowsHide: true,
    });
    record(
      "the site builds into a folder that doesn't exist yet",
      built.status === 0 && fs.existsSync(path.join(out, "index.html")),
      built.stderr.trim()
    );
    if (!fs.existsSync(path.join(out, "index.html"))) {
      return;
    }

    const files = htmlFiles(out);
    const pages = Object.fromEntries(
      files.map((file) => [file, fs.readFileSync(path.join(out, file), "utf8")])
    );
    const pageUrl = (file) => SITE_URL + file.replace(/(^|\/)index\.html$/, "$1");
    const indexable = files.filter(
      (file) => !/<meta name="robots" content="noindex/.test(pages[file])
    );

    const incomplete = files.filter((file) => {
      const html = pages[file];
      return !(
        /^<!doctype html>\s*<html lang="(en|fr|es|ja|zh-CN|ko|de)">\s*<head>/i.test(html) &&
        /<meta charset="utf-8"/i.test(html) &&
        /<meta name="viewport" content="width=device-width, initial-scale=1"/.test(html) &&
        /<title>[^<]+<\/title>/.test(html) &&
        /<meta\s+name="description"\s+content="[^"]+"/.test(html) &&
        (html.match(/<h1[\s>]/g) || []).length === 1 &&
        /<\/body>\s*<\/html>\s*$/.test(html)
      );
    });
    record(
      "every page is complete: doctype, language, charset, viewport, title, description, one h1",
      incomplete.length === 0,
      incomplete.join(", ")
    );

    const unfilled = files.filter((file) =>
      /\{\{\w+\}\}|<!--(SITE_\w+|PREVIEW|INTRO|CARDS|HERO_BAR|PALETTE_ITEMS|APP_SCRIPT|\w+_OPTIONS)-->|\/\* SITE_\w+ \*\//.test(
        pages[file]
      )
    );
    record("no page keeps a template placeholder", unfilled.length === 0, unfilled.join(", "));

    const noCsp = files.filter(
      (file) =>
        !/<meta http-equiv="Content-Security-Policy" content="default-src 'none';[^"]*img-src 'self' data:(?: https:\/\/\*\.(?:google-analytics|googletagmanager)\.com)*; font-src 'self';/.test(
          pages[file]
        )
    );
    record(
      "every page allows only its own inline style and script, and images and fonts from the site",
      noCsp.length === 0,
      noCsp.join(", ")
    );

    // A page runs only the inline scripts it was built with: its CSP lists each
    // one's SHA-256 (as the browser computes it) instead of 'unsafe-inline'.
    const sha256 = (text) =>
      require("crypto").createHash("sha256").update(text.replace(/\r\n?/g, "\n")).digest("base64");
    const unhashed = files.filter((file) => {
      const html = pages[file];
      const scriptSrc = (html.match(/Content-Security-Policy" content="[^"]*script-src ([^;"]*)/) ||
        [])[1];
      const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script[^>]*>/gi)].map((m) => m[1]);
      return (
        !scriptSrc ||
        scriptSrc.includes("'unsafe-inline'") ||
        scripts.length === 0 ||
        !scripts.every((body) => scriptSrc.includes(`'sha256-${sha256(body)}'`)) ||
        /\son[a-z]+="/.test(html) ||
        /href="javascript:/i.test(html)
      );
    });
    record(
      "every page's CSP names its inline scripts by hash, with no 'unsafe-inline' and no inline handlers",
      unhashed.length === 0,
      unhashed.join(", ")
    );

    // A script file a page loads is on the site, under the page's own folder
    // (which robots.txt keeps crawlers off), with an integrity hash that matches it,
    // or Google Analytics' gtag.js from www.googletagmanager.com.
    const badScripts = files.flatMap((file) =>
      [...pages[file].matchAll(/<script\b[^>]*\ssrc="([^"]*)"[^>]*>/g)]
        .filter(([tag, src]) => {
          if (/^https:\/\/www\.googletagmanager\.com\//.test(src)) return false;
          const target = path.join(out, src);
          const integrity = (tag.match(/\sintegrity="sha384-([^"]+)"/) || [])[1];
          return (
            !/^\/configure\/[\w-]+\.js$/.test(src) ||
            !fs.existsSync(target) ||
            integrity !==
              require("crypto")
                .createHash("sha384")
                .update(fs.readFileSync(target))
                .digest("base64")
          );
        })
        .map(([, src]) => `${file}: ${src}`)
    );
    record(
      "every script file a page loads is on the site and matches its integrity hash",
      badScripts.length === 0,
      badScripts.join(", ")
    );

    record(
      "every page links the shared stylesheet",
      files.every((file) => pages[file].includes('<link rel="stylesheet" href="/site.css" />')) &&
        fs.readFileSync(path.join(out, "site.css"), "utf8").includes("@font-face"),
      files.filter((file) => !pages[file].includes('href="/site.css"')).join(", ")
    );

    // The bars and swatches take their colors from classes of the page's own
    // stylesheet. The configurator redraws its preview in the browser, where
    // style attributes are the only way.
    const styled = files.filter(
      (file) => file !== "configure/index.html" && /\sstyle="/.test(pages[file])
    );
    record(
      "no page but the configurator has style attributes",
      styled.length === 0,
      styled.join(", ")
    );

    // Headings make the page's outline: the h1 comes first and no level is
    // skipped (the sidebar, "On this page" and the footer use none).
    const badOutline = files.filter((file) => {
      const levels = [...pages[file].matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
      return levels[0] !== 1 || levels.some((level, i) => i > 0 && level > levels[i - 1] + 1);
    });
    record(
      "on every page the first heading is the h1, and no heading skips a level",
      badOutline.length === 0,
      badOutline.join(", ")
    );

    // Site audits report an indexable page with no h2 as missing a section.
    const noH2 = indexable.filter((file) => !/<h2[\s>]/.test(pages[file]));
    record("every indexable page has an h2", noH2.length === 0, noH2.join(", "));

    // Accessibility of the Markdown pages: tables are named and their header
    // cells say they head columns; a code block wider than the page can be
    // scrolled with the keyboard; images keep their space while they load.
    const a11y = files.flatMap((file) => {
      const html = pages[file];
      const problems = [];
      if (
        (html.match(/<table>/g) || []).length !==
        (html.match(/<table><caption[^>]*>[^<]+</g) || []).length
      )
        problems.push("table without caption");
      if (/<th(?![^>]*\bscope="col")[\s>]/.test(html)) problems.push("th without scope");
      if (/<pre(?![^>]*\btabindex="0")[\s>]/.test(html)) problems.push("pre without tabindex");
      if (/<div class="cmd[^"]*"><code(?! tabindex="0")/.test(html))
        problems.push("command without tabindex");
      if (
        [...html.matchAll(/<img\b[^>]*>/g)].some(
          ([tag]) => !/\bwidth="\d+"/.test(tag) || !/\bheight="\d+"/.test(tag)
        )
      )
        problems.push("img without width and height");
      if (/\salign="/.test(html)) problems.push("align attribute");
      return problems.map((p) => `${file}: ${p}`);
    });
    record(
      "tables have captions and column headers, code scrolls by keyboard, images have a size",
      a11y.length === 0,
      a11y.slice(0, 8).join(", ")
    );

    const loads = files.flatMap((file) =>
      externalLoads(pages[file]).map((url) => `${file}: ${url}`)
    );
    record(
      "no page loads anything from other sites",
      loads.length === 0,
      loads.slice(0, 5).join(", ")
    );

    const badCanonical = indexable.filter(
      (file) => !pages[file].includes(`<link rel="canonical" href="${pageUrl(file)}" />`)
    );
    record(
      "every indexable page names its own canonical URL",
      badCanonical.length === 0,
      badCanonical.join(", ")
    );

    // Search results show about 60 characters of a title and 160 of a
    // description; under 120 a description wastes the space.
    const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    const titleOf = (file) =>
      unescape((pages[file].match(/<title>([^<]*)<\/title>/) || [])[1] || "");
    const descriptionOf = (file) =>
      unescape(
        (pages[file].match(/<meta\s+name="description"\s+content="([^"]*)"/) || [])[1] || ""
      );
    const badLength = indexable.filter(
      (file) =>
        titleOf(file).length > 60 ||
        descriptionOf(file).length < 120 ||
        descriptionOf(file).length > 160
    );
    record(
      "every indexable page has a title of at most 60 characters and a description of 120 to 160",
      badLength.length === 0,
      badLength.map((f) => `${f} (${titleOf(f).length}, ${descriptionOf(f).length})`).join(", ")
    );
    const repeated = (values) => values.filter((v, i) => values.indexOf(v) !== i);
    const sameTitle = repeated(indexable.map(titleOf));
    const sameDescription = repeated(indexable.map(descriptionOf));
    record(
      "no two indexable pages share a title or a description",
      sameTitle.length === 0 && sameDescription.length === 0,
      [...sameTitle, ...sameDescription].join(" | ")
    );

    // Share cards: X, LinkedIn, Facebook and Reddit read og:image; WhatsApp
    // drops images over about 300 KB.
    const jpegSize = (buf) => {
      for (let i = 2; i < buf.length - 9;) {
        if (buf[i] !== 0xff) return null;
        const marker = buf[i + 1];
        if (marker >= 0xc0 && marker <= 0xc3) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + buf.readUInt16BE(i + 2);
      }
      return null;
    };
    const badCards = indexable.filter((file) => {
      const html = pages[file];
      const image = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1] || "";
      const local = path.join(out, image.replace(SITE_URL, ""));
      if (!image.startsWith(`${SITE_URL}og/`) || !fs.existsSync(local)) return true;
      const buf = fs.readFileSync(local);
      const size = jpegSize(buf);
      return !(
        size &&
        size.width === 1200 &&
        size.height === 630 &&
        buf.length <= 300 * 1024 &&
        html.includes('<meta property="og:image:width" content="1200" />') &&
        html.includes('<meta property="og:image:height" content="630" />') &&
        /<meta property="og:image:alt" content="[^"]+"/.test(html) &&
        html.includes(`<meta name="twitter:image" content="${image}" />`) &&
        html.includes('<meta name="twitter:card" content="summary_large_image" />') &&
        html.includes('<meta name="twitter:site" content="@wassim_azi" />')
      );
    });
    record(
      "every indexable page has its own 1200×630 share card of at most 300 KB, for X too",
      badCards.length === 0,
      badCards.join(", ")
    );

    let manifest = {};
    try {
      manifest = JSON.parse(
        fs.readFileSync(path.join(ROOT, "assets", "site", "og", "manifest.json"), "utf8")
      );
    } catch {
      manifest = {};
    }
    const stale = cardPages().filter((card) => manifest[cardSlug(card.path)] !== cardHash(card));
    record(
      "every share card shows the page's current title (run npm run site:images otherwise)",
      stale.length === 0,
      stale.map((card) => card.path || "home").join(", ")
    );

    const guides = indexable.filter((file) => /^guides\/[^/]+\/index\.html$/.test(file));
    record(
      "guides are articles with their publication and update dates",
      guides.length > 0 &&
        guides.every(
          (file) =>
            pages[file].includes('<meta property="og:type" content="article" />') &&
            /<meta property="article:modified_time" content="\d{4}-/.test(pages[file]) &&
            pages[file].includes('<meta property="article:author"')
        )
    );

    const badJsonLd = [];
    const pageSchemas = {};
    for (const file of files) {
      pageSchemas[file] = [];
      for (const m of pages[file].matchAll(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g
      )) {
        try {
          const parsed = JSON.parse(m[1]);
          const nodes = Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
          pageSchemas[file].push(...nodes.map((node) => node["@type"]).filter(Boolean));
        } catch {
          badJsonLd.push(file);
        }
      }
    }
    record("every JSON-LD block is valid JSON", badJsonLd.length === 0, badJsonLd.join(", "));

    const missingRichSchema = indexable.filter(
      (file) => !pageSchemas[file].some((t) => t !== "BreadcrumbList")
    );
    const faqJson = [
      ...pages["faq/index.html"].matchAll(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g
      ),
    ]
      .map((m) => JSON.parse(m[1]))
      .find((obj) => obj["@type"] === "FAQPage");
    const entitySafeFaq = faqPageData([
      ["What about &amp;lt;tag&amp;gt;?", "Keep &amp;amp; and &quot;quotes&quot; intact"],
    ]);
    record(
      "faqPageData decodes HTML entities in one pass without double-unescaping",
      entitySafeFaq.mainEntity[0].name === "What about &lt;tag&gt;?" &&
        entitySafeFaq.mainEntity[0].acceptedAnswer.text === 'Keep &amp; and "quotes" intact',
      JSON.stringify(entitySafeFaq.mainEntity[0])
    );
    record(
      "every indexable page has page-level JSON-LD beyond BreadcrumbList, and /faq/ has FAQPage",
      missingRichSchema.length === 0 &&
        Boolean(faqJson) &&
        Array.isArray(faqJson.mainEntity) &&
        faqJson.mainEntity.length >= 10,
      missingRichSchema.join(", ")
    );

    const missingDiscovery = indexable.filter((file) => {
      const html = pages[file];
      return !(
        html.includes(`type="application/atom+xml"`) &&
        html.includes(`href="${SITE_URL}changelog.xml"`) &&
        html.includes(`href="${SITE_URL}llms.txt"`) &&
        html.includes('href="/llms.txt"')
      );
    });
    record(
      "every indexable page exposes Atom feed and llms.txt discovery links",
      missingDiscovery.length === 0,
      missingDiscovery.join(", ")
    );

    const sidebarParagraphs = files.filter((file) => {
      const nav = (pages[file].match(/<nav class="doc-side"[\s\S]*?<\/nav>/) || [])[0] || "";
      return /<p\b/.test(nav);
    });
    record(
      "docs sidebar uses no <p> tags before the article body",
      sidebarParagraphs.length === 0,
      sidebarParagraphs.join(", ")
    );

    // Root-relative links and images must reach a file this build wrote.
    const broken = new Set();
    for (const file of files) {
      for (const m of pages[file].matchAll(/\s(?:href|src)="(\/[^"#?]*)/g)) {
        const target = m[1].endsWith("/") ? `${m[1]}index.html` : m[1];
        if (!fs.existsSync(path.join(out, target))) broken.add(`${file} -> ${m[1]}`);
      }
    }
    record(
      "every link and image inside the site points to a file the build wrote",
      broken.size === 0,
      [...broken].slice(0, 8).join(", ")
    );

    // An anchor must name an id on its page, or the link lands at the top. The
    // configurator's hash is a shared config, not an anchor.
    const missingAnchors = new Set();
    const idsOf = (file) => new Set([...pages[file].matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const file of files) {
      for (const m of pages[file].matchAll(/\shref="(\/[^"#?]*)?#([^"]+)"/g)) {
        const target = m[1]
          ? m[1].replace(/^\//, "") + (m[1].endsWith("/") ? "index.html" : "")
          : file;
        if (target === "configure/index.html" || !pages[target]) continue;
        if (!idsOf(target).has(decodeURIComponent(m[2]))) {
          missingAnchors.add(`${file} -> ${m[1] || ""}#${m[2]}`);
        }
      }
    }
    record(
      "every link to a section inside the site names an id on that page",
      missingAnchors.size === 0,
      [...missingAnchors].slice(0, 8).join(", ")
    );

    const home = pages["index.html"];
    const fr = pages["fr/index.html"] || "";
    const es = pages["es/index.html"] || "";
    const ja = pages["ja/index.html"] || "";
    const zhCn = pages["zh-cn/index.html"] || "";
    const ko = pages["ko/index.html"] || "";
    const de = pages["de/index.html"] || "";
    const alternates = (html) =>
      html.includes(`<link rel="alternate" hreflang="en" href="${SITE_URL}" />`) &&
      html.includes(`<link rel="alternate" hreflang="fr" href="${SITE_URL}fr/" />`) &&
      html.includes(`<link rel="alternate" hreflang="es" href="${SITE_URL}es/" />`) &&
      html.includes(`<link rel="alternate" hreflang="ja" href="${SITE_URL}ja/" />`) &&
      html.includes(`<link rel="alternate" hreflang="zh-CN" href="${SITE_URL}zh-cn/" />`) &&
      html.includes(`<link rel="alternate" hreflang="ko" href="${SITE_URL}ko/" />`) &&
      html.includes(`<link rel="alternate" hreflang="de" href="${SITE_URL}de/" />`) &&
      html.includes(`<link rel="alternate" hreflang="x-default" href="${SITE_URL}" />`);
    record(
      "the English, French, Spanish, Japanese, Simplified Chinese, Korean and German home pages name each other with hreflang",
      /<html lang="fr">/.test(fr) &&
        /<html lang="es">/.test(es) &&
        /<html lang="ja">/.test(ja) &&
        /<html lang="zh-CN">/.test(zhCn) &&
        /<html lang="ko">/.test(ko) &&
        /<html lang="de">/.test(de) &&
        alternates(home) &&
        alternates(fr) &&
        alternates(es) &&
        alternates(ja) &&
        alternates(zhCn) &&
        alternates(ko) &&
        alternates(de)
    );

    const sitemap = fs.readFileSync(path.join(out, "sitemap.xml"), "utf8");
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const lastmods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
    const expected = indexable.map(pageUrl).sort();
    // A page's lastmod is the last commit that changed its source, so a page
    // whose source isn't committed yet has none.
    record(
      "sitemap.xml lists exactly the indexable pages, with valid lastmod dates",
      sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>') &&
        JSON.stringify([...locs].sort()) === JSON.stringify(expected) &&
        lastmods.length > 0 &&
        lastmods.every((d) => !Number.isNaN(Date.parse(d))) &&
        !locs.some((loc) => loc.includes("404")),
      `${locs.length} in the sitemap, ${expected.length} indexable`
    );

    const sitemapImages = [...sitemap.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map(
      (m) => m[1]
    );
    const brokenImages = sitemapImages.filter(
      (url) =>
        !url.startsWith(SITE_URL) || !fs.existsSync(path.join(out, url.slice(SITE_URL.length)))
    );
    record(
      "sitemap.xml images point to files in the build",
      sitemapImages.length > 0 && brokenImages.length === 0,
      brokenImages.join(", ")
    );

    const homeSitemapBlock =
      (sitemap.match(new RegExp(`<url><loc>${SITE_URL}</loc>[\\s\\S]*?</url>`)) || [])[0] || "";
    record(
      "sitemap.xml includes xhtml:link hreflang clusters for every localized home page",
      sitemap.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"') &&
        ["en", "fr", "es", "ja", "zh-CN", "ko", "de", "x-default"].every((lang) =>
          homeSitemapBlock.includes(`<xhtml:link rel="alternate" hreflang="${lang}"`)
        ) &&
        // The 7 home pages, then each translated guide and the English guide it translates.
        (sitemap.match(/<xhtml:link rel="alternate" hreflang="x-default"/g) || []).length ===
          7 + LOCAL_GUIDES.length + new Set(LOCAL_GUIDES.map((g) => g.of)).size,
      homeSitemapBlock
    );

    const homeGraph = JSON.parse(
      (home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1] || "{}"
    )["@graph"];
    const homeHowTo = Array.isArray(homeGraph)
      ? homeGraph.find((node) => node["@type"] === "HowTo")
      : null;
    const homeApp = Array.isArray(homeGraph)
      ? homeGraph.find((node) => [].concat(node["@type"]).includes("SoftwareApplication"))
      : null;
    const themesMd = fs.readFileSync(path.join(out, "themes", "index.html.md"), "utf8");
    const configureMd = fs.readFileSync(path.join(out, "configure", "index.html.md"), "utf8");
    record(
      "home JSON-LD includes HowTo steps and SoftwareApplication metadata, and hub Markdown alternates are substantive",
      Boolean(homeHowTo && Array.isArray(homeHowTo.step) && homeHowTo.step.length === 3) &&
        Boolean(homeApp && Array.isArray(homeApp.alternateName) && homeApp.softwareHelp) &&
        themesMd.includes("`dark-aurora`") &&
        configureMd.includes("npx agy-powerline import"),
      JSON.stringify({ hasHowTo: Boolean(homeHowTo), hasApp: Boolean(homeApp) })
    );

    const robots = fs.readFileSync(path.join(out, "robots.txt"), "utf8");
    const disallowed = [...robots.matchAll(/^Disallow: (.*)$/gm)].map((m) => m[1]);
    record(
      "robots.txt allows every page, welcomes AI search crawlers, keeps crawlers off the configurator's script, and points to the sitemap",
      /^User-agent: \*$/m.test(robots) &&
        /^User-agent: OAI-SearchBot$/m.test(robots) &&
        /^User-agent: Claude-SearchBot$/m.test(robots) &&
        /^User-agent: PerplexityBot$/m.test(robots) &&
        /^User-agent: Google-Extended$/m.test(robots) &&
        disallowed.join() === "/configure/*.js$" &&
        robots.includes(`Sitemap: ${SITE_URL}sitemap.xml`),
      disallowed.join(", ")
    );

    const feed = fs.readFileSync(path.join(out, "changelog.xml"), "utf8");
    record(
      "changelog.xml is an Atom feed with an entry per release",
      feed.startsWith('<?xml version="1.0" encoding="utf-8"?>') &&
        feed.includes('<feed xmlns="http://www.w3.org/2005/Atom">') &&
        (feed.match(/<entry>/g) || []).length >= 1
    );

    let schema = null;
    try {
      schema = JSON.parse(fs.readFileSync(path.join(out, "schema", "v1.json"), "utf8"));
    } catch {
      schema = null;
    }
    const schemaKeys = schema ? Object.keys(schema.properties).sort() : [];
    const knownKeys = [...KNOWN_KEYS, "agyPowerline"].sort();
    record(
      "the config schema knows exactly the settings the bar reads",
      JSON.stringify(schemaKeys) === JSON.stringify(knownKeys),
      `schema: ${schemaKeys.join(" ")} / bar: ${knownKeys.join(" ")}`
    );
    const merged = mergeConfig(defaultConfig());
    const widgetIds = schema ? schema.definitions.widget.properties.id.enum : [];
    record(
      "the default config fits the schema's keys and widget ids",
      schema !== null &&
        Object.keys(merged).every((key) => schemaKeys.includes(key)) &&
        JSON.stringify([...widgetIds].sort()) === JSON.stringify([...VALID_WIDGET_IDS].sort()) &&
        merged.widgets.every((w) => widgetIds.includes(w.id))
    );

    const keyFile = path.join(out, `${INDEXNOW_KEY}.txt`);
    const workflow = fs.readFileSync(path.join(ROOT, ".github", "workflows", "pages.yml"), "utf8");
    record(
      "the IndexNow key file holds the key the Pages workflow sends",
      fs.existsSync(keyFile) &&
        fs.readFileSync(keyFile, "utf8").trim() === INDEXNOW_KEY &&
        workflow.includes(`KEY: ${INDEXNOW_KEY}`) &&
        workflow.includes("scripts/site/indexnow-urls.js")
    );

    record(
      "llms.txt on the site is the repo's llms.txt",
      fs.readFileSync(path.join(out, "llms.txt"), "utf8") ===
        fs.readFileSync(path.join(ROOT, "llms.txt"), "utf8")
    );

    const missingFiles = [
      "404.html",
      "llms-full.txt",
      "site.webmanifest",
      "favicon.ico",
      "icon.svg",
      "apple-touch-icon.png",
      "fonts/inter-latin.woff2",
      "fonts/OFL.txt",
      "og/home.jpg",
    ].filter((file) => !fs.existsSync(path.join(out, file)));
    record(
      "the site has its 404 page, manifest, icons, font and share card",
      missingFiles.length === 0,
      missingFiles.join(", ")
    );

    // Every image a page names in src or srcset is in the build.
    const missingImages = files.flatMap((file) =>
      [...pages[file].matchAll(/<img\b[^>]*>/g)].flatMap(([tag]) => {
        const src = (tag.match(/\bsrc="([^"]+)"/) || [])[1] || "";
        const srcset = (tag.match(/\bsrcset="([^"]+)"/) || [])[1] || "";
        const urls = [src, ...srcset.split(",").map((c) => c.trim().split(/\s+/)[0])];
        return urls
          .filter((url) => url.startsWith("/") && !fs.existsSync(path.join(out, url)))
          .map((url) => `${file}: ${url}`);
      })
    );
    record(
      "every image a page loads, srcset copies included, is in the build",
      missingImages.length === 0,
      missingImages.join(", ")
    );

    // Screenshots come with smaller copies, each lighter than the original,
    // and the feature icons with a 56 px copy for 1x screens. Check the files
    // the site build already wrote instead of resizing every PNG a second time.
    const shotTags = [...home.matchAll(/<img\b[^>]*agy-statusline-[^>]*>/g)].map(([t]) => t);
    const heavy = shotTags.flatMap((tag) => {
      const src = (tag.match(/\bsrc="([^"]+)"/) || [])[1] || "";
      const name = (src.match(/agy-statusline-([\w-]+?)(?:-\d+)?\.png$/) || [])[1];
      if (!name) return [];
      const originalSize = fs.statSync(
        path.join(ROOT, "assets", "screenshots", `${name}.png`)
      ).size;
      const srcset = (tag.match(/\bsrcset="([^"]+)"/) || [])[1] || "";
      return srcset
        .split(",")
        .map((candidate) => candidate.trim().split(/\s+/)[0])
        .filter((url) => /-\d+\.png$/.test(url))
        .filter((url) => fs.statSync(path.join(out, url)).size >= originalSize);
    });
    record(
      "home page screenshots have a srcset of copies lighter than the original",
      shotTags.length === SCREENSHOTS.length &&
        shotTags.every((tag) => /\bsrcset="[^"]*-1000\.png 1000w/.test(tag)) &&
        heavy.length === 0,
      heavy.join(", ")
    );
    // The icons are decoration (each repeats its tile's heading), so they are
    // CSS backgrounds rather than images with an empty alt.
    const icons = Object.keys(ART_PROMPTS).filter((name) => name.startsWith("icon-"));
    record(
      "every feature icon is a background with a 56 px copy for 1x screens",
      icons.every(
        (name) =>
          fs.existsSync(path.join(out, "img", `${name}-56.webp`)) &&
          fs.existsSync(path.join(out, "img", `${name}.webp`)) &&
          home.includes(`image-set(url("/img/${name}-56.webp") 1x,url("/img/${name}.webp") 2x)`)
      ) && !/<img[^>]*tile-icon/.test(home)
    );

    // The hero artwork is the home page's LCP element. A script preloads, at
    // high priority, only the version the CSS shows: the theme picked on the
    // site (data-theme) wins over the system's color scheme. A static
    // media="(prefers-color-scheme)" preload can't see data-theme, so it
    // fetched the wrong image and Chrome warned it went unused.
    const heroScript =
      [...home.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script[^>]*>/gi)]
        .map((m) => m[1])
        .find((code) => code.includes('"/img/hero-"')) || "";
    const heroPreload = (dataTheme, scheme) => {
      const links = [];
      const link = { attrs: {}, setAttribute: (k, v) => (link.attrs[k] = v) };
      runInNewContext(heroScript, {
        document: {
          documentElement: { getAttribute: () => dataTheme },
          createElement: () => link,
          head: { appendChild: (el) => links.push(el) },
        },
        window: { matchMedia: (q) => ({ matches: q.includes(scheme) }) },
      });
      return links;
    };
    const heroCases = ["light", "dark"].flatMap((scheme) =>
      [null, "light", "dark"].map((dataTheme) => {
        const links = heroPreload(dataTheme, scheme);
        const want = dataTheme || scheme;
        return (
          links.length === 1 &&
          links[0].rel === "preload" &&
          links[0].as === "image" &&
          links[0].href === `/img/hero-${want}.webp` &&
          links[0].attrs.fetchpriority === "high"
        );
      })
    );
    record(
      "the home page preloads only the hero artwork its theme shows, with fetchpriority=high",
      heroScript !== "" &&
        heroCases.every(Boolean) &&
        !/<link[^>]+rel="preload"[^>]+hero-/.test(home) &&
        fs.existsSync(path.join(out, "img", "hero-light.webp")) &&
        fs.existsSync(path.join(out, "img", "hero-dark.webp")),
      JSON.stringify(heroCases)
    );

    // On a 390px phone the screenshot tabs wrap instead of widening the page:
    // the tab bar may not grow past its container, and the screenshots grid
    // keeps one track as wide as the container.
    const siteCss = fs.existsSync(path.join(out, "site.css"))
      ? fs.readFileSync(path.join(out, "site.css"), "utf8")
      : "";
    const rule = (selector, css = home) =>
      (`\n${css}`.match(
        new RegExp(`\\n\\s*${selector.replace(/[\\^$.*+?()[\]{}|>]/g, "\\$&")} \\{([^}]*)\\}`)
      ) || [])[1] || "";
    record(
      "the home page's screenshot tabs wrap within a phone's width",
      /flex-wrap:\s*wrap/.test(rule(".tabs", siteCss)) &&
        /max-width:\s*100%/.test(rule(".tabs", siteCss)) &&
        /grid-template-columns:\s*minmax\(0,\s*1fr\)/.test(rule(".shots")) &&
        /min-width:\s*0/.test(rule(".shots > *")) &&
        /max-width:\s*100%/.test(rule(".shots > *")),
      JSON.stringify({
        tabs: rule(".tabs", siteCss),
        shots: rule(".shots"),
        items: rule(".shots > *"),
      })
    );

    // Chrome tags its WebPs with a color profile; images.js drops it.
    const webpChunks = (buf) => {
      const types = [];
      for (let o = 12; o + 8 <= buf.length;) {
        const length = buf.readUInt32LE(o + 4);
        types.push(buf.toString("latin1", o, o + 4));
        o += 8 + length + (length & 1);
      }
      return types;
    };
    const tagged = fs
      .readdirSync(path.join(out, "img"))
      .filter((file) => file.endsWith(".webp"))
      .filter((file) =>
        webpChunks(fs.readFileSync(path.join(out, "img", file))).some((t) =>
          ["ICCP", "EXIF", "XMP "].includes(t)
        )
      );
    record("no WebP on the site carries metadata", tagged.length === 0, tagged.join(", "));
    const iccWebp = Buffer.from(
      "RIFF\x2a\0\0\0WEBPVP8X\x0a\0\0\0\x20\0\0\0\0\0\0\0\0\0ICCP\x02\0\0\0abVP8 \x02\0\0\0xy",
      "latin1"
    );
    const stripped = stripWebpMetadata(iccWebp);
    record(
      "stripWebpMetadata drops the profile and a VP8X header left with no flags",
      webpChunks(stripped).join() === "VP8 " && stripped.readUInt32LE(4) === stripped.length - 8,
      webpChunks(stripped).join()
    );

    const sample = { width: 3, height: 2, data: Buffer.alloc(3 * 2 * 4, 0) };
    sample.data.set([255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 0], 0);
    sample.data.set([0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255], 12);
    const half = decodePng(encodePng(resizePng(sample, 1)));
    record(
      "the PNG resizer averages by area and ignores transparent pixels' color",
      decodePng(encodePng(sample)).data.equals(sample.data) &&
        half.width === 1 &&
        half.height === 1 &&
        // 2 red + 3 blue opaque pixels out of 6, the transparent one adds no color.
        half.data[0] === 102 &&
        half.data[2] === 153 &&
        Math.abs(half.data[3] - 212.5) < 1,
      [...half.data].join(",")
    );

    // Indexed screenshots (an optimizer's palette PNGs) round-trip, and a
    // shrunk copy keeps the palette: black, white and a mid gray in between.
    const palette = [
      [0, 0, 0, 255],
      [255, 255, 255, 255],
      [128, 128, 128, 255],
    ];
    const indexed = { width: 2, height: 1, data: Buffer.from([0, 0, 0, 255, 255, 255, 255, 255]) };
    const indexedPng = encodePng({ ...indexed, palette });
    const shrunk = decodePng(encodePng(resizePng(decodePng(indexedPng), 1)));
    // A 1-bit indexed PNG: 3 pixels, indexes 1, 0, 1 packed in one byte.
    const pngChunk = (type, body) => {
      const head = Buffer.alloc(8);
      head.writeUInt32BE(body.length, 0);
      head.write(type, 4, "latin1");
      return Buffer.concat([head, body, Buffer.alloc(4)]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(3, 0);
    ihdr.writeUInt32BE(1, 4);
    ihdr.set([1, 3, 0, 0, 0], 8);
    const oneBit = decodePng(
      Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        pngChunk("IHDR", ihdr),
        pngChunk("PLTE", Buffer.from([0, 0, 0, 255, 255, 255])),
        pngChunk("IDAT", require("zlib").deflateSync(Buffer.from([0, 0b10100000]))),
        pngChunk("IEND", Buffer.alloc(0)),
      ])
    );
    record(
      "the PNG resizer reads indexed PNGs and keeps their palette in shrunk copies",
      indexedPng[25] === 3 &&
        decodePng(indexedPng).data.equals(indexed.data) &&
        decodePng(indexedPng).palette.length === 3 &&
        shrunk.palette.length === 3 &&
        [...shrunk.data].join() === "128,128,128,255" &&
        [...oneBit.data].join() === "255,255,255,255,0,0,0,255,255,255,255,255",
      `${[...shrunk.data].join()} | ${[...oneBit.data].join()}`
    );

    // RFC 9116: a contact (GitHub's private reporting, never an email
    // address) and an Expires under a year away.
    const securityTxt = fs.existsSync(path.join(out, ".well-known", "security.txt"))
      ? fs.readFileSync(path.join(out, ".well-known", "security.txt"), "utf8")
      : "";
    const expires = Date.parse((securityTxt.match(/^Expires: (\S+)$/m) || [])[1]);
    record(
      "security.txt points to private vulnerability reporting and expires within a year",
      securityTxt.includes(
        "Contact: https://github.com/wassim-azi/agy-powerline/security/advisories/new\n"
      ) &&
        securityTxt.includes(`Canonical: ${SITE_URL}.well-known/security.txt\n`) &&
        !/@|mailto:/i.test(securityTxt) &&
        expires > Date.now() &&
        expires <= Date.now() + 366 * 86400 * 1000 &&
        /include-hidden-files: true/.test(workflow),
      securityTxt
    );

    // The widget previews are drawn on the build machine: none may show its
    // host name or home folder.
    const widgetsPage = pages["widgets/index.html"] || "";
    const settingsHtml = pages["settings/index.html"] || "";
    const hubAlternates = [
      "",
      "fr/",
      "es/",
      "ja/",
      "zh-cn/",
      "ko/",
      "de/",
      "themes/",
      "configure/",
      "docs/",
      "guides/",
      "widgets/",
      "settings/",
      "quota-calculator/",
    ].filter(
      (p) =>
        !fs.existsSync(path.join(out, p, "index.html.md")) ||
        !pages[`${p}index.html`].includes('type="text/markdown"')
    );
    record(
      "the settings and widget pages show nothing about the machine that built them, and hub pages publish index.html.md alternates",
      widgetsPage.length > 0 &&
        settingsHtml.length > 0 &&
        settingsHtml.includes("meterStyle") &&
        settingsHtml.includes("alignment") &&
        settingsHtml.includes("overflow") &&
        hubAlternates.length === 0 &&
        !widgetsPage.includes(os.hostname()) &&
        !widgetsPage.includes(os.homedir()) &&
        !widgetsPage.includes(os.homedir().replace(/\\/g, "/")) &&
        !settingsHtml.includes(os.hostname()) &&
        !settingsHtml.includes(os.homedir()) &&
        !settingsHtml.includes(os.homedir().replace(/\\/g, "/")),
      hubAlternates.join(", ")
    );

    // The calculator's math: 72% left with 2hr 47m to go in a 5-hour window
    // is 44.3% of the window gone and 28% used, so it lasts.
    const pace = quotaPace({ window: "5h", leftPct: 72, resetIn: 2 * 3600 + 47 * 60 });
    const behind = quotaPace({ window: "7d", leftPct: 20, resetIn: 4 * 86400 });
    record(
      "the quota calculator says whether a quota lasts until its reset",
      pace.status === "ahead" &&
        Math.abs(pace.elapsedPct - 44.33) < 0.01 &&
        Math.abs(pace.leftAtReset - 36.84) < 0.01 &&
        behind.status === "behind" &&
        behind.runsOutIn < 4 * 86400 &&
        quotaPace({ window: "5h", leftPct: 0, resetIn: 60 }).status === "empty" &&
        Boolean(quotaPace({ window: "5h", leftPct: 50, resetIn: 6 * 3600 }).error) &&
        Boolean(quotaPace({ window: "5h", leftPct: 120, resetIn: 60 }).error) &&
        formatDuration(2 * 3600 + 47 * 60) === "2hr 47m" &&
        formatDuration(86400 + 17 * 3600) === "1d 17h"
    );

    const md = renderMarkdown(
      '# Hello world\n\nSome `<b>` and **bold**.\n\n## Hello world\n\n| a | b |\n| - | -: |\n| 1 | 2 |\n\n```js\nx\n```\n\n![shot](a.png)\n\n<p align="center">\n<img src="b.png">\n</p>\n',
      { imageSize: (src) => (src === "a.png" ? { width: 10, height: 5 } : null) }
    );
    record(
      "the Markdown renderer slugs headings like GitHub, escapes code and builds tables",
      md.html.includes('id="hello-world"') &&
        md.html.includes('id="hello-world-1"') &&
        md.html.includes("<code>&lt;b&gt;</code>") &&
        md.html.includes("<strong>bold</strong>") &&
        /<table><caption class="sr-only">Hello world<\/caption>[\s\S]*<td>1<\/td>[\s\S]*<\/table>/.test(
          md.html
        ) &&
        md.html.includes('<th scope="col">a</th><th scope="col" class="align-right">b</th>') &&
        md.html.includes('<td class="align-right">2</td>') &&
        md.html.includes(
          '<pre tabindex="0" role="group" aria-label="Code block (js)"><code class="language-js">x</code></pre>'
        ) &&
        md.html.includes('<img src="a.png" alt="shot" width="10" height="5" loading="lazy" />') &&
        md.html.includes('<p class="center">'),
      md.html
    );

    record(
      "every site page reports Core Web Vitals via the site collector",
      files.every((file) => pages[file].includes("AgySiteVitals.initWebVitals()")),
      files.filter((file) => !pages[file].includes("AgySiteVitals.initWebVitals()")).join(", ")
    );

    record(
      "every site page sets default GA consent with ad signals denied",
      files.every(
        (file) =>
          pages[file].includes('gtag("consent", "default"') &&
          pages[file].includes('ad_storage: "denied"') &&
          pages[file].includes('ad_user_data: "denied"') &&
          pages[file].includes('ad_personalization: "denied"') &&
          pages[file].includes("allow_google_signals: false") &&
          pages[file].includes("allow_ad_personalization_signals: false")
      ),
      files
        .filter(
          (file) =>
            !pages[file].includes('gtag("consent", "default"') ||
            !pages[file].includes('ad_storage: "denied"') ||
            !pages[file].includes('ad_user_data: "denied"') ||
            !pages[file].includes('ad_personalization: "denied"') ||
            !pages[file].includes("allow_google_signals: false") ||
            !pages[file].includes("allow_ad_personalization_signals: false")
        )
        .join(", ")
    );

    const vm = require("node:vm");
    const leakedFragment = files.filter((file) => {
      const gaScripts = [...pages[file].matchAll(/<script>([\s\S]*?)<\/script[^>]*>/gi)]
        .map((m) => m[1])
        .filter((body) => body.includes('gtag("config"'));
      if (!gaScripts.length) return true;
      const pathname = "/" + file.replace(/(^|\/)index\.html$/, "$1");
      const gaWin = {
        location: {
          origin: "https://agy-powerline.com",
          pathname,
          search: "?utm_source=social",
          hash: "#SECRET_SHARED_CONFIG",
          href: `https://agy-powerline.com${pathname}?utm_source=social#SECRET_SHARED_CONFIG`,
        },
      };
      gaWin.window = gaWin;
      for (const body of gaScripts) {
        vm.runInContext(body, vm.createContext(gaWin));
      }
      const gaCalls = (gaWin.dataLayer || []).map((entry) => [...entry]);
      const gaConfigCall = gaCalls.find((args) => args[0] === "config");
      const gaSerialized = JSON.stringify(gaCalls);
      return (
        gaConfigCall?.[2]?.page_location !==
          `https://agy-powerline.com${pathname}?utm_source=social` ||
        gaSerialized.includes("SECRET_SHARED_CONFIG") ||
        gaSerialized.includes("#")
      );
    });
    record(
      "GA4 passes page_location without the URL fragment so shared configurator links stay out of analytics",
      leakedFragment.length === 0,
      leakedFragment.join(", ")
    );

    const langButtonMatches = files
      .map((file) => {
        const match = pages[file].match(
          /<summary class="lang-btn"[^>]*aria-label="([^"]+)"[^>]*>[\s\S]*?<span class="lang-code">([^<]+)<\/span>/
        );
        return { file, match };
      })
      .filter(({ match }) => !match || !match[1].toUpperCase().includes(match[2].toUpperCase()));
    record(
      "language selector accessible name includes its visible language code",
      langButtonMatches.length === 0,
      langButtonMatches.map(({ file }) => file).join(", ")
    );

    const homeShotMatches =
      pages["index.html"].match(
        /<figure class="shot"[^>]*id="shot-(windows|pills-dark|lines-light|classic-dark|usage)"[\s\S]*?<\/figure>/g
      ) || [];
    record(
      'home page screenshots keep explicit dimensions and omit loading="lazy"',
      homeShotMatches.length === SCREENSHOTS.length &&
        homeShotMatches.every(
          (shot) => /width="\d+"\s+height="\d+"/.test(shot) && !shot.includes('loading="lazy"')
        ),
      `matched=${homeShotMatches.length}`
    );

    // Only the tab on show loads its picture with the page; the others, and the
    // editor recording's poster, wait in data-* until their tab is opened.
    const homeShotImgs = homeShotMatches.map((shot) => (shot.match(/<img\b[^>]*>/) || [""])[0]);
    const editorVideo = (pages["index.html"].match(/<video\b[^>]*>/) || [""])[0];
    record(
      "home page loads only the first screenshot tab's picture, and the tab script loads the rest",
      homeShotImgs.length === SCREENSHOTS.length &&
        /\ssrc="\/img\//.test(homeShotImgs[0]) &&
        homeShotImgs
          .slice(1)
          .every((img) => !/\s(src|srcset)="/.test(img) && /\sdata-src="\/img\//.test(img)) &&
        !/\sposter="/.test(editorVideo) &&
        /\sdata-poster="\/img\/[^"]+"/.test(editorVideo) &&
        /\[data-src\], \[data-srcset\], \[data-poster\]/.test(pages["index.html"]),
      homeShotImgs.join(" ").slice(0, 300)
    );

    const footerContributors = files.filter(
      (file) =>
        /<footer\b/.test(pages[file]) &&
        !/<footer\b[\s\S]*href="\/contributors\/"[\s\S]*<\/footer>/.test(pages[file])
    );
    record(
      "every page's footer links the contributors page",
      footerContributors.length === 0,
      footerContributors.slice(0, 5).join(", ")
    );

    // The site drops Keep a Changelog's brackets but keeps the ids the feed links to.
    const changelogPage = pages["changelog/index.html"] || "";
    record(
      "the changelog page shows versions without brackets and keeps their GitHub anchors",
      /<h2 id="212---2026-12-06">2\.1\.2 · 2026-12-06<\/h2>/.test(changelogPage) &&
        /<a href="#212---2026-12-06">2\.1\.2 · 2026-12-06<\/a>/.test(changelogPage) &&
        !/<h2 id="[^"]*">\[/.test(changelogPage),
      (changelogPage.match(/<h2 id="[^"]*">[^<]*<\/h2>/) || [""])[0]
    );

    const cls = createClsTracker();
    cls.add({ value: 0.05, startTime: 100, hadRecentInput: false });
    cls.add({ value: 0.4, startTime: 200, hadRecentInput: true });
    cls.add({ value: 0.03, startTime: 300, hadRecentInput: false });
    cls.add({ value: 0.06, startTime: 1500, hadRecentInput: false });
    const inp = createInpTracker();
    inp.add({ interactionId: 0, duration: 999 });
    inp.add({ interactionId: 1, duration: 48 });
    inp.add({ interactionId: 1, duration: 120 });
    inp.add({ interactionId: 2, duration: 84 });

    const observed = {};
    const disconnected = [];
    class MockObserver {
      constructor(cb) {
        this.cb = cb;
      }
      observe({ type }) {
        observed[type] = this.cb;
      }
      disconnect() {
        disconnected.push(this.cb);
      }
    }
    MockObserver.supportedEntryTypes = ["largest-contentful-paint", "layout-shift", "event"];

    const listeners = {};
    const doc = {
      visibilityState: "visible",
      addEventListener(type, fn) {
        listeners[`doc:${type}`] = fn;
      },
    };
    const win = {
      addEventListener(type, fn) {
        listeners[`win:${type}`] = fn;
      },
    };
    const events = [];
    const vitals = initWebVitals({
      Observer: MockObserver,
      doc,
      win,
      report: (...args) => events.push(args),
    });

    observed["largest-contentful-paint"]({ getEntries: () => [{ startTime: 1234.6 }] });
    observed["layout-shift"]({
      getEntries: () => [
        { value: 0.02, startTime: 200, hadRecentInput: false },
        { value: 0.5, startTime: 300, hadRecentInput: true },
        { value: 0.03, startTime: 500, hadRecentInput: false },
      ],
    });
    observed.event({
      getEntries: () => [
        { interactionId: 0, duration: 400 },
        { interactionId: 10, duration: 185.4 },
      ],
    });

    doc.visibilityState = "hidden";
    listeners["doc:visibilitychange"]();
    listeners["win:pagehide"]();

    const byName = Object.fromEntries(events.map(([, name, payload]) => [name, payload]));
    const noopVitals = initWebVitals({
      Observer: null,
      doc: null,
      win: null,
      report: () => {},
    });
    record(
      "the Core Web Vitals collector tracks LCP, CLS, and INP and reports once on hide",
      rateVital("LCP", 2500) === "good" &&
        rateVital("LCP", 3000) === "needs-improvement" &&
        rateVital("LCP", 4500) === "poor" &&
        Math.abs(cls.value() - 0.08) < 1e-9 &&
        inp.value() === 120 &&
        events.length === 3 &&
        byName.LCP.value === 1235 &&
        byName.LCP.metric_rating === "good" &&
        byName.CLS.value === 50 &&
        byName.CLS.metric_value === 0.05 &&
        byName.CLS.metric_rating === "good" &&
        byName.INP.value === 185 &&
        byName.INP.metric_rating === "good" &&
        vitals.getSnapshot().INP === 185.4 &&
        disconnected.length === 3 &&
        noopVitals.getSnapshot().LCP === null &&
        noopVitals.getSnapshot().CLS === null &&
        noopVitals.getSnapshot().INP === null,
      JSON.stringify({ events, cls: cls.value(), inp: inp.value() })
    );
    const indexNowDir = path.join(root, "indexnow");
    fs.mkdirSync(indexNowDir, { recursive: true });
    const liveXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url><loc>https://agy-powerline.com/</loc><lastmod>2026-12-01T00:00:00Z</lastmod><image:image><image:loc>https://agy-powerline.com/og/home.jpg</image:loc></image:image></url>
  <url><loc>https://agy-powerline.com/changelog/</loc><lastmod>2026-12-01T00:00:00Z</lastmod></url>
  <url><loc>https://agy-powerline.com/old/</loc><lastmod>2026-11-01T00:00:00Z</lastmod></url>
</urlset>`;
    const builtXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url><loc>https://agy-powerline.com/</loc><lastmod>2026-12-01T00:00:00Z</lastmod><image:image><image:loc>https://agy-powerline.com/og/home-v2.jpg</image:loc></image:image></url>
  <url><loc>https://agy-powerline.com/changelog/</loc><lastmod>2026-12-06T00:00:00Z</lastmod></url>
  <url><loc>https://agy-powerline.com/terms/</loc><lastmod>2026-12-06T00:00:00Z</lastmod></url>
</urlset>`;
    fs.writeFileSync(path.join(indexNowDir, "sitemap.xml"), builtXml);
    fs.writeFileSync(path.join(indexNowDir, "llms.txt"), "unchanged llms\n");
    fs.writeFileSync(path.join(indexNowDir, "llms-full.txt"), "new full docs\n");

    const parsedEntries = parseSitemapEntries(liveXml);
    const diffed = diffSitemapUrls(liveXml, builtXml);
    const collectedDiff = collectIndexNowUrls({
      builtDir: indexNowDir,
      siteUrl: "https://agy-powerline.com/",
      liveSitemapXml: liveXml,
      liveExtras: { "llms.txt": "unchanged llms\n", "llms-full.txt": "old full docs\n" },
    });
    const collectedMissingExtra = collectIndexNowUrls({
      builtDir: indexNowDir,
      siteUrl: "https://agy-powerline.com",
      liveSitemapXml: liveXml,
      liveExtras: { "llms.txt": null, "llms-full.txt": "new full docs\n" },
    });
    const collectedFallback = collectIndexNowUrls({
      builtDir: indexNowDir,
      siteUrl: "https://agy-powerline.com",
      liveSitemapXml: null,
    });
    record(
      "indexnow-urls emits only changed, added, removed URLs and changed llms*.txt files",
      parsedEntries.size === 3 &&
        parsedEntries.get("https://agy-powerline.com/") === "2026-12-01T00:00:00Z" &&
        JSON.stringify(diffed) ===
          JSON.stringify([
            "https://agy-powerline.com/changelog/",
            "https://agy-powerline.com/terms/",
            "https://agy-powerline.com/old/",
          ]) &&
        JSON.stringify(collectedDiff) ===
          JSON.stringify([
            "https://agy-powerline.com/changelog/",
            "https://agy-powerline.com/terms/",
            "https://agy-powerline.com/old/",
            "https://agy-powerline.com/llms-full.txt",
          ]) &&
        JSON.stringify(collectedMissingExtra) ===
          JSON.stringify([
            "https://agy-powerline.com/changelog/",
            "https://agy-powerline.com/terms/",
            "https://agy-powerline.com/old/",
            "https://agy-powerline.com/llms.txt",
          ]) &&
        JSON.stringify(collectedFallback) ===
          JSON.stringify([
            "https://agy-powerline.com/",
            "https://agy-powerline.com/changelog/",
            "https://agy-powerline.com/terms/",
            "https://agy-powerline.com/llms.txt",
            "https://agy-powerline.com/llms-full.txt",
          ]),
      JSON.stringify({ diffed, collectedDiff, collectedMissingExtra, collectedFallback })
    );

    // The contributors page lists everyone in .all-contributorsrc with the
    // changelog lines that credit them. No <img>: avatars would be remote
    // images, which the CSP and externalLoads() refuse.
    const contributorsPage = pages["contributors/index.html"] || "";
    const rc = JSON.parse(fs.readFileSync(path.join(ROOT, ".all-contributorsrc"), "utf8"));
    const unlisted = (rc.contributors || [])
      .map((c) => c.login)
      .filter((login) => !contributorsPage.includes(`href="https://github.com/${login}"`));
    record(
      "the contributors page lists every login in .all-contributorsrc",
      contributorsPage !== "" && unlisted.length === 0,
      contributorsPage ? `missing: ${unlisted.join(", ")}` : "no contributors/index.html"
    );
    const changelogText = fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8");
    const credited = [...changelogText.matchAll(/\(#(\d+), thanks @([A-Za-z0-9-]+)\)/g)];
    const unlinked = credited
      .map((m) => m[1])
      .filter(
        (n) =>
          !contributorsPage.includes(
            `<a href="https://github.com/wassim-azi/agy-powerline/pull/${n}">#${n}</a>`
          )
      );
    record(
      "the contributors page shows each credited changelog line with a link to its pull request",
      credited.length > 0 && unlinked.length === 0,
      `credited: ${credited.length}, unlinked: ${unlinked.join(", ")}`
    );
    record("the contributors page has no images", !/<img\b/i.test(contributorsPage));
    record(
      "the About page links to the contributors page",
      /<a href="\/contributors\/">/.test(pages["about/index.html"] || "")
    );

    // Copy buttons send one anonymous GA4 event naming the kind of button,
    // after the copy succeeds, and only where gtag exists. The copied text
    // never reaches Google Analytics.
    const copyClick = async ({ copy = "", codeBlock = false, gtag = true, source = "" }) => {
      const calls = [];
      let onClick = null;
      const classes = new Set(codeBlock ? ["copy-btn", "pre-copy"] : ["copy-btn"]);
      const btn = {
        classList: { contains: (c) => classes.has(c), add() {}, remove() {} },
        getAttribute: (name) => (name === "data-copy" ? copy || null : null),
        querySelector: () => null,
        parentElement: { querySelector: () => ({ innerText: source }) },
      };
      const window = gtag ? { gtag: (...args) => calls.push(args) } : {};
      runInNewContext(SITE_SCRIPT, {
        window,
        navigator: { clipboard: { writeText: () => Promise.resolve() } },
        setTimeout: () => 0,
        clearTimeout: () => {},
        document: {
          getElementById: () => ({ getAttribute: () => "", textContent: "" }),
          querySelectorAll: () => [],
          querySelector: () => null,
          addEventListener: (type, fn) => {
            if (type === "click" && !onClick) onClick = fn;
          },
        },
      });
      onClick({ target: { closest: () => btn } });
      await new Promise((resolve) => setImmediate(resolve));
      return calls;
    };
    const copyCases = [
      [{ copy: "npx agy-powerline" }, [["event", "copy_command", { command_type: "install" }]]],
      [
        { copy: 'npx agy-powerline import "https://agy-powerline.com/configure/#abc"' },
        [["event", "copy_command", { command_type: "other_command" }]],
      ],
      [
        { codeBlock: true, source: "my secret path" },
        [["event", "copy_command", { command_type: "code_block" }]],
      ],
      [{ copy: "npx agy-powerline", gtag: false }, []],
    ];
    const copyResults = [];
    for (const [input, expected] of copyCases) {
      const calls = await copyClick(input);
      copyResults.push(JSON.stringify(calls) === JSON.stringify(expected));
    }
    record(
      "copy buttons send only the kind of button to Google Analytics, and nothing without gtag",
      copyResults.every(Boolean),
      JSON.stringify(copyResults)
    );
    // Every GA4 event the built site can send is one of these, with constant names.
    const eventNames = new Set(
      Object.values(pages).flatMap((html) =>
        [...html.matchAll(/gtag\(\s*"event",\s*([^,)]+)/g)].map((m) => m[1].trim())
      )
    );
    record(
      "the site sends only its copy events by name (Web Vitals passes its metric names)",
      [...eventNames].every((name) => ['"copy_command"', '"configurator_copy"'].includes(name)) &&
        eventNames.has('"copy_command"') &&
        eventNames.has('"configurator_copy"'),
      [...eventNames].join(", ")
    );

    // Config JSON Schema parity: widget options, customTheme shape, and documented example.
    const configSchema = buildConfigSchema();
    const widgetProps = configSchema.definitions?.widget?.properties || {};
    const requiredWidgetProps = [
      "meter",
      "cmd",
      "interval",
      "timeout",
      "payload",
      "colors",
      "operation",
    ];
    const missingWidgetProps = requiredWidgetProps.filter((k) => !Object.hasOwn(widgetProps, k));
    const missingEditFieldKeys = [];
    for (const id of VALID_WIDGET_IDS) {
      for (const field of editFields({ id }, defaultConfig())) {
        if (!Object.hasOwn(widgetProps, field.key)) {
          missingEditFieldKeys.push(`${id}.${field.key}`);
        }
      }
    }
    const customThemeSchema = configSchema.properties?.customTheme;
    const customThemeKeys = Object.keys(customThemeSchema?.properties || {}).sort();
    const customThemeColorKeys = Object.keys(
      customThemeSchema?.properties?.colors?.properties || {}
    ).sort();
    const expectedCustomThemeKeys = ["base", "colors", "description", "name"];
    const baseEnum = customThemeSchema?.properties?.base?.enum || [];
    const customThemeAllowsArrays = (
      customThemeSchema?.properties?.colors?.properties?.fiveHour?.oneOf || []
    ).some((branch) => branch.type === "array");
    const configDoc = fs.readFileSync(path.join(ROOT, "docs", "configuration.md"), "utf8");
    const customThemeBlock = configDoc.match(/## Custom theme[\s\S]*?```json\s*([\s\S]*?)\s*```/);
    const customThemeExample = customThemeBlock
      ? JSON.parse(customThemeBlock[1]).customTheme
      : null;
    const badExampleKeys = [];
    if (!customThemeExample) {
      badExampleKeys.push("missing example");
    } else {
      for (const k of Object.keys(customThemeExample)) {
        if (!Object.hasOwn(customThemeSchema.properties, k)) {
          badExampleKeys.push(`customTheme.${k}`);
        }
      }
      for (const k of Object.keys(customThemeExample.colors || {})) {
        if (!Object.hasOwn(customThemeSchema.properties.colors.properties, k)) {
          badExampleKeys.push(`customTheme.colors.${k}`);
        }
      }
    }
    record(
      "config schema exposes meter and exec/git options, matches editFields(), and validates customTheme",
      missingWidgetProps.length === 0 &&
        !Object.hasOwn(widgetProps, "meterStyle") &&
        Object.hasOwn(configSchema.properties, "meterStyle") &&
        missingEditFieldKeys.length === 0 &&
        JSON.stringify(customThemeKeys) === JSON.stringify(expectedCustomThemeKeys) &&
        JSON.stringify(customThemeColorKeys) === JSON.stringify([...COLOR_KEYS].sort()) &&
        !baseEnum.includes("custom") &&
        customThemeAllowsArrays &&
        badExampleKeys.length === 0,
      JSON.stringify({
        missingWidgetProps,
        missingEditFieldKeys,
        customThemeKeys,
        hasBaseCustom: baseEnum.includes("custom"),
        customThemeAllowsArrays,
        badExampleKeys,
      })
    );

    // Gemini Helium parity across home-text.js (all 7 locales), index.html.md, and package.json.
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    const homeIndexMd = fs.readFileSync(path.join(out, "index.html.md"), "utf8");
    const heliumMisses = [];
    for (const [lang, entry] of Object.entries(HOME_TEXT)) {
      if (!entry.description.includes("Helium")) {
        heliumMisses.push(`${lang}.description`);
      }
      const modelFaq = entry.faq.filter(([, answer]) => /Hydrogen/.test(answer));
      if (modelFaq.length === 0 || modelFaq.some(([, answer]) => !answer.includes("Helium"))) {
        heliumMisses.push(`${lang}.faq`);
      }
    }
    if (!homeIndexMd.includes("Helium")) {
      heliumMisses.push("index.html.md");
    }
    if (!pkg.description.includes("Helium")) {
      heliumMisses.push("package.json.description");
    }
    record(
      "all 7 home locales, index.html.md, and package.json mention Gemini Helium",
      heliumMisses.length === 0,
      heliumMisses.join(", ")
    );

    // Keep fixture counts in docs/payload.md accurate as fixtures are added.
    const fixtureDir = path.join(ROOT, "tests", "fixtures");
    const fixtureFiles = fs
      .readdirSync(fixtureDir)
      .filter((name) => name.endsWith(".json"))
      .map((name) => JSON.parse(fs.readFileSync(path.join(fixtureDir, name), "utf8")));
    const payloadDoc = fs.readFileSync(path.join(ROOT, "docs", "payload.md"), "utf8");
    const countMismatches = [];
    for (const field of [
      "quota.<bucket>.disabled",
      "conversation_title",
      "session_id",
      "conversation_id",
      "transcript_path",
      "email",
    ]) {
      const actual = fixtureFiles.filter((data) =>
        field === "quota.<bucket>.disabled"
          ? Object.values(data.quota || {}).some((q) => q && Object.hasOwn(q, "disabled"))
          : Object.hasOwn(data, field)
      ).length;
      const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = payloadDoc.match(
        new RegExp(`\\| \`${escaped}\`[^\\n]*?in (\\d+) of (\\d+) payloads`)
      );
      if (!match || Number(match[1]) !== actual || Number(match[2]) !== fixtureFiles.length) {
        countMismatches.push(
          `${field}: expected ${actual} of ${fixtureFiles.length}, got ${match ? `${match[1]} of ${match[2]}` : "missing"}`
        );
      }
    }
    record(
      "docs/payload.md fixture counts match tests/fixtures/",
      countMismatches.length === 0,
      countMismatches.join("; ")
    );

    // PR B: canonical SoftwareApplication @id across all 7 home pages.
    const homeLocales = [
      ["en", "index.html"],
      ["fr", "fr/index.html"],
      ["es", "es/index.html"],
      ["ja", "ja/index.html"],
      ["zh-CN", "zh-cn/index.html"],
      ["ko", "ko/index.html"],
      ["de", "de/index.html"],
    ];
    const badApps = [];
    for (const [lang, file] of homeLocales) {
      const ldMatches = [
        ...pages[file].matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
      ];
      let app = null;
      for (const m of ldMatches) {
        const parsed = JSON.parse(m[1]);
        const nodes = Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
        app = nodes.find((n) => [].concat(n["@type"]).includes("SoftwareApplication")) || app;
      }
      if (
        !app ||
        ![].concat(app["@type"]).includes("SoftwareSourceCode") ||
        app["@id"] !== "https://agy-powerline.com/#app" ||
        !app.codeRepository ||
        app.programmingLanguage !== "JavaScript" ||
        app.runtimePlatform !== "Node.js" ||
        !Array.isArray(app.sameAs) ||
        !app.sameAs.some((u) => u === "https://www.npmjs.com/package/agy-powerline-mcp") ||
        !app.sameAs.some((u) => u === "https://glama.ai/mcp/servers/wassim-azi/agy-powerline")
      ) {
        badApps.push(
          `${lang}: ${JSON.stringify(app && { type: app["@type"], id: app["@id"], sameAs: app.sameAs })}`
        );
      }
    }
    record(
      "all 7 home pages share canonical SoftwareApplication @id with repo and MCP metadata",
      badApps.length === 0,
      badApps.join("; ")
    );

    // PR B: localized index.html.md alternates match each language with no HTML tags left.
    const enMd = fs.readFileSync(path.join(out, "index.html.md"), "utf8");
    const badHomeMds = [];
    if (/<\/?[a-zA-Z][^>]*>/.test(enMd)) {
      badHomeMds.push("en: contains HTML tag");
    }
    for (const [lang, file] of homeLocales.slice(1)) {
      const mdPath = path.join(out, file.replace(/index\.html$/, "index.html.md"));
      if (!fs.existsSync(mdPath)) {
        badHomeMds.push(`${lang}: missing`);
        continue;
      }
      const mdText = fs.readFileSync(mdPath, "utf8");
      const heroPlain = stripTags(HOME_TEXT[lang].heroTitle).trim();
      if (!mdText.trim()) badHomeMds.push(`${lang}: empty`);
      if (mdText === enMd) badHomeMds.push(`${lang}: identical to English`);
      if (!mdText.includes(heroPlain)) badHomeMds.push(`${lang}: missing hero title`);
      if (/<\/?[a-zA-Z][^>]*>/.test(mdText)) badHomeMds.push(`${lang}: contains HTML tag`);
    }
    record(
      "all 6 localized home index.html.md files are translated and contain no HTML tags",
      badHomeMds.length === 0,
      badHomeMds.join("; ")
    );

    // Strip <script> elements without an HTML-filtering regex for accessibility scanning.
    const stripScriptElements = (source) => {
      const lower = source.toLowerCase();
      let outHtml = "";
      let pos = 0;
      while (pos < source.length) {
        const start = lower.indexOf("<script", pos);
        if (start === -1) {
          outHtml += source.slice(pos);
          break;
        }
        outHtml += source.slice(pos, start);
        const closeStart = lower.indexOf("</script", start);
        if (closeStart === -1) break;
        const closeEnd = lower.indexOf(">", closeStart);
        if (closeEnd === -1) break;
        pos = closeEnd + 1;
      }
      return outHtml;
    };

    // PR B: Agentic Browsing / accessibility invariants across every built HTML page.
    const badTerms = [];
    const badFocusable = [];
    const hiddenFocusable = [];
    const unnamedButtons = [];
    const voidTags = new Set([
      "area",
      "base",
      "br",
      "col",
      "embed",
      "hr",
      "img",
      "input",
      "link",
      "meta",
      "param",
      "source",
      "track",
      "wbr",
    ]);
    for (const file of files) {
      const html = stripScriptElements(pages[file]);
      for (const m of html.matchAll(/<div\b[^>]*\bclass="term"[^>]*\btabindex="0"[^>]*>/gi)) {
        const tag = m[0];
        if (!/\brole="region"/.test(tag) || !/\baria-label="[^"]+"/.test(tag)) {
          badTerms.push(`${file}: ${tag}`);
        }
      }
      for (const m of html.matchAll(/<([a-z0-9-]+)\b([^>]*\btabindex="0"[^>]*)>/gi)) {
        const [, tagName, attrs] = m;
        const hasImplicitRole = ["a", "button", "input", "select", "textarea", "summary"].includes(
          tagName.toLowerCase()
        );
        const hasRole = /\brole="[^"]+"/.test(attrs);
        const hasName =
          /\baria-label="[^"]+"/.test(attrs) || /\baria-labelledby="[^"]+"/.test(attrs);
        if ((!hasImplicitRole && !hasRole) || (!hasName && !hasImplicitRole)) {
          badFocusable.push(`${file}: <${tagName}${attrs}>`);
        }
      }
      // Track aria-hidden="true" nesting across tags.
      const stack = [];
      let hiddenDepth = 0;
      for (const m of html.matchAll(/<(\/?)([a-zA-Z0-9-]+)\b([^>]*?)(\/?)>/g)) {
        const [, closing, rawName, attrs, selfClose] = m;
        const name = rawName.toLowerCase();
        if (closing) {
          for (let i = stack.length - 1; i >= 0; i--) {
            if (stack[i].name === name) {
              while (stack.length > i) {
                if (stack.pop().hidden) hiddenDepth--;
              }
              break;
            }
          }
          continue;
        }
        const isHidden = /\baria-hidden="true"/i.test(attrs);
        if (hiddenDepth > 0 || isHidden) {
          const isFocusable =
            /\btabindex="0"/i.test(attrs) ||
            name === "button" ||
            name === "input" ||
            name === "select" ||
            (name === "a" && /\bhref=/i.test(attrs));
          if (isFocusable) {
            hiddenFocusable.push(`${file}: <${name}${attrs}>`);
          }
        }
        if (!selfClose && !voidTags.has(name)) {
          stack.push({ name, hidden: isHidden });
          if (isHidden) hiddenDepth++;
        }
      }
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
        const [, attrs, inner] = m;
        const text = stripTags(inner).trim();
        const hasLabel = /\baria-label="[^"]+"/.test(attrs);
        if (!text && !hasLabel) {
          unnamedButtons.push(`${file}: <button${attrs}>`);
        }
      }
    }
    record(
      "every focusable .term has role=region and aria-label",
      badTerms.length === 0,
      badTerms.slice(0, 5).join("; ")
    );
    record(
      "every element with tabindex=0 has a role and accessible name",
      badFocusable.length === 0,
      badFocusable.slice(0, 5).join("; ")
    );
    record(
      "no focusable element sits inside aria-hidden=true",
      hiddenFocusable.length === 0,
      hiddenFocusable.slice(0, 5).join("; ")
    );
    record(
      "every button has visible text or an aria-label",
      unnamedButtons.length === 0,
      unnamedButtons.slice(0, 5).join("; ")
    );

    // PR C: GA is disabled outside agy-powerline.com, before the first gtag() call.
    const gaBody = [...pages["index.html"].matchAll(/<script>([\s\S]*?)<\/script>/gi)]
      .map((m) => m[1])
      .find((body) => body.includes('gtag("consent"'));
    const runGaHost = (hostname) => {
      const seen = [];
      const win = {
        location: {
          hostname,
          origin: `https://${hostname}`,
          pathname: "/",
          search: "",
        },
        dataLayer: {
          push(args) {
            const disableKey = Object.keys(win).find((k) => k.startsWith("ga-disable-"));
            seen.push({
              disableKey,
              value: disableKey ? win[disableKey] : undefined,
              cmd: args[0],
            });
          },
        },
      };
      win.window = win;
      runInNewContext(gaBody || "", win);
      return { win, seen };
    };
    const prodGa = runGaHost("agy-powerline.com");
    const localGa = runGaHost("127.0.0.1");
    record(
      "GA disable switch is false on agy-powerline.com, true on 127.0.0.1, and set before gtag()",
      Boolean(gaBody) &&
        prodGa.seen.length > 0 &&
        prodGa.seen[0].disableKey &&
        prodGa.seen[0].value === false &&
        localGa.seen.length > 0 &&
        localGa.seen[0].disableKey === prodGa.seen[0].disableKey &&
        localGa.seen[0].value === true,
      JSON.stringify({ prod: prodGa.seen[0], local: localGa.seen[0] })
    );

    // PR C: local preview server (scripts/site/serve.js) tests using http.request so .. stays raw.
    const rawReq = (port, reqPath, method = "GET") =>
      new Promise((resolve, reject) => {
        const req = http.request({ host: "127.0.0.1", port, path: reqPath, method }, (res) => {
          const chunks = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks).toString("utf8"),
            })
          );
        });
        req.on("error", reject);
        req.end();
      });

    const server = createSiteServer(out);
    const serverFailures = [];
    const outsideSymlink = path.join(out, "__outside_secret.txt");
    const rootLink = path.join(root, "site-link");
    let linkServer = null;
    try {
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      const { port } = server.address();
      const notFoundHtml = fs.readFileSync(path.join(out, "404.html"), "utf8");

      const homeRes = await rawReq(port, "/");
      if (
        homeRes.status !== 200 ||
        homeRes.headers["content-type"] !== "text/html; charset=utf-8"
      ) {
        serverFailures.push(`GET /: ${homeRes.status} ${homeRes.headers["content-type"]}`);
      }
      if (homeRes.headers["cache-control"] !== "no-store") {
        serverFailures.push(`GET / cache-control: ${homeRes.headers["cache-control"]}`);
      }

      const headRes = await rawReq(port, "/", "HEAD");
      if (headRes.status !== 200 || headRes.body !== "") {
        serverFailures.push(`HEAD /: ${headRes.status} bodyLen=${headRes.body.length}`);
      }

      const postRes = await rawReq(port, "/", "POST");
      if (postRes.status !== 405 || !String(postRes.headers.allow || "").includes("GET")) {
        serverFailures.push(`POST /: ${postRes.status} allow=${postRes.headers.allow}`);
      }

      const themesRedir = await rawReq(port, "/themes");
      if (themesRedir.status !== 301 || themesRedir.headers.location !== "/themes/") {
        serverFailures.push(
          `GET /themes: ${themesRedir.status} loc=${themesRedir.headers.location}`
        );
      }

      for (const tricky of ["//example.com", "//example.com/%2e%2e"]) {
        const res = await rawReq(port, tricky);
        const loc = String(res.headers.location || "");
        if (loc.startsWith("//")) {
          serverFailures.push(`GET ${tricky}: Location=${loc}`);
        }
      }

      const jaMd = await rawReq(port, "/ja/index.html.md");
      if (jaMd.status !== 200 || jaMd.headers["content-type"] !== "text/markdown; charset=utf-8") {
        serverFailures.push(
          `GET /ja/index.html.md: ${jaMd.status} ${jaMd.headers["content-type"]}`
        );
      }

      const schemaRes = await rawReq(port, "/schema/v1.json");
      if (
        schemaRes.status !== 200 ||
        schemaRes.headers["content-type"] !== "application/json; charset=utf-8"
      ) {
        serverFailures.push(
          `GET /schema/v1.json: ${schemaRes.status} ${schemaRes.headers["content-type"]}`
        );
      }

      const missingRes = await rawReq(port, "/nonexistent-page");
      if (missingRes.status !== 404 || missingRes.body !== notFoundHtml) {
        serverFailures.push(`GET /nonexistent-page: ${missingRes.status}`);
      }

      for (const badPath of ["/../package.json", "/%2e%2e%2fpackage.json", "/..%5cpackage.json"]) {
        const res = await rawReq(port, badPath);
        if (res.status !== 403 && res.status !== 404) {
          serverFailures.push(`GET ${badPath}: ${res.status}`);
        }
      }

      for (const malformed of ["/%zz", "/%00"]) {
        const res = await rawReq(port, malformed);
        if (res.status !== 400) {
          serverFailures.push(`GET ${malformed}: ${res.status}`);
        }
      }
      const afterBad = await rawReq(port, "/");
      if (afterBad.status !== 200) {
        serverFailures.push(`GET / after malformed: ${afterBad.status}`);
      }

      let canSymlink = false;
      try {
        fs.symlinkSync(path.join(ROOT, "package.json"), outsideSymlink);
        canSymlink = true;
      } catch {
        // Symlinks may be disallowed on unprivileged Windows hosts.
      }
      if (canSymlink) {
        const symRes = await rawReq(port, "/__outside_secret.txt");
        if (symRes.status !== 403 && symRes.status !== 404) {
          serverFailures.push(`external symlink: ${symRes.status}`);
        }
        fs.rmSync(outsideSymlink, { force: true });

        fs.symlinkSync(out, rootLink);
        linkServer = createSiteServer(rootLink);
        await new Promise((resolve) => linkServer.listen(0, "127.0.0.1", resolve));
        const linkRes = await rawReq(linkServer.address().port, "/");
        if (linkRes.status !== 200) {
          serverFailures.push(`symlinked rootDir: ${linkRes.status}`);
        }
      }
    } finally {
      if (linkServer) {
        await new Promise((resolve) => linkServer.close(resolve));
      }
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(outsideSymlink, { force: true });
      fs.rmSync(rootLink, { force: true });
    }
    record(
      "createSiteServer serves clean URLs, MIME types, 404s, blocks traversal/symlinks, and handles malformed paths",
      serverFailures.length === 0,
      serverFailures.join("; ")
    );

    // PR D: alternates on /troubleshooting/ and its translations, localGuideNext() invariants,
    // and FAQPage structured data presence/absence on translated guides.
    const expectedAlternates = ["en", "ja", "zh-CN", "ko", "x-default"];
    const troubleshootingFiles = [
      "troubleshooting/index.html",
      "ja/troubleshooting/index.html",
      "zh-cn/troubleshooting/index.html",
      "ko/troubleshooting/index.html",
    ];
    const missingTroubleshootingAlts = troubleshootingFiles.filter((file) => {
      const html = pages[file] || "";
      const langs = [
        ...html.matchAll(/<link\b[^>]*rel="alternate"[^>]*hreflang="([^"]+)"[^>]*>/gi),
      ].map((m) => m[1]);
      return !expectedAlternates.every((code) => langs.includes(code));
    });
    record(
      "/troubleshooting/ and its three translations each list en, ja, zh-CN, ko and x-default as alternates",
      missingTroubleshootingAlts.length === 0,
      missingTroubleshootingAlts.join(", ")
    );

    const badLocalNext = LOCAL_GUIDES.filter((guide) => {
      const next = localGuideNext(guide);
      const hrefs = next.map(([href]) => href);
      return (
        next.length !== 3 ||
        new Set(hrefs).size !== 3 ||
        hrefs.includes(`/${guide.path}`) ||
        next.some(([, title, text]) => !title || !text)
      );
    }).map((guide) => guide.path);
    record(
      "localGuideNext() gives three distinct links with title and text, never pointing to the page itself",
      badLocalNext.length === 0,
      badLocalNext.join(", ")
    );

    const hasFaqType = (file) =>
      jsonLd(pages[file] || "").some((doc) => doc["@type"] === "FAQPage");
    const badFaqPages = [
      ...[
        "ja/troubleshooting/index.html",
        "zh-cn/troubleshooting/index.html",
        "ko/troubleshooting/index.html",
      ].filter(hasFaqType),
      ...[
        "ja/guides/add-statusline-to-antigravity-cli/index.html",
        "zh-cn/guides/add-statusline-to-antigravity-cli/index.html",
        "ko/guides/add-statusline-to-antigravity-cli/index.html",
      ].filter((file) => !hasFaqType(file)),
    ];
    record(
      "translated troubleshooting pages omit FAQPage data and translated add-statusline pages include it",
      badFaqPages.length === 0,
      badFaqPages.join(", ")
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

module.exports = { run };
