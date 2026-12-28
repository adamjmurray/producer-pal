---
description:
  1つのアカウントで、Claude、Gemini、GPTなどをAbleton Liveで使えます。Producer
  Palに内蔵されたチャットUIで、OpenRouterまたはVercel AI Gatewayを設定します。
sourceHash: "ab2c35eb81ee82ba"
---

# AIルーター {#ai-routers}

1つのアカウントで、Claude、Gemini、GPTなど、大手各社のAIモデルを使えます。クレジットを追加すれば、いつでも好きなときにモデルを切り替えられます。どのルーターにするか迷ったら、OpenRouterを使ってください。

ルーターは使った分だけ課金されます（[AIの費用と結果](/support#ai-costs-and-results)を参照）。多くのルーターには無料モデルもありますが、レート制限が厳しく、返答のたびに長く待たされるため、Producer
Palを使う作業が遅くなります。

## 必要なもの {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Max for Liveデバイスのインストール {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. APIキーの取得 {#_2-get-an-api-key}

APIキーは、Producer
Palがあなたのアカウントを使えるようにする、パスワードのようなコードです。ルーターを1つ選んでください：

### OpenRouter {#openrouter}

大手AI各社の数百のモデルを使えるAIルーターです。

1. [OpenRouterのアカウントを作成](https://openrouter.ai)し、[クレジットを追加](https://openrouter.ai/settings/credits)します。
2. [OpenRouterのAPIキーを取得](https://openrouter.ai/settings/keys)
3. 手順3で使う設定：
   - Provider：**OpenRouter**
   - Model：たとえば`anthropic/claude-sonnet-5.5`、`google/gemini-4-neon`

### Vercel AI Gateway {#vercel-ai-gateway}

VercelのAIルーターです。大手AI各社の数百のモデルを、各社の価格のまま使えます。

1. [Vercelのアカウントを作成](https://vercel.com/signup)します。
2. [支払い方法を追加](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai%3Fmodal%3Dadd-credit-card)します。カードを登録するまで、ゲートウェイはどのリクエストにも応答しません。
3. [Create API Key](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys%3FshowCreateKeyModal%3Dtrue&title=AI+Gateway+API+Keys)を開き、名前を入力して**Create
   API
   Key**をクリックします。キーはすぐにコピーしてください。Vercelは二度と表示しません。
4. 手順3で使う設定：
   - Provider：**Vercel AI Gateway**
   - Model：たとえば`anthropic/claude-sonnet-5.5`、`google/gemini-4-neon`

## 3. 接続 {#_3-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## トラブルシューティング {#troubleshooting}

うまくいかない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
