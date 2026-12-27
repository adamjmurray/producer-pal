---
description:
  "Unslothのチャット画面から、オフラインでAbleton
  Liveを操作。ローカルモデルをダウンロードし、Producer
  PalをMCPサーバーとして追加して、小さなモデル向けに調整します。"
sourceHash: "6b3efaef34440788"
---

# Unsloth {#unsloth}

Unslothを使えば、Producer
Palを完全にオフラインで動かせます。Unslothは、自分のコンピューターでAIモデルをダウンロードして実行できる無料のアプリで、独自のチャット画面を備えています。Producer
Palのチャット画面を使いたい場合は、[組み込みチャットUIでUnslothを使う](./local-ai#unsloth)を参照してください。

<!--@include: ../_partials/local-app-warning.md-->

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Unsloth Desktop](https://unsloth.ai/docs/desktop)
- [Node.js 20+](https://nodejs.org/en/download)

Unslothは無料で、自分のコンピューターでモデルを動かすのも無料です。

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. 対応モデルをインストール {#_1-install-a-compatible-model}

Unslothの**Model
hub**で、ツールに対応したモデルをダウンロードします。コンピューターの性能が足りるなら、Qwen
3.8 Flash Next、Qwen 4、Inkling 2
Miniが最もよく動きます。Qwen、Gemma、Mistralの小さめのバージョンも使えます。サイズは、Unslothがお使いのコンピューターに勧めるものを選んでください。

### 2. Producer PalをUnslothに追加 {#_2-add-producer-pal-to-unsloth}

チャットボックスで、**+** &rarr; **More** &rarr;
**MCP**をクリックします。チャットボックスに**MCP**ボタンが表示されます：

<img src="/img/unsloth-enable-mcp-servers.png" alt="UnslothのチャットボックスでMCPをオンにする" width="450"/>

**MCP** &rarr; **Manage MCP servers**をクリックし、**Add
server**をクリックします：

<img src="/img/unsloth-manage-mcp-servers.png" alt="UnslothのManage MCP servers" width="550"/>

次のように入力します：

- **Display name**：`Producer Pal`
- **Executable**：`npx`
- **Arguments**：**Add
  argument**を使って、`-y`と`producer-pal@latest`を2つの別々の引数として追加

<img src="/img/unsloth-add-mcp-server.png" alt="UnslothでProducer PalをMCPサーバーとして追加する" width="450"/>

この方法なら、UnslothをLiveより先に起動でき、Liveやデバイスが動いていないときはそのことを知らせてくれます。

**Test connection**をクリックしてから、**Add server**をクリックします。Producer
Palがオンの状態でリストに表示されます：

<img src="/img/unsloth-mcp-server-list.png" alt="UnslothのMCPサーバーリストに表示されたProducer Pal" width="450"/>

リストを閉じ、もう一度**MCP**をクリックして**Producer
Pal**にチェックを入れます：

<img src="/img/unsloth-enable-producer-pal-mcp.png" alt="UnslothのMCPメニューでProducer Palにチェックを入れた状態" width="550"/>

::: warning 重要：Skillsを通す

Unslothは、ツールの結果のうち最初の16,000文字しかAIに見せません。接続するとProducer
PalのSkillsが読み込まれますが、これはそれより長いため、AIはその大部分を見落とします。Unslothの**Settings**
&rarr; **Chat**を開き、**Tool output length**を**128,000**に設定してください：

<img src="/img/unsloth-tool-output-length.png" alt="Unslothのチャット設定でTool output lengthを128,000に設定した状態" width="650"/>

:::

::: tip Remote accessまたはLAN accessをオンにしている場合

その場合、Unslothは`npx`を起動しません。先にデバイスを入れたLiveを起動し、代わりに`http://localhost:3350/mcp`をサーバーのURLとして追加してください。

:::

### 3. Producer Palを使い始める {#_3-start-using-producer-pal}

チャットボックスのモデル選択で、使うモデルを読み込みます。

<!--@include: ../_partials/unsloth-context.md-->

Liveを開いた状態で会話を始め、「connect to ableton」と入力します。

Unslothはツールを呼び出すたびに確認を求めます。**Always
allow**をクリックすると、そのツールについては確認されなくなります：

<img src="/img/unsloth-mcp-permissions.png" alt="UnslothがProducer Palのツール呼び出しの許可を求めている画面" width="550"/>

確認をまったく求めないようにするには、チャットボックスの承認ボタン（盾のアイコン、ウィンドウが広い場合は**Ask
for approval**）をクリックし、**Run
Automatically**を選びます。これはすべてのツールに適用されるため、ほかのツールが確認なしで害を及ぼすおそれがない場合にだけ使ってください。

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/unsloth-connected.png" alt="Producer Palに接続したUnsloth" width="650"/>

### 4. モデルに合わせて調整（推奨） {#_4-tune-it-for-your-model-recommended}

**ステップ3が終わってから行ってください**。つまり、デバイスがLiveセットに入ってからです。スモールモデルモードでは、Producer
Palをセットアップするツールが表示されなくなります。

小さなモデルは、ツールの数が少なく、ツールが単純なほうがずっとうまく動きます。また、これらの設定により、小さなコンテキストウィンドウにも余裕ができます。Qwen
3.8 Flash Next、Qwen 4、Inkling 2
Miniのような大きなモデルを動かせるコンピューターなら、この手順は飛ばしてください。そうしたモデルは、この設定がないほうがよく動きます。

**MCP** &rarr; **Manage MCP servers**でProducer
Palを編集し、次の引数を1つずつ別の欄に追加します（フラグとその値は2つの別々の引数です）：

<!--@include: ../_partials/small-model-flags.md-->

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## ローカルモデルのヒント {#local-model-tips}

<!--@include: ../_partials/local-model-tips.md-->

## トラブルシューティング {#troubleshooting}

- **モデルは応答するのにProducer
  Palを使わない**：チャットボックスの**MCP**で**Producer
  Pal**にチェックが入っているか、**Manage MCP
  servers**でそのスイッチがオンになっているか、モデルがツールに対応しているかを確認してください。

うまくいかない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
