---
sourceHash: "fdf094110cd12fe0"
---

Unslothの**Auto**のコンテキストは、空いているメモリに収まるようにモデルを読み込むもので、ほとんどの環境ではこれで問題ありません。Producer
Palに必要なコンテキストは、small model
modeでは16k（16000）、それを使わない場合は高性能なコンピューターで48k以上です。Autoがこれより少ない場合（Unslothのチャットの右上にあるメーターに`1.6k / 13.1k`のように表示されます）、モデル選択画面でモデルの横にある歯車（**Load
settings**）をクリックします：

<img src="/img/unsloth-model-load-settings.png" alt="Unslothのモデル選択画面にあるモデルのLoad settings" width="450"/>

**Context**を設定し、**Load
model**をクリックします。Autoより大きくすると、コンピューターのメモリが足りなくなった場合にモデルが大幅に遅くなることがあります：

<img src="/img/unsloth-16k-context.png" alt="Unslothの実行設定でContextを16000に設定した状態" width="400"/>
