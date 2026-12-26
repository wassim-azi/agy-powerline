// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { NODE, record, runCli } = require("../helpers");
const { WIDGET_CATALOG } = require("../../src/lib/catalog");
const { THEME_ORDER } = require("../../src/lib/themes");
const { LINKS: SITE_LINKS } = require("../../scripts/site/pages-config");

// The agy plugin (`agy plugin install <repo>`): plugin.json and the skills in
// skills/. agy's schema allows no other manifest keys, the Antigravity
// Marketplace lists a plugin only with the fields in MARKETPLACE_KEYS
// (https://antigravity.google/docs/build-plugins/), and the skills tell an
// agent which commands to run, so those commands and flags must exist.
const ROOT = path.join(__dirname, "..", "..");
const SKILLS = path.join(ROOT, "skills");
const EXPECTED_SKILLS = [
  "agy-powerline-setup",
  "agy-powerline-customize",
  "agy-powerline-troubleshoot",
  "agy-powerline-usage",
  "agy-powerline-quota",
  "agy-powerline-diagnostics",
];
const ALLOWED_SKILL_KEYS = new Set([
  "name",
  "description",
  "license",
  "compatibility",
  "disable-slash-command",
  "disable-model-invocation",
  "allowed-tools",
]);
const USAGE_WINDOWS = new Set(["7d", "14d", "30d", "90d"]);
const SCHEMA_KEYS = [
  "$schema",
  "name",
  "displayName",
  "description",
  "version",
  "disabled",
  "logo",
  "suggestedPrompts",
  "skills",
  "author",
  "homepage",
  "repository",
  "license",
  "keywords",
  "extensions",
];
const MARKETPLACE_KEYS = [
  "name",
  "displayName",
  "description",
  "version",
  "logo",
  "suggestedPrompts",
  "author",
];

// The logo is the site icon (scripts/site/favicon.svg) with a transparent
// margin, as the Marketplace asks; the same shapes keep the two in step.
function logoProblems(manifest) {
  const file = typeof manifest?.logo === "string" ? path.join(ROOT, manifest.logo) : "";
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) {
    return "logo file missing";
  }
  const logo = fs.readFileSync(file, "utf8");
  const favicon = fs.readFileSync(path.join(ROOT, "scripts", "site", "favicon.svg"), "utf8");
  const box = logo.match(/viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/);
  if (!box || box[3] !== box[4]) {
    return "logo is not a square SVG";
  }
  const shapes = (svg) => svg.slice(svg.indexOf(">") + 1).trim();
  return shapes(logo) === shapes(favicon) ? "" : "logo shapes differ from the site icon";
}

function frontmatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    return null;
  }
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const pair = line.match(/^([a-z][a-z0-9-]*):\s*(.+)$/);
    if (!pair) {
      return null;
    }
    fields[pair[1]] = pair[2].trim();
  }
  return { fields, body: match[2].trim() };
}

// "--yes" and friends for one command, from its --help.
function commandFlags(name) {
  const help = runCli(["help", name]).stdout;
  return new Set([...help.matchAll(/--([a-z-]+)/g)].map((match) => match[1]));
}

function toolAvailable(cmd, args) {
  const res = spawnSync(cmd, args, { encoding: "utf8", windowsHide: true });
  return !res.error && res.status === 0;
}

