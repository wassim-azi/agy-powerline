# トラブルシューティング

- [まず `doctor` を実行する](#まず-doctor-を実行する)
- [よくある問題](#よくある問題)
- [バグを報告する](#バグを報告する)
- [ペイロードを記録する](#ペイロードを記録する)

## まず `doctor` を実行する

```bash
npx agy-powerline doctor
```

何も変更せずにインストール状態を確認します。プラットフォーム（WSL マーカー付き）、Node バイナリ、インストール先フォルダー、設定ファイルのパス、settings ファイルのパス、設定済みの `statusLine.command`、ランチャーが起動する Node（`launcher node`）、`$TERM` / `$COLORTERM` と色深度を表示し、グリフテスト（`  󰊤 ⚡ 💻 🌿 ⏳ 💾`）を実行します。

続いて次を報告します。ターミナルで `AGY_POWERLINE_DISABLE` が設定されていること（注記として表示。実際の確認は、この変数を外して実行します）、WSL 上の Windows 版 Node、Node を見つけられないランチャー、保存済みの Node が消えていること（代わりに `PATH` から Node を使う場合は警告）、古いインストール済みスクリプト（修正：`npx agy-powerline init --yes`）、`statusline.js` の欠落、現在のインストールと一致しないコマンド、`statusLine.command` の欠落、`statusLine.enabled` が `false` になっていること、（Windows では）起動コマンドが動かなくなる文字がインストール先フォルダー名に含まれていること。チェック失敗とは見なさない警告として、バーが使えず無視する設定（未知のウィジェットと設定、`used` / `remaining` 以外の `budgetMode`、0–100 外の `showAbove` / `showBelow`、未知の `bucket`）、不正な `overage` 値、不正な `pricing` 項目も一覧表示します。最後に、サンプル JSON を渡して設定済みのコマンドを実行し、出力の 1 行目と所要時間を表示します。

## よくある問題

- **`'agy' is not recognized as an internal or external command`（Windows）または `agy: command not found`：** Google Antigravity CLI（`agy`）がまだインストールされていないか、そのフォルダーがシェルの `PATH` に入っていません。`agy` をインストールしたら新しいターミナルを開き、Windows では `where.exe agy`（macOS、Linux、WSL では `which agy`）を確認してください。**`npx` / `node`** が見つからない場合や、Node のアップグレード後にバー自体が止まった場合は、下の Node の項目を見て `npx agy-powerline doctor` を実行してください。
- **文字化け（四角や疑問符）：** ターミナルのフォントに Nerd Font グリフがありません。[Nerd Font](https://www.nerdfonts.com/) をインストールするか、エディター（`npx agy-powerline`）の Settings タブ（`i`）で **ASCII mode** をオンにしてください。[ターミナル](../../configuration.md#terminals-ascii-mode-colors-narrow-windows)（英語）を参照してください。
- **Node をアップグレードまたは削除した後にバーが消えた**（nvm、fnm、Volta、Homebrew、再インストールなど）：ランチャーは `init` を実行した Node（Homebrew では `brew upgrade` に追従する `opt` または `bin` リンク）を起動し、それが消えた場合は `PATH` で最初に見つかる `node` を起動します。バーが空のままになるのは、agy の `PATH` に Node がまったくない場合か、ランチャー導入前のインストールでまだ Node を直接起動している場合だけです（`doctor` がそう表示します）。`npx agy-powerline` を一度実行して現在の Node を保存し、`agy` を再起動してください。`doctor` の `launcher node` にランチャーが使う Node が表示されます。[セットアップで行われること](../../install.md#what-init-does)（英語）を参照してください。
- **agy の問題かバーの問題か切り分ける：** `AGY_POWERLINE_DISABLE=1 agy`（PowerShell：`$env:AGY_POWERLINE_DISABLE = "1"; agy`）で agy を起動してください。バーをオフにしても不具合が残るなら、原因は agy 側です。[1 セッションだけバーを隠す](../../configuration.md#hide-the-bar-for-one-session)（英語）を参照してください。
- **更新後にバーが変わらない：** `npx agy-powerline init --yes` を実行してから `agy` を再起動してください。[アップグレード](../../install.md#upgrading)（英語）を参照してください。
- **`[agy-powerline: invalid statusline.config.json, showing defaults]`：** 設定ファイルに JSON のエラー（よくあるのは末尾のカンマ）があります。ファイルを修正または削除するまでバーは既定値を使い、`doctor` が正確なエラーを表示します。対話型エディター（`npx agy-powerline`）、`import`、`theme`/`gradient`/`layout`/`preset`/`caps` コマンドは直るまで保存を拒否し、`export` も代わりに既定値を書き出さないため、ウィジェットが上書きされることはありません。
- **`init` が `settings.json` の編集を拒否する：** ファイルが純粋な JSON ではありません（コメント、末尾のカンマなど）。修正するか、手動で `statusLine` を追加してください。[手動でセットアップする](../../install.md#setting-it-up-by-hand)（英語）を参照してください。
- **Windows でバーが起動しない：** インストール先フォルダーのパスに `&`、`(`、`^`、`,`、`;`、`=` が含まれている可能性があります。[セットアップで行われること](../../install.md#what-init-does)（英語）を参照してください。
- **`agy` 内に `⚠ Statusline disabled after 30 consecutive failures.` と表示される：** Antigravity はステータスラインの更新を最大でも 300 ms に 1 回に抑え、5 秒を超える実行を停止し、30 回連続で失敗するとそのセッションの間カスタムバーを無効にします。`npx agy-powerline doctor` で失敗の原因を確認し、壊れた Node パスや遅い `exec` コマンドがあれば直してから、`agy` 内で `/statusline enable` を実行してください。
- **トークンやコストのウィジェットが表示されない、または `npx agy-powerline usage` が Node.js 22.13+ が必要と表示する：** これらは Node 組み込みの `node:sqlite` で agy の会話データベースを読むため、Node.js 22.13 以降が必要です。古い Node では非表示になり、`doctor` がその旨を表示します。インストール直後も、少なすぎる合計を出さないように全会話を一度読み終えるまで非表示です。agy が書き込み中の会話は 1 回だけスキップされることがありますが、`npx agy-powerline usage --refresh` ですべて読み直せます。[Antigravity のトークン使用量とコストを確認する](antigravity-usage-and-cost.ja.md)を参照してください。
- **デモでは表示されるのに実際のバーに出ないウィジェットがある：** `render --demo` はサンプルデータを使います。`sandbox`、`artifacts`、`tasks` のようなウィジェットは、実際のセッションでサンドボックスやアーティファクト、バックグラウンド処理が存在するまで非表示です。
- **`3P 5h`（`thirdPartyFiveHour`）がプレビューやデモには出るのに `agy` では出ない：** Antigravity はそのバケットが使われていないとき（よくあるのは `3p-weekly` が `0%` のとき）に `quota["3p-5h"].disabled: true` を送ります。これは `AGY_POWERLINE_DEBUG=1` で確認できます。`thirdPartyFiveHour` の **Show disabled**（`"showDisabled": true`）をオンにして生のペイロード値を表示するか、Settings（`i`）で **Zero 5h when 7d is 0%**（`"zeroFiveHourWhenWeeklyEmpty": true`）をオンにして、対応する 7 日間クォータが `0%` のとき `0.0% rem` を表示できます。

## バグを報告する

agy-powerline は小さな**問題ログ** `~/.agy-powerline/agy-powerline.log` をローカルに保存し、バグ報告で実際に何が起きたか分かるようにしています。どこにも送信されず、自分で添付しない限りファイルはコンピューターの外に出ません。

```bash
npx agy-powerline report              # レポートを表示
npx agy-powerline report -o report.md # 添付用にファイルへ書き出す
```

まず内容を確認してください。プレーンテキストで、含まれる項目は下にすべて列挙しています。その後、[GitHub の issue](https://github.com/wassim-azi/agy-powerline/issues) に貼り付けるか、ファイルを添付してください。

**レポートに含まれるもの**

- agy-powerline が遭遇した**問題**：クラッシュ、壊れた設定、読めないペイロード、1 秒以内に届かなかったペイロード、遅い更新（750 ms 超、オンになっていたウィジェット ID 付き）、`exec` のタイムアウト、`git` のタイムアウト。各項目は回数、エラー型、関係する agy-powerline 自身のコード行、agy-powerline・Node・Antigravity のバージョン番号とともに 1 回ずつ記録されます。
- **システム情報**：OS とバージョン、CPU モデルとスレッド数、メモリの合計と使用量、インストール先ドライブの空き容量、ロードアベレージ、ターミナル種別と色対応、シェル名、Node が完全なロケールデータを持つかどうか。
- **設定状態**：インストール済みスクリプトと CLI が一致するか、Antigravity がこのインストールを指しているか、設定が有効か、レイアウト、テーマ、パワーラインのスタイル、オン/オフ設定、ウィジェット ID の一覧。

**絶対に含まれないもの**：氏名、ユーザー名、ホスト名、ファイルやフォルダーのパス、メールアドレス、セッション ID や会話 ID、Antigravity からのモデルテキストやトークン数、ブランチ名、作業ディレクトリ、リモート URL、`exec` コマンドやその出力、カスタムテキストやラベル、IP やネットワーク情報、タイムゾーンやロケール。エラーメッセージは書き込む前にパス・メール・URL・IP アドレス・トークンに見える部分が取り除かれ、JSON エラーは行と列だけを残します。

ログは最大 200 件（256 KB）を保持し、同じ問題の繰り返しは最大でも 1 分に 1 回しか数えません。`npx agy-powerline report --clear` で空にでき、`uninstall --delete` で削除されます。

**オフにする方法**：`statusline.config.json` に `"log": false` を設定するか、環境変数 `AGY_POWERLINE_LOG=0` を設定します（設定ファイル自体が壊れている場合にも効きます）。

`npx agy-powerline doctor --markdown` は短い診断テーブルを表示します。ホームフォルダーは `~` として表示されます。

## ペイロードを記録する

Antigravity がステータスラインに送る JSON を記録するには、`AGY_POWERLINE_DEBUG=1` を設定します。

```bash
# Windows PowerShell:
$env:AGY_POWERLINE_DEBUG="1"

# macOS / Linux:
export AGY_POWERLINE_DEBUG=1
```

次に Antigravity がバーを更新すると、ペイロードが `~/.agy-powerline/last-payload.json` に保存され、更新のたびに上書きされます（終わったら環境変数を解除してください）。`render --dump-payload <file>` や `AGY_POWERLINE_DUMP_PAYLOAD=<file>` で別の場所に保存できます。相対パスを指定した `AGY_POWERLINE_DUMP_PAYLOAD` は、プロジェクトではなくインストール先フォルダーに保存されます。

このファイルは issue に添付しても安全です。バーが使うフィールド（モデル、クォータ、トークン、コンテキスト、エージェントの状態、カウンター、バージョン）だけを保持し、メールやセッション ID・会話 ID は書き込まれません。パスは `/home/user/project` のようなプレースホルダーに、ブランチ名と会話タイトルは幅を保つプレースホルダーに置き換えられ、Antigravity が将来追加するフィールドも agy-powerline が使うようになるまで除外されます。ローカルで再生するには：

```bash
cat ~/.agy-powerline/last-payload.json | npx agy-powerline render
```
