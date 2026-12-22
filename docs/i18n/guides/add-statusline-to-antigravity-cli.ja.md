# Antigravity CLI にステータスラインを追加する方法

Antigravity CLI（`agy`）は、指定したコマンドの出力をステータスバーとして描画できます。`~/.gemini/antigravity-cli/settings.json` の `statusLine` にコマンドを設定すると、更新のたびに agy がそれを実行し、セッションの JSON を標準入力へ渡し、出力された内容を表示します。いちばん手軽な方法は `npx agy-powerline` を実行し、agy を一度再起動することです。必要か迷っている場合は、[agy の組み込みステータスバーとカスタムステータスラインの比較](../../guides/antigravity-vs-native-statusline.md)（英語）を参照してください。

- [1 つのコマンドでセットアップする](#1-つのコマンドでセットアップする)
- [`statusLine` の設定](#statusline-の設定)
- [コマンドが受け取る内容](#コマンドが受け取る内容)
- [自分でステータスラインを書く](#自分でステータスラインを書く)
- [動作を確認する](#動作を確認する)
- [よくある質問](#よくある質問)

## 1 つのコマンドでセットアップする

Node.js 20 以降と agy が必要です。

```bash
npx agy-powerline
```

このコマンドはステータスラインのスクリプトを `~/.agy-powerline` にコピーし、agy の `settings.json` に `statusLine` の項目を追加して、プリセット・レイアウト・テーマを選べるライブプレビュー付きエディターを開きます。何かを置き換える前には必ず確認を求め、`settings.json` のバックアップを残します。新しい設定を読み込ませるため、agy を一度再起動してください。各手順の詳細は[セットアップで行われること](../../install.md#what-init-does)（英語）にあります。

agy の中から agy-powerline をプラグインとしてインストールし、セットアップスキルに `init` を実行させることもできます（[agy の中からインストールする](../../install.md#install-from-inside-agy-plugin)、英語）。

## `statusLine` の設定

`statusLine` には、`type` として `command` と実行する `command` を指定します（ほかに任意の `enabled`、`padding`、`stack_with_default` があります）。各プロパティは Google の [Status line customization](https://antigravity.google/docs/cli/statusline) に記載されています。Antigravity は `command` 先頭の `~` を展開しますが、シェルや Windows の `cmd /c` をまたぐならフルパスがいちばん確実です。

```json
{
  "statusLine": {
    "type": "command",
    "command": "'/home/you/.agy-powerline/statusline.sh'"
  }
}
```

- **macOS と Linux**：コマンドは `sh -c` で実行されるため、空白を含みうるパスは引用符で囲みます。`init` は Node を起動するランチャー `statusline.sh` を指定するため、インストール時に使った Node をアップグレードまたは削除しても `PATH` から別の Node を見つけられます。
- **Windows**：agy はコマンドを `cmd /c` で実行します。`.cmd` ファイルを指定し、パスを引用符で囲まないでください（`"command": "C:/Users/you/.agy-powerline/statusline.cmd"`）。
- **agy の中から**：`/statusline <command>` で設定、`/statusline`（または `on`/`enable`、`off`/`disable`）で切り替え、`/statusline delete`（または `/statusline reset`）で組み込みのバーに戻ります。

`init` では agy 自身のバーを残したまま下に描画したり（`--stack`）、上に空行を入れたり（`--padding <n>`）することもできます。OS ごとの正確なコマンドは[手動でセットアップする](../../install.md#setting-it-up-by-hand)（英語）を参照してください。

## コマンドが受け取る内容

更新のたびに、コマンドは標準入力から 1 つの JSON オブジェクトを受け取ります。モデル、コンテキストウィンドウ、クォータ、フォルダー、エージェントの状態、ターミナル幅などが含まれます。例：

```json
{
  "model": { "id": "Gemini 4 Hydrogen (High)", "display_name": "Gemini 4 Hydrogen (High)" },
  "context_window": { "context_window_size": 1048576, "used_percentage": 10.42 },
  "quota": {
    "gemini-5h": { "remaining_fraction": 0.979, "reset_in_seconds": 17042 }
  },
  "terminal_width": 198
}
```

これまでに確認されているすべてのフィールドと型、例は[ペイロードのリファレンス](../../payload.md)（英語）にあります。

## 自分でステータスラインを書く

標準入力を読んでテキストを出力するプログラムなら何でも使えます。Node.js による最小限の例：

```js
let input = "";
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  const data = JSON.parse(input || "{}");
  const left = data.quota?.["gemini-5h"]?.remaining_fraction;
  const quota = typeof left === "number" ? ` · 5h ${Math.round(left * 100)}% left` : "";
  console.log(`${data.model?.display_name ?? "agy"}${quota}`);
});
```

agy が更新のたびに実行するため、次の点に気を付けてください。

- **すべてのフィールドを任意として扱う。** 今起きていないことのフィールドは、空ではなく省略されることがよくあります。
- **素早く終了し、クラッシュしない。** 不正な入力ではスタックトレースを出さず、短い出力（または無出力）で終了します。
- **ペイロードのテキストをそのまま出力しない。** ブランチ名やタイトルにはターミナル制御文字が含まれることがあるため、先に取り除きます。
- **高速に保つ。** 更新のたびに別プログラムを起動すると agy が遅くなります。キャッシュできるものはキャッシュしてください。agy は 5 秒を超える実行を停止します。

自分で書きたくない場合は、テーマ、レイアウト、エディターを備えた agy-powerline がこれらをすべて処理します。

## 動作を確認する

```bash
npx agy-powerline doctor
```

`doctor` はインストール状態を確認し、サンプル JSON を渡して設定されたコマンドを実行し、出力と所要時間を表示します。agy なしでバーを確認したい場合は `npx agy-powerline render --demo` を実行します。バーが表示されない場合は[トラブルシューティング](troubleshooting.ja.md)を参照してください。

## よくある質問

### agy のステータスライン設定はどこにありますか？

`~/.gemini/antigravity-cli/settings.json`（Windows では `%USERPROFILE%\.gemini\antigravity-cli\settings.json`）の `statusLine` にあります。`npx agy-powerline` がバックアップを残したうえで設定します。

### agy はどのくらいの頻度でステータスラインコマンドを実行しますか？

[Google のドキュメント](https://antigravity.google/docs/cli/statusline)によると、エージェントの状態が変わるたびに、最大でも 300 ms に 1 回実行されます。毎回、セッションの JSON が標準入力に渡されます。

### ステータスラインが表示されなくなったのはなぜですか？

agy は 5 秒を超えた実行を停止し、30 回連続で失敗するとそのセッションの間コマンドの実行を止めます。コマンドを修正したら、agy の中で `/statusline enable` を実行してください。`npx agy-powerline doctor` はサンプル JSON で設定済みのコマンドを実行し、出力と所要時間を表示します。

### カスタムステータスラインは Windows でも動きますか？

はい。agy はコマンドを `cmd /c` で実行するため、パスを引用符で囲まずに `.cmd` ファイルを指定します。`npx agy-powerline` がその `.cmd` ランチャーを作成するため、cmd と PowerShell の両方で動作します。

### agy の組み込みバーも一緒に残せますか？

はい。`statusLine` に `"stack_with_default": true` を設定すると、agy 自身のバーの下にコマンドの出力が表示されます。`npx agy-powerline init --stack` でそのように設定できます。[agy の組み込みステータスバーとカスタムステータスラインの比較](../../guides/antigravity-vs-native-statusline.md)（英語）も参照してください。
