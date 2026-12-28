# AI SDK Integration

How the chat UI talks to AI providers and the MCP server. Part of the
[Chat UI docs](README.md).

**Health Checking:**

`useMcpConnection` hook checks server availability on mount and provides retry
functionality. Auto-retries on first message if connection failed initially.

**Streaming:**

The UI uses the Vercel AI SDK's `streamText()` to stream responses from any
supported provider:

```typescript
const result = streamText({ model, messages, tools, ... });
for await (const part of result.fullStream) {
  // Handle: text-delta, reasoning-delta, tool-call, tool-result, start-step
}
```

All providers (Anthropic, Google, OpenAI, Mistral, OpenRouter, Vercel AI
Gateway, Ollama) go through this single code path via provider-specific model
factories in `provider/provider-factories.ts`.

**Local model proxy:** a model server on this computer may send no CORS headers
(DwarfStar's `ds4-server`), so the browser can't call it. For the `custom`
provider only, when the base URL's host is exactly `localhost`, `127.0.0.1` or
`[::1]` and the page itself is served from one of those too,
`chat/sdk/provider/local-model/local-model-proxy.ts` hands the provider (and the
Test connection button) a `fetch` that calls `POST|GET /local-model-proxy` on
the Producer Pal server, with the real URL in the `X-Local-Model-URL` header. LM
Studio and Ollama send CORS headers and stay direct, as does any other URL. The
server side is `src/mcp-server/helpers/http/browser/local-model-proxy-route.ts`:

- Targets: a loopback host over http or https, no credentials, and a path ending
  in `/models`, `/chat/completions`, `/completions`, `/responses` or `/messages`
  (any prefix, any query). Never Producer Pal's own port, so the proxy can't
  call its routes. Redirects are never followed (answered 502). The loopback
  check lives in `src/shared/config.ts`, shared with the UI.
- Callers: Producer Pal's own chat page only. The connection must be loopback
  with a loopback `Host` and no proxy headers, and any `Origin` must be this
  server's own origin. The Vite dev server's origin (loopback, port 5173) also
  passes in a dev build (`ENABLE_LIVE_API=true`, which a release build refuses).
  Any other page, even on localhost, and a chat UI opened over the LAN or a
  tunnel, gets a 403 with an explanation. CORS lists `Authorization` in
  Allow-Headers for that dev origin only; the built chat UI is same-origin and
  never preflights.
- Only `content-type`, `accept`, `authorization` and `content-length` go
  upstream; never cookie, origin, host or referer.
- The request body streams through (no size limit) and the response streams back
  unbuffered, so SSE works. The upstream request is dropped when the browser
  disconnects.
- Its own errors carry `X-Producer-Pal-Proxy-Error` and an OpenAI-style
  `{ error: { message } }` body, which the AI SDK and Test connection show.

**Local AI relay:** on a page opened from a phone, a tunnel or another computer,
`localhost` is that device. So when the Ollama or LM Studio URL is the default
address on a loopback host (path `""` or `/v1`),
`chat/sdk/provider/local-model/local-ai-relay.ts` swaps it for
`/local-ai/ollama` or `/local-ai/lmstudio` on the page's own server. It's
applied where every local AI URL is resolved: `getBaseUrl`, the model catalog,
and the provider factories. Custom URLs stay direct: settings live per browser,
so the server can't know them. The server side is
`src/mcp-server/helpers/http/browser/local-ai-relay-route.ts`:

- Targets are fixed (`LOCAL_AI_DEFAULT_URLS` in `src/shared/config.ts`); the
  request never names one, so it isn't an open relay.
- Only the paths the chat UI calls pass, GET and POST only. Everything else is a
  404, which keeps Ollama's delete and pull APIs off the network. LM Studio's
  load and unload and Ollama's create pass too, for setting a context size, and
  take POST only.
- Ollama's `/api/create` downloads `from` when it isn't installed, and LM
  Studio's load starts any model it lists, so the relay buffers those bodies and
  checks them first (`context-size-relay.ts`), then sends a body rebuilt from
  the checked fields. Create: only `model`, `from`, `parameters.num_ctx` and
  `stream: false`; `model` must be `contextModelName(from, num_ctx)`; `from`
  must be in `/api/tags`; `num_ctx` at most the model's limit (1,048,576 when
  unknown); a copy already in `/api/tags` is answered as success without
  forwarding, so create can never overwrite an installed model. Load: only
  `model` (a listed key or `key@variant`) and `context_length` (at most its
  `max_context_length`). Unload: only `instance_id`.
