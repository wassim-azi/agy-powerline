# Contributing to agy-powerline

First off, thank you for considering contributing to **agy-powerline**! 🎉

This document explains how to set up the development environment, the architecture of the project, how to add new widgets and themes, and how to verify your changes.

---

Using an AI coding agent (Antigravity CLI, Claude Code, Codex, Cursor, Copilot, ...)? It picks up [AGENTS.md](../AGENTS.md), which gives it the commands, rules and workflow below in condensed form.

## 🛠️ Quickstart & Development Setup

1. **Clone the repository:**

   ```bash
   git clone https://github.com/wassim-azi/agy-powerline.git
   cd agy-powerline
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

   This also turns on the repo's git hooks (`.githooks/`): before each commit, Prettier and ESLint check your staged files, and your commit message is checked against the rules below. If a hook stops you, it tells you the command that fixes it.

3. **Run the checks CI runs:**

   ```bash
   npm test              # all tests
   npm run lint          # ESLint
   npm run format:check  # Prettier (npm run format fixes it)
   ```

   If you also run `typos` or `lychee` locally, pass `--config .github/typos.toml` or `--config .github/lychee.toml`.

4. **Test live rendering locally:**

   ```bash
   # Render demo data in pills layout:
   node src/index.js render --demo

   # Render demo data in ASCII mode:
   node src/index.js render --demo --ascii

   # Test with custom JSON input:
   cat tests/fixtures/antigravity-1.3.0.json | node src/index.js render
   ```

5. **Run system diagnostics:**
   ```bash
   node src/index.js doctor
   ```

### 🔄 Seeing Your Changes in Live Antigravity

Antigravity executes the runtime scripts installed in `~/.agy-powerline/`. If you are modifying files in `src/` and want to test them inside your real Antigravity prompt:

- **Quick Sync**:

  ```bash
  node src/index.js init --yes
  ```

  _(Until you do, Antigravity keeps running the copy installed in `~/.agy-powerline/`, not your changes in `src/`.)_

- **Direct Repo Link (Zero re-init)**:
  Inside Antigravity, point the statusline directly to your development repository:
  ```text
  /statusline node <abs-path-to-repo>/src/index.js
  ```

### 💡 Contextual / Auto-Hiding Widgets

Keep in mind that widgets such as `sandbox` and `artifacts` **auto-hide when inactive or count is 0** to keep the terminal prompt clean and distraction-free.

To test these states locally without waiting for real Antigravity session triggers, feed the sample fixtures. Both use Antigravity's real payload format: `antigravity-1.3.0.json` is a cleaned capture from agy 1.3.0, and `antigravity-near-limits.json` is the same payload edited to low quotas, a 91% context, an active sandbox and a dirty branch.

```bash
# A real session payload:
cat tests/fixtures/antigravity-1.3.0.json | node src/index.js render

