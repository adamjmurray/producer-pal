---
description:
  "Unsloth、Ollama、Bionic / LM Studioを設定して、Producer
  Pal内蔵のチャットUIでローカルAIを動かします。Ableton
  Liveで無料、プライベート、オフラインのAI音楽制作。"
outline: [2, 3]
sourceHash: "66a9fa00c8399632"
---

# ローカルAI {#local-ai}

AIを自分のコンピューターで動かし、Producer
Pal内蔵のチャットウィンドウで会話します。無料、プライベート、オフラインですが、オンラインのAIほど賢くはありません。動かせるアプリは3つあります：[Unsloth](#unsloth)（推奨）、[Ollama](#ollama)、[Bionic / LM Studio](#bionic-lm-studio)。[その他のローカルサーバー](#other-local-servers)も使えます。

<!--@include: ../_partials/local-ai-warning.md-->

## 必要なもの {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Max for Liveデバイスをインストールする {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. ローカルAIアプリを設定する {#_2-set-up-a-local-ai-app}

1つ選んでください。

### Unsloth（推奨） {#unsloth}

まだデバイスをインストールしていない場合は、先に[手順1](#_1-install-the-max-for-live-device)を行ってください。

Unsloth自体のチャットウィンドウを使いたい場合は、[デスクトップアプリとしてのUnsloth](./unsloth)を参照してください。

1. [Unsloth Desktop](https://unsloth.ai/docs/desktop)（無料）をダウンロードしてインストールします。
2. **Model
   hub**で、ツールに対応したモデルをダウンロードします。コンピューターが対応できるなら、Qwen
   3.8 Flash Next、Qwen 4、Inkling 2
   Miniが最も適しています。Qwen、Gemma、Mistralの小さいバージョンも使えます。Unslothがお使いのコンピューターに勧めるサイズを選んでください。
3. モデルを読み込みます：Unslothのチャットボックスにあるモデル選択でモデルを選びます。（または、Settings
   &rarr; **API & Deploy**で**Model auto-switch**をオンにすると、Producer
   Palで選んだモデルが自動で読み込まれます。）

<!--@include: ../_partials/unsloth-context.md-->

4. UnslothはAPIキーのないリクエストを拒否するので、APIキーを作成します。左下のアバターをクリックし、**Settings**
   &rarr; **API & Deploy**を開きます。**Token
   name**に`Producer Pal`などと入力し、**Create token**をクリックします：

   <img src="/img/unsloth-api-tokens.png" alt="Unslothでアクセストークンを作成している画面" width="650"/>

   **Inference only**を選びます。Producer
   Palが行うのはチャットとモデルの一覧取得だけです。キーはすぐにコピーしてください。Unslothは一度しか表示しません：

   <img src="/img/unsloth-api-token.png" alt="Unslothで一度だけ表示される、新しいInference onlyのアクセストークン" width="650"/>

5. 手順4で使う設定：
   - Provider：**Unsloth (local)**
   - Unsloth API Key：コピーしたキー
   - URL：`http://localhost:8888`のままにします
   - Model：読み込んだモデルを選びます（「loaded」と表示されています）

<img src="/img/producer-pal-chat-settings-connection-unsloth.png" alt="Unslothの設定" width="500"/>

### Ollama {#ollama}

まだデバイスをインストールしていない場合は、先に[手順1](#_1-install-the-max-for-live-device)を行ってください。

1. [Ollama](https://ollama.com/download)をダウンロードしてインストールします。
2. 他のアプリを操作できるモデル（Ollamaではこれを「tools」と呼びます）をダウンロードします。たとえば`qwen3.8`、`inkling-2-mini`、`gemma4`、`muse-glimmer`、`mistral-small3.2`などです。ターミナル（Mac）またはコマンドプロンプト（Windows）を開き、次のように入力してEnterキーを押します：

   ```
   ollama pull qwen3.8
   ```

   名前を変えれば別のモデルを取得できます。コンピューターが対応できるなら、モデルは大きいバージョンほど賢くなります。[ツールに対応したモデル](https://ollama.com/search?c=tools)をほかにも探せます。

3. Ollamaアプリの設定を開き、**Context length**を**16k以上**にします。Producer
   Palの指示はデフォルトの長さに収まらず、指示がないとAIはProducer
   Palを使えません。（アプリを使わずにOllamaを動かしている場合は、代わりに`OLLAMA_CONTEXT_LENGTH=16384`を設定してください。）
4. 手順4で使う設定：
   - Provider：**Ollama (local)**
   - URL：`http://localhost:11434`のままにします（Ollamaを別のコンピューターで動かす場合は、[ユーザーガイド](/guide/chat-ui#local-ai-settings-ollama-bionic)を参照してください）
   - Model：ダウンロードしたモデルを選びます（例：`qwen3.8`）

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Ollamaの設定" width="500"/>

### Bionic / LM Studio {#bionic-lm-studio}

まだデバイスをインストールしていない場合は、先に[手順1](#_1-install-the-max-for-live-device)を行ってください。

ここではBionicについて説明します。以前のLM
Studioアプリも使えます。メニューは異なりますが、設定は同じです。Bionic自体のチャットウィンドウを使いたい場合は、[デスクトップアプリとしてのBionic / LM Studio](./bionic)を参照してください。

1. [Bionic](https://lmstudio.ai/bionic)をインストールします（無料、アカウント不要）。
2. Settings &rarr;
   Exploreでモデルをダウンロードします。たとえばQwen、Inkling、Gemma、Mistral、Nemotronの最近のバージョンなどです。ツールに対応している必要があります。Settings
   &rarr; Libraryで、対応しているモデルにはハンマーのアイコンが付いています：

   <img src="/img/bionic-tool-icon.png" alt="ハンマーのアイコンはツールに対応したモデルを示す" width="400"/>

3. Settings &rarr; Local Model APIを開き、**Local API
   server**（オンにすると「Running」と表示されます）と**CORS**（ウェブブラウザがBionicとやり取りできるようにします）をオンにします。ついでに**Base
   URL**をコピーしておきます（デフォルトは`http://localhost:1234/v1`）：

   ![BionicのLocal Model API設定](/img/bionic-server-settings.png)

4. **Just-in-time model
   loading**をオンにするか、先にBionicでモデルと軽くチャットして読み込んでおきます。モデルの**context
   lengthを16k（16000）以上**に設定します。読み込まれたモデルはSettings &rarr;
   Loaded Instancesに表示されます：

   ![Bionicで読み込まれたモデルのインスタンス](/img/bionic-loaded-instances.png)

5. 手順4で使う設定：
   - Provider：**Bionic / LM Studio (local)**
   - URL：コピーしたBase URL
   - Model：ツールに対応したモデルを選びます。たとえば`qwen/qwen3.8-27b`、`thinkingmachines/inkling-2-mini`、`google/gemma-4-e4b`、`mistralai/devstral-small-2-2512`、`zai-org/glm-4.7-flash`などです

### その他のローカルサーバー {#other-local-servers}

OpenAI互換のAPIでモデルを動かすアプリなら、ほかのものも使えます。「**Custom
(OpenAI-compatible)**」プロバイダーを選び、そのアプリのURLとモデル名を入力してください。[その他のサービス](./api-keys#custom-providers)を参照してください。

## 3. Small Model Modeをオンにする（推奨） {#_3-turn-on-small-model-mode-recommended}

<!--@include: ../_partials/small-model-mode.md-->

## 4. 接続する {#_4-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/check-it-works.md-->

## ヒント {#tips}

<!--@include: ../_partials/local-model-tips.md-->

## トラブルシューティング {#troubleshooting}

- **`<|tool_call_start|>...`のような崩れた文字が出る、またはAbletonに接続できないと言われる**：モデルがツールを使えません。別のモデルを選んでください。Ollamaなら[ツール対応の一覧](https://ollama.com/search?c=tools)から、Bionicならハンマーのアイコンが付いたものを選びます。
- **チャットでモデルが読み込まれていないと表示される（Bionic）**：先にBionicでモデルを読み込むか、Settings
  &rarr; Local Model APIで**Just-in-time model loading**をオンにしてください。
- **チャットでモデルが読み込まれていないと表示される（Unsloth）**：先にUnslothでモデルを読み込むか、Settings
  &rarr; **API & Deploy**で**Model auto-switch**をオンにしてください。
- **UnslothでTest Connectionが「Invalid API
  key」と表示する**：Unslothの**Settings** &rarr; **API &
  Deploy**で新しいキーを作成し、貼り付け直してください。無効にしたキーは使えなくなります。
- **ダウンロードしたのに、Ollamaがモデルがインストールされていないと言う**：コロンの後ろも含めた完全な名前を入力してください（例：`muse-glimmer:30b-mlx`）。ターミナルで`ollama list`と入力すると、正確な名前を確認できます。
- **Bionicのサーバーの動作がおかしい**：Settings &rarr; Local Model
  APIで**Verbose logs**をオンにし、同じページの**Server
  logs**を確認してください。
- **最初の返答が遅い**：これは正常です。同じチャットでの2回目以降の返答は、たいていずっと速くなります。

その他の問題については、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
