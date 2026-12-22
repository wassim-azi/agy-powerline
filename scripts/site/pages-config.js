// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { buildDocPage } = require("./doc-page");
const { SITE_URL, absoluteUrl, SITE_LANGUAGES } = require("./layout");

// Repo files with a page of their own, and the site path each one gets.
const MARKDOWN_PAGES = [
  {
    source: "docs/install.md",
    card: { title: "Install the agy statusline in one command", label: "Install" },
    path: "install/",
    nav: "install",
    parent: "docs",
    schema: "TechArticle",
    name: "Install",
    title: "Install agy-powerline - agy statusline setup",
    description:
      "Install agy-powerline on Windows, WSL, macOS or Linux with npx agy-powerline, via the agy plugin or offline without npm, upgrade or uninstall it cleanly.",
  },
  {
    source: "docs/configuration.md",
    card: { title: "Every agy-powerline setting, explained", label: "Docs" },
    path: "docs/configuration/",
    parent: "docs",
    schema: "TechArticle",
    name: "Configuration",
    title: "agy-powerline configuration - widgets, themes and options",
    description:
      "Every agy-powerline setting: 19 bar-wide options, quota pace and forecasts, budgets, compaction limits, git links, fish paths, meters, gradients and themes.",
  },
  {
    source: "docs/troubleshooting.md",
    path: "troubleshooting/",
    parent: "docs",
    schema: "TechArticle",
    name: "Troubleshooting",
    title: "Troubleshooting the agy statusline - agy-powerline",
    description:
      "Fix agy-powerline: 'agy' is not recognized / PATH issues, broken symbols, a bar gone after a Node upgrade, Windows paths, config errors and bug reports.",
  },
  {
    source: "docs/payload.md",
    card: { title: "What Antigravity CLI sends to your status line", label: "Reference" },
    path: "docs/payload/",
    parent: "docs",
    schema: "TechArticle",
    name: "Payload reference",
    title: "What Antigravity CLI sends to a status line (payload)",
    description:
      "Every JSON field Antigravity CLI (agy) pipes to a status line: model, context window, quota buckets, cost, agent state, queue, subagents, git and sandbox.",
  },
  {
    source: "docs/api.md",
    card: { title: "Use agy-powerline from your own scripts", label: "Reference" },
    path: "docs/api/",
    parent: "docs",
    schema: "TechArticle",
    name: "Programmatic API",
    title: "agy-powerline API for Node.js scripts and JSON Schemas",
    description:
      'Read agy-powerline\'s config, widgets, themes, usage history and diagnostics from Node.js with require("agy-powerline"), its JSON Schemas and doctor --json.',
  },
  {
    source: "docs/faq.md",
    card: { title: "agy statusline questions, answered", label: "FAQ" },
    path: "faq/",
    schema: "FAQPage",
    name: "FAQ",
    title: "agy-powerline FAQ - agy statusline questions",
    description:
      "Answers about agy-powerline for Antigravity CLI (agy): checking usage limits and quotas, changing or creating custom themes, Windows/WSL, updates and privacy.",
  },
  {
    source: "SECURITY.md",
    card: { title: "What agy-powerline does on your machine", label: "Security" },
    path: "security/",
    schema: "TechArticle",
    name: "Security",
    title: "Security and privacy of agy-powerline",
    description:
      "What the agy-powerline statusline does on your machine: no network calls or telemetry, the processes it starts, the files it reads and writes, exec safeguards.",
  },
  {
    source: "CHANGELOG.md",
    card: { title: "What's new in agy-powerline", label: "Changelog" },
    path: "changelog/",
    parent: "docs",
    schema: "WebPage",
    name: "Changelog",
    title: "agy-powerline changelog - release notes",
    description:
      "Release notes for every version of agy-powerline for Google Antigravity CLI: new widgets, bar settings, quota forecasts, themes, languages, commands and fixes.",
  },
  {
    source: "scripts/site/content/about.md",
    path: "about/",
    schema: "ProfilePage",
    name: "About",
    edit: false,
    // The share card keeps the short name; the tab and search title say what it is.
    card: { title: "About agy-powerline", label: "About" },
    title: "About agy-powerline - the open-source agy statusline",
    description:
      "Who builds agy-powerline, the open-source agy statusline for Google Antigravity CLI, its principles (no dependencies, no telemetry) and its contributors.",
  },
  {
    source: "scripts/site/content/contributors.md",
    path: "contributors/",
    schema: "WebPage",
    name: "Contributors",
    edit: false,
    card: { title: "agy-powerline contributors", label: "Contributors" },
    title: "agy-powerline contributors - everyone who helped build it",
    description:
      "Everyone who has contributed to agy-powerline, the agy statusline: code, docs, translations, themes, tests and bug reports, with the changes credited to them.",
  },
  {
    source: "scripts/site/content/privacy.md",
    card: { title: "Analytics on the website, none in the tool", label: "Privacy Policy" },
    path: "privacy/",
    schema: "WebPage",
    name: "Privacy Policy",
    edit: false,
    title: "Privacy Policy - agy-powerline",
    description:
      "agy-powerline.com uses Google Analytics to count visits; the statusline and the CLI make no network calls and have no analytics. What is collected, and where.",
  },
  {
    source: "scripts/site/content/terms.md",
    card: { title: "Free, MIT licensed, provided as is", label: "Terms of Service" },
    path: "terms/",
    schema: "WebPage",
    name: "Terms of Service",
    edit: false,
    title: "Terms of Service - agy-powerline",
    description:
      "The terms for agy-powerline.com and the agy statusline: MIT licensed and free, your exec commands, estimated costs, no affiliation with Google, no warranty.",
  },
];