- Callers: Producer Pal's own chat page only. The connection must be loopback
  with a loopback `Host` and no proxy headers, and any `Origin` must be this
  server's own origin. The Vite dev server's origin (loopback, port 5173) also
  passes in a dev build (`ENABLE_LIVE_API=true`, which a release build refuses).
  Any other page, even on localhost, and a chat UI opened over the LAN or a
  tunnel, gets a 403 with an explanation. CORS lists `Authorization` in
  Allow-Headers for that dev origin only; the built chat UI is same-origin and
  never preflights.
- Only `content-type`, `accept`, `authorization` and `content-length` go
  upstream; never cookie, origin, host or referer.
- The request body streams through (no size limit) and the response streams back
  unbuffered, so SSE works. The upstream request is dropped when the browser
  disconnects.
- Its own errors carry `X-Producer-Pal-Proxy-Error` and an OpenAI-style
  `{ error: { message } }` body, which the AI SDK and Test connection show.

**Local AI relay:** on a page opened from a phone, a tunnel or another computer,
`localhost` is that device. So when the Ollama or LM Studio URL is the default
address on a loopback host (path `""` or `/v1`),
`chat/sdk/provider/local-model/local-ai-relay.ts` swaps it for
`/local-ai/ollama` or `/local-ai/lmstudio` on the page's own server. It's
applied where every local AI URL is resolved: `getBaseUrl`, the model catalog,
and the provider factories. Custom URLs stay direct: settings live per browser,
so the server can't know them. The server side is
`src/mcp-server/helpers/http/browser/local-ai-relay-route.ts`:

- Targets are fixed (`LOCAL_AI_DEFAULT_URLS` in `src/shared/config.ts`); the
  request never names one, so it isn't an open relay.
- Only the paths the chat UI calls pass, GET and POST only. Everything else is a
  404, which keeps Ollama's delete and pull APIs off the network. LM Studio's
  load and unload and Ollama's create pass too, for setting a context size, and
  take POST only.
- Ollama's `/api/create` downloads `from` when it isn't installed, so the relay
  buffers the body and checks it first (`ollama-create-check.ts`): only `model`,
  `from`, `parameters.num_ctx` and `stream: false`; `model` must be
  `contextModelName(from, num_ctx)`; `from` must be in `/api/tags`. It sends
  Ollama a body rebuilt from those fields.
- Callers: any whose `Origin`, if sent, is the server's own (LAN and tunnel
  pages included), or the Vite dev origin in a dev build. No loopback check:
  anyone who can reach Producer Pal may use the local AI, as they can use Live.
- Forwarding is shared with the proxy (`model-server-forwarding.ts`): same
  headers, streaming and disconnect handling, and an SSE error event when a
  streamed reply drops midway. The relay's checked calls (create, load, unload)
  answer 504 when the server doesn't start answering within 5 minutes; chat
  through the proxy or the relay has no such limit, since a big model can take
  longer to load. A browser that leaves during a checked call's lookups aborts
  them, and nothing is forwarded.

**Context size (LM Studio and Ollama):** Settings → Connection has a size box
and **Apply** (`ContextSizeControl`). `planContextSize` reads the server and
returns either "already done" or an action. LM Studio actions always carry a
confirm message: one for reloading a loaded model, one for loading a model
listed as not loaded, since that list can be wrong (below). The server logic is
shared with the eval scripts' `--context` in
`chat/sdk/provider/local-model/context-size/` (those files import nothing, so
the scripts can run them). The applied size is stored per model in the
provider's settings (`contextLengths`). Ollama ignores a context size on `/v1`,
so a model with a size is chatted with as its `<model>-ctx<N>` copy
(`chatModelId`), and the conversation locks that id. LM Studio's size lives on
the server, so its model id doesn't change. The context meter's 70% and 90%
marks (`step-usage.ts`) are guesses, not measured.

