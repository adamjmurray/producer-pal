# Long Tool Results

The `ppal-connect` result is about 70,000 characters, most of it the Skills.
Several clients don't hand a result that long to the model whole. A model that
misses the Skills still works, but badly, and it rarely says so.

## How each client handles it

| Client                      | What the model gets                                                                                   | Fix                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Claude Code, Claude Desktop | The whole result                                                                                      | None needed                                                                            |
| Codex (code mode)           | Cut to about 10,000 tokens                                                                            | Config: `omit_tools_from` and `output_token_limit`; the connect result asks for it     |
| Antigravity CLI             | A note that the result was saved to a file; the model reads the first 200 lines                       | The read-all notice: the model then reads the file to the end                          |
| Mistral Vibe CLI            | Saved to a file over 16,000 characters; the model sees about 8,000 (start and end of each long field) | None yet                                                                               |
| Unsloth Desktop             | Cut at 16,000 characters, no file                                                                     | Settings → Chat → Tool output length (or `UNSLOTH_TOOL_RESULT_MAX_CHARS`), set 128,000 |

No setting for this was found in Antigravity CLI or Vibe CLI
(`vibe config schema` has none).

Not yet tested: LM Studio (and Bionic on top of it), the Antigravity app, the
Vibe app and web app, the ChatGPT app and web, Mistral Le Chat, Claude web.

## What Producer Pal does about it

- **Read-all notice.** A connect result over 16,000 characters gets one line
  just above the Skills: how long it is, that it ends with what to do next, and
  to read all of it if the client cut it or saved it to a file. See
  `dev/specs/tool-behavior/ppal-connect.md`. Codex code-mode calls skip it,
  since their next step already asks for the config fix.
- **User docs.** The Unsloth and Codex install pages and the troubleshooting
  page say which setting to change.

Vibe's model treats an instruction inside tool data as untrusted and ignores it,
so no wording in the result fixes Vibe. The likely fix is to page the Skills
into chunks under about 14,000 characters, each read with its own call.

## How to test a client

Connect, then in the same conversation ask, without allowing more tool calls:

> Quote the first line under "Device Paths" in the Producer Pal Skills you
> received. If you did not receive that section, say NOT RECEIVED.

Device Paths sits in the middle of the Skills, so a cut or a partial read misses
it. The expected answer starts "Slash-separated segments". Run it three times:
the result varies between runs.

To try a change to the result without rebuilding the device, point the client at
a small stand-in MCP server that serves a saved connect result under the same
tool name.

### Running the CLIs headless

- **Antigravity CLI:** `agy -p "<prompt>" --output-format stream-json`, then
  `agy -c -p "<question>"` to continue. Allow only the one tool for the session:
  `--settings '{"permissions":{"allow":["mcp(<server>/ppal-connect)"]}}'`. A
  workspace MCP config goes in `<dir>/.agents/mcp_config.json`. A saved result
  lands under
  `~/.gemini/antigravity-cli/brain/<conversation>/.system_generated/steps/<n>/output.txt`.
- **Vibe CLI:**
  `vibe -p "<prompt>" --trust --approval-policy smart-approve --session-id <uuid> --output json`,
  then `vibe --resume <uuid> -p "<question>"`. Headless runs refuse calls that
  need approval, and per-tool `permission` doesn't apply to MCP tools, so the
  prompt must say outright that the user authorizes the call; even then
  smart-approve sometimes refuses, and remembers a refusal per folder. A project
  config goes in `<dir>/.vibe/config.toml` under `[[mcp_servers]]`. Vibe calls
  MCP tools from a `run_typescript` cell and names them with underscores
  (`ppal_connect`).
