---
title: ツールのタイムアウト
description:
  Producer
  Palがツール呼び出しを実行できる時間、~/.producer-pal/settings.jsonでの変更方法、MCPクライアントで上限を引き上げる方法。
sourceHash: "f828f76e2f52ddf9"
---

# ツールのタイムアウト {#tool-timeouts}

時間切れになったツール呼び出しは途中で止まり、完了した内容を報告します。大きな編集が時間切れになる場合(たとえば遅いコンピューターで)、時間を延ばせます。

## Producer Palの設定 {#producer-pal-s-settings}

タイムアウトはこのコンピューターごとに`~/.producer-pal/settings.json`に保存されます。テキストエディタでファイルを開くか、なければ作成してください。すでに書かれている他の内容はそのまま残します:

```json
{
  "mcpTimeoutSeconds": 58,
  "builtInTimeoutSeconds": 120
}
```

| 設定                    | 対象                                                                    | デフォルト | 範囲  |
| ----------------------- | ----------------------------------------------------------------------- | ---------- | ----- |
| `mcpTimeoutSeconds`     | MCPで接続したアプリ(Claude DesktopやCodexなど)                          | 58         | 1-120 |
| `builtInTimeoutSeconds` | [チャットUI](/guide/chat-ui)、音声チャット、[REST API](/guide/rest-api) | 120        | 1-120 |

変更を反映するには、デバイスの**Setup**タブで**Stop**、続いて**Start**をクリックします。使えない値はMaxコンソールに報告されます。

Liveへの変更は1つずつ実行されるため、1つの長い呼び出しがProducer
Palに接続している他のアプリを待たせることがあります。

## MCPクライアント {#mcp-clients}

多くのMCPクライアントは、ツール呼び出しを60秒で打ち切ります。クライアントが先に打ち切ると、Producer
Palが返す途中までの結果は失われ、Liveではまだ変更が続いている場合があります。そのため`mcpTimeoutSeconds`はデフォルトで58になっています。60を超えると、Producer
PalはMaxコンソールに警告を表示します。

クライアントがもっと長く待てる場合にだけ引き上げてください。クライアントの上限は`mcpTimeoutSeconds`より少し高く設定します。以下の例では、最大の120秒に十分な130秒を使っています。

`npx producer-pal`またはClaude
Desktop拡張機能で接続している場合は、60を超える前に2.7.0以降に更新してください。古いバージョンは最大でも65秒で待つのをやめます。

### Claude Code {#claude-code}

HTTP経由の場合、Claude Codeはデフォルトで応答を60秒待ちます。MCP設定のProducer
Palのエントリに、ミリ秒単位で`timeout`を追加します:

```json
{
  "mcpServers": {
    "producer-pal": {
      "type": "http",
      "url": "http://localhost:3350/mcp",
      "timeout": 130000
    }
  }
}
```

`npx producer-pal`の場合は、`MCP_TOOL_TIMEOUT`環境変数を設定していない限り変更は不要です。この変数はすべてのサーバーのツール呼び出しをミリ秒単位で制限し、`timeout`がそれより優先されます。([Claude Codeのドキュメント](https://code.claude.com/docs/en/mcp))

### Codex CLIとChatGPTアプリ {#codex-cli-and-the-chatgpt-app}

デフォルトは60秒です。どちらも`~/.codex/config.toml`を読み込みます。Producer
Palのエントリに`tool_timeout_sec`を追加します:

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([Codexのドキュメント](https://learn.chatgpt.com/docs/extend/mcp))

### Mistral Vibe {#mistral-vibe}

デフォルトは60秒です。`~/.vibe/config.toml`のProducer
Palのエントリに`tool_timeout_sec`を追加します:

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "stdio"
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([Mistral Vibeのドキュメント](https://docs.mistral.ai/vibe/code/cli/mcp-servers))

### Google Antigravity {#google-antigravity}

変更は不要です。デフォルトはツール呼び出し1回あたり180秒です。`mcp_config.json`のProducer
Palのエントリに`timeoutSeconds`を設定する場合は、`mcpTimeoutSeconds`より大きくしてください。([Antigravityのドキュメント](https://antigravity.google/docs/mcp))

### Gemini CLI {#gemini-cli}

変更は不要です。デフォルトはツール呼び出し1回あたり10分です。`settings.json`のProducer
Palのエントリに`timeout`(ミリ秒単位)を設定する場合は、`mcpTimeoutSeconds`より大きくしてください。([Gemini CLIのドキュメント](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md))

### その他のクライアント {#other-clients}

お使いのクライアントが載っていない場合は、そのクライアント自身のドキュメントにツールのタイムアウトを引き上げる方法が書かれていない限り、`mcpTimeoutSeconds`は58のままにしてください。
