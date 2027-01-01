# <sub><img src="https://producer-pal.org/producer-pal-logo.svg" height="40"/></sub> Producer Pal

Control Ableton Live with words. Producer Pal is an Ableton MCP server that
brings AI to Ableton Live, and works with Claude, Gemini, ChatGPT, local models
and more.

This package is the bridge MCP clients use to reach it. It also ships the
Producer Pal Max for Live device and installs it for you.

## Quick Start

Add this as the MCP server command in your AI app (see
[Configuration](#configuration)):

```bash
npx -y producer-pal@latest
```

Open Ableton Live and say **"connect to ableton"**. The first time, the AI sets
up Live for you:

1. It installs the Producer Pal remote script and device into your User Library.
2. You restart Live and choose **Producer Pal** as a Control Surface in
   **Settings → Tempo & MIDI**, with Input and Output left as **None**.
3. Tell the AI when you're done. It adds the device to your Live Set (it asks
   first).

Don't want to restart Live yet? Drag Producer Pal from your User Library
(**Presets → MIDI Effects → Max MIDI Effect**) onto a MIDI track instead.

## Requirements

- **[Ableton Live 12.3+](https://www.ableton.com/live/)** with
  [Max for Live](https://www.ableton.com/live/max-for-live/). Live 12.4 or later
  is recommended: a few features don't work on 12.3.
- **[Node.js 20+](https://nodejs.org/en/download)**. Codex needs 22+.

## No AI app?

Download
[`Producer_Pal.amxd`](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
and drop it on a MIDI track. It has a built-in chat that works with API keys and
local models, and a [REST API](https://producer-pal.org/guide/rest-api) that
anything able to make an HTTP request can use, with no AI at all.

## Configuration

Add Producer Pal to your MCP client's server configuration. The command is
`npx producer-pal@latest` with optional argument `-y` (for auto-install). Keep
the `@latest` — without it, `npx` runs any older global or project-local
`producer-pal` it finds instead of fetching the current one.

**Configuration examples:**

<details>
<summary>Claude Desktop</summary>

Edit `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS)
or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    }
  }
}
```

</details>

<details>
<summary>Claude Code</summary>

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

</details>

<details>
<summary>Antigravity CLI</summary>

```bash
agy mcp add producer-pal npx -y producer-pal@latest
```

</details>

<details>
<summary>Codex CLI</summary>

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

</details>

<details>
<summary>LM Studio</summary>

Edit Settings → Program → Integrations → `mcp.json`:

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest", "--small-model-mode"]
    }
  }
}
```

The `--small-model-mode` flag enables [small model mode](#cli-flags). See the
[LM Studio guide](https://producer-pal.org/installation/lm-studio) for details.

</details>

<details>
<summary>Cline (VS Code extension)</summary>

Edit `cline_mcp_settings.json`:

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    }
  }
}
```

</details>

<details>
<summary>Other MCP clients</summary>

Use the command `npx producer-pal@latest` with optional argument `-y` for
auto-install. Consult your client's documentation for MCP server configuration
syntax.

</details>

### CLI Flags

Full reference: https://producer-pal.org/guide/npx-cli

- `--tools <list>` - Keep only these tools in this client, dropping the rest.
  Takes tool names (`read-clip` or `ppal-read-clip`) and group names (`core`,
  `clip`, `read-only`, …), comma or space separated. Withholding a tool also
  drops the part of the skills that teaches it, so a narrow toolset makes every
  conversation cheaper. Per client — the chat UI and your other MCP clients keep
  the full toolset.
- `--disable-tools <list>` - The inverse: drop the tools you list, keep the
  rest.
- `--list-tools` - Print the group names and the tools available right now, then
  exit. Combine with the flags above to see what a session would really get.
- `-s` / `--small-model-mode` - Enable
  [small model mode](https://producer-pal.org/installation/lm-studio), which
  simplifies the tool interface for smaller LLMs.
- `-n` / `--notation <barbeat|midi-json|stark>` - Set the MIDI note notation the
  tools use (default: `barbeat`). When using a coding agent to **script or
  build** against Producer Pal (generating/parsing MIDI programmatically), pair
  `--notation midi-json` (notes as a JSON array) with `--format json`. For a
  normal music-making conversation, keep the default.
- `-f` / `--format <json|compact>` - Set the tool response format (default:
  `compact`, a token-optimized literal). `--format json` returns standard JSON
  that coding agents can parse with JSON tooling; keep the default `compact` for
  normal conversations to save tokens.
- `-l` / `--live-api` - Enable the opt-in Direct Live API tool
  (`ppal-live-api`), a low-level escape hatch for scripting and debugging
  directly against the Live Object Model. Not recommended as a default — the
  specialized tools are tuned for reliable results. The flag only ever _enables_
  the tool.
- `--sample-audio` - Let the AI ask for an audio clip's source file, sent as MCP
  audio. Only useful in a client that passes audio on to a model that can
  listen. The flag only ever _enables_ it.

Every setting rides along as a request header, so it applies to this bridge
alone: the chat UI and your other MCP clients keep their own settings.

### Environment Variables

Optional environment variables can be configured through your MCP client:

- `MCP_SERVER_ORIGIN` - URL for the Max for Live device (default:
  `http://127.0.0.1:3350`)
- `TOOLS` / `DISABLE_TOOLS` - Env forms of the `--tools` / `--disable-tools`
  flags.
- `SMALL_MODEL_MODE` - Enable small model mode. Env form of the
  `--small-model-mode` flag.
- `NOTATION` - MIDI note notation (`barbeat`, `midi-json`, or `stark`). Env form
  of the `--notation` flag.
- `FORMAT` - Tool response format (`json` or `compact`). Env form of the
  `--format` flag.
- `JSON_OUTPUT` - Boolean alias for `FORMAT` (`true` = json).
- `LIVE_API` - Enable the Direct Live API tool. Env form of the `--live-api`
  flag.
- `SAMPLE_AUDIO` - Let the AI ask for an audio clip's source file. Env form of
  the `--sample-audio` flag.

Unlike the flags, the boolean variables are three-state:
`SMALL_MODEL_MODE=false` actively turns the setting _off_ for this bridge, where
the flag can only turn it on. Leave one unset (or blank) to follow the device's
setting.

- `ENABLE_LOGGING` - Enable file logging (default: `false`)
- `VERBOSE_LOGGING` - Detailed debug logs (default: `false`)

Example with environment variables:

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"],
      "env": {
        "MCP_SERVER_ORIGIN": "http://127.0.0.1:3350",
        "ENABLE_LOGGING": "true"
      }
    }
  }
}
```

**Note for Claude Desktop users:** The
[`.mcpb` extension bundle](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)
provides an easier setup alternative to `npx producer-pal`.

## Documentation

For complete documentation, setup guides, and usage examples, visit:

**https://producer-pal.org**

Source code and development:

**https://github.com/adamjmurray/producer-pal**

## Support

- [Discussions](https://github.com/adamjmurray/producer-pal/discussions)
- [Issues](https://github.com/adamjmurray/producer-pal/issues)

## License

MIT - see
[LICENSE](https://github.com/adamjmurray/producer-pal/blob/main/LICENSE).

Upstream notices for the third-party code bundled into this package ship in its
`licenses/` folder.
