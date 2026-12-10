// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { record, runCli, stripAnsi } = require("../helpers");
const { RUNTIME_FILES, cmdBreakingChars, cmdBreakingMessage } = require("../../src/lib/paths");

// Every case gets its own home folder: init and doctor never see the real one.
function sandbox(name, installDir) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `agy-init-${name}-`));
  const home = path.join(root, "home");
  fs.mkdirSync(home, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.AGY_POWERLINE_HOME;
  if (installDir) {
    env.AGY_POWERLINE_HOME = path.join(root, installDir);
  }
  return {
    root,
    home,
    env,
    installDir: env.AGY_POWERLINE_HOME || path.join(home, ".agy-powerline"),
    settingsPath: path.join(home, ".gemini", "antigravity-cli", "settings.json"),
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

function writeSettings(box, value) {
  fs.mkdirSync(path.dirname(box.settingsPath), { recursive: true });
  fs.writeFileSync(box.settingsPath, JSON.stringify(value, null, 2), "utf8");
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function withBox(name, fn, installDir) {
  const box = sandbox(name, installDir);
  try {
    fn(box);
  } finally {
    box.cleanup();
  }
}

async function run() {
  testFreshInstall();
  testForeignStatusLine();
  testExistingScripts();
  testRerunKeepsOptions();
  testEnabledFalse();
  testCmdBreakingFolder();
  testDoctor();
  testDoctorMasksHost();
  testUpgradeFromSeparateFiles();
  testChoiceFlags();
  await testChoose();
  await testSymbolsQuestion();
}

// A fake readline that answers from a list and counts the questions.
function fakeRl(answers) {
  const asked = [];
  return {
    asked,
    question: (query, callback) => {
      asked.push(query);
      callback(answers.shift() ?? "");
    },
  };
}

// init's first question: do the bar's symbols look right?
async function testSymbolsQuestion() {
  const { askSymbols, askChoices } = require("../../src/cli/init");
  const saved = process.env.AGY_POWERLINE_ASCII;
  const savedNoColor = process.env.NO_COLOR;
  const savedColor = process.env.AGY_POWERLINE_COLOR;
  delete process.env.AGY_POWERLINE_ASCII;
  delete process.env.NO_COLOR;
  process.env.AGY_POWERLINE_COLOR = "truecolor";
  const log = console.log;
  try {
    const ask = async (answer) => {
      const rl = fakeRl([answer]);
      const printed = [];
      const ascii = await askSymbols(rl, (line) => printed.push(stripAnsi(line)));
      return { ascii, asked: rl.asked.map(stripAnsi), printed };
    };
    const enter = await ask("");
    const yes = await ask("y");
    const no = await ask("n");
    record(
      "init shows a sample of the bar and asks whether its shapes look right",
      enter.asked.length === 1 &&
        /Do these shapes look right\? \(Y\/n\)/.test(enter.asked[0]) &&
        enter.printed.length === 1 &&
        enter.printed[0].includes("\uE0B4"),
      JSON.stringify(enter)
    );
    record(
      "Enter or yes keeps the symbols and prints nothing more",
      enter.ascii === false && yes.ascii === false && yes.printed.length === 1,
      JSON.stringify(yes)
    );
    record(
      "no turns on ASCII mode, shows the sample in ASCII and says how to change it",
      no.ascii === true &&
        no.printed[1].includes("[ 4 Hydrogen High ]") &&
        !no.printed[1].includes("\uE0B4") &&
        /ASCII mode is on/.test(no.printed[2]) &&
        /npx agy-powerline.*"ascii": false/.test(no.printed[3]),
      JSON.stringify(no)
    );

    process.env.AGY_POWERLINE_ASCII = "1";
    const forced = await ask("n");
    delete process.env.AGY_POWERLINE_ASCII;
    record(
      "with AGY_POWERLINE_ASCII set, the question is skipped",
      forced.ascii === false && forced.asked.length === 0 && forced.printed.length === 0,
      JSON.stringify(forced)
    );

    // The whole first-install flow: symbols first, then preset, layout, theme.
    console.log = () => {};
    const declined = await askChoices(fakeRl(["n"]), {});
    const accepted = await askChoices(fakeRl([]), {});
    console.log = log;
    record(
      "a no carries ascii into the first install's choices; a yes leaves it out",
      declined.ascii === true &&
        declined.preset === "default" &&
        declined.theme === "dark-aurora" &&
        !("ascii" in accepted),
      JSON.stringify({ declined, accepted })
    );
  } finally {
    console.log = log;
    if (saved === undefined) {
      delete process.env.AGY_POWERLINE_ASCII;
    } else {
      process.env.AGY_POWERLINE_ASCII = saved;
    }
    if (savedNoColor === undefined) {
      delete process.env.NO_COLOR;
    } else {
      process.env.NO_COLOR = savedNoColor;
    }
    if (savedColor === undefined) {
      delete process.env.AGY_POWERLINE_COLOR;
    } else {
      process.env.AGY_POWERLINE_COLOR = savedColor;
    }
  }

  withBox("symbols-cli", (box) => {
    const file = path.join(box.installDir, "statusline.config.json");
    const res = runCli(["init", "--yes"], { env: box.env });
    const fresh = readJson(file);
    fs.writeFileSync(file, JSON.stringify({ ...fresh, ascii: true }, null, 2));
    const again = runCli(["init", "--yes"], { env: box.env });
    record(
      "init --yes doesn't ask about symbols, leaves ASCII off and keeps an existing config's ascii",
      res.code === 0 &&
        again.code === 0 &&
        fresh?.ascii === false &&
        readJson(file)?.ascii === true &&
        !/shapes look right/.test(res.stdout + again.stdout),
      res.stderr + again.stderr
    );
  });
}

function testChoiceFlags() {
  withBox("choices", (box) => {
    const res = runCli(
      ["init", "--yes", "--preset", "compact", "--layout", "lines", "--theme", "light"],
      {
        env: box.env,
      }
    );
    const config = readJson(path.join(box.installDir, "statusline.config.json"));
    record(
      "init --preset --layout --theme writes those three, with the light alias resolved",
      res.code === 0 &&
        config?.layout === "lines" &&
        config?.theme === "light-paper" &&
        JSON.stringify(config.widgets.map((widget) => widget.id)) ===
          JSON.stringify(["model", "quota", "contextPct", "git"]),
      res.stderr || JSON.stringify(config)
    );

    // A config of your own is kept; a flag changes only its setting.
    const file = path.join(box.installDir, "statusline.config.json");
    fs.writeFileSync(file, JSON.stringify({ ...config, theme: "dark-ocean" }, null, 2));
    runCli(["init", "--yes"], { env: box.env });
    const kept = readJson(file);
    const themed = runCli(["init", "--yes", "--theme", "dark-ember"], { env: box.env });
    const changed = readJson(file);
    record(
      "a second init keeps the config it finds, and --theme changes only the theme",
      kept?.theme === "dark-ocean" &&
        changed?.theme === "dark-ember" &&
        changed.layout === "lines" &&
        JSON.stringify(changed.widgets) === JSON.stringify(kept.widgets) &&
        /kept yours, with theme dark-ember/.test(stripAnsi(themed.stdout)),
      themed.stdout
    );
  });

  withBox("choice-ascii", (box) => {
    const file = path.join(box.installDir, "statusline.config.json");
    const res = runCli(["init", "--yes", "--ascii"], { env: box.env });
    const config = readJson(file);
    record(
      "init --yes --ascii turns on ASCII mode in a new config",
      res.code === 0 && config?.ascii === true && !/shapes look right/.test(res.stdout),
      res.stderr || JSON.stringify(config)
    );

    fs.writeFileSync(
      file,
      JSON.stringify({ ...config, ascii: false, theme: "dark-ocean" }, null, 2)
    );
    const again = runCli(["init", "--yes", "--ascii"], { env: box.env });
    const changed = readJson(file);
    record(
      "init --ascii on an existing config turns on only ASCII mode, and says so",
      again.code === 0 &&
        changed?.ascii === true &&
        changed.theme === "dark-ocean" &&
        /kept yours, with ASCII mode on/.test(stripAnsi(again.stdout)),
      again.stdout
    );

    const help = runCli(["init", "--help"], { env: box.env });
    record(
      "init --help lists --ascii",
      help.code === 0 && /--ascii\b/.test(help.stdout),
      help.stdout
    );
  });

  withBox("choice-unknown", (box) => {
    const res = runCli(["init", "--yes", "--preset", "nope"], { env: box.env });
    record(
      "an unknown --preset exits 1 and writes nothing: no settings, no scripts",
      res.code === 1 &&
        /Unknown preset "nope"/.test(stripAnsi(res.stderr)) &&
        /Available presets: default, compact/.test(res.stderr) &&
        !fs.existsSync(box.installDir) &&
        !fs.existsSync(box.settingsPath),
      res.stderr
    );
    const layout = runCli(["init", "--yes", "--layout", "grid"], { env: box.env });
    const theme = runCli(["init", "--yes", "--theme", "neon-pink"], { env: box.env });
    record(
      "unknown --layout and --theme values are refused the same way",
      layout.code === 1 &&
        theme.code === 1 &&
        /Unknown layout "grid"/.test(layout.stderr) &&
        /Unknown theme "neon-pink"/.test(theme.stderr) &&
        !fs.existsSync(box.installDir)
    );
  });

  withBox("choice-language", (box) => {
    const unknown = runCli(["init", "--yes", "--language", "xx"], { env: box.env });
    record(
      "an unknown --language exits 1 with the available languages and writes nothing",
      unknown.code === 1 &&
        /Unknown language "xx"/.test(stripAnsi(unknown.stderr)) &&
        /Available languages: en/.test(unknown.stderr) &&
        !fs.existsSync(box.installDir),
      unknown.stderr
    );
    const res = runCli(["init", "--yes", "--language", "en-GB"], { env: box.env });
    const config = readJson(path.join(box.installDir, "statusline.config.json"));
    record(
      "init --language saves the language it resolves to",
      res.code === 0 && config?.language === "en",
      res.stderr || JSON.stringify(config)
    );

    const file = path.join(box.installDir, "statusline.config.json");
    fs.writeFileSync(file, JSON.stringify({ ...config, language: "xx" }, null, 2));
    const doctor = stripAnsi(runCli(["doctor"], { env: box.env }).stdout);
    record(
      "doctor says when the configured language isn't available",
      /language "xx" isn't available, so the bar shows English/.test(doctor) &&
        /Available: en/.test(doctor),
      doctor.slice(-400)
    );
  });

  withBox("choice-no-tty", (box) => {
    const res = runCli(["init"], { env: box.env });
    const config = readJson(path.join(box.installDir, "statusline.config.json"));
    record(
      "without a terminal, init asks nothing and installs the default bar",
      res.code === 0 &&
        !/Which widgets|Choose 1-|shapes look right/.test(stripAnsi(res.stdout)) &&
        config?.ascii === false &&
        config?.theme === "dark-aurora" &&
        config?.layout === "pills",
      res.stdout + res.stderr
    );
  });
}

// choose() with a fake readline that answers from a list.
async function testChoose() {
  const { choose } = require("../../src/lib/prompt");
  const ask = async (answers, defaultIndex = 0) => {
    const asked = [];
    const rl = {
      question: (query, callback) => {
        asked.push(query);
        callback(answers.shift() ?? "");
      },
    };
    const index = await choose(rl, "Pick", ["a", "b", "c"], defaultIndex, () => {});
    return { index, asked: asked.length };
  };
  const enter = await ask([""], 1);
  const two = await ask(["2"]);
  const third = await ask(["9", "x", "1"], 2);
  const bad = await ask(["9", "x", "0"], 2);
  record(
    "choose(): Enter keeps the default, a number picks, and three bad answers keep the default",
    enter.index === 1 &&
      two.index === 1 &&
      third.index === 0 &&
      third.asked === 3 &&
      bad.index === 2 &&
      bad.asked === 3,
    JSON.stringify({ enter, two, third, bad })
  );
}

function testFreshInstall() {
  withBox("fresh", (box) => {
    const res = runCli(["init", "--yes"], { env: box.env });
    const settings = readJson(box.settingsPath);
    const missing = ["statusline.js", "statusline.config.json", "install.json"]
      .filter((rel) => !fs.existsSync(path.join(box.installDir, rel)))
      .join(", ");
    const separate = RUNTIME_FILES.filter((rel) => fs.existsSync(path.join(box.installDir, rel)));
    record(
      "init on a fresh machine installs the one-file runtime and writes statusLine",
      res.code === 0 &&
        !missing &&
        separate.length === 0 &&
        settings?.statusLine?.type === "command" &&
        /statusline\.(cmd|sh)/.test(settings.statusLine.command || ""),
      missing || separate.join(", ") || res.stderr
    );
    record(
      "init ends with a link to the project page",
      stripAnsi(res.stdout)
        .split(/\r?\n/)
        .some((line) => line.trim() === "https://github.com/wassim-azi/agy-powerline"),
      res.stdout
    );
  });
}

// Installs up to 1.1.0 copied the runtime files next to statusline.js. A new
// init removes those copies (and the emptied layouts folder), nothing else.
function testUpgradeFromSeparateFiles() {
  withBox("upgrade", (box) => {
    for (const rel of RUNTIME_FILES) {
      const file = path.join(box.installDir, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, "// old copy\n", "utf8");
    }
    const mine = path.join(box.installDir, "my-notes.txt");
    fs.writeFileSync(mine, "mine", "utf8");
    const res = runCli(["init", "--yes"], { env: box.env });
    const left = RUNTIME_FILES.filter((rel) => fs.existsSync(path.join(box.installDir, rel)));
    record(
      "init removes the separate runtime files of an older install and keeps other files",
      res.code === 0 &&
        left.length === 0 &&
        !fs.existsSync(path.join(box.installDir, "layouts")) &&
        fs.existsSync(mine),
      left.join(", ") || res.stderr
    );
  });
}

function testForeignStatusLine() {
  withBox("foreign", (box) => {
    const foreign = { theme: "dark", statusLine: { type: "command", command: "other-tool" } };
    writeSettings(box, foreign);
    const before = fs.readFileSync(box.settingsPath, "utf8");
    const res = runCli(["init"], { env: box.env });
    record(
      "init without --yes leaves another tool's statusLine alone",
      res.code === 1 &&
        /already has statusLine/.test(res.stderr) &&
        fs.readFileSync(box.settingsPath, "utf8") === before,
      `exit ${res.code}`
    );

    const forced = runCli(["init", "--yes"], { env: box.env });
    const after = readJson(box.settingsPath);
    record(
      "init --yes replaces it and keeps the other settings",
      forced.code === 0 &&
        after?.theme === "dark" &&
        after?.statusLine?.command !== "other-tool" &&
        fs.existsSync(`${box.settingsPath}.agy-powerline.bak`),
      `exit ${forced.code}`
    );
  });
}

function testExistingScripts() {
  withBox("existing", (box) => {
    runCli(["init", "--yes"], { env: box.env });
    const script = path.join(box.installDir, "statusline.js");
    fs.appendFileSync(script, "\n// local edit\n");
    const res = runCli(["init"], { env: box.env });
    record(
      "init without --yes does not overwrite installed scripts",
      res.code === 1 &&
        /Pass --yes to overwrite/.test(res.stderr) &&
        fs.readFileSync(script, "utf8").includes("// local edit"),
      `exit ${res.code}`
    );
  });
}

function testRerunKeepsOptions() {
  withBox("rerun", (box) => {
    runCli(["init", "--yes", "--stack", "--padding", "2"], { env: box.env });
    const first = readJson(box.settingsPath)?.statusLine;
    runCli(["init", "--yes"], { env: box.env });
    const second = readJson(box.settingsPath)?.statusLine;
    record(
      "init --stack --padding 2 sets both, and a later init keeps them",
      first?.stack_with_default === true &&
        first?.padding === 2 &&
        second?.stack_with_default === true &&
        second?.padding === 2,
      JSON.stringify(second)
    );

    // Render flags appended to our command survive a re-run, without a prompt.
    const flagged = readJson(box.settingsPath);
    flagged.statusLine.command += " --theme light-paper --layout lines";
    writeSettings(box, flagged);
    const rerun = runCli(["init", "--yes"], { env: box.env });
    const third = readJson(box.settingsPath)?.statusLine;
    record(
      "a later init keeps render flags appended to the command",
      rerun.code === 0 &&
        third?.command === flagged.statusLine.command &&
        /kept\s+render flags --theme light-paper --layout lines/.test(stripAnsi(rerun.stdout)),
      `exit ${rerun.code}: ${JSON.stringify(third)}`
    );
  });
}

function testEnabledFalse() {
  withBox("enabled", (box) => {
    runCli(["init", "--yes"], { env: box.env });
    const settings = readJson(box.settingsPath);
    writeSettings(box, { ...settings, statusLine: { ...settings.statusLine, enabled: false } });

    const doctor = runCli(["doctor"], { env: box.env });
    record(
      "doctor fails and explains when statusLine.enabled is false",
      doctor.code === 1 && /enabled is false/.test(stripAnsi(doctor.stdout)),
      `exit ${doctor.code}`
    );

    const markdown = runCli(["doctor", "--markdown"], { env: box.env });
    record(
      "doctor --markdown reports Enabled: false",
      /\*\*Enabled\*\* \| `false`/.test(markdown.stdout)
    );

    const res = runCli(["init", "--yes"], { env: box.env });
    record(
      "init switches a disabled statusLine back on and says so",
      res.code === 0 &&
        readJson(box.settingsPath)?.statusLine?.enabled === undefined &&
        /enabled was false/.test(stripAnsi(res.stdout)),
      `exit ${res.code}`
    );
  });
}

function testCmdBreakingFolder() {
  record(
    "cmd-breaking characters are found on Windows only",
    cmdBreakingChars("C:\\Users\\R&D (x)\\.agy-powerline", "win32").join("") === "&(" &&
      cmdBreakingChars("C:\\Users\\John Doe\\.agy-powerline", "win32").length === 0 &&
      cmdBreakingChars("/home/r&d/.agy-powerline", "linux").length === 0 &&
      /AGY_POWERLINE_HOME/.test(cmdBreakingMessage(["&"]))
  );

  if (process.platform !== "win32") {
    return;
  }

  withBox(
    "cmdchars",
    (box) => {
      writeSettings(box, { theme: "dark" });
      const before = fs.readFileSync(box.settingsPath, "utf8");
      const res = runCli(["init", "--yes"], { env: box.env });
      record(
        "init refuses an install folder Windows cmd would split, touching nothing",
        res.code === 1 &&
          /"&"/.test(res.stderr) &&
          fs.readFileSync(box.settingsPath, "utf8") === before &&
          !fs.existsSync(path.join(box.installDir, "statusline.js")),
        `exit ${res.code}`
      );
    },
    "R&D"
  );
}

function testDoctor() {
  withBox("doctor-none", (box) => {
    const res = runCli(["doctor"], { env: box.env });
    const out = stripAnsi(res.stdout);
    record(
      "doctor on a machine without an install fails with the fix",
      res.code === 1 && /No statusline\.js/.test(out) && /init/.test(out),
      `exit ${res.code}`
    );
  });

  withBox("doctor-ok", (box) => {
    runCli(["init", "--yes"], { env: box.env });
    const res = runCli(["doctor"], { env: box.env });
    const out = stripAnsi(res.stdout);
    record(
      "doctor on a fresh install runs the bar and reports ok",
      res.code === 0 && /spawn\s+ok/.test(out) && /\bok\b\s*$/.test(out.trim()),
      `exit ${res.code}: ${out.slice(-300)}`
    );

    const disabledRes = runCli(["doctor"], { env: { ...box.env, AGY_POWERLINE_DISABLE: "1" } });
    const disabledOut = stripAnsi(disabledRes.stdout);
    record(
      "doctor notes AGY_POWERLINE_DISABLE and still checks the install without it",
      disabledRes.code === 0 &&
        disabledOut.includes("AGY_POWERLINE_DISABLE is set in this terminal") &&
        /spawn\s+ok/.test(disabledOut) &&
        !out.includes("AGY_POWERLINE_DISABLE"),
      disabledOut.slice(-600)
    );

    const settings = readJson(box.settingsPath);
    settings.statusLine.command += " --theme light-paper --layout lines";
    writeSettings(box, settings);
    const overrideDoctor = stripAnsi(runCli(["doctor"], { env: box.env }).stdout);
    record(
      "doctor lists the configured per-render overrides",
      /overrides\s+--theme light-paper, --layout lines/.test(overrideDoctor),
      overrideDoctor.slice(0, 500)
    );
    record(
      "doctor accepts render flags after the installed command",
      !overrideDoctor.includes("does not match this install"),
      overrideDoctor.slice(-500)
    );
    const foreign = readJson(box.settingsPath);
    foreign.statusLine.command += " && other-tool";
    writeSettings(box, foreign);
    record(
      "doctor still warns about a command that only starts like the installed one",
      stripAnsi(runCli(["doctor"], { env: box.env }).stdout).includes("does not match this install")
    );
    writeSettings(box, settings);

    const markdown = runCli(["doctor", "--markdown"], { env: box.env });
    record(
      "doctor --markdown shows the home folder as ~ and lists render overrides",
      !markdown.stdout.includes(box.home) &&
        /~[\\/]\.agy-powerline/.test(markdown.stdout) &&
        markdown.stdout.includes("**Render Overrides**") &&
        markdown.stdout.includes("--theme light-paper, --layout lines"),
      markdown.stdout.slice(0, 300)
    );

    const meta = path.join(box.installDir, "install.json");
    fs.writeFileSync(meta, JSON.stringify({ ...readJson(meta), version: "0.0.1" }));
    const stale = stripAnsi(runCli(["doctor"], { env: box.env }).stdout);
    record(
      "doctor flags installed scripts older than the CLI",
      /Installed scripts are v0\.0\.1/.test(stale) && /init --yes/.test(stale)
    );

    const node = process.execPath;
    const gone = path.join(box.root, "removed", path.basename(node));
    record(
      "doctor names the Node the launcher starts",
      new RegExp(`launcher node\\s+${node.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}`).test(stale),
      stale.slice(0, 900)
    );
    fs.writeFileSync(meta, JSON.stringify({ ...readJson(meta), node: gone }));
    const nodeDir = path.dirname(node);
    const fallbackEnv = { ...box.env, PATH: nodeDir, Path: nodeDir };
    const fallback = stripAnsi(runCli(["doctor"], { env: fallbackEnv }).stdout);
    record(
      "doctor warns when the saved Node is gone and the launcher uses Node from PATH",
      fallback.includes("The Node saved at install is gone") &&
        fallback.includes(`uses ${path.join(nodeDir, path.basename(node))} from PATH`) &&
        fallback.includes("npx agy-powerline"),
      fallback.slice(-700)
    );
    const markdownFallback = runCli(["doctor", "--markdown"], { env: fallbackEnv }).stdout;
    record(
      "doctor --markdown shows the launcher's Node and where it came from",
      /\*\*Launcher Node\*\* \| `[^`]+` \(from PATH; saved Node is gone\)/.test(markdownFallback),
      markdownFallback.slice(0, 900)
    );
    const emptyDir = path.join(box.root, "empty");
    fs.mkdirSync(emptyDir, { recursive: true });
    const noNodeEnv = { ...box.env, PATH: emptyDir, Path: emptyDir };
    const noNode = runCli(["doctor"], { env: noNodeEnv });
    record(
      "doctor fails when the launcher finds no Node at all",
      noNode.code === 1 && stripAnsi(noNode.stdout).includes("finds no Node.js"),
      stripAnsi(noNode.stdout).slice(-500)
    );
    fs.writeFileSync(meta, JSON.stringify({ ...readJson(meta), node }));

    const cfgPath = path.join(box.installDir, "statusline.config.json");
    const savedCfg = readJson(cfgPath);
    fs.writeFileSync(
      cfgPath,
      JSON.stringify({
        ...savedCfg,
        pricing: { "bad-model": { input: -2, output: 5 } },
        widgets: [
          { id: "cost", overage: 2 },
          { id: "tokensToday", budget: 1000, overage: -5 },
        ],
      })
    );
    const overageDoc = runCli(["doctor"], { env: box.env });
    const overageOut = stripAnsi(overageDoc.stdout);
    record(
      "doctor warns on invalid overage and pricing overrides without failing",
      overageDoc.code === 0 &&
        /budget overage warning/.test(overageOut) &&
        /without a positive budget/.test(overageOut) &&
        /invalid overage -5/.test(overageOut) &&
        /pricing override warning/.test(overageOut) &&
        /pricing\["bad-model"\]/.test(overageOut),
      overageOut.slice(-400)
    );

    // A config written for an older version (argonWeekly) or with option
    // values the bar ignores: doctor names each, once, and still passes.
    fs.writeFileSync(
      cfgPath,
      JSON.stringify({
        ...savedCfg,
        oldSetting: true,
        widgets: [
          { id: "model" },
          { id: "argonWeekly" },
          { id: "cost", budget: 5, budgetMode: "left", showAbove: 150, overage: -1 },
          { id: "weeklyBar", showBelow: "30" },
          { id: "tokensCycle", bucket: "argon" },
        ],
      })
    );
    const unusableDoc = runCli(["doctor"], { env: box.env });
    const unusableOut = stripAnsi(unusableDoc.stdout);
    record(
      "doctor lists unknown widgets, settings and option values without failing",
      unusableDoc.code === 0 &&
        /settings the bar can't use/.test(unusableOut) &&
        /unknown widget "argonWeekly"/.test(unusableOut) &&
        /unknown setting "oldSetting"/.test(unusableOut) &&
        /unknown budgetMode "left" on "cost"/.test(unusableOut) &&
        /invalid showAbove 150 on "cost"/.test(unusableOut) &&
        /invalid showBelow "30" on "weeklyBar"/.test(unusableOut) &&
        /unknown bucket "argon" on "tokensCycle"/.test(unusableOut) &&
        (unusableOut.match(/invalid overage -1/g) || []).length === 1,
      unusableOut.slice(-700)
    );
    fs.writeFileSync(cfgPath, JSON.stringify(savedCfg));
  });
}

function testDoctorMasksHost() {
  const { maskHost } = require("../../src/cli/doctor");
  const names = { username: "alex", hostname: "devbox" };
  record(
    "doctor's bar preview shows user@host instead of the real names",
    maskHost("🤖 Gemini │ 👤 alex@devbox │ 🌿 main", names) ===
      "🤖 Gemini │ 👤 user@host │ 🌿 main" &&
      maskHost("👤 devbox", names) === "👤 host" &&
      maskHost("📂 ~/devboxes/app", names) === "📂 ~/devboxes/app" &&
      maskHost("👤 alex@devbox", { username: "", hostname: "" }) === "👤 alex@devbox"
  );
}

module.exports = { run };