const GUIDES = [
  {
    source: "docs/guides/antigravity-quota.md",
    path: "guides/antigravity-quota/",
    card: { title: "How to check your Antigravity quota", label: "Guide" },
    name: "How to check your Antigravity quota and usage limits",
    title: "How to check your Antigravity quota & usage limits",
    description:
      "Run agy usage to see your Antigravity CLI 5-hour and weekly quotas and when they reset, or keep them in agy's status bar with pace markers and forecasts.",
  },
  {
    source: "docs/guides/antigravity-usage-and-cost.md",
    path: "guides/antigravity-usage-and-cost/",
    card: { title: "Track Antigravity token usage and cost", label: "Guide" },
    name: "Track your Antigravity token usage and cost",
    title: "Where to see Antigravity usage & cost - agy-powerline",
    description:
      "See your Antigravity usage: tokens and estimated cost per day, week and model with npx agy-powerline usage, next to your live 5h and weekly quota limits.",
  },
  {
    source: "docs/guides/agy-commands.md",
    path: "guides/agy-commands/",
    name: "agy commands and flags",
    title: "agy commands and flags: Antigravity CLI cheat sheet",
    description:
      "The common agy commands: agy changelog, update, usage, -p print mode, -c continue, models, effort and modes, conversations, and the 'agy is not recognized' fix.",
  },
  {
    source: "docs/guides/antigravity-cli-plugins-and-skills.md",
    path: "guides/antigravity-cli-plugins-and-skills/",
    card: { title: "Add plugins and skills to Antigravity CLI", label: "Guide" },
    name: "How to add plugins and skills to Antigravity CLI",
    title: "Antigravity CLI plugins and skills: agy plugin install",
    description:
      "Add Antigravity CLI plugins with agy plugin install, run agy skills by slash command or plain language, update or remove them, with agy-powerline's six skills.",
  },
  {
    source: "docs/guides/antigravity-cli-mcp-servers.md",
    path: "guides/antigravity-cli-mcp-servers/",
    card: { title: "Add an MCP server to Antigravity CLI", label: "Guide" },
    name: "How to add an MCP server to Antigravity CLI",
    title: "Add an Antigravity MCP server: agy mcp add, mcp_config.json",
    description:
      "Add an Antigravity MCP server with agy mcp add or mcp_config.json: stdio and http servers, list, enable and remove, pinned npx versions, and agy-powerline-mcp.",
  },
  {
    source: "docs/guides/add-statusline-to-antigravity-cli.md",
    path: "guides/add-statusline-to-antigravity-cli/",
    name: "How to add a status line to Antigravity CLI",
    title: "How to add a status line to Antigravity CLI (agy)",
    description:
      "Set up agy's statusLine in settings.json: the one-command setup, the command on Windows, macOS and Linux, the JSON agy sends, and a minimal script of your own.",
  },
  {
    source: "docs/guides/antigravity-vs-native-statusline.md",
    path: "guides/antigravity-vs-native-statusline/",
    name: "Built-in status bar or a custom status line?",
    title: "agy's built-in status bar vs a custom status line",
    description:
      "Antigravity CLI's built-in status bar, your own statusLine script or agy-powerline: what each shows, quota pace, Windows, setup, and how to keep both.",
  },
  {
    source: "docs/guides/statusline-configs.md",
    path: "guides/statusline-configs/",
    name: "Ready-made status bar configs",
    title: "Ready-made agy status bar configs - agy-powerline",
    description:
      "Eight agy-powerline configs to import: minimal, Gemini quota watch, Claude quotas, git, several agents, cost budget, color-blind safe and no Nerd Font.",
  },
  {
    source: "docs/guides/nerd-font-symbols.md",
    path: "guides/nerd-font-symbols/",
    name: "Fix broken powerline symbols",
    title: "Fix broken powerline symbols in agy (Nerd Fonts)",
    description:
      "Seeing boxes or broken powerline symbols and characters in agy? Set up a Nerd Font in Windows Terminal, VS Code, macOS or WSL, or switch to ASCII mode.",
  },
  {
    source: "docs/guides/moving-from-gemini-cli.md",
    path: "guides/moving-from-gemini-cli/",
    name: "Moving from Gemini CLI",
    title: "Moving from Gemini CLI to agy: customize the status bar",
    description:
      "Switching from Gemini CLI to Antigravity CLI? Set up agy's status bar with your model, Gemini quotas, context and git in about a minute with agy-powerline.",
  },
  {
    source: "docs/guides/workshop.md",
    path: "guides/workshop/",
    name: "Workshop: customize agy in 30 minutes",
    title: "Workshop: customize agy in 30 minutes - agy-powerline",
    description:
      "A free, ready-to-run 30-minute workshop for meetups and student groups: how agy's status bar works, installing one, reading quotas and making it your own.",
  },
  {
    source: "docs/guides/antigravity-context-window.md",
    path: "guides/antigravity-context-window/",
    name: "Antigravity CLI context window and auto-compaction",
    title: "Antigravity CLI context window & auto-compaction",
    description:
      "Why agy compacts before the full window, how to set AGY_CLI_AUTO_COMPACT_OVERRIDE, use /compact, and track compactionLimit and cacheHit in agy-powerline.",
  },
  {
    source: "docs/guides/narrow-terminals-and-split-panes.md",
    path: "guides/narrow-terminals-and-split-panes/",
    name: "Narrow terminals and split panes",
    title: "Narrow terminals and split panes - agy-powerline",
    description:
      "How agy-powerline fits terminal_width with overflow fit or wrap, compactLabels, tightPills, fish, depth, maxWidth, OSC 8 links and real 80/60/40 renders.",
  },
];

