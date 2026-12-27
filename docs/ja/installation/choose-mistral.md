---
description:
  Producer Pal経由でMistral AIをAbleton Liveで使う方法。内蔵チャットUI、Mistral
  Vibeデスクトップアプリ、Mistral Vibe CLI、Mistral Vibe Webを比較します。
sourceHash: "5ef2e5de314629b7"
---

# Producer PalでMistralを使う {#using-mistral-with-producer-pal}

Mistral AIのモデルは、内蔵チャットUI、Mistral Vibeデスクトップアプリ、Mistral
Vibe CLI、またはウェブ版Mistral Vibeを通じてProducer Palで使えます。

## 選択肢 {#options}

| 選択肢                                 | 向いている人         | トレードオフ                                                            |
| -------------------------------------- | -------------------- | ----------------------------------------------------------------------- |
| [内蔵チャットUI](./api-keys#mistral)   | ほとんどのユーザー   | APIキーが必要。ネイティブ統合。                                         |
| [Mistral Vibe](./mistral-vibe)         | デスクトップアプリ派 | Codeタブのみ。MCPサーバーは設定ファイルを編集して追加します。           |
| [Mistral Vibe CLI](./mistral-vibe-cli) | 開発者               | ターミナルベースのオープンソースCLIエージェント。                       |
| [Mistral Vibe Web](./mistral-vibe-web) | ウェブブラウザのみ   | 非推奨：公開の[ウェブトンネル](./remote-access#web-tunnels)が必要です。 |

## おすすめ {#recommendation}

MistralのAPIキーを使う**内蔵チャットUI**が最も簡単です。**Mistral
Vibe**はMistralのサブスクリプションを持っていてデスクトップアプリを使いたい人に向いており、**Mistral
Vibe CLI**はターミナルでの作業を好む開発者に適しています。**Mistral Vibe
Web**も使えますが、ウェブトンネルが必要で、Liveが公開インターネット上に公開されます。
