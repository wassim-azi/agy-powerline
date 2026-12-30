// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { visibleWidth, cutToWidth, closeLink } = require("./formatters");
const { DROP_ORDER, QUOTA_WIDGETS, METER_WIDGETS } = require("./widgets");

const LAYOUT_IDS = new Set(["separator", "lineBreak"]);
const isQuotaMeter = (widget) => QUOTA_WIDGETS.has(widget.id) && METER_WIDGETS.has(widget.id);

// Ends a cut line; ASCII mode uses "..." so it stays plain ASCII.
const ELLIPSIS = { unicode: "…", ascii: "..." };
const RESET = "\x1b[0m";

function dropRank(id) {
  return DROP_ORDER.indexOf(id);
}

function splitRows(widgets) {
  const rows = [[]];
  for (const widget of widgets) {
    if (widget.id === "lineBreak") {
      rows.push([]);
    } else {
      rows[rows.length - 1].push(widget);
    }
  }
  return rows;
}

function joinRows(rows) {
  return rows.flatMap((row, i) => (i === 0 ? row : [{ id: "lineBreak" }, ...row]));
}

// A dropped widget can leave separators at the edges or next to each other.
function tidySeparators(row) {
  const out = [];
  for (const widget of row) {
    if (widget.id === "separator" && (!out.length || out[out.length - 1].id === "separator")) {
      continue;
    }
    out.push(widget);
  }
  while (out.length && out[out.length - 1].id === "separator") {
    out.pop();
  }
  return out;
}

// Short quota meters first on rows that have them (25 -> 12 cells in Lines/
// Classic) so slightly longer translations keep their icons and reset labels,
// then values only (labels go, every widget stays), then subagent names
// without roles (with "names"), then the count in place of subagent names and
// roles, then a short model name, shorter session ID, and short remaining
// meters, then the least useful widgets go one by one until the row fits or
// one widget is left.
function fitRow(row, width, measure) {
  if (measure(row) <= width) {
    return row;
  }

  let current = row;
  if (current.some(isQuotaMeter)) {
    current = current.map((widget) =>
      isQuotaMeter(widget) ? { ...widget, compact: true } : widget
    );
    if (measure(current) <= width) {
      return current;
    }
  }

  current = current.map((widget) =>
    LAYOUT_IDS.has(widget.id) ? widget : { ...widget, raw: true }
  );

  // With "names", "research · review" for "research: List the… · review:
  // Check the…" first; then "2 subagents" (or "1 subagent" for "research: List
  // the files…") on its own, so long roles never cost the row its model name
  // or meters.
  const isTasks = (widget) => widget.id === "tasks";
  if (measure(current) > width && current.some((w) => isTasks(w) && w.names === true)) {
    current = current.map((widget) => (isTasks(widget) ? { ...widget, briefNames: true } : widget));
  }
  if (measure(current) > width && current.some(isTasks)) {
    current = current.map((widget) => (isTasks(widget) ? { ...widget, compact: true } : widget));
  }

  // A shorter model name ("4 Hydrogen·High"), shorter session ID, shorter
  // meters (12 dots in Lines) and no pace delta before any widget has to go.
  if (measure(current) > width) {
    current = current.map((widget) =>
      widget.id === "model" ? { ...widget, short: true } : { ...widget, compact: true }
    );
  }

  // Drop lowest-ranked widgets (rightmost on a tie) until the row fits or one
  // widget remains. Dropping more widgets never widens a row, so binary search
  // over the exact drop sequence finds the same cutoff in O(log n) renders.
  const content = current.filter((widget) => !LAYOUT_IDS.has(widget.id));
  if (content.length > 1 && measure(current) > width) {
    const dropSequence = [];
    const remaining = [...content];
    while (remaining.length > 1) {
      let victimIndex = 0;
      for (let i = 1; i < remaining.length; i++) {
        if (dropRank(remaining[i].id) <= dropRank(remaining[victimIndex].id)) {
          victimIndex = i;
        }
      }
      dropSequence.push(remaining.splice(victimIndex, 1)[0]);
    }

    const afterDrops = (count) => {
      const dropped = new Set(dropSequence.slice(0, count));
      return tidySeparators(current.filter((widget) => !dropped.has(widget)));
    };

    let lo = 1;
    let hi = dropSequence.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (measure(afterDrops(mid)) <= width) {
        hi = mid;
      } else {
        lo = mid + 1;
      }
    }
    current = afterDrops(lo);
  }

  return current;
}

// measure(rowWidgets) returns the widest line those widgets render to.
function fitWidgets(widgets, width, measure) {
  return joinRows(splitRows(widgets).map((row) => fitRow(row, width, measure)));
}

function splitGroups(row) {
  const groups = [[]];
  for (const widget of row) {
    if (widget.id === "separator") {
      if (groups[groups.length - 1].length) {
        groups.push([]);
      }
    } else if (!LAYOUT_IDS.has(widget.id)) {
      groups[groups.length - 1].push(widget);
    }
  }
  return groups.filter((group) => group.length > 0);
}

// Breaks an overflowing row across continuation lines without dropping widgets
// or stripping labels. Separator-delimited groups stay together when a group
// fits on a line as a unit, and break widget-by-widget when the group itself
// is wider than the terminal.
function wrapRow(row, width, measure) {
  if (measure(row) <= width) {
    return [row];
  }

  const wrapped = [];
  let current = [];

  for (const group of splitGroups(row)) {
    const visibleGroup = group.filter((widget) => measure([widget]) > 0);
    if (!visibleGroup.length) {
      continue;
    }

    if (current.length) {
      const withGroup = [...current, { id: "separator" }, ...visibleGroup];
      if (measure(withGroup) <= width) {
        current = withGroup;
        continue;
      }
      wrapped.push(current);
      current = [];
    }

    if (measure(visibleGroup) <= width) {
      current = [...visibleGroup];
      continue;
    }

    for (const widget of visibleGroup) {
      if (!current.length) {
        current = [widget];
      } else if (measure([...current, widget]) <= width) {
        current.push(widget);
      } else {
        wrapped.push(current);
        current = [widget];
      }
    }
  }

  if (current.length) {
    wrapped.push(current);
  }

  return wrapped.length ? wrapped : [row];
}

function wrapWidgets(widgets, width, measure) {
  return joinRows(splitRows(widgets).flatMap((row) => wrapRow(row, width, measure)));
}

// Last resort for a single widget wider than the terminal (a very long model
// name or path): cut the line and end it with an ellipsis.
function truncateLine(line, width, ascii = false) {
  if (visibleWidth(line) <= width) {
    return line;
  }

  // The ASCII "..." is 3 columns: shorten it so a 1- or 2-column terminal isn't overrun.
  const ellipsis = (ascii ? ELLIPSIS.ascii : ELLIPSIS.unicode).slice(0, Math.max(0, width));
  const { out, link } = cutToWidth(line, width - ellipsis.length);
  return out + closeLink(link) + RESET + ellipsis;
}

function truncateLines(text, width, ascii = false) {
  if (!(width > 0)) {
    return text;
  }
  return text
    .split("\n")
    .map((line) => truncateLine(line, width, ascii))
    .join("\n");
}

function widestLine(text) {
  return Math.max(0, ...String(text).split("\n").map(visibleWidth));
}

module.exports = {
  DROP_ORDER,
  fitWidgets,
  wrapWidgets,
  truncateLines,
  widestLine,
};
