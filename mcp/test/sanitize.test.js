// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const os = require("os");

const { sanitizeErrorMessage, formatToolError } = require("../src/tools.js");
const { logStderrError } = require("../src/server.js");

// sanitizeErrorMessage reads os.homedir() on every call, so a stub on the shared
// `os` module lets each case pick a home without touching the real environment.
function withHome(home, fn) {
  const original = os.homedir;
  os.homedir = () => home;
  try {
    return fn();
  } finally {
    os.homedir = original;
  }
}

function assertNoLeak(output, secrets, input) {
  for (const secret of secrets) {
    assert.equal(
      output.toLowerCase().includes(secret.toLowerCase()),
      false,
      `${JSON.stringify(input)} leaked ${JSON.stringify(secret)}: ${JSON.stringify(output)}`
    );
  }
}

const SUB_PATH = ["AppData", "Local", "Temp", "x9q", "cfg.json"];

const CASES = [
  {
    name: "Windows home with a space, quoted",
    home: "C:\\Users\\Jane Doe",
    input:
      "ENOENT: no such file or directory, open 'C:\\Users\\Jane Doe\\AppData\\Local\\Temp\\x9q\\cfg.json'",
    secrets: ["Jane", "Doe", ...SUB_PATH],
    expected: "ENOENT: no such file or directory, open '<path>'",
  },
  {
    name: "Windows home with a space, unquoted",
    home: "C:\\Users\\Jane Doe",
    input: "cannot read C:\\Users\\Jane Doe\\AppData\\Local\\Temp\\x9q\\cfg.json now",
    secrets: ["Jane", "Doe", ...SUB_PATH],
    expected: "cannot read <path> now",
  },
  {
    name: "Windows home with a space, double-quoted, different case",
    home: "C:\\Users\\Jane Doe",
    input:
      'EPERM: operation not permitted, open "c:\\users\\jane doe\\AppData\\Local\\Temp\\x9q\\cfg.json"',
    secrets: ["Jane", "Doe", ...SUB_PATH],
    expected: 'EPERM: operation not permitted, open "<path>"',
  },
  {
    name: "Windows home with a space, forward slashes",
    home: "C:\\Users\\Jane Doe",
    input: "open 'C:/Users/Jane Doe/AppData/Local/Temp/x9q/cfg.json' failed",
    secrets: ["Jane", "Doe", ...SUB_PATH],
    expected: "open '<path>' failed",
  },
  {
    name: "Windows home with a space, after key=",
    home: "C:\\Users\\Jane Doe",
    input: "spawn failed cwd=C:\\Users\\Jane Doe\\AppData\\Local\\Temp\\x9q\\cfg.json",
    secrets: ["Jane", "Doe", ...SUB_PATH],
    expected: "spawn failed cwd=<path>",
  },
  {
    name: "Windows home with a space, bare home",
    home: "C:\\Users\\Jane Doe",
    input: "home is C:\\Users\\Jane Doe",
    secrets: ["Jane", "Doe"],
    expected: "home is ~",
  },
  {
    name: "POSIX home with a space, quoted",
    home: "/home/jane doe",
    input: "ENOENT: no such file or directory, open '/home/jane doe/.config/x9q/cfg.json'",
    secrets: ["jane", "doe", ".config", "x9q", "cfg.json"],
    expected: "ENOENT: no such file or directory, open '<path>'",
  },
  {
    name: "POSIX home with a space, unquoted",
    home: "/Users/jane doe/",
    input: "cannot read /Users/jane doe/Library/x9q/cfg.json now",
    secrets: ["jane", "doe", "Library", "x9q", "cfg.json"],
    expected: "cannot read <path> now",
  },
  {
    name: "Windows home without spaces",
    home: "C:\\Users\\janedoe",
    input: "open 'C:\\Users\\janedoe\\AppData\\Local\\Temp\\x9q\\cfg.json'",
    secrets: ["janedoe", ...SUB_PATH],
    expected: "open '<path>'",
  },
  {
    name: "POSIX home without spaces",
    home: "/home/janedoe",
    input: "open /home/janedoe/.agy-powerline/x9q/cfg.json (read)",
    secrets: ["janedoe", ".agy-powerline", "x9q", "cfg.json"],
    expected: "open <path> (read)",
  },
  {
    name: "C:/ forward-slash path outside home",
    home: "C:\\Users\\janedoe",
    input: "open 'C:/ProgramData/x9q/cfg.json'",
    secrets: ["ProgramData", "x9q", "cfg.json"],
    expected: "open '<path>'",
  },
  {
    name: "D:\\ path outside home",
    home: "C:\\Users\\Jane Doe",
    input: "open D:\\work\\x9q\\cfg.json",
    secrets: ["work", "x9q", "cfg.json"],
    expected: "open <path>",
  },
  {
    name: "/tmp path outside home",
    home: "/home/jane doe",
    input: "open '/tmp/x9q/cfg.json'",
    secrets: ["tmp", "x9q", "cfg.json"],
    expected: "open '<path>'",
  },
  {
    name: "POSIX path after key=",
    home: "/home/jane doe",
    input: "spawn failed cwd=/tmp/x9q/cfg.json",
    secrets: ["tmp", "x9q", "cfg.json"],
    expected: "spawn failed cwd=<path>",
  },
  {
    name: "Windows UNC path",
    home: "C:\\Users\\Jane Doe",
    input: "open '\\\\fileserver\\team-share\\x9q\\cfg.json' failed",
    secrets: ["fileserver", "team-share", "x9q", "cfg.json"],
    expected: "open '<path>' failed",
  },
  {
    name: "POSIX file:// URL",
    home: "/home/jane doe",
    input: "failed at fn (file:///opt/app/x9q/mod.js:12:4)",
    secrets: ["opt", "app", "x9q", "mod.js"],
    expected: "failed at fn (<path>)",
  },
  {
    name: "Windows file:// URL with encoded home spaces",
    home: "C:\\Users\\Jane Doe",
    input: "import failed: file:///C:/Users/Jane%20Doe/work/x9q/mod.mjs",
    secrets: ["Jane", "Doe", "work", "x9q", "mod.mjs"],
    expected: "import failed: <path>",
  },
  {
    name: "Windows stack frame",
    home: "C:\\Users\\Jane Doe",
    input: "boom\n  at fn (C:\\Users\\Jane Doe\\work\\x9q\\mod.js:4:9)",
    secrets: ["Jane", "Doe", "work", "x9q", "mod.js"],
    expected: "boom at fn (<path>)",
  },
  {
    name: "POSIX home sibling prefix (/home/jane vs /home/janet/...)",
    home: "/home/jane",
    input: "open '/home/janet/secret/file.json'",
    secrets: ["janet", "secret", "file.json"],
    expected: "open '<path>'",
  },
  {
    name: "POSIX root sibling prefix (/root vs /rootfs/...)",
    home: "/root",
    input: "cannot read /rootfs/var/lib/x",
    secrets: ["rootfs", "var", "lib", "x"],
    expected: "cannot read <path>",
  },
  {
    name: "Windows home sibling prefix (C:\\Users\\jane vs C:\\Users\\janet\\...)",
    home: "C:\\Users\\jane",
    input: "open 'C:\\Users\\janet\\secret\\file.json'",
    secrets: ["janet", "secret", "file.json"],
    expected: "open '<path>'",
  },
  {
    name: "POSIX bare home inside parens",
    home: "/home/jane",
    input: "cwd=(/home/jane)",
    secrets: ["jane"],
    expected: "cwd=(~)",
  },
];