// The guides translated for the languages most of their readers search in.
// of: the English guide each one translates (they are each other's hreflang
// alternates); faq: the slug of its questions heading.
const LOCAL_GUIDES = [
  {
    lang: "ja",
    of: "guides/antigravity-quota/",
    source: "docs/i18n/guides/antigravity-quota.ja.md",
    path: "ja/guides/antigravity-quota/",
    name: "Antigravity のクォータと使用量上限を確認する方法",
    title: "Antigravity のクォータと使用量上限を確認する方法 - agy",
    description:
      "agy usage で Antigravity CLI の 5 時間・週間クォータの残りとリセットまでの時間を確認する方法。agy-powerline なら、ペースマーカーと使い切り予測付きで agy のステータスバーに常に表示できます。リセットの仕組みも解説。",
    faq: "よくある質問",
  },
  {
    lang: "ja",
    of: "guides/antigravity-usage-and-cost/",
    source: "docs/i18n/guides/antigravity-usage-and-cost.ja.md",
    path: "ja/guides/antigravity-usage-and-cost/",
    name: "Antigravity のトークン使用量とコストを確認する",
    title: "Antigravity のトークン使用量とコストを確認する - agy",
    description:
      "npx agy-powerline usage で、Antigravity CLI のトークン使用量と推定コストを日別・週別・モデル別に、ライブの 5 時間・週間クォータ上限と並べて確認できます。オフラインで動く読み取り専用のダッシュボードです。",
    faq: "よくある質問",
  },
  {
    lang: "ja",
    of: "guides/add-statusline-to-antigravity-cli/",
    source: "docs/i18n/guides/add-statusline-to-antigravity-cli.ja.md",
    path: "ja/guides/add-statusline-to-antigravity-cli/",
    name: "Antigravity CLI にステータスラインを追加する方法",
    title: "Antigravity CLI にステータスラインを追加する方法 - agy",
    description:
      "agy の settings.json に statusLine を設定する方法。1 つのコマンドでのセットアップ、Windows・macOS・Linux 向けのコマンド、agy が送る JSON ペイロード、最小限のカスタムスクリプト、動作確認とよくある質問を詳しく解説します。",
    faq: "よくある質問",
  },
  {
    lang: "ja",
    of: "troubleshooting/",
    source: "docs/i18n/guides/troubleshooting.ja.md",
    path: "ja/troubleshooting/",
    name: "トラブルシューティング",
    title: "agy ステータスラインのトラブルシューティング - agy-powerline",
    description:
      "agy-powerline の問題を解決するガイド。doctor での診断、agy の PATH エラー、文字化け、Node 更新後にバーが消えたとき、Windows のパス、設定 JSON のエラー、30 回連続失敗、プライバシーに配慮したバグ報告とペイロード記録の方法を解説します。",
  },
  {
    lang: "zh-CN",
    of: "guides/antigravity-quota/",
    source: "docs/i18n/guides/antigravity-quota.zh-CN.md",
    path: "zh-cn/guides/antigravity-quota/",
    name: "如何查看 Antigravity 配额与用量上限",
    title: "如何查看 Antigravity 配额与用量上限 - agy-powerline",
    description:
      "用 agy usage 查看 Antigravity CLI 的 5 小时和每周配额还剩多少、多久后重置。agy-powerline 还能把配额一直显示在 agy 的状态栏里，带节奏标记和用完预测，让你提前知道配额能否撑到重置。本文也解答配额重置的常见问题。",
    faq: "常见问题",
  },
  {
    lang: "zh-CN",
    of: "guides/antigravity-usage-and-cost/",
    source: "docs/i18n/guides/antigravity-usage-and-cost.zh-CN.md",
    path: "zh-cn/guides/antigravity-usage-and-cost/",
    name: "查看 Antigravity 的 Token 用量与费用",
    title: "查看 Antigravity 的 Token 用量与费用 - agy-powerline",
    description:
      "运行 npx agy-powerline usage，按天、按周、按模型查看 Antigravity CLI 的 Token 用量和估算费用，旁边就是实时的 5 小时和每周配额上限。只读、离线运行的本地终端仪表盘，不上传任何数据，也没有遥测。",
    faq: "常见问题",
  },
  {
    lang: "zh-CN",
    of: "guides/add-statusline-to-antigravity-cli/",
    source: "docs/i18n/guides/add-statusline-to-antigravity-cli.zh-CN.md",
    path: "zh-cn/guides/add-statusline-to-antigravity-cli/",
    name: "如何给 Antigravity CLI 添加状态栏",
    title: "如何给 Antigravity CLI 添加状态栏 - agy-powerline",
    description:
      "在 agy 的 settings.json 中配置 statusLine：一条命令完成安装、Windows/macOS/Linux 各自的命令格式、agy 通过标准输入传入的 JSON 示例、一个最小自定义脚本，以及如何用 doctor 检查状态栏是否正常工作并解答常见问题。",
    faq: "常见问题",
  },
  {
    lang: "zh-CN",
    of: "troubleshooting/",
    source: "docs/i18n/guides/troubleshooting.zh-CN.md",
    path: "zh-cn/troubleshooting/",
    name: "故障排查",
    title: "agy 状态栏故障排查 - agy-powerline",
    description:
      "排查并修复 agy-powerline 的常见问题：先运行 doctor 诊断，解决 agy 命令找不到、图标乱码、升级 Node 后状态栏消失、Windows 路径限制、配置 JSON 错误、连续失败 30 次被禁用、只读 SQLite 用量统计要求以及如何安全地报告 bug。",
  },
  {
    lang: "ko",
    of: "guides/antigravity-quota/",
    source: "docs/i18n/guides/antigravity-quota.ko.md",
    path: "ko/guides/antigravity-quota/",
    name: "Antigravity 할당량과 사용량 한도 확인하는 방법",
    title: "Antigravity 할당량과 사용량 한도 확인하는 방법 - agy-powerline",
    description:
      "agy usage로 Antigravity CLI의 5시간·주간 할당량이 얼마나 남았는지, 언제 리셋되는지 확인하는 방법. agy-powerline을 쓰면 페이스 마커와 소진 예측과 함께 agy 상태바에 항상 표시할 수 있습니다. 리셋에 대한 질문도 정리했습니다.",
    faq: "자주-묻는-질문",
  },
  {
    lang: "ko",
    of: "guides/antigravity-usage-and-cost/",
    source: "docs/i18n/guides/antigravity-usage-and-cost.ko.md",
    path: "ko/guides/antigravity-usage-and-cost/",
    name: "Antigravity 토큰 사용량과 비용 확인하기",
    title: "Antigravity 토큰 사용량과 비용 확인하기 - agy-powerline",
    description:
      "npx agy-powerline usage로 Antigravity CLI의 토큰 사용량과 예상 비용을 날짜별·주별·모델별로, 실시간 5시간·주간 할당량 한도와 나란히 확인하세요. 내 컴퓨터에서 오프라인으로 동작하는 읽기 전용 대시보드입니다.",
    faq: "자주-묻는-질문",
  },
  {
    lang: "ko",
    of: "guides/add-statusline-to-antigravity-cli/",
    source: "docs/i18n/guides/add-statusline-to-antigravity-cli.ko.md",
    path: "ko/guides/add-statusline-to-antigravity-cli/",
    name: "Antigravity CLI에 상태 라인을 추가하는 방법",
    title: "Antigravity CLI에 상태 라인을 추가하는 방법 - agy-powerline",
    description:
      "agy의 settings.json에 statusLine을 설정하는 방법: 명령 하나로 설치, Windows·macOS·Linux별 명령 형식, agy가 보내는 JSON 예시, 최소 Node.js 스크립트, doctor 확인법과 자주 묻는 질문.",
    faq: "자주-묻는-질문",
  },
  {
    lang: "ko",
    of: "troubleshooting/",
    source: "docs/i18n/guides/troubleshooting.ko.md",
    path: "ko/troubleshooting/",
    name: "문제 해결",
    title: "agy 상태 라인 문제 해결 - agy-powerline",
    description:
      "agy-powerline 문제 해결 가이드: doctor 진단, agy PATH 오류, 깨진 글리프, Node 업그레이드 후 사라짐, Windows 경로, JSON 오류, 30회 연속 실패, 사용량 대시보드 조건과 버그 신고 방법.",
  },
];

