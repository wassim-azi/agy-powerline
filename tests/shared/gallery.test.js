// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// The home page (/, /fr/, /es/ and /ja/) and the theme gallery (/themes/) of
// agy-powerline.com. What every page of the site must do (CSP, no outside
// loads, sitemap, share cards, links that resolve) is checked in
// tests/shared/site.test.js.

const { record } = require("../helpers");
const { THEME_ORDER } = require("../../src/lib/themes");
const { buildHomeHtml, buildThemesHtml } = require("../../scripts/gallery/build");
const themeToggle = require("../../scripts/site/theme-toggle");
const { ansiToHtml, ansiRuns } = require("../../scripts/site/ansi");
const { styleClasses } = require("../../scripts/site/style-classes");
const { stripTags } = require("../../scripts/site/markdown");
const { HOME_TEXT } = require("../../scripts/site/home-text");
const { SHARED_CSS } = require("../../scripts/site/layout");
const { renderStatusline, sampleData, defaultConfig } = require("../../src/lib/shared");
const { FLEX_GAP_START, FLEX_GAP_END } = require("../../src/lib/layouts/pills");

const REPO_URL = "https://github.com/wassim-azi/agy-powerline";
const SITE_URL = "https://agy-powerline.com/";

function jsonLd(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
    (m) => {
      try {
        return JSON.parse(m[1]);
      } catch {
        return {};
      }
    }
  );
}

// Elements in the page's DOM; a <template>'s content isn't part of it.
const domSize = (html) =>
  (html.replace(/<template[\s\S]*?<\/template>/g, "").match(/<[a-z][a-z0-9-]*[\s>/]/g) || [])
    .length;

