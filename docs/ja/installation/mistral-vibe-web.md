---
description:
  Mistral Vibeのウェブアプリ（旧Le Chat）でAbleton Liveを操作します。Producer
  Palはウェブトンネル経由で追加するため、Liveが公開インターネット上に公開されます。
sourceHash: "9e2e032e1359c6e7"
---

# Mistral Vibeウェブアプリ {#mistral-vibe-web-app}

Mistral Vibeのウェブアプリ（旧Le
Chat）である[chat.mistral.ai](https://chat.mistral.ai/)で、ウェブブラウザからProducer
Palを使います。

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Mistralアカウント](https://chat.mistral.ai)（コネクタの作成には管理者権限が必要）
- [ウェブトンネル](./remote-access#web-tunnels)（例：CloudflareやPinggy）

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

### 3. カスタムMCPコネクタを追加する {#_3-add-custom-mcp-connector}

1. Vibeでサイドパネルを開き、**Intelligence** → **Connectors**に移動します
2. **+ Add Connector**をクリックし、**Custom MCP Connector**タブに切り替えます
3. 詳細を入力します：
   - **Connector name:** `producer-pal`（スペースや特殊文字は不可）
   - **Connection server:** トンネルのURL +
     `/mcp`（例：`https://abc-xyz.trycloudflare.com/mcp`）
   - **Authentication method:** No Authentication
4. **Connect**をクリックします

<img src="/img/le-chat-setup.png" alt="Mistral VibeのカスタムMCPコネクタの設定" width="450"/>

### 4. コネクタを有効にする {#_4-enable-the-connector}

新しい会話を始めるときに、**+**ボタンをクリックして**Connectors**に移動します。**producer-pal**にチェックが入っていることを確認します：

![Producer Palコネクタを有効にする](/img/le-chat-enable-connector.png)

### 5. Producer Palを使い始める {#_5-start-using-producer-pal}

「connect to ableton」と入力して会話を始めます：

![Mistral VibeがProducer Palに接続できた様子](/img/le-chat-success.png)

<!--@include: ../_partials/check-it-works.md-->

## トラブルシューティング {#troubleshooting}

うまくいかない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
