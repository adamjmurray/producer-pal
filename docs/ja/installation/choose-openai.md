---
description:
  "OpenAIのGPTモデルをAbleton LiveとProducer Palで使う方法。ChatGPTアプリ、Codex
  CLI、内蔵チャットUIでのAPIキー、ChatGPT Webを比較します。"
sourceHash: "90d6059f76b83b06"
---

# Producer PalでOpenAIを使う {#using-openai-with-producer-pal}

OpenAIのモデルは、いくつかの方法でProducer
Palと一緒に使えます。日常的に使うなら、ChatGPT
PlusのサブスクリプションかAPIクレジットをおすすめします。

## 選択肢 {#options}

| 選択肢                              | 向いている人        | トレードオフ                                                     |
| ----------------------------------- | ------------------- | ---------------------------------------------------------------- |
| [ChatGPTアプリ](./chatgpt-app)      | ほとんどのユーザー  | セットアップが簡単。                                             |
| [Codex CLI](./codex-cli)            | 開発者              | ターミナルベースで、スクリプト処理に便利。                       |
| [内蔵チャットUI](./api-keys#openai) | APIを直接使いたい人 | APIキーが必要で、従量課金。                                      |
| [ChatGPT Web](./chatgpt-web)        | ウェブブラウザのみ  | 非推奨：公開の[Webトンネル](./remote-access#web-tunnels)が必要。 |

Codex CLIでは、MCPの代わりにポータブルな[Agent Skill](/guide/skills)も使えます。

## おすすめ {#recommendation}

**[ChatGPTアプリ](./chatgpt-app)**（旧Codexアプリ）：最も簡単にセットアップできます。**[内蔵チャットUI](./api-keys#openai)**：APIの従量課金がよい場合に。

## モデルについて {#model-notes}

- GPT-6.2 Solを推奨
- ほかに利用可能：GPT-6.1 Terra、GPT-6.3 Astra、GPT-6 Luna
