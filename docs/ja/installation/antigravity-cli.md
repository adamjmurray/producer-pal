---
description:
  "GoogleのAntigravity CLIをAbleton Liveに接続します。1つのコマンドでProducer
  PalをMCPサーバーとして追加し、ターミナルからLiveセットを操作できます。"
sourceHash: "4c4c9d7aa8032850"
---

# Antigravity CLI {#antigravity-cli}

GoogleのコマンドラインのコーディングアシスタントでProducer Palを使います。

<!--@include: ../_partials/plan-usage-note.md-->

::: warning サブスクリプションがあると最適

Antigravity
CLIは[Google AI Proサブスクリプション](https://one.google.com/about/google-ai-plans/)があると最もよく動作します。ない場合は、Googleの使用量の上限にすぐ達します。別のコマンドラインの選択肢として[Claude Code](./claude-code)も検討してください。

:::

コマンドラインに抵抗がなければ、これはProducer
Palを使う選択肢の1つです。Googleのデスクトップエージェントアプリである[Google Antigravity](./antigravity)や、Producer
Palの[内蔵チャットUI](./api-keys#gemini)でGeminiを使う方法（ただし、そのページにあるとおりOpenRouter経由がおそらくよいでしょう）も検討してください。

<!--@include: ../_partials/agent-skill-callout.md-->

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Antigravity CLI](https://antigravity.google/download#antigravity-cli)（Googleアカウントが必要）

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Antigravity CLIを設定する {#_1-configure-antigravity-cli}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

::: tip Producer Palを使ってスクリプトを書いたり開発したりする場合

<!--@include: ../_partials/scripting-tip-intro.md-->

```bash
agy mcp add producer-pal npx -y producer-pal@latest --format json --notation midi-json
```

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip 一部のツールだけが必要な場合

ツールセットを絞ると、すべての会話が小さくなります：

```bash
agy mcp add producer-pal npx -y producer-pal@latest --tools core,clip,track
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```bash
agy mcp add producer-pal http://localhost:3350/mcp
```

これでProducer
Palが`~/.gemini/config/mcp_config.json`に保存されます。[Google Antigravity](./antigravity)アプリも同じファイルを読み込むため、これで両方の設定が完了します。

::: details 非推奨のGemini CLIをまだ使っている場合

`~/.gemini/settings.json`にProducer Palを手動で追加します：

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

HTTPの方法を使う場合は、`command`と`args`を`"httpUrl": "http://localhost:3350/mcp"`に置き換えます。

:::

### 2. Antigravity CLIを起動する {#_2-start-antigravity-cli}

空のフォルダーで`agy`を実行します（コーディングではなくProducer
Palに集中できるようにするため）。

### 3. ツールを確認する {#_3-verify-tools}

Antigravity CLIで`/mcp`を実行し、Producer
Palサーバーが接続されていることを確認します。

### 4. Producer Palを使い始める {#_4-start-using-producer-pal}

Liveを開いた状態で、「connect to
ableton」と入力して会話を始めます。AntigravityがProducer
Palのツールを使おうとしたら許可してください。

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

<!--@include: ../_partials/antigravity-read-all.md-->

## トラブルシューティング {#troubleshooting}

うまく動作しない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
