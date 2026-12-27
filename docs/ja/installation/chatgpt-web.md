---
description:
  ウェブブラウザのChatGPTをAbleton
  Liveで使います。chatgpt.comでウェブトンネル経由でProducer
  Palを追加します。この方法ではLiveが公開インターネット上に公開されます。
sourceHash: "b81ed5387709ad3d"
---

# ChatGPTウェブアプリ {#chatgpt-web-app}

OpenAIのChatGPTウェブアプリ[chatgpt.com](https://chatgpt.com/)で、ウェブブラウザからProducer
Palを使います。

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [ChatGPTアカウント](https://chatgpt.com)（カスタムMCPサーバーの追加には有料サブスクリプションが必要な場合があります）
- [ウェブトンネル](./remote-access#web-tunnels)（例：CloudflareやPinggy）

## インストール手順 {#installation-steps}

<!--@include: ../_partials/install-device.md-->

### 2. ウェブトンネルを設定 {#_2-set-up-a-web-tunnel}

[ウェブトンネル](./remote-access#web-tunnels)を設定して、ローカルのProducer
Palサーバーを公開します。

たとえば：

```bash
cloudflared tunnel --url http://localhost:3350
```

を実行すると、`https://abc-xyz.trycloudflare.com`のような公開URLが得られます：

![Cloudflareのウェブトンネル](/img/cloudflare-tunnel.png)

### 3. カスタムMCPサーバーを追加 {#_3-add-a-custom-mcp-server}

[ChatGPT → Plugins](https://chatgpt.com/plugins)を開き、「Add」→「Add custom MCP
server」を選びます：

![ChatGPTのPluginsでカスタムMCPサーバーを追加する](/img/chatgpt-setup.png)

フォームに入力し、「Create as a plugin」を選びます：

- 名前：任意の名前（例：`Producer Pal`）
- サーバーURL：トンネルのURL +
  `/mcp`（例：`https://abc-xyz.trycloudflare.com/mcp`）
- 認証なし
- 「I understand and want to continue」にチェックを入れる

![ChatGPTのカスタムMCPサーバーのフォーム](/img/chatgpt-setup2.png)

### 4. プラグインを接続 {#_4-connect-the-plugin}

求められたら、新しいプラグインを接続します：

![ChatGPTでProducer Palプラグインを接続する](/img/chatgpt-connect.png)

### 5. 会話でプラグインを選択 {#_5-select-the-plugin-in-a-conversation}

Producer Palを使いたい会話ごとに、+メニューからプラグインを選びます：

![ChatGPTでProducer Palプラグインを選択する](/img/chatgpt-enable-tools.png)

### 6. Producer Palを使い始める {#_6-start-using-producer-pal}

「connect to ableton」と入力してチャットを始めます：

![ChatGPTがProducer Palに接続できた画面](/img/chatgpt-success.png)

<!--@include: ../_partials/check-it-works.md-->

## トラブルシューティング {#troubleshooting}

うまくいかない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