**When the context fills (LM Studio, Bionic):** the per-model **Context
Overflow** setting decides, and it applies to server requests, without a reload.
The two apps store it separately. Nothing is dropped before the window is full.

- **Truncate Middle** (the default in both): a normal 200 reply. The server
  keeps the system prompt, the first user message and the newest messages, and
  drops the rest, down to about half the window. That includes the connect
  result, and the Skills in it.
- **Rolling Window**: also a 200, but it drops the oldest messages, the system
  prompt included.
- **Stop at Limit**: a 400 naming the context size, or the same error inside a
  200 stream. Nothing is lost. The docs recommend this one.

Tool definitions survive both cuts. `prompt_tokens` counts what was left, and
that fall is what `looksTruncated` watches for. The cut runs on every step, so
it can drop the user's request partway through a turn. In the chat UI at a 12K
context, the model called connect again, lost the request, and then asked what
to make (Truncate Middle) or answered a message nobody sent (Rolling Window).

Under all three, a reply that reaches the limit while being written ends with
`length`, so the chat UI says it "hit the output limit". One message bigger than
the window is refused with a 400, except under Rolling Window, which drops it.

Probed with a GGUF Qwen 4 on LM Studio 0.4.32 (all three) and Bionic 1.1.9
(server only, not Rolling Window). An MLX Gemma was tried only on the default,
in LM Studio 0.4.31 without tools: the same, except that the first reply was
kept too.

LM Studio's `/api/v1/models` can call a loaded model unloaded: with two
quantizations downloaded and the one that isn't selected loaded, it answers
`loaded_instances: []` and the wrong `quantization`, while `lms ps` shows it
running. Loading it then likely starts a second copy (not tested), so **Apply**
asks first. The eval scripts' `--context` doesn't ask: check `lms ps` before
using it with two quantizations. The `lmstudio-js` SDK's
`client.llm.listLoaded()` was right in every case tried. `/api/v0/models` is no
way out: it is legacy and lists loaded instances only.

**Bionic and LM Studio are one provider** because Bionic runs LM Studio's
engine: the same `~/.lmstudio` folder, API, port (1234) and `lms` CLI. The two
can't run at once. The variant bug above was not tried on Bionic itself.

**Unloaded model (LM Studio and Unsloth):** both refuse a chat with a model that
isn't loaded unless their own auto-load setting is on. The proxy and relay pass
the server's error through unchanged, and `local-model/unloaded-model-error.ts`
swaps it for a plain message naming that app's fix. It matches on the server's
wording, so an unrecognized error is shown as it is. Producer Pal never loads a
model to avoid it.

Unsloth could load one (probed on Studio backend 2026.12.6, macOS, a full-access
key; its routes are listed at `/openapi.json`):

- `POST /api/inference/load` with `{model_path}` loads, and
  `/api/inference/unload` unloads. `model_path` must be the `ref:…` id from
  `GET /api/models/list`, whose `model_id` field is the public id `/v1/models`
  shows. The public id failed for an Ollama-sourced model.
- **An id it doesn't know is looked up on Hugging Face**, so a wrong one could
  start a download. Only send a `ref:` id read from the local list.
- A load seems to replace the loaded model: the request has `alongside`,
  `force_alongside` and `require_idle`, and the reply `evicted`,
  `memory_warning` and `carveout_advice`. Not tried with a second model.
- `POST /api/inference/estimate-memory` prices a load without loading
  (`total_bytes`, `weights_bytes`, `n_ctx`; `ref:` id only),
  `GET /api/train/hardware` gives memory used and total, and
  `GET /api/inference/load-progress` a fraction.
- Not checked: whether an inference-only key (what our docs tell users to make)
  may call these, and Windows. The proxy and relay don't pass these routes, and
  Unsloth refuses the chat page's origin.

**Locked Settings:**

