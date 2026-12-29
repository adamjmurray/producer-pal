---
translate: true
title: Tool Timeouts
description:
  How long Producer Pal lets a tool call run, how to change it in
  ~/.producer-pal/settings.json, and how to raise the limit in your MCP client.
---

# Tool Timeouts

A tool call that runs out of time stops early and reports what it finished. If
big edits run out of time, for example on a slow computer, you can give them
longer.

## Producer Pal's Settings

The timeouts are saved for this computer, in `~/.producer-pal/settings.json`.
Open the file in a text editor, or create it if it doesn't exist, and keep
anything else already in it:

```json
{
  "mcpTimeoutSeconds": 58,
  "builtInTimeoutSeconds": 120
}
```

| Setting                 | Applies to                                                                     | Default | Range |
| ----------------------- | ------------------------------------------------------------------------------ | ------- | ----- |
| `mcpTimeoutSeconds`     | Apps connected over MCP, like Claude Desktop or Codex                          | 58      | 1-120 |
| `builtInTimeoutSeconds` | The [Chat UI](/guide/chat-ui), voice chat, and the [REST API](/guide/rest-api) | 120     | 1-120 |

To apply a change, click **Stop** then **Start** on the device's **Setup** tab.
A value that can't be used is reported in the Max console.

Changes to Live run one at a time, so one long call can hold up other apps
connected to Producer Pal.

## MCP Clients

Many MCP clients give up on a tool call after 60 seconds. If the client gives up
first, you lose the partial results Producer Pal returns, and Live may still be
making changes. That is why `mcpTimeoutSeconds` is 58 by default. Above 60,
Producer Pal prints a warning in the Max console.

Only raise it if your client can wait longer. Set the client's limit a bit
higher than `mcpTimeoutSeconds`. The examples below use 130 seconds, enough for
the 120 second maximum.

If you connect through `npx producer-pal` or the Claude Desktop extension,
update it to 2.7.0 or later before going past 60: older versions stop waiting
after 65 seconds at most.

### Claude Code

Over HTTP, Claude Code waits 60 seconds for a response by default. Add a
`timeout`, in milliseconds, to Producer Pal's entry in your MCP configuration:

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

With `npx producer-pal` there is nothing to change, unless you set the
`MCP_TOOL_TIMEOUT` environment variable. It limits every server's tool calls, in
milliseconds, and `timeout` overrides it.
([Claude Code docs](https://code.claude.com/docs/en/mcp))

### Codex CLI and the ChatGPT App

The default is 60 seconds. Both read `~/.codex/config.toml`. Add
`tool_timeout_sec` to Producer Pal's entry:

```toml
[mcp_servers.producer-pal]
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([Codex docs](https://learn.chatgpt.com/docs/extend/mcp))

### Mistral Vibe

The default is 60 seconds. Add `tool_timeout_sec` to Producer Pal's entry in
`~/.vibe/config.toml`:

```toml
[[mcp_servers]]
name = "producer-pal"
transport = "stdio"
command = "npx"
args = ["-y", "producer-pal@latest"]
tool_timeout_sec = 130
```

([Mistral Vibe docs](https://docs.mistral.ai/vibe/code/cli/mcp-servers))

### Google Antigravity

Nothing to change: the default is 180 seconds per tool call. If you set
`timeoutSeconds` on Producer Pal's entry in `mcp_config.json`, keep it above
`mcpTimeoutSeconds`. ([Antigravity docs](https://antigravity.google/docs/mcp))

### Gemini CLI

Nothing to change: the default is 10 minutes per tool call. If you set `timeout`
(in milliseconds) on Producer Pal's entry in `settings.json`, keep it above
`mcpTimeoutSeconds`.
([Gemini CLI docs](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md))

### Other Clients

If your client isn't listed, leave `mcpTimeoutSeconds` at 58 unless its own
documentation says how to raise its tool timeout.
