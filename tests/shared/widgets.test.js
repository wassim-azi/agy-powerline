// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { LAYOUT_ORDER, PRESETS, PRESET_ORDER, applyPreset } = require("../../src/lib/config");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { record } = require("../helpers");
const { renderStatusline, defaultConfig, sampleData, BLINK } = require("../../src/lib/shared");
const { extractSession } = require("../../src/lib/session");
const {
  shortModelName,
  shortSessionId,
  shouldBlink,
  resolveQuotaThresholds,
  limitWidth,
  isValidMaxWidth,
  shortenPath,
  fishPath,
  fishBranch,
  isValidDepth,
  visibleWidth,
  charWidth,
  splitGraphemes,
  cutToWidth,
  clipText,
  pathLinkUrl,
  formatTokens,
  budgetLevel,
} = require("../../src/lib/formatters");
const {
  droppedSettings,
  overageIssues,
  widgetOptionIssues,
} = require("../../src/lib/config-check");
const { remotePageUrl } = require("../../src/lib/links");
const { ansiToHtml } = require("../../scripts/site/ansi");
const { buildCustomTheme, THEMES } = require("../../src/lib/themes");
const { buildSegment } = require("../../src/lib/layouts/pills");
const { buildLinesSegment, deriveLinesPalette } = require("../../src/lib/layouts/lines");
const {
  editFields: widgetEditFields,
  MAX_WIDTH_WIDGETS,
  stepNumberField,
} = require("../../src/lib/widget-options");
const {
  isVisibilityThreshold,
  isValidCompactionLimit,
  hiddenByThreshold,
  WIDGET_TAGS,
} = require("../../src/lib/widget-style");
const { WIDGET_DEFINITIONS, VALID_WIDGET_IDS, DROP_ORDER } = require("../../src/lib/widgets");
const {
  WIDGET_CATALOG,
  WIDGET_CATEGORIES,
  WIDGET_CATEGORY_ORDER,
  widgetCategory,
} = require("../../src/lib/catalog");
const { RUNTIME_FILES } = require("../../src/lib/paths");
const { buildConfigSchema } = require("../../scripts/site/config-schema");
const { SUPPORTED_LANGUAGES, t } = require("../../src/lib/i18n");