// Next steps on a translated guide: other translated guides, the home page in
// its language, or the quota calculator (English).
const LOCAL_TEXT = {
  ja: {
    home: ["agy-powerline", "インストール方法と機能の一覧。"],
    calc: ["クォータのペース計算機", "リセットまでもつかを確認（英語）。"],
    next: {
      "guides/antigravity-quota/": "残りとリセット、ペースマーカーの読み方。",
      "guides/antigravity-usage-and-cost/": "トークンと推定コストを日別・モデル別に。",
      "guides/add-statusline-to-antigravity-cli/": "settings.json の設定方法と最小スクリプト。",
      "troubleshooting/": "doctor 診断、よくある問題、バグ報告の方法。",
    },
    codeBlock: "コード例",
  },
  "zh-CN": {
    home: ["agy-powerline", "安装方法与全部功能。"],
    calc: ["配额节奏计算器", "看配额能否撑到重置（英文）。"],
    next: {
      "guides/antigravity-quota/": "剩余、重置时间与节奏标记的读法。",
      "guides/antigravity-usage-and-cost/": "按天、按模型查看 Token 与估算费用。",
      "guides/add-statusline-to-antigravity-cli/": "settings.json 配置与最小示例脚本。",
      "troubleshooting/": "doctor 诊断、常见问题与 bug 报告方法。",
    },
    codeBlock: "代码示例",
  },
  ko: {
    home: ["agy-powerline", "설치 방법과 전체 기능."],
    calc: ["할당량 페이스 계산기", "리셋까지 버틸지 확인(영어)."],
    next: {
      "guides/antigravity-quota/": "남은 양, 리셋, 페이스 마커 읽는 법.",
      "guides/antigravity-usage-and-cost/": "날짜별·모델별 토큰과 예상 비용.",
      "guides/add-statusline-to-antigravity-cli/": "settings.json 설정과 최소 예시 스크립트.",
      "troubleshooting/": "doctor 진단, 자주 겪는 문제, 버그 신고 방법.",
    },
    codeBlock: "코드 예시",
  },
};

