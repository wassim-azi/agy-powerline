// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Builds the site's home page (/, /fr/, /es/, /ja/, /zh-cn/, /ko/ and /de/) and the theme gallery (/themes/):
// every bar on them is rendered by the real statusline code. The home page
// shows the bar in an agy window with a few themes and the three layouts to
// switch between; the gallery shows every theme on dark and light terminals,
// with a color-blindness simulation. The whole site (scripts/site/build.js)
// uses both; on its own this writes the gallery for a quick look.
// Usage: npm run gallery [-- <out.html>]   (default: ./gallery.html)
const fs = require("fs");
const path = require("path");

const repo = path.join(__dirname, "..", "..");

const { renderStatusline, sampleData, defaultConfig } = require(path.join(repo, "src/lib/shared"));
const { THEMES, THEME_ORDER } = require(path.join(repo, "src/lib/themes"));
const { WIDGET_CATALOG } = require(path.join(repo, "src/lib/catalog"));
const { version } = require(path.join(repo, "package.json"));
const { ansiToHtml } = require("../site/ansi");
const { styleClasses } = require("../site/style-classes");
const { decodePng, resizePng, encodePng } = require("../site/png");
const {
  injectSiteChrome,
  finishPage,
  commandBox,
  icon,
  REPO_URL,
  NPM_URL,
  SITE_URL,
  X_URL,
  LINKEDIN_URL,
  AUTHOR_URL,
  absoluteUrl,
  cardPath,
  SITE_LANGUAGES,
} = require("../site/layout");
const { breadcrumbData, faqPageData } = require("../site/doc-page");
const { stripTags } = require("../site/markdown");
const { HOME_TEXT } = require("../site/home-text");
const { encodeConfig } = require("../configurator/page");

const FAKE_DIR = "/home/you/projects/agy-powerline";
const TERM = { dark: [29, 31, 39], light: [251, 251, 248] };
// Screenshots from assets/screenshots/, served under descriptive names.
const SCREENSHOTS = ["windows", "pills-dark", "lines-light", "classic-dark", "usage"];
const screenshotUrl = (name, width) => `/img/agy-statusline-${name}${width ? `-${width}` : ""}.png`;
// Smaller copies of each screenshot for srcset, so a browser fetches one near
// the size it shows. A copy is kept only when it is also lighter than the
// original: shrunk text can compress worse than the sharp original.
const SHOT_WIDTHS = [640, 1000, 1600];
const shotCopies = new Map();

// [{ url, width, png }] from the smallest copy to the original; png is the
// copy's bytes (null for the original).
function screenshotCopies(name) {
  if (!shotCopies.has(name)) {
    const original = fs.readFileSync(path.join(repo, "assets", "screenshots", `${name}.png`));
    const image = decodePng(original);
    const copies = SHOT_WIDTHS.filter((width) => width < image.width)
      .map((width) => ({
        url: screenshotUrl(name, width),
        width,
        png: encodePng(resizePng(image, width)),
      }))
      .filter((copy) => copy.png.length < original.length);
    copies.push({ url: screenshotUrl(name), width: image.width, png: null });
    shotCopies.set(name, copies);
  }
  return shotCopies.get(name);
}

// src, srcset and sizes for a screenshot shown at most maxWidth CSS pixels
// wide; src is the copy closest above that width, for browsers without srcset.
function screenshotAttrs(name, maxWidth) {
  const copies = screenshotCopies(name);
  const src = copies.find((copy) => copy.width >= maxWidth) || copies[copies.length - 1];
  const srcset = copies.map((copy) => `${copy.url} ${copy.width}w`).join(", ");
  return `src="${src.url}" srcset="${srcset}" sizes="(max-width: ${maxWidth}px) 100vw, ${maxWidth}px"`;
}
// The themes the home page's demo switches between.
const DEMO_THEMES = [
  "dark-aurora",
  "dark-nord",
  "dark-rose-pine",
  "light-paper",
  "light-tokyo-night",
  "colorblind-dark",
];
const LAYOUTS = ["pills", "lines", "classic"];

// The page's bars: a blank line between rows, and gaps that stretch to the box.
const PREVIEW = { config: { rowGap: true }, render: { color: "truecolor", flexGaps: true } };

// 80 columns, the width of a default terminal window.
function payload(width = 80) {
  const data = sampleData();
  data.cwd = FAKE_DIR;
  data.workspace = { current_dir: FAKE_DIR, project_dir: FAKE_DIR };
  data.terminal_width = width;
  return data;
}

function withFiveHour(fraction) {
  const data = payload();
  data.quota = {
    ...data.quota,
    "gemini-5h": { ...data.quota["gemini-5h"], remaining_fraction: fraction },
  };
  return data;
}

