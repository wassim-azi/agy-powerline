// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { truncateLines } = require("../../lib/fit");
const { fg, DIM } = require("../../lib/colors");
const { visibleWidth, splitGraphemes } = require("../../lib/formatters");
const { RESET } = require("./state");

const strip = (text) =>
  String(text)
    .replace(/\x1b\[[0-9;]*m/g, "")
    .replace(/\x1b\]8;;[^\x07]*\x07/g, "");

// Extracts a display-column slice [startCol, endCol) from plain text without
// splitting multi-column graphemes.
function sliceColumns(text, startCol, endCol) {
  if (endCol <= startCol) {
    return "";
  }
  let col = 0;
  let out = "";
  for (const grapheme of splitGraphemes(text)) {
    const w = visibleWidth(grapheme);
    if (col + w <= startCol) {
      col += w;
      continue;
    }
    if (col >= endCol) {
      break;
    }
    if (col < startCol) {
      // Wide grapheme straddling startCol: pad the clipped column with a space.
      const lead = Math.min(endCol - startCol, col + w - startCol);
      out += " ".repeat(lead);
    } else if (col + w > endCol) {
      out += " ".repeat(endCol - col);
      break;
    } else {
      out += grapheme;
    }
    col += w;
  }
  return out;
}

function shortcutGroups(ascii) {
  const arrowLR = ascii ? "<- ->" : "← →";
  const arrowUD = ascii ? "up/down" : "↑ ↓";
  const shiftUD = ascii ? "Shift+up/down" : "⇧↑↓";
  const sep = ascii ? "-" : "·";
  return [
    {
      title: "Navigation",
      rows: [
        [`${arrowLR} / Tab`, "Switch tabs (w o t l p i u jump directly)"],
        [`${arrowUD} / Wheel`, `Move cursor / scroll ${sep} Click selects or activates`],
        ["Esc", "Back to Widgets or clear active filter"],
      ],
    },
    {
      title: "Widgets (w)",
      rows: [
        ["Enter / Space", "Edit selected widget options"],
        [`${shiftUD} / [ ]`, "Reorder widget, flex space, or new row"],
        [`a ${sep} s ${sep} n`, `Add widget ${sep} Flex space ${sep} New row`],
        [`x / Del ${sep} d`, `Remove item ${sep} Reset to defaults`],
      ],
    },
    {
      title: "Quick Actions & Preview",
      rows: [
        ["Enter / Space", "Toggle/cycle option (Settings, Edit, Powerline, Usage)"],
        [
          `/ ${sep} c / e ${sep} v / h`,
          `Filter lists ${sep} Custom colors ${sep} Usage view / heatmap`,
        ],
        [`, / . ${sep} - / +`, `Preview scenario ${sep} Preview bar width (or click)`],
        [`g ${sep} r ${sep} z`, `Star on GitHub ${sep} Refresh Usage ${sep} Undo (Ctrl+Z)`],
        [`? ${sep} q`, `Toggle help ${sep} Save & quit`],
      ],
    },
  ];
}

// Renders a centered keyboard & mouse shortcut modal over a dimmed backdrop
// scrim, constrained to fit inside any window down to 60x16 (and stays pure
// ASCII / no-color when requested).
function overlayHelpModal(state, frameLines, width, height) {
  const ui = state.ui;
  const ascii = state.config.ascii === true;
  const boxWidth = Math.min(width - 2, 76);
  const innerWidth = Math.max(20, boxWidth - 4);
  const keyCol = Math.min(16, Math.floor(innerWidth * 0.3));
  const rawLines = [];
  const groups = shortcutGroups(ascii);

  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    if (i > 0) {
      rawLines.push("");
    }
    rawLines.push(ui.heading(group.title));
    for (const [key, desc] of group.rows) {
      const label = key.padEnd(keyCol);
      const line = `${ui.accentText(label)} ${desc}`;
      rawLines.push(truncateLines(line, innerWidth, ascii));
    }
  }

  const maxBodyRows = Math.max(4, height - 4);
  const body =
    rawLines.length > maxBodyRows
      ? [
          ...rawLines.slice(0, maxBodyRows - 1),
          ui.muted("Resize terminal taller to view every shortcut."),
        ]
      : rawLines;

  const modal = ui.panel("Keyboard & Mouse Shortcuts", body, boxWidth, {
    focused: true,
    below: "Esc / ? close",
  });
  const modalHeight = modal.length;
  const top = Math.max(0, Math.floor((height - modalHeight) / 2));
  const left = Math.max(0, Math.floor((width - boxWidth) / 2));
  const scrim = (text) =>
    text ? (ui.plain ? `${DIM}${text}${RESET}` : `${fg(ui.borderColor)}${DIM}${text}${RESET}`) : "";

  const out = frameLines.map((line) => scrim(strip(line)));
  while (out.length < top + modalHeight && out.length < height) {
    out.push("");
  }

  for (let i = 0; i < modalHeight && top + i < out.length; i++) {
    const base = strip(frameLines[top + i] || "");
    const leftRaw = sliceColumns(base, 0, left);
    const leftPad = " ".repeat(Math.max(0, left - visibleWidth(leftRaw)));
    const rightRaw = sliceColumns(base, left + boxWidth, width);
    out[top + i] = `${scrim(leftRaw + leftPad)}${RESET}${modal[i]}${RESET}${scrim(rightRaw)}`;
  }

  return out.slice(0, height);
}

module.exports = {
  shortcutGroups,
  overlayHelpModal,
};
