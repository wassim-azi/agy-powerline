// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { record } = require("../helpers");
const {
  statuslineCommand,
  previousStatuslineCommand,
  ourRenderFlags,
  quoteForSh,
} = require("../../src/lib/paths");

async function run() {
  const win = statuslineCommand("/Users/me/.agy-powerline", { platform: "win32" });
  record(
    "win32 command has no embedded quotes",
    !win.includes('"') && /statusline\.cmd$/.test(win),
    win
  );

  const unix = statuslineCommand("/home/you/.agy-powerline", { platform: "linux" });
  record(
    "linux command is the single-quoted statusline.sh launcher",
    unix === "'/home/you/.agy-powerline/statusline.sh'",
    unix
  );

  const mac = statuslineCommand("/Users/you/.agy-powerline", { platform: "darwin" });
  record(
    "darwin command is the single-quoted statusline.sh launcher",
    mac === "'/Users/you/.agy-powerline/statusline.sh'",
    mac
  );

  const spaced = statuslineCommand("/Users/John Doe/.agy-powerline", { platform: "linux" });
  record(
    "linux command quotes spaces in the install path",
    spaced === "'/Users/John Doe/.agy-powerline/statusline.sh'",
    spaced
  );

  // What installs wrote before statusline.sh: still recognized as ours, with
  // the render flags the user added.
  const home = "/home/you/.agy-powerline";
  const before =
    "'/home/you/.nvm/versions/node/v22.1.0/bin/node' '/home/you/.agy-powerline/statusline.js'";
  record(
    "the previous macOS / Linux command is recognized with any Node path",
    previousStatuslineCommand(before, home, { platform: "linux" }) === before &&
      previousStatuslineCommand(`${before} --theme light-paper`, home, { platform: "linux" }) ===
        before &&
      ourRenderFlags(`${before} --theme light-paper`, home, { platform: "linux" }) ===
        "--theme light-paper" &&
      ourRenderFlags(`${unix} --layout pills`, home, { platform: "linux" }) === "--layout pills"
  );
  record(
    "other commands are not taken for the previous one",
    previousStatuslineCommand("'/usr/bin/node' '/elsewhere/statusline.js'", home, {
      platform: "linux",
    }) === null &&
      previousStatuslineCommand(unix, home, { platform: "linux" }) === null &&
      previousStatuslineCommand(before, home, { platform: "win32" }) === null &&
      ourRenderFlags(`${before}; rm -rf ~`, home, { platform: "linux" }) === null &&
      ourRenderFlags("'/usr/bin/node' '/elsewhere/statusline.js'", home, {
        platform: "linux",
      }) === null
  );

  const quoted = quoteForSh("/opt/homebrew/bin/node");
  record(
    "quoteForSh wraps a simple path in single quotes",
    quoted === "'/opt/homebrew/bin/node'",
    quoted
  );

  const singleQuoteEscaped = quoteForSh("/path/with'quote");
  record(
    "quoteForSh safely escapes internal single quotes",
    singleQuoteEscaped === "'/path/with'\\''quote'",
    singleQuoteEscaped
  );
}

module.exports = { run };
