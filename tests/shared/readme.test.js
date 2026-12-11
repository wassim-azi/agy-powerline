// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const path = require("path");
const { record, runCli } = require("../helpers");
const { VALID_WIDGET_IDS, PRESETS, LAYOUT_ORDER } = require("../../src/lib/config");
const { THEME_ORDER } = require("../../src/lib/themes");
const { settingsPage } = require("../../scripts/site/generated-pages");
const { isAgentLogin } = require("../../scripts/community/credits");

// The README and every docs/i18n/README.<lang>.md translation list the same
// widgets, themes, presets and commands, and link each other from their
// language switcher, so a translation can't quietly fall behind the code.
const ROOT = path.join(__dirname, "..", "..");
const I18N_DIR = "docs/i18n";
const TRANSLATED_README_FILE = /^README\.[a-z]{2}(-[A-Z]{2})?\.md$/;
// Layout pieces rather than widgets: the READMEs describe them in prose.
const UNLISTED_WIDGETS = new Set(["separator", "lineBreak"]);

function readmeFiles() {
  const rootFiles = fs
    .readdirSync(ROOT)
    .filter((file) => file === "README.md" || TRANSLATED_README_FILE.test(file))
    .sort();
  const i18nDir = path.join(ROOT, I18N_DIR);
  const translated = fs.existsSync(i18nDir)
    ? fs
        .readdirSync(i18nDir)
        .filter((file) => TRANSLATED_README_FILE.test(file))
        .sort()
        .map((file) => `${I18N_DIR}/${file}`)
    : [];
  return [...rootFiles, ...translated];
}

// From --help, so the list of commands lives in one place (src/index.js).
function commandNames() {
  const help = runCli(["--help"]).stdout;
  const commands = help.slice(help.indexOf("Commands:"));
  return [...commands.matchAll(/^ {2}([a-z]+)/gm)].map((match) => match[1]);
}

async function run() {
  const files = readmeFiles();
  const commands = commandNames();
  const ids = [
    ...[...VALID_WIDGET_IDS].filter((id) => !UNLISTED_WIDGETS.has(id)),
    ...THEME_ORDER,
    ...Object.keys(PRESETS),
  ];

  const strayRootTranslations = files.filter((file) => TRANSLATED_README_FILE.test(file));
  record(
    "the README check finds README.md, docs/i18n translations and the commands",
    files.includes("README.md") &&
      files.some((file) => file.startsWith(`${I18N_DIR}/`)) &&
      strayRootTranslations.length === 0 &&
      commands.includes("init"),
    `${files.join(", ")} / ${commands.join(", ")}`
  );

  for (const file of files) {
    const text = fs.readFileSync(path.join(ROOT, file), "utf8");
    const fromDir = path.posix.dirname(file);
    const missingIds = ids.filter((id) => !text.includes(`\`${id}\``));
    const missingCommands = commands.filter((name) => !text.includes(`npx agy-powerline ${name}`));
    const missingLinks = files
      .filter((other) => other !== file)
      .map((other) => path.posix.relative(fromDir, other))
      .filter((href) => !text.includes(`](${href})`));

    record(
      `${file} lists every widget, theme and preset id`,
      missingIds.length === 0,
      `missing: ${missingIds.join(", ")}`
    );
    record(
      `${file} lists every command`,
      missingCommands.length === 0,
      `missing: ${missingCommands.join(", ")}`
    );
    record(
      `${file} links every other README from its language switcher`,
      missingLinks.length === 0,
      `missing: ${missingLinks.join(", ")}`
    );
  }

  const llms = fs.readFileSync(path.join(ROOT, "llms.txt"), "utf8");
  const missingLlmsIds = ids.filter((id) => !llms.includes(`\`${id}\``));
  const missingLayouts = LAYOUT_ORDER.filter((id) => !llms.includes(`\`${id}\``));
  const missingCommands = commands.filter((name) => !llms.includes(`npx agy-powerline ${name}`));

  record(
    "llms.txt lists every widget, theme and preset id",
    missingLlmsIds.length === 0,
    `missing: ${missingLlmsIds.join(", ")}`
  );
  record(
    "llms.txt lists every layout id",
    missingLayouts.length === 0,
    `missing: ${missingLayouts.join(", ")}`
  );
  record(
    "llms.txt lists every command",
    missingCommands.length === 0,
    `missing: ${missingCommands.join(", ")}`
  );

  // The settings page (agy-powerline.com/settings/) is the list of bar-wide
  // settings; llms.txt names each one next to its link.
  const settingKeys = [...settingsPage().markdown.matchAll(/^## (\S+)$/gm)].map((m) => m[1]);
  const settingsLine = llms.split("\n").find((line) => line.includes("/settings/")) || "";
  const missingSettings = settingKeys.filter((key) => !settingsLine.includes(`\`${key}\``));
  record(
    "llms.txt lists every setting on the settings page",
    settingKeys.length > 0 && missingSettings.length === 0,
    `missing: ${missingSettings.join(", ")}`
  );
  // Every contributor thanked in the changelog is in the contributors list,
  // which feeds the README tables and agy-powerline.com/contributors/.
  const changelog = fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8");
  const rc = JSON.parse(fs.readFileSync(path.join(ROOT, ".all-contributorsrc"), "utf8"));
  const listed = new Set((rc.contributors || []).map((c) => c.login.toLowerCase()));
  const thanked = [...changelog.matchAll(/thanks @([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/gi)].map(
    (m) => m[1]
  );
  const uncredited = [...new Set(thanked.filter((login) => !listed.has(login.toLowerCase())))];
  const agents = [...listed, ...thanked.map((login) => login.toLowerCase())].filter(isAgentLogin);
  record(
    "no AI agent account is credited in .all-contributorsrc or CHANGELOG.md",
    agents.length === 0,
    `remove: ${[...new Set(agents)].join(", ")}`
  );
  record(
    "every login thanked in CHANGELOG.md is in .all-contributorsrc",
    thanked.length > 0 && uncredited.length === 0,
    `missing from .all-contributorsrc: ${uncredited.join(", ")}`
  );
  record(
    "llms.txt contains no email addresses",
    !/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(llms),
    "no email addresses allowed"
  );
}

module.exports = { run };