describe("sanitizeErrorMessage", () => {
  for (const testCase of CASES) {
    it(`redacts ${testCase.name}`, () => {
      const output = withHome(testCase.home, () => sanitizeErrorMessage(testCase.input));
      assertNoLeak(output, testCase.secrets, testCase.input);
      assert.equal(output, testCase.expected);
    });
  }

  it("restores os.homedir after each stubbed case", () => {
    const original = os.homedir;
    withHome("/home/jane doe", () => sanitizeErrorMessage("x"));
    assert.equal(os.homedir, original);
  });

  it("keeps messages on a single line", () => {
    const output = withHome("/home/jane doe", () =>
      sanitizeErrorMessage("first line\n  at fn (/home/jane doe/x9q/a.js:1:1)\r\n\tsecond\x00line")
    );
    assert.equal(/[\r\n\t\x00]/.test(output), false, JSON.stringify(output));
    assert.equal(output.includes("  "), false, JSON.stringify(output));
    assertNoLeak(output, ["jane", "doe", "x9q", "a.js"], "stack");
  });

  it("caps messages at 200 characters", () => {
    const output = withHome("/home/jane doe", () => sanitizeErrorMessage("a".repeat(500)));
    assert.equal(output.length, 200);
    assert.ok(output.endsWith("..."));

    const exact = withHome("/home/jane doe", () => sanitizeErrorMessage("b".repeat(200)));
    assert.equal(exact, "b".repeat(200));
  });

  it("redacts before truncating so a cut never exposes part of a path", () => {
    const input = `${"x".repeat(180)} open 'C:\\Users\\Jane Doe\\AppData\\Local\\Temp\\x9q\\cfg.json'`;
    const output = withHome("C:\\Users\\Jane Doe", () => sanitizeErrorMessage(input));
    assert.ok(output.length <= 200);
    assertNoLeak(output, ["Jane", "Doe", ...SUB_PATH], input);
  });

  it("falls back to a generic message for empty input", () => {
    withHome("/home/jane doe", () => {
      assert.equal(sanitizeErrorMessage(""), "Unexpected error while running tool.");
      assert.equal(sanitizeErrorMessage(undefined), "Unexpected error while running tool.");
    });
  });

  it("sanitizes transport errors written via logStderrError", () => {
    const writes = [];
    const origWrite = process.stderr.write;
    process.stderr.write = (chunk) => {
      writes.push(String(chunk));
      return true;
    };
    try {
      withHome("/home/jane doe", () =>
        logStderrError(new Error("read '/home/jane doe/secret/file.json'\n\x1b[31mstack"))
      );
    } finally {
      process.stderr.write = origWrite;
    }
    const line = writes.join("");
    assertNoLeak(line, ["jane", "doe", "secret", "file.json", "\x1b"], "stderr");
    assert.equal(line, "[agy-powerline-mcp] read '<path>' [31mstack\n");
  });
});