async function run() {
  const html = buildHomeHtml();
  const fr = buildHomeHtml({ lang: "fr" });
  const es = buildHomeHtml({ lang: "es" });
  const ja = buildHomeHtml({ lang: "ja" });
  const zhCn = buildHomeHtml({ lang: "zh-CN" });
  const ko = buildHomeHtml({ lang: "ko" });
  const de = buildHomeHtml({ lang: "de" });
  const themes = buildThemesHtml();
  const galleryThemes = THEME_ORDER.filter((id) => id !== "custom");

  const graph = (jsonLd(html)[0] || {})["@graph"] || [];
  const app = graph.find((node) => [].concat(node["@type"]).includes("SoftwareApplication"));
  const author = graph.find((node) => node["@type"] === "Person");
  const homeFaq = graph.find((node) => node["@type"] === "FAQPage");
  record(
    "the home page describes the site, its author, the app and its FAQ in JSON-LD",
    graph.some((node) => node["@type"] === "WebSite" && node.url === SITE_URL) &&
      Boolean(app) &&
      app.url === SITE_URL &&
      /agy statusline/.test(app.description) &&
      /^\d+\.\d+\.\d+/.test(app.softwareVersion) &&
      Boolean(author) &&
      ["https://x.com/wassim_azi", "https://www.linkedin.com/in/wassim-azi"].every((url) =>
        author.sameAs.some((link) => link === url)
      ) &&
      Boolean(homeFaq) &&
      homeFaq.mainEntity.length === HOME_TEXT.en.faq.length
  );
  record(
    "localized home pages also emit localized SoftwareApplication and FAQPage JSON-LD",
    [
      ["fr", "fr/", fr],
      ["es", "es/", es],
      ["ja", "ja/", ja],
      ["zh-CN", "zh-cn/", zhCn],
      ["ko", "ko/", ko],
      ["de", "de/", de],
    ].every(([lang, slug, markup]) => {
      const g = (jsonLd(markup)[0] || {})["@graph"] || [];
      const localizedApp = g.find((node) =>
        [].concat(node["@type"]).includes("SoftwareApplication")
      );
      const localizedFaq = g.find((node) => node["@type"] === "FAQPage");
      return (
        g.some((node) => node["@type"] === "WebSite") &&
        g.some((node) => node["@type"] === "Person") &&
        Boolean(localizedApp) &&
        localizedApp.url === `${SITE_URL}${slug}` &&
        localizedApp.inLanguage === lang &&
        Boolean(localizedFaq) &&
        localizedFaq.inLanguage === lang &&
        localizedFaq.mainEntity.length === HOME_TEXT[lang].faq.length
      );
    })
  );
  record(
    'the home page title and heading say "agy statusline", the phrase people search for',
    /<title>[^<]*agy statusline[^<]*<\/title>/.test(html) &&
      /<h1[^>]*>The agy statusline/.test(html)
  );

  record(
    "the home page leads with the install command and the configurator",
    /<div class="cmd cmd-lg"><code tabindex="0" role="group" aria-label="npx agy-powerline"><span class="prompt" aria-hidden="true">\$ <\/span>npx agy-powerline<\/code>/.test(
      html
    ) && html.includes('href="/configure/"')
  );

  // The demo switches between themes and layouts kept in <template>s, so the
  // page's DOM stays small (Lighthouse warns above 1,400 elements).
  const variants = (html.match(/<template data-variant="[a-z-]+:(pills|lines|classic)"/g) || [])
    .length;
  const size = domSize(html);
  record(
    "the home page's demo has every theme and layout pair, and its DOM stays under 1,200 elements",
    variants > 0 &&
      variants % 3 === 0 &&
      (html.match(/data-demo-theme="/g) || []).length * 3 === variants &&
      size < 1200,
    `${variants} variants, ${size} elements`
  );

  record(
    "the home page has the shared header and footer, with no nav link marked current",
    /<header class="site-header">/.test(html) &&
      /<a class="nav-link" href="\/themes\/">Themes<\/a>/.test(html) &&
      /<a class="nav-link" href="\/configure\/">Configurator<\/a>/.test(html) &&
      !/class="nav-link"[^>]*aria-current/.test(html) &&
      html.includes(`href="${REPO_URL}"`) &&
      /<footer class="site-footer">/.test(html)
  );

  record(
    "the home page links to every theme's own page",
    galleryThemes.every((id) => html.includes(`href="/themes/${id}/"`))
  );

  // "custom" has no colors of its own, so the gallery leaves it out.
  const missing = galleryThemes.filter((id) => !themes.includes(`id="${id}"`));
  record("the gallery shows every built-in theme", missing.length === 0, missing.join(", "));

  const collection = jsonLd(themes).find((d) => d["@type"] === "CollectionPage");
  record(
    "the gallery is a CollectionPage of the themes, with Themes as the current page",
    Boolean(collection) &&
      collection.mainEntity.numberOfItems === galleryThemes.length &&
      /<a class="nav-link" href="\/themes\/" aria-current="page">Themes<\/a>/.test(themes) &&
      themes.includes(`<link rel="canonical" href="${SITE_URL}themes/" />`) &&
      new RegExp(`<title>[^<]*${galleryThemes.length} themes[^<]*</title>`).test(themes)
  );

  record(
    "the gallery links every theme card to the configurator",
    (themes.match(/href="\/configure\/#/g) || []).length === galleryThemes.length
  );

  // Previews mark the gaps between widget groups so the page can stretch them
  // to its own width; a bar rendered for a terminal never has the markers.
  const data = { ...sampleData(), terminal_width: 96 };
  const plain = renderStatusline(data, defaultConfig(), { color: "truecolor" });
  const marked = renderStatusline(data, defaultConfig(), { color: "truecolor", flexGaps: true });
  record(
    "only previews mark the gaps between widget groups, and the bar is otherwise the same",
    !plain.includes(FLEX_GAP_START) &&
      marked.includes(FLEX_GAP_START) &&
      marked.split(FLEX_GAP_START).join("").split(FLEX_GAP_END).join("") === plain
  );

  const preview = ansiToHtml(marked);
  record(
    "a preview's gaps stretch to the box and its emoji keep the columns the renderer counted",
    /<div class="ln flex fit" style="--cols:\d+">/.test(preview) &&
      /<span class="r gap"[^>]*> <\/span>/.test(preview) &&
      /<span class="wc" style="width:2ch">/.test(preview)
  );

  // With a page stylesheet, each style becomes a class: the same bar, cell for
  // cell, as with style attributes. Neighboring runs that look the same are
  // one span, and the text is the bar's text.
  const styles = styleClasses();
  const classed = ansiToHtml(marked, { styles });
  const rules = new Map(
    [...styles.css().matchAll(/^\.(k\w+)\{(.*)\}$/gm)].map((m) => [m[1], m[2]])
  );
  const canonical = (markup) =>
    markup.replace(/<(div|span)([^>]*)>/g, (_m, tag, attrs) => {
      const cls = ((attrs.match(/class="([^"]*)"/) || [])[1] || "").split(" ");
      const own = cls.filter((c) => !rules.has(c));
      const style =
        (attrs.match(/style="([^"]*)"/) || [])[1] ||
        cls
          .filter((c) => rules.has(c))
          .map((c) => rules.get(c))
          .join(";");
      return `<${tag} ${own.join(" ")}|${/aria-hidden/.test(attrs)}|${style}>`;
    });
  const shown = stripTags(classed)
    .replace(/&nbsp;/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
  const runs = ansiRuns(marked).flat();
  const runText = runs.map((r) => (r.glyph ? "" : r.gap ? " " : r.text)).join("");
  const spans = (classed.match(/<span class="r[ "]/g) || []).length;
  record(
    "a bar drawn with classes matches its style attributes, with same-looking runs merged",
    !/\sstyle="/.test(classed) &&
      canonical(classed) === canonical(preview) &&
      shown === runText &&
      spans <= runs.filter((r) => !r.glyph).length,
    `${spans} spans for ${runs.filter((r) => !r.glyph).length} runs`
  );

  const demo = (html.match(/<div class="screen" id="demoBar">[\s\S]*?<\/figure>/) || [""])[0];
  record(
    "the home page's bars have a blank line between rows and gaps that stretch",
    /class="ln flex fit k\w+"/.test(demo) &&
      /<div class="ln fit k\w+"><span class="r[^"]*"[^>]*> <\/span><\/div>/.test(demo) &&
      !/\sstyle="/.test(html)
  );

  record(
    "the French home page is in French and links back to the English one",
    /^<!doctype html>\s*<html lang="fr">/i.test(fr) &&
      /<title>[^<]*agy[^<]*<\/title>/.test(fr) &&
      fr.includes(`<link rel="canonical" href="${SITE_URL}fr/" />`) &&
      fr.includes(`hreflang="en" href="${SITE_URL}"`) &&
      fr.includes("Copier") &&
      !/\{\{\w+\}\}|<!--[A-Z_]+-->/.test(fr)
  );

  record(
    "the Spanish home page is in Spanish and links back to the English one",
    /^<!doctype html>\s*<html lang="es">/i.test(es) &&
      /<title>[^<]*agy[^<]*<\/title>/.test(es) &&
      es.includes(`<link rel="canonical" href="${SITE_URL}es/" />`) &&
      es.includes(`hreflang="en" href="${SITE_URL}"`) &&
      es.includes(`<meta property="og:locale" content="es_ES" />`) &&
      es.includes("Copiar") &&
      !/\{\{\w+\}\}|<!--[A-Z_]+-->/.test(es)
  );

  record(
    "the Japanese home page is in Japanese and links back to the English one",
    /^<!doctype html>\s*<html lang="ja">/i.test(ja) &&
      /<title>[^<]*agy[^<]*<\/title>/.test(ja) &&
      ja.includes(`<link rel="canonical" href="${SITE_URL}ja/" />`) &&
      ja.includes(`hreflang="en" href="${SITE_URL}"`) &&
      ja.includes(`<meta property="og:locale" content="ja_JP" />`) &&
      ja.includes("コピー") &&
      ja.includes("リセット") &&
      !/\{\{\w+\}\}|<!--[A-Z_]+-->/.test(ja)
  );

  record(
    "the Simplified Chinese home page is in Simplified Chinese and links back to the English one",
    /^<!doctype html>\s*<html lang="zh-CN">/i.test(zhCn) &&
      /<title>[^<]*agy[^<]*<\/title>/.test(zhCn) &&
      zhCn.includes(`<link rel="canonical" href="${SITE_URL}zh-cn/" />`) &&
      zhCn.includes(`hreflang="en" href="${SITE_URL}"`) &&
      zhCn.includes(`<meta property="og:locale" content="zh_CN" />`) &&
      zhCn.includes("复制") &&
      zhCn.includes("重置") &&
      !/\{\{\w+\}\}|<!--[A-Z_]+-->/.test(zhCn)
  );

  record(
    "the Korean home page is in Korean and links back to the English one",
    /^<!doctype html>\s*<html lang="ko">/i.test(ko) &&
      /<title>[^<]*agy[^<]*<\/title>/.test(ko) &&
      ko.includes(`<link rel="canonical" href="${SITE_URL}ko/" />`) &&
      ko.includes(`hreflang="en" href="${SITE_URL}"`) &&
      ko.includes(`<meta property="og:locale" content="ko_KR" />`) &&
      ko.includes("복사") &&
      ko.includes("리셋") &&
      !/\{\{\w+\}\}|<!--[A-Z_]+-->/.test(ko)
  );

  record(
    "the German home page is in German and links back to the English one",
    /^<!doctype html>\s*<html lang="de">/i.test(de) &&
      /<title>[^<]*agy[^<]*<\/title>/.test(de) &&
      de.includes(`<link rel="canonical" href="${SITE_URL}de/" />`) &&
      de.includes(`hreflang="en" href="${SITE_URL}"`) &&
      de.includes(`<meta property="og:locale" content="de_DE" />`) &&
      de.includes("Kopieren") &&
      de.includes("übr.") &&
      !/\{\{\w+\}\}|<!--[A-Z_]+-->/.test(de)
  );

  // Each home page's footer links to the home page in every other language.
  const footerLangs = (page) =>
    (page.match(/<span class="footer-langs">([\s\S]*?)<\/span>/) || [])[1] || "";
  const langLinks = (page) =>
    [...footerLangs(page).matchAll(/href="([^"]+)" hreflang="([\w-]+)"/g)]
      .map((m) => m[2])
      .join(",");
  record(
    "every home page links to the home page in each other language",
    langLinks(html) === "fr,es,ja,zh-CN,ko,de" &&
      langLinks(fr) === "en,es,ja,zh-CN,ko,de" &&
      langLinks(es) === "en,fr,ja,zh-CN,ko,de" &&
      langLinks(ja) === "en,fr,es,zh-CN,ko,de" &&
      langLinks(zhCn) === "en,fr,es,ja,ko,de" &&
      langLinks(ko) === "en,fr,es,ja,zh-CN,de" &&
      langLinks(de) === "en,fr,es,ja,zh-CN,ko",
    [
      langLinks(html),
      langLinks(fr),
      langLinks(es),
      langLinks(ja),
      langLinks(zhCn),
      langLinks(ko),
      langLinks(de),
    ].join(" | ")
  );

  // The header's language menu lists every home page, with a flag, and marks
  // the page's own language. The flags are CSS backgrounds: an <img> with an
  // empty alt inside a link is what site audits report as missing alt text.
  const langMenu = (page) =>
    (page.match(/<details class="lang-menu">([\s\S]*?)<\/details>/) || [])[1] || "";
  const menuOk = (page, lang) =>
    ["en", "fr", "es", "ja", "zh-CN", "ko", "de"].every(
      (l) =>
        langMenu(page).includes(`hreflang="${l}" lang="${l}"`) &&
        langMenu(page).includes(`class="flag flag-${l}"`) &&
        SHARED_CSS.includes(`.flag-${l} {\n        background-image: url("/img/flag-${l}.png");`)
    ) &&
    !langMenu(page).includes("<img") &&
    new RegExp(`hreflang="${lang}" lang="${lang}" aria-current="true"`).test(langMenu(page));
  record(
    "every home page has a language menu in its header, with its own language marked",
    menuOk(html, "en") &&
      menuOk(fr, "fr") &&
      menuOk(es, "es") &&
      menuOk(ja, "ja") &&
      menuOk(zhCn, "zh-CN") &&
      menuOk(ko, "ko") &&
      menuOk(de, "de")
  );

  const keys = (obj) => Object.keys(obj).sort().join(",");
  record(
    "every home page translation has exactly the keys of the English one",
    Object.values(HOME_TEXT).every((text) => keys(text) === keys(HOME_TEXT.en))
  );

  // Theme toggle unit test in Node
  const storeMap = new Map();
  const fakeStorage = {
    getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
    setItem: (k, v) => storeMap.set(k, String(v)),
    removeItem: (k) => storeMap.delete(k),
  };
  const attrs = new Map();
  const buttons = ["system", "light", "dark"].map((val) => {
    const bAttrs = new Map([
      ["data-theme-value", val],
      ["aria-pressed", "false"],
    ]);
    return {
      getAttribute: (k) => bAttrs.get(k) ?? null,
      setAttribute: (k, v) => bAttrs.set(k, String(v)),
    };
  });
  const fakeDoc = {
    documentElement: {
      getAttribute: (k) => attrs.get(k) ?? null,
      setAttribute: (k, v) => attrs.set(k, String(v)),
      removeAttribute: (k) => attrs.delete(k),
    },
    querySelectorAll: () => buttons,
  };

  const initialTheme = themeToggle.readStoredTheme(fakeStorage);
  themeToggle.applyTheme("dark", fakeDoc, fakeStorage);
  const afterDark =
    themeToggle.readStoredTheme(fakeStorage) === "dark" &&
    fakeDoc.documentElement.getAttribute("data-theme") === "dark" &&
    buttons[2].getAttribute("aria-pressed") === "true" &&
    buttons[0].getAttribute("aria-pressed") === "false";

  themeToggle.applyTheme("light", fakeDoc, fakeStorage);
  const afterLight =
    themeToggle.readStoredTheme(fakeStorage) === "light" &&
    fakeDoc.documentElement.getAttribute("data-theme") === "light" &&
    buttons[1].getAttribute("aria-pressed") === "true";

  themeToggle.applyTheme("system", fakeDoc, fakeStorage);
  const afterSystem =
    themeToggle.readStoredTheme(fakeStorage) === "system" &&
    fakeDoc.documentElement.getAttribute("data-theme") === null &&
    buttons[0].getAttribute("aria-pressed") === "true";

  record(
    "the page theme toggle reads, stores and applies system, light and dark themes",
    initialTheme === "system" && afterDark && afterLight && afterSystem
  );

  // The header always links GitHub: the icon steps aside only between 1001
  // and 1279 px, where the Star on GitHub button (also a GitHub link) shows.
  const mediaBlock = (width) => {
    const start = SHARED_CSS.indexOf(`@media (max-width: ${width}px) {`);
    if (start === -1) return "";
    let depth = 0;
    for (let i = SHARED_CSS.indexOf("{", start); i < SHARED_CSS.length; i++) {
      if (SHARED_CSS[i] === "{") depth++;
      if (SHARED_CSS[i] === "}" && --depth === 0) return SHARED_CSS.slice(start, i + 1);
    }
    return "";
  };
  const hidesGithub = /\.header-github\s*\{\s*display:\s*none;/;
  const outside1279 = SHARED_CSS.replace(mediaBlock(1279), "");
  record(
    "mobile CSS hides the system theme button and keeps the header GitHub link visible",
    /\.theme-btn\[data-theme-value="system"\]\s*\{\s*display:\s*none;\s*\}/.test(SHARED_CSS) &&
      hidesGithub.test(mediaBlock(1279)) &&
      !hidesGithub.test(outside1279) &&
      /\.header-star-wrap\s*\{\s*display:\s*none;[\s\S]*\.header-github\s*\{\s*display:\s*inline-grid;/.test(
        mediaBlock(1000)
      )
  );
}

module.exports = { run };
