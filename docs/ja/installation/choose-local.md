---
description:
  "Ableton
  LiveのAIを自分のコンピューターで無料・オフラインで動かせます。必要なハードウェアと、Unsloth、Ollama、Bionic
  / LM Studioのどれを使うかを説明します。"
sourceHash: "7cf36b86dc0133a9"
---

# Producer Palをローカル / オフラインで実行 {#running-producer-pal-locally-offline}

AIを自分のコンピューターで動かします。無料でプライバシーが守られ、インターネットなしで使えます。ただし、オンラインのAIより賢くなく、高性能なコンピューターが必要です。

## コンピューターの性能は足りているか {#is-your-computer-powerful-enough}

- **Mac**：メモリを多く積んだApple Silicon
  Mac（M1以降）。メモリが多いほど、大きく賢いモデルを動かせます。
- **Windows
  PC**：強力なNvidiaのグラフィックカード。ビデオメモリは8GBが最低限で、小さなモデルしか動きません。16GB以上が望ましく、24GB以上あれば最大級のローカルモデルを動かせます。
- **よくわからない、または普通のノートパソコンの場合**：AIの[サブスクリプション](/installation#option-1-use-your-subscription)があればそれを使うか、[AIルーター](./ai-routers#openrouter)を使ってください。

## アプリを選ぶ {#pick-an-app}

**まずはUnslothから**。モデルを探して動かせるマウス操作のアプリで、改良が速く、モデルを高速に動かせます。使い方は2通りあります。

- [**Producer Pal内蔵のチャットウィンドウで使う**](./local-ai#unsloth)：Unslothがモデルを動かし、ほかのすべての方法と同じウィンドウでチャットします。
- [**Unsloth自身のチャットウィンドウで使う**](./unsloth)：Producer
  PalをMCPサーバーとしてUnslothに追加します。設定は少し増えますが、すべてが1つのアプリで完結します。

[**Ollama**](./local-ai#ollama)も簡単です。コマンド1つでモデルをダウンロードし、Producer
Pal内蔵のチャットウィンドウでチャットします。

**Bionic / LM Studio**もマウス操作のアプリで、同じく2通りの使い方があります。

- [**Producer Pal内蔵のチャットウィンドウで使う**](./local-ai#bionic-lm-studio)：Bionicがモデルを動かし、ほかのすべての方法と同じウィンドウでチャットします。
- [**Bionic自身のチャットウィンドウで使う**](./bionic)：Producer
  Palを接続アプリとしてBionicに追加します。設定は少し増えますが、すべてが1つのアプリで完結します。

## 期待できること {#what-to-expect}

ローカルAIは、クリップの作成、再生と停止、基本的な編集といった簡単な作業は得意です。長いアレンジメントや繊細な音楽的判断は苦手です。
