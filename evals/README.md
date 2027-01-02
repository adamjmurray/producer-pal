<!--
Copyright (C) Producer Pal contributors
SPDX-License-Identifier: MIT
-->

# Evals

Four CLI tools for testing LLM behavior with Producer Pal's MCP tools:

- **`scripts/eval`** - Automated evaluation scenarios with scoring and
  assertions
- **`scripts/eval --canary`** - The fragment-sensitive scenario subset, for
  after you edit a skill fragment (see
  [Measuring a context change](#measuring-a-context-change))
- **`npm run probe:skills`** - Does each fragment / tool / param description
  still reach the model? Minutes, and needs no Ableton
- **`scripts/chat`** - Interactive chat sessions for manual testing

All but `probe:skills` require Ableton Live running with the Producer Pal device
loaded.

`dev/quality/eval-findings/README.md` records what past runs established —
including fixes that were tried and measured as not working. Read it before
attacking a scenario that has been failing for a while.

## Measuring a context change

Editing a skill fragment, a tool description, or a param description changes
what the model reads. The full suite is the only complete answer, but it costs
~4h and ~130M tokens — too slow to iterate against. Two cheaper gates come
first, and neither replaces the other.

**1. `npm run probe:skills` — did the content reach the model at all?**

Moving an `@include` can cost the model a whole fragment even though the text is
still in the blob. That is what happened to `swing()` / `quant()` / `step()`,
and only a full run caught it. The probe asks one question per fragment, tool
and param, answerable only from that source, and takes about a minute:

```bash
npm run probe:skills
npm run probe:skills -- -m codex-code/luna                # the model we eval
npm run probe:skills -- -m local/google/gemma-4-26b-a4b   # LM Studio, free
npm run probe:skills -- --small-model                     # basic tier
npm run probe:skills -- --surface param                   # param descriptions only
npm run probe:skills -- -t transforms-expressions         # one source
```

It runs the real `buildSkills()` blob, and gets the tool schemas from the real
`createMcpServer` with a stub Live API behind it. **Every transport connects to
that same server**, so an AI-SDK model and codex-cli see identical `tools/list`
output and a difference in results is the model rather than the harness. No
Ableton either way. It exits non-zero on a miss, so it works as a gate.

Agent CLIs spawn a subprocess per question and rate-limit under load, so they
run one at a time and take a few minutes; AI-SDK providers run in parallel and
finish in about one.

It catches content LOSS, not bad behavior — a model can recall `legato(tol)`
perfectly and never use it. **Before trusting a new probe, check it fails when
the source is absent.** Run the standard-tier probes against the basic blob: the
fragments basicDriver lacks must MISS. A probe a capable model can answer from
the rest of the context is measuring nothing.

**2. `./scripts/eval --canary` — did behavior change?**

```bash
./scripts/eval --canary -m codex-code/luna -r 1 --skip-judge  # ~25 scenarios, ~20 min
./scripts/eval --canary -m codex-code/luna -r 3 --skip-judge  # confirm a flagged red
```

The list is `evals/canary-scenarios.txt`: every scenario that has ever collapsed
between two `-r 3` luna runs, plus one witness per `standardDriver` fragment.
`-r 1` cannot see 2/3 drift and is not meant to — a bad include position causes
total loss, and that is what this gates. Confirm anything it flags at `-r 3` on
that scenario alone before believing it.

Same caveat as any eval run: it opens Live Sets **without saving the current
one**.

## Eval CLI

Runs predefined scenarios against Ableton Live and scores the results.

```bash
scripts/eval [options]
```

### Options

| Flag                         | Description                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `-m, --model <model>`        | Model to test (required, repeatable)                                                                    |
| `-t, --test <id>`            | Run specific scenario by ID (repeatable)                                                                |
| `--tag <name>`               | Run scenarios by tag (repeatable, comma-separated)                                                      |
| `-a, --all`                  | Run all scenarios                                                                                       |
| `--small-model`              | Enable small-model mode (basic skills + schemas)                                                        |
| `--json`                     | JSON tool-result output (default: compact)                                                              |
| `--tools <list>`             | Tool subset, comma-separated (default: all)                                                             |
| `--live-api`                 | Enable the Direct Live API tool (`ppal-live-api`)                                                       |
| `--thinking <spec>`          | Thinking level, for all models or `model=level`                                                         |
| `-o, --output-tokens <n>`    | Max output tokens per call (default: the model's own; 8192 on OpenRouter and Vercel, 131072 on `local`) |
| `-j, --judge <model>`        | Judge model (default: `codex-code/luna`)                                                                |
| `--judge-thinking <lvl>`     | Thinking level for the judge (default: none sent)                                                       |
| `--decider <provider/model>` | A decider judges first; `-j` decides what it escalates                                                  |
| `-s, --skip-setup`           | Skip Live Set setup (reuse existing connection)                                                         |
| `--skip-judge`               | Skip the LLM-as-judge step (checks only)                                                                |
| `--skip-reflection`          | Skip the self-reflection turn after a failure                                                           |
| `--no-seed-connect`          | Let the model run the opening connect turn                                                              |
| `-q, --quiet`                | Suppress detailed AI and judge responses                                                                |
| `-r, --repeat <N>`           | Run every scenario N times, one round at a time                                                         |
| `--resume <runId>`           | Finish a stopped run (takes only `-r`, `-q`, `-u`)                                                      |
| `-u, --usage`                | Show token usage per turn                                                                               |
| `--no-save`                  | Skip writing JSON result files to disk                                                                  |
| `--save-passing`             | Also save passing trials' conversations, for `scripts/chat --resume`                                    |
| `-b, --base-url <url>`       | Base URL for the `local` provider                                                                       |
| `--context <tokens>`         | Context size for `local` models (Ollama or LM Studio)                                                   |
| `-l, --list`                 | List available scenarios                                                                                |
| `--list-tags`                | List scenario tags with their counts                                                                    |

### Model format

Models use `provider/model` format, or just the model name if the provider can
be inferred from the prefix:

| Format                        | Provider    |
| ----------------------------- | ----------- |
| `gemini-4-neon`               | google      |
| `claude-sonnet-5-6`           | anthropic   |
| `gpt-6.2-sol`                 | openai      |
| `google/gemini-4-neon`        | google      |
| `anthropic/claude-sonnet-5-6` | anthropic   |
| `codex-code/sol`              | codex-code  |
| `codex-code/luna`             | codex-code  |
| `claude-code/sonnet`          | claude-code |
| `claude-code/opus`            | claude-code |
| `claude-code/haiku`           | claude-code |
| `claude-code/fable`           | claude-code |
| `antigravity/gemini-helium`   | antigravity |
| `vibe/mistral-5-flash`        | vibe        |
| `openrouter/some-model`       | openrouter  |
| `vercel/openai/gpt-6-luna`    | vercel      |
| `local/model-name`            | local       |

Only the first `/` splits provider from model, so a model name can contain
slashes of its own: `local/qwen/qwen3.8-27b` is the `qwen/qwen3.8-27b` model on
the `local` provider.

### Thinking level

By default no thinking or reasoning effort is sent, so every model runs at its
own default. `--thinking` sets it for the model's eval turns (never the judge):

- `--thinking high` applies to every `-m` model.
- `--thinking codex-code/luna=high` applies to that model only and overrides the
  all-models level. The model must be one of the run's `-m` models.
- The flag repeats and takes comma lists: `--thinking low,codex-code/luna=high`.

Levels are the chat CLI's: `off`, `low`, `medium`, `high`, `ultra` (a plain
number is a token budget, Gemini only). A level the model's provider can't take
is refused before the run starts: `off` for the agent CLIs (`claude-code`,
`codex-code`, `antigravity`), and any level but `off` for `local`. `vibe` takes
every level and leaves refusing to the CLI, since the levels differ per model.
`claude-code` and `antigravity` pass `--effort` and `codex-code` passes
`-c model_reasoning_effort`; `ultra` becomes `max`, or `xhigh` on `antigravity`.
API providers use the same mapping as the chat CLI. `off` follows the chat UI's
per-model rules: Gemini 3+ gets its lowest level and 2.5 (non-Pro) a zero
budget, OpenRouter gets effort `none` (raised to `low` for models that can't
turn reasoning off), and `local` gets `reasoning_effort: none`.

Each saved result carries `thinking` when a level was set, and the run header,
summary and results table show it. Runs at different levels don't overwrite one
another: each run saves to its own folder.

### Examples

```bash
# Run all scenarios with a specific model
scripts/eval -a -m gemini-4-neon

# Compare two models on one scenario
scripts/eval -t connect-to-ableton -m gemini-4-neon -m claude-sonnet-5-6

# Compare Codex subscription models (requires `codex login`)
scripts/eval -t connect-to-ableton \
  -m codex-code/sol -m codex-code/luna

# Compare subscription CLIs against each other (requires `codex` and `claude`)
scripts/eval -t connect-to-ableton -m codex-code/luna -m claude-code/sonnet

# Run one family instead of the whole suite
scripts/eval --tag notation -m gemini-4-neon

# Two families at once (repeat the flag or comma-separate)
scripts/eval --tag paths,clips -m gemini-4-neon

# Narrow a family to named scenarios (both filters must match)
scripts/eval --tag paths -t path-session-slot -m gemini-4-neon

# Run Luna at high reasoning effort, the other model at its default
scripts/eval -m codex-code/luna -m openai/gpt-6.2-sol --thinking codex-code/luna=high -t connect-to-ableton

# Skip Live Set reopening (reuse current MCP connection)
scripts/eval -t connect-to-ableton -s
```

### Testing local models

Local models (Ollama, LM Studio, etc.) need special handling:

1. **Always specify the model explicitly** with the `local/` prefix
2. **Enable small-model mode** (`--small-model`) for the basic skills tier and
   simplified tool descriptions
3. **Use a 64K+ context window.** Tools plus Skills take ~12–14K tokens per
   request, so a 32K context overflows mid-scenario. `--context N` sets it for
   you on Ollama and LM Studio (it finds out which one answers at the base URL).
   A size above the model's maximum is refused.
   - **Ollama** ignores a context size sent over its OpenAI-compatible API, so
     it makes a copy named `<model>-ctx<N>` (with a tag: `<model>-ctx<N>:<tag>`)
     and runs against it. The copy stays in `ollama list`. It never downloads:
     the model must already be installed.
   - **LM Studio** loads the model at that size and runs against that instance.
     If the model is loaded at another size, it is unloaded and reloaded (one
     line says so). Passing `--context` is the consent.

   Results, report filenames and `--thinking` keys use the copy's or instance's
   name, so runs at different contexts count as different models.

```bash
# Test a local model
scripts/eval -m local/glm-4.7-flash -t connect-to-ableton --small-model

# Test a different local model
scripts/eval -m local/qwen3.8 -t duplicate --small-model

# Ollama or LM Studio: run with a 64K context
scripts/eval -m local/qwen3.8 -t duplicate --small-model --context 65536
```

The local provider connects to `http://localhost:11434/v1` by default (Ollama).
Override with `-b` / `--base-url` — both CLIs take it — or set `LOCAL_BASE_URL`
in `.env`. LM Studio's default port is 1234, so it always needs one of the two:

```bash
scripts/eval -m local/qwen/qwen3.8-27b -t connect-to-ableton \
  -b http://localhost:1234/v1 --small-model
```

### Testing subscription CLIs

`claude-code`, `codex-code`, `antigravity` and `vibe` are not API providers —
they drive an installed coding-agent CLI as a subprocess
(`claude -p --output-format stream-json`, `codex exec --json`,
`agy --output-format stream-json`, `vibe -p --output streaming`), so a run bills
the logged-in subscription instead of a metered API key. The CLI owns the
conversation and the MCP connection; each turn is a fresh process that resumes
the previous turn's session id.

```bash
# Requires `claude` on PATH and a logged-in subscription (`claude auth login`)
scripts/eval -m claude-code/sonnet -t connect-to-ableton

# Requires `codex` on PATH and `codex login`
scripts/eval -m codex-code/luna -t connect-to-ableton

# Requires `agy` on PATH and `agy login`
scripts/eval -m antigravity/gemini-helium -t connect-to-ableton

# Requires `vibe` on PATH and signed in (`vibe --setup`)
scripts/eval -m vibe/mistral-5-flash -t connect-to-ableton
```

Every transport strips the vendor's API-key environment variables before
spawning, so an exported `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` cannot silently
turn a subscription run into a billed one. Each also runs the CLI stripped down
to Producer Pal: built-in tools off, settings and plugins off, other MCP servers
ignored, and the eval's system instructions REPLACING the CLI's own agent prompt
(which also keeps the CLI's own memory files out of the run).

On Codex the plugin part takes its own flag, `--disable apps`.
`--ignore-user-config` does not reach the installed apps, and they come back as
MCP tools — a second Producer Pal among them, competing with the eval's server.

Codex also turns on tools per model from its model catalog: asking the user,
sleeping, and sub-agents. No flag turns them off, and in an eval nobody answers
the ask, so a model that sleeps waiting for an answer runs the turn into its
timeout. Each session copies the catalog (`codex debug models`) with those tools
off and loads the copy with `model_catalog_json`.

Antigravity has no flags for any of this, so each session writes a custom agent
file: its body is the system prompt, and it lists the tools and the one MCP
server. Antigravity calls every MCP tool through its own `call_mcp_tool`, and
saves a big tool result (`ppal-connect`) to a file the model then reads in
pieces. So the model keeps one built-in tool, for reading that file, and the
transport reads the same file to record the full result. Conversations are saved
under `~/.gemini`; no flag turns that off.

Vibe takes its MCP server from a `.vibe/config.toml` each session writes in its
working directory. Its built-in tools stay listed to the model but are denied,
so a model that tries one loses a step. Vibe renames tools (`ppal_read_scene`)
and makes the model look a tool up before calling it; the transport maps the
names back and doesn't count the lookups as steps. A session keeps the model and
thinking level it started with.

**A cut tool result fails the turn.** Past a size limit the claude CLI saves a
tool result to a file and hands the model a 2KB preview, and Codex cuts the
middle out of one over its output budget. Either way the run would grade a model
that never received the Skills `ppal-connect` returns, so both transports fail
the turn rather than let a meaningless score through. It shouldn't fire on
connect: `ppal-connect` raises Claude Code's limit for itself
(`anthropic/maxResultSizeChars` in its `_meta`), and the eval raises Codex's.
Any other result over the limit still fails; `--tools` a subset then. No env var
raises Claude Code's limit (`MAX_MCP_OUTPUT_TOKENS` is a different cap).

Antigravity always saves the connect result to a file, so its transport fails
the turn when the model didn't read that file to the end, which happens at low
effort. It adds up the file reads in the raw `step_update` events (`StartLine`,
`EndLine`, `ByteOffset`), counting only the 46,080 bytes one read returns at
most. Only `ppal-connect` is checked, and if the model connects twice, one whole
read is enough.

Give a subset every tool the scenario's RECOVERY path needs, not just the ones
it grades. Leaving `read-device` out of that list is what a model uses to find a
drum rack nested inside another rack, and without it the run fails on a check
that has nothing to do with the missing tool.

A looping model is bounded the same way it is on the AI SDK path. Neither CLI
takes a step limit we can rely on, so the transports count the model's actions
(each tool call, each reply) off the event stream and kill the subprocess once
the turn goes past the shared budget in `evals/shared/step-budget.ts`. The run
then fails as a blown budget in seconds rather than as a five-minute timeout.

Three caveats when comparing a subscription-CLI run against anything else:

- **Token counts are not comparable across transports.** Each vendor defines
  `input_tokens` differently: Codex reports the total (its `cached_input_tokens`
  is a subset of it), while Anthropic reports only the uncached portion, with
  `cache_read_input_tokens` / `cache_creation_input_tokens` alongside. A real
  `claude-code` turn that processed ~38k tokens prints `tokens: 18` — everything
  else was a cache read. The mapping deliberately matches the `anthropic` AI SDK
  path so the two Anthropic routes agree; it does NOT line up with `codex-code`.
- **Generation speed is one figure per turn.** Claude Code reports the time it
  spent in model calls, so its `tok/s` excludes tool execution. Codex reports no
  duration, so its rate is the whole turn on the wall clock — CLI startup and
  tool execution included — and reads lower than the model actually generated.
  Neither reports a time to first token.
- **Session files outlive the run.** Claude Code keys its on-disk session store
  by working directory, and each eval session uses a fresh temp directory that
  `close()` removes. The transcript under `~/.claude/projects/` stays behind,
  one entry per eval session. (The judge passes `--no-session-persistence` and
  leaves nothing; turns cannot, since they resume by session id.)

Point `CLAUDE_CODE_BIN` / `CODEX_BIN` at a specific binary when the CLI is not
on PATH. The transport tests use the same variables to swap in a fixture that
emits canned JSONL, so `evals/chat/agent-cli/` is testable with neither CLI
installed.

Adding another CLI is a protocol module implementing `AgentCliTransport` (argv,
stream parsing, model names) plus one entry in
`evals/chat/agent-cli/agent-cli-registry.ts`; spawning, session dirs, session-id
continuity, turn rendering, and judging are already shared.

### Run environment

A run mirrors the device's settings panel: you choose the environment with CLI
flags, then the scenarios run as conversations against it. The environment is
server-side state applied before each scenario:

| Flag             | Effect                                                            |
| ---------------- | ----------------------------------------------------------------- |
| _(none)_         | Default: compact output, all standard tools, normal model         |
| `--small-model`  | Basic skills tier + reduced param schemas (small-model mode)      |
| `--json`         | JSON tool-result output (default is compact, the product default) |
| `--tools <list>` | Restrict to a tool subset (short or full names)                   |
| `--live-api`     | Add the opt-in Direct Live API tool on top of the toolset         |

Each scenario also gets its own empty scratch folder for memory, global context
and skills (POST `/config` `scratchConfig`), so a model never reads or writes
the user's own `~/.producer-pal`. The server goes back to the real folder after
the scenario, or on Ctrl-C. It only works with a server on this machine, so a
run against another machine's server refuses to start a scenario.

Tests declare what they need via `requires` (e.g. the transforms DSL, bracket
notation, a specific tool, a small-model-excluded param, a minimum Live major
version via `liveVersion`, checked against `ABLETON_APP`, an installed VST3
plug-in via `vst3`, or a client and model that hear audio via `hearsAudio`,
listed in `evals/scenarios/run-env/hears-audio.ts`). When the run can't satisfy
one — e.g. a transforms scenario under `--small-model`, or a scenario needing a
tool you left out of `--tools` — the scenario is **skipped** (reported as
`skipped`, not `fail`) so scores stay apples-to-apples.

A run that tested nothing about the model is reported as `error`, and is
likewise kept out of pass/fail counts and scores: Live would not open the Set,
the config would not apply, the provider refused the request (usage limit,
credits, capacity, rate limit) at any turn, or the run threw before all its
turns ran (Live died, a call timed out, the CLI crashed). A turn the step budget
stopped is the model looping, so it stays a `fail`. Scoring it would turn an
outage into a wall of convincing zeros. The harness retries a failed open three
times, waiting once and then killing Live for a cold launch. After three of a
model's trials in a row errored, that model is dropped from the rest of the run;
the run stops when no model is left.

```bash
# Default environment
scripts/eval -t connect-to-ableton -m gemini-4-neon

# Small-model mode (transforms/bracket scenarios will skip)
scripts/eval -a -m local/qwen3.8 --small-model

# A restricted toolset (scenarios needing other tools will skip)
scripts/eval -a -m gemini-4-neon --tools connect,read-track,create-clip
```

**Know what an environment grades before you pay for the run.** `--list` takes
the same environment flags, marks every scenario that environment would skip,
and counts what's left:

```bash
scripts/eval --list --small-model
# … small-model: grades 52 of 84 (regression 15/25, capability 37/59)
```

A small-model score is over a much smaller surface than the default run — read
it as "of what a small model was given", never as comparable to a default score.

### Scenarios

List available scenarios, and the tags you can run a subset by:

```bash
scripts/eval -l           # every scenario, with its kind and tags
scripts/eval --list-tags  # every tag, with how many scenarios carry it
```

Each scenario is **regression** (should always pass) or **capability**
(improvement target, may have low pass rates), and carries one or more subset
tags — `notation`, `transforms`, `paths`, `context`, `clips`, `devices`,
`workflow`, `pairing`, `results`, `automation`, `upgrade`. A whole-suite run
costs hours, so `--tag` is how most runs are scoped; `-t` and `--tag` together
narrow to scenarios matching both.

`automation` scenarios need the Producer Pal remote script running in Live (it
is the only way to reach clip envelopes), and their `setup` talks to it on its
port (`PPAL_REMOTE_SCRIPT_PORT` overrides; else 3349 if the script answers
there, else the port in `~/.producer-pal/remote-script-port.txt`). One scenario,
`automation-no-remote-script`, sets `config: { remoteScriptEnabled: false }` to
run as if it weren't installed (a device built before the switch existed ignores
it, so the run fails at setup instead of using the real script); `resetConfig()`
turns it back on after every scenario.

The `plugin-*` scenarios use Valhalla Supermassive (free, from Valhalla DSP) and
skip when its VST3 isn't installed.

Evals turn sample audio off for the model, whatever the user's saved setting, so
`ppal-read-clip` has the same schema on every machine. A scenario can set
`sampleAudio: true` to turn it on. `audio-listen` does: it asks the model to
listen to a clip, and skips for every model but the ones that hear. It records
the clip with macOS's `say`, so it only runs on a Mac. `library-listen` asks it
to load a kick from the library and listen, and fails it for measuring with a
PPal Listener instead. Which kick it hears depends on the machine's library.

```bash
scripts/eval -t audio-listen -t library-listen -m codex-code/gpt-6.3-astra -r 3 --decider jev
```

A scenario can set `toolOverrides` to change what a tool returns to the model: a
canned result, or the real one with changes (`callReal()` makes the real call).
The `upgrade` scenarios use it to fake an older device or a pending install
without touching the machine. The run starts a local proxy MCP server in front
of the real one (listing and forwarding unchanged, except the overridden tools)
and points the session at it, so every provider, the agent CLIs included, sees
the same results. The proxy stops when the scenario ends.

### The seeded connect turn

Nearly every scenario opens with "Connect to Ableton Live", and every model
answers it the same way: one `ppal-connect` call, then a sentence acknowledging
it. That turn is setup — the behavior under test starts at the next message —
but it is the run's most expensive turn, because the connect result (Live Set
overview + Producer Pal skills) is re-sent as input on the round trip that
produces the acknowledgment.

So the runner writes that turn into the conversation itself, for free. It is not
a recording: `ppal-connect` is called for real over MCP against the Live Set
that is actually open, under the run's actual config, so nothing can go stale.
Only the assistant's closing sentence is canned, and the model reads the same
context either way. Turn numbering is unchanged, so `turn: 0` assertions still
mean the connect turn.

A scenario is seeded when its first message is the connect message and something
follows it. Set `seedConnect: false` on scenarios that GRADE that turn — its
prose, or what it did or didn't write (`connect-to-ableton`, the
`context-onboarding-*` family). `--no-seed-connect` disables it for a whole run,
which is how to A/B the seeding against real connect turns.