describe("formatToolError", () => {
  function textOf(result) {
    assert.equal(result.isError, true);
    assert.equal(result.content.length, 1);
    assert.equal(result.content[0].type, "text");
    return result.content[0].text;
  }

  it("maps RangeError to INVALID_ARGUMENT", () => {
    const text = withHome("/home/jane doe", () =>
      textOf(formatToolError(new RangeError("window must be one of 7d, 14d, 30d, 90d")))
    );
    assert.equal(text, "INVALID_ARGUMENT: window must be one of 7d, 14d, 30d, 90d");
  });

  it("ignores a code on a RangeError", () => {
    const error = new RangeError("bad");
    error.code = "ERR_OUT_OF_RANGE";
    const text = withHome("/home/jane doe", () => textOf(formatToolError(error)));
    assert.equal(text, "INVALID_ARGUMENT: bad");
  });

  it("keeps a safe error code and redacts a Windows home with a space", () => {
    const error = new Error(
      "ENOENT: no such file or directory, open 'C:\\Users\\Jane Doe\\AppData\\Local\\Temp\\x9q\\cfg.json'"
    );
    error.code = "ENOENT";
    const text = withHome("C:\\Users\\Jane Doe", () => textOf(formatToolError(error)));
    assert.equal(text, "ENOENT: ENOENT: no such file or directory, open '<path>'");
    assertNoLeak(text, ["Jane", "Doe", ...SUB_PATH], error.message);
  });

  it("redacts a POSIX home with a space and drops the stack", () => {
    const error = new Error("open '/home/jane doe/.config/x9q/cfg.json'");
    const text = withHome("/home/jane doe", () => textOf(formatToolError(error)));
    assert.equal(text, "INTERNAL_ERROR: open '<path>'");
    assert.equal(text.includes("\n"), false);
    assertNoLeak(text, ["jane", "doe", ".config", "x9q", "cfg.json"], error.message);
  });

  it("replaces unsafe or missing codes with INTERNAL_ERROR", () => {
    for (const code of [undefined, 42, "lowercase", "A", `X${"Y".repeat(40)}`, "BAD CODE"]) {
      const error = new Error("boom");
      error.code = code;
      const text = withHome("/home/jane doe", () => textOf(formatToolError(error)));
      assert.equal(text, "INTERNAL_ERROR: boom", `code ${JSON.stringify(code)}`);
    }
  });

  it("formats non-Error throws", () => {
    const text = withHome("/home/jane doe", () =>
      textOf(formatToolError("thrown /home/jane doe/x9q/cfg.json"))
    );
    assert.equal(text, "INTERNAL_ERROR: thrown <path>");
  });

  it("keeps the whole tool error text to one line within the 200-character message cap", () => {
    const error = new Error(`${"z".repeat(400)}\nstack line`);
    const text = withHome("/home/jane doe", () => textOf(formatToolError(error)));
    assert.equal(text.includes("\n"), false);
    assert.equal(text.length, "INTERNAL_ERROR: ".length + 200);
  });
});
