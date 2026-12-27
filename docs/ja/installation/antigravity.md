---
description:
  "Gemini向けのデスクトップエージェントアプリGoogle
  Antigravityを、MCP設定ファイルにProducer Palを追加してAbleton
  Liveに接続します。"
sourceHash: "ef1d91e38bdae1b1"
---

# Google Antigravity {#google-antigravity}

GoogleのGeminiモデル向けエージェントアプリです。カスタムMCPサーバーはフォームに入力するのではなく設定ファイルを編集して追加するため、ほかのデスクトップアプリに比べてセットアップの手順が1つ多くなります。

<!--@include: ../_partials/plan-usage-note.md-->

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Google Antigravity](https://antigravity.google/)（Googleアカウントが必要）

Producer
PalにIDE版は必要なく、通常のアプリで十分です。IDEを使いたい場合も同じ手順で動作します（アプリの右上に「Install
IDE」ボタンがあります）。

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. MCP設定を開く {#_1-open-the-mcp-config}

Settings &rarr; Customizationsを開き、**Installed MCP
Servers**を探します。その上のSkillsの一覧が長いので、**Skills**を折りたたむか、スクロールして通り過ぎてください。**Open
MCP Config**をクリックします：

<img src="/img/antigravity-mcp-server-setup.png" alt="Open MCP Configボタンが表示されたAntigravityのCustomizations設定" width="650"/>

エディターで`~/.gemini/config/mcp_config.json`が開きます。AntigravityにはカスタムMCPサーバーを追加するためのアプリ内フォームがないため、このファイルに追加します。

::: tip Antigravity CLIをインストール済みの場合

[Antigravity CLI](./antigravity-cli)は同じファイルを読み込み、代わりに書き込むこともできます。編集は省いて、次を実行してください：

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

その後、Customizationsで**Refresh**をクリックします（手順2を参照）。

:::

### 2. Producer Palを追加する {#_2-add-producer-pal}

<!--@include: ../_partials/mcp-option-npx.md-->

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    }
  }
}
```

::: tip 一部のツールだけで足りる場合

ツールセットを絞ると、すべての会話が小さくなります：

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
    }
  }
}
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```json
{
  "mcpServers": {
    "producer-pal": {
      "serverUrl": "http://localhost:3350/mcp"
    }
  }
}
```

ファイルを保存し、Customizationsに戻って**Refresh**をクリックします。Producer
PalがInstalled MCP Serversの下に、ツールが有効な状態で表示されるはずです：

<img src="/img/antigravity-mcp-server-success.png" alt="Antigravityでインストール済みのMCPサーバーとして表示されたProducer Pal" width="650"/>

### 3. Producer Palを使い始める {#_3-start-using-producer-pal}

Liveを開いた状態で、「connect to
ableton」と入力して会話を始めます。Antigravityに確認されたら、Producer
Palのツールを許可してください：

<img src="/img/antigravity-permissions.png" alt="Producer Palのツールを使う許可を求めるAntigravity" width="650"/>

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/antigravity-success.png" alt="Producer Palへの接続に成功したAntigravity" width="650"/>

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## トラブルシューティング {#troubleshooting}

うまく動作しない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