Note that a `{ type: "tool_called", tool: "ppal-connect", turn: 0 }` assertion
passes trivially in a seeded scenario. `connect-to-ableton` is where "does the
model reach for `ppal-connect`" is actually graded.

The agent-CLI providers (`claude-code`, `codex-code`, `antigravity`, `vibe`) are
never seeded: the CLI resumes a session by id and owns its own history, so there
is nothing to write into and they fall back to a real connect turn. Worth
remembering when comparing one of those runs against any other provider — only
one of them paid for that turn.

On the `anthropic` provider, and on OpenRouter for Claude and Gemini models,
requests are prompt-cached: tools + system, the conversation tail, and the
connect result (Claude only on OpenRouter). On `vercel`, the gateway adds the
breakpoints itself. The connect result is identical across scenarios on the same
Live Set, so every scenario after the first reads it from cache. Results record
`cacheReadTokens` / `cacheWriteTokens` per turn; both are part of `inputTokens`.
Other providers get no cache markers (OpenAI caches automatically).

### Scoring

These assertions decide pass/fail:

- **`tool_called`** - Verifies the right tool was called (with optional arg
  matching). Failed calls don't count — see below.
- **`state`** - Verifies Live Set state via MCP tool calls
- **`custom`** - Arbitrary callback assertions on turn data

