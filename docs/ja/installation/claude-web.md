---
description:
  ウェブブラウザのClaudeでAbleton
  Liveを操作できます。ウェブトンネル経由でclaude.aiにProducer
  Palを追加します。この方法ではLiveがパブリックなインターネットに公開されます。
sourceHash: "978fcda82c0f0f80"
---

# Claudeウェブアプリ {#claude-web-app}

Anthropicの
Claudeウェブアプリ[claude.ai](https://claude.ai/)で、ウェブブラウザからProducer
Palを使えます。

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Claudeアカウント](https://claude.ai)
- [ウェブトンネル](./remote-access#web-tunnels)（CloudflareやPinggyなど）

## インストール手順 {#installation-steps}

<!--@include: ../_partials/install-device.md-->

### 2. ウェブトンネルを設定する {#_2-set-up-a-web-tunnel}

[ウェブトンネル](./remote-access#web-tunnels)を設定して、ローカルのProducer
Palサーバーを公開します。

例：

```bash
cloudflared tunnel --url http://localhost:3350
```

を実行すると、`https://abc-xyz.trycloudflare.com`のような公開URLが発行されます：

![Cloudflareのウェブトンネル](/img/cloudflare-tunnel.png)

### 3. Claudeウェブアプリを設定する {#_3-configure-claude-web-app}

1. [claude.aiの設定 → コネクタ](https://claude.ai/settings/connectors)を開きます
2. トンネルのURL + `/mcp`でカスタムコネクタを追加します

   （例：`https://abc-xyz.trycloudflare.com/mcp`）：

   ![Claudeウェブのコネクタ設定](/img/claude-web-setup.png)

### 4. インストールを確認する {#_4-verify-installation}

Claudeの「コネクタ」メニューにProducer
Palのツールが表示されます（会話を始めるときに有効になっていることを確認してください）：

![ClaudeウェブアプリでのProducer Palのツール](/img/claude-web-tool-list.png)

### 5. Producer Palを使い始める {#_5-start-using-producer-pal}

1. 「connect to ableton」と入力して会話を始めます
2. ClaudeがProducer Palのツールを使おうとしたら、使用を許可します：

![Claudeウェブのツール使用許可の確認](/img/claude-web-permissions.png)

![ClaudeウェブがProducer Palに接続できた画面](/img/claude-web-success.png)

<!--@include: ../_partials/check-it-works.md-->

## トラブルシューティング {#troubleshooting}

うまくいかない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