Provider, model, thinking level, small-model mode, the resolved system
instruction, notation, and the toolset (`enabledTools`) are locked per
conversation. When a conversation is saved, these settings are stored on the
`ConversationRecord`. When restored, they're passed as
`ConversationLockedSettings` to prevent settings changes from affecting the
active conversation.

Notation is hard-locked rather than re-read per init: it decides how clip notes
are PARSED, so a transcript written in one notation must keep being read in it.

The toolset is locked for the matching reason on the writing side: a transcript
full of successful calls to a tool is itself an instruction to keep calling it,
so withdrawing that tool mid-conversation invites a call the client can no
longer route. Records saved before the toolset was locked have none, and fall
back to the current selection.

The Direct Live API tool needs `withLiveApiTool` to make that lock hold. Its
Tools-tab checkbox writes no map entry — it flips the device-global
`liveApiEnabled`, which adds or removes the tool from the server's catalog — so
the flag is stamped into the map before it is locked. Every site that compares a
locked toolset against the current one must stamp BOTH sides, or a conversation
locked while the tool was off reports a divergence for the rest of its life.
Nothing enforces this. Two sites compare today — the header's tools indicator
and the Settings modal's locked-settings notice — and the notice shipped missing
the stamp, so treat a new comparison site as a place to get this wrong.

Per-message overrides (`MessageOverrides`) can still override thinking for
individual messages. When used, the overridden value is stamped on the assistant
`ChatMessage` as `thinkingOverride` — only when it differs from the conversation
default.

**Signed reasoning and prompt caching:**

Claude checks its prompt cache against the exact earlier assistant messages. A
dropped thinking block changes the prefix, so the cache read stops there and the
earlier tool results are billed again on the next turn. So `buildModelMessages`
re-sends each turn's signed reasoning (`reasoningReplayFor`,
`chat/sdk/reasoning-replay.ts`):

- Direct Anthropic: `reasoningParts`, only while the `anthropic` thinking option
  is on. Never widen that check; the API rejects reasoning when thinking is
  disabled.
- OpenRouter→Claude: `openrouterReasoningDetails` (Claude's complete, signed
  `reasoning_details` only), always offered, but only for a step whose
  `responseModel` is the request's model. A signature means nothing to another
  model, so after a model switch those steps go back as plain content.
  `transformOpenRouterRequest` is the last check: if the final body has no
  reasoning, effort `none`, or a non-`anthropic/` model, it strips Claude's
  `reasoning_details` from earlier turns. It runs after the "Off" settle, so a
  model that can't turn reasoning off (Sonnet 5.5) keeps its blocks at "Off".

**Raw stream tests:**

`chat/sdk/tests/stream/` feeds each provider's raw server-sent events through
the real AI SDK provider and `streamText` loop (only `fetch` is stubbed) into
`ChatSdkClient`, then checks the history and the next request's wire body. It
covers Anthropic, OpenAI (Responses), Gemini, and the Chat Completions routes
(LM Studio, custom, Ollama). The main fixtures (reasoning, tool calls, text,
cut-off) were checked against real recordings in 2026-11: Anthropic (Haiku and
Sonnet), OpenAI (GPT luna), Gemini (3.8 flash) and LM Studio (Qwen). Mid-stream
errors, content-filter stops and blocked prompts are still built by hand: none
can be triggered with harmless input (Anthropic's documented refusal string did
not fire on Haiku). `scripts/probes/record-provider-streams.ts` records real
streams (paid; needs your keys) to check or refresh a fixture; `--max-output`
caps the answer and `--prompt` swaps the prompt. OpenRouter's raw stream is
covered in `tests/provider/openrouter-reasoning-replay.test.ts`.

What the tests pin down: Anthropic, OpenRouter→Claude and direct Gemini
reasoning is sent back on a later turn. Gemini's thought summaries and
signatures go only to the Gemini model that made them (`reasoning-replay.ts`,
`build-model-messages.ts`), and not through the gateway. OpenAI reasoning
summaries and local models' thinking are display-only: the SDK keeps them within
a turn, then earlier turns go back as plain text and tool calls.