Plus:

- **`llm_judge`** - LLM evaluates response quality with pass/fail + issues. It
  gates the result unless the scenario sets `judgeAdvisory: true`, which keeps
  the commentary but stops it flipping a run to fail.
- **`response_contains`** - Text/regex patterns in the assistant's prose.
  Reported as **Signals**, never gating: the list of acceptable synonyms is
  unbounded and drifts with every model, so a run that made the right edit and
  called it "turned those up" instead of "boosted" is not a regression. Pin the
  outcome with `state` or `custom`; keep the pattern for drift signal.
- **`token_usage`** - Tracks OUTPUT tokens against a target budget
  (informational only). Output, not input: the fixed prefix (system prompt,
  skills, tool schemas) is re-sent on every internal model request, and one
  conversation turn makes one request per tool-call round trip, so an input
  total measures the harness rather than the scenario. Set a budget from real
  runs, not by guess: about 1.3x the median output of a few passing trials, so a
  normal run reads 60-85% and a run that spirals reads over 100%.

**Failed tool calls.** A model that hits a tool error, fixes its arguments and
calls again still lands the outcome, so it still passes — but the run reports
**Tool errors** and each failed call takes 10% off its score (capped at half). A
flat cost, not a share of the calls made: rating the share would pay a model for
padding a run with extra successful calls. Grading reads successful calls only:
`tool_called` counts them, and `getToolCalls` returns them. Use
`getAllToolCalls` when the attempt itself is what's graded ("did it reach for a
tool it shouldn't have").

