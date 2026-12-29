---
description:
  "Ableton LiveのProducer Pal Max for
  Liveデバイスの各コントロールを解説します。Mainタブから、プロジェクトコンテキスト、サーバー、記法の設定まで。"
sourceHash: "e066772f1c0ebedf"
---

# Max for Liveデバイス {#max-for-live-device}

Producer Palデバイスは、Ableton LiveをAIに接続するMax for
LiveのMIDIエフェクトです。AIにLive APIへのインターフェースを提供します。

## Mainタブ {#main-tab}

<img src="/img/device-main-tab.png" alt="Mainタブ" width="500"/>

- **Version** - 現在のバージョン番号
- **ステータス表示** - 「Producer Pal Running」（緑）、「Producer Pal
  Stopped」（黒）、または起動時に問題が発生した場合は「Producer Pal
  Error」（赤）を表示します。
- **Docs** - このドキュメントサイトへのリンク
- **Open Chat UI** -
  内蔵のチャットUIをデフォルトのウェブブラウザで開きます。**Remote
  Control**（Setupタブ）をオンにすると、ネットワーク上の他のコンピューターからもアクセスでき、[スマートフォンからのアクセス](/installation/remote-access#chat-from-a-phone-or-another-computer)に使えます。
- **Finish installation…** - ユーザーライブラリにあるデバイスのコピー、Remote
  Script、またはコンパニオンデバイスが見つからないか古い場合に表示されます。チャットUIの[Installation](/guide/chat-ui#installation)タブを開きます。**Update
  available**が表示されている間は非表示になります。
- **Update available** -
  新しいリリースがあります。「**×**」を押すと、そのバージョンについては非表示になります（チャットUIの「**(update)**」の横にある「**×**」と同じです）。

「Producer Pal
Error」が表示された場合は、デバイス右上の三点メニューをクリックして「Open Max
Window」を選び、必要に応じて下にスクロールしてエラーメッセージを探してください。

![起動エラーの例](/img/producer-pal-startup-error.png)

## Contextタブ {#context-tab}

<img src="/img/device-context-tab.png" alt="Contextタブ" width="500"/>

Contextタブには**プロジェクトコンテキスト**を保存します。これはこのLiveセットについてのメモ（ジャンル、構成、トラックの配置、AIに守ってほしいルールなど）で、すべての会話に含まれます。このプロジェクトのProducer
Palデバイスに保存されるのでLiveセットと一緒に持ち運べ、Live
Projectフォルダ内のファイルにも同期されるので、デバイスを削除したりアップグレードしたりしても失われません。AIもこのメモを読んだり編集したりできます。

- **コンテキスト入力欄** - プロジェクト固有のメモや好み
- **Open Editor** - コンテキストエディタをウェブブラウザで大きな画面で開きます

メモの例：

- 「キック以外のドラムには常にベロシティの幅を持たせて」
- 「ときどき3連符のリズムを使って」
- 「1小節に1コードで、しっかりしたハーモニーにして」

AIにプロジェクトコンテキストを読ませたくない場合は、入力欄を空にしてください。AIに書き込ませたくない場合は、Contextツールをオフにしてください。内蔵の[チャットUI](/guide/chat-ui)では、Tools設定の**Context**チェックボックスです。他のMCPクライアントには、それぞれツールを無効にする方法があります。

::: tip プロジェクトコンテキストはいくつかある層の1つ

プロジェクトコンテキストはこのLiveセットに保存されます。一方、**グローバルコンテキスト**（すべてのプロジェクトに共通するメモ）と**メモリ**（作業中にAIがあなたについて記録する事実）は、あなたのコンピューターに保存されます。3つともコンテキストエディタで編集でき、これは**Open
Editor**ボタンで開くものと同じです。[Context & Memory](/guide/context)を参照してください。

:::

## Setupタブ {#setup-tab}

<img src="/img/device-setup-tab.png" alt="Setupタブ" width="500"/>

### サーバー {#server}

- **ステータスランプ** - サーバーの実行中は緑
- **Start/Stop** - AIをLiveに接続するサーバーを操作します
- **Port** -
  接続用のネットワークポート（デフォルト：3350。他のアプリがこのポートを使っている場合のみ変更してください）。変更した場合は、クライアントも新しいポートに向けてください。ドキュメントに`http://localhost:3350`とある箇所では新しいURLを直接使い、`npx producer-pal`ブリッジでは環境変数`MCP_SERVER_ORIGIN`を設定します（例：`MCP_SERVER_ORIGIN=http://127.0.0.1:3400`）。この変数のデフォルトは`http://127.0.0.1:3350`です。
- **Sample Audio** - デフォルトはオフです。Producer
  Palに接続したAIアプリが、オーディオクリップの元ファイルを要求できるようになります。まだそれを聴けるアプリやモデルはわずかです。[Sample audio](/features/tools#sample-audio)を参照してください。Liveセットではなく、このコンピューターに保存されます。チャットUIにも同じ設定があります（Settings
  → Tools → Send sample audio to MCP clients）。

### グローバル {#global}

これらの設定はLiveセットではなく、このコンピューターに保存されます。

- **Installation Settings** - チャットUIのSettings →
  Installationを開きます。ここでデバイスとRemote
  Scriptをインストールまたはアップデートできます。[Installation](/guide/chat-ui#installation)を参照してください。
- **Remote Control** -
  デフォルトはオフです。このコンピューターからのみ接続でき、このコンピューター上で動いている[ウェブトンネル](/installation/remote-access#web-tunnels)も引き続き使えます。オンにすると、ネットワーク上のスマートフォンや別のコンピューターから接続できます。そのネットワーク上の誰でもLiveを操作できるようになり、パスワードもないので、信頼できるネットワークでのみ使ってください。すぐに反映され、セットを開いてもオンになることはありません。チャットUIにも同じ設定があります（Settings
  → Installation → Remote
  Control）。チャットUIでは、このコンピューターの`localhost`でチャットUIを開いている場合にのみオンにできます。

### 動作 {#behavior}

これらの設定は1つの会話ではなくデバイスに属します。内蔵の[チャットUI](/guide/chat-ui)、外部のMCPクライアント、[REST API](/guide/rest-api)のいずれにも同じように適用されます。

- **Small Model Mode** -
  Unsloth、Ollama、Bionicなどのローカルモデルや小型モデル向けに、プロンプトのサイズを減らします
- **Notation** -
  AIがクリップのノートを読み書きする方法：[`barbeat`](/features/midi-notation#bar-beat)（デフォルト）、[`midi-json`](/features/midi-notation#midi-json)、または[`stark`](/features/midi-notation#stark)。それぞれの得意なことは[MIDI Notation](/features/midi-notation)を参照してください

AIは会話の最初に記法を教わるので、記法の切り替えが完全に反映されるのは**新しい会話**です。チャットUIですでに開いている会話は、古い記法で読み書きを続けます。デバイスの設定を使う他のAIアプリはすぐに切り替わりますが、AIが教わったのは古い記法なので、そちらでも新しい会話を始めてください。

### デバッグ {#debug}

診断用です。普段の使用には必要ありません。

- **Direct Live API** -
  オプトインの[Direct Live API](/features/tools#ppal-live-api)ツールを有効にします。AIが[Ableton Live Object Model](https://docs.cycling74.com/apiref/lom/)に直接アクセスできるようになり、スクリプト、デバッグ、Producer
  Palの専用ツールでは足りない部分の補完に使えます
- **JSON Output** - ツールの応答に生のJSONを表示します
- **Verbose Logs** - Maxコンソールに詳細なログを出力します
