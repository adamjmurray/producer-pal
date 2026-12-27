---
description:
  Mistral Vibeデスクトップアプリ（旧Le Chat）をAbleton
  Liveに接続します。設定ファイルにProducer
  Palを追加し、Codeタブでチャットします。
sourceHash: "96883bbaa28137db"
---

# Mistral Vibe {#mistral-vibe}

Mistralのデスクトップアプリ（旧Le
Chat）です。カスタムMCPサーバーは、フォームに入力するのではなく、設定ファイルを編集して追加します。

<!--@include: ../_partials/plan-usage-note.md-->

::: warning Codeタブのみ

Producer
Palは**Code**タブで動作し、**Work**タブでは動作しません。Workタブはインターネット上に公開されたサーバーにしか接続できないため、[ウェブトンネル](./mistral-vibe-web)が必要になり、おすすめしません。

:::

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- macOSまたはWindows版の[Mistral Vibe](https://mistral.ai/products/vibe/)（Mistralアカウントが必要）

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Producer Palを追加する {#_1-add-producer-pal}

ホームフォルダの`.vibe`フォルダにある`config.toml`（`~/.vibe/config.toml`）をテキストエディタで開き（ファイルがなければ作成します）、Producer
Palを追加します：

<!--@include: ../_partials/mcp-option-npx.md-->

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "stdio"
command = "npx"
args = ["-y", "producer-pal@latest"]
```

<!--@include: ../_partials/mcp-option-http.md-->

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "streamable-http"
url = "http://localhost:3350/mcp"
```

ファイルを保存し、Mistral Vibeを再起動します。

::: tip Mistral Vibe CLIと共通

[Mistral Vibe CLI](./mistral-vibe-cli)も同じファイルを読み込み、コマンド1つでProducer
Palを追加できます。

:::

### 2. Producer Palを使い始める {#_2-start-using-producer-pal}

1. **Code**タブを開き、新しい会話を始めます
2. Liveを開いた状態で、「connect to ableton」と入力します
3. 確認が表示されたら、Producer Palのツールの使用を許可します

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## トラブルシューティング {#troubleshooting}

うまく動作しない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