# Low quotas, high context, sandbox and a dirty branch:
cat tests/fixtures/antigravity-near-limits.json | node src/index.js render
```

---

## 🏗️ Architecture Overview

The codebase is organized into small, focused modules without heavy frameworks or unnecessary abstractions:

```
agy-powerline/
├── src/
│   ├── index.js              # CLI entry point (Node's built-in util.parseArgs)
│   ├── cli/                  # One file per command (default, init, configure [interactive editor TUI],
│   │                         # theme, gradient, layout, preset, caps, export, import,
│   │                         # doctor, report, uninstall), bundle.js (builds the one-file installed runtime),
│   │                         # tui-style.js, repo-url.js and config-guard.js
│   ├── lib/
│   │   ├── shared.js         # renderStatusline(), the rendering entry point
│   │   ├── session.js        # Extracts & normalizes fields from Antigravity's JSON payload
│   │   ├── quota-family.js   # Matches the model to its quota bucket family
│   │   ├── context-limit.js  # Resolves the context window and compaction ceiling
│   │   ├── usage.js          # Read-only conversation SQLite reader + .usage-cache.json
│   │   ├── catalog.js        # Widget ids, labels, descriptions and summaries
│   │   ├── config.js         # Configuration loading, validation, defaults, LAYOUT_ORDER and presets
│   │   ├── config-check.js   # Known-key/value checks used by doctor and schema tests
│   │   ├── widget-style.js   # Each widget's icon and label (WIDGET_TAGS), colors, raw and pace options
│   │   ├── widget-options.js # Shared per-widget option descriptors for the editor TUI and schema
│   │   ├── fit.js            # Keeps rows within the terminal width (DROP_ORDER / wrap overflow)
│   │   ├── colors.js         # Truecolor / 256 / NO_COLOR ANSI escape sequences
│   │   ├── themes.js         # Built-in themes (dark-*, light-*, colorblind-*)
│   │   ├── powerline.js      # Caps, separators and powerline styles
│   │   ├── formatters.js     # Text helpers, OSC 8 links, sanitizing (stripControl, sanitizeDeep)
│   │   ├── i18n.js           # The bar's own words in each language (MESSAGES, t())
│   │   ├── git.js            # Branch, dirty state, stashes, worktrees and ahead/behind, with timeouts
│   │   ├── exec.js           # The exec (shell command) widget
│   │   ├── log.js            # Local problem log
│   │   ├── payload-dump.js   # Privacy-safe payload dumps for bug reports
│   │   ├── mock-data.js      # Sample payload for render --demo and the interactive editor preview
│   │   ├── paths.js          # Cross-platform paths, safe settings writes, RUNTIME_FILES
│   │   ├── run.js, prompt.js # Command runner for doctor; yes/no prompts
│   │   └── layouts/
│   │       ├── pills.js      # Powerline capsule layout
│   │       └── lines.js      # Colored-text lines layout and Classic layout (25-dot / block meters)
│   └── runtime/
│       └── statusline.js     # Runtime script executed by Antigravity on every refresh; init
│                             # joins it with RUNTIME_FILES into one installed statusline.js
├── docs/                     # User docs beyond the README: configuration, install, troubleshooting, payload, faq, guides/, i18n/
├── skills/                   # Antigravity plugin skills (setup and customize), tested by plugin.test.js
├── tests/
│   ├── shared.js             # node:test entry for the cross-platform suites
│   ├── platform.js           # node:test entry for the current OS's launcher suite
│   ├── register.js           # Turns each suite's record() checks into node:test subtests
│   ├── update-snapshots.js   # Rewrites tests/snapshots/ (npm run test:update)
│   ├── fixtures/             # Sample Antigravity JSON payloads
│   ├── snapshots/            # Expected bar output, one file per input
│   ├── shared/               # Cross-platform rendering & configuration tests
│   └── platform/             # Windows / macOS / Linux launcher tests
└── scripts/
    ├── configurator/         # npm run configurator: builds the browser configurator bundle
    ├── demo/                 # VHS tape (demo.tape) that records assets/demo.gif
    ├── gallery/              # npm run gallery / screenshots: home.html, themes.html and theme SVGs
    ├── hooks/                # Git hooks: pre-commit (Prettier, ESLint), commit-msg
    ├── release/              # Plugin archives attached to each GitHub release
    └── site/                 # agy-powerline.com builder (build.js [MARKDOWN_PAGES, GUIDES], layout.js, doc-page.js,
                              # markdown.js, home-text.js, images.js [og/manifest.json, assets/site/art/],
                              # config-schema.js, content/{about,privacy,terms}.md, assets/site/fonts/)