// styles: the page's style-classes.js stylesheet, which takes the bar's colors.
function renderBar(data, config, styles) {
  return ansiToHtml(
    renderStatusline(data, { ...defaultConfig(), ...PREVIEW.config, ...config }, PREVIEW.render),
    { styles }
  );
}

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const attr = (s) => esc(s).replace(/"/g, "&quot;");

// --- Contrast numbers shown on each card -----------------------------------
const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const KEYS = [
  "model",
  "fiveHour",
  "weekly",
  "thirdParty",
  "context",
  "git",
  "gitDirty",
  "meta",
  "caution",
  "warn",
];

const hexOf = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const targetOf = (id) => (THEMES[id].kind === "light" || id.endsWith("-light") ? "light" : "dark");
const swatch = (id, styles) =>
  `<span class="swatch" aria-hidden="true">${["model", "git", "weekly"]
    .map((k) => `<i class="${styles.cls(`background:${hexOf(THEMES[id].colors[k])}`)}"></i>`)
    .join("")}</span>`;

// Width and height from a PNG's header, so images reserve their space.
function pngSize(file) {
  const buf = fs.readFileSync(file);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const galleryThemes = () => THEME_ORDER.filter((id) => id !== "custom");
const counts = () => ({
  themes: galleryThemes().length,
  widgets: WIDGET_CATALOG.filter((w) => w.id !== "separator" && w.id !== "lineBreak").length,
  // The plugin's skills: every skills/<name>/ folder that has a SKILL.md.
  skills: fs
    .readdirSync(path.join(repo, "skills"), { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(repo, "skills", d.name, "SKILL.md")))
    .length,
});

function buildThemes(styles) {
  return galleryThemes().map((id) => {
    const t = THEMES[id];
    const target = targetOf(id);
    const status = [0.8, 0.22, 0.06]
      .map((f) =>
        renderBar(
          withFiveHour(f),
          { theme: id, layout: "pills", widgets: [{ id: "fiveHourBar" }] },
          styles
        )
      )
      .join("");
    return {
      id,
      name: t.name,
      kind: t.kind,
      description: t.description,
      target,
      pills: renderBar(payload(), { theme: id, layout: "pills" }, styles),
      lines: renderBar(payload(), { theme: id, layout: "lines" }, styles),
      classic: renderBar(payload(), { theme: id, layout: "classic" }, styles),
      status,
      configHash: encodeConfig({ ...defaultConfig(), theme: id }),
      states: ["fiveHour", "caution", "warn"].map((k) => hexOf(t.colors[k])),
      pillContrast: Math.min(...KEYS.map((k) => contrast(t.colors.text, t.colors[k]))),
      termContrast: Math.min(...KEYS.map((k) => contrast(t.colors[k], TERM[target]))),
    };
  });
}

const GALLERY_TEXT = {
  pillText: "Pill text",
  onTerminal: "On terminal",
  states: "OK · caution · danger",
  termDark: "dark terminal",
  termLight: "light terminal",
  quotaRow: "5h quota at 80% · 22% · 6% left",
  useTheme: "Use this theme →",
  copy: "Copy",
  termPreview: "terminal preview",
};

// onPage: the card on the theme's own page, whose name links to itself.
function card(t, styles, { onPage = false } = {}) {
  const text = GALLERY_TEXT;
  const href = onPage ? `#${t.id}` : `/${themePagePath(t.id)}`;
  return `
<article class="theme" data-kind="${t.kind}" data-target="${t.target}" id="${t.id}">
  <header class="theme-head">
    <div class="theme-name">
      <h2><a class="theme-anchor" href="${href}">${esc(t.name)}</a></h2>
      <code class="theme-id">${t.id}</code>
    </div>
    <p class="theme-desc">${esc(t.description)}</p>
    <dl class="metrics">
      <div><dt>${text.pillText}</dt><dd>${t.pillContrast.toFixed(1)}:1</dd></div>
      <div><dt>${text.onTerminal}</dt><dd>${t.termContrast.toFixed(1)}:1</dd></div>
      <div class="states"><dt>${text.states}</dt><dd>${t.states
        .map((c) => `<span class="dot ${styles.cls(`background:${c}`)}" title="${c}"></span>`)
        .join("")}</dd></div>
    </dl>
  </header>
  <div class="term-frame" data-bg="${t.target}">
    <div class="term-titlebar">
      <div class="term-dots" aria-hidden="true">
        <span class="term-dot"></span>
        <span class="term-dot"></span>
        <span class="term-dot"></span>
      </div>
      <span class="term-title">${t.id} · <span class="term-bg-label">${t.target === "light" ? text.termLight : text.termDark}</span></span>
    </div>
    <div class="term" data-bg="${t.target}" tabindex="0" role="region" aria-label="${esc(t.name)} ${text.termPreview}">
      <div class="term-label">pills</div>
      <div class="screen">${t.pills}</div>
      <div class="term-label">lines</div>
      <div class="screen">${t.lines}</div>
      <div class="term-label">classic</div>
      <div class="screen">${t.classic}</div>
      <div class="term-label">${text.quotaRow}</div>
      <div class="screen">${t.status}</div>
    </div>
  </div>
  <footer class="theme-actions">
    ${commandBox(`npx agy-powerline theme ${t.id}`, { label: `Copy the command for ${t.name}` })}
    <a class="btn btn-secondary btn-sm" href="/configure/#${t.configHash}">${text.useTheme}</a>
  </footer>
</article>`;
}

// The site's structured data: the site (for the site name in search
// results), its author and the app. No rating: Google wants real reviews for
// software rich results, and invented ones break its rules.
// The date CHANGELOG.md gives this version, or "" before it is released.
function releaseDate() {
  const changelog = fs.readFileSync(path.join(repo, "CHANGELOG.md"), "utf8");
  const heading = changelog.split("\n").find((line) => line.startsWith(`## [${version}] - `));
  const match = heading && heading.match(/ - (\d{4}-\d{2}-\d{2})$/);
  return match ? match[1] : "";
}

function homeStructuredData(
  description,
  { lang = "en", pagePath = "", faq = [], features = [], steps = [], stepsTitle = "" } = {}
) {
  const pageUrl = absoluteUrl(pagePath);
  const released = releaseDate();
  const graph = [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}#website`,
      name: "agy-powerline",
      alternateName: ["agy powerline", "agy statusline", "agy-powerline.com"],
      url: SITE_URL,
      inLanguage: SITE_LANGUAGES.map((l) => l.lang),
      publisher: { "@id": `${SITE_URL}#author` },
    },
    {
      "@type": "Person",
      "@id": `${SITE_URL}#author`,
      name: "Wassim AZI",
      url: AUTHOR_URL,
      sameAs: [AUTHOR_URL, X_URL, LINKEDIN_URL],
    },
    {
      "@type": ["SoftwareApplication", "SoftwareSourceCode"],
      "@id": `${SITE_URL}#app`,
      name: "agy-powerline",
      alternateName: ["agy statusline", "Antigravity CLI statusline", "agy powerline"],
      description,
      url: pageUrl,
      mainEntityOfPage: pageUrl,
      inLanguage: lang,
      image: absoluteUrl(cardPath(pagePath)),
      screenshot: SCREENSHOTS.map((name) => absoluteUrl(screenshotUrl(name))),
      applicationCategory: "DeveloperApplication",
      applicationSubCategory: "Terminal statusline",
      operatingSystem: "Windows, macOS, Linux, WSL",
      softwareVersion: version,
      ...(released ? { dateModified: released } : {}),
      releaseNotes: `${SITE_URL}changelog/`,
      softwareHelp: { "@type": "CreativeWork", url: `${SITE_URL}docs/` },
      ...(features.length ? { featureList: features } : {}),
      keywords:
        "agy, agy statusline, Antigravity CLI, Google Antigravity CLI, status line, powerline, quota pace, token usage, terminal dashboard",
      softwareRequirements: "Node.js 20+, Google Antigravity CLI (agy)",
      codeRepository: REPO_URL,
      programmingLanguage: "JavaScript",
      runtimePlatform: "Node.js",
      downloadUrl: NPM_URL,
      installUrl: `${SITE_URL}install/`,
      license: "https://opensource.org/licenses/MIT",
      isAccessibleForFree: true,
      author: { "@id": `${SITE_URL}#author` },
      sameAs: [
        REPO_URL,
        NPM_URL,
        "https://www.npmjs.com/package/agy-powerline-mcp",
        "https://glama.ai/mcp/servers/wassim-azi/agy-powerline",
      ],
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
  ];
  if (steps.length) {
    graph.push({
      "@type": "HowTo",
      "@id": `${pageUrl}#howto`,
      name: stepsTitle || "Install agy-powerline for Google Antigravity CLI",
      description,
      inLanguage: lang,
      totalTime: "PT1M",
      tool: [
        { "@type": "HowToTool", name: "Node.js 20+" },
        { "@type": "HowToTool", name: "Google Antigravity CLI (agy)" },
      ],
      step: steps.map(([name, body, command], i) => ({
        "@type": "HowToStep",
        position: i + 1,
        name: stripTags(name),
        text: `${stripTags(body)} (${command})`,
        url: `${pageUrl}#install`,
      })),
    });
  }
  if (faq.length) {
    graph.push(faqPageData(faq, { url: pageUrl, lang, id: `${pageUrl}#faq`, context: false }));
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

// --- Home page ----------------------------------------------------------------

function demoHtml(text, language, styles) {
  const n = counts();
  const [first] = DEMO_THEMES;
  // Every theme × layout pair waits in a <template>, outside the page's DOM
  // until a button asks for it.
  const variants = DEMO_THEMES.flatMap((id) =>
    LAYOUTS.map(
      (layout) =>
        `<template data-variant="${id}:${layout}" data-bg="${targetOf(id)}">${renderBar(payload(), { theme: id, layout, language }, styles)}</template>`
    )
  ).join("\n        ");
  const chips = DEMO_THEMES.map(
    (id) =>
      `<button type="button" class="chip" data-demo-theme="${id}" aria-pressed="${id === first}">${swatch(id, styles)}${esc(THEMES[id].name)}</button>`
  ).join("\n            ");
  const tabs = LAYOUTS.map(
    (layout) =>
      `<button type="button" class="tab" data-demo-layout="${layout}" aria-pressed="${layout === "pills"}">${layout[0].toUpperCase()}${layout.slice(1)}</button>`
  ).join("");
  return `<figure class="term-frame agy-window" id="demo" data-bg="dark">
          <figcaption class="sr-only">${text.heroBarCaption}</figcaption>
          <div class="term-titlebar">
            <div class="term-dots" aria-hidden="true">
              <span class="term-dot"></span>
              <span class="term-dot"></span>
              <span class="term-dot"></span>
            </div>
            <span class="term-title">agy · <span class="demo-label">${first} · pills</span></span>
          </div>
          <div class="term agy-body" data-bg="dark" aria-hidden="true">
            <p class="agy-msg"><span class="agy-ok">✓</span> Updated 3 files. All 128 tests pass.</p>
            <div class="agy-input"><span class="agy-prompt">&gt;</span> ${text.askAgy}<span class="caret"></span></div>
            <div class="screen" id="demoBar">${renderBar(payload(), { theme: first, layout: "pills", language }, styles)}</div>
          </div>
        </figure>
        <div class="demo-controls">
          <div class="chips" role="group" aria-label="${text.demoThemes}">
            ${chips}
            <a class="chip chip-more" href="/themes/">${text.allThemes(n.themes)}</a>
          </div>
          <div class="tabs" role="group" aria-label="${text.demoLayouts}">${tabs}</div>
        </div>
        ${variants}`;
}

function anatomyHtml(text, language, styles) {
  const colors = THEMES["dark-aurora"].colors;
  const items = text.anatomy
    .map(
      ([key, title, body], i) =>
        `<li class="legend-item"><span class="legend-num ${styles.cls(`--c:${key === "pace" ? "#ffffff" : hexOf(colors[key])}`)}">${i + 1}</span><div><h3>${title}</h3><p>${body}</p></div></li>`
    )
    .join("\n            ");
  return `<figure class="term-frame anatomy-bar" data-bg="dark">
            <figcaption class="sr-only">${text.anatomyLead}</figcaption>
            <div class="term-titlebar">
              <div class="term-dots" aria-hidden="true">
                <span class="term-dot"></span>
                <span class="term-dot"></span>
                <span class="term-dot"></span>
              </div>
              <span class="term-title">dark-aurora · default preset</span>
            </div>
            <div class="term" data-bg="dark"><div class="screen">${renderBar(payload(), { language }, styles)}</div></div>
          </figure>
          <ol class="legend">
            ${items}
          </ol>`;
}

function stepsHtml(text) {
  return text.steps
    .map(
      ([title, body, command], i) =>
        `<li class="tile step"><span class="step-num" aria-hidden="true">${i + 1}</span><h3>${title}</h3><p>${body}</p>${commandBox(command, { label: `${text.copyCommand} ${command}`, copy: text.copy })}</li>`
    )
    .join("\n            ");
}

// Each icon repeats its tile's heading, so it's decoration: a CSS background,
// which screen readers skip, rather than an image with an empty alt. The 56 px
// copy is for 1x screens, the full one for 2x.
const iconStyle = (art) =>
  `background-image:url("/img/icon-${art}-56.webp");background-image:image-set(url("/img/icon-${art}-56.webp") 1x,url("/img/icon-${art}.webp") 2x)`;

function featuresHtml(text, styles) {
  return text
    .features(counts())
    .map(
      ([art, title, body, href]) =>
        `<li><a class="tile feature" href="${href}"><span class="tile-icon ${styles.cls(iconStyle(art))}"></span><h3>${title}</h3><p>${body}</p></a></li>`
    )
    .join("\n            ");
}

function shotsHtml(text) {
  const tabs = SCREENSHOTS.map(
    (name, i) =>
      `<button type="button" class="tab" role="tab" id="tab-${name}" aria-controls="shot-${name}" aria-selected="${i === 0}"${i === 0 ? "" : ' tabindex="-1"'}>${text.shots[name][0]}</button>`
  ).join("");
  // A hidden tab's image waits in data-src and data-srcset until the tab is first
  // shown (the tab script copies them over): loading="lazy" would do the same but
  // makes Chrome warn about lazy images in hidden tabs.
  const panels = SCREENSHOTS.map((name, i) => {
    const { width, height } = pngSize(path.join(repo, "assets", "screenshots", `${name}.png`));
    const attrs = screenshotAttrs(name, 1000);
    return `<figure class="shot" role="tabpanel" id="shot-${name}" aria-labelledby="tab-${name}"${i === 0 ? "" : " hidden"}>
              <img ${i === 0 ? attrs : attrs.replace(/\b(src|srcset)="/g, 'data-$1="')} alt="${attr(text.shots[name][1])}" width="${width}" height="${height}" decoding="async" />
            </figure>`;
  }).join("\n            ");
  // The editor recording plays only when asked: preload="none" keeps its
  // 2 MB off the page until then, and the poster (its last frame) waits in
  // data-poster like the hidden screenshots.
  const poster = path.join(repo, "assets", "site", "demo", "editor-poster.png");
  const { width, height } = pngSize(poster);
  const [editorTab, editorLabel] = text.shots.editor;
  const editor = {
    tab: `<button type="button" class="tab" role="tab" id="tab-editor" aria-controls="shot-editor" aria-selected="false" tabindex="-1">${editorTab}</button>`,
    panel: `<figure class="shot" role="tabpanel" id="shot-editor" aria-labelledby="tab-editor" hidden>
              <video controls muted loop playsinline preload="none" data-poster="/img/agy-powerline-editor-poster.png" width="${width}" height="${height}" aria-label="${attr(editorLabel)}">
                <source src="/img/agy-powerline-editor.webm" type="video/webm" />
                <source src="/img/agy-powerline-editor.mp4" type="video/mp4" />
              </video>
            </figure>`,
  };
  return `<div class="tabs shot-tabs" role="tablist" aria-label="${text.shotsTitle}">${tabs}${editor.tab}</div>
          <div class="shot-stage">
            ${panels}
            ${editor.panel}
          </div>`;
}

function themeStripHtml(styles) {
  return galleryThemes()
    .map(
      (id) =>
        `<li><a class="chip" href="/themes/${id}/">${swatch(id, styles)}${esc(THEMES[id].name)}</a></li>`
    )
    .join("\n            ");
}

function faqHtml(text) {
  return text.faq
    .map(([q, a]) => `<details class="faq-item"><summary>${q}</summary><p>${a}</p></details>`)
    .join("\n          ");
}

function trustHtml(text) {
  return text.trust
    .map(([href, label]) => `<li><a class="chip" href="${href}">${label}</a></li>`)
    .join("\n            ");
}

// lang: "en" for /, "fr" for /fr/, "es" for /es/, "ja" for /ja/, "zh-CN" for /zh-cn/, "ko" for /ko/, "de" for /de/.
function buildHomeHtml({ lang = "en" } = {}) {
  const text = HOME_TEXT[lang];
  const n = counts();
  const styles = styleClasses();
  const sections = {
    INSTALL_CMD: commandBox("npx agy-powerline", {
      label: text.copyInstall,
      copy: text.copy,
      large: true,
    }),
    // The bars speak the page's language.
    DEMO: demoHtml(text, lang, styles),
    ANATOMY: anatomyHtml(text, lang, styles),
    STEPS: stepsHtml(text),
    FEATURES: featuresHtml(text, styles),
    SHOTS: shotsHtml(text),
    THEME_STRIP: themeStripHtml(styles),
    TRUST: trustHtml(text),
    FAQ: faqHtml(text),
  };
  const values = {
    heroFacts: text.heroFacts.map((f) => `<li>${f}</li>`).join(""),
    themesTitle: text.themesTitle(n.themes),
    seeAllThemes: text.seeAllThemes(n.themes),
    arrow: icon("arrow", 18),
    // The quota and usage guides are translated for these languages.
    guideBase: { ja: "/ja", "zh-CN": "/zh-cn", ko: "/ko" }[lang] || "",
  };
  const template = fs.readFileSync(path.join(__dirname, "home.html"), "utf8");
  const filled = template.replace(/\{\{(\w+)\}\}/g, (match, key) =>
    key in values ? values[key] : typeof text[key] === "string" ? text[key] : match
  );
  const pagePath = (SITE_LANGUAGES.find((l) => l.lang === lang) || SITE_LANGUAGES[0]).href.slice(1);
  const page = injectSiteChrome(filled, {
    title: text.title,
    description: text.description,
    currentPage: "home",
    pagePath,
    lang,
    alternateMarkdown: `${pagePath}index.html.md`,
    alternates: [
      ...SITE_LANGUAGES.map((l) => ({ hreflang: l.lang, path: l.href.slice(1) })),
      { hreflang: "x-default", path: "" },
    ],
    imageAlt: text.imageAlt,
    structuredData: homeStructuredData(text.description, {
      lang,
      pagePath,
      faq: text.faq,
      // The feature tiles' titles, in the page's language.
      features: text.features(counts()).map(([, title]) => stripTags(title)),
      steps: text.steps,
      stepsTitle: text.stepsTitle,
    }),
    pageCss: styles.css(),
  });
  return finishPage(
    page.replace(/<!--([A-Z_]+)-->/g, (match, key) => (key in sections ? sections[key] : match))
  );
}

// --- Theme gallery --------------------------------------------------------------

const THEMES_PAGE = {
  path: "themes/",
  title: `agy statusline themes - ${galleryThemes().length} themes for Antigravity CLI`,
  description:
    "24 dark, light and color-blind Antigravity CLI statusline themes, switch in one command (npx agy-powerline theme), or make a custom WCAG theme.",
};

function themesStructuredData(themes) {
  return [
    breadcrumbData([
      { name: "agy-powerline", path: "" },
      { name: "Themes", path: THEMES_PAGE.path },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "agy statusline themes",
      description: THEMES_PAGE.description,
      url: absoluteUrl(THEMES_PAGE.path),
      inLanguage: "en",
      isAccessibleForFree: true,
      isPartOf: { "@id": `${SITE_URL}#website` },
      about: { "@id": `${SITE_URL}#app` },
      publisher: { "@id": `${SITE_URL}#author` },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: themes.length,
        itemListElement: themes.map((t, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: t.name,
          url: absoluteUrl(themePagePath(t.id)),
        })),
      },
    },
  ];
}

// standalone: the page as one file, with the shared styles in it (npm run gallery).
function buildThemesHtml({ standalone = false } = {}) {
  const styles = styleClasses();
  const themes = buildThemes(styles);
  const cards = themes.map((t) => card(t, styles)).join("\n");
  const template = fs.readFileSync(path.join(__dirname, "themes.html"), "utf8");
  const page = injectSiteChrome(template.replace(/\{\{count\}\}/g, String(themes.length)), {
    title: THEMES_PAGE.title,
    description: THEMES_PAGE.description,
    currentPage: "themes",
    pagePath: THEMES_PAGE.path,
    alternateMarkdown: "themes/index.html.md",
    structuredData: themesStructuredData(themes),
    pageCss: styles.css(),
    standalone,
  });
  return finishPage(page.replace("<!--CARDS-->", () => cards));
}

// --- One page per theme ---------------------------------------------------------

const KIND_LABEL = { dark: "Dark theme", light: "Light theme", colorblind: "Color-blind theme" };
// The palette's roles, as docs/configuration.md#custom-theme names them.
const COLOR_ROLES = [
  ["text", "Text on pills"],
  ["model", "Model"],
  ["fiveHour", "5-hour quota, and healthy status"],
  ["weekly", "7-day quota"],
  ["thirdParty", "Third-party quotas"],
  ["context", "Context"],
  ["git", "Git"],
  ["gitDirty", "Uncommitted changes"],
  ["meta", "Other widgets"],
  ["caution", "Caution: getting low"],
  ["warn", "Danger: critical"],
  ["track", "Empty meter dots"],
];

const themePagePath = (id) => `${THEMES_PAGE.path}${id}/`;

// Search results show about 60 characters of a title and 160 of a
// description: the first wording that fits.
function themePageMeta(id) {
  const t = THEMES[id];
  const forms = [
    `${t.description}. The ${t.name} theme for agy's status bar in Antigravity CLI: previews in all 3 layouts, its colors and how to switch.`,
    `${t.description}. The ${t.name} theme for agy's status bar in Antigravity CLI, in all 3 layouts, with its colors.`,
    `${t.description}: the ${t.name} theme for the agy statusline in Antigravity CLI, with previews and its colors.`,
  ];
  return {
    path: themePagePath(id),
    name: t.name,
    title: `${t.name} theme for Antigravity CLI (agy)`,
    description: forms.find((d) => d.length >= 120 && d.length <= 160) || forms[forms.length - 1],
  };
}

function themePageStructuredData(t, meta) {
  return [
    breadcrumbData([
      { name: "agy-powerline", path: "" },
      { name: "Themes", path: THEMES_PAGE.path },
      { name: t.name, path: meta.path },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: meta.title,
      description: meta.description,
      url: absoluteUrl(meta.path),
      inLanguage: "en",
      isAccessibleForFree: true,
      isPartOf: { "@id": `${SITE_URL}#website` },
      about: { "@id": `${SITE_URL}#app` },
      publisher: { "@id": `${SITE_URL}#author` },
    },
  ];
}

function themePageBody(t, themes, styles) {
  const colors = THEMES[t.id].colors;
  const rows = COLOR_ROLES.filter(([key]) => colors[key])
    .map(
      ([key, role]) =>
        `<tr><td><span class="dot ${styles.cls(`background:${hexOf(colors[key])}`)}"></span> <code>${key}</code></td><td>${esc(role)}</td><td><code>${hexOf(colors[key])}</code></td></tr>`
    )
    .join("\n            ");
  const same = themes.filter((o) => o.kind === t.kind && o.id !== t.id);
  const others = themes.filter((o) => o.kind !== t.kind);
  const link = (o) =>
    `<li><a class="chip" href="/${themePagePath(o.id)}">${swatch(o.id, styles)}${esc(o.name)}</a></li>`;
  const custom = JSON.stringify(
    {
      theme: "custom",
      customTheme: { name: `My ${t.name}`, base: t.id, colors: { model: "#ff007f" } },
    },
    null,
    2
  );
  return `
      <header class="page-head">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <ol>
            <li><a href="/">agy-powerline</a></li>
            <li><a href="/${THEMES_PAGE.path}">Themes</a></li>
            <li aria-current="page">${esc(t.name)}</li>
          </ol>
        </nav>
        <p class="eyebrow">${KIND_LABEL[t.kind] || "Theme"}</p>
        <h1>${esc(t.name)} theme for the agy statusline</h1>
        <p>
          ${esc(t.description)}. ${esc(t.name)} is one of agy-powerline's ${themes.length} built-in
          themes for the status bar of Google Antigravity CLI (<code>agy</code>), made for a
          ${t.target} terminal. Every bar below is drawn by the real statusline code. Switch to it
          with <code>npx agy-powerline theme ${t.id}</code>, or pick it in
          <code>npx agy-powerline</code> (<code>t</code>).
        </p>
      </header>

      <div class="controls" role="group" aria-label="Display options">
        <fieldset class="control">
          <legend>Terminal background</legend>
          <div class="seg">
            <input type="radio" name="bg" id="bg-match" value="match" checked /><label for="bg-match">Intended</label>
            <input type="radio" name="bg" id="bg-dark" value="dark" /><label for="bg-dark">Dark</label>
            <input type="radio" name="bg" id="bg-light" value="light" /><label for="bg-light">Light</label>
          </div>
        </fieldset>
        <fieldset class="control">
          <legend>Color vision</legend>
          <div class="seg">
            <input type="radio" name="cvd" id="cvd-none" value="none" checked /><label for="cvd-none">Typical</label>
            <input type="radio" name="cvd" id="cvd-protan" value="protan" /><label for="cvd-protan">Protanopia</label>
            <input type="radio" name="cvd" id="cvd-deutan" value="deutan" /><label for="cvd-deutan">Deuteranopia</label>
            <input type="radio" name="cvd" id="cvd-tritan" value="tritan" /><label for="cvd-tritan">Tritanopia</label>
          </div>
        </fieldset>
      </div>

      <div class="list">
        ${card(t, styles, { onPage: true })}
      </div>

      <section class="theme-more">
        <h2 id="use-it">Use ${esc(t.name)}</h2>
        <ol>
          <li>Install the bar once, if you haven't: <code>npx agy-powerline</code> (<a href="/install/">Install</a>).</li>
          <li>Switch to this theme: <code>npx agy-powerline theme ${t.id}</code>. Or set <code>"theme": "${t.id}"</code> in <code>~/.agy-powerline/statusline.config.json</code>.</li>
          <li>Try it with your own widgets first in the <a href="/configure/#${t.configHash}">configurator</a>.</li>
        </ol>

        <h2 id="colors">Its colors</h2>
        <p>The lowest contrast is ${t.pillContrast.toFixed(1)}:1 for text on a pill and ${t.termContrast.toFixed(1)}:1 for the lines layout on a ${t.target} terminal (WCAG AA asks for 4.5:1).</p>
        <div class="table-wrap">
          <table class="palette">
            <caption>${esc(t.name)} palette</caption>
            <thead><tr><th scope="col">Role</th><th scope="col">What it colors</th><th scope="col">Color</th></tr></thead>
            <tbody>
            ${rows}
            </tbody>
          </table>
        </div>

        <h2 id="make-it-yours">Make it yours</h2>
        <p>Start a <a href="/docs/configuration/#custom-theme">custom theme</a> from ${esc(t.name)}: every color you leave out comes from it.</p>
        <pre tabindex="0" role="group" aria-label="${esc(t.name)} custom theme example"><code>${esc(custom)}</code></pre>

        <h2 id="more-themes">More ${(KIND_LABEL[t.kind] || "theme").toLowerCase()}s</h2>
        <ul class="chips">${same.map(link).join("")}</ul>
        <h2 id="other-themes">Other themes</h2>
        <ul class="chips">${others.map(link).join("")}</ul>
        <p><a href="/${THEMES_PAGE.path}">All ${themes.length} themes side by side →</a></p>
      </section>`;
}

const THEME_PAGE_CSS = `
      /* One card: the full width, for an 80-column bar. */
      .list { grid-template-columns: minmax(0, 1fr) !important; max-width: 900px; }
      .theme-more { margin: 40px 0 8px; }
      .theme-more h2 { font-size: 1.25rem; margin: 32px 0 12px; }
      .theme-more ol { padding-left: 1.3em; line-height: 1.7; }
      .theme-more .table-wrap { overflow-x: auto; }
      .theme-more table.palette { border-collapse: collapse; min-width: 420px; }
      .theme-more .palette caption { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      .theme-more .palette th, .theme-more .palette td { text-align: left; padding: 6px 14px 6px 0; border-bottom: 1px solid var(--border, rgba(127,127,127,.25)); }
      .theme-more .palette .dot { display: inline-block; width: 12px; height: 12px; border-radius: 50%; vertical-align: -1px; }
      .theme-more pre { overflow-x: auto; padding: 14px 16px; border-radius: 10px; background: rgba(127,127,127,.12); }
      .theme-more .chips { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; padding: 0; margin: 0; }
      .theme-more .chip { display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border, rgba(127,127,127,.3)); text-decoration: none; }
      .theme-more .swatch { display: inline-flex; gap: 2px; }
      .theme-more .swatch i { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
`;

// The gallery's page, cut down to one theme: its head and styles, its SVG
// color-vision filters, then this theme's own content and a script for the
// two display switches.
function buildThemePageHtml(id, { styles = styleClasses(), themes } = {}) {
  const all = themes || buildThemes(styles);
  const t = all.find((o) => o.id === id);
  const meta = themePageMeta(id);
  const template = fs.readFileSync(path.join(__dirname, "themes.html"), "utf8");
  const head = template.slice(0, template.indexOf('<main class="wrap"'));
  const tail = template.slice(template.indexOf("<!--SITE_FOOTER-->"));
  const script = `<!--SITE_FOOTER-->

    <script>
      /* SITE_THEME_SCRIPT */
    </script>
    <script>
      (function () {
        const page = document.getElementById("main");
        function apply() {
          const bg = document.querySelector('input[name="bg"]:checked').value;
          const cvd = document.querySelector('input[name="cvd"]:checked').value;
          for (const card of document.querySelectorAll(".theme")) {
            const nextBg = bg === "match" ? card.dataset.target : bg;
            const frame = card.querySelector(".term-frame");
            const label = card.querySelector(".term-bg-label");
            card.querySelector(".term").dataset.bg = nextBg;
            if (frame) frame.dataset.bg = nextBg;
            if (label) label.textContent = page.dataset["term" + nextBg];
          }
          page.classList.remove("cvd-protan", "cvd-deutan", "cvd-tritan");
          if (cvd !== "none") page.classList.add("cvd-" + cvd);
        }
        document.querySelectorAll(".controls input").forEach((input) => input.addEventListener("change", apply));
        apply();
      })();
    </script>
  </body>
</html>
`;
  if (!tail.startsWith("<!--SITE_FOOTER-->")) throw new Error("themes.html: no SITE_FOOTER marker");
  const html = `${head.replace("</style>", `${THEME_PAGE_CSS}    </style>`)}<main class="wrap" id="main" data-termdark="dark terminal" data-termlight="light terminal">${themePageBody(t, all, styles)}
    </main>

    ${script}`;
  const page = injectSiteChrome(html, {
    title: meta.title,
    description: meta.description,
    currentPage: "themes",
    pagePath: meta.path,
    alternateMarkdown: `${meta.path}index.html.md`,
    structuredData: themePageStructuredData(t, meta),
    pageCss: styles.css(),
  });
  return finishPage(page);
}

function themePageMarkdown(id) {
  const t = THEMES[id];
  const colors = COLOR_ROLES.filter(([key]) => t.colors[key])
    .map(([key, role]) => `- \`${key}\` (${role}): \`${hexOf(t.colors[key])}\``)
    .join("\n");
  return `# ${t.name} theme for the agy statusline\n\n${t.description}. A built-in ${t.kind} theme of agy-powerline, the status bar for Google Antigravity CLI (\`agy\`).\n\nSwitch to it: \`npx agy-powerline theme ${id}\`, or set \`"theme": "${id}"\` in \`~/.agy-powerline/statusline.config.json\`.\n\n## Colors\n\n${colors}\n\nPreviews: [agy-powerline.com/${themePagePath(id)}](https://agy-powerline.com/${themePagePath(id)}). All themes: [agy-powerline.com/themes/](https://agy-powerline.com/themes/).\n`;
}

if (require.main === module) {
  const out = path.resolve(process.argv[2] || path.join(repo, "gallery.html"));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buildThemesHtml({ standalone: true }), "utf8");
  console.log(`wrote ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
}

module.exports = {
  buildHomeHtml,
  buildThemesHtml,
  buildThemePageHtml,
  themePageMeta,
  themePageMarkdown,
  galleryThemes,
  buildThemes,
  homeStructuredData,
  THEMES_PAGE,
  SCREENSHOTS,
  screenshotUrl,
  screenshotCopies,
  screenshotAttrs,
  pngSize,
};
