---
description:
  "Ableton LiveとProducer PalでGoogle Geminiを使う方法。内蔵チャットUI、Google
  Antigravity、Antigravity CLIを比較し、モデル選びのヒントも紹介します。"
sourceHash: "5f6d747325e6799a"
---

# Producer PalでGeminiを使う {#using-gemini-with-producer-pal}

GoogleのGeminiモデルは、複数の方法でProducer Palとうまく連携します。

## 選択肢 {#options}

| 選択肢                               | 向いている人         | 長所と短所                                                                   |
| ------------------------------------ | -------------------- | ---------------------------------------------------------------------------- |
| [内蔵チャットUI](./api-keys#gemini)  | まず手軽に試したい人 | セットアップが簡単。継続して使うには課金設定かAIルーターが必要です。         |
| [Google Antigravity](./antigravity)  | デスクトップアプリ派 | Googleのエージェントアプリ。MCPサーバーはJSONファイルを編集して追加します。  |
| [Antigravity CLI](./antigravity-cli) | 開発者               | ターミナルで動作。Google AIのサブスクリプションでCLIの利用上限が上がります。 |

Antigravity
CLIでは、MCPの代わりにポータブルな[Agent Skill](/guide/skills)も使えます。

## おすすめ {#recommendation}

**Geminiを使った内蔵チャットUI**が、最も手軽に試せる方法です。まず[APIキー](https://aistudio.google.com/apikey)を取得してください。Googleが提供する無料枠は実際のセッションでは長く持たないため、継続して使う場合は代わりに[AIルーター](./ai-routers#openrouter)経由でGeminiを利用してください。

## モデルに関するメモ {#model-notes}

- Gemini 4 Neonを推奨
- 継続して使う場合：
  - Geminiを使った[OpenRouter](./ai-routers#openrouter)：最もシンプルな有料の選択肢
  - Google
    AIのサブスクリプションを使った[Google Antigravity](./antigravity)または[Antigravity CLI](./antigravity-cli)：APIの課金設定なしで、より高い利用上限
