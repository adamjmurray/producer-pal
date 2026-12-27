---
description:
  "Producer Palで任意のMCPクライアントをAbleton Liveに接続できます。npx
  producer-pal、ローカルHTTP、ウェブトンネルの3つの方法があります。Clineの設定例付き。"
sourceHash: "571c2ce6542d3f9b"
---

# その他のMCPクライアント {#other-mcp-clients}

Producer Palは、Model Context Protocol（MCP）に対応したどのLLMでも使えます。

Producer
PalのMCPサーバーに接続するには`npx producer-pal`を使います。フラグと環境変数の一覧は[`npx producer-pal`リファレンス](/guide/npx-cli)にあります。

## 必要なもの {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [MCP](https://modelcontextprotocol.io)に対応したAI
- [Node.js 20+](https://nodejs.org/en/download)（`npx producer-pal`で接続する場合（下記のオプションA）のみ必要です。オプションBとCでは不要です）

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. AIを設定する {#_1-configure-your-ai}

下記の[接続方法](#connection-methods)のいずれかで、AIがProducer
Palに接続するように設定します。

### 2. Producer Palを使い始める {#_2-start-using-producer-pal}

Liveを開いた状態で、「connect to ableton」と話しかけて会話を始めます。

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## 接続方法 {#connection-methods}

### オプションA：npxを使ったstdio経由のローカルMCP（推奨） {#option-a-local-mcp-via-stdio-with-npx-recommended}

起動順序を問わず、自動再接続にも対応します。LLMのMCPを次のように設定します：

```bash
npx -y producer-pal@latest
```

このオプションには[Node.js 20+](https://nodejs.org/en/download)が必要です。

::: details 小規模モデルやローカルモデルを使う場合

`--small-model-mode`フラグを追加すると[Small Model Mode](./bionic#_4-tune-it-for-your-model-recommended)が有効になり、小規模なLLM向けにツールのインターフェースが簡素化されます。この設定はこのクライアントにのみ適用され、デバイスは変更しません：

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--small-model-mode"]
}
```

:::

::: details 一部のツールだけが必要な場合

`--tools`で使いたいツールだけを残すか、`--disable-tools`で不要なツールを外します：

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
}
```

<!--@include: ../_partials/toolset-tip.md-->

:::

::: details 上級：Direct Live APIを有効にする

`--live-api`フラグを追加すると、オプトインの[Direct Live API](/features/tools#ppal-live-api)ツール（`ppal-live-api`）がこのクライアントでのみ有効になります。デバイスの**Setup**タブや他のクライアントには影響しません：

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--live-api"]
}
```

デフォルトでの使用はおすすめしません。専用ツールは確実な結果が出るように調整されていますが、生のLive
APIは低レベルで誤用しやすいためです。標準のツールでは足りないときに、独自の操作、連携、または[Live Object Model](https://docs.cycling74.com/apiref/lom/)に直接アクセスしてのデバッグに使ってください。このフラグはツールを*有効にする*だけで、デバイスでオンにした設定をオフにすることはありません。

:::

::: details 上級：AIにサンプルを聴かせる

使っているアプリが、音声を聴けるモデルにMCPのオーディオを渡せる場合は、`--sample-audio`を追加します。すると、AIがオーディオクリップの元ファイルを要求できるようになります。制限については[Sample audio](/features/tools#sample-audio)を参照してください。

:::

### オプションB：HTTP経由のローカルMCP {#option-b-local-mcp-via-http}

先にLiveでデバイスを動かしておく必要があり（上記を参照して自分でインストールしてください）、自動再接続はありません。次のURLを使います：

```
http://localhost:3350/mcp
```

HTTP接続では追加の設定が必要になることがあります。たとえば[Cline](https://cline.bot/)では、`url`とともに`"type": "streamableHttp"`を設定する必要があります（下記の例を参照）。

先にProducer Palを読み込んだAbleton
Liveを起動し忘れた場合は、AIアプリを再起動するか、MCPサーバーを更新する必要があるかもしれません。

### オプションC：HTTPトンネル経由のリモートMCP {#option-c-remote-mcp-via-http-tunnel}

先にLiveでデバイスを動かしておく必要があり（上記を参照して自分でインストールしてください）、自動再接続はありません。クラウドでホストされているLLMやリモートアクセス向けです：

1. [ウェブトンネル](./remote-access#web-tunnels)（CloudflareやPinggyなど）を設定します
2. 公開URLに`/mcp`を付けたものをLLMに設定します

## 例：Clineの設定 {#example-configuring-cline}

[Cline](https://cline.bot/)はAI用のIDEプラグインで、設定ファイル`cline_mcp_settings.json`でProducer
Palを使うように設定できます：

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    },
    // OR use HTTP:
    "producer-pal-http": {
      "type": "streamableHttp",
      "url": "http://localhost:3350/mcp"
    }
  }
}
```

Producer Palを設定したら、Producer
Palのツールを有効にした状態で新しいチャットを始め、「connect to
ableton」または「connect to ableton with your producer pal
tools」と話しかけて、ツールの使用を許可します：

![ClineでProducer Palを使う](/img/cline-success.png)

## トラブルシューティング {#troubleshooting}

うまく動かない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