**Response Model Tracking:**

After each stream completes, `ChatSdkClient` (`chat/sdk/client.ts`) captures the
`modelId` from the API response metadata and stores it on the assistant
`ChatMessage` as `responseModel`. This persists to IndexedDB automatically
(optional field, no migration needed).

When the response model differs meaningfully from the requested model — after
normalizing org prefixes and date suffixes — `MessageList.tsx` shows a
"responded as {model}" label on the message bubble. This surfaces provider
routing surprises (e.g., OpenRouter fallbacks, Ollama aliases).

Mismatch detection logic is in `chat/helpers/model-identity.ts`. To test: use
OpenRouter with the `openrouter/auto` model, which auto-selects a model and
always triggers the mismatch indicator.

**Tool catalog vs. MCP catalog:**

`fullToolCatalog` (`lib/utils/tool-catalog.ts`) is every tool the user can
switch on: the MCP `listTools` response plus placeholders for any experimental
tool missing from it. Two are: `spawn_subagent` never appears (it's
client-side), and `ppal-live-api` only while the device flag is on —
deliberately, since `listTools` is what every MCP client offers its model, so a
withheld tool must not be listed.

The Tools tab and the header's `x/y` indicator both count against this catalog,
not the MCP response. That keeps the denominator still while the two opt-in
tools move, so the fraction means "how much of the full set am I running" — it
reads 21/23 out of the box, and the indicator's tooltip says why. Counting uses
`isToolEnabled`, since absent means enabled for ordinary tools but disabled for
`spawn_subagent`.

**Subagents:**

`spawn_subagent` is a client-side tool (no `ppal-` prefix, never in the MCP tool
list): it runs a nested `ChatSdkClient` in the browser, because a worker needs
the decrypted API key the server never sees. `buildWorkerConfig` clones the
orchestrator config — layering a chosen "Subagent preset" over it — and always
re-strips `spawn_subagent` as the recursion guard.

A worker's system instruction then gets a **briefing** appended: the Live Set
overview, the skills for its toolset and notation, and the user's context
layers, fetched once from `GET /subagent-briefing`
(`subagent/subagent-briefing.ts`). That replaces the `ppal-connect` call each
worker used to make, so `ppal-connect` and `ppal-context` are withheld from a
briefed worker. If the briefing can't be fetched, `ppal-connect` comes back and
the worker bootstraps itself as before; `ppal-context` stays withheld either
way, since it's withheld to keep parallel workers off the user's context store
rather than because the briefing replaced it — see the Architecture doc →
Subagent briefings for why the blob belongs in the system prompt.

**Resuming a subagent:**

A worker's recorded transcript is its resumable state. `resumeFrom: N` seeds a
fresh `ChatSdkClient` with worker N's session and sends one more user turn;
nothing stays alive between runs and no config is snapshotted (the model is a
live instance and the provider options a closure, so neither can be). A resumed
worker runs under the _current_ model, preset and tools, like a restored
conversation. Worker identity is a 1-based index shown to the model as a
`[subagent N]` label, in `subagent/subagent-session.ts`.

- **The seeded session must be a deep copy.** It becomes the worker's live
  history, and the rate-limit restart truncates that in place. Pointing it at
  the persisted transcript would erase the record of a run that happened.
- **Concurrent resumes of one worker are refused**, not merged. Both would seed
  from the same session and record divergent continuations under one index.
- Each run stores only what it added, and `collectSubagentTranscript` stitches
  them together. Storing full history per resume would duplicate the whole
  transcript every time.
- The orchestrator resumes in its own turn. A user-facing "Resume" button would
  mean rewriting history the provider already saw, since a worker's result must
  land as a tool-result in an assistant message.
- Compaction can scroll a `[subagent N]` label out of the model's view. Resuming
  still works, but the model has to remember the number.

**Formatting:**

`formatter.ts` transforms the stream into UI-friendly format:

- Merges consecutive assistant messages into single UI messages
- Converts to typed parts: `text`, `image`, `thought`, `tool`, `error`
- Matches tool results to tool calls by ID
- Tracks original indices for retry functionality
