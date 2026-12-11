// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Shared config link format for the CLI (export --link / import <link>) and
// the web configurator. Configs are encoded as base64url JSON in the URL
// fragment (#...) so nothing is ever sent to a server.
// CLI and configurator code only: not part of RUNTIME_FILES.

const { defaultConfig, mergeConfig } = require("./config");
const { version } = require("../../package.json");

const SHARE_ORIGIN = "https://agy-powerline.com";
const SHARE_PATH = "/configure/";
const SHARE_BASE_URL = `${SHARE_ORIGIN}${SHARE_PATH}`;
const MAX_SHARE_URL_LENGTH = 2000;
const MAX_SHARE_BYTES = 256 * 1024;

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function deepEqual(a, b) {
  if (a === b) {
    return true;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) {
        return false;
      }
    }
    return true;
  }
  if (!isPlainObject(a) || !isPlainObject(b)) {
    return false;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key) || !deepEqual(a[key], b[key])) {
      return false;
    }
  }
  return true;
}

// Keep only settings that differ from defaultConfig(), so share links stay
// short. decodeConfig() and `import` merge with the defaults on read.
function minimalConfig(config) {
  const defaults = defaultConfig();
  const merged = mergeConfig(config);
  const out = {};

  for (const [key, value] of Object.entries(merged)) {
    if (key === "$schema" || key === "agyPowerline") {
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(defaults, key)) {
      out[key] = value;
      continue;
    }
    const base = defaults[key];
    if (deepEqual(value, base)) {
      continue;
    }
    if (isPlainObject(value) && isPlainObject(base)) {
      const sub = {};
      for (const [subKey, subVal] of Object.entries(value)) {
        if (
          !Object.prototype.hasOwnProperty.call(base, subKey) ||
          !deepEqual(subVal, base[subKey])
        ) {
          sub[subKey] = subVal;
        }
      }
      if (Object.keys(sub).length) {
        out[key] = sub;
      }
      continue;
    }
    out[key] = value;
  }

  return out;
}

function toBase64Url(str) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(str, "utf8").toString("base64url");
  }
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function createDecodeError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function fromBase64Url(str, maxBytes = MAX_SHARE_BYTES) {
  // Strip whitespace so links wrapped across lines decode the same as URLs.
  const clean = String(str ?? "").replace(/\s+/g, "");
  if (!clean) {
    throw createDecodeError("EMPTY_FRAGMENT", "the link has no config after #");
  }
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(clean)) {
    throw createDecodeError("INVALID_ENCODING", "the link fragment isn't valid base64url");
  }
  const unpadded = clean.replace(/=+$/, "");
  if (!unpadded || unpadded.length % 4 === 1) {
    throw createDecodeError("INVALID_ENCODING", "the link fragment isn't valid base64url");
  }
  // Check decoded byte length before decoding or parsing JSON.
  const decodedLength = Math.floor((unpadded.length * 3) / 4);
  if (Number.isFinite(maxBytes) && decodedLength > maxBytes) {
    throw createDecodeError(
      "TOO_LARGE",
      `it is larger than ${maxBytes / 1024} KB, so it isn't a config`
    );
  }

  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(unpadded, "base64url");
    if (Number.isFinite(maxBytes) && buf.length > maxBytes) {
      throw createDecodeError(
        "TOO_LARGE",
        `it is larger than ${maxBytes / 1024} KB, so it isn't a config`
      );
    }
    return buf.toString("utf8");
  }

  let b64 = unpadded.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) {
    b64 += "=";
  }
  let bin;
  try {
    bin = atob(b64);
  } catch {
    throw createDecodeError("INVALID_ENCODING", "the link fragment isn't valid base64url");
  }
  if (Number.isFinite(maxBytes) && bin.length > maxBytes) {
    throw createDecodeError(
      "TOO_LARGE",
      `it is larger than ${maxBytes / 1024} KB, so it isn't a config`
    );
  }
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

