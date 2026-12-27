---
description:
  Bionic / LM StudioのチャットウィンドウからオフラインでAbleton
  Liveを操作。ツール対応のローカルモデルを選び、Producer
  Palを追加して調整します。
sourceHash: "b25ad6bbac9d785a"
---

# Bionic / LM Studio {#bionic-lm-studio}

Bionic / LM StudioでProducer Palを完全にオフラインで動かせます。Bionic / LM
Studioは、AIモデルをダウンロードして自分のコンピューター上で動かす無料のアプリで、独自のチャットウィンドウを備えています。Producer
Palのチャットウィンドウを使いたい場合は、[組み込みチャットUIでのBionic / LM Studio](./local-ai#bionic-lm-studio)を参照してください。

<!--@include: ../_partials/local-app-warning.md-->

このガイドはBionic向けです。旧来のLM Studioアプリでも動作します。LM
Studio自身のMCPセットアップ手順に従い、同じ設定を使ってください。

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Bionic](https://lmstudio.ai/bionic)
- [Node.js 20+](https://nodejs.org/en/download)

Bionicは無料で、コンピューター上でモデルを動かすのも無料です。LM
Studioのアカウントは不要です。

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. 対応モデルをインストールする {#_1-install-a-compatible-model}

BionicのSettings &rarr;
Exploreでモデルをダウンロードします。たとえばQwen、Inkling、Gemma、Mistral、Nemotronの最近のバージョンです。コンピューターが対応できるなら、モデルの大きいバリアントを使ってください。

モデルはツールに対応している必要があります。ダウンロードしたモデルはSettings
&rarr;
Libraryに一覧表示され、対応しているモデルにはハンマーのアイコンが付いています：

<img src="/img/bionic-tool-icon.png" alt="ハンマーのアイコンはツールに対応したモデルを示します" width="400"/>

### 2. BionicにProducer Palを追加する {#_2-add-producer-pal-to-bionic}

Settings &rarr; Connected Appsを開き、**Manual MCP server setup**の下にある「+
Add custom MCP」をクリックします：

<img src="/img/bionic-connected-apps.png" alt="BionicのConnected Apps設定" width="650"/>

次のように入力します：

- **Name:** `Producer Pal`
- **Connection:** **On this computer**
- **Command:** `npx`
- **Show advanced options**をオンにし、**+ Add
  argument**で`-y`と`producer-pal@latest`を2つの別々の引数として追加します

<img src="/img/bionic-mcp-server-setup.png" alt="BionicでProducer PalをカスタムMCPサーバーとして追加" width="650"/>

この方法なら、BionicをLiveより先に起動でき、Liveやデバイスが動いていないときはそれを知らせてくれます。

**Add MCP**をクリックします。Producer
Palが接続済みと表示され、ツールが使える状態になるはずです：

<img src="/img/bionic-mcp-server-connected.png" alt="BionicでProducer Palが接続された状態" width="650"/>

::: warning MCP設定を変えたらBionicを再起動する

サーバーの追加や引数の編集は、アプリを再起動するまで反映されないことがあります。

:::

### 3. Producer Palを使い始める {#_3-start-using-producer-pal}

Bionicはローカルフォルダーに紐づいたプロジェクト内で動作するため、会話を始める前に**New
Project**でプロジェクトを作成してください。Producer
Palのセッションには空のフォルダーをおすすめします。よく使うワークフローの指示や、好みの音楽スタイルや制作テクニックの詳細など、参考資料を自由に入れておいてかまいません。

Liveを開いた状態で会話を始め、「connect to ableton」と言います。

<!--@include: ../_partials/setup-by-ai-finish.md-->

<img src="/img/bionic-success.png" alt="BionicがProducer Palに正常に接続された状態" width="700"/>

### 4. モデルに合わせて調整する（推奨） {#_4-tune-it-for-your-model-recommended}

**この作業はステップ3の後**、デバイスがLiveセットに入ってから行ってください。スモールモデルモードでは、Producer
Palをセットアップするツールが非表示になります。

Bionicにはツールを選ぶ機能がないため、Producer
Palが提供するものを絞り込めるのはMCPサーバーの引数だけです。そして小さいモデルは、ツールの一覧が短いほうがずっとうまく動きます。同じ引数で、ローカルモデルがProducer
Palを扱いやすくなる設定もオンにできます：

<!--@include: ../_partials/small-model-flags.md-->

Settings &rarr; Connected
Appsでサーバーを編集し、これらを引数として1つずつ別のフィールドに追加します。フラグとその値は2つの別々の引数です：

<img src="/img/bionic-mcp-server-settings.png" alt="Bionicで小さいローカルモデル向けに設定したProducer Pal" width="650"/>

<!--@include: ../_partials/toolset-tip.md-->

<!--@include: ../_partials/small-model-device-wide.md-->

<!--@include: ../_partials/check-it-works.md-->

## ローカルモデルのヒント {#local-model-tips}

<!--@include: ../_partials/local-model-tips.md-->

### 上級者向けのヒント {#advanced-tips}

- **Connection**を**Web
  address**にしてURLを`http://localhost:3350/mcp`にすると、`npx`を使わずに済みます。その場合、Bionicが接続する前にLiveとデバイスが動いている必要があり（デバイスは自分でインストールします）、自動では再接続しません。
- 機能が足りないと感じたら、`--tools`にツールを戻してください。ツールを1つ追加するごとに、すべての会話で容量を消費します。
- 2回目以降のメッセージは、最初のメッセージより速いことがよくあります。モデルが前のターンの処理を再利用するためです。
- ローカルネットワーク上の別のコンピューターでAbleton
  Liveを動かせます（デバイスのSetupタブで**Remote Control**をオンにします）。
- GGUFモデルでは、実験的なFlash
  Attention設定を試し、K/Vキャッシュのクオンタイズを
  Q8またはQ4に設定してみてください。
- さらに進めるなら、モデルに合わせて[Producer PalのSkillsをカスタマイズ](/guide/customizing-skills)してください。うまく動く構成が見つかったら、[GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions)で共有してください。

## トラブルシューティング {#troubleshooting}

うまく動かない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
