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
const { droppedSettings, widgetOptionIssues } = require("../../src/lib/config-check");
const { buildBrowserBundle } = require("../../scripts/configurator/bundle");
const page = require("../../scripts/configurator/page");
const { readyMadeConfigs } = require("../../scripts/configurator/build");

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

    // The ready-made configs of the statusline-configs guide load in place, as
    // same-page #links, so the page's hashchange handler applies them.
    const starters = readyMadeConfigs();
    const starterList = (html.match(/<ul class="starter-list"[\s\S]*?<\/ul>/) || [""])[0];
    const missingStarters = starters.filter(
      ({ hash }) => !starterList.includes(`<a href="${hash}">`)
    );
    record(
      "the configurator offers all 8 ready-made configs from the guide as in-page links",
      starters.length === 8 &&
        missingStarters.length === 0 &&
        starters.every(({ hash }) => page.decodeConfig(hash)) &&
        html.includes('<a href="/guides/statusline-configs/">'),
      `configs=${starters.length} missing=${missingStarters.map((c) => c.title).join(", ")}`
    );

    // The Copy JSON, Copy command and Copy share link buttons send one GA4
    // event each, naming only the button: never the config or the link.
    const template = fs.readFileSync(
      path.join(ROOT, "scripts", "configurator", "template.html"),
      "utf8"
    );
    const trackCalls = [...template.matchAll(/trackCopy\(([^)]*)\);/g)].map((m) => m[1]);
    record(
      "the configurator's copy buttons send only which button was used, and only with gtag",
      JSON.stringify(trackCalls) === JSON.stringify(['"json"', '"command"', '"share_link"']) &&
        /if \(typeof window\.gtag === "function"\) \{\s*window\.gtag\("event", "configurator_copy", \{ copy_type: copyType \}\);/.test(
          template
        ) &&
        (template.match(/gtag\(/g) || []).length === 1,
      JSON.stringify(trackCalls)
    );

    // On a phone the preview starts at the columns that fit, never below the
    // slider's minimum; a wide screen keeps 96.
    const fitSource = (template.match(/function fitWidthToScreen\(\) \{[\s\S]*?\n {8}\}\n/) || [
      "",
    ])[0];
    const fitWidth = (roomPx, charPx) => {
      const sandbox = {
        state: { width: 96 },
        widthSlider: { min: "30", value: "96" },
        widthVal: { textContent: "96 cols" },
        previewOutput: {
          parentElement: { clientWidth: roomPx + 32 },
          appendChild: () => {},
        },
        document: {
          createElement: () => ({
            style: {},
            remove: () => {},
            getBoundingClientRect: () => ({ width: 20 * charPx }),
          }),
        },
        getComputedStyle: () => ({ paddingLeft: "16px", paddingRight: "16px" }),
      };
      vm.runInNewContext(`${fitSource}\nfitWidthToScreen();`, sandbox);
      return [sandbox.state.width, sandbox.widthSlider.value, sandbox.widthVal.textContent];
    };
    // 7.6 px a column, as Chrome draws the preview: 290 px is a 390 px phone.
    const phone = fitSource ? fitWidth(290, 7.6) : [];
    const tiny = fitSource ? fitWidth(200, 7.6) : [];
    const desktop = fitSource ? fitWidth(1300, 7.6) : [];
    record(
      "the configurator preview starts at the width that fits the screen",
      JSON.stringify(phone) === JSON.stringify([38, "38", "38 cols"]) &&
        JSON.stringify(tiny) === JSON.stringify([30, "30", "30 cols"]) &&
        JSON.stringify(desktop) === JSON.stringify([96, "96", "96 cols"]) &&
        /min="30"/.test(template) &&
        /setupEvents\(\);\s*fitWidthToScreen\(\);\s*loadFromHash\(/.test(template),
      JSON.stringify({ phone, tiny, desktop })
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

    // With no config in its link, the configurator opens on a fuller bar than
    // the install default; "Reset defaults" still returns to defaultConfig().
    const starting = page.startingConfig();
    const startingTemplate = fs.readFileSync(
      path.join(ROOT, "scripts", "configurator", "template.html"),
      "utf8"
    );
    const resetHandler = (startingTemplate.match(
      /getElementById\("resetConfigBtn"\)[\s\S]*?\}\);/
    ) || [""])[0];
    record(
      "the configurator opens on its starting bar, and Reset defaults returns to the install default",
      starting.theme === "dark-neon" &&
        starting.layout === "classic" &&
        starting.widgets.filter((w) => w.id === "lineBreak").length === 2 &&
        droppedSettings(starting).length === 0 &&
        JSON.stringify(starting) !== JSON.stringify(defaultConfig()) &&
        /config: Page\.startingConfig\(\),/.test(startingTemplate) &&
        /state\.config = Agy\.defaultConfig\(\);/.test(resetHandler),
      JSON.stringify({ theme: starting.theme, dropped: droppedSettings(starting) })
    );

    const startingPreview = page.renderPreview(starting, {
      sampleKind: "normal",
      terminalWidth: 96,
      colorDepth: "truecolor",
    }).html;
    // The bar's RAM reads this machine's memory and its timers follow the clock,
    // so the build's numbers and spacing can differ from a render made now.
    const looseBar = (barHtml) => barHtml.replace(/\d+/g, "#").replace(/\s+/g, " ");
    record(
      "the configurator shows its starting bar before its script runs",
      /<div class="screen" id="previewOutput">\s*\S/.test(html) &&
        looseBar(html).includes(
          looseBar(`<div class="screen" id="previewOutput">${startingPreview}</div>`)
        ) &&
        html.includes(">dark-neon · dark terminal<")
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
    const defaultHashRaw = JSON.parse(
      Buffer.from(browserPage.encodeConfig(defaultConfig()), "base64url").toString("utf8")
    );
    record(
      "built configurator script encodes compact versioned share links and decodes them in a browser environment without Buffer",
      browserShare.url.startsWith("https://agy-powerline.com/configure/#") &&
        !browserShare.tooLong &&
        browserPage.MAX_SHARE_URL_LENGTH === 2000 &&
        browserDecoded.theme === "dark-ocean" &&
        browserDecoded.widgets[1]?.text === "🚀 Bar" &&
        Object.keys(defaultHashRaw).join(",") === "agyPowerline" &&
        typeof defaultHashRaw.agyPowerline?.version === "string"
    );

    // Configurator page escapes untrusted config strings (preventing <meta> /
    // <style> / attribute injection), preserves invalid hashes, and handles hashchange.
    const appInlineScript = inlineScripts.find((s) => s.includes("function renderActiveWidgets"));
    const makeEl = (id) => {
      const listeners = {};
      const attrs = {};
      return {
        id,
        value: "",
        checked: false,
        hidden: false,
        tabIndex: 0,
        innerHTML: "",
        textContent: "",
        style: {},
        clientWidth: 0,
        classList: { add() {}, remove() {} },
        appendChild() {},
        remove() {},
        getBoundingClientRect: () => ({ width: 0 }),
        get parentElement() {
          return makeEl("parent");
        },
        setAttribute(k, v) {
          attrs[k] = String(v);
        },
        getAttribute(k) {
          return attrs[k] ?? null;
        },
        addEventListener(type, fn) {
          (listeners[type] = listeners[type] || []).push(fn);
        },
        dispatch(type, evt = {}) {
          (listeners[type] || []).forEach((fn) => fn(evt));
        },
      };
    };
    const elements = new Map();
    const getEl = (id) => {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    };
    const maliciousHash =
      "#" +
      Buffer.from(
        JSON.stringify({
          widgets: [
            {
              id: "customText",
              text: '<meta http-equiv="refresh" content="0;url=https://evil.example"><style>body{display:none}</style>"quoted"',
            },
            {
              id: "exec",
              cmd: '<img src=x onerror=alert(1)> && echo "hi"',
            },
          ],
        }),
        "utf8"
      ).toString("base64url");
    const replacedHashes = [];
    const copiedTexts = [];
    const winListeners = {};
    const pageSandbox = {
      console,
      TextEncoder,
      TextDecoder,
      btoa,
      atob,
      setTimeout: () => 0,
      navigator: {
        clipboard: {
          writeText: (text) => {
            copiedTexts.push(text);
            return Promise.resolve();
          },
        },
      },
      location: {
        href: `https://agy-powerline.com/configure/${maliciousHash}`,
        hash: maliciousHash,
      },
      history: {
        replaceState: (_s, _t, u) => replacedHashes.push(u),
      },
      addEventListener: (type, fn) => {
        (winListeners[type] = winListeners[type] || []).push(fn);
      },
      getComputedStyle: () => ({}),
      document: {
        getElementById: getEl,
        querySelectorAll: () => [],
        createElement: () => makeEl("tmp"),
      },
    };
    pageSandbox.window = pageSandbox;
    const pageCtx = vm.createContext(pageSandbox);
    vm.runInContext(appCode, pageCtx);
    vm.runInContext(appInlineScript, pageCtx);

    const activeHtml = getEl("activeWidgetsList").innerHTML;
    // Open options drawer on widget 0 (customText) and verify value="..." is escaped.
    getEl("activeWidgetsList").dispatch("click", {
      target: {
        closest: (sel) => (sel === ".btn-opt" ? { getAttribute: () => "0" } : null),
      },
    });
    const drawerHtml = getEl("activeWidgetsList").innerHTML;
    // Paste config with malicious unknown widget/setting key and check pasteFeedback escapes it.
    getEl("pasteInput").value = JSON.stringify({
      '<meta http-equiv="refresh" content="0">': 1,
      widgets: [{ id: "<style>body{display:none}</style>" }],
    });
    getEl("loadPastedBtn").dispatch("click");
    const pasteHtml = getEl("pasteFeedback").innerHTML;

    // Trigger hashchange with an invalid hash: must show #hashError and NOT overwrite location.hash.
    const replaceCountBeforeBad = replacedHashes.length;
    pageSandbox.location.hash = "#!!!truncated-bad-hash";
    pageSandbox.location.href = "https://agy-powerline.com/configure/#!!!truncated-bad-hash";
    (winListeners.hashchange || []).forEach((fn) => fn());
    const badHashPreserved =
      replacedHashes.length === replaceCountBeforeBad &&
      getEl("hashError").style.display === "block" &&
      getEl("hashError").textContent.length > 0;

    // Trigger hashchange with a valid second link (with query params): must load it,
    // hide #hashError, and set #applyCmdCode to the canonical agy-powerline.com command.
    const secondHash = "#" + page.encodeConfig({ ...defaultConfig(), theme: "dark-nord" });
    pageSandbox.location.hash = secondHash;
    pageSandbox.location.href = `http://localhost:4174/configure/?utm_source=x${secondHash}`;
    (winListeners.hashchange || []).forEach((fn) => fn());
    const secondHashLoaded =
      getEl("themeSelect").value === "dark-nord" && getEl("hashError").style.display === "none";
    const expectedLiveCmd = `npx agy-powerline import "https://agy-powerline.com/configure/${secondHash}"`;
    const liveCmdText = getEl("applyCmdCode").textContent;
    getEl("copyCmdBtn").dispatch("click");
    const copiedLiveCmd = copiedTexts[copiedTexts.length - 1];

    // Oversized config (> 2000 chars) falls back to statusline.config.json in #applyCmdCode.
    const hugeHash = "#" + page.encodeConfig(bigConfig);
    pageSandbox.location.hash = hugeHash;
    pageSandbox.location.href = `https://agy-powerline.com/configure/${hugeHash}`;
    (winListeners.hashchange || []).forEach((fn) => fn());
    const fallbackCmdText = getEl("applyCmdCode").textContent;

    record(
      "configurator escapes untrusted markup/attributes from share links and pasted JSON",
      !/<meta\b/i.test(activeHtml) &&
        !/<style\b/i.test(activeHtml) &&
        !/<img\b/i.test(activeHtml) &&
        activeHtml.includes("&lt;meta http-equiv=&quot;refresh&quot;") &&
        !/<meta\b/i.test(drawerHtml) &&
        drawerHtml.includes("&quot;quoted&quot;") &&
        !/<meta\b/i.test(pasteHtml) &&
        !/<style\b/i.test(pasteHtml) &&
        pasteHtml.includes("&lt;style&gt;"),
      `active=${activeHtml.slice(0, 120)}`
    );
    record(
      "configurator shows an error without overwriting an invalid hash, and loads new links on hashchange",
      badHashPreserved && secondHashLoaded,
      `badHashPreserved=${badHashPreserved} secondHashLoaded=${secondHashLoaded}`
    );
    record(
      "configurator updates Apply in your terminal to the canonical share link command and falls back when over 2000 chars",
      liveCmdText === expectedLiveCmd &&
        copiedLiveCmd === expectedLiveCmd &&
        fallbackCmdText === "npx agy-powerline import statusline.config.json",
      `live=${liveCmdText} fallback=${fallbackCmdText}`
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

    // A <select> only carries strings, while widget option values are typed.
    // Picking a numeric option must store the number the field was built with,
    // or share links and doctor see "512000" instead of 512000.
    const budgetHash =
      "#" +
      page.encodeConfig({
        widgets: [{ id: "context", contextBudget: 512000 }],
      });
    pageSandbox.location.hash = budgetHash;
    pageSandbox.location.href = `https://agy-powerline.com/configure/${budgetHash}`;
    (winListeners.hashchange || []).forEach((fn) => fn());
    const budgetList = getEl("activeWidgetsList");
    budgetList.dispatch("click", {
      target: { closest: (sel) => (sel === ".btn-opt" ? { getAttribute: () => "0" } : null) },
    });
    const budgetDrawer = budgetList.innerHTML;
    const pickOption = (key, value) =>
      budgetList.dispatch("change", {
        target: {
          tagName: "SELECT",
          type: "select-one",
          value,
          getAttribute: (name) => (name === "data-idx" ? "0" : name === "data-key" ? key : null),
        },
      });
    const storedWidget = () =>
      JSON.parse(getEl("configJson").textContent).widgets.find((w) => w.id === "context");

    pickOption("contextBudget", "256000");
    const budgetPicked = storedWidget();
    pickOption("compactionLimit", "256000");
    const ceilingPicked = storedWidget();
    pickOption("contextBudget", "");
    const budgetCleared = storedWidget();
    pickOption("contextBudget", "512000");
    const budgetRestored = storedWidget();

    const sharedBudget = page.buildShareUrl(
      JSON.parse(getEl("configJson").textContent),
      "https://agy-powerline.com/configure/"
    );
    const decodedBudget = page.decodeConfig(sharedBudget.hash);
    const decodedWidget = decodedBudget?.widgets?.find((w) => w.id === "context");

    record(
      "the configurator's widget selects store typed numbers and leave an unset option out",
      budgetDrawer.includes('value="512000" selected') &&
        budgetPicked.contextBudget === 256000 &&
        ceilingPicked.compactionLimit === 256000 &&
        budgetCleared.contextBudget === undefined &&
        budgetRestored.contextBudget === 512000 &&
        getEl("shareUrlInput").value.includes("https://agy-powerline.com/configure/#"),
      JSON.stringify({ budgetPicked, ceilingPicked, budgetCleared, budgetRestored })
    );
    record(
      "a numeric widget option picked in the configurator survives the share link and passes doctor",
      decodedWidget?.contextBudget === 512000 &&
        decodedWidget?.compactionLimit === 256000 &&
        widgetOptionIssues(decodedBudget).length === 0,
      JSON.stringify({ decodedWidget, issues: decodedBudget && widgetOptionIssues(decodedBudget) })
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

module.exports = { run };
