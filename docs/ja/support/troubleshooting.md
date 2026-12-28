---
description:
  "Ableton MCPサーバーのProducer
  Palで、AIがツールを使わない、接続できない、ツール呼び出しがすべてタイムアウトする場合の対処法。npxやRemote
  Scriptの問題も扱います。"
sourceHash: "171175393c8c05a3"
---

# トラブルシューティング {#troubleshooting}

## AIがProducer Palを使わない {#ai-won-t-use-producer-pal}

### セットアップを確認する {#verify-your-setup}

- Producer PalのMax for LiveデバイスがAbleton Liveで動作していて、「Producer Pal
  Running」と表示されている
- AIアプリでProducer
  Palのツールが有効になっている（ほとんどのアプリでは、使えるMCPツールや拡張機能を確認できます）
- どちらかが欠けていた場合は、新しい会話を始めてください。それでも動かない場合は、AIアプリを完全に再起動してください。

### AIがAbleton Liveを操作できないと言う場合 {#if-ai-claims-it-can-t-interact-with-ableton-live}

1. 「どんなツールが使えますか？」と聞く
2. `ppal-connect`などのProducer Palのツールが一覧に出ることを確認する
3. 「ppal-connectツールを呼び出して」と言う

ppal-connectが呼び出されれば、Producer
Palは動くはずです。「Abletonに接続して」で呼び出されない場合は、次を試してください：

- 「ツールを使ってAbletonに接続して」
- 「ppal-connectツールを使ってAbletonに接続して」

ツールは見えているのにAIが呼び出さない場合は、ツール呼び出しに対応したモデルを使っているか確認してください。多くのローカルモデル（Bionicの一部のモデルを含む）はツールに対応していません。

## 接続の問題 {#connection-issues}

- Producer PalデバイスがAbleton Liveに読み込まれ、動作していることを確認する
- ポート3350がファイアウォールでブロックされていないか確認する
- ウイルス対策ソフトのウェブ保護機能（例えばNorton Safe
  Web）は、同じコンピューター上でも接続を壊すことがあります。ウイルス対策ソフトで`127.0.0.1`の例外を追加してください。AIアプリが`localhost`のURLで接続している場合は、例外が適用されるように`http://127.0.0.1:3350`に変更してください。Claude
  Desktopと`npx producer-pal`は、v2.6.1以降デフォルトで`127.0.0.1`を使います。