```

---

## 🧩 How to Add a New Widget (5 Steps)

Adding a widget to `agy-powerline` takes 5 straightforward steps:

### 1. Register the widget in the Catalog

In `src/lib/catalog.js`, add your widget definition to `WIDGET_CATALOG`:

```javascript
{
  id: "my_widget",
  label: "My Widget",
  unique: true,
  description: "one sentence for the editor details panel",
  summary: "six words at most",
},
```

`summary` is what the interactive editor lists show next to the label, so keep it to six words; `description` is the full sentence in the details panel.

### 2. Whitelist the widget ID and give it a drop rank

In `src/lib/config.js`, add `"my_widget"` to the `VALID_WIDGET_IDS` set:

```javascript
const VALID_WIDGET_IDS = new Set([
  // ...
  "my_widget",
]);
```

In `src/lib/fit.js`, add it to `DROP_ORDER`. On a narrow terminal, widgets earlier in that list are hidden first, so place it by how much users would miss it. A test fails if a catalog widget is missing there.

### 3. Implement the Widget Renderer in both layouts

Read any new payload field in `src/lib/session.js` (as a number or sanitized text, never raw), give the widget its icon and label in `WIDGET_TAGS` (`src/lib/widget-style.js`), then add a `case` in **both** layouts. Both layouts take the icon and label from that table, so they read the same. Return `null` when there is nothing to show, so the widget hides.

In `src/lib/widget-style.js`:

```javascript
const WIDGET_TAGS = {
  // ...
  my_widget: { icon: "🏷️", name: "Mine" },
};
```

In `src/lib/layouts/pills.js`, inside `buildSegment`:

```javascript
case "my_widget":
  if (!session.myProperty) {
    return null;
  }
  return pill(colors.meta, lbl(session.myProperty));
```

In `src/lib/layouts/lines.js`, inside `buildLinesSegment`:

```javascript
case "my_widget":
  if (!session.myProperty) {
    return null;
  }
  return fg(palette.text) + tag() + session.myProperty + RESET;