const strip = (text) => text.replace(/\x1b\[[0-9;]*m/g, "");
const fixture = (name) =>
  JSON.parse(fs.readFileSync(path.join(__dirname, "..", "fixtures", name), "utf8"));

function render(data, widgets, options = {}) {
  return strip(
    renderStatusline(
      { ...data, terminal_width: options.width ?? 0 },
      {
        ...defaultConfig(),
        layout: options.layout || "pills",
        ascii: options.ascii,
        widgets,
        ...(options.language ? { language: options.language } : {}),
        ...(options.clock ? { clock: options.clock } : {}),
        ...(options.emojis !== undefined ? { emojis: options.emojis } : {}),
        ...(options.compactLabels !== undefined ? { compactLabels: options.compactLabels } : {}),
        ...(options.minimalist !== undefined ? { minimalist: options.minimalist } : {}),
      },
      { color: options.color || "none", ...(options.env ? { env: options.env } : {}) }
    )
  );
}

function withPlatform(platform, wsl, fn) {
  const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform");
  const previousWsl = process.env.WSL_DISTRO_NAME;
  const readFileSync = fs.readFileSync;

  Object.defineProperty(process, "platform", { ...platformDescriptor, value: platform });
  if (wsl) {
    process.env.WSL_DISTRO_NAME = "Ubuntu";
  } else {
    delete process.env.WSL_DISTRO_NAME;
  }
  fs.readFileSync = function (file, ...args) {
    if (file === "/proc/version") {
      return "Linux version";
    }
    return readFileSync.call(fs, file, ...args);
  };

  try {
    return fn();
  } finally {
    Object.defineProperty(process, "platform", platformDescriptor);
    if (previousWsl === undefined) {
      delete process.env.WSL_DISTRO_NAME;
    } else {
      process.env.WSL_DISTRO_NAME = previousWsl;
    }
    fs.readFileSync = readFileSync;
  }
}

async function run() {
  testTightestQuota();
  testWidgetThresholds();
  testContextCompactionLimit();
  testSplitTokens();
  testShortModel();
  testOneFormPerSetting();
  testTasks();
  testMode();
  testClock();
  testTitle();
  testWidgetWidthAndDepth();
  testOsWidget();
  testHost();
  testCustomLabelAndIcon();
  testAntigravityLatestPayloadFields();
  testEnvWidget();
  testOsc8Links();
  testCacheHitColdWarn();
  testSessionIdWidget();
  testWidgetRegistryInvariants();
}

function testWidgetRegistryInvariants() {
  const ids = WIDGET_DEFINITIONS.map((def) => def.id);
  const nonLayout = WIDGET_DEFINITIONS.filter((def) => !def.layoutHelper);
  const uniqueDropPriorities = new Set(nonLayout.map((def) => def.dropPriority));
  const everyRendererPresent = nonLayout.every((def) => typeof def.render === "function");
  const everyTaggedExceptExec = nonLayout
    .filter((def) => def.id !== "exec")
    .every((def) => Boolean(WIDGET_TAGS[def.id]));
  const categoryKeys = Object.keys(WIDGET_CATEGORIES);
  const everyWidgetCategorized =
    categoryKeys.length === ids.length &&
    ids.every((id) => WIDGET_CATEGORY_ORDER.includes(widgetCategory(id)));

  record(
    "unified widget registry stays consistent with catalog, categories, drop order, tags, and RUNTIME_FILES",
    ids.length === VALID_WIDGET_IDS.size &&
      WIDGET_CATALOG.length === ids.length &&
      everyWidgetCategorized &&
      DROP_ORDER.length === nonLayout.length &&
      uniqueDropPriorities.size === nonLayout.length &&
      everyRendererPresent &&
      everyTaggedExceptExec &&
      RUNTIME_FILES.includes("widgets.js"),
    JSON.stringify({
      defs: ids.length,
      valid: VALID_WIDGET_IDS.size,
      catalog: WIDGET_CATALOG.length,
      categories: categoryKeys.length,
      everyWidgetCategorized,
      dropOrder: DROP_ORDER.length,
      nonLayout: nonLayout.length,
      uniqueDrops: uniqueDropPriorities.size,
      everyRendererPresent,
      everyTaggedExceptExec,
    })
  );
}

function testCustomLabelAndIcon() {
  const real = fixture("antigravity-1.3.0.json");
  const count = (text, part) => text.split(part).length - 1;

  for (const layout of LAYOUT_ORDER) {
    const custom = render(real, [{ id: "fiveHourPct", label: "Quota", icon: "🔋" }], { layout });
    record(
      `${layout} a widget shows its own label and icon`,
      /🔋 Quota: \d/.test(custom) && !/⏳|5h:/.test(custom),
      custom
    );
    const ascii = render(real, [{ id: "fiveHourPct", label: "Quota", icon: "🔋" }], {
      layout,
      ascii: true,
    });
    record(
      `${layout} ASCII mode keeps the label and drops the icon`,
      /Quota: \d/.test(ascii) && !/[^\x00-\x7f]/.test(ascii),
      ascii
    );
    const noName = render(real, [{ id: "fiveHourPct", label: "" }], { layout });
    const noIcon = render(real, [{ id: "fiveHourPct", icon: "" }], { layout });
    record(
      `${layout} an empty label or icon removes it`,
      /⏳ \d/.test(noName) && !/5h:/.test(noName) && /^\W*5h: \d/.test(noIcon.trim()),
      `${noName} | ${noIcon}`
    );
    const iconOnly = render(real, [{ id: "model", label: "Brain" }], { layout });
    record(
      `${layout} an icon-only widget shows a custom label`,
      /🤖 Brain: Gemini/.test(iconOnly),
      iconOnly
    );
    const raw = render(real, [{ id: "fiveHourPct", label: "Quota", icon: "🔋", raw: true }], {
      layout,
    });
    record(
      `${layout} raw mode hides a custom label and icon`,
      !/Quota|🔋/.test(raw) && /\d/.test(raw),
      raw
    );
  }

  const dirty = render(real, [{ id: "fiveHourPct", label: "Qu\u001b[31mota\u0007" }]);
  record(
    "control characters in a label are stripped",
    /Quota: /.test(dirty) && !dirty.includes("\u0007"),
    JSON.stringify(dirty)
  );
  const long = render(real, [{ id: "fiveHourPct", label: "x".repeat(40) }]);
  const longAscii = render(real, [{ id: "fiveHourPct", label: "x".repeat(40) }], { ascii: true });
  record(
    "a 40-character label is cut to 20 columns",
    long.includes(`${"x".repeat(19)}…: `) &&
      !long.includes("x".repeat(20)) &&
      longAscii.includes(`${"x".repeat(17)}...: `),
    `${long} | ${longAscii}`
  );
  const wide = render(real, [{ id: "fiveHourPct", icon: "🔋🔋" }]);
  record(
    "an icon wider than 2 columns is ignored",
    /⏳ 5h: /.test(wide) && !wide.includes("🔋"),
    wide
  );
  // os passes its own icon per system, like the state icons do.
  const state = withPlatform("darwin", false, () => render(real, [{ id: "os", icon: "🧪" }]));
  record(
    "a custom icon wins over a per-state icon",
    /🧪 macOS/.test(state) && !/🍎/.test(state),
    state
  );

  // exec and customText keep their own options and draw them once.
  for (const layout of LAYOUT_ORDER) {
    const exec = render(real, [{ id: "exec", cmd: "echo hi", label: "Node", icon: "⚙" }], {
      layout,
    });
    record(
      `${layout} exec draws its own label and icon once`,
      count(exec, "Node") === 1 && count(exec, "⚙") === 1 && /⚙ Node: \[cmd\]/.test(exec),
      exec
    );
    const badge = render(real, [{ id: "customText", text: "Prod" }], { layout });
    record(`${layout} customText renders as before`, /🏷️ Prod/.test(badge), badge);
  }
}

function testOsWidget() {
  const data = fixture("antigravity-1.3.0.json");
  const widgets = [{ id: "os" }];
  const platforms = [
    ["win32", false, "Windows", "🪟"],
    ["darwin", false, "macOS", "🍎"],
    ["linux", false, "Linux", "🐧"],
    ["linux", true, "WSL", "🐧"],
    ["freebsd", false, "FreeBSD", "💻"],
    ["haiku", false, "haiku", "💻"],
  ];
  const icons = ["🪟", "🍎", "🐧", "💻"];

  for (const [platform, wsl, name, icon] of platforms) {
    withPlatform(platform, wsl, () => {
      for (const layout of LAYOUT_ORDER) {
        const output = render(data, widgets, { layout });
        record(`${layout} os widget shows ${name}`, output.includes(`${icon} ${name}`), output);

        const asciiOutput = render(data, widgets, { layout, ascii: true });
        record(
          `${layout} os widget shows ${name} without emoji in ASCII mode`,
          asciiOutput.includes(name) &&
            icons.every((candidate) => !asciiOutput.includes(candidate)),
          asciiOutput
        );
      }
    });
  }
}

function testHost() {
  const previous = {
    hostname: os.hostname,
    userInfo: os.userInfo,
    user: process.env.USER,
    username: process.env.USERNAME,
  };
  const widgets = [{ id: "host" }];
  const payload = fixture("antigravity-1.3.0.json");
  record("host stays opt-in", !defaultConfig().widgets.some((widget) => widget.id === "host"));

  try {
    // Without a host widget, a refresh asks the OS for neither name.
    let lookups = 0;
    os.hostname = () => {
      lookups++;
      return "devbox";
    };
    os.userInfo = () => {
      lookups++;
      return { username: "alex" };
    };
    render(payload, [{ id: "model" }]);
    record(
      "a bar without host does not look up the user or hostname",
      lookups === 0,
      String(lookups)
    );

    os.hostname = () => "devbox.example.test";
    os.userInfo = () => ({ username: "alex" });
    delete process.env.USER;
    delete process.env.USERNAME;

    for (const layout of LAYOUT_ORDER) {
      const output = render(payload, widgets, { layout });
      record(
        `${layout} host shows the user and short hostname`,
        /alex@devbox/.test(output) && !/example\.test/.test(output),
        output
      );
    }

    os.userInfo = () => {
      throw new Error("no passwd entry");
    };
    process.env.USER = "shell-user";
    record(
      "host falls back to USER when userInfo throws",
      /shell-user@devbox/.test(render(payload, widgets))
    );

    process.env.USER = "";
    process.env.USERNAME = "windows-user";
    record(
      "host falls back to USERNAME when USER is empty",
      /windows-user@devbox/.test(render(payload, widgets))
    );

    delete process.env.USER;
    delete process.env.USERNAME;
    const hostOnly = render(payload, widgets);
    record(
      "host shows only the hostname when no username is available",
      /devbox/.test(hostOnly) && !/@/.test(hostOnly)
    );

    os.hostname = () => {
      throw new Error("hostname unavailable");
    };
    record(
      "host hides when the OS cannot provide a hostname",
      render(payload, widgets).trim() === ""
    );

    os.hostname = () => "devbox.example.test";
    os.userInfo = () => ({ username: "alex" });
    const ascii = render(payload, widgets, { ascii: true });
    record(
      "host renders without non-ASCII characters in ASCII mode",
      ascii.includes("Host: alex@devbox") && !/[^\x00-\x7f]/.test(ascii),
      ascii
    );

    os.userInfo = () => ({ username: "al\u001b[31mex" });
    os.hostname = () => "devbox\u0007.example.test";
    const clean = renderStatusline(payload, { ...defaultConfig(), widgets }, { color: "none" });
    record(
      "host strips terminal control characters from OS values",
      /alex@devbox/.test(clean) && !clean.includes("\u001b[31m") && !clean.includes("\u0007"),
      JSON.stringify(clean)
    );
  } finally {
    os.hostname = previous.hostname;
    os.userInfo = previous.userInfo;
    if (previous.user === undefined) {
      delete process.env.USER;
    } else {
      process.env.USER = previous.user;
    }
    if (previous.username === undefined) {
      delete process.env.USERNAME;
    } else {
      process.env.USERNAME = previous.username;
    }
  }
}

function testTitle() {
  const real = fixture("antigravity-1.3.3-title.json");
  const title = [{ id: "title" }];

  record("title shows the conversation title", /💬 hello /.test(render(real, title)));
  record(
    "lines title shows the conversation title",
    /💬 hello/.test(render(real, title, { layout: "lines" }))
  );

  const long = renderStatusline(
    {
      ...real,
      terminal_width: 0,
      conversation_title: "Refactor the auth\nmiddleware and add \u001b[31mtests for it",
    },
    { ...defaultConfig(), widgets: title },
    { color: "none" }
  );
  record(
    "title is one line without escape sequences, cut to 30 columns",
    /💬 Refactor the auth middleware… /.test(long) && !long.includes("\u001b[31m"),
    JSON.stringify(long)
  );
  record(
    "ASCII title ends a cut with three dots",
    /Refactor the auth middlewar\.\.\. /.test(
      render({ ...real, conversation_title: "Refactor the auth middleware and more" }, title, {
        ascii: true,
      })
    )
  );

  const untitled = { ...real };
  delete untitled.conversation_title;
  record("title hides until the conversation has one", !/💬/.test(render(untitled, title)));
}

function testWidgetWidthAndDepth() {
  const paths = [
    { path: "~/a/b/c/d", shown: "~/…/c/d", ascii: "~/.../c/d" },
    { path: "C:\\x\\y\\z", shown: "C:\\…\\y\\z", ascii: "C:\\...\\y\\z" },
    { path: "/a/b", shown: "/a/b", ascii: "/a/b" },
    { path: "~", shown: "~", ascii: "~" },
    {
      path: "\\\\server\\share\\a\\b\\c",
      shown: "\\\\server\\share\\…\\b\\c",
      ascii: "\\\\server\\share\\...\\b\\c",
    },
  ];
  for (const layout of LAYOUT_ORDER) {
    for (const ascii of [false, true]) {
      for (const { path: cwd, shown, ascii: asciiShown } of paths) {
        const expected = ascii ? asciiShown : shown;
        const output = render(
          { ...fixture("antigravity-1.3.0.json"), cwd },
          [{ id: "cwd", depth: 2 }],
          { layout, ascii }
        );
        record(
          `${layout} cwd depth shortens ${cwd}`,
          output.includes(expected) && (!ascii || !/[^\x00-\x7f]/.test(output)),
          output
        );
      }
    }
  }

  const value = "abcdefghijklmnop";
  const widthWidgets = [
    {
      widget: { id: "cwd", maxWidth: 8 },
      data: { cwd: `/${value}` },
      shown: "/abcdef…",
      ascii: "/abcd...",
    },
    {
      widget: { id: "project", maxWidth: 8 },
      data: { workspace: { project_dir: `/root/${value}` } },
      shown: "abcdefg…",
      ascii: "abcde...",
    },
    {
      widget: { id: "git", maxWidth: 8 },
      data: { vcs: { type: "git", branch: value, dirty: true, ahead: 2, behind: 1 } },
      shown: "abcdefg…",
      ascii: "abcde...",
    },
    {
      widget: { id: "title", maxWidth: 8 },
      data: { conversation_title: value },
      shown: "abcdefg…",
      ascii: "abcde...",
    },
    {
      widget: { id: "model", maxWidth: 8 },
      data: { model: { display_name: value } },
      shown: "abcdefg…",
      ascii: "abcde...",
    },
    {
      widget: { id: "customText", text: value, maxWidth: 8 },
      data: {},
      shown: "abcdefg…",
      ascii: "abcde...",
    },
  ];
  for (const layout of LAYOUT_ORDER) {
    for (const { widget, data, shown, ascii: asciiShown } of widthWidgets) {
      const base = { ...fixture("antigravity-1.3.0.json"), ...data };
      for (const ascii of [false, true]) {
        const expected = ascii ? asciiShown : shown;
        const output = render(base, [widget], { layout, ascii });
        record(
          `${layout} ${widget.id} maxWidth clips to ${expected}`,
          output.includes(expected) && (!ascii || !/[^\x00-\x7f]/.test(output)),
          output
        );
      }
      for (const invalid of [0, -1, "5", 1e9, null]) {
        const output = render(base, [{ ...widget, maxWidth: invalid }], { layout });
        const unchanged = render(base, [{ ...widget, maxWidth: undefined }], { layout });
        record(
          `${layout} ${widget.id} ignores invalid maxWidth ${String(invalid)}`,
          output === unchanged
        );
      }
    }
  }

  record(
    "cwd depth keeps a //server/share root written with forward slashes",
    shortenPath("//server/share/a/b/c", 2) === "//server/share/…/b/c" &&
      shortenPath("//server/share/a/b/c", 2, true) === "//server/share/.../b/c"
  );

  const invalidDepths = [0, -1, "2", 1e9, null];
  for (const layout of LAYOUT_ORDER) {
    const base = { ...fixture("antigravity-1.3.0.json"), cwd: "/a/b/c/d" };
    const original = render(base, [{ id: "cwd" }], { layout });
    for (const depth of invalidDepths) {
      record(
        `${layout} cwd ignores invalid depth ${String(depth)}`,
        render(base, [{ id: "cwd", depth }], { layout }) === original
      );
    }
  }

  for (const layout of LAYOUT_ORDER) {
    const data = {
      ...fixture("antigravity-1.3.0.json"),
      cwd: "/very/long/folders/with/a/name-that-will-not-fit",
    };
    const output = render(data, [{ id: "cwd", depth: 2, maxWidth: 10 }, { id: "model" }], {
      layout,
      width: 40,
    });
    record(
      `${layout} cwd maxWidth applies before terminal fitting`,
      visibleWidth(output) <= 40 && output.includes("…") && /Gemini/.test(output),
      output
    );
  }

  record(
    "fishPath abbreviates parent folders, keeps hidden-dir dots, preserves emoji/graphemes and UNC/drive roots, and composes with depth",
    fishPath("~/Documents/repos/.gemini/agy-powerline") === "~/D/r/.g/agy-powerline" &&
      fishPath("~/Documents/repos/agy-powerline", 2) === "~/D/repos/agy-powerline" &&
      fishPath("/usr/local/bin") === "/u/l/bin" &&
      fishPath("C:\\Users\\wassim\\projects\\app") === "C:\\U\\w\\p\\app" &&
      fishPath("\\\\server\\share\\alpha\\beta\\gamma") === "\\\\server\\share\\a\\b\\gamma" &&
      fishPath("//server/share/alpha/beta/gamma") === "//server/share/a/b/gamma" &&
      fishPath("~/🚀-launch/👩‍💻-work/app") === "~/🚀/👩‍💻/app" &&
      fishPath("~/e\u0301clair/sub") === "~/e\u0301/sub" &&
      fishPath("~/only-one") === "~/only-one" &&
      fishPath("~") === "~" &&
      fishPath("/") === "/"
  );

  record(
    "fishBranch abbreviates slash-separated prefixes and preserves emoji/dot prefixes",
    fishBranch("feature/auth/oauth-login") === "f/a/oauth-login" &&
      fishBranch("fix/🚀-ui/button") === "f/🚀/button" &&
      fishBranch(".github/workflows/ci") === ".g/w/ci" &&
      fishBranch("main") === "main"
  );

  for (const layout of LAYOUT_ORDER) {
    const cwdData = {
      ...fixture("antigravity-1.3.0.json"),
      cwd: "/Users/someone/Documents/repos/.gemini/agy-powerline",
    };
    const fishCwd = render(cwdData, [{ id: "cwd", fish: true }], { layout });
    const fishDepthCwd = render(cwdData, [{ id: "cwd", fish: true, depth: 2 }], { layout });
    const gitData = {
      ...fixture("antigravity-1.3.0.json"),
      vcs: { type: "git", branch: "feature/auth/oauth-login", dirty: true },
    };
    const fishGit = render(gitData, [{ id: "git", fish: true }], { layout });
    const fishGitCapped = render(gitData, [{ id: "git", fish: true, maxWidth: 10 }], { layout });
    record(
      `${layout} renders fish: true for cwd and git without disturbing dirty markers`,
      fishCwd.includes("/U/s/D/r/.g/agy-powerline") &&
        fishDepthCwd.includes("/U/s/D/r/.gemini/agy-powerline") &&
        fishGit.includes("f/a/oauth-login") &&
        (layout === "pills" ? fishGit.includes("●") : fishGit.includes("*")) &&
        fishGitCapped.includes("f/a/oauth…"),
      `${fishCwd} | ${fishDepthCwd} | ${fishGit} | ${fishGitCapped}`
    );
  }

  const cwdFishField = widgetEditFields({ id: "cwd" }).find((f) => f.key === "fish");
  const gitFishField = widgetEditFields({ id: "git" }).find((f) => f.key === "fish");
  record(
    "configure editFields exposes fish toggle for cwd and git",
    Boolean(cwdFishField && gitFishField && cwdFishField.show(true) === "on")
  );

  const cjk = limitWidth("A猫BC", { maxWidth: 4 });
  const cjkAscii = limitWidth("A猫BC", { maxWidth: 4 }, true);
  const emoji = limitWidth("A💾BCD", { maxWidth: 5 });
  const emojiAscii = limitWidth("A💾BCDE", { maxWidth: 6 }, true);
  const colored = limitWidth("\x1b[31mabcdefghijkl\x1b[0m", { maxWidth: 8 });
  record(
    "maxWidth counts CJK and emoji as two columns in Unicode and ASCII modes",
    cjk === "A猫…" &&
      cjkAscii === "A..." &&
      emoji === "A💾B…" &&
      emojiAscii === "A💾..." &&
      visibleWidth(cjk) === 4 &&
      visibleWidth(emoji) === 5 &&
      colored === "\x1b[31mabcdefg…\x1b[0m" &&
      visibleWidth(colored) === 8
  );

  const zeroWidth = [
    0x061c, 0x180b, 0x180e, 0x180f, 0x200b, 0x200c, 0x200e, 0x200f, 0x2060, 0x2064, 0x206f, 0xfeff,
    0xe0001, 0xe0067, 0xe007f, 0xe0100, 0xe01ef,
  ];
  record(
    "charWidth counts invisible format characters as zero columns",
    zeroWidth.every((code) => charWidth(code) === 0) &&
      visibleWidth("a\u200bb\u200ec\u200fd\u061ce\ufefff\u2060g") === 7 &&
      visibleWidth("葛\u{e0100}") === 2 &&
      // Drawn by terminals: soft hyphen, narrow no-break space (Intl times).
      charWidth(0x00ad) === 1 &&
      charWidth(0x202f) === 1 &&
      limitWidth("ab\u200bcdef", { maxWidth: 5 }) === "ab\u200bcd…"
  );

  const coder = "👩\u200d💻";
  const family = "👨\u200d👩\u200d👧\u200d👦";
  record(
    "visibleWidth counts emoji sequences and accented letters as one character",
    visibleWidth(coder) === 2 &&
      visibleWidth(family) === 2 &&
      visibleWidth("🇫🇷") === 2 &&
      visibleWidth("👍🏽") === 2 &&
      visibleWidth("❤️") === 2 &&
      visibleWidth("▶️") === 2 &&
      visibleWidth("1️⃣") === 2 &&
      visibleWidth("e\u0301") === 1 &&
      visibleWidth("a\u200db") === 2 &&
      visibleWidth(`\x1b[31m🇫🇷${coder}\x1b[0m`) === 4
  );

  record(
    "splitGraphemes keeps emoji sequences, flags, accents and Hangul jamo whole",
    JSON.stringify(splitGraphemes(`a${coder}🇫🇷🇩🇪👍🏽e\u0301\u1100\u1161\u11a8${family}`)) ===
      JSON.stringify(["a", coder, "🇫🇷", "🇩🇪", "👍🏽", "e\u0301", "\u1100\u1161\u11a8", family]) &&
      JSON.stringify(splitGraphemes("a\u200db🇫🇷🇩")) === JSON.stringify(["a\u200d", "b", "🇫🇷", "🇩"])
  );

  record(
    "clipText never splits a grapheme cluster or leaves a dangling joiner",
    clipText(`${coder}${coder}`, 3) === `${coder}…` &&
      clipText(`${family}${family}`, 3) === `${family}…` &&
      clipText("🇫🇷🇩🇪", 3) === "🇫🇷…" &&
      clipText("👍🏽👍🏽", 3) === "👍🏽…" &&
      clipText(`${coder}${coder}${coder}`, 5, true) === `${coder}...` &&
      clipText(`${coder}${coder}`, 3, true) === "..." &&
      clipText("e\u0301e\u0301e\u0301", 2) === "e\u0301…"
  );

  const url = "https://example.invalid";
  record(
    "clipText closes an open OSC 8 hyperlink before the ellipsis",
    clipText(`\x1b]8;;${url}\x07abcdef\x1b]8;;\x07`, 4) === `\x1b]8;;${url}\x07abc\x1b]8;;\x07…` &&
      clipText(`\x1b]8;;${url}\x1b\\abcdef\x1b]8;;\x1b\\`, 4) ===
        `\x1b]8;;${url}\x1b\\abc\x1b]8;;\x1b\\…` &&
      clipText(`\x1b]8;;${url}\x07ab\x1b]8;;\x07cdef`, 4) === `\x1b]8;;${url}\x07ab\x1b]8;;\x07c…`
  );

  const gitSession = {
    git: { branch: value, dirty: true, ahead: 2, behind: 1 },
    exceeds200k: false,
  };
  const gitWidget = { id: "git", maxWidth: 8 };
  const colors = THEMES["dark-aurora"].colors;
  for (const layout of LAYOUT_ORDER) {
    for (const ascii of [false, true]) {
      const output =
        layout === "pills"
          ? buildSegment("git", gitSession, colors, !ascii, ascii, gitWidget, { layout }).text
          : buildLinesSegment(
              "git",
              gitSession,
              deriveLinesPalette(colors),
              !ascii,
              ascii,
              gitWidget,
              { layout, widgets: [gitWidget] }
            );
      const branch = ascii ? "abcde..." : "abcdefg…";
      const marker = layout === "pills" ? (ascii ? `* ${branch}` : `● ${branch}`) : `${branch}*`;
      const sync = ascii ? "^2 v1" : "⇡2 ⇣1";
      record(
        `${layout} git maxWidth clips only the branch, keeping its marker and sync counts`,
        strip(output).includes(marker) && strip(output).includes(sync),
        strip(output)
      );
    }
  }

  // A memo that already holds the output stands in for running the command.
  const execWidget = { id: "exec", cmd: "echo hi", maxWidth: 4 };
  const ranSession = {
    execMode: "run",
    execMemo: { has: () => true, get: () => value, set: () => {} },
    exceeds200k: false,
  };
  for (const layout of LAYOUT_ORDER) {
    const preview = render(fixture("antigravity-1.3.0.json"), [execWidget], { layout });
    record(`${layout} exec maxWidth leaves the [cmd] preview whole`, preview.includes("[cmd]"));
    const ran =
      layout === "pills"
        ? buildSegment("exec", ranSession, colors, true, false, execWidget, { layout }).text
        : buildLinesSegment(
            "exec",
            ranSession,
            deriveLinesPalette(colors),
            true,
            false,
            execWidget,
            {
              layout,
              widgets: [execWidget],
            }
          );
    record(
      `${layout} exec maxWidth clips the command's output`,
      strip(ran).includes("abc…") && !strip(ran).includes(value),
      strip(ran)
    );
  }

  const validWidths = [4, 50, 200];
  const invalidWidths = [0, -1, "5", 1e9, null, NaN, Infinity];
  const validDepth = [1, 10];
  record(
    "maxWidth and depth validate only their documented integer ranges",
    validWidths.every(isValidMaxWidth) &&
      invalidWidths.every((width) => !isValidMaxWidth(width)) &&
      validDepth.every(isValidDepth) &&
      invalidDepths.every((depth) => !isValidDepth(depth)) &&
      invalidWidths.every((width) => limitWidth("value", { maxWidth: width }) === "value") &&
      shortenPath("~/a/b/c", 0) === "~/a/b/c"
  );

  const maxWidthIds = [
    "cwd",
    "project",
    "git",
    "title",
    "sessionId",
    "model",
    "agent",
    "customText",
    "exec",
    "env",
    "gitWorktree",
  ];
  const depthField = widgetEditFields({ id: "cwd" }).find(({ key }) => key === "depth");
  const maxWidthField = widgetEditFields({ id: "model" }).find(({ key }) => key === "maxWidth");
  const warnField = widgetEditFields({ id: "fiveHourBar" }).find(({ key }) => key === "warn");
  record(
    "configure exposes Folder depth and a bounded Max width control",
    JSON.stringify([...MAX_WIDTH_WIDGETS].sort()) === JSON.stringify([...maxWidthIds].sort()) &&
      JSON.stringify(depthField?.values) === JSON.stringify([undefined, 1, 2, 3, 4]) &&
      depthField.show(undefined) === "full path" &&
      depthField.show(0) === "full path" &&
      maxWidthField.number === 10 &&
      maxWidthField.step === 5 &&
      maxWidthField.min === 10 &&
      maxWidthField.max === 80 &&
      stepNumberField(maxWidthField, undefined, 1) === 15 &&
      stepNumberField(maxWidthField, 75, 1) === 80 &&
      stepNumberField(maxWidthField, 80, 1) === 80 &&
      stepNumberField(maxWidthField, 10, -1) === 10 &&
      stepNumberField(maxWidthField, "bad", 1) === 15 &&
      stepNumberField(warnField, 30, 1) === 35 &&
      maxWidthField.show(undefined) === "no limit" &&
      maxWidthField.show(201) === "no limit"
  );
}

function testMode() {
  const real = fixture("antigravity-1.3.3-modes.json");
  const mode = [{ id: "mode" }];

  record(
    "mode shows the approval mode and the Vim mode",
    /accept-edits, INSERT/.test(render(real, mode))
  );
  record(
    "lines mode shows the approval mode and the Vim mode",
    /accept-edits, INSERT/.test(render(real, mode, { layout: "lines" }))
  );

  const vimOnly = { ...real };
  delete vimOnly.cycle_mode;
  record("mode shows the Vim mode alone", /🧭 INSERT /.test(render(vimOnly, mode)));

  const approvalOnly = { ...real };
  delete approvalOnly.vim;
  record("mode shows the approval mode alone", /🧭 accept-edits /.test(render(approvalOnly, mode)));

  const neither = { ...vimOnly, cycle_mode: "default" };
  delete neither.vim;
  record("mode hides in the default mode with Vim editing off", !/🧭/.test(render(neither, mode)));

  // Auto is agy's default mode since 1.5.7: it shows in the Vim mode's neutral
  // color, while accept-edits and plan keep the caution color.
  const sgr = (payload) =>
    (
      renderStatusline(
        { ...payload, terminal_width: 0 },
        { ...defaultConfig(), layout: "pills", widgets: mode },
        { color: "truecolor" }
      ).match(/\x1b\[[0-9;]*m/g) || []
    ).join("");
  const neutral = sgr(vimOnly);
  const modeOnly = (cycle_mode) => {
    const payload = { ...real, cycle_mode };
    delete payload.vim;
    return payload;
  };
  record(
    "mode shows auto in the neutral color and other approval modes in the caution color",
    sgr(modeOnly("auto")) === neutral &&
      sgr(modeOnly("accept-edits")) !== neutral &&
      sgr(modeOnly("plan")) !== neutral &&
      /🧭 auto /.test(render(modeOnly("auto"), mode))
  );
}

function testClock() {
  const real = fixture("antigravity-1.3.0.json");
  const clock = [{ id: "clock" }];
  const time12 = /\b\d{1,2}:\d{2}[ap]m\b/;
  const time24 = /\b\d{2}:\d{2}\b(?![ap]m)/;

  for (const layout of LAYOUT_ORDER) {
    const shown = render(real, clock, { layout });
    record(
      `${layout} clock shows the time after its icon only`,
      /🕒 /.test(shown) && time12.test(shown) && !/Clock:/.test(shown),
      shown
    );
    const ascii = render(real, clock, { layout, ascii: true });
    record(
      `${layout} clock keeps its label in ASCII mode`,
      /Clock: /.test(ascii) && !/[^\x00-\x7f]/.test(ascii),
      ascii
    );
    const h24 = render(real, clock, { layout, clock: { ...defaultConfig().clock, hour12: false } });
    record(`${layout} clock follows the 24-hour setting`, time24.test(h24), h24);
  }
  record("clock stays opt-in", !defaultConfig().widgets.some((widget) => widget.id === "clock"));
}

function testTasks() {
  const real = fixture("antigravity-1.3.3-subagents.json");
  const tasks = [{ id: "tasks" }];

  // One running subagent: its name and role stand in for the count.
  for (const layout of ["pills", "lines"]) {
    const one = render(real, tasks, { layout });
    record(
      `${layout} tasks names the one running subagent`,
      /👥 research: List the files in the project…, 1 task/.test(one) && !/subagent/.test(one),
      one
    );
  }

  const withAgents = (...subagents) => ({ ...real, subagents, task_count: 0 });
  const two = render(
    withAgents(
      { name: "research", role: "List the files.", status: "running" },
      { name: "review", role: "Check the errors.", status: "running" }
    ),
    tasks
  );
  record("tasks counts two running subagents", /👥 2 subagents /.test(two), two);

  const finished = render(
    withAgents(
      { name: "research", role: "List the files.", status: "running" },
      { name: "review", role: "Check the errors.", status: "completed" }
    ),
    tasks
  );
  record(
    "tasks names the running subagent, not a finished one",
    /👥 research: List the files\. /.test(finished) && !/review/.test(finished),
    finished
  );

  const long = render(
    withAgents({ name: "n".repeat(60), role: "word ".repeat(80), status: "running" }),
    tasks
  );
  record(
    "tasks cuts a very long subagent name and role",
    visibleWidth(long.trim()) <= 3 + 16 + 2 + 30 && (long.match(/…/g) || []).length === 2,
    long
  );

  // Only the bar's own SGR codes may be left once the payload text is cleaned.
  const hostile = render(
    withAgents({
      name: "re\x1b]52;c;AAAA\x07search",
      role: "List\nthe \x1b[31mfiles\x1b[0m\u202e.\x07",
      status: "running",
    }),
    tasks
  );
  record(
    "tasks cleans control characters from a subagent's name and role",
    /research: List the files\./.test(hostile) && !/[\x00-\x1f\x7f\u202e]/.test(hostile),
    JSON.stringify(hostile)
  );

  const typed = render(withAgents({ name: { a: 1 }, role: ["x"], status: "running" }), tasks);
  record(
    "tasks counts a subagent with no usable name or role",
    /👥 1 subagent /.test(typed),
    typed
  );

  const nameOnly = render(withAgents({ name: "research", status: "running" }), tasks);
  record("tasks shows a subagent's name alone", /👥 research /.test(nameOnly), nameOnly);

  const ascii = render(
    withAgents({ name: "research", role: "word ".repeat(80), status: "running" }),
    tasks,
    { ascii: true }
  );
  record(
    "tasks stays plain ASCII in ASCII mode",
    /research: .*\.\.\./.test(ascii) && !/[^\x00-\x7f]/.test(ascii),
    ascii
  );

  // Fitting a narrow row falls back to the count before the widget is dropped.
  for (const layout of ["pills", "lines"]) {
    const narrow = render(real, [{ id: "model" }, ...tasks], { layout, width: 50 });
    record(
      `${layout} tasks shortens to the count on a narrow terminal`,
      /1 subagent, 1 task/.test(narrow) && !/research/.test(narrow) && visibleWidth(narrow) <= 50,
      narrow
    );
  }

  // Finished subagents stay in the payload's list; they must not count.
  const mixed = {
    ...real,
    subagents: [{ status: "running" }, { status: "running" }, { status: "completed" }],
    task_count: 3,
  };
  record("tasks counts only running subagents", /2 subagents, 3 tasks/.test(render(mixed, tasks)));

  const idle = { ...real, subagents: [{ status: "completed" }] };
  delete idle.task_count;
  record("tasks hides when nothing runs", render(idle, tasks).trim() === "");
  record(
    "tasks shows background tasks alone",
    /👥 2 tasks /.test(render({ ...idle, task_count: 2 }, tasks))
  );

  testTaskNames(real, withAgents);
}

// "names": true lists subagents running in parallel; without it, the bar is
// exactly what it was.
function testTaskNames(real, withAgents) {
  const names = [{ id: "tasks", names: true }];
  const research = { name: "research", role: "List the files.", status: "running" };
  const review = { name: "review", role: "Check the errors.", status: "running" };
  const docs = { name: "docs", role: "Update the guide.", status: "running" };
  const lint = { name: "lint", role: "Fix lint.", status: "running" };
  const parallel = withAgents(research, review, { ...docs, status: "completed" });

  for (const layout of LAYOUT_ORDER) {
    const listed = render(parallel, names, { layout });
    record(
      `${layout} tasks names each parallel subagent with names`,
      listed.includes("👥 research: List the files. · review: Check the errors.") &&
        !/docs|subagent/.test(listed),
      listed
    );
    record(
      `${layout} tasks still counts parallel subagents without names`,
      /👥 2 subagents/.test(render(parallel, [{ id: "tasks" }], { layout })) &&
        /👥 2 subagents/.test(render(parallel, [{ id: "tasks", names: false }], { layout }))
    );
    record(
      `${layout} tasks names a lone subagent the same way with or without names`,
      render(real, names, { layout }) === render(real, [{ id: "tasks" }], { layout })
    );
  }

  const many = render(withAgents(research, review, docs, lint), names);
  record(
    "tasks names three parallel subagents, then +N",
    many.includes(
      "research: List the files. · review: Check the errors. · docs: Update the guide. · +1"
    ) && !many.includes("lint"),
    many
  );

  const withTasks = render({ ...parallel, task_count: 2 }, names);
  record(
    "tasks lists subagents before background tasks",
    withTasks.includes("review: Check the errors., 2 tasks"),
    withTasks
  );

  const unnamed = render(withAgents({ status: "running" }, review), names);
  record(
    "tasks counts a parallel subagent with no name or role in +N",
    unnamed.includes("👥 review: Check the errors. · +1"),
    unnamed
  );
  const none = render(
    withAgents({ status: "running" }, { name: { a: 1 }, role: ["x"], status: "running" }),
    names
  );
  record("tasks counts parallel subagents with nothing to name", /👥 2 subagents/.test(none), none);

  const long = { name: "n".repeat(60), role: "word ".repeat(80), status: "running" };
  const cut = render(withAgents(long, long), names);
  record(
    "tasks cuts each parallel subagent's name and role",
    visibleWidth(cut.trim()) <= 3 + 2 * (16 + 2 + 20) + 3 && (cut.match(/…/g) || []).length === 4,
    cut
  );

  const hostile = render(
    withAgents(
      {
        name: "re\x1b]52;c;AAAA\x07search",
        role: "List\nthe \x1b[31mfiles\x1b[0m.",
        status: "running",
      },
      { name: "rev\u202eiew", role: "Check\x07 the errors.", status: "running" }
    ),
    names
  );
  record(
    "tasks cleans control characters from each parallel subagent",
    hostile.includes("research: List the files. · review: Check the errors.") &&
      !/[\x00-\x1f\x7f\u202e]/.test(hostile),
    JSON.stringify(hostile)
  );

  const ascii = render({ ...withAgents(research, review, docs, lint), task_count: 1 }, names, {
    ascii: true,
  });
  record(
    "tasks lists parallel subagents in plain ASCII in ASCII mode",
    ascii.includes(
      "research: List the files.; review: Check the errors.; docs: Update the guide.; +1, 1 task"
    ) && !/[^\x00-\x7f]/.test(ascii),
    ascii
  );

  // A huge payload: only the first few are kept, and +N still covers them all.
  const crowd = withAgents(...Array.from({ length: 5000 }, (_, i) => ({ ...lint, name: `a${i}` })));
  const crowded = render(crowd, names);
  record(
    "tasks names the first parallel subagents of a huge list and counts the rest",
    crowded.includes("a0: Fix lint. · a1: Fix lint. · a2: Fix lint. · +4997"),
    crowded
  );

  // Fitting: names without roles first, then the count, before any widget goes.
  const fitted = { ...withAgents(research, review), task_count: 1 };
  const row = [{ id: "model" }, ...names];
  for (const layout of LAYOUT_ORDER) {
    const full = render(fitted, row, { layout, width: 200 });
    const medium = render(fitted, row, { layout, width: 60 });
    const narrow = render(fitted, row, { layout, width: 45 });
    record(
      `${layout} tasks keeps parallel subagent names, then the count, on a narrower terminal`,
      full.includes("research: List the files. · review: Check the errors., 1 task") &&
        medium.includes("research · review, 1 task") &&
        !medium.includes("List") &&
        visibleWidth(medium) <= 60 &&
        narrow.includes("2 subagents, 1 task") &&
        !narrow.includes("research") &&
        visibleWidth(narrow) <= 45 &&
        /Flash/.test(narrow),
      `${full} | ${medium} | ${narrow}`
    );
  }
  const briefAscii = render(fitted, row, { ascii: true, width: 60 });
  record(
    "tasks keeps parallel subagent names in ASCII on a narrower terminal",
    briefAscii.includes("research; review, 1 task") && !/[^\x00-\x7f]/.test(briefAscii),
    briefAscii
  );

  const field = widgetEditFields({ id: "tasks" }).find(({ key }) => key === "names");
  record(
    "configure exposes the names option on tasks, off by default",
    Boolean(field) &&
      field.show(undefined) === "off" &&
      field.show(true) === "on" &&
      JSON.stringify(field.values) === JSON.stringify([undefined, true]) &&
      buildConfigSchema().definitions.widget.properties.names?.type === "boolean"
  );

  const extracted = extractSession(
    withAgents(
      { name: "research", role: "List\nfiles", model: "Gemini 4 Neon", status: "running" },
      { name: "done", role: "Old work", model: "Gemini 4", status: "completed" },
      { name: "review", role: "Check tests", model: "Claude Sonnet", status: "running" }
    ),
    defaultConfig()
  );
  record(
    "extractSession preserves running subagents' name, role and model",
    extracted.subagents === 2 &&
      JSON.stringify(extracted.subagentList) ===
        JSON.stringify([
          { name: "research", role: "List files", model: "Gemini 4 Neon" },
          { name: "review", role: "Check tests", model: "Claude Sonnet" },
        ]),
    JSON.stringify(extracted.subagentList)
  );
}

function testTightestQuota() {
  const real = fixture("antigravity-1.3.0.json");
  const quota = [{ id: "quota" }];

  // gemini-weekly (28.6%) is lower than gemini-5h (52.3%); the exhausted 3p
  // bucket belongs to third-party models, not to the Gemini model in use.
  const gemini = render(real, quota);
  record(
    "quota shows the tightest bucket for the Gemini model in use",
    /7d 28\.6% rem/.test(gemini) && /11hr 35m/.test(gemini) && !/3P/.test(gemini),
    gemini
  );

  const claude = render({ ...real, model: { display_name: "Claude Sonnet 5.5" } }, quota);
  record(
    "quota shows the third-party buckets for a non-Gemini model",
    /3P 7d 0\.0% rem/.test(claude),
    claude
  );

  // Argon draws on the Gemini buckets like the other Gemini models: on Google
  // AI Pro, agy 1.5.16 sends no Argon bucket of its own.
  const argonPayload = fixture("antigravity-1.5.16.json");
  const argon = render(argonPayload, quota);
  record(
    "quota uses the Gemini buckets for an Argon model",
    /7d 98\.6% rem/.test(argon) && !/3P/.test(argon),
    argon
  );

  // Unprefixed Gemini codenames or model.id-only Gemini tags still route to
  // the Gemini pool instead of falling into 3p.
  const unprefixedNeon = render(
    { ...real, model: { id: "neon-medium", display_name: "4 Neon (Medium)" } },
    quota
  );
  const unprefixedHydrogen = render(
    { ...real, model: { id: "hydrogen-high", display_name: "Hydrogen (High)" } },
    quota
  );
  const unprefixedCarbon = render(
    { ...real, model: { id: "carbon-medium", display_name: "4 Carbon (Medium)" } },
    quota
  );
  const idOnlyGemini = render(
    { ...real, model: { id: "gemini-4-carbon", display_name: "Custom Carbon" } },
    quota
  );
  const unprefixed = [unprefixedNeon, unprefixedHydrogen, unprefixedCarbon, idOnlyGemini];
  record(
    "quota matches the Gemini pool across both display_name and id codenames",
    unprefixed.every((bar) => /7d 28\.6% rem/.test(bar) && !/3P/.test(bar)),
    unprefixed.join(" | ")
  );

  // Orchestrator's executor is a Gemini model (Hydrogen, or Helium where the
  // plan allows) whatever its planner: the Gemini buckets count, never the 3p buckets.
  const orchestrator = (id, display_name) =>
    render({ ...real, model: { id, display_name } }, quota);
  const planners = [
    orchestrator("gemini-pro-orchestrator", "Orchestrator (Carbon)"),
    orchestrator("gemini-pro-orchestrator-neon", "Orchestrator (Neon)"),
    render({ ...real, model: { display_name: "Orchestrator" } }, quota),
  ];
  record(
    "quota routes Orchestrator to the Gemini buckets whatever its planner",
    planners.every((bar) => /7d 28\.6% rem/.test(bar) && !/3P/.test(bar)),
    planners.join(" | ")
  );
  record(
    "short model names keep the Orchestrator planner",
    shortModelName("Orchestrator (Carbon)") === "Orchestrator·Carbon" &&
      shortModelName("Orchestrator (Neon)", true) === "Orchestrator Neon"
  );

  const unknown = render(
    {
      model: { display_name: "Gemini 4 Hydrogen" },
      quota: { "new-bucket": { remaining_fraction: 0.4 } },
    },
    quota
  );
  record(
    "quota falls back to every bucket when none matches the model",
    /new-bucket 40\.0% rem/.test(unknown),
    unknown
  );

  const disabled = render({ quota: { "3p-5h": { remaining_fraction: 0, disabled: true } } }, quota);
  record("quota hides when every bucket is disabled", disabled.trim() === "", disabled);

  for (const layout of LAYOUT_ORDER) {
    const sample3p5h = render(sampleData(), [{ id: "thirdPartyFiveHour" }], { layout });
    const disabled3p5h = render(real, [{ id: "thirdPartyFiveHour" }], { layout });
    const forced3p5h = render(real, [{ id: "thirdPartyFiveHour", showDisabled: true }], {
      layout,
    });
    record(
      `${layout} thirdPartyFiveHour renders with sampleData(), hides when disabled, and renders with showDisabled: true`,
      /3P 5h: .*100\.0% rem/.test(sample3p5h) &&
        disabled3p5h.trim() === "" &&
        /3P 5h: .*100\.0% rem/.test(forced3p5h),
      `${sample3p5h} / ${disabled3p5h} / ${forced3p5h}`
    );
  }

  const low = renderStatusline(
    { ...fixture("antigravity-near-limits.json"), terminal_width: 0 },
    { ...defaultConfig(), widgets: quota },
    { color: "truecolor" }
  );
  // dark-aurora danger color #f48771 at 3% left.
  record("quota turns to the danger color when nearly used up", low.includes("2;244;135;113m"));

  const lines = render(real, quota, { layout: "lines" });
  record(
    "lines quota shows the bucket, % left and reset",
    /Quota: 7d 28\.6% rem · 11hr 35m/.test(strip(lines)),
    lines
  );
}

function withRemaining(data, key, remaining) {
  return {
    ...data,
    quota: {
      ...data.quota,
      [key]: {
        ...data.quota?.[key],
        remaining_fraction: remaining / 100,
        reset_in_seconds: 600,
        disabled: false,
      },
    },
  };
}

function withRemainingFor(data, keys, remaining) {
  return keys.reduce((payload, key) => withRemaining(payload, key, remaining), data);
}

function withContextUsed(data, used) {
  return {
    ...data,
    context_window: { ...data.context_window, used_percentage: used },
  };
}

function testWidgetThresholds() {
  const real = fixture("antigravity-1.3.0.json");
  const quotaWidgets = [
    { id: "quota", keys: ["gemini-5h", "gemini-weekly"] },
    { id: "fiveHourBar", keys: ["gemini-5h"] },
    { id: "fiveHourPct", keys: ["gemini-5h"] },
    { id: "weeklyBar", keys: ["gemini-weekly"] },
    { id: "weeklyPct", keys: ["gemini-weekly"] },
    { id: "thirdPartyFiveHour", keys: ["3p-5h"] },
    { id: "thirdPartyWeekly", keys: ["3p-weekly"] },
    { id: "fiveHourReset", keys: ["gemini-5h"] },
    { id: "weeklyReset", keys: ["gemini-weekly"] },
  ];

  for (const layout of LAYOUT_ORDER) {
    for (const { id, keys } of quotaWidgets) {
      const widget = { id, showBelow: 50 };
      const above = render(withRemainingFor(real, keys, 60), [widget], { layout });
      const at = render(withRemainingFor(real, keys, 50), [widget], { layout });
      const below = render(withRemainingFor(real, keys, 40), [widget], { layout });
      record(`${layout} ${id} hides above showBelow`, above.trim() === "", above);
      record(`${layout} ${id} shows at showBelow`, at.trim() !== "", at);
      record(`${layout} ${id} shows below showBelow`, below.trim() !== "", below);
    }
  }

  const resetWidgets = [
    { id: "fiveHourReset", own: "gemini-5h", other: "gemini-weekly" },
    { id: "weeklyReset", own: "gemini-weekly", other: "gemini-5h" },
  ];
  for (const layout of LAYOUT_ORDER) {
    for (const { id, own, other } of resetWidgets) {
      const ownAbove = withRemaining(withRemaining(real, own, 80), other, 10);
      const ownBelow = withRemaining(withRemaining(real, own, 20), other, 80);
      record(
        `${layout} ${id} follows its own quota when another quota is lower`,
        render(ownAbove, [{ id, showBelow: 50 }], { layout }).trim() === ""
      );
      record(
        `${layout} ${id} appears when its own quota is below the threshold`,
        render(ownBelow, [{ id, showBelow: 50 }], { layout }).trim() !== ""
      );
    }
  }

  const contextWidgets = ["context", "contextPct", "contextTokens"];
  for (const layout of LAYOUT_ORDER) {
    for (const id of contextWidgets) {
      const widget = { id, showAbove: 60 };
      const below = render(withContextUsed(real, 59), [widget], { layout });
      const at = render(withContextUsed(real, 60), [widget], { layout });
      const above = render(withContextUsed(real, 61), [widget], { layout });
      record(`${layout} ${id} hides below showAbove`, below.trim() === "", below);
      record(`${layout} ${id} shows at showAbove`, at.trim() !== "", at);
      record(`${layout} ${id} shows above showAbove`, above.trim() !== "", above);
      const danger = render({ ...withContextUsed(real, 20), exceeds_200k_tokens: true }, [widget], {
        layout,
      });
      record(
        `${layout} ${id} shows past 200k tokens below showAbove`,
        danger.trim() !== "",
        danger
      );
    }
  }

  const invalid = [null, "50", -1, 101, NaN, Infinity];
  record(
    "visibility thresholds accept only finite numeric percentages from 0 to 100",
    [0, 50, 100].every(isVisibilityThreshold) &&
      invalid.every((value) => !isVisibilityThreshold(value))
  );
  for (const layout of LAYOUT_ORDER) {
    for (const value of invalid) {
      record(
        `${layout} invalid showBelow ${String(value)} is ignored`,
        render(withRemaining(real, "gemini-5h", 80), [{ id: "fiveHourPct", showBelow: value }], {
          layout,
        }).trim() !== ""
      );
      record(
        `${layout} invalid showAbove ${String(value)} is ignored`,
        render(withContextUsed(real, 12), [{ id: "contextPct", showAbove: value }], {
          layout,
        }).trim() !== ""
      );
    }
  }

  for (const layout of LAYOUT_ORDER) {
    record(
      `${layout} showBelow accepts the 0% and 100% boundaries`,
      render(withRemaining(real, "gemini-5h", 1), [{ id: "fiveHourPct", showBelow: 0 }], {
        layout,
      }).trim() === "" &&
        render(withRemaining(real, "gemini-5h", 0), [{ id: "fiveHourPct", showBelow: 0 }], {
          layout,
        }).trim() !== "" &&
        render(withRemaining(real, "gemini-5h", 100), [{ id: "fiveHourPct", showBelow: 100 }], {
          layout,
        }).trim() !== ""
    );
    record(
      `${layout} showAbove accepts the 0% and 100% boundaries`,
      render(withContextUsed(real, 0), [{ id: "contextPct", showAbove: 0 }], { layout }).trim() !==
        "" &&
        render(withContextUsed(real, 99), [{ id: "contextPct", showAbove: 100 }], {
          layout,
        }).trim() === "" &&
        render(withContextUsed(real, 100), [{ id: "contextPct", showAbove: 100 }], {
          layout,
        }).trim() !== ""
    );
  }

  for (const layout of LAYOUT_ORDER) {
    const widgets = [
      { id: "model" },
      { id: "separator" },
      { id: "weeklyBar", showBelow: 20 },
      { id: "separator" },
      { id: "git" },
    ];
    const data = {
      ...withRemainingFor(real, ["gemini-5h", "gemini-weekly"], 60),
      vcs: { type: "git", branch: "main", dirty: false },
    };
    const output = render(data, widgets, { layout, ascii: true, color: "truecolor" });
    const expected = render(data, [{ id: "model" }, { id: "separator" }, { id: "git" }], {
      layout,
      ascii: true,
      color: "truecolor",
    });
    record(`${layout} hidden quota widget leaves no extra separator`, output === expected, output);
  }

  for (const { id } of quotaWidgets) {
    const field = widgetEditFields({ id }).find(({ key }) => key === "showBelow");
    record(
      `configure exposes showBelow for ${id}`,
      field?.number === 50 &&
        field.show(undefined) === "always" &&
        field.show(101) === "always" &&
        field.help === "Shows the widget only when this share or less is left."
    );
  }
  for (const id of contextWidgets) {
    const field = widgetEditFields({ id }).find(({ key }) => key === "showAbove");
    record(
      `configure exposes showAbove for ${id}`,
      field?.number === 50 &&
        field.show(undefined) === "always" &&
        field.show(null) === "always" &&
        field.help === "Shows the widget only when this share or more is used."
    );
  }
  const budgetWidgets = ["cost", "tokensToday", "tokensWeek", "tokensMonth"];
  for (const id of budgetWidgets) {
    const field = widgetEditFields({ id }).find(({ key }) => key === "showAbove");
    record(
      `configure exposes showAbove for ${id}`,
      field?.number === 50 &&
        field.show(undefined) === "always" &&
        field.show(null) === "always" &&
        /budget/i.test(field.help)
    );
  }
  record(
    "configure leaves visibility thresholds off unrelated widgets",
    !widgetEditFields({ id: "model" }).some(({ key }) => key === "showBelow" || key === "showAbove")
  );

  // Budget-backed showAbove on cost across all layouts, boundary values, invalid budgets, and separators.
  const withCost = (totalUsd) => ({
    ...real,
    cost: { total_usd: totalUsd, subagent_usd: 0, estimated: false },
  });
  for (const layout of LAYOUT_ORDER) {
    const widget = { id: "cost", budget: 5, showAbove: 50 };
    const below = render(withCost(2.49), [widget], { layout });
    const at = render(withCost(2.5), [widget], { layout });
    const above = render(withCost(3.0), [widget], { layout });
    const over = render(withCost(6.0), [{ id: "cost", budget: 5, showAbove: 100 }], { layout });
    const noBudget = render(withCost(0.42), [{ id: "cost", showAbove: 50 }], { layout });
    const badBudget = render(withCost(0.42), [{ id: "cost", budget: 0, showAbove: 50 }], {
      layout,
    });
    const zeroShown = render(withCost(0), [{ id: "cost", budget: 5, showAbove: 0 }], { layout });
    const zeroHidden = render(withCost(0), [{ id: "cost", budget: 5, showAbove: 1 }], { layout });
    record(
      `${layout} cost showAbove hides below threshold, shows at/above/over, and ignores when budget is unset or invalid`,
      below.trim() === "" &&
        at.includes("$2.50 (50%)") &&
        above.includes("$3.00 (60%)") &&
        over.includes("$6.00 (120%)") &&
        noBudget.includes("$0.42") &&
        badBudget.includes("$0.42") &&
        zeroShown.includes("$0.00 (0%)") &&
        zeroHidden.trim() === "",
      `${below} | ${at} | ${above} | ${over} | ${noBudget}`
    );
    for (const value of invalid) {
      record(
        `${layout} cost invalid showAbove ${String(value)} is ignored`,
        render(withCost(0.42), [{ id: "cost", budget: 5, showAbove: value }], { layout }).includes(
          "$0.42 (8%)"
        )
      );
    }
    const costSepData = {
      ...withCost(1.0),
      vcs: { type: "git", branch: "main", dirty: false },
    };
    const costHidden = render(
      costSepData,
      [
        { id: "model" },
        { id: "separator" },
        { id: "cost", budget: 5, showAbove: 50 },
        { id: "separator" },
        { id: "git" },
      ],
      { layout, ascii: true, color: "truecolor" }
    );
    const costExpected = render(
      costSepData,
      [{ id: "model" }, { id: "separator" }, { id: "git" }],
      { layout, ascii: true, color: "truecolor" }
    );
    record(
      `${layout} hidden budget widget leaves no extra separator`,
      costHidden === costExpected,
      costHidden
    );
  }

  // Direct hiddenByThreshold checks for cost (normalized via extractSession from total_usd)
  // and cross-conversation token widgets, including the 0-token (0% used) case.
  const extractedCostLow = extractSession(withCost(2.49), defaultConfig());
  const extractedCostAt = extractSession(withCost(2.5), defaultConfig());
  record(
    "hiddenByThreshold gates normalized session.cost.totalUsd extracted from payload cost.total_usd",
    extractedCostLow.cost?.totalUsd === 2.49 &&
      hiddenByThreshold("cost", { id: "cost", budget: 5, showAbove: 50 }, extractedCostLow) ===
        true &&
      hiddenByThreshold("cost", { id: "cost", budget: 5, showAbove: 50 }, extractedCostAt) ===
        false &&
      hiddenByThreshold("cost", { id: "cost", showAbove: 50 }, extractedCostLow) === false
  );

  const usageSession = {
    usage: {
      today: { input: 200_000, output: 100_000 },
      week: { input: 300_000, output: 200_000 },
      month: { input: 600_000, output: 400_000 },
    },
  };
  const zeroUsageSession = {
    usage: {
      today: { input: 0, output: 0 },
      week: { input: 0, output: 0 },
      month: { input: 0, output: 0 },
    },
  };
  for (const [id, used] of [
    ["tokensToday", 300_000],
    ["tokensWeek", 500_000],
    ["tokensMonth", 1_000_000],
  ]) {
    const budget = used * 2; // 50% used
    record(
      `hiddenByThreshold gates ${id} by budget showAbove (including 0% used) and ignores without budget`,
      hiddenByThreshold(id, { id, budget, showAbove: 51 }, usageSession) === true &&
        hiddenByThreshold(id, { id, budget, showAbove: 50 }, usageSession) === false &&
        hiddenByThreshold(id, { id, budget, showAbove: 49 }, usageSession) === false &&
        hiddenByThreshold(id, { id, budget, showAbove: 1 }, zeroUsageSession) === true &&
        hiddenByThreshold(id, { id, budget, showAbove: 0 }, zeroUsageSession) === false &&
        hiddenByThreshold(id, { id, budget, showAbove: 50 }, { usage: null }) === false &&
        hiddenByThreshold(id, { id, showAbove: 90 }, usageSession) === false &&
        hiddenByThreshold(id, { id, budget: -10, showAbove: 90 }, usageSession) === false
    );
  }

  // Minimal threshold-gated preset (#291).
  record(
    "minimal preset is registered in PRESETS and PRESET_ORDER as a single threshold-gated row",
    PRESET_ORDER.includes("minimal") &&
      Boolean(PRESETS.minimal) &&
      !PRESETS.minimal.widgets.some((w) => w.id === "lineBreak") &&
      PRESETS.minimal.widgets.some(
        (w) => w.id === "contextPct" && isVisibilityThreshold(w.showAbove)
      ) &&
      PRESETS.minimal.widgets.some((w) => w.id === "quota" && isVisibilityThreshold(w.showBelow))
  );

  const minimalWidgets = applyPreset(defaultConfig(), "minimal").widgets;
  const calmData = {
    ...withRemainingFor(withContextUsed(real, 25), ["gemini-5h", "gemini-weekly"], 80),
    exceeds_200k_tokens: false,
    vcs: { type: "git", branch: "main", dirty: false },
  };
  const highCtxData = withContextUsed(calmData, 75);
  const lowQuotaData = withRemaining(calmData, "gemini-5h", 25);
  const bothData = withRemaining(highCtxData, "gemini-5h", 25);
  for (const layout of LAYOUT_ORDER) {
    const calm = render(calmData, minimalWidgets, { layout });
    const highCtx = render(highCtxData, minimalWidgets, { layout });
    const lowQuota = render(lowQuotaData, minimalWidgets, { layout });
    const both = render(bothData, minimalWidgets, { layout });
    const calmAscii = render(calmData, minimalWidgets, { layout, ascii: true });
    record(
      `${layout} minimal preset hides context and quota when calm and reveals them at thresholds`,
      calm.includes("main") &&
        !calm.includes("25.0%") &&
        !calm.includes("rem") &&
        highCtx.includes("75.0%") &&
        !highCtx.includes("rem") &&
        !lowQuota.includes("25.0% Context") &&
        lowQuota.includes("25.0% rem") &&
        both.includes("75.0%") &&
        both.includes("25.0% rem") &&
        !/[^\x00-\x7f]/.test(calmAscii),
      `${calm} | ${highCtx} | ${lowQuota} | ${both}`
    );
  }
}

function testContextCompactionLimit() {
  const real = fixture("antigravity-1.3.0.json");
  const contextWidgets = ["context", "contextPct", "contextTokens"];
  const withTokens = (usedTokens, exceeds200k = false) => ({
    ...withContextUsed(real, (usedTokens * 100) / real.context_window.context_window_size),
    exceeds_200k_tokens: exceeds200k,
  });
  const renderRaw = (data, widgets, options = {}) =>
    renderStatusline(
      { ...data, terminal_width: 0 },
      { ...defaultConfig(), layout: options.layout || "pills", widgets },
      { color: "truecolor" }
    );

  const invalid = [null, "256000", 0, -1, NaN, Infinity, 1, 1023, 256000.5, 100_000_001];
  record(
    "isValidCompactionLimit accepts whole token counts from 1024 to 100M only",
    [1024, 200000, 256000, 512000, 100_000_000].every(isValidCompactionLimit) &&
      invalid.every((value) => !isValidCompactionLimit(value))
  );

  for (const layout of LAYOUT_ORDER) {
    const p150 = withTokens(150_000, false);
    const outContext = render(p150, [{ id: "context", compactionLimit: 256_000 }], { layout });
    const outPct = render(p150, [{ id: "contextPct", compactionLimit: 256_000 }], { layout });
    const outTokens = render(p150, [{ id: "contextTokens", compactionLimit: 256_000 }], {
      layout,
    });
    // Measured against the ceiling, the figures are estimates and carry a "~".
    record(
      `${layout} context scales tokens and percentage to compactionLimit, marked as an estimate`,
      outContext.includes("150.0K/~256.0K") && outContext.includes("(~58.6%)"),
      outContext
    );
    record(
      `${layout} contextPct scales percentage to compactionLimit, marked as an estimate`,
      outPct.includes("~58.6%"),
      outPct
    );
    record(
      `${layout} contextTokens scales denominator to compactionLimit, marked as an estimate`,
      outTokens.includes("150.0K/~256.0K"),
      outTokens
    );

    // At 200K with exceeds_200k_tokens: true:
    // - unset: danger (>200k, blinks with blink: true)
    // - 256K: 78.1% -> caution (no >200k, blinks only with blink: "warn", not blink: true)
    // - 512K: 39.1% -> healthy (no >200k, does not blink even with blink: "warn")
    const p200 = withTokens(200_000, true);
    for (const id of contextWidgets) {
      const unsetRaw = renderRaw(p200, [{ id, blink: true }], { layout });
      const warn256Raw = renderRaw(p200, [{ id, compactionLimit: 256_000, blink: "warn" }], {
        layout,
      });
      const crit256Raw = renderRaw(p200, [{ id, compactionLimit: 256_000, blink: true }], {
        layout,
      });
      const warn512Raw = renderRaw(p200, [{ id, compactionLimit: 512_000, blink: "warn" }], {
        layout,
      });
      const plain256 = strip(crit256Raw);
      const plain512 = strip(warn512Raw);
      record(
        `${layout} ${id} compactionLimit supersedes exceeds_200k_tokens danger override`,
        unsetRaw.includes("\x1b[5m") &&
          warn256Raw.includes("\x1b[5m") &&
          !crit256Raw.includes("\x1b[5m") &&
          !warn512Raw.includes("\x1b[5m") &&
          !plain256.includes(">200k") &&
          !plain512.includes(">200k"),
        { plain256, plain512 }
      );
    }

    // Overflow past compactionLimit clamps at 100.0% and enters danger.
    const p300 = withTokens(300_000, true);
    const overContext = renderRaw(
      p300,
      [{ id: "context", compactionLimit: 256_000, blink: true }],
      {
        layout,
      }
    );
    const overPct = render(p300, [{ id: "contextPct", compactionLimit: 256_000 }], { layout });
    record(
      `${layout} context clamps overflow past compactionLimit at 100.0% and enters danger`,
      overContext.includes("\x1b[5m") &&
        strip(overContext).includes("300.0K/~256.0K") &&
        strip(overContext).includes("(~100.0%)") &&
        overPct.includes("~100.0%"),
      strip(overContext)
    );

    // showAbove uses scaled percentage and respects active compactionLimit over exceeds_200k_tokens.
    const hidden256 = render(
      withTokens(150_000, false),
      [{ id: "contextPct", compactionLimit: 256_000, showAbove: 60 }],
      { layout }
    );
    const shown256 = render(
      withTokens(160_000, false),
      [{ id: "contextPct", compactionLimit: 256_000, showAbove: 60 }],
      { layout }
    );
    const hidden512 = render(
      withTokens(210_000, true),
      [{ id: "contextPct", compactionLimit: 512_000, showAbove: 60 }],
      { layout }
    );
    record(
      `${layout} showAbove uses compactionLimit percentage and ignores exceeds_200k_tokens`,
      hidden256.trim() === "" && shown256.includes("62.5%") && hidden512.trim() === "",
      { hidden256, shown256, hidden512 }
    );

    // Values >= contextSize or invalid values leave rendering unchanged.
    const baseline = render(p200, [{ id: "context" }], { layout });
    for (const value of [...invalid, 1_048_576, 2_000_000]) {
      const same = render(p200, [{ id: "context", compactionLimit: value }], { layout });
      record(
        `${layout} compactionLimit ${String(value)} leaves output unchanged`,
        same === baseline,
        same
      );
    }
  }

  for (const id of contextWidgets) {
    const field = widgetEditFields({ id }).find(({ key }) => key === "compactionLimit");
    record(
      `configure exposes compactionLimit for ${id}`,
      Array.isArray(field?.values) &&
        field.values.includes(256_000) &&
        field.values.includes(512_000) &&
        field.show(undefined) === "off (full window)" &&
        field.show(256_000) === "256.0K" &&
        field.show(300_000) === "300.0K"
    );
  }
  record(
    "configure omits compactionLimit from unrelated widgets",
    !widgetEditFields({ id: "model" }).some(({ key }) => key === "compactionLimit") &&
      !widgetEditFields({ id: "fiveHourBar" }).some(({ key }) => key === "compactionLimit")
  );
  record(
    "config schema documents compactionLimit as a whole token count in range",
    buildConfigSchema().definitions.widget.properties.compactionLimit?.type === "integer" &&
      buildConfigSchema().definitions.widget.properties.compactionLimit?.minimum === 1024 &&
      buildConfigSchema().definitions.widget.properties.compactionLimit?.maximum === 100_000_000
  );
  const costFields = widgetEditFields({ id: "cost" });
  const costSplitField = costFields.find(({ key }) => key === "split");
  const costBudgetField = costFields.find(({ key }) => key === "budget");
  record(
    "configure exposes split and budget options on cost widget",
    Boolean(costSplitField) &&
      costSplitField.show(undefined) === "off" &&
      costSplitField.show(true) === "on" &&
      Boolean(costBudgetField) &&
      costBudgetField.show(undefined) === "off" &&
      costBudgetField.show(5) === "$5.00"
  );
}

function testSplitTokens() {
  const real = fixture("antigravity-1.3.0.json");
  const split = [{ id: "totalTokens", split: true }];

  record(
    "totalTokens shows the session total by default",
    /478\.2K/.test(render(real, [{ id: "totalTokens" }]))
  );
  record("totalTokens split shows input and output", /123\.1K↑ 355\.0K↓/.test(render(real, split)));
  record(
    "totalTokens split in ASCII mode uses in/out",
    /123\.1K in 355\.0K out/.test(render(real, split, { ascii: true }))
  );
  record(
    "lines totalTokens split shows input and output",
    /123\.1K↑ 355\.0K↓/.test(render(real, split, { layout: "lines" }))
  );
  record(
    "formatTokens rolls over to 1.0M at 999,950 instead of rounding to 1000.0K",
    formatTokens(999_949) === "999.9K" &&
      formatTokens(999_950) === "1.0M" &&
      formatTokens(999_999) === "1.0M" &&
      formatTokens(1_000_000) === "1.0M"
  );
}

function testShortModel() {
  record(
    "shortModelName drops Gemini and joins the variant",
    shortModelName("Gemini 4 Hydrogen (High)") === "4 Hydrogen·High" &&
      shortModelName("Gemini 4 Hydrogen (High)", true) === "4 Hydrogen High" &&
      shortModelName("Claude Sonnet 5.5") === "Claude Sonnet 5.5" &&
      shortModelName("Claude Sonnet 5.5 (Thinking)") === "Claude Sonnet 5.5·Thinking"
  );

  const real = fixture("antigravity-1.3.0.json");
  record(
    "model short option shows the short name",
    /3\.8 Flash·High/.test(render(real, [{ id: "model", short: true }]))
  );

  // At 60 columns the first default row only fits once the model name is short.
  const narrow = render(
    { ...real, vcs: { type: "git", branch: "main" } },
    defaultConfig().widgets,
    {
      width: 60,
    }
  );
  record(
    "a narrow terminal shortens the model name before dropping widgets",
    /3\.8 Flash·High/.test(narrow) && !/Gemini 3\.8/.test(narrow),
    narrow
  );
}

// Each setting has one documented form; the other spellings do nothing.
function testOneFormPerSetting() {
  const quotaOnly = (thresholds, widget = {}) => resolveQuotaThresholds(widget, { thresholds });
  record(
    "only quotaWarn/quotaCrit and a widget's warn/crit set quota thresholds",
    quotaOnly({ quotaWarn: 40, quotaCrit: 5 }).warn === 40 &&
      quotaOnly({}, { warn: 25, crit: 3 }).crit === 3 &&
      quotaOnly({ fiveHourWarn: 50, weeklyWarn: 50, warn: 50 }).warn === 30 &&
      quotaOnly({}, { threshold: { warn: 50 } }).warn === 30
  );

  record(
    'blink takes true (danger) and "warn" (caution too); other values never blink',
    shouldBlink("crit", true) &&
      !shouldBlink("warn", true) &&
      shouldBlink("warn", "warn") &&
      shouldBlink("crit", "warn") &&
      !shouldBlink("crit", "crit") &&
      !shouldBlink("crit", "all") &&
      !shouldBlink("crit", "critical")
  );

  const real = fixture("antigravity-1.3.0.json");
  record(
    "customText shows text, ignores label, and hides without text",
    /Ship it/.test(render(real, [{ id: "customText", text: "Ship it" }])) &&
      render(real, [{ id: "customText", label: "Ship it" }]).trim() === ""
  );

  const execOut = renderStatusline(
    { ...real, terminal_width: 0 },
    { ...defaultConfig(), widgets: [{ id: "exec", command: "echo hi" }] }
  );
  record("exec runs cmd only and ignores a command key", strip(execOut).trim() === "");

  const base = THEMES["dark-aurora"].colors.model.join();
  record(
    'customTheme colors are read from "colors" only',
    buildCustomTheme({ colors: { model: "#ff0000" } }).colors.model.join() === "255,0,0" &&
      buildCustomTheme({ model: "#ff0000" }).colors.model.join() === base
  );
}

function testAntigravityLatestPayloadFields() {
  const real = fixture("antigravity-1.3.0.json");

  for (const layout of LAYOUT_ORDER) {
    const costOut = render(
      { ...real, cost: { total_usd: 0.4213, subagent_usd: 0.1, estimated: false } },
      [{ id: "cost" }],
      { layout }
    );
    const estOut = render(
      { ...real, cost: { total_usd: 0.4213, estimated: true } },
      [{ id: "cost" }],
      { layout }
    );
    const microOut = render(
      { ...real, cost: { total_usd: 0.0042, estimated: false } },
      [{ id: "cost" }],
      { layout }
    );
    const tinyOut = render(
      { ...real, cost: { total_usd: 0.00003, estimated: false } },
      [{ id: "cost" }],
      { layout }
    );
    const boundaryOut = render(
      { ...real, cost: { total_usd: 0.00996, estimated: false } },
      [{ id: "cost" }],
      { layout }
    );
    const splitOut = render(
      { ...real, cost: { total_usd: 0.4213, subagent_usd: 0.126, estimated: false } },
      [{ id: "cost", split: true }],
      { layout }
    );
    const splitAsciiOut = render(
      { ...real, cost: { total_usd: 0.4213, subagent_usd: 0.126, estimated: false } },
      [{ id: "cost", split: true }],
      { layout, ascii: true }
    );
    const budgetOut = render(
      { ...real, cost: { total_usd: 4.5, subagent_usd: 1.2, estimated: false } },
      [{ id: "cost", split: true, budget: 5, blink: true }],
      { layout }
    );
    const budgetColored = renderStatusline(
      { ...real, terminal_width: 0, cost: { total_usd: 4.6, estimated: false } },
      { ...defaultConfig(), layout, widgets: [{ id: "cost", budget: 5, blink: true }] },
      { color: "truecolor" }
    );
    const hiddenCost = render({ ...real, cost: undefined }, [{ id: "cost" }], { layout });
    record(
      `${layout} cost renders total_usd, ~estimated, <$0.0001, boundary rounding, split subagent_usd, budget %, and auto-hides when missing`,
      costOut.includes("$0.42") &&
        !costOut.includes("subagents") &&
        estOut.includes("~$0.42") &&
        microOut.includes("$0.0042") &&
        tinyOut.includes("<$0.0001") &&
        boundaryOut.includes("$0.01") &&
        !boundaryOut.includes("$0.0100") &&
        splitOut.includes("$0.42 · subagents $0.13") &&
        splitAsciiOut.includes("$0.42, subagents $0.13") &&
        budgetOut.includes("$4.50 · subagents $1.20 (90%)") &&
        budgetColored.includes(BLINK) &&
        hiddenCost.trim() === "",
      JSON.stringify({
        costOut,
        estOut,
        microOut,
        tinyOut,
        boundaryOut,
        splitOut,
        splitAsciiOut,
        budgetOut,
        hiddenCost,
      })
    );

    const remOut = render(
      { ...real, cost: { total_usd: 3.5, subagent_usd: 1.2, estimated: false } },
      [{ id: "cost", budget: 5, budgetMode: "remaining" }],
      { layout }
    );
    const remEst = render(
      { ...real, cost: { total_usd: 3.5, estimated: true } },
      [{ id: "cost", budget: 5, budgetMode: "remaining" }],
      { layout }
    );
    const remSplit = render(
      { ...real, cost: { total_usd: 3.5, subagent_usd: 1.2, estimated: false } },
      [{ id: "cost", budget: 5, budgetMode: "remaining", split: true }],
      { layout }
    );
    const remSplitAscii = render(
      { ...real, cost: { total_usd: 3.5, subagent_usd: 1.2, estimated: false } },
      [{ id: "cost", budget: 5, budgetMode: "remaining", split: true }],
      { layout, ascii: true }
    );
    const remAtCap = render(
      { ...real, cost: { total_usd: 5.0, estimated: false } },
      [{ id: "cost", budget: 5, budgetMode: "remaining" }],
      { layout }
    );
    const remOver = render(
      { ...real, cost: { total_usd: 6.5, subagent_usd: 1.2, estimated: false } },
      [{ id: "cost", budget: 5, budgetMode: "remaining" }],
      { layout }
    );
    const remOverEst = render(
      { ...real, cost: { total_usd: 6.5, estimated: true } },
      [{ id: "cost", budget: 5, budgetMode: "remaining" }],
      { layout }
    );
    const remOverBuf = render(
      { ...real, cost: { total_usd: 6.5, subagent_usd: 1.2, estimated: false } },
      [{ id: "cost", budget: 5, overage: 2, budgetMode: "remaining", split: true }],
      { layout }
    );
    const remOverBufAscii = render(
      { ...real, cost: { total_usd: 6.5, subagent_usd: 1.2, estimated: false } },
      [{ id: "cost", budget: 5, overage: 2, budgetMode: "remaining", split: true }],
      { layout, ascii: true }
    );
    const remNoBudget = render(
      { ...real, cost: { total_usd: 0.42, estimated: false } },
      [{ id: "cost", budgetMode: "remaining" }],
      { layout }
    );
    const remUsed = render(
      { ...real, cost: { total_usd: 3.5, estimated: false } },
      [{ id: "cost", budget: 5, budgetMode: "used" }],
      { layout }
    );
    const remBlink = renderStatusline(
      { ...real, terminal_width: 0, cost: { total_usd: 4.6, estimated: false } },
      {
        ...defaultConfig(),
        layout,
        widgets: [{ id: "cost", budget: 5, budgetMode: "remaining", blink: true }],
      },
      { color: "truecolor" }
    );
    const softWarnNoBlink = renderStatusline(
      { ...real, terminal_width: 0, cost: { total_usd: 11.5, estimated: false } },
      {
        ...defaultConfig(),
        layout,
        widgets: [{ id: "cost", budget: 10, overage: 2, budgetMode: "remaining", blink: true }],
      },
      { color: "truecolor" }
    );
    const hardCapBlink = renderStatusline(
      { ...real, terminal_width: 0, cost: { total_usd: 12.0, estimated: false } },
      {
        ...defaultConfig(),
        layout,
        widgets: [{ id: "cost", budget: 10, overage: 2, budgetMode: "remaining", blink: true }],
      },
      { color: "truecolor" }
    );
    const remFrench = strip(
      renderStatusline(
        { ...real, terminal_width: 0, cost: { total_usd: 3.5, estimated: false } },
        {
          ...defaultConfig(),
          layout,
          language: "fr",
          widgets: [{ id: "cost", budget: 5, budgetMode: "remaining" }],
        },
        { color: "none" }
      )
    );
    const remOverFrench = strip(
      renderStatusline(
        { ...real, terminal_width: 0, cost: { total_usd: 6.5, estimated: false } },
        {
          ...defaultConfig(),
          layout,
          language: "fr",
          widgets: [{ id: "cost", budget: 5, budgetMode: "remaining" }],
        },
        { color: "none" }
      )
    );
    // Under a cent past the budget or left of it, in cents: no "$0.0010".
    const remTiny = (usd, estimated) =>
      strip(
        renderStatusline(
          { ...real, terminal_width: 0, cost: { total_usd: usd, estimated } },
          {
            ...defaultConfig(),
            layout,
            widgets: [{ id: "cost", budget: 5, budgetMode: "remaining" }],
          },
          { color: "none" }
        )
      );
    const remTinyOver = remTiny(5.001, true);
    const remTinyLeft = remTiny(4.996, false);
    record(
      `${layout} cost budgetMode remaining renders balance left, net overage, soft/hard buffer alerts, split, ASCII, and localization`,
      remOut.includes("$1.50 left (30%)") &&
        remEst.includes("~$1.50 left (30%)") &&
        remSplit.includes("$1.50 left (30%) · subagents $1.20") &&
        remSplitAscii.includes("$1.50 left (30%), subagents $1.20") &&
        !/[^\x00-\x7f]/.test(remSplitAscii) &&
        remAtCap.includes("$0.00 left (0%)") &&
        remOver.includes("+$1.50 over") &&
        remOverEst.includes("~+$1.50 over") &&
        remOverBuf.includes("+$1.50 / $2.00 over · subagents $1.20") &&
        remOverBufAscii.includes("+$1.50 / $2.00 over, subagents $1.20") &&
        !/[^\x00-\x7f]/.test(remOverBufAscii) &&
        remNoBudget.includes("$0.42") &&
        !remNoBudget.includes("left") &&
        remUsed.includes("$3.50 (70%)") &&
        remBlink.includes(BLINK) &&
        !softWarnNoBlink.includes(BLINK) &&
        hardCapBlink.includes(BLINK) &&
        remFrench.includes("$1.50 restant (30%)") &&
        remOverFrench.includes("+$1.50 dépassé") &&
        remTinyOver.includes("+<$0.01 over") &&
        !remTinyOver.includes("~") &&
        remTinyLeft.includes("<$0.01 left (0%)"),
      JSON.stringify({
        remOut,
        remAtCap,
        remOver,
        remOverBuf,
        remFrench,
        remOverFrench,
        remTinyOver,
        remTinyLeft,
      })
    );

    const agentOut = render({ ...real, agent: { name: "security-reviewer" } }, [{ id: "agent" }], {
      layout,
    });
    const clippedAgent = render(
      { ...real, agent: { name: "security-reviewer" } },
      [{ id: "agent", maxWidth: 10 }],
      { layout, ascii: true }
    );
    const hiddenAgent = render({ ...real, agent: undefined }, [{ id: "agent" }], { layout });
    record(
      `${layout} agent shows agent.name, respects maxWidth, and auto-hides for the default agent`,
      agentOut.includes("security-reviewer") &&
        clippedAgent.includes("securit...") &&
        !clippedAgent.includes("security-reviewer") &&
        hiddenAgent.trim() === "",
      JSON.stringify({ agentOut, clippedAgent, hiddenAgent })
    );

    const queueOut = render({ ...real, pending_input_count: 3 }, [{ id: "queue" }], { layout });
    const zeroQueue = render({ ...real, pending_input_count: 0 }, [{ id: "queue" }], { layout });
    record(
      `${layout} queue renders pending_input_count and auto-hides at 0`,
      queueOut.includes("3") && zeroQueue.trim() === "",
      JSON.stringify({ queueOut, zeroQueue })
    );

    const confirmWithState = render(
      { ...real, agent_state: "tool_use", tool_confirmation_pending: true },
      [{ id: "agentState" }],
      { layout }
    );
    const confirmAlone = render(
      { ...real, agent_state: "", tool_confirmation_pending: true },
      [{ id: "agentState" }],
      { layout }
    );
    record(
      `${layout} agentState surfaces tool_confirmation_pending`,
      confirmWithState.includes("tool use (confirm)") && confirmAlone.includes("confirm"),
      JSON.stringify({ confirmWithState, confirmAlone })
    );

    const fixedStates = [
      "idle",
      "working",
      "thinking",
      "tool_use",
      "reviewing",
      "initializing",
      "authenticating",
      "error",
      "custom_super_long_state",
    ];
    for (const ascii of [false, true]) {
      for (const language of SUPPORTED_LANGUAGES) {
        const extra = { layout, ascii, language };
        const fixed = [{ id: "agentState", fixedWidth: true }];
        const outputs = [
          ...fixedStates.map((agent_state) => render({ ...real, agent_state }, fixed, extra)),
          render(
            { ...real, agent_state: "tool_use", tool_confirmation_pending: true },
            fixed,
            extra
          ),
        ];
        const widths = outputs.map((out) => visibleWidth(out));
        const confirm = outputs[outputs.length - 1];
        record(
          `${layout} ${language}${ascii ? " ascii" : ""} agentState fixedWidth keeps one width and shows confirm`,
          new Set(widths).size === 1 &&
            confirm.includes(t("confirm", language)) &&
            !confirm.includes("tool use"),
          JSON.stringify({ widths, confirm })
        );
      }
    }

    const expectedTexts = [
      ["idle", "idle      ", "idle      "],
      ["error", "error     ", "error     "],
      ["initializing", "initializ…", "initial..."],
      ["authenticating", "authentic…", "authent..."],
    ];
    for (const ascii of [false, true]) {
      const rendered = expectedTexts.map(([agent_state, unicodeText, asciiText]) => {
        const expected = ascii ? asciiText : unicodeText;
        const actual = render(
          { ...real, agent_state },
          [{ id: "agentState", fixedWidth: true, raw: true }],
          { layout, ascii }
        );
        return { agent_state, expected, actual };
      });
      record(
        `${layout}${ascii ? " ascii" : ""} agentState fixedWidth pads and clips state text to 10 columns`,
        rendered.every(({ expected, actual }) => actual.includes(expected)),
        JSON.stringify(rendered)
      );
    }

    const offsets = ["idle", "tool_use", "authenticating"].map((agent_state) =>
      render({ ...real, agent_state }, [{ id: "agentState", fixedWidth: true }, { id: "model" }], {
        layout,
      }).indexOf("Gemini")
    );
    const invalid = widgetOptionIssues({ widgets: [{ id: "agentState", fixedWidth: "yes" }] });
    const invalidOut = render(
      { ...real, agent_state: "initializing" },
      [{ id: "agentState", fixedWidth: "yes" }],
      { layout }
    );
    const defaultOut = render({ ...real, agent_state: "initializing" }, [{ id: "agentState" }], {
      layout,
    });
    record(
      `${layout} agentState fixedWidth holds the next widget in place and rejects non-booleans`,
      offsets[0] > 0 &&
        new Set(offsets).size === 1 &&
        invalid.some((i) => /fixedWidth/.test(i)) &&
        invalidOut === defaultOut,
      JSON.stringify({ offsets, invalid, invalidOut, defaultOut })
    );

    const initialOut = render(
      {
        ...real,
        model: null,
        exceeds_200k_tokens: null,
        context_window: {
          context_window_size: 0,
          used_percentage: 0,
          remaining_percentage: 100,
          total_input_tokens: 0,
          total_output_tokens: 0,
          current_usage: null,
        },
      },
      [{ id: "model" }, { id: "contextPct" }, { id: "cacheHit" }],
      { layout }
    );
    record(
      `${layout} handles null model, current_usage, and exceeds_200k_tokens cleanly`,
      initialOut.includes("0.0%"),
      initialOut
    );
  }
  const agentStateKeys = widgetEditFields({ id: "agentState" }, defaultConfig()).map((f) => f.key);
  const modelKeys = widgetEditFields({ id: "model" }, defaultConfig()).map((f) => f.key);
  record(
    "editFields exposes fixedWidth on agentState only",
    agentStateKeys.includes("fixedWidth") && !modelKeys.includes("fixedWidth"),
    JSON.stringify({ agentStateKeys, modelKeys })
  );
  for (const id of [
    "cost",
    "costToday",
    "costWeek",
    "costMonth",
    "tokensToday",
    "tokensWeek",
    "tokensMonth",
  ]) {
    const field = widgetEditFields({ id }).find(({ key }) => key === "budgetMode");
    const noBudgetOverage = widgetEditFields({ id }).find(({ key }) => key === "overage");
    const withBudgetOverage = widgetEditFields({ id, budget: 5 }).find(
      ({ key }) => key === "overage"
    );
    record(
      `configure exposes budgetMode and budget-gated overage for ${id}`,
      Boolean(field) &&
        field.show(undefined) === "used (default)" &&
        field.show("remaining") === "remaining" &&
        !noBudgetOverage &&
        Boolean(withBudgetOverage) &&
        withBudgetOverage.show(undefined) === "off"
    );
  }
  record(
    "budgetLevel implements soft/hard overage buffer and falls back cleanly on unset or invalid overage",
    budgetLevel(5, { budget: 10, overage: 2 }, defaultConfig()) === "normal" &&
      budgetLevel(9.5, { budget: 10, overage: 2 }, defaultConfig()) === "warn" &&
      budgetLevel(10, { budget: 10, overage: 2 }, defaultConfig()) === "warn" &&
      budgetLevel(11.99, { budget: 10, overage: 2 }, defaultConfig()) === "warn" &&
      budgetLevel(12, { budget: 10, overage: 2 }, defaultConfig()) === "crit" &&
      budgetLevel(9.5, { budget: 10 }, defaultConfig()) === "crit" &&
      budgetLevel(9.5, { budget: 10, overage: -2 }, defaultConfig()) === "crit" &&
      budgetLevel(9.5, { budget: 10, overage: NaN }, defaultConfig()) === "crit" &&
      budgetLevel(9.5, { budget: 10, overage: 0 }, defaultConfig()) === "crit"
  );
  record(
    "config-check and schema validate overage and pricing (accept valid, warn on invalid)",
    overageIssues({ widgets: [{ id: "cost", budget: 10, overage: 2 }] }).length === 0 &&
      overageIssues({ widgets: [{ id: "costToday", budget: 10, overage: 2 }] }).length === 0 &&
      overageIssues({ widgets: [{ id: "cost", budget: 10, overage: 0 }] }).length === 0 &&
      droppedSettings({ widgets: [{ id: "cost", overage: 2 }] }).some((m) =>
        /without a positive budget/.test(m)
      ) &&
      droppedSettings({ widgets: [{ id: "costToday", budget: 10, overage: -1 }] }).some((m) =>
        /invalid overage/.test(m)
      ) &&
      droppedSettings({ widgets: [{ id: "tokensToday", budget: 1000, overage: "500" }] }).some(
        (m) => /invalid overage/.test(m)
      ) &&
      droppedSettings({ widgets: [{ id: "model", overage: 2 }] }).some((m) =>
        /only budget widgets/.test(m)
      ) &&
      droppedSettings({ pricing: { "gemini-4-neon": { input: 3, output: 15, cached: 0.15 } } })
        .length === 0 &&
      droppedSettings({ pricing: "bad" }).some((m) => /pricing/.test(m)) &&
      droppedSettings({ pricing: { bad: { input: -1, output: 5 } } }).some((m) =>
        /pricing\["bad"\]/.test(m)
      ) &&
      RUNTIME_FILES.includes("pricing.js") &&
      buildConfigSchema().properties.pricing?.type === "object" &&
      buildConfigSchema().definitions.widget.properties.overage?.type === "number" &&
      JSON.stringify(buildConfigSchema().definitions.widget.properties.budgetMode?.enum) ===
        JSON.stringify(["used", "remaining"]) &&
      !widgetEditFields({ id: "model" }).some(({ key }) => key === "budgetMode")
  );
}

function testEnvWidget() {
  const real = fixture("antigravity-1.3.0.json");
  const env = { AWS_PROFILE: "prod-admin", NODE_ENV: "production" };

  for (const layout of LAYOUT_ORDER) {
    const basic = render(real, [{ id: "env", var: "AWS_PROFILE" }], { layout, env });
    const custom = render(
      real,
      [{ id: "env", var: "AWS_PROFILE", label: "AWS", icon: "🌿", maxWidth: 6 }],
      { layout, env }
    );
    const noLabel = render(real, [{ id: "env", var: "AWS_PROFILE", label: "" }], { layout, env });
    const raw = render(real, [{ id: "env", var: "NODE_ENV", raw: true }], { layout, env });
    const multi = render(
      real,
      [
        { id: "env", var: "AWS_PROFILE", label: "AWS" },
        { id: "env", var: "NODE_ENV", label: "ENV" },
      ],
      { layout, env }
    );
    const unset = render(real, [{ id: "env", var: "DOES_NOT_EXIST" }], { layout, env });
    const empty = render(real, [{ id: "env", var: "EMPTY_VAR" }], {
      layout,
      env: { ...env, EMPTY_VAR: "   " },
    });

    record(
      `${layout} env renders var, label, icon, maxWidth, raw, multiple widgets, and hides when unset`,
      basic.includes("AWS_PROFILE: prod-admin") &&
        custom.includes("🌿 AWS: prod-…") &&
        noLabel.includes("🔧 prod-admin") &&
        !noLabel.includes("AWS_PROFILE") &&
        raw.trim() === "production" &&
        multi.includes("AWS: prod-admin") &&
        multi.includes("ENV: production") &&
        unset.trim() === "" &&
        empty.trim() === "",
      JSON.stringify({ basic, custom, noLabel, raw, multi, unset, empty })
    );
  }

  const fields = widgetEditFields({ id: "env", var: "NODE_ENV" });
  const schema = buildConfigSchema();
  const varProp = schema.definitions.widget.properties.var;
  record(
    "env exposes var, label, icon, and maxWidth in configure and var in config schema",
    Boolean(
      fields.some((f) => f.key === "var" && f.text === true) &&
      fields.some((f) => f.key === "label") &&
      fields.some((f) => f.key === "icon") &&
      fields.some((f) => f.key === "maxWidth") &&
      MAX_WIDTH_WIDGETS.has("env") &&
      varProp &&
      varProp.type === "string"
    )
  );
}

function testOsc8Links() {
  const real = fixture("antigravity-1.3.0.json");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agy-osc8-"));

  try {
    const repoDir = path.join(root, "café project");
    const subDir = path.join(repoDir, "nested", "deep folder");
    fs.mkdirSync(path.join(repoDir, ".git", "refs", "heads", "feature"), { recursive: true });
    fs.mkdirSync(subDir, { recursive: true });
    const sha = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
    fs.writeFileSync(path.join(repoDir, ".git", "HEAD"), "ref: refs/heads/feature/auth-v2\n");
    fs.writeFileSync(path.join(repoDir, ".git", "refs", "heads", "feature", "auth-v2"), `${sha}\n`);
    fs.writeFileSync(
      path.join(repoDir, ".git", "config"),
      '[remote "origin"]\n\turl = git@github.com:wassim-azi/agy-powerline.git\n'
    );

    const payload = {
      ...real,
      cwd: subDir,
      workspace: { current_dir: subDir, project_dir: repoDir },
      vcs: { type: "git", branch: "feature/auth-v2", dirty: true },
    };
    const expectedCwdUrl = pathLinkUrl(subDir, "file");
    const expectedVscodeUrl = pathLinkUrl(repoDir, "vscode");

    for (const layout of LAYOUT_ORDER) {
      const linked = render(
        payload,
        [
          { id: "cwd", link: true, fish: true, maxWidth: 16 },
          { id: "project", link: "vscode" },
          { id: "git", link: true, fish: true, maxWidth: 12 },
          { id: "gitSha", link: true },
        ],
        { layout, color: "truecolor" }
      );
      const suppressedAscii = render(
        payload,
        [
          { id: "cwd", link: true },
          { id: "git", link: true },
          { id: "gitSha", link: true },
        ],
        { layout, ascii: true, color: "truecolor" }
      );
      const suppressedNoColor = render(
        payload,
        [
          { id: "cwd", link: true },
          { id: "project", link: "cursor" },
          { id: "git", link: true },
          { id: "gitSha", link: true },
        ],
        { layout, color: "none" }
      );

      record(
        `${layout} OSC 8 link wraps cwd, project, git branch, and gitSha cleanly`,
        linked.includes(`\x1b]8;;${expectedCwdUrl}\x07`) &&
          linked.includes(`\x1b]8;;${expectedVscodeUrl}\x07`) &&
          linked.includes(
            "\x1b]8;;https://github.com/wassim-azi/agy-powerline/tree/feature/auth-v2\x07f/auth-v2\x1b]8;;\x07"
          ) &&
          linked.includes(
            `\x1b]8;;https://github.com/wassim-azi/agy-powerline/commit/${sha.slice(0, 7)}\x07${sha.slice(0, 7)}\x1b]8;;\x07`
          ) &&
          !suppressedAscii.includes("\x1b]8;;") &&
          !suppressedNoColor.includes("\x1b]8;;"),
        linked
      );
    }

    const sha7 = sha.slice(0, 7);
    record(
      "git links use each host's branch and commit pages (GitHub-style, Bitbucket, Azure DevOps)",
      remotePageUrl("https://gitlab.com/g/sub/repo", "branch", "feat/x") ===
        "https://gitlab.com/g/sub/repo/tree/feat/x" &&
        remotePageUrl("https://gitlab.com/g/sub/repo", "commit", sha7) ===
          `https://gitlab.com/g/sub/repo/commit/${sha7}` &&
        remotePageUrl("https://bitbucket.org/team/repo", "branch", "feat/x") ===
          "https://bitbucket.org/team/repo/src/feat/x" &&
        remotePageUrl("https://bitbucket.org/team/repo", "commit", sha7) ===
          `https://bitbucket.org/team/repo/commits/${sha7}` &&
        remotePageUrl("https://dev.azure.com/org/proj/_git/repo", "branch", "feat/x") ===
          "https://dev.azure.com/org/proj/_git/repo?version=GBfeat%2Fx" &&
        remotePageUrl("https://org.visualstudio.com/proj/_git/repo", "commit", sha7) ===
          `https://org.visualstudio.com/proj/_git/repo/commit/${sha7}` &&
        remotePageUrl("not a url", "branch", "main") === ""
    );

    const winFile = pathLinkUrl("C:\\Users\\François\\café #1", true);
    const winCursor = pathLinkUrl("C:\\Users\\alex\\app", "cursor");
    const relIgnored = pathLinkUrl("relative/path", true);
    const previewHtml = ansiToHtml(
      render(
        payload,
        [
          { id: "cwd", link: true },
          { id: "git", link: true },
        ],
        {
          layout: "pills",
          color: "truecolor",
        }
      )
    );

    const cwdLinkField = widgetEditFields({ id: "cwd" }).find((f) => f.key === "link");
    const gitLinkField = widgetEditFields({ id: "git" }).find((f) => f.key === "link");
    const shaLinkField = widgetEditFields({ id: "gitSha" }).find((f) => f.key === "link");
    const linkSchema = buildConfigSchema().definitions.widget.properties.link;

    record(
      "pathLinkUrl preserves non-ASCII UTF-8, ansiToHtml strips OSC 8, and link is configurable",
      winFile === "file:///C:/Users/François/café%20%231" &&
        winCursor === "cursor://file/C:/Users/alex/app" &&
        relIgnored === "" &&
        !previewHtml.includes("]8;;") &&
        previewHtml.includes("f") &&
        Boolean(cwdLinkField && gitLinkField && shaLinkField) &&
        Array.isArray(linkSchema?.enum) &&
        linkSchema.enum.includes("vscode"),
      JSON.stringify({ winFile, winCursor, relIgnored, previewHtml })
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function testCacheHitColdWarn() {
  const usage = (input, read, created = 0) => ({
    context_window: {
      current_usage: {
        input_tokens: input,
        cache_read_input_tokens: read,
        cache_creation_input_tokens: created,
      },
    },
  });
  const show = (payload, options = {}, config = {}) =>
    render(payload, [{ id: "cacheHit", coldWarn: true, ...options }], config);
  const cold = usage(90000, 5000);

  const cases = [
    ["small prompt", usage(13050, 0), {}, false],
    ["large cold prompt", cold, {}, true],
    ["large warm prompt", usage(5225, 113928), {}, false],
    ["79,999 tokens", usage(79999, 0), {}, false],
    ["80,000 tokens", usage(80000, 0), {}, true],
    ["cache writes count toward the prompt size", usage(1000, 0, 79000), {}, true],
    ["24% hit", usage(76000, 24000), {}, true],
    ["25% hit", usage(75000, 25000), {}, false],
    ["coldMinTokens override", usage(50000, 0), { coldMinTokens: 50000 }, true],
    ["coldBelow override", usage(76000, 24000), { coldBelow: 10 }, false],
    ["coldBelow above 100 ignored", usage(5225, 113928), { coldBelow: 101 }, false],
    ["negative coldBelow ignored", usage(95000, 5000), { coldBelow: -5 }, true],
    ["negative coldMinTokens ignored", usage(13050, 0), { coldMinTokens: -1 }, false],
    ["fractional coldMinTokens ignored", usage(13050, 0), { coldMinTokens: 100.5 }, false],
    ["coldBelow 0 valid", usage(80000, 0), { coldBelow: 0 }, false],
    ["coldBelow 100 triggers below 100%", usage(5225, 113928), { coldBelow: 100 }, true],
    ["coldBelow 100 silent at 100%", usage(0, 100000), { coldBelow: 100 }, false],
    ["coldMinTokens 0 valid", usage(13050, 0), { coldMinTokens: 0 }, true],
    ["coldWarn false", cold, { coldWarn: false }, false],
    ["coldWarn unset", cold, { coldWarn: undefined }, false],
    ["compact drops the word", cold, { compact: true }, false],
  ];
  for (const [name, payload, options, expected] of cases) {
    for (const layout of ["pills", "lines", "classic"]) {
      const out = show(payload, options, { layout });
      record(
        `cacheHit coldWarn: ${name} (${layout})`,
        /\d%/.test(out) && out.includes(" cold") === expected,
        out
      );
    }
  }

  const noUsage = show({ context_window: { current_usage: null } });
  record("cacheHit coldWarn: hidden without usage", !noUsage.includes("%"), noUsage);

  for (const config of [
    { layout: "pills" },
    { layout: "pills", alerts: { style: "foreground" } },
    { layout: "lines" },
    { layout: "classic" },
  ]) {
    const raw = (options) =>
      renderStatusline(
        { ...cold, terminal_width: 0 },
        { ...defaultConfig(), ...config, widgets: [{ id: "cacheHit", compact: true, ...options }] },
        { color: "truecolor" }
      );
    const plain = raw({});
    const alert = raw({ coldWarn: true });
    record(
      `cacheHit coldWarn: compact keeps the alert color (${JSON.stringify(config)})`,
      alert !== plain && strip(alert) === strip(plain),
      JSON.stringify([plain, alert])
    );
  }

  const ascii = show(cold, {}, { ascii: true });
  record(
    "cacheHit coldWarn: ASCII uses !",
    ascii.includes("5% !") && /^[\x20-\x7e]*$/.test(ascii),
    ascii
  );
  for (const lang of SUPPORTED_LANGUAGES) {
    const out = show(cold, {}, { language: lang });
    record(`cacheHit coldWarn: ${lang}`, out.includes(`5% ${t("cold", lang)}`), out);
  }

  const keys = (id) => widgetEditFields({ id }).map((field) => field.key);
  record(
    "cacheHit coldWarn: offered only on cacheHit in the editor",
    keys("cacheHit").includes("coldWarn") && !keys("model").includes("coldWarn"),
    keys("cacheHit").join()
  );
  const issues = widgetOptionIssues({
    widgets: [
      { id: "cacheHit", coldWarn: "yes", coldBelow: 101, coldMinTokens: -1 },
      { id: "cacheHit", coldWarn: true, coldBelow: 10, coldMinTokens: 0 },
    ],
  });
  record(
    "cacheHit coldWarn: doctor flags invalid values only",
    issues.length === 3,
    JSON.stringify(issues)
  );
}

function testSessionIdWidget() {
  const uuid = "ae6fd031-c8b7-4bab-82de-c896dd8bf709";
  const show = (payload, widget = {}, config = {}) =>
    render(payload, [{ id: "sessionId", ...widget }], config);

  for (const layout of LAYOUT_ORDER) {
    const shortOut = show({ session_id: uuid }, {}, { layout }).trim();
    const fullOut = show({ session_id: uuid }, { full: true }, { layout }).trim();
    const compactFull = show(
      { session_id: uuid },
      { full: true, compact: true },
      { layout }
    ).trim();
    const rawShort = show({ session_id: uuid }, { raw: true }, { layout }).trim();
    const rawFull = show({ session_id: uuid }, { full: true, raw: true }, { layout }).trim();
    const clippedShort = show({ session_id: uuid }, { maxWidth: 6 }, { layout }).trim();
    const wideWithoutFull = show({ session_id: uuid }, { maxWidth: 12 }, { layout }).trim();
    const clippedFull = show({ session_id: uuid }, { full: true, maxWidth: 12 }, { layout }).trim();
    const compactClippedFull = show(
      { session_id: uuid },
      { full: true, maxWidth: 12, compact: true },
      { layout }
    ).trim();
    const compactWideCap = show(
      { session_id: "漢字漢字漢字" },
      { full: true, maxWidth: 8, compact: true },
      { layout }
    ).trim();
    const compactAsciiMax9 = show(
      { session_id: "1234 漢890123" },
      { full: true, maxWidth: 9, compact: true },
      { layout, ascii: true }
    ).trim();
    const wideCluster = "\u1100".repeat(5);
    const compactOversizedCluster = show(
      { session_id: wideCluster },
      { full: true, compact: true },
      { layout }
    ).trim();
    const clippedAscii = show(
      { session_id: uuid },
      { full: true, maxWidth: 12 },
      { layout, ascii: true }
    ).trim();
    record(
      `sessionId: renders short, full, compact, raw, maxWidth, and ASCII (${layout})`,
      shortOut === "🧵 Session ID: ae6fd031" &&
        fullOut === `🧵 Session ID: ${uuid}` &&
        compactFull === "🧵 Session ID: ae6fd031" &&
        rawShort === "ae6fd031" &&
        rawFull === uuid &&
        clippedShort === "🧵 Session ID: ae6fd…" &&
        wideWithoutFull === "🧵 Session ID: ae6fd031" &&
        clippedFull === "🧵 Session ID: ae6fd031-c8…" &&
        compactClippedFull === "🧵 Session ID: ae6fd031" &&
        compactWideCap === "🧵 Session ID: 漢字漢…" &&
        compactAsciiMax9 ===
          (layout === "pills" ? "[ Session ID: 1234... ]" : "Session ID: 1234...") &&
        compactOversizedCluster === `🧵 Session ID: ${wideCluster}` &&
        clippedAscii ===
          (layout === "pills" ? "[ Session ID: ae6fd031-... ]" : "Session ID: ae6fd031-...") &&
        /^[\x20-\x7e]*$/.test(clippedAscii),
      JSON.stringify({
        shortOut,
        fullOut,
        compactFull,
        rawShort,
        rawFull,
        clippedShort,
        wideWithoutFull,
        clippedFull,
        compactClippedFull,
        compactWideCap,
        compactAsciiMax9,
        compactOversizedCluster,
        clippedAscii,
      })
    );
  }

  const defaultOut = show({ session_id: uuid }).trim();
  const invalidWidths = [0, -1, "5", null];
  const nonBoolFull = [false, undefined, "yes", 1].map((full) => [
    full,
    show({ session_id: uuid }, { full }).trim(),
  ]);
  const badWidthOuts = invalidWidths.map((maxWidth) => [
    maxWidth,
    show({ session_id: uuid }, { maxWidth }).trim(),
  ]);
  record(
    "sessionId: full: false, non-boolean full, and invalid maxWidth match the 8-char default",
    nonBoolFull.every(([, out]) => out === defaultOut) &&
      badWidthOuts.every(([, out]) => out === defaultOut),
    JSON.stringify({ defaultOut, nonBoolFull, badWidthOuts })
  );

  const compact = show({ session_id: uuid }, {}, { compactLabels: true }).trim();
  const noEmoji = show({ session_id: uuid }, {}, { emojis: false }).trim();
  const minimalist = show({ session_id: uuid }, {}, { minimalist: true }).trim();
  const custom = show({ session_id: uuid }, { label: "SID", icon: "🪪" }).trim();
  const bareLabel = show({ session_id: uuid }, { label: "", icon: "" }).trim();
  const rawNoColor = renderStatusline(
    { session_id: uuid, terminal_width: 0 },
    { ...defaultConfig(), widgets: [{ id: "sessionId" }] },
    { color: "none" }
  );
  record(
    "sessionId: honors compactLabels, emojis: false, minimalist, custom label/icon, and color: none",
    compact === "🧵 Session ID ae6fd031" &&
      noEmoji === "Session ID: ae6fd031" &&
      minimalist === "ae6fd031" &&
      custom === "🪪 SID: ae6fd031" &&
      bareLabel === "ae6fd031" &&
      rawNoColor.includes("ae6fd031") &&
      !/\x1b\[[34]8;/.test(rawNoColor),
    JSON.stringify({ compact, noEmoji, minimalist, custom, bareLabel, rawNoColor })
  );

  const fallbacks = [
    { session_id: uuid },
    { conversation_id: "   ", session_id: uuid },
    { conversation_id: "\u200b\u200b\u200b", session_id: uuid },
    { conversation_id: " \u200b ", session_id: uuid },
    { conversation_id: null, session_id: uuid },
    { conversation_id: { bad: true }, session_id: uuid },
    { conversation_id: true, session_id: uuid },
    { conversation_id: NaN, session_id: uuid },
    { conversation_id: "\x1b[31m\x07", session_id: uuid },
  ];
  const emptyPayloads = [
    {},
    { conversation_id: "", session_id: "" },
    { conversation_id: "   ", session_id: "\x1b[31m" },
    { conversation_id: "\u200b\u200b\u200b", session_id: "\ufe0f" },
    { conversation_id: null, session_id: { bad: true } },
  ];
  const primaryOut = show({ conversation_id: "11111111-aaaa", session_id: uuid }).trim();
  const numOut = show({ conversation_id: 1234567890 }).trim();
  const zeroOut = show({ conversation_id: 0 }).trim();
  const shieldedFull = show({ conversation_id: `\u200b  ${uuid}  \u200b` }, { full: true }).trim();
  const sampleOut = show(sampleData()).trim();
  const failedFallbacks = fallbacks.filter((p) => show(p).trim() !== "🧵 Session ID: ae6fd031");
  const failedEmpties = emptyPayloads.filter((p) => show(p).trim() !== "");
  record(
    "sessionId: prefers conversation_id over session_id, handles numeric IDs, falls back on invisible/blank values, and hides when empty",
    primaryOut === "🧵 Session ID: 11111111" &&
      numOut === "🧵 Session ID: 12345678" &&
      zeroOut === "🧵 Session ID: 0" &&
      shieldedFull === `🧵 Session ID: ${uuid}` &&
      failedFallbacks.length === 0 &&
      failedEmpties.length === 0 &&
      sampleOut === "🧵 Session ID: a1b2c3d4",
    JSON.stringify({
      primaryOut,
      numOut,
      zeroOut,
      shieldedFull,
      sampleOut,
      failedFallbacks,
      failedEmpties,
    })
  );

  const withoutWidget = extractSession(
    { session_id: uuid, conversation_id: uuid },
    defaultConfig()
  );
  const withWidget = extractSession(
    { session_id: uuid },
    { ...defaultConfig(), widgets: [{ id: "sessionId" }] }
  );
  record(
    "extractSession only reads session_id/conversation_id when sessionId is configured",
    withoutWidget.sessionId === "" && withWidget.sessionId === uuid,
    JSON.stringify({ without: withoutWidget.sessionId, with: withWidget.sessionId })
  );

  const coder = "👩\u200d💻";
  const shortChecks = [
    [uuid, "ae6fd031"],
    ["12345678", "12345678"],
    ["abc", "abc"],
    ["1234567 extra", "1234567"],
    ["1234567 \u200b rest", "1234567"],
    ["12345678\u200b\u200frest", "12345678"],
    ["abc \u200b", "abc"],
    ["漢字漢字漢字漢字", "漢字漢字"],
    ["abcdefg漢", "abcdefg"],
    [`abcdef${coder}z`, `abcdef${coder}`],
    [`abcdefg${coder}`, "abcdefg"],
    ["e\u0301".repeat(10), "e\u0301".repeat(8)],
    [`${"\u200b".repeat(10)}  ae6fd031-rest`, "ae6fd031"],
    ["  ae6fd031-x  ", "ae6fd031"],
    ["\x1b[31m123456789\x1b[0m", "12345678"],
    ["\x1b]52;c;AAAA\x07ae6fd031-rest", "ae6fd031"],
    ["1234\n56789", "1234 567"],
    ["1234 \x1b[31m 56789", "1234 567"],
    [1234567890, "12345678"],
    ["\u200b\u200b\u200b", ""],
    ["", ""],
    [null, ""],
    [undefined, ""],
    [{}, ""],
  ];
  const shortFails = shortChecks.filter(([input, expected]) => shortSessionId(input) !== expected);
  record(
    "shortSessionId bounds width to 8 columns, trims invisible/edge spaces, and preserves grapheme clusters",
    shortFails.length === 0 &&
      cutToWidth("\u200babcdef", 0).out === "" &&
      cutToWidth("12345678\u200b\u200frest", 8).out === "12345678" &&
      clipText("12345678\u200b\u200frest", 9) === "12345678…",
    JSON.stringify({
      shortFails: shortFails.map(([input, expected]) => [input, expected, shortSessionId(input)]),
      cut8: cutToWidth("12345678\u200b\u200frest", 8).out,
      clip9: clipText("12345678\u200b\u200frest", 9),
    })
  );

  const rawHostile = renderStatusline(
    {
      session_id: "ae6fd031\x1b[31m\x1b]52;c;ZXZpbA==\x07\n-extra",
      terminal_width: 0,
    },
    { ...defaultConfig(), widgets: [{ id: "sessionId", full: true }] },
    { color: "none" }
  );
  const rawDoubleSpace = renderStatusline(
    { session_id: "abc \x1b[31m def", terminal_width: 0 },
    { ...defaultConfig(), widgets: [{ id: "sessionId", full: true }] },
    { color: "none" }
  );
  record(
    "sessionId: strips CSI/OSC escape sequences and collapses newlines and adjacent spaces",
    rawHostile.includes("ae6fd031 -extra") &&
      !rawHostile.includes("\x1b[31m") &&
      !rawHostile.includes("]52;") &&
      !rawHostile.includes("\x07") &&
      !rawHostile.includes("\n") &&
      rawDoubleSpace.includes("🧵 Session ID: abc def") &&
      !rawDoubleSpace.includes("\x1b[31m"),
    JSON.stringify({ rawHostile, rawDoubleSpace })
  );

  const missingLangs = SUPPORTED_LANGUAGES.filter(
    (lang) =>
      show({ session_id: uuid }, {}, { language: lang }).trim() !==
      `🧵 ${t("tag_session_id", lang)}: ae6fd031`
  );
  record(
    "sessionId: renders localized tag across all bar languages",
    missingLangs.length === 0,
    missingLangs.join(", ")
  );

  const fullField = widgetEditFields({ id: "sessionId" }).find((f) => f.key === "full");
  const extraFullWidgets = [...VALID_WIDGET_IDS].filter(
    (id) => id !== "sessionId" && widgetEditFields({ id }).some((f) => f.key === "full")
  );
  const schemaFullType = buildConfigSchema().definitions.widget.properties.full?.type;
  record(
    "sessionId: full option is offered only on sessionId with boolean schema",
    Boolean(fullField) &&
      fullField.label === "Full ID" &&
      JSON.stringify(fullField.values) === JSON.stringify([undefined, true]) &&
      fullField.show(undefined) === "off" &&
      fullField.show(true) === "on" &&
      extraFullWidgets.length === 0 &&
      schemaFullType === "boolean",
    JSON.stringify({ fullField, extraFullWidgets, schemaFullType })
  );

  const issues = widgetOptionIssues({
    widgets: [
      { id: "sessionId", full: "yes" },
      { id: "sessionId", full: true },
      { id: "sessionId", full: false },
    ],
  });
  record(
    "sessionId: doctor flags non-boolean full values only",
    issues.length === 1 && issues[0].includes("invalid full"),
    JSON.stringify(issues)
  );

  const presetsWithSid = Object.keys(PRESETS).filter((name) =>
    PRESETS[name].widgets.some((w) => w.id === "sessionId")
  );
  const inDefault = defaultConfig().widgets.some((w) => w.id === "sessionId");
  record(
    "sessionId: stays opt-in and absent from default config and built-in presets",
    !inDefault && presetsWithSid.length === 0,
    JSON.stringify({ inDefault, presetsWithSid })
  );
}

module.exports = { run };
