// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// The small GitHub REST client shared by the community workflows (claims,
// review queue, credits). It uses Node's global fetch so those workflows need
// no npm install, no setup-node and no third-party action holding the token.
// It is never loaded by the CLI or the statusline runtime.

const API = "https://api.github.com";
const REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})(?:\[bot\])?$/;

function sameLogin(a, b) {
  return Boolean(a) && Boolean(b) && String(a).toLowerCase() === String(b).toLowerCase();
}

// GitHub logins reach search queries and comments, so anything that isn't
// shaped like one is refused rather than escaped.
function checkLogin(login) {
  if (!LOGIN.test(String(login || ""))) throw new Error(`not a GitHub login: ${login}`);
  return login;
}

function hasMarker(comments, marker) {
  return (comments || []).some((c) => String((c && c.body) || "").includes(marker));
}

function formatDay(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function nextLink(header) {
  const match = /<([^>]+)>;\s*rel="next"/.exec(header || "");
  return match ? match[1] : "";
}

function createClient({
  token = process.env.GITHUB_TOKEN,
  repository = process.env.GITHUB_REPOSITORY,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!token) throw new Error("GITHUB_TOKEN is not set");
  if (!REPOSITORY.test(repository || "")) throw new Error("GITHUB_REPOSITORY is not set");
  const repoPath = `/repos/${repository}`;

  async function request(method, route, body, { allow = [] } = {}) {
    const url = route.startsWith("https://") ? route : API + route;
    const res = await fetchImpl(url, {
      method,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "agy-powerline-community",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (res.status >= 400 && !allow.includes(res.status)) {
      const message = data && data.message ? `: ${data.message}` : "";
      throw new Error(
        `${method} ${route.replace(API, "")} failed with HTTP ${res.status}${message}`
      );
    }
    return { status: res.status, data, link: res.headers.get("link") };
  }

  // Follows the Link header through every page. `pick` takes the items out of
  // endpoints that wrap them in an object (check runs, search).
  async function list(route, pick = (data) => data) {
    const items = [];
    let url = route;
    while (url) {
      const res = await request("GET", url);
      items.push(...(pick(res.data) || []));
      url = nextLink(res.link);
    }
    return items;
  }

  return {
    repository,
    repoPath,
    request,
    list,
    get: async (route) => (await request("GET", route)).data,
    comment: (number, body) =>
      request("POST", `${repoPath}/issues/${number}/comments`, { body }).then((r) => r.data),
    comments: (number) => list(`${repoPath}/issues/${number}/comments?per_page=100`),
  };
}

module.exports = { createClient, sameLogin, checkLogin, hasMarker, formatDay, nextLink };
