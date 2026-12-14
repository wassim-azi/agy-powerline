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
    const pair = line.match(/^([a-z]+):\s*(.+)$/);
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
  const withEmails = [];
  const mentioned = [];
  for (const dir of dirs) {
    const file = path.join(SKILLS, dir, "SKILL.md");
    const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    const parsed = frontmatter(text);
    const fields = parsed?.fields;
    if (
      !parsed ||
      !parsed.body ||
      !fields?.description ||
      fields.name !== dir ||
      !/^[a-z0-9-]+$/.test(dir)
    ) {
      bad.push(dir);
    }
    if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) {
      withEmails.push(dir);
    }
    for (const match of text.matchAll(
      /(?:npx (?:-y )?agy-powerline(?:@latest)?|src\/index\.js) ([a-z]+)([^`\n|]*)/g
    )) {
      mentioned.push({
        skill: dir,
        command: match[1],
        flags: [...match[2].matchAll(/--([a-z-]+)/g)].map((flag) => flag[1]),
      });
    }
  }
  record(
    "every skill has valid frontmatter, a description, a name equal to its folder, and a body",
    dirs.length >= EXPECTED_SKILLS.length && bad.length === 0,
    bad.join(", ")
  );
  record("no skill contains an email address", withEmails.length === 0, withEmails.join(", "));

  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  const missingInReadme = dirs.filter((dir) => !readme.includes(`\`${dir}\``));
  record(
    "README.md documents every skill in skills/",
    missingInReadme.length === 0,
    `missing: ${missingInReadme.join(", ")}`
  );

  const help = runCli(["--help"]).stdout;
  const commands = new Set(
    [...help.slice(help.indexOf("Commands:")).matchAll(/^ {2}([a-z]+)/gm)].map((m) => m[1])
  );
  const flags = new Map();
  const unknown = mentioned.filter(({ command, flags: used }) => {
    if (!commands.has(command)) {
      return true;
    }
    if (!flags.has(command)) {
      flags.set(command, commandFlags(command));
    }
    return used.some((flag) => !flags.get(command).has(flag));
  });
  record(
    "every command and flag a skill tells the agent to run exists",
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
