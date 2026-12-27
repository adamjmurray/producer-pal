---
description:
  "Claude CodeをAbleton Liveに接続します。claude mcp addコマンド1つでProducer
  Palを追加し、ツールが読み込まれたことを確認して、AI音楽制作を始めましょう。"
sourceHash: "fc7b99aab298014f"
---

# Claude Code {#claude-code}

AnthropicのコマンドラインのコーディングアシスタントでProducer Palを使います。

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/agent-skill-callout.md-->

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Node.js 20+](https://nodejs.org/en/download)
- [Claude Code](https://www.anthropic.com/claude-code)（Anthropicアカウントが必要です。有料のサブスクリプションを推奨します）

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Claude Codeを設定する {#_1-configure-claude-code}

<!--@include: ../_partials/mcp-option-npx.md-->

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

::: tip Producer Palを使ってスクリプトを書いたり開発したりする場合

<!--@include: ../_partials/scripting-tip-intro.md-->

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest --format json --notation midi-json
```

`--`は、これらのオプションを`claude mcp add`自体のオプションと区別するためのものです。

<!--@include: ../_partials/scripting-tip.md-->

:::

::: tip 一部のツールだけが必要な場合

ツールセットを絞り込むと、すべての会話が小さくなります：

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest --tools core,clip,track
```

<!--@include: ../_partials/toolset-tip.md-->

:::

<!--@include: ../_partials/mcp-option-http.md-->

```bash
claude mcp add --transport http producer-pal http://localhost:3350/mcp
```

### 2. Claude Codeを起動する {#_2-start-claude-code}

空のフォルダで`claude`を実行します（コーディングではなくProducer
Palに集中できるようにするためです）

### 3. ツールを確認する {#_3-verify-tools}

Claude Codeで`/mcp`を実行し、Producer Palのツールが使えることを確認します：

![Claude Codeに表示されたProducer Palのツール一覧](/img/claude-code-tool-list.png)

![Claude Codeに表示されたProducer Palのツール一覧（続き）](/img/claude-code-tool-list2.png)

### 4. Producer Palを使い始める {#_4-start-using-producer-pal}

Liveを開いた状態で、「connect to
ableton」と入力して会話を始めます。ClaudeがProducer
Palのツールを使おうとしたら許可してください：

![Claude Codeのツール許可の確認画面](/img/claude-code-permissions.png)

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Producer Palへの接続に成功したClaude Code](/img/claude-code-success.png)

<!--@include: ../_partials/check-it-works.md-->

## トラブルシューティング {#troubleshooting}

うまくいかない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