async function run() {
  let manifest = null;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "plugin.json"), "utf8"));
  } catch {
    // Reported below.
  }
  const keys = Object.keys(manifest || {});
  record(
    "plugin.json has only schema keys, every Marketplace field, and a kebab-case name",
    manifest !== null &&
      keys.every((key) => SCHEMA_KEYS.includes(key)) &&
      MARKETPLACE_KEYS.every((key) => keys.includes(key)) &&
      manifest.$schema === "https://antigravity.google/schemas/v1/plugin.json" &&
      /^[a-z0-9]+(-[a-z0-9]+)*$/.test(manifest.name),
    JSON.stringify(keys)
  );

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  record(
    "plugin.json's version is package.json's",
    manifest?.version === pkg.version,
    `${manifest?.version} vs ${pkg.version}`
  );

  const https = (url) => typeof url === "string" && url.startsWith("https://");
  const prompts = manifest?.suggestedPrompts;
  record(
    "plugin.json's Marketplace fields follow Google's rules",
    manifest?.description?.length >= 120 &&
      manifest.description.length <= 160 &&
      Array.isArray(prompts) &&
      prompts.length >= 1 &&
      prompts.length <= 3 &&
      prompts.every((prompt) => typeof prompt === "string" && prompt.trim() !== "") &&
      https(manifest.author?.url) &&
      https(manifest.homepage) &&
      https(manifest.repository) &&
      manifest.license === pkg.license &&
      manifest.keywords?.every((word) => word === word.toLowerCase()),
    `description ${manifest?.description?.length} chars, ${prompts?.length} prompts`
  );

  const logo = logoProblems(manifest);
  record("plugin.json's logo is a square SVG of the site icon", logo === "", logo);

  const widgets = WIDGET_CATALOG.filter((w) => !["separator", "lineBreak"].includes(w.id)).length;
  const themes = THEME_ORDER.filter((id) => id !== "custom").length;
  record(
    "plugin.json's description counts the widgets and themes there are",
    manifest?.description?.includes(`${widgets} widgets`) &&
      manifest.description.includes(`${themes} themes`),
    `${widgets} widgets, ${themes} themes: ${manifest?.description}`
  );

  const entries = fs.readdirSync(SKILLS, { withFileTypes: true });
  const dirs = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const nonDirs = entries.filter((entry) => !entry.isDirectory()).map((entry) => entry.name);
  const missingSkills = EXPECTED_SKILLS.filter((name) => !dirs.includes(name));
  record(
    "skills/ contains all expected Antigravity skill folders and no stray files",
    nonDirs.length === 0 && missingSkills.length === 0,
    [
      nonDirs.length ? `non-dirs: ${nonDirs.join(", ")}` : "",
      missingSkills.length ? `missing: ${missingSkills.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("; ")
  );

  const bad = [];
  const oversized = [];
  const seenNames = new Set();
  const duplicateNames = [];
  const withEmails = [];
  const brokenLinks = [];
  const mentioned = [];
  for (const dir of dirs) {
    const file = path.join(SKILLS, dir, "SKILL.md");
    const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    const parsed = frontmatter(text);
    const fields = parsed?.fields;
    const unknownKeys = fields
      ? Object.keys(fields).filter((key) => !ALLOWED_SKILL_KEYS.has(key))
      : [];
    if (
      !parsed ||
      !parsed.body ||
      !fields?.description ||
      fields.description.length > 1024 ||
      fields.name !== dir ||
      dir.length > 64 ||
      !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(dir) ||
      unknownKeys.length > 0
    ) {
      bad.push(dir);
    }
    if (fields?.name) {
      if (seenNames.has(fields.name)) {
        duplicateNames.push(fields.name);
      }
      seenNames.add(fields.name);
    }
    if (
      parsed?.body &&
      (Buffer.byteLength(parsed.body, "utf8") > 24000 || text.split(/\r?\n/).length > 500)
    ) {
      oversized.push(dir);
    }
    if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) {
      withEmails.push(dir);
    }
    for (const match of text.matchAll(
      /https:\/\/github\.com\/wassim-azi\/agy-powerline\/blob\/main\/([^\s)`>]+)/g
    )) {
      const target = path.join(ROOT, match[1].replace(/[.,;:]+$/, ""));
      if (!fs.existsSync(target)) {
        brokenLinks.push(`${dir}: ${match[0]}`);
      }
    }
    for (const match of text.matchAll(/https:\/\/agy-powerline\.com\/([^\s)`>#]+)/g)) {
      const route = match[1].replace(/[.,;:]+$/, "");
      if (!Object.hasOwn(SITE_LINKS, route)) {
        brokenLinks.push(`${dir}: ${match[0]}`);
      }
    }
    for (const match of text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const href = match[1];
      if (!/^(https?:|mailto:|#)/.test(href)) {
        const clean = href.split("#")[0];
        const target = path.resolve(SKILLS, dir, clean);
        if (!target.startsWith(ROOT + path.sep) || !fs.existsSync(target)) {
          brokenLinks.push(`${dir}: ${href}`);
        }
      }
    }
    for (const match of text.matchAll(
      /(?:npx (?:-y )?agy-powerline(?:@latest)?|src\/index\.js) ([a-z]+)([^`\n|]*)/g
    )) {
      mentioned.push({
        skill: dir,
        command: match[1],
        rest: match[2],
        flags: [...match[2].matchAll(/--([a-z-]+)/g)].map((flag) => flag[1]),
      });
    }
  }
  record(
    "every skill has valid frontmatter, unique strict kebab-case name, <=1024 description, and a body",
    dirs.length >= EXPECTED_SKILLS.length && bad.length === 0 && duplicateNames.length === 0,
    [
      bad.length ? `invalid: ${bad.join(", ")}` : "",
      duplicateNames.length ? `duplicates: ${duplicateNames.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("; ")
  );
  record(
    "every skill stays within Antigravity's body size limits (<=24KB, <=500 lines)",
    oversized.length === 0,
    oversized.join(", ")
  );
  const doctorOptions = [
    "budgetMode",
    "forecast",
    "fixedWidth",
    "full",
    "showAbove",
    "showBelow",
    "color",
    "textColor",
    "warnColor",
    "critColor",
    "compactionLimit",
    "bucket",
  ];
  const unexplained = [];
  for (const dir of ["agy-powerline-diagnostics", "agy-powerline-troubleshoot"]) {
    const text = fs.readFileSync(path.join(SKILLS, dir, "SKILL.md"), "utf8");
    const line =
      text.split("\n").find((l) => l.includes("doctor") && l.includes("budgetMode")) || "";
    unexplained.push(
      ...doctorOptions.filter((key) => !line.includes(`\`${key}\``)).map((key) => `${dir}: ${key}`)
    );
  }
  record(
    "the diagnostics and troubleshoot skills name every widget option doctor warns about",
    unexplained.length === 0,
    unexplained.join(", ")
  );
  record("no skill contains an email address", withEmails.length === 0, withEmails.join(", "));
  record(
    "every repository, site, and relative link in SKILL.md exists",
    brokenLinks.length === 0,
    brokenLinks.join("; ")
  );

  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  const missingInReadme = dirs.filter(
    (dir) =>
      !readme.includes(`\`${dir}\``) ||
      !readme.includes(`/${dir}`) ||
      !readme.includes(`skills/${dir}/SKILL.md`)
  );
  record(
    "README.md documents every skill with link, slash invocation, and when-to-use guidance",
    missingInReadme.length === 0 && readme.includes("When to use it"),
    missingInReadme.length
      ? `missing: ${missingInReadme.join(", ")}`
      : 'missing "When to use it" column'
  );

  const i18nReadmes = fs
    .readdirSync(path.join(ROOT, "docs", "i18n"))
    .filter((file) => /^README\.[a-z]{2}(-[A-Z]{2})?\.md$/.test(file))
    .sort();
  const missingInI18n = i18nReadmes.flatMap((file) => {
    const text = fs.readFileSync(path.join(ROOT, "docs", "i18n", file), "utf8");
    return dirs
      .filter(
        (dir) =>
          !text.includes(`\`${dir}\``) ||
          !text.includes(`/${dir}`) ||
          !text.includes(`../../skills/${dir}/SKILL.md`)
      )
      .map((dir) => `${file}:${dir}`);
  });
  record(
    "every translated README documents every skill with link and slash invocation",
    i18nReadmes.length > 0 && missingInI18n.length === 0,
    missingInI18n.join(", ")
  );

  const help = runCli(["--help"]).stdout;
  const commands = new Set(
    [...help.slice(help.indexOf("Commands:")).matchAll(/^ {2}([a-z]+)/gm)].map((m) => m[1])
  );
  const flags = new Map();
  const unknown = mentioned.filter(({ command, rest, flags: used }) => {
    if (!commands.has(command)) {
      return true;
    }
    if (!flags.has(command)) {
      flags.set(command, commandFlags(command));
    }
    if (used.some((flag) => !flags.get(command).has(flag))) {
      return true;
    }
    if (command === "usage") {
      const arg = rest.trim().split(/\s+/)[0];
      if (arg && !arg.startsWith("-") && !USAGE_WINDOWS.has(arg)) {
        return true;
      }
    }
    return false;
  });
  record(
    "every command, flag, and usage window a skill tells the agent to run exists",
    mentioned.length > 5 && unknown.length === 0,
    JSON.stringify(unknown)
  );

  const archiveScript = fs.readFileSync(
    path.join(ROOT, "scripts", "release", "plugin-archives.js"),
    "utf8"
  );
  let archiveCheckOk = /"skills"/.test(archiveScript);
  let archiveDetail = 'scripts/release/plugin-archives.js does not copy "skills"';
  if (archiveCheckOk && toolAvailable("tar", ["--version"]) && toolAvailable("zip", ["-v"])) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agy-plugin-archive-test-"));
    try {
      const built = spawnSync(
        NODE,
        [path.join(ROOT, "scripts", "release", "plugin-archives.js"), tmp],
        { encoding: "utf8", windowsHide: true }
      );
      if (built.status !== 0) {
        archiveCheckOk = false;
        archiveDetail = built.stderr || built.stdout || `exit ${built.status}`;
      } else {
        const [tarName, zipName] = built.stdout.trim().split(/\r?\n/);
        const tarEntries = new Set(
          spawnSync("tar", ["-tzf", path.join(tmp, tarName)], { encoding: "utf8" })
            .stdout.trim()
            .split(/\r?\n/)
        );
        const zipEntries = new Set(
          spawnSync("zip", ["-Z1", path.join(tmp, zipName)], { encoding: "utf8" })
            .stdout.trim()
            .split(/\r?\n/)
        );
        const missingArchiveEntries = dirs.flatMap((dir) => {
          const entry = `agy-powerline/skills/${dir}/SKILL.md`;
          const missingIn = [];
          if (!tarEntries.has(entry)) missingIn.push(`tar:${entry}`);
          if (!zipEntries.has(entry)) missingIn.push(`zip:${entry}`);
          return missingIn;
        });
        // Check zip list using unzip -Z1 if `zip -Z1` is unsupported by Info-ZIP.
        if (
          missingArchiveEntries.some((m) => m.startsWith("zip:")) &&
          toolAvailable("unzip", ["-v"])
        ) {
          const unzipEntries = new Set(
            spawnSync("unzip", ["-Z1", path.join(tmp, zipName)], { encoding: "utf8" })
              .stdout.trim()
              .split(/\r?\n/)
          );
          const filtered = missingArchiveEntries.filter(
            (m) => !m.startsWith("zip:") || !unzipEntries.has(m.slice(4))
          );
          archiveCheckOk = filtered.length === 0;
          archiveDetail = filtered.join(", ");
        } else {
          archiveCheckOk = missingArchiveEntries.length === 0;
          archiveDetail = missingArchiveEntries.join(", ");
        }
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  record("plugin release archives include every skill's SKILL.md", archiveCheckOk, archiveDetail);
}

module.exports = { run };