```

### 4. Add Unit Tests

In `tests/shared/renderer.test.js`, add an assertion verifying that your widget renders properly:

```javascript
const output = renderStatusline(
  { ...sampleData(), myProperty: "test-value" },
  { ...defaultConfig(), widgets: [{ id: "my_widget" }] }
);
record("Pills layout renders my_widget", /test-value/.test(output));
```

Run `npm test` to ensure it passes, then `npm run test:update` if the bar's output changed on purpose.

### 5. Document it

Add the widget to the widget table in `README.md` (and the same row in every translation, `docs/i18n/README.<lang>.md`; a description in English is fine if you don't speak the language) and to the Widgets list in `docs/configuration.md`, add a `CHANGELOG.md` entry, and update `src/lib/widget-options.js` (if configurable), `scripts/site/config-schema.js`, `scripts/configurator/` (`npm run configurator`), and `llms.txt` (plus `npm run site:images` if Chrome is available and the widget count / share card changed). The `readme`, `configurator`, and `site` suites check these invariants.

---

## 🎨 How to Add a New Theme

Themes live in **one file** (`src/lib/themes.js`).

1. Add the theme to `THEMES` and `THEME_ORDER`. The id starts with its kind (`dark-`, `light-` or `colorblind-`):
   ```javascript
   "dark-example": theme("dark", "Dark Example", "One-line description", {
     text: DARK_TEXT, track: "#4b4b4b",
     model: "#c586c0", fiveHour: "#73c991", weekly: "#9cdcfe",
     thirdParty: "#ce9178", context: "#569cd6", git: "#4ec9b0", gitDirty: "#e2c08d",
     meta: "#cccccc", caution: "#cca700", warn: "#f48771",
   }),
   ```
   Dark themes use bright colors with `DARK_TEXT`; light themes use deep colors with `LIGHT_TEXT` (white).
2. Run `npm test`. The theme tests check that every color reaches 4.5:1 contrast against the pill text and the terminal background, and that `fiveHour` (ok), `caution` and `warn` (danger) are clearly different. Color-blind themes must also pass simulated protanopia, deuteranopia and tritanopia.
3. Look at it with `node src/index.js theme --gallery` on a terminal of the matching background.
4. Add it to the themes table in `README.md` and in every translation (`docs/i18n/README.<lang>.md`); the `readme` test suite fails if one misses it.

---

## 🌍 How to Add a Language

The bar's own words (labels, `rem`, units) live in **one file** (`src/lib/i18n.js`). Each language has its own issue; take it there first.

1. Add `MESSAGES["<code>"]` with exactly the keys of `MESSAGES.en` (the code is a language like `fr`, or with a region like `zh-CN`).
2. Keep it short: the bar is tight. Run `npm test`: the `i18n` suite fails on a missing or extra key, and the `fit to terminal` suite renders every preset in every language at 80 columns and fails if a widget has to go.
3. Run `npm run test:update`: it adds the language's snapshots. Check that the diff only adds those.
4. Look at it: `node src/index.js render --demo --language <code>`, also with `--layout lines`.
5. A native or fluent speaker reviews every line (drafting with AI is fine) and says so in the PR. Mention `"language"` in the matching `docs/i18n/README.<lang>.md` and add a `CHANGELOG.md` entry.

The usage dashboard (`npx agy-powerline usage` and the editor's `Usage` tab) has its own messages in `src/cli/usage-i18n.js` (kept out of the runtime bundle): add `USAGE_MESSAGES["<code>"]` with the keys of `USAGE_MESSAGES.en` too. The `usage dashboard languages` suite checks the keys and placeholders, that weekday names fit 3 columns and month names 4, and that the dashboard fits 50 to 120 columns in every language.

Only the bar and the usage dashboard are translated: payload text, numbers and the bar's dates (those follow `clock.locale`) stay as they are, and the rest of the CLI stays in English.

---

## 🧪 Testing Guidelines

A pull request that adds a feature must add tests for it, and one that fixes a bug must add a test that fails without the fix (a new fixture and snapshot counts). Pull requests without them aren't merged.

Every change must keep the bar cross-platform and fast:

1. **Cross-Platform Compatibility:**
   - Must run cleanly on Linux, macOS, Windows cmd, Windows PowerShell, and WSL.
   - Run tests using:
     ```bash
     npm test               # Full suite (node:test)
     npm run test:shared    # Cross-platform suites
     npm run test:platform  # Native OS launcher tests
     npm run test:coverage  # Shared suites with a coverage report

     # Run one suite by name:
     node --test --test-name-pattern=snapshots tests/shared.js
     ```

2. **ASCII & Color Degradation:**
   - Always verify that `--ascii` emits zero non-ASCII characters (caps, joins, or emojis).
   - Test that `--color none` emits zero ANSI color codes.

3. **Snapshots:**
   - `tests/snapshots/` holds the exact output of the bar for a set of inputs, layouts and themes, with escape codes written as readable tags such as `{fg #c4a7ff}`.
   - If your change alters the output on purpose, run `npm run test:update` and check that the snapshot diff shows only what you meant to change. Commit the updated files with your PR.
   - If a snapshot test fails and you didn't mean to change the output, that's a regression.

4. **Visual Check:**
   - `npm run gallery` writes `gallery.html` with every theme rendered on dark and light terminals, plus a color-blindness simulation. Open it in a browser.
   - `npm run screenshots` writes one SVG per theme to `screenshots/`, with every layout on the theme's terminal background.
   - CI builds both for every pull request: open the run's Summary page and download the `theme-preview` artifact.

5. **Zero Runtime Dependencies:**
   - The published package has no `dependencies` at all, and CI fails if one is added. Use Node.js built-ins (`util.parseArgs`, `readline`, `fs`, ...) instead of npm packages.
   - Development tools (linting, formatting) go in `devDependencies`, which users never install.

---

## 🐛 Fixing a Bug from a Report

1. Ask the reporter for the output of `npx agy-powerline report` (system info, setup summary and the local problem log, with no personal data) and, for rendering problems, the payload captured with `AGY_POWERLINE_DEBUG=1` (saved to `~/.agy-powerline/last-payload.json`).
2. Save the payload as `tests/fixtures/<short-name>.json`. Dumps from `AGY_POWERLINE_DEBUG` are already free of personal data; a payload pasted by hand may not be, so replace `email`, `session_id`, `conversation_id` and any paths with neutral values first.
3. Reproduce: `node src/index.js render < tests/fixtures/<short-name>.json`.
4. Fix the bug, then run `npm run test:update`. The new fixture gets its own snapshot file, which locks the fix in.
5. Open the PR against `main` and link the issue with `Fixes #<number>`.

---

## 📝 Commit Conventions

We follow [Conventional Commits](https://www.conventionalcommits.org/). The first line is `<type>(<optional scope>): <description>`, at most 100 characters:

- `feat(widget): add battery status indicator`
- `fix(windows): escape launcher path with spaces`
- `docs: update screenshot in README`
- `test: add high-context fixture tests`
- `refactor: simplify session normalization`
- `feat(config)!: rename theme ids` (`!` marks a breaking change)

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

The `commit-msg` hook checks this locally. CI checks every commit in your PR and the PR title too, so `--no-verify` only postpones the error. To check a range yourself: `npm run lint:commits -- origin/main..HEAD`.

Pull requests are **squash-merged**: your PR becomes one commit on `main`, and the PR title is its message. Give the PR a title that describes the whole change.

---

## 📒 Changelog

- **Every user-visible change gets a `CHANGELOG.md` entry in the same PR** (new feature, behavior change, bug fix, security fix, removed option). Skip it only for changes users can't notice: tests, CI, refactors, typo fixes in docs.
  - Entries go under `## [Unreleased]` at the top of the file; create that section if it's missing. Never add entries to a version that's already released: a change belongs to the first release tag that contains it (`git tag --contains <commit>`).
  - One line per change, written for users, under the [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) heading that fits (`### Added`, `### Changed`, `### Fixed`, `### Removed`, `### Security`), ending with the issue or PR number when there is one, e.g. `- Battery widget shows charging state (#42)`. The release notes are written from these lines.
- Don't change `version` in `package.json`; the maintainer sets it at release time.
- **Credits are the maintainer's job.** When merging an outside contribution, the maintainer adds `(#42, thanks @login)` to its changelog line and runs `npx all-contributors-cli@6.26.1 add <login> <types>` (types such as `code`, `doc`, `design`, `translation`), which updates `.all-contributorsrc` (it feeds [agy-powerline.com/contributors](https://agy-powerline.com/contributors/)) and the table between the `ALL-CONTRIBUTORS-LIST` markers in every README listed in its `files`. On merge, `.github/workflows/pull-requests.yml` thanks the contributor and, unless the changelog already credits them for that pull request, posts the maintainer a checklist with both steps. A test fails when a `thanks @login` in `CHANGELOG.md` has no matching login in `.all-contributorsrc`. Leave the table and `.all-contributorsrc` as they are in your PR (a new README translation goes in `docs/i18n/`, copies the table as it is, and adds its path to `files` in `.all-contributorsrc`).

At release time the maintainer renames `## [Unreleased]` to the new version and date.

---

## 🌿 Branches

`main` is the only long-lived branch. All work lands there through pull requests from short-lived branches (`feat/…`, `fix/…`, `docs/…`), squash-merged once their checks pass. Nobody pushes to `main` directly, the maintainer included, and history is linear: no merge commits.

Releases are the maintainer's job:

1. A `release/X.Y.Z` pull request into `main` sets the version (`npm version X.Y.Z --no-git-tag-version`, which updates `package.json` and `package-lock.json`), sets the same `version` in `plugin.json` (a test checks they match), and renames `## [Unreleased]` in `CHANGELOG.md` to `## [X.Y.Z] - YYYY-MM-DD`. It's squash-merged once CI passes.
2. The maintainer publishes a GitHub release `vX.Y.Z` on `main`, with that changelog section as its notes. This runs `.github/workflows/release.yml`: it checks the tag is on `main` and matches `package.json`, runs the tests, signs the release files, and publishes to npm after the maintainer approves the `npm-publish` environment.
3. The same release deploys agy-powerline.com, so the site always shows the released version: docs merged into `main` go live with the next release.
4. An `mcp-v*` release runs `.github/workflows/release-mcp.yml`, which also publishes `mcp/server.json` to the official MCP Registry; a registry version can't be edited or deleted once published.

---

## 🔍 Code Review

Every pull request is reviewed before it's merged; `.github/CODEOWNERS` requests the maintainer's review (see [GOVERNANCE.md](GOVERNANCE.md) for roles, how decisions are made, and continuity). A review is done on GitHub: the reviewer reads the whole diff, runs anything the CI can't check (a visual change in a real terminal, the interactive editor TUI), and approves or asks for changes in comments. Pull requests are squash-merged once approved and green.

The reviewer checks that:

1. **The hard rules hold** ([AGENTS.md](../AGENTS.md#hard-rules)): no runtime dependency, no network call, no shell, no config read from the current directory, `exec` only from the trusted install dir, untrusted text cleaned before it's printed, user settings written only through the safe helpers.
2. **The statusline can't crash or hang**: new runtime code exits quickly on any input, and new failure paths are covered in the `robustness` suite.
3. **Tests come with the change**: a feature has tests, a bug fix has a test that fails without it, and a snapshot diff shows only the intended change.
4. **It works everywhere**: Linux, macOS, Windows (`cmd` and PowerShell) and WSL, with `--ascii` and `--color none`.
5. **The docs match**: the READMEs' tables, `docs/`, `llms.txt`, `SECURITY.md` for a new process, file write or network call, and a `CHANGELOG.md` line for a user-visible change.
6. **The pull request is one issue's worth**: no unrelated refactors or formatting, and a Conventional Commits title.
7. **The pull request follows the process**: the issue was assigned to the author, and the template is filled in with the commands that were really run and the screenshots the issue asks for.

A change is acceptable when all of these hold and every required CI check passes. Security-sensitive changes (anything in the list in point 1, `src/runtime/`, `src/lib/exec.js`, `src/lib/paths.js` or `.github/workflows/`) get a line-by-line read, not a skim.

---

## 🚀 Submitting a Pull Request

1. Pick an issue labelled [good first issue](https://github.com/wassim-azi/agy-powerline/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22+no%3Aassignee) or [help wanted](https://github.com/wassim-azi/agy-powerline/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22+no%3Aassignee) that has no assignee, and comment `/claim` on it to have it assigned to you. You hold one issue at a time, for 7 days. You get a reminder on day 4, and a linked pull request (`Closes #N` in its description) keeps the claim for as long as it's open. Comment `/unclaim` to release it. For an issue without those labels, comment on it and wait until the maintainer assigns it to you before you start. A pull request for an issue assigned to someone else is closed. One issue per pull request.
2. Fork the repo and create your branch from `main`:
   ```bash
   git checkout -b feat/my-new-feature
   ```
3. Make your changes and write tests.
4. Verify that `npm test` passes with 100% success.
5. Rebase on the latest `main`, push your branch and open a Pull Request against `main`. Push later fixes to the same pull request.
6. Fill in the pull request template, with the commands you really ran and their results. For a visual change (theme, widget, layout), attach the screenshots the issue asks for. Pull requests without them aren't reviewed.

While your pull request is open:

- **At most 2 open pull requests at a time.** Finish or close one before you open another.
- **Answer reviews within 7 days.** Answer review comments, or push the requested changes, within 7 days. A pull request with no response after 7 days may be closed. When you're ready, ask in a comment for it to be reopened, or open a new one.
- **You're responsible for what you submit.** Tools, AI assistants included, are welcome, but you're responsible for every line you submit: read the change, run it, check it against the code and the issue, and answer review comments yourself.

Bugs go in [GitHub issues](https://github.com/wassim-azi/agy-powerline/issues) (with the output of `npx agy-powerline report`); questions and ideas go in [Discussions](https://github.com/wassim-azi/agy-powerline/discussions).
