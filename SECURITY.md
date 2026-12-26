# Security & Privacy Policy

This page lists exactly what `agy-powerline` does on your machine, so you can check it against the source.

---

## No network, no telemetry

- No analytics, tracking or remote crash reporting in the package (the statusline and the CLI). agy-powerline opens no network connection itself. One command can lead to one: `npx agy-powerline usage` runs your installed `agy usage --json` (see the table below), and agy then asks Google's servers for your quotas with your own sign-in; `--no-quota` turns that off. Only the website uses analytics ([The website](#the-website)).
- A test in CI (`tests/shared/runtime-network.test.js`) checks this for the statusline on every change, on Linux, macOS and Windows: its files may load only an allowlist of Node built-in modules (no `net`, `http`, `https`, `dns`, `tls` or other network module) and use no network function (`fetch`, `WebSocket`, `EventSource`); the installed statusline renders every test payload with every preset and layout, and every widget but `exec`, with network modules and functions made to fail and each attempt recorded; it starts no program but git, and every git command runs with `-c protocol.allow=never` and is one of `status`, `diff` or `rev-list`. The test doesn't cover what your own `exec` widget commands do: they're yours, and run only as described in [Guarantees around `exec` widgets](#guarantees-around-exec-widgets).
- Problems are written to a local log file (below) that you can read, clear or turn off. It only leaves your machine if you attach it to an issue yourself.
- The only outbound action is opening the project's GitHub page in your browser, and only when you press `g` or click `⭐ Star on GitHub` in the interactive editor (`npx agy-powerline`).

## What runs on your machine

Antigravity starts the statusline through a small launcher that `init` writes next to it: `statusline.sh` on macOS and Linux, `statusline.cmd` on Windows. The launcher runs the Node binary `init` ran with or, when that file is gone, the first `node` (`node.exe` on Windows) in a `PATH` folder given as a full path. It skips relative `PATH` entries, so the folder agy runs in can never supply the binary, and in WSL it also skips the Windows folders under `/mnt/`. It starts nothing else; with no Node found it exits without output.

The statusline script reads the session JSON on `stdin` and prints one bar. While doing that it may start these processes:

| Process                                                            | When                                                                                                                                                                                                                | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `git rev-list --left-right --count <branch>...<branch>@{upstream}` | The `git` widget is shown (default, and the `lines` layout) and the branch tracks an upstream (`.git/config`) whose commit differs from the local one, and that pair of commits isn't in `.git-sync-cache.json` yet | Ahead/behind counts. It runs without a shell, times out after 150 ms, and is skipped for branch names that git itself would reject.                                                                                                                                                                                                                                                                                                                                                                                       |
| `git status --porcelain=v2`                                        | Only if you add the `gitFiles` widget, at most once every 5 seconds per repository and commit (`.git-status-cache.json`)                                                                                            | File counts. Without a shell, with a 300 ms timeout, `--no-optional-locks` (never takes the index lock), `core.fsmonitor=false` and submodules skipped. Not run at all in a repository whose own `.git/config` sets `fsmonitor`, a `filter`, a `diff` driver or an `include`, since git would start the programs those name.                                                                                                                                                                                              |
| `git diff --shortstat HEAD`                                        | Only if you add the `gitChanges` widget, on the same terms as `git status` above                                                                                                                                    | Line counts, with external diff drivers and textconv turned off as well.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `agy usage --json`                                                 | Only in the `usage` command (the dashboard and `--json`, never `--csv`), unless you pass `--no-quota`. Never by the statusline or the editor's `Usage` tab                                                          | Your live quotas, for the Quotas card and the quota-cycle figures and budgets. It starts the `agy` found on your `PATH` without a shell (on Windows a real `agy.exe`, or the Node script an npm `agy.cmd` shim points to; an `agy` only a shell can start is skipped), with stdin closed, a hidden window and a 5 s timeout. agy itself contacts Google's servers with your sign-in; agy-powerline opens no connection. Escape and control characters are stripped from its reply before it's printed or written as JSON. |
| Your `exec` widget commands                                        | Only if **you** add an `exec` widget                                                                                                                                                                                | Runs your command through the system shell, at most once per `interval` (default 10 s), with a timeout (default 500 ms, max 5 s). Its stdin is empty, or with `"payload": true` the session JSON without your email, session and conversation IDs, or transcript path. On macOS and Linux, a timed-out command's process group (`-<pid>`) is signaled with `SIGKILL` directly without starting another process.                                                                                                           |
| `taskkill /T /F /PID <pid>` (Windows only)                         | Only when one of your `exec` widget commands times out                                                                                                                                                              | Stops the shell and any child processes the timed-out command started so they don't keep running after a refresh. Runs directly with an argument array and no shell.                                                                                                                                                                                                                                                                                                                                                      |

Everything else (branch name, dirty state, a rebase or merge in progress, commit ID, stashes, worktree, remote `origin` URL, RAM, the bar's quotas, tokens, environment variables) is read from files or Node.js APIs without starting a process; with `gitFiles` on the bar, the dirty state also uses its `git status` result.

The agy plugin's skills (`agy plugin install https://github.com/wassim-azi/agy-powerline`) are instructions for agy's agent, not code: they run `node -v` and `npx agy-powerline …` commands through agy's shell tool, which asks you first. `npx` downloads agy-powerline from npm, the same as the install in the README; agy-powerline itself still opens no network connection.

The CLI itself (`npx agy-powerline ...`) additionally:

- runs your configured `statusLine` command once in `doctor`, to check it works. It runs exactly as Antigravity would run it on a refresh, so your `exec` widgets run once too;
- opens the browser as described above.

## MCP server (`agy-powerline-mcp`)

The companion [`agy-powerline-mcp`](mcp/README.md) package in `/mcp` is a separate, opt-in stdio MCP server:

- **Opt-in only:** the repository root contains no `mcp_config.json`, `com.google.antigravity/mcp_config.json`, `mcp.json`, or `.mcp.json`, so installing the `agy-powerline` plugin never starts an MCP server automatically. It runs only if you add it to `~/.gemini/config/mcp_config.json` yourself.
- **Read-only, no writes:** its five tools (`get_statusline_config`, `list_widgets`, `get_themes_catalog`, `get_usage_report`, `get_diagnostics`) call only the read-only defaults of `agy-powerline`'s programmatic API and write no files (not even `.usage-cache.json`).
- **No processes, no network:** it never spawns `statusLine.command`, `exec` widgets, `git`, or `agy`, and opens no network connections. Live quota fetching remains exclusive to `npx agy-powerline usage` in a terminal.
- **Redacted inputs and outputs:** strict tool input schemas reject arbitrary paths, flags, or unknown properties before handlers run; `exec` commands, malformed JSON snippets, and home paths are redacted by the API, and `problemLog.entries` is never returned.

## The website

[agy-powerline.com](https://agy-powerline.com/) is a static site built from this repo (`scripts/site/`) and served by GitHub Pages. It uses Google Analytics 4: every page loads Google's `gtag.js` from `www.googletagmanager.com`, which sets Google Analytics cookies and sends page views to Google Analytics (passing `page_location` without the URL fragment `#...`, so shared configurator links never reach analytics). This is only on the website; the package never loads it and opens no network connection itself. Apart from Google Analytics, the pages load nothing from other sites (a `<meta>` Content Security Policy allows only the scripts each page was built with, named by their hash, and Google Analytics' hosts; the configurator's script is a file on the site whose content its integrity hash pins, the site's own stylesheet and inline styles, and images and the Inter font served from the site itself). Because GitHub Pages does not send HTTP security headers (`HSTS`, `X-Content-Type-Options`, `frame-ancestors`), pages could be framed, though the site has no forms or user accounts and only Google Analytics sets cookies. The browser configurator and the quota calculator work in your browser and send nothing; besides the Google Analytics cookies, the only thing a page stores is your System / Light / Dark choice, in your browser's local storage. Details: [Privacy Policy](https://agy-powerline.com/privacy/).

After each deploy, the Pages workflow (`.github/workflows/pages.yml`) sends the site's page addresses to IndexNow (`api.indexnow.org`), so search engines that use it see changed pages sooner. That runs in GitHub Actions, sends only those public addresses, and is not part of the package.

## Guarantees around `exec` widgets

- **Only your config can run commands.** `exec` widgets run only when the config comes from `~/.agy-powerline` or the folder in `AGY_POWERLINE_HOME`. A copy of the scripts anywhere else, such as one committed inside a repo, shows `[blocked]`.
- **The current directory is never used for config.** Cloning or opening a repo cannot change what agy-powerline runs.
- **Previews never execute.** The interactive editor (`npx agy-powerline`), `theme`, `gradient`, `layout`, `preset`, `caps`, `import`, `render --demo` and the preview inside `doctor` show `[cmd]` instead of running the command. `doctor`'s live check is the one exception: it runs your configured statusline once, as Antigravity does (see above).
- **Imported commands are shown first.** `import` prints every `exec` command a file or share link (decoded locally, never fetched) would add, in full and with control characters shown as `\u001b`-style escapes, and adds them only after their own confirmation (default No) or with `--allow-exec`; `--yes` alone doesn't accept them, and without a terminal to ask in, the import is refused.
- **Output is cleaned.** Escape sequences and control characters are stripped and output is capped at 80 visible characters. With `"colors": true`, color and style sequences (SGR, `ESC [ … m`) are kept; titles, clipboard writes, hyperlinks, cursor movement and screen clearing are still removed.

## Files it reads

Besides its own config, the session JSON and the `.git` folder of your project, the statusline reads agy's conversations folder, and only with the `tokensToday`, `tokensWeek`, `tokensCycle`, `tokensMonth`, `costToday`, `costWeek`, `costCycle`, `costMonth` or `sessionTime` widget on the bar (plus opt-in `env` and `"link"` options):

- `~/.gemini/antigravity-cli/conversations/*.db`, agy's conversation databases, opened read-only by `tokensToday`, `tokensWeek`, `tokensCycle`, `tokensMonth`, `costToday`, `costWeek`, `costCycle`, `costMonth`, `npx agy-powerline usage`, and the interactive editor's `Usage` (`u`) tab. Only these fields are read: the token counts (input, output, cached, cache-creation, reasoning), the model identifier (to match local offline pricing rates), the response, provider message and message IDs (to count a response once) and timestamps. Never a message, prompt, title or file name. Nothing from them is printed, logged or cached except per-request token counts, model identifiers, timestamps and a truncated SHA-256 hash of each response ID. Statusline previews never open them; opening the `Usage` tab in the editor reads them read-only on demand.
- With `sessionTime`, the folder is listed and the creation and modification times of each `.db` file (and of its `.db-wal`) are read, at most once a minute. It never opens a database. The file names are used only to read those times: never printed, logged or cached. Previews never list the folder.
- With `env` (opt-in), only the configured environment variable is read from `process.env`. Variable names must be valid identifiers and credential-like names (`TOKEN`, `SECRET`, `KEY`, `PASS`, `PWD`, `CREDENTIAL`, `AUTH`, `PRIVATE`, `COOKIE`, `BEARER`, `SESSION`) are ignored; control sequences are stripped and environment values are never logged or reported.
- With `"link"` (opt-in OSC 8 hyperlinks on `cwd`, `project`, `git`, `gitSha`), `.git/config`'s `[remote "origin"]` URL is parsed directly without starting `git`, any embedded credentials are stripped, only `http`/`https`/`file`/`vscode`/`cursor`/`zed` URLs are emitted, and hyperlinks are suppressed in ASCII or no-color mode.

## Files it writes

| File                                                                                                                               | Written by                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `~/.agy-powerline/*` (`statusline.js`, its launcher `statusline.sh` or `statusline.cmd`, `statusline.config.json`, `install.json`) | `npx agy-powerline` (interactive editor), `init`, `import` and the `theme`/`gradient`/`layout`/`preset`/`caps` commands                                                                                                                                                                                                                                                                                                                   |
| `~/.agy-powerline/.exec-cache.json`                                                                                                | The runtime, only when you use `exec` widgets                                                                                                                                                                                                                                                                                                                                                                                             |
| `~/.agy-powerline/.git-sync-cache.json`                                                                                            | The runtime, when a branch is ahead of or behind its upstream: the last 20 pairs of commit IDs with their ahead/behind counts, so `git` runs only when a commit moves                                                                                                                                                                                                                                                                     |
| `~/.agy-powerline/.git-status-cache.json`                                                                                          | The runtime, only with the `gitFiles` or `gitChanges` widget: the last 20 repository paths and commit IDs with their file and line counts, so `git` runs at most once every 5 seconds per repository                                                                                                                                                                                                                                      |
| `~/.agy-powerline/.usage-cache.json`                                                                                               | The runtime (`tokens*`/`cost*`), `usage`, and the editor's `Usage` tab (trusted installs): per-request token counts, timestamps, and truncated SHA-256 response ID hashes for only the days the enabled widgets or `usage` need (storing model names once per conversation), keyed by a path hash (no path, name or raw ID), with size, mtime and coverage horizon, so a DB is re-read only on change or when a wider window is requested |
| `~/.agy-powerline/.session-cache.json`                                                                                             | The runtime, only with the `sessionTime` widget: the start and last-activity times of the active conversation and when the folder was last listed (three timestamps, no file name or conversation ID), so the folder is listed at most once a minute                                                                                                                                                                                      |
| `~/.gemini/antigravity-cli/settings.json`                                                                                          | `init` and `uninstall`, which only change the `statusLine` key. A symlinked `settings.json` stays a link: the change goes into the file it points to                                                                                                                                                                                                                                                                                      |
| `settings.json.agy-powerline.bak`                                                                                                  | `init` and `uninstall`, a copy of the previous `settings.json`, replaced on every change                                                                                                                                                                                                                                                                                                                                                  |
| `settings.json.agy-powerline.original.bak`                                                                                         | `init` and `uninstall`, once: your `settings.json` as it was before agy-powerline first changed it; never replaced                                                                                                                                                                                                                                                                                                                        |
| `~/.agy-powerline/agy-powerline.log`                                                                                               | The runtime and the CLI, only when something goes wrong (crash, broken config, unreadable payload, slow refresh, `exec`/`git` timeout). No personal data: see below. Off with `"log": false` or `AGY_POWERLINE_LOG=0`.                                                                                                                                                                                                                    |
| The file you pass to `report --output`                                                                                             | `report`, only when you ask for it                                                                                                                                                                                                                                                                                                                                                                                                        |
| The file you pass to `export`                                                                                                      | `export`, only when you name a file; it refuses to replace an existing one without `--force`                                                                                                                                                                                                                                                                                                                                              |
| `~/.agy-powerline/statusline.config.json.bak`                                                                                      | `import`: your config as it was before the last import, replaced on every import                                                                                                                                                                                                                                                                                                                                                          |
| `last-payload.json` (or the path you pass)                                                                                         | Only with `--dump-payload`, `AGY_POWERLINE_DUMP_PAYLOAD` or `AGY_POWERLINE_DEBUG`. It keeps only the fields the bar uses: no email, session or conversation IDs (even when the `sessionId` widget is enabled), subagents keep only their status and model (not their name or task), the conversation title only its width, and paths and the branch name are replaced by placeholders.                                                    |

On macOS and Linux, `statusline.config.json`, its `.bak`, `.exec-cache.json`, `.git-sync-cache.json`, `.git-status-cache.json`, `.usage-cache.json`, `.session-cache.json`, the problem log, a file written by `export` and the payload dump are created readable by your account only (`0600`), since they can hold your commands and their output; `init` narrows them in installs made by older versions. `settings.json` keeps the permissions it had. On Windows, your profile folder is private already.

`init` and `uninstall` refuse to rewrite a `settings.json` they cannot parse. Likewise, the interactive editor (`npx agy-powerline`), `import` and the `theme`/`gradient`/`layout`/`preset`/`caps` commands refuse to save over a `statusline.config.json` they cannot parse, so a typo never costs you your widgets. `uninstall --delete` removes only the files listed above and never a whole directory tree.

## Your email and session IDs

Antigravity includes your account email and session and conversation IDs in the JSON it sends. agy-powerline never reads your email: no widget shows it, and it is never written anywhere. `session_id` (falling back to `conversation_id`) is read in memory only when you opt into the `sessionId` widget to display it on your status bar; neither the debug dump nor the problem log writes them, they are never saved to any cache, and they (along with `transcript_path`, which embeds the conversation ID) are removed from the session JSON before an `exec` widget with `"payload": true` gets it. The `sessionTime` widget uses conversation filenames only to stat files and never compares, prints, logs or caches them.

## The problem log

The log is built from an allowlist, not by filtering a full dump. Each entry holds an event code, the error type and code, the stack frames from agy-powerline's own files (as `lib/layouts/pills.js:612`), a cleaned error message, a count with first/last-seen minutes in UTC, and the agy-powerline, Node and Antigravity versions plus the platform and RAM use.

It never holds anything from the session payload except Antigravity's version number, and never a path, username, hostname, `exec` command or output, branch name, custom text or environment variable. Error messages have home folders, paths, emails, URLs, IP addresses and token-like strings removed, plus the username and hostname, and are cut at 200 characters. JSON errors keep only the line and column, since their message quotes the text that failed to parse.

`npx agy-powerline report` prints the log together with a machine summary (OS, CPU model, memory, free disk, terminal, shell name) and a setup summary (layout, theme, toggles, widget ids). It is local only; the tests check that neither the log nor the report contains the home folder, username, hostname or payload values.

## Untrusted input

Text that does not come from your own config (payload fields, branch names, command output) is stripped of terminal escape sequences before it is printed, so it cannot move the cursor, write to your clipboard (OSC 52) or insert unsolicited hyperlinks (`sanitizeDeep` walks up to 8 levels of nesting, which is well above Antigravity's payload depth). The one exception you can opt into is color in the output of your own `exec` commands (`"colors": true`), which keeps only color and style sequences.

## Supply chain

- Zero runtime dependencies.
- Releases are published from GitHub Actions with [npm provenance](https://docs.npmjs.com/generating-provenance-statements), so you can verify that a published version was built from this repository.
- Each GitHub release has the npm tarball attached (`agy-powerline-<version>.tgz`, the same file that's on npm) and the plugin archives (`agy-powerline-plugin-<version>.tar.gz` and `.zip`, for installing without npm), each with its signed build attestation (`<file>.sigstore.json`), plus their SLSA provenance in one file (`agy-powerline-<version>.intoto.jsonl`). To check a downloaded file: `gh attestation verify <file> -R wassim-azi/agy-powerline`, adding `--bundle <file>.sigstore.json`.
- Publishing uses npm trusted publishing (OIDC): no npm token is stored in the repository. Each release needs the maintainer's approval in a protected GitHub environment and is refused unless its tag is on `main`; release tags can't be created, moved or deleted outside that process.
- Secret scanning with push protection blocks commits that contain credentials.
- No install scripts (`preinstall`, `install`, `postinstall`, `prepare`) in the published package; CI checks this on every change.
- The release workflow installs without a cache, so nothing from an earlier run can end up in the published package.
- GitHub Actions are pinned to exact commits, and [zizmor](https://docs.zizmor.sh/) audits the workflows on every change to them, with [actionlint](https://github.com/rhysd/actionlint) checking that they're valid.
- Dependabot proposes a new dependency version only after it has been out for 7 days.
- [OpenSSF Scorecard](https://scorecard.dev/) checks the repository's supply-chain practices every week; results are in the repository's Security tab.

---

## Supported Versions

Only the latest release receives security fixes.

| Version             | Supported                                        |
| :------------------ | :----------------------------------------------- |
| Latest release      | :white_check_mark:                               |
| Any earlier release | :x: (update with `npx agy-powerline init --yes`) |

---

## Reporting a Vulnerability

Please report vulnerabilities privately through [GitHub Security Advisories](https://github.com/wassim-azi/agy-powerline/security/advisories/new) ("Report a vulnerability"). Do not open a public issue.

Please include:

- a description of the issue;
- steps to reproduce or a proof of concept;
- affected platforms (Windows, macOS, Linux, WSL).

We aim to acknowledge reports within 48 hours and to agree on a disclosure date with you once a fix is ready.

### What happens next

1. The maintainer confirms the issue in the private advisory, or explains why it isn't one.
2. The fix is developed in the advisory's private fork, with a test that fails without it, and released as a new version. Fixes for issues rated medium or higher ship within 60 days of the report, and sooner for critical ones.
3. The advisory is published with the release, with a CVE requested through GitHub, and the release's `CHANGELOG.md` entry goes under `### Security`.
4. You are credited by name or GitHub handle in the advisory and the changelog, unless you ask to stay anonymous.

## Assurance case

Why the measures above are enough for what agy-powerline does.

**Threat model.** agy-powerline runs as your user on every refresh of agy, and its CLI writes your config and agy's `settings.json`. What could go wrong: a repository you open, or text from agy, makes it run a command, rewrite your terminal or leak data; a config file someone shares with you runs a command; a broken refresh hangs or crashes agy's bar; a write loses your settings; or a tampered package reaches npm.

**Trust boundaries.** Trusted: your config in `~/.agy-powerline` (or `AGY_POWERLINE_HOME`) and the commands you put in it. Untrusted: the session JSON agy sends, everything inside the project you work in (its `.git` folder, its config, branch names), the output of commands, and files passed to `import`. Between the repository and the npm package, GitHub Actions is the only path, with the checks under _Supply chain_.

**Secure design principles applied.**

- Least privilege: no network access of its own, no shell except for the commands you configure, workflows start from no permissions and get them per job.
- Fail-safe defaults: `exec` runs only from the trusted install folder, previews never run commands, imported commands are refused unless you confirm them.
- Economy of mechanism: zero runtime dependencies and one bundled runtime file.
- Complete mediation: every untrusted string goes through the same cleaning functions (`stripControl`, `sanitizeDeep`) before it is printed.
- Separation of privilege: a release needs a tag on `main` and the maintainer's approval, and the job that writes to the release is separate from the one that runs npm and the tests.
- Open design: all of this is in the source and in this file.

**Common weaknesses countered.**

| Weakness                                             | Countered by                                                                                                                                                                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OS command injection (CWE-78)                        | agy-powerline's own processes start with an argument array and no shell; only commands you configure (`exec` widgets, and your `statusLine` in `doctor`) use one. Branch names git would reject never reach `git`. |
| Terminal escape injection (CWE-150)                  | Escape and control characters are stripped from untrusted text before it's printed.                                                                                                                                |
| Uncontrolled search path (CWE-427)                   | Config is never read from the current directory; git commands that would start programs named in a repository's own `.git/config` are skipped.                                                                     |
| Sensitive data in logs (CWE-532)                     | The problem log is built from an allowlist and redacts paths, names and tokens; private files are created `0600`.                                                                                                  |
| Loss of user data                                    | `settings.json` and the config are never overwritten when they can't be parsed, and a backup is kept.                                                                                                              |
| Resource exhaustion and hangs (CWE-400)              | Every process the statusline or the `usage` command starts has a timeout, and the runtime exits quickly on any input.                                                                                              |
| Untrusted dependencies and build tampering (CWE-829) | No runtime dependencies, actions pinned to commits, signed provenance for each release.                                                                                                                            |

The tests check these properties on every change (the `security`, `robustness` and `install safety` suites, among others), and CodeQL and OpenSSF Scorecard scan the repository.
