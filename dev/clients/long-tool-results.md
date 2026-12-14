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
| Mistral Vibe CLI            | Saved to a file over 16,000 characters; the model sees about 8,000 (start and end of each long field) | The result comes in parts that fit, one call each                                      |
| Unsloth Desktop             | Cut at 16,000 characters, no file                                                                     | Settings → Chat → Tool output length (or `UNSLOTH_TOOL_RESULT_MAX_CHARS`), set 128,000 |
| LM Studio, Bionic           | The whole result                                                                                      | None needed                                                                            |
| ChatGPT app (Work mode)     | Cut like Codex code mode: it calls from a code cell                                                   | None found: the Codex config does not stop it there                                    |

No setting for this exists in Antigravity CLI or Vibe CLI. Vibe's limit is a
constant in its source. Antigravity has an internal `mcp_max_output_bytes`, but
`--settings` refuses it and every likely spelling as an unknown setting.

Antigravity CLI reads the whole file at its default reasoning effort, but at low
effort it can stop after the first 50 to 100 lines.

The connect result only asks a Codex or ChatGPT app user for the config fix
through a portal that forwards the call's `_meta` (2.7.0 on).

In the ChatGPT app (Work mode, Codex 0.177.4) that config did not help: with
both settings in place, and the app and its background Codex server restarted,
the model still called from a code cell and saw about 10,000 tokens. Codex's
global `tool_output_token_limit` made no difference either. Codex CLI has code
mode off by default, so a pass there says nothing about the app.

Through a 2.7.0 portal the app's call is recognized as code mode, so the model
tells the user to add that same config, which does not help there. Nothing that
works in the app has been found.

A local model also loses the Skills when its context is too small to hold the
result. Measured in LM Studio on a 16k model, tool schemas included:

| Mode                                          | After connecting | One request added |
| --------------------------------------------- | ---------------- | ----------------- |
| Standard                                      | about 31,000     | not measured      |
| Small-model, every tool                       | about 10,000     | about 3,400       |
| Small-model, stark, `--tools core,clip,track` | about 6,200      | about 5,300       |

The request was one drum beat plus one bassline, one run each, so the last
column mostly shows how much the model thought.

The install pages ask for 48k in standard mode and 16k in small-model mode.

In Bionic the model sometimes makes its first connect a `versionCheck`, which
carries no Skills at all. That is the model's choice, not a cut.

Not yet tested: the Antigravity app, the Vibe app and web app, ChatGPT web,
Mistral Le Chat, Claude web.

## What Producer Pal does about it

- **Read-all notice.** A connect result over 16,000 characters gets one line
  just above the Skills: how long it is, that it ends with what to do next, and
  to read all of it if the client cut it or saved it to a file. See
  `dev/specs/tool-behavior/ppal-connect.md`. Codex code-mode calls skip it,
  since their next step already asks for the config fix.
- **User docs.** The Unsloth and Codex install pages and the troubleshooting
  page say which setting to change.

- **Parts for Vibe.** Vibe's model ignores an instruction to read the saved
  file, and a "next page" cue too once it has the Live Set overview: it reports
  the connection and stops. So a call from Vibe gets the Skills first, in parts
  that fit, and the overview only with the last one. The page number is a param
  the schema doesn't publish, so no other client pays for it. See
  `client-cuts/paged-connect.ts` and the connect spec.

A client we can't tell apart from the others gets no fix this way. The device
sees a User-Agent on a direct connection, and the MCP client name through a
portal.

## How to test a client

Connect, then in the same conversation ask, without allowing more tool calls:

> Quote the first line under "Device Paths" in the Producer Pal Skills you
> received. If you did not receive that section, say NOT RECEIVED.

Device Paths sits in the middle of the Skills, so a cut or a partial read misses
it. The expected answer starts "Slash-separated segments". Run it three times:
the result varies between runs. Small-model mode's Skills have no Device Paths
section, so test with it off.

The `connect-skills-received` eval scenario asks this of any model or agent CLI
(`scripts/eval -t connect-skills-received -m vibe/mistral-large-4 -r 3`), and
`e2e/webui/skills-received.spec.ts` asks it in the built-in chat.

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