// A translated guide's share card shows its heading, in its language.
for (const guide of LOCAL_GUIDES) {
  guide.card = { title: guide.name, label: "Guide", lang: guide.lang };
}

// Where each translated guide leads, by the English page it translates: other
// translated guides, "home" (the home page in its language) or "calc" (the
// quota calculator, in English).
const LOCAL_NEXT = {
  "guides/antigravity-quota/": ["guides/antigravity-usage-and-cost/", "home", "calc"],
  "guides/antigravity-usage-and-cost/": ["guides/antigravity-quota/", "home", "calc"],
  "guides/add-statusline-to-antigravity-cli/": [
    "troubleshooting/",
    "guides/antigravity-quota/",
    "home",
  ],
  "troubleshooting/": [
    "guides/add-statusline-to-antigravity-cli/",
    "guides/antigravity-quota/",
    "home",
  ],
};

function localGuideNext(guide) {
  const text = LOCAL_TEXT[guide.lang];
  return LOCAL_NEXT[guide.of].map((target) => {
    if (target === "home") {
      return [SITE_LANGUAGES.find((l) => l.lang === guide.lang).href, ...text.home];
    }
    if (target === "calc") {
      return ["/quota-calculator/", ...text.calc];
    }
    const other = LOCAL_GUIDES.find((g) => g.lang === guide.lang && g.of === target);
    return [`/${other.path}`, other.name, text.next[target]];
  });
}