// Carry the release version that wrote the link so `import` can refuse links
// from a newer major release, matching exported JSON files.
function encodeConfig(config) {
  return toBase64Url(JSON.stringify({ agyPowerline: { version }, ...minimalConfig(config) }));
}

function decodeRawConfig(hashOrString, options = {}) {
  const maxBytes = options.maxBytes ?? MAX_SHARE_BYTES;
  const clean = String(hashOrString ?? "")
    .trim()
    .replace(/^#/, "")
    .replace(/\s+/g, "");
  if (!clean) {
    return null;
  }
  const json = fromBase64Url(clean, maxBytes);
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch (err) {
    const at = String(err.message).match(/position \d+|line \d+ column \d+/)?.[0];
    throw createDecodeError("INVALID_JSON", `it isn't valid JSON${at ? ` (${at})` : ""}`);
  }
  if (!isPlainObject(parsed)) {
    throw createDecodeError("NOT_OBJECT", "its top-level value isn't an object");
  }
  return parsed;
}

function decodeConfig(hashOrString, options = {}) {
  const parsed = decodeRawConfig(hashOrString, options);
  if (!parsed) {
    return null;
  }
  return mergeConfig(parsed);
}

function buildShareUrl(config, baseUrl = SHARE_BASE_URL) {
  const hash = encodeConfig(config);
  const url = `${baseUrl}#${hash}`;
  return {
    hash,
    url,
    length: url.length,
    tooLong: url.length > MAX_SHARE_URL_LENGTH,
  };
}

// True when an import argument is a fragment (#...) or a URL (scheme://...).
// Windows drive paths (C:\...) have a single slash after `:` and stay files.
function isShareLinkInput(value) {
  const text = String(value ?? "").trim();
  return text.startsWith("#") || /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
}

// Parses a share link locally without ever making a network request.
// Accepts `#<config>` or `https://agy-powerline.com/configure/#<config>`.
function parseShareLink(input, options = {}) {
  const text = String(input ?? "").trim();
  const target = "share link";
  let fragment;

  if (text.startsWith("#")) {
    fragment = text.slice(1).trim();
    if (!fragment) {
      return { target, error: "the link has no config after #" };
    }
  } else {
    let parsedUrl;
    try {
      parsedUrl = new URL(text);
    } catch {
      return {
        target,
        error: `only ${SHARE_BASE_URL}#... links are accepted`,
      };
    }

    const validPath =
      parsedUrl.pathname === SHARE_PATH || parsedUrl.pathname === SHARE_PATH.replace(/\/$/, "");
    if (
      parsedUrl.protocol !== "https:" ||
      parsedUrl.hostname.toLowerCase() !== "agy-powerline.com" ||
      parsedUrl.port !== "" ||
      parsedUrl.username !== "" ||
      parsedUrl.password !== "" ||
      !validPath
    ) {
      return {
        target,
        error: `only ${SHARE_BASE_URL}#... links are accepted (links are never fetched)`,
      };
    }

    if (!parsedUrl.hash || parsedUrl.hash === "#") {
      return { target, error: "the link has no config after #" };
    }
    fragment = parsedUrl.hash.slice(1).trim();
    if (!fragment) {
      return { target, error: "the link has no config after #" };
    }
  }

  try {
    const data = decodeRawConfig(fragment, options);
    if (!data) {
      return { target, error: "the link has no config after #" };
    }
    return { target, data };
  } catch (err) {
    return { target, error: err.message || "the link fragment couldn't be decoded" };
  }
}

module.exports = {
  SHARE_ORIGIN,
  SHARE_PATH,
  SHARE_BASE_URL,
  MAX_SHARE_URL_LENGTH,
  MAX_SHARE_BYTES,
  minimalConfig,
  toBase64Url,
  fromBase64Url,
  encodeConfig,
  decodeRawConfig,
  decodeConfig,
  buildShareUrl,
  isShareLinkInput,
  parseShareLink,
};
