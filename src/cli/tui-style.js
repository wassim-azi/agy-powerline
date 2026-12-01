// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Building blocks for the configure TUI: wordmark, tabs, panels, keycaps and
// chips. Colors come from the active theme, so the editor matches the bar.
const { fg, bg, mix, luminance, RESET, BOLD, DIM, getActiveDepth } = require("../lib/colors");
const { terminalBackground } = require("../lib/themes");
const { visibleWidth } = require("../lib/formatters");
const { truncateLines } = require("../lib/fit");

const BOX = {
  round: { tl: "╭", tr: "╮", bl: "╰", br: "╯", h: "─", v: "│" },
  ascii: { tl: "+", tr: "+", bl: "+", br: "+", h: "-", v: "|" },
};

const GLYPHS = {
  fancy: {
    // Slim left accent bar: one column wide in every monospace font.
    pointer: "▎",
    on: "●",
    off: "○",
    ok: "✓",
    star: "⭐",
    sparkle: "✨",
    dot: "·",
    up: "↑",
    down: "↓",
    upDown: "↑↓",
    leftRight: "←→",
    shift: "⇧",
    thumb: "┃",
    prompt: "›",
    flex: "←→",
    newline: "↵",
  },
  ascii: {
    pointer: ">",
    on: "*",
    off: "-",
    ok: "ok",
    star: "*",
    sparkle: "*",
    dot: "-",
    up: "up",
    down: "down",
    upDown: "up/down",
    leftRight: "left/right",
    shift: "shift+",
    thumb: "#",
    prompt: ">",
    flex: "...",
    newline: "--",
  },
};

const REVERSE = "\x1b[7m";
// Rounded pill ends, the same glyphs as the bar's default style.
const CAP_LEFT = "\ue0b6";
const CAP_RIGHT = "\ue0b4";
const strip = (text) =>
  String(text)
    .replace(/\x1b\[[0-9;]*m/g, "")
    .replace(/\x1b\]8;;[^\x07]*\x07/g, "");

