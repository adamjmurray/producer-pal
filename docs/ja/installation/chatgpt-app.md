---
description:
  ChatGPTデスクトップアプリ（旧Codexアプリ）をAbleton
  Liveに接続します。CodexモードでProducer
  Palプラグインをインストールして、会話を始めます。
sourceHash: "33f6ebd9c77d1f65"
---

# ChatGPTアプリ {#chatgpt-app}

OpenAIのChatGPTデスクトップアプリを使うと、OpenAIアカウントで手軽にProducer
Palを利用できます。

<!--@include: ../_partials/plan-usage-note.md-->

::: warning ChatGPTではなくCodexモードを使う

Producer
Palはアプリの**Codex**モードでのみ動作します。MCPサーバーはCodex側で設定され、ChatGPTモードからはツールにアクセスできません。サイドバー上部のモード切り替えメニューで切り替えてください。

<img src="/img/chatgpt-app-codex-mode.png" alt="Codexモードへの切り替え" width="300"/>

:::

::: info 旧Codexアプリ

2026年7月、OpenAIはCodexアプリをChatGPTデスクトップアプリに統合しました。現在はChatGPTとCodexが1つのアプリにまとまっています。Codexアプリをインストールしていた場合は、このアプリに更新され、プロジェクトと設定はそのまま引き継がれています。

以前のChatGPTデスクトップアプリは現在「ChatGPT
Classic」という名前です。そちらでのセットアップも同様ですが、公式サポートはすでに終了しています。新しいアプリをおすすめします。

:::

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22以上](https://nodejs.org/en/download)（Codexに必要です。Producer
  Pal自体は20以上で動作します）
- [ChatGPTデスクトップアプリ](https://chatgpt.com/download)（OpenAIアカウントが必要です）。メインのダウンロードボタンを使ってください。同じページには**ChatGPT
  Classic**もありますが、これは以前のアプリで、こちらではありません。
- ChatGPTの有料プランをおすすめします

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Producer Palプラグインをインストールする {#_1-install-the-producer-pal-plugin}

以前にProducer
PalをカスタムMCPサーバーとして追加している場合は、先にその項目を削除してください。削除しないとすべてのツールが2回ずつ表示されてAIのコンテキストを無駄に使ううえ、無効にした古い項目がプラグインのサーバーをオフにしてしまうことがあります。

1. <a href="/downloads/producer-pal-codex.zip" download>producer-pal-codex.zip</a>をダウンロードし、解凍せずにそのままにしておきます。
2. **Codex**モードで、左サイドバーの**Plugins**をクリックし、**Add** &rarr;
   **Upload plugin archive**を選びます。Settings &rarr;
   Pluginsにはアップロードの項目がないため、サイドバーを使ってください。

   <img src="/img/chatgpt-app-plugin-upload-menu.png" alt="PluginsのAddメニューにあるUpload plugin archive" width="500"/>

3. ZIPファイルをドロップするか**Choose file**で選び、**Add
   plugin**をクリックします。
4. Producer
   Palのプラグインページで、右上の**Connect**をクリックします。エラーなく接続されるはずです。

   <img src="/img/chatgpt-app-plugin-connect.png" alt="Connectボタンのある Producer Palのプラグインページ" width="650"/>

プラグインは`npx -y producer-pal@latest`を実行し、Liveを再起動すると再接続します。

::: details アーカイブをアップロードできない場合の手動セットアップ

ChatGPTアプリでSettings &rarr; Pluginsを開き、**Add** &rarr; **Add MCP
server**を選びます。サイドバーのPlugins &rarr; Add &rarr; Add custom MCP
serverはURLしか受け付けないため、ここではSettingsを使ってください。

<img src="/img/chatgpt-app-mcp-server-settings.png" alt="SettingsのPluginsのAddメニューにあるAdd MCP server" width="650"/><br>

<!--@include: ../_partials/mcp-option-npx.md-->

**Type**を**STDIO**に設定し、次のように入力します。

- **Name:** `Producer Pal`
- **Command to launch:** `npx`
- **Arguments:**
  `-y`と`producer-pal@latest`をそれぞれ別の項目として入力（1つごとに「+ Add
  argument」をクリック）

<img src="/img/chatgpt-app-add-mcp-stdio.png" alt="Producer PalのSTDIO MCP設定" width="650"/><br>

<!--@include: ../_partials/mcp-option-http.md-->

**Type**を**Streamable HTTP**に設定し、次のように入力します。

- **Name:** `Producer Pal`
- **URL:** `http://localhost:3350/mcp`

<img src="/img/chatgpt-app-add-mcp-http.png" alt="Producer PalのStreamable HTTP MCP設定" width="650"/>

サーバーを保存してから**Restart**を選び、ChatGPTに読み込ませます。

**Codex CLIと共有**

デスクトップアプリ、[Codex CLI](./codex-cli)、Codex
IDE拡張機能は同じMCP設定（`~/.codex/config.toml`）を共有しているため、どこか1か所でProducer
Palを追加すれば、ほかでも使えるようになります。

:::

### 2. 会話を始める {#_2-start-a-conversation}

サイドバー上部のモード切り替えメニューが**Codex**になっていることを確認します。

Codexはプロジェクト単位で動作し、プロジェクトは入力欄の上にある**Choose
project**で選びます。Producer
Palのセッションには空のフォルダーをおすすめします（スクリーンショットでは**Producer
Pal**と表示されています）。よく使うワークフローの指示や、好みの音楽スタイルや制作テクニックの詳細など、参考資料を自由に入れておいてかまいません。

Liveを開いた状態で、次のどちらかの方法で会話を始めます。

- Producer Palのプラグインページで**Connect to Ableton
  Live**をクリックします。メッセージが入力済みの新しいチャットが開きます。
- または、新しいチャットを始め、入力欄の「**+**」をクリックしてPluginsの下にある**Producer
  Pal**を選び、「Abletonに接続して」と入力します。

  <img src="/img/chatgpt-app-plugin-add-to-chat.png" alt="新しいチャットにProducer Palプラグインを追加する" width="650"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

### 3. 接続を確認する {#_3-verify-connection}

Ableton Liveへの接続に成功したことが表示されるはずです。

<img src="/img/chatgpt-app-connected.png" alt="ChatGPTアプリがProducer Palに接続された状態" width="600"/>

入力欄に`/mcp`と入力して、接続中のMCPサーバーを確認することもできます。

<!--@include: ../_partials/check-it-works.md-->

## トラブルシューティング {#troubleshooting}

うまく動作しない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
