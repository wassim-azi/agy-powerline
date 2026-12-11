// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// The web configurator runs entirely in the browser on GitHub Pages.
// It must build cleanly, load with zero external network requests,
// render every widget in an isolated sandbox, and round-trip configs.

const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("node:vm");
const { spawnSync } = require("child_process");
const { record, ROOT, NODE } = require("../helpers");
const { THEME_ORDER } = require("../../src/lib/themes");
const { WIDGET_CATALOG } = require("../../src/lib/catalog");
const { METER_STYLE_IDS } = require("../../src/lib/widget-style");
const { defaultConfig, mergeConfig } = require("../../src/lib/shared");
const { buildBrowserBundle } = require("../../scripts/configurator/bundle");
const page = require("../../scripts/configurator/page");

const REPO_URL = "https://github.com/wassim-azi/agy-powerline";

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-verify-configurator-"));
  const out = path.join(root, "_site", "configure", "index.html");

  try {
    const built = spawnSync(NODE, [path.join(ROOT, "scripts", "configurator", "build.js"), out], {
      encoding: "utf8",
      windowsHide: true,
    });
    record(
      "the configurator builds into a folder that doesn't exist yet",
      built.status === 0 && fs.existsSync(out),
      built.stderr.trim()
    );
    if (!fs.existsSync(out)) {
      return;
    }

    const html = fs.readFileSync(out, "utf8");
    record(
      "the configurator is a complete page: doctype, language, charset and viewport",
      /^<!doctype html>\s*<html lang="en">\s*<head>/i.test(html) &&
        /<meta charset="utf-8"/i.test(html) &&
        /<meta name="viewport" content="width=device-width, initial-scale=1"/.test(html) &&
        /<\/body>\s*<\/html>\s*$/.test(html)
    );

    record(
      "the configurator allows only its own inline style and script",
      /http-equiv="Content-Security-Policy"/.test(html) && /default-src 'none'/.test(html)
    );

    // The canonical URL names the page without loading it: checked on its own and
    // left out of the scan for URLs the page loads.
    const pageUrl = "https://agy-powerline.com/configure/";
    const urlTags = [
      `<link rel="canonical" href="${pageUrl}" />`,
      `<meta property="og:url" content="${pageUrl}" />`,
    ];
    record(
      "the configurator names its canonical URL",
      urlTags.every((tag) => html.includes(tag))
    );
    // Outside loads, CSP details and links are checked for every page in
    // tests/shared/site.test.js.
    record(
      "the configurator has the shared header and footer, with Configurator as the current page",
      /<header class="site-header">/.test(html) &&
        /<a class="nav-link" href="\/themes\/">Themes<\/a>/.test(html) &&
        /<a class="nav-link" href="\/configure\/" aria-current="page">Configurator<\/a>/.test(
          html
        ) &&
        html.includes(`href="${REPO_URL}"`) &&
        /<footer class="site-footer">/.test(html)
    );

    // Search engines read paths in an inline script as links to pages: the
    // renderer and its sample paths stay in the script file.
    const scriptFile = (html.match(/<script src="\/configure\/(app-[\da-f]+\.js)"/) || [])[1];
    record(
      "the configurator loads its script from a file next to the page",
      Boolean(scriptFile) && fs.existsSync(path.join(path.dirname(out), scriptFile)),
      scriptFile
    );
    const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script[^>]*>/gi)].map(
      (m) => m[1]
    );
    const pathLike = inlineScripts
      .join("\n")
      .match(/["'`](?:\.\.?\/|\/(?:home|proc|tmp)\b)[^"'`]*/g);
    record(
      "the configurator's inline scripts name no module or file paths",
      !pathLike,
      (pathLike || []).join(", ")
    );

    record(
      "the configurator shows the default bar before its script runs",
      /<div class="screen" id="previewOutput">\s*\S/.test(html)
    );

    const missingThemes = THEME_ORDER.filter((id) => !html.includes(`value="${id}"`));
    record(
      "the configurator page contains every theme id",
      missingThemes.length === 0,
      missingThemes.join(", ")
    );

    const missingWidgets = WIDGET_CATALOG.filter((w) => !html.includes(`data-id="${w.id}"`));
    record(
      "the configurator page contains every widget id",
      missingWidgets.length === 0,
      missingWidgets.map((w) => w.id).join(", ")
    );

    const missingMeterStyles = METER_STYLE_IDS.filter((id) => !html.includes(`value="${id}"`));
    record(
      "the configurator exposes Widgets/Appearance/Settings tabs and every Settings option",
      html.includes('id="cfgTabWidgets"') &&
        html.includes('id="cfgTabAppearance"') &&
        html.includes('id="cfgTabSettings"') &&
        html.includes('id="clockFormatSelect"') &&
        html.includes('id="resetFormatSelect"') &&
        html.includes('id="meterStyleSelect"') &&
        html.includes('id="sensitivitySelect"') &&
        html.includes('id="blinkSelect"') &&
        html.includes('id="maxWidthSelect"') &&
        html.includes('id="alignmentSelect"') &&
        html.includes('id="quotaModeSelect"') &&
        html.includes('id="overflowSelect"') &&
        html.includes('id="toggleZero5hOnWeekly"') &&
        html.includes('id="resetConfigBtn"') &&
        missingMeterStyles.length === 0,
      missingMeterStyles.join(", ")
    );

    // Config round-trip through URL hash (including bar-wide Settings parity fields)
    const initial = mergeConfig({
      ...defaultConfig(),
      resetFormat: "both",
      meterStyle: "blocks",
      maxWidth: 120,
      alignment: "center",
      quotaMode: "used",
      zeroFiveHourWhenWeeklyEmpty: true,
      overflow: "wrap",
      clock: { hour12: false },
      thresholds: { ...defaultConfig().thresholds, quotaWarn: 40, blink: "warn" },
    });
    const hash = page.encodeConfig(initial);
    const decoded = page.decodeConfig(hash);
    record(
      "a config with all global Settings round-trips through the URL hash",
      JSON.stringify(initial) === JSON.stringify(decoded) &&
        decoded.meterStyle === "blocks" &&
        decoded.maxWidth === 120 &&
        decoded.alignment === "center" &&
        decoded.quotaMode === "used" &&
        decoded.zeroFiveHourWhenWeeklyEmpty === true &&
        decoded.overflow === "wrap" &&
        decoded.resetFormat === "both" &&
        decoded.clock.hour12 === false &&
        decoded.thresholds.blink === "warn"
    );

    const earlyCfg = page.applyThresholdPreset(defaultConfig(), "early");
    const customPreserved = page.detectThresholdPreset({
      quotaWarn: 35,
      quotaCrit: 12,
      contextWarn: 70,
      contextCrit: 90,
    });
    const hour12Cfg = page.setClockHour12(defaultConfig(), "24h");
    const cappedCfg = page.setMaxWidth(defaultConfig(), "140");
    const uncappedCfg = page.setMaxWidth(cappedCfg, "full");
    record(
      "configurator Settings helpers handle presets, clock format, blink and maxWidth cleanly",
      page.detectThresholdPreset(defaultConfig().thresholds) === "default" &&
        page.detectThresholdPreset(earlyCfg.thresholds) === "early" &&
        customPreserved === "custom" &&
        page.getClockHour12Mode(hour12Cfg) === "24h" &&
        page.getClockHour12Mode(page.setClockHour12(hour12Cfg, "auto")) === "auto" &&
        page.normalizeBlink("warn") === "warn" &&
        page.normalizeBlink("true") === true &&
        page.normalizeBlink("false") === false &&
        cappedCfg.maxWidth === 140 &&
        uncappedCfg.maxWidth === undefined
    );

    // Pasted config validation
    const current = { ...initial, theme: "dark-ocean" };
    const invalidResult = page.loadPastedConfig("not json at all { {", current);
    record(
      "pasted invalid JSON shows an error and changes nothing",
      invalidResult.ok === false &&
        Boolean(invalidResult.error) &&
        invalidResult.config.theme === "dark-ocean"
    );

    const validWithExtras = JSON.stringify({
      theme: "light-paper",
      unknownSetting: 123,
      widgets: [{ id: "model" }, { id: "nonExistentWidget" }],
    });
    const validResult = page.loadPastedConfig(validWithExtras, current);
    record(
      "pasted config merges cleanly and lists dropped settings",
      validResult.ok === true &&
        validResult.config.theme === "light-paper" &&
        validResult.dropped.some((d) => d.includes("unknownSetting")) &&
        validResult.dropped.some((d) => d.includes("nonExistentWidget"))
    );

    // Share link length checking
    const shareNormal = page.buildShareUrl(initial, "https://example.com/configure/");
    record(
      "share link generates URL with base64url hash",
      shareNormal.url.startsWith("https://example.com/configure/#") && !shareNormal.tooLong
    );

    const bigConfig = {
      ...initial,
      widgets: Array.from({ length: 150 }, () => ({
        id: "customText",
        text: "Long custom text widget badge",
      })),
    };
    const shareBig = page.buildShareUrl(bigConfig, "https://example.com/configure/");
    record(
      "share link exceeding 2000 characters is flagged as too long",
      shareBig.tooLong === true && shareBig.length > 2000
    );

    // Isolated VM check: no real Node module reachable
    const bundleCode = buildBrowserBundle();
    const sandbox = {
      console,
    };
    const context = vm.createContext(sandbox);
    vm.runInContext(bundleCode, context);
    const Agy = sandbox.AgyConfigurator || sandbox.globalThis.AgyConfigurator;

    const data = Agy.sampleData();
    let allRendered = true;
    let failedWidget = null;
    for (const item of Agy.WIDGET_CATALOG) {
      try {
        const res = Agy.renderStatusline(data, {
          ...Agy.defaultConfig(),
          widgets: [{ id: item.id }],
        });
        if (typeof res !== "string" || !res.length) {
          allRendered = false;
          failedWidget = item.id;
          break;
        }
      } catch (err) {
        allRendered = false;
        failedWidget = `${item.id}: ${err.message}`;
        break;
      }
    }

    record(
      "browser bundle loads in Node with only shims and renders every widget id with sampleData()",
      Boolean(Agy) && allRendered,
      failedWidget
    );

    const osPreview = (navigator) => {
      const browser = { console };
      if (navigator) {
        browser.navigator = navigator;
      }
      vm.runInContext(bundleCode, vm.createContext(browser));
      const agy = browser.AgyConfigurator;
      return agy
        .renderStatusline(agy.sampleData(), { ...agy.defaultConfig(), widgets: [{ id: "os" }] })
        .replace(/\x1b\[[0-9;]*m/g, "");
    };
    record(
      "the os widget previews the viewer's own system",
      osPreview({ platform: "Win32" }).includes("Windows") &&
        osPreview({ userAgentData: { platform: "macOS" }, platform: "MacIntel" }).includes(
          "macOS"
        ) &&
        osPreview({ platform: "Linux x86_64" }).includes("Linux") &&
        osPreview(null).includes("Linux")
    );

    // Browser-only share link encoding/decoding (no Node Buffer available).
    const appCode = fs.readFileSync(path.join(path.dirname(out), scriptFile), "utf8");
    const browserSandbox = { console, TextEncoder, TextDecoder, btoa, atob };
    browserSandbox.window = browserSandbox;
    vm.runInContext(appCode, vm.createContext(browserSandbox));
    const browserPage = browserSandbox.AgyPageLogic;
    const browserShare = browserPage.buildShareUrl(
      {
        ...defaultConfig(),
        theme: "dark-ocean",
        widgets: [{ id: "model" }, { id: "customText", text: "🚀 Bar" }],
      },
      "https://agy-powerline.com/configure/"
    );
    const browserDecoded = browserPage.decodeConfig(browserShare.hash);
    record(
      "built configurator script encodes compact share links and decodes them in a browser environment without Buffer",
      browserShare.url.startsWith("https://agy-powerline.com/configure/#") &&
        !browserShare.tooLong &&
        browserDecoded.theme === "dark-ocean" &&
        browserDecoded.widgets[1]?.text === "🚀 Bar" &&
        browserPage.encodeConfig(defaultConfig()) === "e30"
    );

    // Widget operations
    let widgets = [{ id: "model" }, { id: "git" }];
    widgets = page.addWidget(widgets, "sessionTime", 0);
    const addedOk = widgets.length === 3 && widgets[1].id === "sessionTime";
    widgets = page.moveWidget(widgets, 1, 0);
    const movedOk = widgets[0].id === "sessionTime";
    widgets = page.removeWidget(widgets, 0);
    const removedOk = widgets.length === 2 && widgets[0].id === "model";
    widgets = page.updateWidget(widgets, 0, { short: true });
    const updatedOk = widgets[0].short === true;

    record(
      "widget manipulation functions add, move, remove and update widgets correctly",
      addedOk && movedOk && removedOk && updatedOk
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

module.exports = { run };
