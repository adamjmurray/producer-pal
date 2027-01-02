# Audio in Tool Results

`read-clip` can attach a clip's file as an MCP `audio` block (see
`dev/specs/tool-behavior/clips-playback-and-sends/sample-audio.md`). Whether the
model hears it depends on the client and the model.

## How each client handles it

Tested December 2026; Claude Desktop, January 2027.

| Client                                  | What the model gets                                                                |
| --------------------------------------- | ---------------------------------------------------------------------------------- |
| Codex CLI 0.177.4, GPT-6.3 Astra        | The audio. It can hear WAV but not AIFF                                            |
| Codex in the ChatGPT desktop app, Astra | The audio                                                                          |
| Codex CLI, a model with no audio input  | `<audio content omitted because you do not support audio input>` in place of it    |
| Claude Code 2.x                         | A note that the audio was saved to a `.wav` in the session's `tool-results` folder |
| Claude Desktop 20.12914.0               | A note that the audio was saved to a `.wav` in a temp folder                       |
| Antigravity CLI 1.6.4                   | Only the text. The block is dropped                                                |
| Producer Pal chat UI                    | A note in place of the block (`mcp-content.ts`)                                    |

None of them put the base64 into the context as text. That is the case to rule
out for a new client: a few seconds of audio would fill the context.

Not tested: Gemini CLI, LM Studio, an HTTP MCP server for the external clients
(the throwaway server was stdio).

The client and model pairs the evals treat as able to hear are in
`evals/scenarios/run-env/hears-audio.ts`. Add a new one there once it passes the
test below.

## How to test a client

Point the client at a throwaway stdio MCP server whose one tool returns a text
block and an `audio` block: a short WAV of a spoken phrase that isn't in the
prompt. Ask the model what it received and what was said.

- It repeats the phrase: it heard the audio.
- Check the token count too. A jump the size of the file means the base64 went
  in as text.