// The English guide and its translations, as hreflang alternates.
function guideAlternates(englishPath) {
  const local = LOCAL_GUIDES.filter((g) => g.of === englishPath);
  if (!local.length) return [];
  return [
    { hreflang: "en", path: englishPath },
    ...local.map((g) => ({ hreflang: g.lang, path: g.path })),
    { hreflang: "x-default", path: englishPath },
  ];
}

// The pages a docs reader moves between: the sidebar of every text page, and
// the "Next steps" at the end of each one. [title, one line about it]
const LINKS = {
  "install/": ["Install", "One command, what it changes, upgrades and removal."],
  "docs/configuration/": ["Configuration", "Every setting, from widgets to themes."],
  "widgets/": ["Widgets", "Every widget, with a preview."],
  "settings/": ["Settings", "Global bar-wide options with live previews."],
  "troubleshooting/": ["Troubleshooting", "doctor, common problems, bug reports."],
  "docs/payload/": ["Payload reference", "What agy sends to a status line."],
  "docs/api/": ["Programmatic API", "Node.js API, JSON Schemas and doctor --json."],
  "faq/": ["FAQ", "Short answers to the common questions."],
  "security/": ["Security", "What runs on your machine."],
  "privacy/": ["Privacy Policy", "Site analytics only, no telemetry in the tool."],
  "terms/": ["Terms of Service", "MIT licensed, provided as is."],
  "changelog/": ["Changelog", "Release notes for every version."],
  "about/": ["About", "Who builds it, and why."],
  "contributors/": ["Contributors", "Everyone who has helped build agy-powerline."],
  "configure/": ["Configurator", "Build your bar in the browser."],
  "quota-calculator/": ["Quota calculator", "Will your quota last until it resets?"],
  "themes/": ["Themes", "Every theme on dark and light terminals."],
  "guides/antigravity-quota/": ["Antigravity quota", "Read your quotas and pace markers."],
  "guides/antigravity-usage-and-cost/": ["Usage and cost", "Tokens and spend, per day and model."],
  "guides/agy-commands/": ["agy commands", "Changelog, update, usage, -p and more."],
  "guides/antigravity-cli-plugins-and-skills/": [
    "Plugins and skills",
    "agy plugin install, skills, updates.",
  ],
  "guides/antigravity-cli-mcp-servers/": ["MCP servers", "agy mcp add and mcp_config.json."],
  "guides/add-statusline-to-antigravity-cli/": [
    "Add a status line",
    "How agy runs a status line command.",
  ],
  "guides/antigravity-vs-native-statusline/": [
    "Built-in or custom",
    "agy's own bar, your script or agy-powerline.",
  ],
  "guides/statusline-configs/": ["Ready-made configs", "Eight bars to copy and import."],
  "guides/antigravity-context-window/": [
    "Context window",
    "Auto-compaction, override and compactionLimit.",
  ],
  "guides/narrow-terminals-and-split-panes/": [
    "Narrow terminals",
    "fit, wrap, compact pills and shortening.",
  ],
  "guides/nerd-font-symbols/": ["Powerline symbols", "Fix boxes and question marks."],
  "guides/moving-from-gemini-cli/": ["From Gemini CLI", "Set up agy's status bar in a minute."],
  "guides/workshop/": ["Workshop", "A 30-minute session for groups."],
};

