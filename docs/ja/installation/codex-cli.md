---
description:
  OpenAIのCodex CLIをAbleton Liveに接続します。Producer PalをAbleton
  MCPサーバーとしてconfig.tomlに追加します。ChatGPTアプリも同じ設定を共有します。
sourceHash: "dae25a0ea27c72e6"
---

# Codex CLI {#codex-cli}

OpenAIのコマンドラインのコーディングアシスタントでProducer Palを使います。

<!--@include: ../_partials/plan-usage-note.md-->

::: tip デスクトップアプリの方がよいですか？

Codexを含むようになった[ChatGPTアプリ](./chatgpt-app)なら、グラフィカルなインターフェースでより簡単にセットアップできます。CLIはターミナルを好む開発者に最適です。どちらも同じMCP設定（`~/.codex/config.toml`）を共有するので、一方でProducer
Palをセットアップすると、もう一方でも使えるようになります。

:::

コマンドラインの操作に慣れていて、OpenAIのサブスクリプションをお持ちなら、これは良い選択肢です。

<!--@include: ../_partials/agent-skill-callout.md-->

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 22+](https://nodejs.org/en/download)（Codexに必要です。Producer
  Pal自体は20+で動作します）
- [OpenAI Codex](https://github.com/openai/codex#quickstart)（OpenAIアカウントが必要です。有料のサブスクリプションを推奨します）

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Codexを設定する {#_1-configure-codex}

`~/.codex/config.toml`にあるCodexの設定にProducer Palを追加します：

<!--@include: ../_partials/mcp-option-npx.md-->

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
```

::: tip Producer Palを使ってスクリプトを書いたり開発したりしますか？

<!--@include: ../_partials/scripting-tip-intro.md-->

```toml
[mcp_servers.producer-pal]
command = "npx"
args = [
  "-y",
  "producer-pal@latest",
  "--format",
  "json",
  "--notation",
  "midi-json",
]
```

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip 一部のツールだけで足りますか？

ツールセットを絞り込むと、すべての会話が小さくなります：

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```toml
[mcp_servers.producer-pal]
url = "http://localhost:3350/mcp"
```

### 2. Codexを起動する {#_2-start-codex}

空のフォルダーで`codex`を実行します（コーディングではなくProducer
Palに集中できるようにするためです）。

### 3. ツールを確認する {#_3-verify-tools}

Codex CLIで`/mcp`を実行し、Producer Palのツールが使えることを確認します：

![Codex CLIに一覧表示されたProducer Palのツール](/img/codex-tool-list.png)

### 4. Producer Palを使い始める {#_4-start-using-producer-pal}

Liveを開いた状態で、「Abletonに接続して」と入力して会話を始めます。

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Producer Palへの接続に成功したCodex CLI](/img/codex-success.png)

<!--@include: ../_partials/check-it-works.md-->

## トラブルシューティング {#troubleshooting}

うまくいかない場合は、[トラブルシューティングガイド](/support/troubleshooting)をご覧ください。