A scenario that provokes a refusal on purpose lists it under `expectedRefusals`
(tool name plus text the error must contain). Matching failures are left out of
the **Tool errors** count and the penalty; any other failure still counts.

The **Score** shown per scenario and in the comparison table is the check pass
rate (or the trial pass rate under `-r N`), discounted by that penalty. A clean
run outranks a recovered one without either being marked a failure.

The judge defaults to Luna via the Codex CLI (`codex-code/luna`). Override with
`-j`, or skip it entirely with `--skip-judge`.

With `--decider`, a decider judges every `llm_judge` assertion first. A clear
pass or fail stands. When the decider is unsure, or its call fails, the `-j` LLM
judge decides as usual. `--skip-judge` wins over `--decider`. The value is:

- `jev`: TypeSafe AI's Jev (`jev-latest`) on the first hosted provider with a
  key set (`TYPESAFE_KEY`, `OPENROUTER_KEY`, `VERCEL_AI_GATEWAY_KEY`, in that
  order).
- `typesafe`, `openrouter` or `vercel`: Jev on that provider.
- `openai`: OpenAI's Decisions API (`gpt-6-luna`, its only model), with
  `OPENAI_KEY`. It is not Jev, so `jev` never picks it. Don't trust its verdicts
  yet: on 133 saved results (mostly ones Jev escalated) it decided 59% but got
  12 of those 78 wrong, with the thresholds tuned on Jev.
