# Long Tool Results

The `ppal-connect` result is about 70,000 characters, most of it the Skills.
Several clients don't hand a result that long to the model whole. A model that
misses the Skills still works, but badly, and it rarely says so.

## How each client handles it

| Client                              | What the model gets                                                                                                   | Fix                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Claude Code, Claude Desktop         | The whole result                                                                                                      | None needed                                                                            |
| Codex CLI, ChatGPT app (Codex mode) | Cut to about 10,000 tokens, from a code cell and from a direct call alike                                             | The result comes in parts that fit, one call each                                      |
| Antigravity CLI                     | A note that the result was saved to a file; the model reads the first 200 lines                                       | The read-all notice: the model then reads the file to the end                          |
| Antigravity app                     | A note that the result was saved to a file, and none of the result; the model reads the file to the end, in two reads | The read-all notice, as in the CLI                                                     |
| Mistral Vibe CLI and app            | Saved to a file over 16,000 characters; the model sees about 8,000 (start and end of each long field)                 | The result comes in parts that fit, one call each                                      |
| Unsloth Desktop                     | Cut at 16,000 characters, no file                                                                                     | Settings → Chat → Tool output length (or `UNSLOTH_TOOL_RESULT_MAX_CHARS`), set 128,000 |
| LM Studio, Bionic                   | The whole result                                                                                                      | None needed                                                                            |

No setting for this exists in Antigravity CLI or Vibe CLI. Vibe's limit is a
constant in its source. Antigravity has an internal `mcp_max_output_bytes`, but
`--settings` refuses it and every likely spelling as an unknown setting.

Antigravity CLI reads the whole file at its default reasoning effort, but at low
effort it can stop after the first 50 to 100 lines.

The Antigravity app read the whole file in 3 of 3 runs (Gemini Helium, High).
Its MCP client name is `antigravity-client`. Told in the same message not to
call more tools after connecting, its model leaves the file unread, so ask the
test question in a second message.

The Vibe app (1.13.0, Mistral 5 Nano) cuts like its CLI but names itself
differently: `vibe_desktop` as an MCP client, `MistralAI-VibeDesktop/…` as a
User-Agent. Served whole it answered NOT RECEIVED; in parts it made 7 calls and
passed 3 of 3 runs through a portal and 1 of 1 direct.

Codex's own settings are not a fix we can rely on. `output_token_limit` for
`ppal-connect` with `omit_tools_from = ["code_mode"]` gets a direct call through
whole in Codex CLI. In the ChatGPT app (Codex mode, Codex 0.177.4) it did
nothing: with both set, and the app and its background Codex server restarted,
the model still called from a code cell and saw about 10,000 tokens. The global
`tool_output_token_limit` made no difference either. `codex features list` shows
code mode off in the CLI, but the CLI called from a cell too.

Through a portal, Codex is only recognized from 2.7.0 on, which forwards the
call's `_meta`. An older portal's Codex user is cut as before.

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
carries no Skills at all. That is the model's choice, not a cut. Small-model
mode doesn't offer the param, so it can only happen in standard mode.

Not tested and not planned: the web apps (Vibe web, ChatGPT web, Mistral Le
Chat, Claude web). That way of using Producer Pal is de-emphasized.

## What Producer Pal does about it

- **Read-all notice.** A connect result over 16,000 characters gets one line
  just above the Skills: how long it is, that it ends with what to do next, and
  to read all of it if the client cut it or saved it to a file. See
  `dev/specs/tool-behavior/ppal-connect.md`.
- **User docs.** The Unsloth install page and the troubleshooting page say which
  setting to change.
- **Parts for Vibe and Codex.** Vibe's model ignores an instruction to read the
  saved file, and a "next page" cue too once it has the Live Set overview: it
  reports the connection and stops. So a call from Vibe gets the Skills first,
  in parts that fit, and the overview only after them, split across parts too if
  it's that long. The page number is a param the schema doesn't publish, so no
  other client pays for it. See `client-cuts/paged-connect.ts` and the connect
  spec. Codex gets the same, in larger parts, on any call it tags as its own.

A client we can't tell apart from the others gets no fix this way. The device
sees a User-Agent on a direct connection, and through a portal the MCP client
name and the call's `_meta`.

Unsloth is one of those. It connects as `fastmcp` with a `python-httpx2`
User-Agent, the same as any app built on that library, so it can't get parts on
its own.

Parts are not a general fix either, because the page number is unpublished. With
parts forced on Unsloth at its default 16,000-character cut, one run each:
Inkling 2 Mini fetched all 7 parts and passed; flint v1.1 got part 1, looked up
the tool's schema in Unsloth's tool search, saw no `page` param, never sent it,
and answered NOT RECEIVED. A fallback any client could turn on would have to
publish the param, which shows it to every model on every client. It is also
heavy for a local model: 8 calls and about 36,000 tokens of context, against one
call with Unsloth's own setting.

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
  `vibe -p "<prompt>" --trust --auto-approve --enabled-tools '<server>_*' --session-id <uuid> --output json`,
  then `vibe --resume <uuid> -p "<question>"`. `--enabled-tools` (hyphens in the
  server name as underscores) runs only that server's tools and denies the rest,
  so `--auto-approve` is safe. `--approval-policy smart-approve` instead needs
  the prompt to say the user authorizes the call, and still sometimes refuses,
  remembering a refusal per folder. A project config goes in
  `<dir>/.vibe/config.toml` under `[[mcp_servers]]`. Vibe calls MCP tools from a
  `run_typescript` cell and names them with underscores (`ppal_connect`).

### Driving the desktop apps

Both need computer use, and a config that points at the local build
(`node /absolute/path/to/npm/producer-pal-portal.js`): the published portal may
be older than `dev`. A wrapper script that logs stdin and stdout around the
portal shows the client name and every call.

- **Antigravity app:** reads `~/.gemini/config/mcp_config.json` at launch, so
  restart it after a change. A conversation's steps, and the saved result, are
  under `~/.gemini/antigravity/brain/<conversation>/.system_generated/`.
- **Vibe app:** Code tab. Reads `~/.vibe/config.toml` for each new session. Its
  window exposes no accessibility elements, so it only takes clicks while it is
  in front. A session's record is under
  `~/.vibe/logs/session/unified/<session>/`, with a saved result in
  `tool-results/`.
