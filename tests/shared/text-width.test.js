// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { record } = require("../helpers");
const {
  visibleWidth,
  splitGraphemes,
  graphemeWidth,
  textWidth,
  cutToWidth,
  clipText,
  isValidMaxWidth,
  limitWidth,
  stripControl,
  firstText,
  sanitizeDeep,
} = require("../../src/lib/text-width");

async function run() {
  record(
    "textWidth and graphemeWidth measure ASCII, CJK, ZWJ emoji, flags, combining marks, and Hangul",
    textWidth("a") === 1 &&
      graphemeWidth("a") === 1 &&
      textWidth("漢") === 2 &&
      graphemeWidth("漢") === 2 &&
      textWidth("👩‍💻") === 2 &&
      graphemeWidth("👩‍💻") === 2 &&
      textWidth("🇫🇷") === 2 &&
      graphemeWidth("🇫🇷") === 2 &&
      textWidth("e\u0301") === 1 &&
      graphemeWidth("e\u0301") === 1 &&
      textWidth("한") === 2 &&
      graphemeWidth("한") === 2
  );

  const clusters = splitGraphemes("👩‍💻🇫🇷e\u0301");
  record(
    "splitGraphemes splits ZWJ emoji, regional flag, and combining accent into three clusters",
    clusters.length === 3 &&
      clusters[0] === "👩‍💻" &&
      clusters[1] === "🇫🇷" &&
      clusters[2] === "e\u0301",
    JSON.stringify(clusters)
  );

  record("visibleWidth ignores SGR color codes", visibleWidth("\x1b[31mab\x1b[0m") === 2);

  const cut2 = cutToWidth("a漢字", 2);
  const cut3 = cutToWidth("a漢字", 3);
  const cutEmoji = cutToWidth("a👩‍💻b", 2);
  record(
    "cutToWidth never exceeds the column budget or splits wide characters or graphemes",
    cut2.out === "a" &&
      cut2.link === "" &&
      cut3.out === "a漢" &&
      cut3.link === "" &&
      cutEmoji.out === "a" &&
      visibleWidth(cutEmoji.out) <= 2,
    JSON.stringify({ cut2, cut3, cutEmoji })
  );

  record(
    "clipText adds Unicode ellipsis by default and ASCII dots when ascii is true",
    clipText("abcdef", 4) === "abc…" &&
      clipText("abcdef", 5, true) === "ab..." &&
      clipText("abc", 5) === "abc"
  );

  record(
    "isValidMaxWidth accepts integers 4..200 and rejects out-of-range or non-integer values",
    isValidMaxWidth(4) === true &&
      isValidMaxWidth(200) === true &&
      isValidMaxWidth(3) === false &&
      isValidMaxWidth(201) === false &&
      isValidMaxWidth(4.5) === false &&
      isValidMaxWidth("10") === false &&
      isValidMaxWidth(null) === false
  );

  record(
    "limitWidth clips text using widget maxWidth or valid fallback",
    limitWidth("abcdef", { maxWidth: 4 }) === "abc…" &&
      limitWidth("abcdef", {}, true, 5) === "ab..." &&
      limitWidth("abcdef", { maxWidth: 2 }) === "abcdef"
  );

  const stripped = stripControl("\x1b[31mred\x1b[0m \x1b]8;;u\x07link\x1b]8;;\x07 \u202Eabc 👩‍💻");
  let allControls = "";
  for (let c = 0; c <= 0x1f; c++) allControls += String.fromCharCode(c);
  for (let c = 0x7f; c <= 0x9f; c++) allControls += String.fromCharCode(c);
  record(
    "stripControl removes SGR, OSC 8, bidi overrides, and C0/C1 controls while keeping emoji and non-ASCII",
    stripped === "red link abc 👩‍💻" &&
      stripControl(allControls) === "" &&
      stripControl("é漢") === "é漢",
    JSON.stringify(stripped)
  );

  const tree = {
    text: "\x1b[31mhi\x1b[0m",
    arr: ["\x07ok", 42, true, null],
  };
  const cleanTree = sanitizeDeep(tree);
  let deep = { leaf: "\x1b[31mx\x1b[0m" };
  for (let i = 0; i < 1000; i++) deep = { next: deep };
  let deepOk;
  try {
    const res = sanitizeDeep(deep);
    let cur = res;
    for (let i = 0; i < 1000; i++) cur = cur.next;
    // sanitizeDeep stops descending after depth 8, leaving deeper strings untouched.
    deepOk = cur.leaf === "\x1b[31mx\x1b[0m";
  } catch {
    deepOk = false;
  }
  record(
    "sanitizeDeep strips strings in nested objects/arrays, preserves primitives, and stops at depth > 8",
    cleanTree.text === "hi" &&
      cleanTree.arr[0] === "ok" &&
      cleanTree.arr[1] === 42 &&
      cleanTree.arr[2] === true &&
      cleanTree.arr[3] === null &&
      deepOk
  );

  record(
    "firstText returns the first string or finite number as a string",
    firstText(null, NaN, {}, 5) === "5" && firstText(undefined, "") === "" && firstText() === ""
  );
}

module.exports = { run };
