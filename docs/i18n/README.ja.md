<div align="center">

# agy-powerline

[English](../../README.md) | [简体中文](README.zh-CN.md) | **日本語** | [Français](README.fr.md) | [Español](README.es.md) | [한국어](README.ko.md) | [Deutsch](README.de.md)

[![Version](https://img.shields.io/npm/v/agy-powerline.svg)](https://www.npmjs.com/package/agy-powerline)
[![Downloads](https://img.shields.io/npm/d18m/agy-powerline.svg?cacheSeconds=86400)](https://www.npmjs.com/package/agy-powerline)
[![CI](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml/badge.svg)](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#プライバシーとセキュリティ)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> この文書は英語版 [README](../../README.md) の翻訳で、最新の内容に追いついていない場合があります。内容が異なる場合は英語版が優先されます。詳しいドキュメント（[`docs/`](../)）は英語版のみです。

**Google Antigravity の CLI（`agy`）向けの、高速でカスタマイズ可能なステータスライン。**

<p align="center">
  <img src="../../assets/screenshots/hero-dark.png" alt="agy のプロンプトの下に表示された、dark-neon テーマの 3 行の Classic バー：モデル、コンテキストとキャッシュヒット率、git ブランチ。ペースマーカー付きの Gemini 5h／7d クォータ、コスト、セッション時間、RAM、バージョン。使い切った Anthropic 5h／7d クォータは、メーターが満杯で末尾が赤" width="900">
</p>

<details>
<summary>ライトテーマ (light-sky)</summary>

<p align="center">
  <img src="../../assets/screenshots/hero-light.png" alt="明るいウィンドウに light-sky テーマで表示した同じバー" width="900">
</p>

</details>

使用中のモデル、ペースマーカーと枯渇予測付きの Google Gemini（Helium、Hydrogen、Neon、Carbon）および Anthropic（Claude、Sonnet）のクォータ、コンテキストウィンドウ、トークンとコスト、エージェントの状態、git ブランチなどがひと目でわかります。ウィジェット、テーマ、レイアウト、バー全体の設定は対話式のエディターで選べます。インストールはコマンドひとつ、依存パッケージはありません。

</div>

## なぜ agy-powerline？

| 機能                           | できること                                                                                                                                                                                                                                        | 詳しく見る                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| ペース表示と予測               | ペースマーカーで 5h または 7d のクォータがリセットまでもつかがわかり、`forecast` で今のペースではいつ尽きるかも表示                                                                                                                               | [クォータガイド](../guides/antigravity-quota.md) · [計算機](https://agy-powerline.com/quota-calculator/)       |
| マルチプロバイダーのクォータ   | Google Gemini（Helium、Hydrogen、Neon、Carbon）と Anthropic（Claude、Sonnet）の 5h・7d クォータを横並びで、残量または使用量として表示                                                                                                             | [ペイロードリファレンス](../payload.md#quota-buckets)                                                          |
| コンテキスト・トークン・コスト | コンテキストウィンドウの使用量（圧縮される上限に対する表示も可）、セッションのトークンとキャッシュヒット、今日・7 日間・30 日間のトークン、推定コストを予算アラート付きで表示                                                                     | [ウィジェット](../configuration.md#widgets) · [使用量とコスト](../guides/antigravity-usage-and-cost.md)        |
| エージェントの状況             | エージェントの動作（承認待ちのツールを含む）、サブエージェントとバックグラウンドタスク、キュー内のメッセージ、承認モード、サンドボックス                                                                                                          | [ペイロードリファレンス](../payload.md)                                                                        |
| リンク付きの git               | ブランチ、変更、ahead/behind、worktree、stash を、フォルダー・ブランチ・コミットのページへのクリックできるリンクと、fish 風に短縮したパスで表示                                                                                                   | [ウィジェットのオプション](../configuration.md#widget-options)                                                 |
| テーマ & レイアウト            | `pills`、`lines`、`classic` の各レイアウトで使える WCAG AA 準拠の 24 テーマ（ダーク、ライト、色覚多様性対応を含む）、グラデーション、9 種類のメータースタイル                                                                                     | [テーマギャラリー](https://agy-powerline.com/themes/)                                                          |
| エディター & 設定              | `npx agy-powerline` でマウス操作・元に戻す・サンプルシナリオ・端末幅プレビュー・読み取り専用の Usage ダッシュボードタブを備えた分割ペインのライブプレビューエディターが開き、バー全体の 19 の設定を変更できます。ブラウザーでも同じ設定が使えます | [設定](https://agy-powerline.com/settings/) · [Web コンフィギュレーター](https://agy-powerline.com/configure/) |
| セキュリティ & プライバシー    | ランタイム依存パッケージ 0、ネットワーク通信なし、テレメトリなし、`settings.json` の自動バックアップ                                                                                                                                              | [セキュリティ](../../SECURITY.md)                                                                              |
| クロスプラットフォーム         | 組み込みの診断機能（`doctor`）付きで Windows、macOS、Linux、WSL で動作                                                                                                                                                                            | [インストール](../install.md) · [トラブルシューティング](guides/troubleshooting.ja.md)                         |

## インストール

[Node.js](https://nodejs.org/) 20 以上と [Antigravity CLI](https://antigravity.google/docs/cli/overview) が必要です。Windows、macOS、Linux、WSL で動作します（[WSL についての注意](../install.md#wsl)）。

```bash
npx agy-powerline             # ステータスラインをインストールしてエディターを開く
agy                           # Antigravity を起動
```

ターミナルで `npx agy-powerline` を実行すると、スクリプトをインストール（または設定を保ったまま古いスクリプトを更新）し、`settings.json` をバックアップして設定したうえで、ライブプレビュー付きエディターを開きます。完了後に `agy` を一度再起動してください。スクリプトでの自動インストールには `npx agy-powerline init --yes` を使います。詳細：[インストールの仕組み](../install.md)。

<details>
<summary>スクリーンショット：実際の agy セッションでのバー（Windows Terminal）</summary>

<p align="center">
  <img src="../../assets/screenshots/windows.png" alt="Windows Terminal で agy の入力欄の下に表示された agy-powerline：上に短い会話、下に 3 行の Pills バー" width="850">
</p>

</details>

### agy の中からインストールする

agy-powerline は 6 つのスキルを備えた agy プラグインでもあります。追加してから `agy` セッション内でセットアップスキルを実行すると、`init` と `doctor` を自動で実行します：

```text
agy plugin install https://github.com/wassim-azi/agy-powerline
/agy-powerline-setup
```

完了後に `agy` を一度再起動してください。詳細：[プラグインでのインストール](../install.md#install-from-inside-agy-plugin)。

#### プラグインスキル

一度 `agy plugin install https://github.com/wassim-azi/agy-powerline` でプラグインを追加すれば、`agy` セッション内でスラッシュコマンド（例: `/agy-powerline-setup`）または通常の日本語で各スキルを呼び出せます：

| スキル                                                                           | 目的                                                                                                                             | 使いどころ                                                | 呼び出し例                                                                             |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [`agy-powerline-setup`](../../skills/agy-powerline-setup/SKILL.md)               | ステータスラインのインストール・更新と `settings.json` への登録                                                                  | 初回セットアップ、アップグレード、ASCII モードの有効化    | `/agy-powerline-setup`, 「agy-powerline をステータスラインに設定して」                 |
| [`agy-powerline-customize`](../../skills/agy-powerline-customize/SKILL.md)       | テーマ、プリセット、レイアウト、ピル端形状、グラデーションの切り替えや設定のエクスポート／インポート                             | 見た目の変更、ウィジェットの切り替え、設定の共有          | `/agy-powerline-customize`, 「ライトテーマに切り替えて」「compact プリセットを使って」 |
| [`agy-powerline-troubleshoot`](../../skills/agy-powerline-troubleshoot/SKILL.md) | バーが表示されない問題、設定エラー、Node/npm の不具合、Nerd Font 文字化け、OS/WSL 固有の問題を診断・修復                         | バーが消えた、四角が表示される、エラーが出る場合          | `/agy-powerline-troubleshoot`, 「ステータスラインが動かなくなった」「設定を直して」    |
| [`agy-powerline-usage`](../../skills/agy-powerline-usage/SKILL.md)               | 今日・7日・30日・90日のトークン使用量、キャッシュ率、モデル別内訳、推定 API コストを集計                                         | トークン履歴や推定 API コストのレポート（Node.js 22.13+） | `/agy-powerline-usage`, 「今日使ったトークン数は？」「一番コストが高いモデルは？」     |
| [`agy-powerline-quota`](../../skills/agy-powerline-quota/SKILL.md)               | Gemini およびサードパーティの 5 時間・週間クォータ、リセット時刻、ペースマーカー、使い切り予測、クォータウィジェットを確認・設定 | ライブ残量、使い切り予測、クォータウィジェットの設定      | `/agy-powerline-quota`, 「クォータはあとどのくらい残ってる？」「リセットまでもつ？」   |
| [`agy-powerline-diagnostics`](../../skills/agy-powerline-diagnostics/SKILL.md)   | Node、ファイル、設定、`settings.json`、ランチャー起動を構造化して読み取り専用でチェック                                          | インストール全体の健全性確認や診断レポート作成            | `/agy-powerline-diagnostics`, 「ヘルスチェックを実行して」「診断レポートを作って」     |

または、次の文を `agy` のセッションに貼り付けてください。

```text
Install the agy-powerline statusline. First run `npx agy-powerline render --demo`, show me its first line, and ask whether I see rounded shapes and icons or boxes, `?` or blanks. If I see boxes, add `--ascii` to the next command. Then run `npx agy-powerline init --yes` and tell me to restart agy.
```

`--yes` は agy が答えられない確認をスキップし、`settings.json` をバックアップしたうえで既存の `statusLine` を置き換えます。

Nerd Font のないターミナルでは、インストール時に `npx agy-powerline init --yes --ascii` で ASCII モードをオンにするか、あとから `npx agy-powerline` で `i` から `Settings` を開いてオンにしてください。

<p align="center">
  <img src="../../assets/demo.gif" alt="agy-powerline の対話式エディター：cost と入力してセッションのコストを追加し、プリセットや / でのテーマ検索、Pills・Lines・Classic レイアウトのライブプレビュー、Settings のメータースタイル、7 日から 90 日まで切り替える Usage タブの使用量ダッシュボードを表示" width="850">
</p>

## カスタマイズ

`npx agy-powerline` を実行すると、バーのライブプレビュー付きのエディターが開きます。`←` `→` で Widgets、Presets、Themes、Layout、Powerline、Settings、Usage を切り替え、`↑` `↓` で移動、Enter で選択、`q` で保存して終了します。各画面のキーは画面下部に表示されます。キーの一覧は [Configuration](../configuration.md#configurator-keys) にあります。

ブラウザーの方がよければ、[ブラウザーでバーを作成](https://agy-powerline.com/configure/)してライブプレビューで確認し、ダウンロードまたはインポートできます。`npx agy-powerline export --link` でバーを共有できます。

変更は、実行中の `agy` の次回の更新時に反映されます。

### 使用量ダッシュボード

`npx agy-powerline usage`（またはエディターの Usage タブ、`u`）は、ローカルの agy の会話からトークン使用量と推定コストを表示します。今日・7 日間・30 日間、モデル別、7・14・30・90 日間の内訳、155 日間のアクティビティヒートマップ、使用量ウィジェットに設定した予算を確認できます。コマンドでは、インストール済みの agy から取得した現在の 5h／7d クォータも表示します（`agy usage --json`、`--no-quota` で省略）。agy-powerline 自体は通信を行いません。

<p align="center">
  <img src="../../assets/screenshots/usage.png" alt="agy-powerline の使用量ダッシュボード：トークン、推定コスト、キャッシュヒット率を示す Today・Last 7d・Last 30d のカード、Gemini とサードパーティモデルの現在の 5h／7d クォータと今サイクルのコストを示す Quotas カード、Models カードと 90 日間の内訳、予算とペースを示す Highlights カードと GitHub 風のアクティビティヒートマップ" width="850">
</p>

### プリセット

プリセットから始めて、好みに合わせて調整します：

| プリセット | 表示内容                                                                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `default`  | モデル、コンテキスト、git；2 行目に 5h と 7d のクォータとリセットまでの時間                                                                          |
| `compact`  | 1 行：短いモデル名、最も残りの少ないクォータ、コンテキスト %、git                                                                                    |
| `minimal`  | 1 行：短いモデル名と git；コンテキスト % とクォータはしきい値を超えたときだけ表示                                                                    |
| `agent`    | エージェントの状態、サブエージェント、タイトル、モード、サンドボックス；モデル、コンテキスト %、アーティファクト（成果物）、最も残りの少ないクォータ |
| `git`      | プロジェクト、ブランチ、worktree、stash；ファイル数、変更行数、コミット                                                                              |
| `tokens`   | コンテキストのトークン、セッションの入出力トークン、キャッシュヒット；今日と 7 日間のトークン                                                        |
| `quotas`   | プランとモデル；5h と 7d のクォータを横並びに、その下にサードパーティ                                                                                |
| `full`     | すべて：セッション、プロジェクト、git；コンテキスト、トークン、キャッシュ；両方のクォータ                                                            |

[すぐに使える設定](../guides/statusline-configs.md)から始めることもできます。よくある使い方に合わせた 8 種類の完成したバーで、それぞれにコンフィギュレーターで開くリンクと 1 行のインポートコマンドがあります。

### テーマ

| ターミナルの背景 | テーマ                                                                                                                                                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ダーク           | `dark-aurora`（デフォルト）、`dark-ocean`、`dark-ember`、`dark-forest`、`dark-neon`、`dark-mono`、`dark-dracula`、`dark-onyx`、`dark-tokyo-night`、`dark-catppuccin-macchiato`、`dark-catppuccin-frappe`、`dark-catppuccin-mocha`、`dark-nord`、`dark-rose-pine`、`dark-gruvbox`、`dark-everforest` |
| ライト           | `light-paper`、`light-sky`、`light-sunset`、`light-cream`、`light-gruvbox`、`light-tokyo-night`                                                                                                                                                                                                     |
| 色覚多様性に配慮 | `colorblind-dark`、`colorblind-light`                                                                                                                                                                                                                                                               |
| 独自の配色       | `custom`（[方法](../configuration.md#custom-theme)）                                                                                                                                                                                                                                                |

すべてのテーマは[テーマギャラリー](https://agy-powerline.com/themes/)または `npx agy-powerline theme --gallery` でプレビューできます。各行にグラデーションをかけるには `npx agy-powerline gradient <name>` を使います（`aurora`、`sunset`、`ocean`、`forest`、`neon`、`candy`、`rainbow`、`mono`、または独自の配色を指定可能：[方法](../configuration.md#gradients)）。

### レイアウト

**Pills**（デフォルト）：powerline 風のカプセル。形は丸型、山型、斜め、フラットから選べ、行の間に空行を入れることもできます。

<p align="center">
  <img src="../../assets/screenshots/pills-dark.png" alt="dark-aurora テーマの agy-powerline Pills レイアウト：モデル、コンテキストとキャッシュヒット率、git ブランチ；ペースマーカーとリセットまでの時間付きの Gemini 5h クォータ、今日のコスト、セッション時間、Anthropic（Claude/Sonnet）の 5h クォータ；Gemini 7d クォータとリセット、RAM、バージョン、Anthropic（Claude/Sonnet）の 7d クォータ" width="850">
</p>

<details>
<summary>明るいターミナルの場合</summary>

<p align="center">
  <img src="../../assets/screenshots/pills-light.png" alt="明るいターミナルでの light-paper テーマの agy-powerline Pills レイアウト" width="850">
</p>

</details>

**Lines**：同じ情報を色付きのプレーンテキストで表示します。

<p align="center">
  <img src="../../assets/screenshots/lines-dark.png" alt="暗いターミナルでの dark-aurora テーマの agy-powerline Lines レイアウト" width="850">
</p>

<details>
<summary>明るいターミナルの場合</summary>

<p align="center">
  <img src="../../assets/screenshots/lines-light.png" alt="明るいターミナルでの light-paper テーマの agy-powerline Lines レイアウト" width="850">
</p>

</details>

**Classic**：`|` で区切ったプレーンな色付きテキストと、ブロックメーター（例：`███░│░░░░░`）。

<p align="center">
  <img src="../../assets/screenshots/classic-dark.png" alt="暗いターミナルでの dark-aurora テーマの agy-powerline Classic レイアウト、ramp スタイルのメーター付き" width="850">
</p>

<details>
<summary>明るいターミナルの場合</summary>

<p align="center">
  <img src="../../assets/screenshots/classic-light.png" alt="明るいターミナルでの light-paper テーマの agy-powerline Classic レイアウト" width="850">
</p>

</details>

### バーの言語

バー自体の言葉（`リセット`、`残`、`コンテキスト` などのラベル）は日本語で表示できます：

```sh
npx agy-powerline init --language ja
```

または `statusline.config.json` に `"language": "ja"` と書きます（対話式エディターで `i` から `Settings` を開く）。モデル名、ブランチなど agy から届く内容はそのまま表示され、`2h 47m` の単位は幅を抑えるため英字のままです。コマンドと対話式エディターは英語のままです。詳しくは[設定のドキュメント](../configuration.md#language)をご覧ください。

## ウィジェット

| ウィジェット                                                     | 表示内容                                                                                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `model`                                                          | 使用中のモデル                                                                                                                       |
| `clock`                                                          | 現在の現地時刻（12/24 時間表記は `clock` で設定）                                                                                    |
| `fiveHourBar`、`weeklyBar`                                       | 5h / 7d クォータの残りをメーターで表示（[ペースマーカー](../configuration.md#quota-pace-marker)付き）                                |
| `fiveHourPct`、`weeklyPct`                                       | 5h / 7d クォータの残りをパーセントで表示                                                                                             |
| `fiveHourReset`、`weeklyReset`                                   | クォータがリセットされるまでの時間、またはリセット時刻                                                                               |
| `quota`                                                          | 最も早く尽きそうなクォータとそのリセット                                                                                             |
| `thirdPartyFiveHour`、`thirdPartyWeekly`                         | サードパーティモデルのクォータ                                                                                                       |
| `context`、`contextPct`、`contextTokens`                         | 使用中のコンテキストウィンドウ：メーター、パーセント、またはトークン数                                                               |
| `git`                                                            | ブランチ、未コミットの変更、ahead/behind                                                                                             |
| `gitChanges`、`gitFiles`、`gitSha`、`gitStash`、`gitWorktree`    | 追加・削除された行数、ステージ済/変更/未追跡/競合ファイル数、コミット ID、stash 数、リンクされた worktree                            |
| `project`、`cwd`                                                 | プロジェクトのフォルダー、現在のフォルダー                                                                                           |
| `agent`、`agentState`、`plan`、`sandbox`、`artifacts`、`version` | アクティブなエージェント、エージェントの状態（確認フラグ付き）、プラン、サンドボックス、アーティファクト（成果物）、CLI のバージョン |
| `tasks`、`queue`                                                 | 実行中のサブエージェント、バックグラウンドタスク、待機中のユーザーメッセージ                                                         |
| `mode`                                                           | 承認モード（例：accept-edits）と Vim モード                                                                                          |
| `title`                                                          | 会話のタイトル                                                                                                                       |
| `sessionId`                                                      | 現在のセッション ID（既定では先頭 8 文字、`"full": true` で完全な ID を表示）                                                        |
| `sessionTime`                                                    | アクティブな会話が始まってからの経過時間                                                                                             |
| `totalTokens`、`cost`、`cacheHit`、`cacheRead`、`cacheCreate`    | セッションのトークン数、推定コスト（USD）、プロンプトキャッシュの使用状況                                                            |
| `tokensToday`、`tokensWeek`、`tokensCycle`、`tokensMonth`        | 今日、過去 7 日間、現在のクォータサイクル、過去 30 日間のトークン使用量（すべての会話、Node 22.13 以降）                             |
| `costToday`、`costWeek`、`costCycle`、`costMonth`                | 今日、過去 7 日間、現在のクォータサイクル、過去 30 日間の推定 USD コスト（ローカル料金、Node 22.13 以降）                            |
| `ram`                                                            | マシンのメモリ使用量                                                                                                                 |
| `os`                                                             | agy が動作しているシステム：Windows、macOS、Linux、または WSL                                                                        |
| `host`                                                           | OS の現在のユーザーと短いホスト名（`alex@devbox`）                                                                                   |
| `customText`、`env`、`exec`                                      | 任意のテキスト、環境変数、または [シェルコマンド](../configuration.md#shell-command-widget-exec)の出力                               |

表示する内容のないウィジェットは自動的に隠れます。ウィジェットごとに色や名前・アイコンを変えたり、ラベルを外したり、独自の警告しきい値を設定したりできます。詳しくは [Configuration](../configuration.md) を参照してください。

## コマンド

| コマンド                                           | 内容                                                                                                      |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `npx agy-powerline`                                | インストール（必要時）、スクリプト更新、エディター起動                                                    |
| `npx agy-powerline init [--yes]`                   | ステータスラインをインストールまたは更新（`--preset`、`--yes` などに対応）                                |
| `npx agy-powerline preset <name>`                  | プリセットを適用（一覧は `--list`）                                                                       |
| `npx agy-powerline theme <name>`                   | テーマを切り替え（`--list`、`--gallery`）                                                                 |
| `npx agy-powerline gradient <name>`                | 各行にグラデーションを適用（`--list`、`off`）                                                             |
| `npx agy-powerline layout <pills\|lines\|classic>` | レイアウトを切り替え                                                                                      |
| `npx agy-powerline caps <style>`                   | カプセルの形を切り替え：`round`、`angled`、`slanted`、`flat`                                              |
| `npx agy-powerline export [file\|--link]`          | 設定をファイルに保存、または共有リンクを生成（`--link`）                                                  |
| `npx agy-powerline import <file\|link>`            | ファイルまたは共有リンクから変更内容を表示したうえで設定を読み込む（`--merge`）                           |
| `npx agy-powerline usage [7d\|14d\|30d\|90d]`      | ローカルのトークン・推定コストダッシュボード（今日・7日・30日、モデル別、内訳、ヒートマップ、予算）を表示 |
| `npx agy-powerline doctor`                         | インストールを確認し、問題を説明                                                                          |
| `npx agy-powerline report`                         | プライバシーに配慮したバグレポートを作成                                                                  |
| `npx agy-powerline uninstall [--delete]`           | agy から削除（`--delete` でファイルも削除）                                                               |
| `npx agy-powerline render --demo`                  | サンプルデータでバーを表示                                                                                |

各コマンドのオプションは `--help` で確認できます。Node.js からのプログラマティック連携と JSON スキーマ（`require("agy-powerline")`）については、[Programmatic API](../api.md) を参照してください。

## MCP サーバー

Model Context Protocol（MCP）経由でステータスラインの設定、ウィジェット・テーマのカタログ、ローカルの使用履歴、プロセスを起動しない診断結果に読み取り専用でアクセスするには、オプトインの stdio サーバーパッケージ [`agy-powerline-mcp`](../../mcp/README.md) を利用できます。agy への追加手順は [How to add an MCP server to Antigravity CLI](../guides/antigravity-cli-mcp-servers.md) で解説しています。公式 MCP Registry には `io.github.wassim-azi/agy-powerline-mcp` として、[Glama](https://glama.ai/mcp/servers/wassim-azi/agy-powerline) にも掲載されています。

## 更新

```bash
npx agy-powerline init --yes   # 新しいバージョンのスクリプトをインストール
npx agy-powerline doctor       # すべてが最新か確認
```

設定はそのまま残ります。更新後に `agy` を再起動してください。

## トラブルシューティング

まず `npx agy-powerline doctor` を実行してください。インストールを確認し、見つかった問題の直し方を教えてくれます。よくある問題とバグの報告方法：[トラブルシューティング](guides/troubleshooting.ja.md)。

## プライバシーとセキュリティ

- **ネットワーク通信なし、テレメトリなし。** 表示する情報はすべて、agy がバーに渡すデータ、`.git`、OS から取得します。外部へのリンクは対話式エディターの `g` だけで、ブラウザーで GitHub のページを開きます。変更のたびに CI のテストで、ステータスラインがネットワークモジュールを読み込まず、ネットワーク関数を使わず、git を `protocol.allow=never` 付きでしか実行しないことを確認しています。
- **設定は安全です。** `init` と `uninstall` は `settings.json` をバックアップし、解析できないファイルは編集しません。
- **追加しない限り何も実行されません。** ahead/behind の数や、追加した git ウィジェットのファイル数・行数を数えるための短い `git` の呼び出しを除き、バーが実行するコマンドは自分で設定した `exec` ウィジェットだけです。
- **ランタイム依存パッケージはゼロ**で、CI から [npm provenance](https://docs.npmjs.com/generating-provenance-statements) 付きで公開されています。

詳細：[SECURITY.md](../../SECURITY.md)。

## コントリビュート

コントリビュートを歓迎します。まず [CONTRIBUTING.md](../../.github/CONTRIBUTING.md)（セットアップ、アーキテクチャ、ウィジェットやテーマの追加）と [Code of Conduct](../../.github/CODE_OF_CONDUCT.md) をお読みください。プルリクエストは `main` に向けて作成してください。バグは [GitHub issues](https://github.com/wassim-azi/agy-powerline/issues) で報告し、アイデアやフィードバックは [Discussions](https://github.com/wassim-azi/agy-powerline/discussions) で共有してください。

コントリビューターの皆さんに感謝します：

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yatharth2soni"><img src="https://avatars.githubusercontent.com/u/238868599?v=4&s=128" width="64" height="64" alt="Yatharth Soni"/><br /><sub><b>Yatharth&nbsp;Soni</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dannyward630"><img src="https://avatars.githubusercontent.com/u/71604164?v=4&s=128" width="64" height="64" alt="Danny Ward"/><br /><sub><b>Danny&nbsp;Ward</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yoreva-01"><img src="https://avatars.githubusercontent.com/u/195282707?v=4&s=128" width="64" height="64" alt="Yusuf Orçan"/><br /><sub><b>Yusuf&nbsp;Orçan</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yuefdev"><img src="https://avatars.githubusercontent.com/u/120668197?v=4&s=128" width="64" height="64" alt="Yusuf Efe"/><br /><sub><b>Yusuf&nbsp;Efe</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/hiyouwhatsapp"><img src="https://avatars.githubusercontent.com/u/89997383?v=4&s=128" width="64" height="64" alt="hiyouwhatsapp"/><br /><sub><b>hiyouwhatsapp</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dharamdan01"><img src="https://avatars.githubusercontent.com/u/188893946?v=4&s=128" width="64" height="64" alt="dharamdan01"/><br /><sub><b>dharamdan01</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Ashuge11"><img src="https://avatars.githubusercontent.com/u/210247942?v=4&s=128" width="64" height="64" alt="Ashvini Sundge"/><br /><sub><b>Ashvini&nbsp;Sundge</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://www.unkletayo.dev/"><img src="https://avatars.githubusercontent.com/u/48031746?v=4&s=128" width="64" height="64" alt="Adetayo Akinsanya"/><br /><sub><b>Adetayo&nbsp;Akinsanya</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/rahul05ranjan"><img src="https://avatars.githubusercontent.com/u/11793455?v=4&s=128" width="64" height="64" alt="Rahul"/><br /><sub><b>Rahul</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Logic769"><img src="https://avatars.githubusercontent.com/u/78853392?v=4&s=128" width="64" height="64" alt="Logic769"/><br /><sub><b>Logic769</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Cat441"><img src="https://avatars.githubusercontent.com/u/173510439?v=4&s=128" width="64" height="64" alt="Cat441"/><br /><sub><b>Cat441</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Echokovo"><img src="https://avatars.githubusercontent.com/u/147175121?v=4&s=128" width="64" height="64" alt="Echokovo"/><br /><sub><b>Echokovo</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/panda361"><img src="https://avatars.githubusercontent.com/u/35888512?v=4&s=128" width="64" height="64" alt="panda361"/><br /><sub><b>panda361</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/ezherulutas"><img src="https://avatars.githubusercontent.com/u/113838177?v=4&s=128" width="64" height="64" alt="ezherulutas"/><br /><sub><b>ezherulutas</b></sub></a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

agy-powerline が役に立ったら、⭐ を付けていただけると他の agy ユーザーにも見つけてもらいやすくなります。

## コミュニティ

- [LINUX DO](https://linux.do) — オープンソース・開発者コミュニティ

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=wassim-azi/agy-powerline&type=Date)](https://star-history.com/#wassim-azi/agy-powerline&Date)

## ライセンス

[MIT](../../LICENSE) © Wassim AZI
