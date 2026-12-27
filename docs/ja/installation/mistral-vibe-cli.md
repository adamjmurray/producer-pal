---
description:
  "Mistralのオープンソースのコーディングアシスタント、Mistral Vibe CLIをAbleton
  Liveに接続。vibe mcp addコマンド1つでProducer Pal（Ableton
  MCPサーバー）を追加できます。"
sourceHash: "bb412a2005620a2b"
---

# Mistral Vibe CLI {#mistral-vibe-cli}

Mistralのオープンソースのコマンドライン・コーディングアシスタントでProducer
Palを使います。

利用量はプランの上限に含まれるか、APIキーに課金されます。[AIのコストと結果](/support#ai-costs-and-results)を参照してください。

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Mistral Vibe CLI](https://github.com/mistralai/mistral-vibe#readme)（MistralアカウントまたはAPIキーでサインインしたもの）

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Mistral Vibe CLIを設定する {#_1-configure-mistral-vibe-cli}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
vibe mcp add producer-pal --transport stdio --command npx --arg=-y --arg=producer-pal@latest
```

::: tip Mistral Vibeアプリと共通

[Mistral Vibe](./mistral-vibe)デスクトップアプリも同じ設定を読み込むため、これで両方の設定が完了します。

:::

<!--@include: ../_partials/mcp-option-http.md-->

Vibeの設定ファイル（`~/.vibe/config.toml`）に以下を追加します。この方法ではファイルを直接編集してください。URLを指定した`vibe mcp add`は、ログインが必要なサーバーを想定しているためです。

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "streamable-http"
url = "http://localhost:3350/mcp"
```

### 2. Producer Palを使い始める {#_2-start-using-producer-pal}

1. 空のフォルダーで`vibe`を実行します（コーディングではなくProducer
   Palに集中させるため）
2. Liveを開いた状態で、「connect to ableton」と入力して会話を始めます
3. 確認を求められたら、Producer Palのツールの使用を許可します

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## トラブルシューティング {#troubleshooting}

うまく動かない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
