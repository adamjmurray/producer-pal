---
description:
  "Producer Palを最新バージョンにアップグレードします。Max for
  LiveデバイスとRemote
  Scriptを手動で、またはAIに任せて更新し、アップグレード時の問題を解決します。"
outline: [2, 3]
sourceHash: "7e1d5de23f6edb1d"
---

# Producer Palのアップグレード {#upgrading-producer-pal}

最新バージョンはv{{ $frontmatter.version }}です（[新機能](https://github.com/adamjmurray/producer-pal/releases/latest)）。

デバイスに表示されているバージョンを確認して、該当するセクションを選んでください。

## 手動で更新する {#update-by-hand}

2.4以前を使っている場合、チャットUI、ウェブアプリ、REST API、Agent
Skillを使っている場合、または次のセクションが環境に合わない場合はこちらの手順を使ってください。2.4のデバイスはAIでは更新できないため、手動で行ってください。数分で終わります。

1. 新しい[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)をダウンロードします。
2. 古いファイルに上書き保存します。<!--@include: ../_partials/save-device.md-->

3. 古いファイルを上書きするかLiveが確認してくるので、**OK**をクリックします：

<img src="/img/upgrade-amxd-in-user-library.png" alt="既存のProducer_Pal.amxdを上書きするか確認するLiveのダイアログ" width="450"/>

4. Liveセットを開き直し、デバイスにv{{ $frontmatter.version }}と表示されていることを確認します。
5. デバイスで**Finish installation**…をクリックします（または**Open Chat
   UI**をクリックしてから**Settings → Installation**を開きます）。Control
   Surface remote
   scriptの横にある**Install**（または**Update**）をクリックします。**Max for
   Live device**に**Install the companion
   devices**と表示されている場合は、それもクリックしてください：コンパニオンデバイス（[プラグインラッパーデバイス](/guide/plugins)など）はRemote
   Scriptとは別にインストールされます。
6. <!--@include: ../_partials/control-surface.md-->
   Remote
   Scriptをすでに設定していた場合、Liveはコントロールサーフェスの選択を記憶しているので、再起動するだけで済みます。
7. **Claude Desktopのみ**：Settings → Desktop app → Extensionsを開き、Producer
   Palの`...`メニューから**Uninstall**を選びます。次に新しい[Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)を開きます（[Claude Desktopのインストール](./claude-desktop)を参照）。
8. AIアプリを再起動し、新しい会話を始めます。

`npx -y producer-pal@latest`で設定したアプリ（Claude Code、Codex、Antigravity
CLIなど）は自動で更新されます。内蔵のチャットも同様です。

## AIに更新してもらう {#let-your-ai-update-it}

2.5以降で、`npx producer-pal`またはClaude Desktop拡張機能を使っていて（small
model
modeではない）、[Remote Script](/guide/remote-script)が動作している場合の手順です。

1. 接続を更新します。Claude Desktop：古い拡張機能をアンインストールし（Settings
   → Desktop app →
   Extensions、`...`メニュー、**Uninstall**）、新しい[Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)を開きます。`npx -y producer-pal@latest`：何もする必要はありません。その後、AIアプリを再起動し、新しい会話を始めます。
2. AIに「**update Producer Pal and its remote script**」と頼みます。
3. Liveを再起動します。コントロールサーフェスの設定は保持されます。AIが途中で再起動を求めることがあります。その場合は再起動してから、AIに作業を続けさせてください。

## あまり多くないケース {#less-common-situations}

ほとんどの人はこのセクションを読み飛ばしてかまいません。各項目は、あなたの環境に当てはまる場合にだけ関係します。

### ユーザーライブラリ以外に保存したデバイス {#device-saved-outside-the-user-library}

今後は、上記のとおりMax MIDI
Effectフォルダにインストールしてください。コーディングエージェントがLiveセットにProducer
Palを追加する機能など、一部の機能はそこにデバイスがあるものとして動作し、そうした機能は今後増えていきます。既存のLiveセットは引き続き古いコピーを使います：各Liveセットで、Producer
Palデバイスを削除し、Max MIDI Effectフォルダから追加し直してください。

### 「Collect All and Save」で保存したプロジェクト {#projects-saved-with-collect-all-and-save}

**Files from User
Library**が**Yes**に設定されていた場合、プロジェクトはデバイスのコピーを独自に持っているため、アップグレードしても反映されません。該当する各プロジェクトで、Producer
Palデバイスを削除し、Max MIDI Effectフォルダから追加し直してください。

<img src="/img/collect-all-and-save.png" alt="Files from User LibraryがYesに設定されたLiveのCollect All and Saveダイアログ" width="450"/>

### 2.1.0より前のバージョンからのアップグレード {#upgrading-from-a-version-before-2-1-0}

デバイスを置き換える前に、プロジェクトコンテキスト（デバイスのContextタブにあるテキスト）を安全な場所にコピーしておき、新しいデバイスに貼り付けてください。2.1.0以降、プロジェクトコンテキストはLiveプロジェクトフォルダにバックアップされ、自動で引き継がれます（[1つ例外があります](/support/known-issues#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices)）。

### `@latest`なしで`npx producer-pal`を使っている場合 {#using-npx-producer-pal-without-latest}

常に最新バージョンを取得するように、`npx -y producer-pal@latest`に変更してください。[`npx`が古いバージョンを実行している](/support/troubleshooting#npx-is-running-an-old-version)を参照してください。

### 自作のスクリプトからProducer Palを呼び出す場合 {#calling-producer-pal-from-your-own-scripts}

[MCP](/guide/npx-cli)、[REST API](/guide/rest-api)、[エージェントスキル](/guide/skills)のいずれでも、入力と出力の形式はリリースごとに少し変わることがあります。お使いのバージョンからの変更点は[移行ガイド](/guide/migration)を参照してください。

## うまく動かない場合 {#if-something-s-not-working}

- 2つ目のコピーを追加したのではなく、`.amxd`ファイルを置き換えたことを確認してください
- LiveセットからProducer Palデバイスを削除し、Max MIDI
  Effectフォルダから追加し直してみてください
- Claude Desktop：先に古い拡張機能をアンインストールしたことを確認してください
- Remote Scriptが古いと表示される場合：**Settings → Installation →
  Update**を実行してから、Liveを再起動してください
- Remote Scriptを更新した後も**Finish
  installation**…が表示される場合：**Settings → Installation → Install the
  companion devices**
- AIアプリを完全に再起動し、新しい会話を始めてください

詳しくは[トラブルシューティングガイド](/support/troubleshooting)を参照してください。

## バージョン履歴 {#version-history}

GitHubで[リリース履歴](https://github.com/adamjmurray/producer-pal/releases)の全体を確認できます。