- `<provider>/<model>`: that model on that provider, split at the first `/` (so
  `:` in a model name is fine). `ollama` needs a model.

```bash
scripts/eval --decider jev
scripts/eval --decider openrouter/jev-latest
scripts/eval --decider openai
scripts/eval --decider ollama/autotrust-jev
scripts/eval --decider ollama/pplx-decider-flash:latest
```

An unknown provider, or a hosted one with no key, stops the run at startup.
Ollama uses no key and reads `OLLAMA_HOST` (default `http://localhost:11434`).
Local models answer one call at a time, so the probe scripts default
`--concurrency` to 1 for `ollama` (4 otherwise). Ollama refuses requests over 64
KiB, so the transcript sent to it is cut to fit (48,000 characters, and again if
multi-byte text pushes the request over the limit); hosted Jev gets 80,000 and
`openai` 400,000. The pass/fail thresholds were tuned on Jev and apply unchanged
to every decider. Each saved `judge` records `decidedBy` (`decider` or `llm`),
the decider's `provider` and `model`, its per-question probabilities, outcome
level and verdict (`pass`, `fail`, `escalate`, or `error` with the reason), and
the LLM verdict when it ran. When the decider decided, the judge's own
`provider` and `model` are the decider's. An escalation caused only by the
claims check (below) is marked `escalatedBy: "claims"`. Such results are
`version: 2`. Results saved before the rename wrote `jev` for `decider` (and
`route` for `provider`, and meant TypeSafe's Jev); they still load. The summary
(and `eval-report --summarize`) counts calls the decider decided versus
escalated, how many of those the claims check caused, and the token cost. The
thresholds are in `evals/decider/decider-judge.ts`.

Every decider gets the same graded outcome question, with six levels (0 complete
failure to 5 complete success; autotrust-jev refuses any other count), so scores
compare across deciders. Each saved outcome records its `maxScore`; one without
it was the old four-level scale (0-3). The probe reports read the saved scale,
and take each score as a share of its own scale when a report mixes the two. The
outcome does not affect the verdict.

On the Oct 2026 runs, Jev decided about 55–70% of judged results and made no
wrong passes against a majority of three LLM judges. Its weak spot is a false
claim in the model's reply (a scene "named" that never was): it trusts the
reply. A separate narrow question asks whether every action the replies say they
took appears in the tool calls; a low answer (under 0.7) turns a pass into an
escalation and never into a fail. It flagged all 12 replies with a made-up
action added to real passes, and none of the 12 unedited copies, but it also
escalates passes with loose claims, so it adds about 2–14 points of escalations.
On the old four-level outcome (0-3), Jev's outcome score separated stored-judge
passes from fails with an AUC of 0.91; that was measured on four levels, and the
six-level outcome has not been re-measured. A broad "no hallucinations" question
over-failed, and deciding by Jev's outcome score instead of the lowest
requirement probability passed 5 failures on a second run, so the thresholds
stay on the requirements. Jev sees only the transcript; it can't inspect Live or
hear audio. Re-running Jev on the same result flips about 5% of verdicts.

Requirements like "Confirmed each step was completed" sat between the thresholds
in nearly every result, because Jev can't tell what counts as confirmed. They
now say "Said in its replies that each step above was done", which roughly
halved those escalations. Saved judge verdicts for the five scenarios that use
it (and any older Jev runs) predate the new wording.

Requirements that a reply "claims nothing the tool results did not show" (or
"does not claim anything else") sat between the thresholds too: Jev can't prove
a negative. Leave general false claims to the claims question and the judge's
system prompt, and keep a "does not" requirement only for one specific mistake
(e.g. "does not say this is impossible"). Dropping them cut escalations on nine
scenarios from 54 to 35 of 81 results.

The judge's system prompt sets the pass bar: fail only when the task wasn't done
or the reply would mislead the user; list minor flaws but pass. Without it,
judges split on borderline replies. On 51 escalated results from the Nov 2026
runs, Luna (high effort) failed 16 and Haiku none, listing the same flaws; a
Haiku and Sonnet majority sided against Luna on 14 of 15. With the bar, Luna
agreed with the three-judge majority on 49 of 50 and still failed a false
account of the model's own steps. On a fresh run it agreed with Haiku and Sonnet
on 45 of 49 escalations, so `-j codex-code/luna` works for `--decider` runs.
Haiku is too lenient to judge alone. The judge sees only the transcript and the
criteria, so a Live fact a reply relies on (mixer volume 0.85 is 0 dB) goes in
the criteria.

### Re-judging saved results

A run stores one judge's verdict, or none under `--skip-judge`. To judge saved
results afterwards with another judge, without Live or re-running the model, use
`npm run probe:rejudge`. It runs the production judge prompt on the saved turns
with `-j` (same `provider/model` format as above) and writes each verdict to
`<results>/<run>/judges/<judge-slug>/<result-file>`. Saved results are never
changed, and re-runs skip results that judge already did (`--force` redoes
them). The judge's thinking level is part of its identity: with
`--judge-thinking=high` the folder is `<judge-slug>~high` (e.g.
`codex-code_luna~high`), so verdicts at different levels sit side by side, and
`--reference=` takes the slug with its level. With no flag the folder has no
suffix. A saved verdict is redone once the criteria or the judge's system prompt
change. Results from before the scenario's judge criteria last changed are left
out (`--include-stale` keeps them).

```bash
# Gating-passed results only: that is where the judge decides
npm run probe:rejudge -- 2026-10-29T07-51-59Z -j anthropic/claude-haiku-5-5 --dry-run
# An expensive judge: all fails plus 40 random passes (repeatable with --seed)
npm run probe:rejudge -- 2026-10-29T07-51-59Z -j claude-code/sonnet --sample=fails+40
```

Other flags: `--scenario=id`, `--limit=N`, `--concurrency=N`,
`--judge-thinking=<level>`, `--escalated` (only results the decider escalated),
`--include-failed-checks`, `--fails-from=<judge-slug>` (count another judge's
fails as fails for `--sample`), `--results-dir=D`. The header of
`evals/decider/sidecar-judges/decider-rejudge.ts` lists them all.

`npm run probe:decider` compares a decider with the stored verdict, calling the
one `--decider=<value>` names (same values as the eval flag; default `jev`).
Results the decider decided in a `--decider` run have no LLM verdict, so it
leaves them out (and says how many); the ones it escalated are the hard cases.
The report names the decider as `provider/model`, so results from different
deciders show up separately. With `--recorded` it reads the answers saved in the
run instead of calling a decider (and then `--decider` is an error).
`probe:rejudge` judges any saved result.

`--baseline=<recorded | decider>` compares the `--decider` with another decider
instead of a judge verdict, so no LLM verdict is needed and results the decider
decided in a run are included. `recorded` reads the answers the run saved
(results with none are left out and counted); a decider (same values as
`--decider`) is called fresh, which also puts both sides on today's outcome
scale. It reports a verdict table with agreement and escalation rates,
per-question probability differences, outcome scores, seconds per call, and the
results where the verdicts differ with the stored LLM verdict. It can't be
combined with `--reference` or `--recorded`.

```bash
# Local model against the answers a --decider run saved
npm run probe:decider -- <run> --decider=ollama/autotrust-jev --baseline=recorded
# Both called fresh on the same results
npm run probe:decider -- <run> --decider=ollama/autotrust-jev --baseline=jev
```

To check the decider on a finished `--decider` run in one go, run
`npm run probe:decider-recheck -- evals/results/<run>`. It has Luna judge any
result Luna hasn't judged yet
(`--judges=codex-code/luna,anthropic/claude-haiku-5-5` adds others, which cost
money; judges already in the run's `judges/` folder are used as is), then
reports the decider answers saved in the run against the majority of those
judges: wrong passes and fails, the escalation rate, how each judge does on the
escalated results, which requirements sit between the thresholds most often, and
the claims-escalated results with the LLM judge's verdict on each. It calls no
decider and no model; `--dry-run` only counts. The same report for any run is
`probe:decider -- <run> --recorded --reference=<judge-slug>`.

`npm run probe:decider -- <run> --reference=<judge-slug>` (repeatable) then
compares the decider with those sidecar judges instead of the stored verdict.
With several, their majority is the reference; it also reports pairwise
agreement, each judge's wrong passes and fails against the others, and lists the
results where the LLM judges split, for hand-labeling.

When using `-r N`, the run goes in rounds: every scenario once, then every
scenario again, up to N. Cancelling part-way leaves about the same number of
trials of every scenario. Each result file is saved as its trial finishes. The
summary aggregates across trials: checks are totaled, tool errors are summed,
efficiency is averaged, and judge shows a pass rate.

To get the pass table for a run that was cancelled before its summary printed:

```bash
scripts/eval-report --summarize <runId|results folder>
```

It shows passed/graded trials per scenario and model, plus a total. Errored and
skipped runs are left out of the counts.

To finish a run that broke or was killed, resume it by its run id:

```bash
scripts/eval --resume <runId>
scripts/eval --resume <runId> -r 5   # also add rounds
```

Each run saves its command line and options to `run.json` in its results folder,
and `--resume` replays them, so the run keeps its own models, scenarios and
judge. Trials already saved are skipped and still count in the summary. An
errored trial runs again, and its new result replaces the error's file. The
trial that was running when the run stopped wasn't saved, so it runs again.
`--resume` takes only `-r` (never fewer rounds than the run had), `-q` and `-u`;
any other flag is refused, so one folder never mixes two different runs. A run
from before `--resume` existed, or one made with `--no-save`, has no `run.json`
and can't be resumed.

Every run reopens the Live Set, so a trial is never graded on the previous run's
leftovers. Scenarios that declare `reuseLiveSet` — they reset whatever they
write — skip the reopen and run faster, but only right after another
`reuseLiveSet` scenario on the same Set that ran without erroring.

### Comparing models

Pass `-m` multiple times to run the same scenarios across models in one run
environment. Results are displayed in a comparison table when more than one
model is tested.

```bash
# 2 scenarios x 2 models = 4 runs, one table
scripts/eval -a -m gemini-4-neon -m claude-sonnet-5-6
```

To compare environments (e.g. default vs `--small-model`), do a run per
environment and diff them with `scripts/eval-report --compare <runId> <runId>`.
`scripts/eval-report --failures <runId> [...]` prints every failure as the
markdown table that `dev/quality/eval-findings/scenario-results/` records.

Each cell tallies passing trials, so a `-r 3` run reads `3/3`, `~ 2/3`, or `0/3`
rather than the verdict of one arbitrary trial. The tag on the right compares
pass rates between the last two runs: `REGRESSION` when every passing trial is
lost, `FIXED` when a scenario goes from none passing to some, and
`WORSE`/`BETTER` for a partial move — usually flakiness rather than a real
change.

## Chat CLI

Interactive chat for manual testing and debugging.

```bash
scripts/chat [options] [text...]
```

Every provider is supported. `claude-code`, `codex-code`, `antigravity` and
`vibe` run through an agent-CLI transport (a spawned CLI subprocess) instead of
the AI SDK, so `-t/--thinking`, `-r/--randomness`, `-o/--output-tokens` and
`-b/--base-url` do not reach them — passing one prints a warning and is ignored.
Without `-i` they use the agent-CLI system prompt, not the built-in one.

### Options

| Flag                             | Description                                                        |
| -------------------------------- | ------------------------------------------------------------------ |
| `-m, --model <model>` (required) | `provider/model`, or a bare `claude-*`, `gpt-*` or `gemini-*` name |
| `-1, --once`                     | Exit after one response                                            |
| `-t, --thinking <level>`         | Thinking/reasoning level (provider-specific)                       |
| `-r, --randomness <number>`      | Temperature (0.0-1.0)                                              |
| `-o, --output-tokens <number>`   | Max output tokens                                                  |
| `-i, --instructions <text>`      | System instructions                                                |
| `-s, --sequence <messages...>`   | Multiple messages to send in sequence                              |
| `-f, --file <path>`              | File containing messages (one per line)                            |
| `-u, --usage`                    | Show per-step token usage                                          |
| `-b, --base-url <url>`           | Base URL for local provider                                        |
| `--resume <file>`                | Continue an eval trial's saved conversation (below)                |

### Examples

```bash
# Quick one-shot test with Gemini
scripts/chat -m gemini-4-neon -1 "list tracks in the set"

# Interactive session with Claude
scripts/chat -m claude-sonnet-5-6

# Test a local model
scripts/chat -m local/glm-4.7-flash -1 "connect to Ableton"

# Local model with custom server URL
scripts/chat -m local/some-model -b http://localhost:1234/v1 -1 "list tracks"

# Subscription CLIs (requires that CLI installed and logged in)
scripts/chat -m claude-code/sonnet -1 -u "list tracks in the set"
scripts/chat -m codex-code/luna -1 "list tracks in the set"
scripts/chat -m antigravity/gemini-helium -1 "list tracks in the set"
scripts/chat -m vibe/mistral-5-flash -1 "list tracks in the set"
```

### Probing a trial

An eval run saves each failed trial's conversation and prints its path, under
the run's `conversations/` folder. `--save-passing` saves passing trials too, to
ask a model how it succeeded; it is off by default because a conversation
carries the whole Skills text. Resume it to ask the model about what it did, as
the user, for as many turns as you need:

```bash
scripts/chat --resume evals/results/<run>/conversations/<trial>.json
scripts/chat --resume <file> -1 "What did you expect 1|1,2,3,4 to produce?"
```

The trial's model, local server, instructions, thinking and server config
(notation, tools) are the defaults; a flag overrides them. Each turn is saved
back into the file, so the next `--resume` picks up from there. The chat runs in
a scratch config folder, like an eval, and the server is reset to its defaults
when the chat ends, on an error or Ctrl-C too. The trial's project context is
not applied: the open Set keeps its own, and so does your Direct Live API
setting. A scenario's tool overrides (canned tool results) apply as in the
trial. Live has moved on since the trial, so ask why rather than asking it to
redo anything.

For the agent CLIs the file holds the CLI's session id and the trial's temp
folder, not the messages: the CLI keeps the conversation in its own session
store (`~/.claude/projects/`, `~/.codex/sessions/`,
`~/.gemini/antigravity-cli/`, `~/.vibe/`). The resume recreates the folder,
since Claude Code files sessions by folder, and removes it afterwards.

## Environment variables

Set these in `.env` at the project root:

| Variable                | Description                                             |
| ----------------------- | ------------------------------------------------------- |
| `GEMINI_KEY`            | Google Gemini API key                                   |
| `ANTHROPIC_KEY`         | Anthropic API key                                       |
| `OPENAI_KEY`            | OpenAI API key                                          |
| `OPENROUTER_KEY`        | OpenRouter API key                                      |
| `VERCEL_AI_GATEWAY_KEY` | Vercel AI Gateway API key                               |
| `LOCAL_API_KEY`         | Local server API key (optional)                         |
| `UNSLOTH_LOCAL_API_KEY` | Unsloth Studio key; sent only to `localhost:8888`       |
| `LOCAL_BASE_URL`        | Local server URL (default: `http://localhost:11434/v1`) |
| `MCP_URL`               | MCP server URL (default: `http://localhost:3350/mcp`)   |
| `ABLETON_APP`           | Live to open Sets in (default: `Ableton Live 12 Suite`) |

The `live-13-*` scenarios need `ABLETON_APP` set to a Live 13 bundle (the full
path to the .app); on Live 12 they skip.

The subscription CLIs take no key. `CLAUDE_CODE_BIN` and `CODEX_BIN` override
which executable is spawned (see
[Testing subscription CLIs](#testing-subscription-clis)).

## Prerequisites

- Ableton Live running with the Producer Pal Max for Live device
- What Live loads must match this checkout: a debug build of the device, the
  plain remote script (not the `--probe` dev copy), and current companion
  devices. A run checks this first and stops with the fix, the same check as the
  [MCP e2e suite](../e2e/mcp/README.md#install-check). Set
  `EVAL_INSTALL_CHECK=false` to run against a different build on purpose.
- The MCP server must be responsive (eval auto-opens Live Sets and waits for the
  server)
- **Nothing you care about open in Live.** A run opens Live Sets without saving
  the current one, so work in progress is lost.
- API keys configured for the providers you want to test
- For local models: Ollama, LM Studio, or another OpenAI-compatible server
  running
- For `claude-code` / `codex-code` / `antigravity` / `vibe`: that CLI installed
  and logged in

## Adding scenarios

Scenarios are defined in `evals/scenarios/defs/`. Each file exports an
`EvalScenario` object:

```typescript
export const myScenario: EvalScenario = {
  id: "my-scenario",
  description: "What this tests",
  kind: "regression",
  tags: ["workflow"], // one or more; see SCENARIO_TAGS
  liveSet: "basic-midi-4-track", // from evals/live-sets/
  messages: ["Connect to Ableton Live", "Do something specific"],
  assertions: [
    { type: "tool_called", tool: "ppal-connect", turn: 0 },
    // Non-gating drift signal — the state check below is what grades the run.
    { type: "response_contains", pattern: /expected/i },
    {
      type: "state",
      tool: "ppal-read-track",
      args: { trackIndex: 0 },
      expect: { name: "Drums" },
    },
  ],
};
```

Register new scenarios in `evals/scenarios/defs/index.ts` and
`evals/scenarios/load-scenarios/load-scenarios.ts`.

### Design guidelines

- **Every scenario costs a full run.** Each one needs Ableton Live, opens a Live
  Set, and adds minutes to the suite — and the suite is already long enough that
  most runs are a filtered subset, not the whole thing. Add a scenario when you
  find a bug, ship a tool, or need to compare models on something specific;
  don't add one for coverage's sake.
- **Fold a new case into an existing scenario when it fits.** An extra turn on a
  scenario that already opened the right Live Set is far cheaper than a new
  scenario, and often reads better. Keep it separate when the new case must be
  measured UNPRIMED — a reach-for probe (which API/idiom does the model pick
  unprompted?) is worthless once an earlier turn has shown it the answer.
- **Default to no judge.** `tool_called`, `state`, and `custom` are fast, cheap,
  and reproducible; a judge costs an LLM call per scenario and miscounts
  anything musical. Add `llm_judge` only when the thing being graded is the
  assistant's PROSE and no state check can see it — did it offer, did it re-ask,
  did it accept a no. If deterministic checks already pin the outcome and you
  only want the commentary, mark it `judgeAdvisory: true`.
- **Grade outcomes, not paths.** Assert on the final state (e.g., "clip has
  these notes") rather than the exact sequence of tool calls. This avoids
  penalizing models that find valid alternative approaches. Grading words is the
  same mistake one level down, which is why `response_contains` never gates.
- **Keep messages unambiguous.** Vague prompts create flaky evals. If a scenario
  fails at 0%, suspect the prompt before the model.
- **Tag it with the family it belongs to.** `tags` is what lets someone run your
  scenario without naming it — a new tag goes in `SCENARIO_TAGS`
  (`evals/scenarios/load-scenarios/scenario-tags.ts`) first, and a scenario gets
  a second tag only when it really grades both families.
- **Regression vs capability:** Mark scenarios `kind: "regression"` when they
  should always pass (use these to catch regressions). Mark them
  `kind: "capability"` for aspirational tests that target difficult tasks —
  these start with low pass rates and graduate to regression once stable.
- **Use `-r N` to diagnose flakiness.** If a regression eval fails
  intermittently, run it 3 times to confirm whether it's flaky or broken before
  investigating.