const SIDEBAR = [
  ["Get started", ["install/", "docs/configuration/", "widgets/", "settings/", "troubleshooting/"]],
  [
    "Guides",
    [
      "guides/antigravity-quota/",
      "guides/antigravity-usage-and-cost/",
      "guides/antigravity-context-window/",
      "guides/statusline-configs/",
      "guides/narrow-terminals-and-split-panes/",
      "guides/agy-commands/",
      "guides/antigravity-cli-plugins-and-skills/",
      "guides/antigravity-cli-mcp-servers/",
      "guides/antigravity-vs-native-statusline/",
      "guides/add-statusline-to-antigravity-cli/",
      "guides/nerd-font-symbols/",
      "guides/moving-from-gemini-cli/",
      "guides/workshop/",
    ],
  ],
  ["Reference", ["docs/payload/", "docs/api/", "faq/", "security/", "changelog/"]],
  ["Tools", ["configure/", "quota-calculator/", "themes/"]],
].map(([title, paths]) => ({ title, links: paths.map((p) => [`/${p}`, LINKS[p][0]]) }));

const NEXT_STEPS = {
  "install/": ["docs/configuration/", "guides/antigravity-quota/", "troubleshooting/"],
  "docs/configuration/": [
    "widgets/",
    "guides/narrow-terminals-and-split-panes/",
    "guides/statusline-configs/",
    "configure/",
  ],
  "troubleshooting/": ["guides/nerd-font-symbols/", "faq/", "install/"],
  "docs/payload/": [
    "guides/antigravity-context-window/",
    "guides/add-statusline-to-antigravity-cli/",
    "widgets/",
    "docs/configuration/",
  ],
  "faq/": ["install/", "security/", "troubleshooting/"],
  "security/": ["privacy/", "faq/", "install/"],
  "changelog/": ["install/", "docs/configuration/", "themes/"],
  "about/": ["install/", "security/", "changelog/", "contributors/"],
  "contributors/": ["about/", "changelog/", "install/"],
  "privacy/": ["security/", "terms/", "faq/"],
  "terms/": ["privacy/", "security/", "about/"],
  "guides/antigravity-quota/": [
    "quota-calculator/",
    "guides/antigravity-usage-and-cost/",
    "guides/antigravity-context-window/",
  ],
  "guides/antigravity-usage-and-cost/": [
    "guides/statusline-configs/",
    "widgets/",
    "guides/antigravity-quota/",
  ],
  "guides/antigravity-context-window/": [
    "docs/payload/",
    "guides/antigravity-quota/",
    "configure/",
  ],
  "guides/narrow-terminals-and-split-panes/": [
    "guides/statusline-configs/",
    "docs/configuration/",
    "configure/",
  ],
  "guides/add-statusline-to-antigravity-cli/": [
    "guides/antigravity-vs-native-statusline/",
    "docs/payload/",
    "install/",
  ],
  "guides/antigravity-vs-native-statusline/": [
    "install/",
    "guides/statusline-configs/",
    "guides/add-statusline-to-antigravity-cli/",
  ],
  "guides/agy-commands/": [
    "guides/antigravity-quota/",
    "guides/add-statusline-to-antigravity-cli/",
    "install/",
  ],
  "guides/antigravity-cli-plugins-and-skills/": [
    "install/",
    "guides/antigravity-cli-mcp-servers/",
    "guides/agy-commands/",
  ],
  "guides/antigravity-cli-mcp-servers/": [
    "docs/api/",
    "guides/antigravity-cli-plugins-and-skills/",
    "guides/agy-commands/",
  ],
  "docs/api/": ["guides/antigravity-cli-mcp-servers/", "troubleshooting/", "security/"],
  "guides/statusline-configs/": [
    "guides/narrow-terminals-and-split-panes/",
    "configure/",
    "widgets/",
  ],
  "guides/nerd-font-symbols/": ["troubleshooting/", "themes/", "docs/configuration/"],
  "guides/moving-from-gemini-cli/": ["install/", "guides/statusline-configs/", "themes/"],
  "guides/workshop/": ["install/", "guides/antigravity-quota/", "configure/"],
  "widgets/": ["settings/", "docs/configuration/", "configure/"],
  "settings/": ["configure/", "docs/configuration/", "widgets/"],
  "quota-calculator/": ["guides/antigravity-quota/", "install/", "widgets/"],
};

