---
description:
  Gemini、OpenAI、Anthropic、MistralのAPIキーをAbleton
  Liveで使えます。キーを取得してProducer
  Pal内蔵のチャットUIに追加し、使った分だけ支払います。
sourceHash: "1be5b18a98e06fee"
---

# APIキー {#api-keys}

AI企業1社から直接取得したキーを使います。APIキーはパスワードのようなコードで、Producer
Palがあなたのアカウントを使えるようにします。料金は使った分だけ企業から請求されます（[AI Costs and Results](/support#ai-costs-and-results)を参照）。すべての企業のモデルを1つのアカウントで使いたい場合は、代わりに[AIルーターを使用](./ai-routers)してください。

## 必要なもの {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Max for Liveデバイスをインストールする {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. APIキーを取得する {#_2-get-an-api-key}

企業を1つ選びます：

### Gemini {#gemini}

Googleが提供する無料枠は、実際のセッションではすぐに尽きます。日常的に使うなら、[AIルーター](./ai-routers)経由でGeminiを利用するか、Google
AIのサブスクリプションで[Google Antigravity](./antigravity)を使ってください。

1. [Gemini APIキーを取得](https://aistudio.google.com/apikey)（Googleアカウントでサインインし、「Create
   API Key」をクリック）
2. 手順3で使う設定：
   - Provider：**Google**
   - Model：`gemini-4-neon`

### OpenAI {#openai}

クレジットを追加した[OpenAI開発者アカウント](https://platform.openai.com)が必要です。ChatGPTのサブスクリプションではこれをまかなえません。月額定額で使いたい場合は、代わりに[ChatGPTアプリ](./chatgpt-app)か[ChatGPTウェブアプリ](./chatgpt-web)を使ってください。

1. [OpenAI APIキーを取得](https://platform.openai.com/api-keys)
2. 手順3で使う設定：
   - Provider：**OpenAI**
   - Model：例 `gpt-6.2-sol`

### Anthropic {#anthropic}

Claudeのモデルを直接使います。Claudeを使うほかの方法は[Producer PalでClaudeを使う](./choose-claude)を参照してください。

1. [Anthropic APIキーを取得](https://console.anthropic.com/settings/keys)
2. 手順3で使う設定：
   - Provider：**Anthropic**
   - Model：例 `claude-sonnet-5-5`

### Mistral {#mistral}

フランス製のAIモデルです。

1. [Mistral APIキーを取得](https://console.mistral.ai/home?workspace_dialog=apiKeys)
2. 手順3で使う設定：
   - Provider：**Mistral**
   - Model：例 `mistral-5-flash`

### その他のサービス {#custom-providers}

上級ユーザー向け：OpenAIと同じように動作するサービスなら何でも使えます。サービスのアドレス（「URL」）はそのサービスのドキュメントで確認してください。手順3で使う設定：

- Provider：**Custom (OpenAI-compatible)**
- URL：サービスのアドレス。例：Groqなら `https://api.groq.com/openai/v1`
- Model：モデル名。例：`llama-3.3-70b-versatile`

このコンピューター上のモデルサーバー（`http://localhost`または`http://127.0.0.1`で始まるURL）も使えます。ウェブページからの接続をブロックしている場合でも使えます。Producer
Palがリクエストを中継しますが、このコンピューターで開いたチャットUIに限ります。

## 3. 接続する {#_3-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## トラブルシューティング {#troubleshooting}

うまくいかない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