// width: the outer width of the panels, so the tabs know when to drop their keys.
function makeUi(colors, { ascii = false, width = 100 } = {}) {
  const plain = getActiveDepth() === "none";
  const box = ascii ? BOX.ascii : BOX.round;
  const glyph = ascii ? GLYPHS.ascii : GLYPHS.fancy;
  // Blue to green from the theme: calm on dark and light terminals alike.
  const accent = colors.context;
  const accent2 = colors.fiveHour;
  // Secondary text in the theme's readable gray, not the terminal's "dim",
  // which many dark terminals draw almost invisible.
  const mutedColor = colors.meta;
  const borderColor = mix(colors.track, colors.meta, 0.4);
  const baseBg = colors.terminal || terminalBackground(colors);
  const surfaceBg = mix(baseBg, colors.track, 0.45);
  const selectBg = mix(baseBg, accent, 0.2);
  const selectInk = luminance(selectBg) > 0.45 ? [22, 22, 28] : [245, 248, 255];
  const selectMuted = mix(selectInk, selectBg, 0.32);
  const ctaBg = mix(baseBg, colors.track, 0.65);
  const ctaInk = luminance(ctaBg) > 0.45 ? [22, 22, 28] : [245, 248, 255];
  const ctaHint = mix(ctaInk, ctaBg, 0.45);

  function muted(text) {
    return plain ? `${DIM}${text}${RESET}` : `${fg(mutedColor)}${text}${RESET}`;
  }

  function wordmark(text) {
    if (plain) {
      return BOLD + text + RESET;
    }
    const chars = Array.from(text);
    const last = Math.max(1, chars.length - 1);
    return (
      BOLD + chars.map((char, i) => fg(mix(accent, accent2, i / last)) + char).join("") + RESET
    );
  }

  // Text on a filled, round-ended pill; ASCII mode keeps the fill and drops
  // the round ends (spaces instead), and no-color mode uses reverse video.
  // An optional quiet suffix (e.g. a tab hotkey letter) stays inside the pill
  // without bold weight so active and inactive tabs share the same hint style.
  function pill(text, fill = accent, ink = colors.text, suffix = "") {
    if (plain) {
      return `${REVERSE}${BOLD} ${text}${suffix ? ` ${suffix}` : ""} ${RESET}`;
    }
    if (ascii) {
      const tail = suffix ? `${RESET}${bg(fill)}${fg(ink)} ${suffix}` : "";
      return `${bg(fill)}${fg(ink)}${BOLD} ${text}${tail} ${RESET}`;
    }
    const tail = suffix ? `${bg(fill)}${fg(ink)} ${suffix}${RESET}` : "";
    return `${fg(fill)}${CAP_LEFT}${bg(fill)}${fg(ink)}${BOLD}${text}${RESET}${tail}${fg(fill)}${CAP_RIGHT}${RESET}`;
  }

  // Soft elevated pill for inactive tabs and subtle top-bar chrome chips.
  function softPill(text, suffix = "") {
    if (plain) {
      return `[${text}${suffix ? ` ${suffix}` : ""}]`;
    }
    const body = `${bg(surfaceBg)}${fg(mutedColor)}`;
    const tail = suffix ? `${fg(borderColor)} ${suffix}` : "";
    if (ascii) {
      return `${body} ${text}${tail} ${RESET}`;
    }
    return `${fg(surfaceBg)}${CAP_LEFT}${body}${text}${tail}${RESET}${fg(surfaceBg)}${CAP_RIGHT}${RESET}`;
  }

  // Elevated high-contrast pill button for the top-right GitHub Star CTA:
  // crisper than muted tabs without flashy yellow glare.
  function warmPill(text, suffix = "") {
    if (plain) {
      return `[${text}${suffix ? ` ${suffix}` : ""}]`;
    }
    const body = `${bg(ctaBg)}${fg(ctaInk)}`;
    const tail = suffix ? `${fg(ctaHint)} ${suffix}` : "";
    if (ascii) {
      return `${body} ${text}${tail} ${RESET}`;
    }
    return `${fg(ctaBg)}${CAP_LEFT}${body}${text}${tail}${RESET}${fg(ctaBg)}${CAP_RIGHT}${RESET}`;
  }

  // A quiet label, like a keycap: preset names, the version.
  function tag(text) {
    return quiet(text);
  }

  // A pill in the theme's track gray with muted text, for tags and keycaps.
  function quiet(text, weight = "") {
    if (plain) {
      return `[${text}]`;
    }
    const body = `${bg(colors.track)}${fg(mutedColor)}${weight}`;
    if (ascii) {
      return `${body} ${text} ${RESET}`;
    }
    return `${fg(colors.track)}${CAP_LEFT}${body}${text}${RESET}${fg(colors.track)}${CAP_RIGHT}${RESET}`;
  }

  function accentText(text) {
    return plain ? `${BOLD}${text}${RESET}` : `${fg(accent)}${BOLD}${text}${RESET}`;
  }

  // A small heading inside a panel.
  function heading(text) {
    return plain
      ? `${BOLD}${text.toUpperCase()}${RESET}`
      : `${fg(mutedColor)}${BOLD}${text.toUpperCase()}${RESET}`;
  }

  function keycap(key) {
    return quiet(key, BOLD);
  }

  // Key hints as keycaps, wrapped to the width without splitting a hint.
  function hints(items, lineWidth) {
    const lines = [];
    let line = "";
    for (const [key, label] of items) {
      const hint = `${keycap(key)} ${muted(label)}`;
      const next = line ? `${line}  ${hint}` : hint;
      if (line && visibleWidth(next) > lineWidth) {
        lines.push(line);
        line = hint;
      } else {
        line = next;
      }
    }
    if (line) {
      lines.push(line);
    }
    return lines.map((text) => ` ${text}`);
  }

  // left, then right ending at the panels' inner edge; null when they don't
  // both fit with room between them.
  function spread(left, right) {
    const free = width - visibleWidth(left) - visibleWidth(right) - 1;
    return free >= 3 ? left + " ".repeat(free) + right : null;
  }

  // A thin line across the panels' width, in the border color.
  function rule() {
    const line = box.h.repeat(Math.max(0, width - 2));
    return ` ${plain ? line : fg(borderColor) + line + RESET}`;
  }

  let lastTabBounds = [];
  let lastHelpBounds = null;

  // Segmented tabs for the main screens: the active tab is a filled accent pill
  // and inactive tabs render as soft elevated pills when width permits, with a
  // right-aligned "? Help" chip. Narrow terminals drop the help chip, inactive
  // pill chrome, hotkeys, and extra padding in turn so every tab stays visible.
  function tabs(items, current) {
    const draw = ({ withKeys = true, soft = true, tight = false } = {}) => {
      let col = 1;
      const bounds = [];
      const chunks = [];
      for (let i = 0; i < items.length; i++) {
        const { id, label, key } = items[i];
        let part;
        if (id === current) {
          part = withKeys && key ? pill(label, accent, colors.text, key) : pill(label);
        } else if (soft) {
          part = softPill(label, withKeys && key ? key : "");
        } else {
          const pad = tight ? "" : " ";
          part = `${pad}${label}${withKeys && key ? ` ${muted(key)}` : ""}${pad}`;
        }
        const partWidth = visibleWidth(part);
        bounds.push({ id, colStart: col + 1, colEnd: col + partWidth });
        chunks.push(part);
        col += partWidth + (i < items.length - 1 ? 1 : 0);
      }
      return { text: ` ${chunks.join(" ")}`, bounds };
    };

    const helpChip = softPill("? Help");
    const helpWidth = visibleWidth(helpChip);
    const fullSoft = draw({ withKeys: true, soft: true });
    const spreadSoft = spread(fullSoft.text, helpChip);
    if (spreadSoft) {
      lastTabBounds = fullSoft.bounds;
      const colEnd = width - 1;
      lastHelpBounds = { colStart: colEnd - helpWidth + 1, colEnd };
      return spreadSoft;
    }

    lastHelpBounds = null;
    if (visibleWidth(fullSoft.text) <= width - 1) {
      lastTabBounds = fullSoft.bounds;
      return fullSoft.text;
    }

    const fullPlain = draw({ withKeys: true, soft: false });
    const spreadPlain = spread(fullPlain.text, helpChip);
    if (spreadPlain) {
      lastTabBounds = fullPlain.bounds;
      const colEnd = width - 1;
      lastHelpBounds = { colStart: colEnd - helpWidth + 1, colEnd };
      return spreadPlain;
    }
    if (visibleWidth(fullPlain.text) <= width - 1) {
      lastTabBounds = fullPlain.bounds;
      return fullPlain.text;
    }

    const noKeys = draw({ withKeys: false, soft: false });
    if (visibleWidth(noKeys.text) <= width - 1) {
      lastTabBounds = noKeys.bounds;
      return noKeys.text;
    }

    const tight = draw({ withKeys: false, soft: false, tight: true });
    lastTabBounds = tight.bounds;
    return truncateLines(tight.text, width - 1, ascii);
  }

  // An on/off toggle; key, when given, follows the label like a tab's letter.
  function chip(label, on, key = "") {
    const mark = on ? glyph.on : glyph.off;
    const hint = key ? ` ${muted(key)}` : "";
    return (on ? `${fg(accent2)}${mark}${RESET} ${label}` : muted(`${mark} ${label}`)) + hint;
  }

  // Tactile status indicator for boolean settings ("● on" / "○ off").
  function toggle(on, label = on ? "on" : "off") {
    const mark = on ? glyph.on : glyph.off;
    if (plain) {
      return `${mark} ${label}`;
    }
    const color = on ? accent2 : mutedColor;
    return `${fg(color)}${on ? BOLD : ""}${mark} ${label}${RESET}`;
  }

  function tintAnsiBg(text, rowBg) {
    return String(text)
      .replace(/\x1b\[0m/g, `\x1b[0m${rowBg}`)
      .replace(/\x1b\[49m/g, rowBg);
  }

  // A rounded panel with its title in the top border. Content wider than the
  // panel is cut with an ellipsis instead of wrapping. above and below sit at
  // the right end of the top and bottom borders (a scrolled list's counts or
  // right-aligned stage status), so they cost no rows. When scroll is provided
  // and overflows, the right border renders a slim vertical scrollbar thumb.
  function panel(
    title,
    body,
    panelWidth = width,
    { above = "", below = "", focused = false, fillBg = null, scroll = null } = {}
  ) {
    const space = Math.max(10, panelWidth - 4);
    const frameColor = focused ? accent : borderColor;
    const border = (text) => (plain ? text : fg(frameColor) + text + RESET);
    const edgeText = (text) => (/\x1b\[/.test(text) ? text : muted(text));
    const edge = (text) => (text ? ` ${edgeText(text)} ${border(box.h)}` : "");
    // A title too long for the border is cut, like the rows.
    const room = Math.max(1, panelWidth - 5 - visibleWidth(edge(above)));
    const label = title ? ` ${truncateLines(title, room, ascii)} ` : "";
    const ink = plain ? "" : fg(accent);
    const top =
      border(box.tl + box.h) +
      BOLD +
      ink +
      label +
      RESET +
      border(
        box.h.repeat(Math.max(0, panelWidth - 3 - visibleWidth(label) - visibleWidth(edge(above))))
      ) +
      edge(above) +
      border(box.tr);

    const hasScroll = Boolean(scroll && scroll.total > scroll.visible && body.length > 0);
    let thumbTop = 0;
    let thumbEnd = 0;
    if (hasScroll) {
      const trackHeight = body.length;
      const thumbSize = Math.max(1, Math.round((scroll.visible / scroll.total) * trackHeight));
      const maxStart = Math.max(1, scroll.total - scroll.visible);
      thumbTop = Math.min(
        trackHeight - thumbSize,
        Math.round((scroll.start / maxStart) * (trackHeight - thumbSize))
      );
      thumbEnd = thumbTop + thumbSize;
    }

    const rowBg = fillBg && !plain ? bg(fillBg) : "";
    const thumbGlyph = plain ? glyph.thumb : fg(accent) + glyph.thumb + RESET;
    const rows = body.map((line, i) => {
      const clipped = truncateLines(line, space, ascii);
      const pad = " ".repeat(Math.max(0, space - visibleWidth(clipped)));
      const inner = rowBg ? tintAnsiBg(clipped, rowBg) : clipped;
      const rightEdge = hasScroll && i >= thumbTop && i < thumbEnd ? thumbGlyph : border(box.v);
      return border(box.v) + rowBg + " " + inner + RESET + rowBg + pad + " " + RESET + rightEdge;
    });
    const bottom =
      border(box.bl + box.h.repeat(Math.max(0, panelWidth - 2 - visibleWidth(edge(below))))) +
      edge(below) +
      border(box.br);
    return [top, ...rows, bottom];
  }

  // One list row: left accent bar, number, lead (an icon or swatch), label and
  // extra/value. The selected row gets a full-width subtle surface highlight
  // and bold text while keeping every column locked in place.
  function row(
    selected,
    text,
    extra = "",
    number = null,
    { pad = 0, lead = "", badge = "", rowWidth = 0 } = {}
  ) {
    const index = number === null ? "" : `${String(number).padStart(2)} `;
    const front = lead ? `${lead} ` : "";
    const after = badge ? ` ${badge}` : "";
    const labelW = visibleWidth(text) + visibleWidth(after);
    const gap = extra ? " ".repeat(Math.max(3, pad - labelW + 3)) : "";
    if (selected) {
      if (plain) {
        const note = extra ? `${gap}${extra}` : "";
        return `${glyph.pointer} ${index}${front}${REVERSE}${BOLD}${strip(text)}${RESET}${after}${note}`;
      }
      const rowBg = bg(selectBg);
      const point = `${fg(accent)}${BOLD}${glyph.pointer}${RESET}`;
      const lit = index ? `${fg(accent)}${BOLD}${index}${RESET}` : "";
      const label = `${fg(selectInk)}${BOLD}${strip(text)}${RESET}`;
      const styledExtra = /\x1b\[/.test(extra) ? extra : `${fg(selectMuted)}${extra}${RESET}`;
      const note = extra ? `${gap}${styledExtra}` : "";
      const raw = `${point} ${lit}${front}${label}${after}${note}`;
      const clipped = rowWidth ? truncateLines(raw, rowWidth, ascii) : raw;
      const fill = rowWidth ? " ".repeat(Math.max(0, rowWidth - visibleWidth(clipped))) : " ";
      return `${rowBg}${tintAnsiBg(clipped, rowBg)}${rowBg}${fill}${RESET}`;
    }
    const styledExtra = /\x1b\[/.test(extra) ? extra : muted(extra);
    const note = extra ? `${gap}${styledExtra}` : "";
    return `  ${index ? muted(index) : ""}${front}${text}${after}${note}`;
  }

  // Two panels next to each other, one space apart; the shorter one is
  // padded with blank lines of its width.
  function beside(left, right) {
    const height = Math.max(left.length, right.length);
    const blank = (lines) => " ".repeat(lines.length ? visibleWidth(lines[0]) : 0);
    return Array.from(
      { length: height },
      (_, i) => `${left[i] ?? blank(left)} ${right[i] ?? blank(right)}`
    );
  }

  // Messages starting with ⚠ are warnings; everything else is a success pill.
  function toast(message, maxWidth = 0) {
    if (!message) {
      return "";
    }
    const warning = message.startsWith("⚠");
    const raw = message.replace(/^⚠\s*/, "");
    const color = warning ? colors.caution : accent2;
    const mark = warning ? (ascii ? "!" : "⚠") : glyph.ok;
    const body =
      maxWidth > 4 ? truncateLines(`${mark} ${raw}`, maxWidth - 2, ascii) : `${mark} ${raw}`;
    return pill(body, color, colors.text);
  }

  return {
    glyph,
    box,
    plain,
    borderColor,
    muted,
    wordmark,
    pill,
    softPill,
    warmPill,
    tag,
    heading,
    accentText,
    spread,
    rule,
    keycap,
    hints,
    tabs,
    tabBounds: () => lastTabBounds,
    helpBounds: () => lastHelpBounds,
    chip,
    toggle,
    panel,
    row,
    beside,
    toast,
    accent,
    accent2,
  };
}

// Word wrap for plain text; a word longer than the width gets a line of its
// own and the panel cuts it.
function wrapText(text, lineWidth) {
  const lines = [];
  let line = "";
  for (const word of String(text).split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && visibleWidth(next) > lineWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  lines.push(line);
  return lines;
}

module.exports = { makeUi, wrapText };