// Every text page: the docs sidebar, and where to go next.
// A translated page passes its own next steps and no sidebar: the sidebar's
// links are English pages.
function docPage(options) {
  return buildDocPage({
    ...options,
    sidebar: options.sidebar === false ? [] : SIDEBAR,
    next: options.next || (NEXT_STEPS[options.path] || []).map((p) => [`/${p}`, ...LINKS[p]]),
  });
}

// Every repo file that has a page, so links between them stay on the site.
const SITE_PATH_OF = Object.fromEntries([
  ["README.md", ""],
  ...[...MARKDOWN_PAGES, ...GUIDES, ...LOCAL_GUIDES].map((page) => [page.source, page.path]),
]);

const CRUMB_HOME = { name: "agy-powerline", path: "" };
const CRUMB_DOCS = { name: "Docs", path: "docs/" };
const CRUMB_GUIDES = { name: "Guides", path: "guides/" };

// What a page's share card shows: its title without the site name, and a
// label for the kind of page.
const cardTitle = (title) => title.replace(/ - agy-powerline$/, "");

function collectionStructuredData({ name, description, path: pagePath, items }) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description,
    url: absoluteUrl(pagePath),
    inLanguage: "en",
    isPartOf: { "@id": `${SITE_URL}#website` },
    about: { "@id": `${SITE_URL}#app` },
    ...(items
      ? {
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: items.length,
            itemListElement: items.map((item, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: item.name,
              url: item.url,
            })),
          },
        }
      : {}),
  };
}

module.exports = {
  MARKDOWN_PAGES,
  GUIDES,
  LOCAL_GUIDES,
  LOCAL_TEXT,
  localGuideNext,
  guideAlternates,
  LINKS,
  SIDEBAR,
  NEXT_STEPS,
  SITE_PATH_OF,
  CRUMB_HOME,
  CRUMB_DOCS,
  CRUMB_GUIDES,
  docPage,
  cardTitle,
  collectionStructuredData,
};