- 別のコンピューターやスマートフォン、VM、WSL2、Dockerから接続していますか？ デバイスの[Setupタブ](/guide/device#setup-tab)で**Remote
  Control**をオンにしてください。デフォルトではオフです。
- リモート接続の場合は、[トンネル](/installation/remote-access#web-tunnels)が有効になっていることを確認する

## ツール呼び出しがすべてタイムアウトする {#every-tool-call-times-out}

AIアプリは接続してツールの一覧も表示するのに、空のLiveセットでも、すべての呼び出しが「Tool
call timed out」（v2.7.0以降は「Producer Pal's device isn't answering its
server」）で失敗します。

Producer PalにはLiveのオーディオがオンになっている必要があります。Liveの環境設定
→ Audioで、**Driver Type**を「No
Audio」以外（macOSでは「CoreAudio」）に設定してください。デバイスを読み込み直さなくても、すぐにまた動き始めます。

v2.7.0以降はターミナルから確認できます：

```bash
curl -s http://127.0.0.1:3350/status
```

`"deviceAnswered": false`は、サーバーは動いているもののデバイスに届いていないことを意味します。

大きな操作だけが時間切れになる場合は、[ツールのタイムアウト](/guide/timeouts)を参照してください。

## MCPサーバーが見つからない {#mcp-server-not-found}

- npxを使っている場合：Node.js
  20以上がインストールされ、ターミナルから使えることを確認する
- `npx -y producer-pal@latest`を手動で実行して、動くかテストする（何も出力しませんが、ctrl+cを押すまでエラーになったり終了したりしないはずです）

## `npx`が古いバージョンを実行している {#npx-is-running-an-old-version}

`npx producer-pal`で接続している場合（Codex、Claude
Code、その他ほとんどのCLIやMCPのセットアップで使われます）、Ableton
LiveとProducer
Palデバイスが正常に動いていても、コーディングエージェントが**誤解を招くエラー**で失敗することがあります。よくあるのは「cannot
connect to MCP
server」のようなエラーです。デバイスはアップグレードされたのにブリッジが古いバージョンのままだと、両者に互換性がないことがあり、エージェントは本当の問題を指し示さない一般的な接続エラーを報告します。

原因はたいてい、**マシンにすでにある古い`producer-pal`のコピー**です。`npx`は何かを取得する前に、すでにインストールされている`producer-pal`コマンドを探し、バージョンを確認せずにそちらを実行します。次の場合に見つかります：

- 以前に`npm install -g producer-pal`を実行したことがある
- `node_modules`に独自の`producer-pal`があるプロジェクトフォルダからエージェントを起動している

**修正：MCP設定で`@latest`を固定する。**

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest"]
}
```

バージョンタグを付けると、`npx`はインストール済みのコピーを飛ばし、毎回npmに問い合わせます。そのあとAIアプリを再起動してください。

古いグローバルインストールがある場合は、それを削除して、`npx`がもう隠されないようにすることもできます：

```bash
npm uninstall -g producer-pal
```

::: tip `npm install -g producer-pal@latest`で直さないでください

今日は動きますが、次のリリースで壊れます。古いグローバルのコピーが`npx`を隠す状態に戻ってしまい、それがそもそもの問題です。代わりに設定で`@latest`を固定してください。

:::

## AIがSkillsの一部を見落とす {#the-ai-misses-parts-of-the-skills}

接続すると、Producer
PalのSkills（約70,000文字）が読み込まれます。アプリによっては、そのように長いツールの結果を切り詰めたり、ファイルに保存してAIに一部しか見せなかったりします。するとAIは、connectの結果が切り詰められたと言ったり、ミキシングのワークフローなど、知っているはずのやり方の説明を無視したりします。

- **Unsloth**：**Settings** &rarr; **Chat** &rarr; **Tool output
  length**を128,000に上げてください。
- **CodexとChatGPTアプリ**：Producer
  PalはSkillsをいくつかの小さな結果に分けて渡します。それでも起きる場合は[下記](#codex-misses-parts-of-the-skills)を参照してください。
- **Mistral Vibe CLI**：これに関する設定がないため、Producer
  PalはSkillsをいくつかの小さな結果に分けて渡します。接続には数回の呼び出しがかかります。
- **Google Antigravity**：これに関する設定はありません。Producer
  PalはAIに結果全体を読むよう求めます。読まない場合は「connectの結果を全部読んで」と伝えてください。

## CodexがSkillsの一部を見落とす {#codex-misses-parts-of-the-skills}

Codex（CLI、ChatGPTアプリのCodexモード、IDE拡張機能）で、AIがconnectの結果が切り詰められたと言ったり、ミキシングのワークフローなど、知っているはずのやり方の説明を無視したりします。

Codexは長いツールの結果を約10,000トークンに切り詰めます。Producer Pal
2.7.0以降は、代わりにSkillsをいくつかの小さな結果に分けてCodexに渡すので、接続には数回の呼び出しがかかり、Codexの設定は必要ありません。それでもこの現象が起きる場合：

- LiveのProducer Palデバイスを2.7.0以降にアップデートする。
- Codexの設定で`npx`を使ってProducer
  Palを実行している場合は、`producer-pal@latest`になっていることを確認し、Codexを再起動して新しいチャットを始める。

## ツールが表示されない {#tools-not-appearing}

- LiveでProducer Palデバイスをオフにしてからオンにする
- AIのインターフェイスを再起動する
- Maxコンソールでエラーメッセージを確認する（デバイス右上の三点メニューをクリックし、「Open
  Max Window」を選びます）

## 一部の機能にはLive 12.4以降が必要 {#some-features-require-live-12-4}

Producer PalはLive 12.3で動きますが、一部の機能には**Live
12.4以降**が必要です。これらはLive
12.4以降に同梱されているMaxのバージョンの機能に依存しています。

<!--@include: ../_partials/live-version.md-->

古いバージョンのLiveでの症状：

- AIが、Liveのライブラリを読めない、または上に挙げたことのどれかができないと報告し、Live
  12.4以降が必要だと言う。
- 古いバージョンのProducer
  Palでは、デバイスが起動に失敗し、Maxコンソールに`node:sqlite`に関するエラーが出ることがあります。

対処法：

- **Ableton Liveを12.4以降にアップデートする**（推奨）。
- Liveに同梱のMaxではなく、**スタンドアロンのMaxを使っている場合**（例えばMaxでの開発のため）は、最新バージョンにアップデートされていることを確認してください。Liveの環境設定で「Use
  Max
  Application」オプションをオフにして、Liveに同梱のMaxを使わせることもできます。

Abletonへの接続とその他のツールは、12.3でも動き続けます。

## Remote Scriptの機能が動かない {#remote-script-features-not-working}

AIが、オートメーション、取り消し、プラグインの読み込みにはRemote
Scriptが必要だと言ったり、アップデートするよう言ったりした場合は、チャットUIで**Settings
→ Installation**を開き（またはデバイスの「**Finish
installation…**」をクリックし）、Remote Scriptを確認してください：

- **未インストール**：**Install**をクリックし、Liveを再起動して、コントロールサーフェスとしてProducer
  Palを選んでください。
- **インストール済みだが動作していない**：Liveを再起動し、コントロールサーフェスのスロットがProducer
  Palになっていることを確認してください。
- **アップデートが表示されている**：古いスクリプトはアップデートするまで無視されます。**Update**をクリックしてから、Liveを再起動してください。

詳しくは[Remote Script](/guide/remote-script#check-it-s-working)を参照してください。

## アップグレードした後 {#after-upgrading}

新しいバージョンをインストールした後にProducer Palが動かなくなった場合：

- **Claude
  Desktopユーザー**：新しい拡張機能をインストールする前に、古い拡張機能をアンインストールしたことを確認する
- **すべてのユーザー**：`.amxd`デバイス（インストール方法によっては`.mcpb`拡張機能も）を置き換えたことを確認する
- **Remote Scriptのユーザー**：**Settings →
  Installation**でアップデートしてから、Liveを再起動する（[Remote Script](/guide/remote-script#updating)を参照）
- Ableton LiveでProducer Palデバイスを削除して、追加し直してみる
- AIアプリを完全に再起動する
- 新しい会話を始める

## まだ解決しない場合 {#still-need-help}

これらの手順で問題が解決しなかった場合は、[未解決のissueの一覧](https://github.com/adamjmurray/producer-pal/issues)を確認するか、[新しいissueを作成](https://github.com/adamjmurray/producer-pal/issues/new/choose)してください。[GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions)で質問することもできます。
