# Recorded runs

Every full-suite eval run, with its commit and totals. Per-scenario results are
in [scenario-results/](scenario-results/README.md); the index is
[README.md](README.md).

`evals/results/` is gitignored, so a run stays comparable only if its numbers
are here. **Record the commit.** Without one, a diff between two runs credits
the model for a fix that landed in between: `duplicate-loop` read as "luna
fails, gemma passes" until run 2 turned out to predate the refusal of
`start`/`length` beside `duplicateLoop`.

**Runs 1–44 saw the developer's own memory.** The server read the real
`~/.producer-pal`, so every connect carried that machine's memory index (sample
paths, kit notes, "rewrite notes rather than transform them"), and it changed
between runs. Later runs give each scenario an empty scratch folder. Where a
scenario's result could hinge on memory (context, onboarding, how a model edits
notes), compare across that line with care.

**Luna on Codex read only part of the Skills before run 46.** Codex kept about
10,000 of the connect result's 17,454 tokens, the head and the tail, and dropped
the middle (devices and mixing among it). Which run that began at isn't known.
Run 46's re-runs with the Skills cut short did no better than with them whole,
so it is a caveat on those runs, not a reason to discard them.

| #   | model              | mode              | commit       | trials | ran | pass      | input  | wall   |
| --- | ------------------ | ----------------- | ------------ | ------ | --- | --------- | ------ | ------ |
| 1   | gpt-5.6-luna       | default           | not recorded | 3      | 231 | 186 (81%) | 84.4M  | 2h05m  |
| 2   | gpt-5.6-luna       | default           | `c3a8484fb`  | 3      | 276 | 249 (90%) | 115.4M | 3h23m  |
| 3   | gemma-4-26b-a4b    | `--small-model`   | `90ead3407`  | 1      | 59  | 41 (69%)  | 3.4M   | 33m    |
| 4   | gemma-4-26b-a4b    | `--small-model`   | `90ead3407`  | 1      | 59  | 40 (68%)  | 3.1M   | 35m    |
| 5   | gemma-4-26b-a4b    | default           | `90ead3407`  | 1      | 92  | 74 (80%)  | 17.0M  | 1h04m  |
| 6   | gpt-5.6-luna       | default           | `b2e472eb0`  | 3      | 64  | 45 (70%)  | 51.6M  | 1h12m  |
| 7   | gpt-5.6-luna       | default           | `92c6e7f06`  | 3      | 301 | 264 (88%) | 129.7M | 4h00m  |
| 8   | gpt-5.6-luna       | default           | `47adbc056`  | 3      | 301 | 270 (90%) | 124.6M | 2h56m  |
| 9   | gpt-5.6-luna       | default           | `d5971a5bd`  | 3      | 301 | 273 (91%) | 130.7M | 4h11m  |
| 10  | gpt-5.6-luna       | default           | `ba97d9173`  | 3      | 300 | 268 (89%) | 131.0M | 2h52m  |
| 11  | qwen3.8-27b        | `--small-model`   | `ba97d9173`  | 1      | 65  | 55 (85%)  | 4.1M   | 1h31m  |
| 12  | qwen3.8-27b        | `--small-model`   | `ba97d9173`  | 1      | 65  | 54 (83%)  | 3.8M   | 1h17m  |
| 13  | qwen3.8-27b        | `--small-model`   | `ba97d9173`  | 1      | 65  | 56 (86%)  | 4.4M   | 1h39m  |
| 14  | gpt-6-luna         | default           | `3a468481c`  | 2      | 198 | 173 (87%) | 98.4M  | 1h58m  |
| 15  | gpt-6-luna         | default           | `144eead60`  | 3      | 355 | 317 (89%) | 167.1M | 4h15m  |
| 16  | gemma-4-31b        | `--small-model`   | `144eead60`  | 1      | 74  | 66 (89%)  | 4.0M   | 2h06m  |
| 17  | gemma-4-31b        | `--small-model`   | `144eead60`  | 1      | 75  | 63 (84%)  | 4.4M   | 2h08m  |
| 18  | gpt-6-luna         | default           | `4852e3680`+ | 3      | 381 | 341 (90%) | 174.2M | 3h24m  |
| 19  | claude-haiku-5-5   | default           | `4852e3680`+ | 3      | 381 | 375 (98%) | 102.2M | 1h14m  |
| 20  | gpt-6-luna         | default           | `6f48b19be`  | 3      | 381 | 343 (90%) | 174.0M | 2h49m  |
| 21  | claude-haiku-5-5   | default           | `6f48b19be`  | 3      | 381 | 369 (97%) | 99.3M  | 1h45m  |
| 22  | gpt-6-luna         | default           | `37c11203b`  | 3      | 381 | 340 (89%) | 175.0M | 2h34m  |
| 23  | claude-haiku-5-5   | default           | `37c11203b`  | 3      | 381 | 370 (97%) | 100.4M | 1h19m  |
| 24  | claude-sonnet-5-5  | default           | `e90a887ba`+ | 3      | 381 | 377 (99%) | 91.4M  | 1h26m  |
| 25  | gpt-6.1-terra      | default           | `e90a887ba`+ | 3      | 381 | 371 (97%) | 139.3M | 4h20m  |
| 26  | gpt-6-luna         | default           | not recorded | 3      | 390 | 343 (88%) | 177.0M | 3h14m  |
| 27  | claude-haiku-5-5   | default           | not recorded | 3      | 390 | 376 (96%) | 97.3M  | 1h35m  |
| 28  | qwen3.8-27b        | default           | `49eea231d`  | 3      | 392 | 371 (95%) | 79.4M  | 12h07m |
| 29  | gpt-6-luna         | `thinking:high`   | `49eea231d`? | 3      | 390 | 379 (97%) | 173.3M | 5h05m  |
| 30  | claude-haiku-5-5   | default           | `49eea231d`? | 3      | 390 | 383 (98%) | 98.2M  | 1h33m  |
| 31  | gpt-6-luna         | `thinking:high`   | `6c1b9b427`? | 3      | 393 | 380 (97%) | 180.5M | 5h44m  |
| 32  | claude-haiku-5-5   | default           | `6c1b9b427`? | 3      | 393 | 381 (97%) | 101.8M | 2h16m  |
| 33  | qwen3.8-27b        | `--small-model`   | `6c1b9b427`? | 3      | 231 | 214 (93%) | 15.4M  | 4h05m  |
| 34  | gpt-6-luna         | `thinking:high`   | `fc8f151e6`  | 3      | 393 | 379 (96%) | 163.5M | 7h06m  |
| 35  | claude-haiku-5-5   | default           | `fc8f151e6`  | 3      | 393 | 386 (98%) | 89.9M  | 1h26m  |
| 36  | muse-glimmer-30b   | `--small-model`   | `01219a45c`  | 3      | 228 | 201 (88%) | 14.9M  | 2h38m  |
| 37  | qwen3.8-flash-next | default           | `c8edb1676`  | 3      | 402 | 393 (98%) | 84.9M  | 5h53m  |
| 38  | deepseek-v4-flash  | default           | `c398d5cc2`? | 3      | 402 | 376 (94%) | 67.3M  | 13h03m |
| 39  | qwen3.8-flash-next | default           | `0a04078a9`  | 3      | 408 | 395 (97%) | 88.8M  | 6h13m  |
| 40  | inkling-2-mini     | `thinking:medium` | `c7d029dfb`  | 3      | 408 | 395 (97%) | 100.8M | 10h26m |
| 41  | gpt-6-luna         | `thinking:high`   | `a25c62a4e`  | 3      | 417 | 407 (98%) | 168.2M | 6h15m  |
| 42  | claude-haiku-5-5   | default           | `a25c62a4e`  | 3      | 417 | 412 (99%) | 95.7M  | 1h28m  |
| 43  | qwen4-35b-a3b      | default           | `a25c62a4e`  | 3      | 417 | 385 (92%) | 73.8M  | 2h33m  |
| 44  | qwen4-35b-a3b      | default, Unsloth  | `8f18684dd`  | 3      | 444 | 406 (91%) | 86.5M  | 3h14m  |
| 45  | qwen4-35b-a3b      | default, Unsloth  | `52dc0f322`  | 3      | 432 | 403 (93%) | 85.7M  | 3h40m  |
| 46  | gpt-6-luna         | default           | `9f369c01e`? | 3      | 437 | 387 (89%) | 203.9M | 3h27m  |
| 47  | gpt-6-luna         | `thinking:high`   | `9ceddc04b`  | 3      | 441 | 429 (97%) | 203.2M | 4h16m  |
| 48  | gpt-6-luna         | `thinking:high`   | `0db4e1dfe`  | 3      | 471 | 441 (94%) | 345.4M | 4h25m  |
| 49  | claude-haiku-5-5   | default           | `0db4e1dfe`  | 3      | 470 | 458 (97%) | 139.3M | 2h20m  |
| 50  | qwen4-35b-a3b      | default, Ollama   | `a79994143`  | 3      | 470 | 426 (91%) | 113.7M | 6h25m  |

**Run 6 was stopped after 22 of 101 scenarios** and is not a suite result — the
70% is over the scenarios it reached, which are the expensive front of the list.
It was killed on purpose: `swing-and-quantize` and `melody-transforms` had both
gone 3/3 to 0/3 against run 2, and bisecting that mattered more than finishing.
See
[Where a fragment sits can cost more than what it says](wording-changes.md#where-a-fragment-sits-can-cost-more-than-what-it-says).
Do not compare its percentage to any full run.

**Run 15 is missing six scenarios** new in 2.5.0, which were not registered yet,
and 2 of its trials never ran. Runs 16 and 17 are n=1, so a single red cell is
noise.

**Runs 18 and 19 are stitched across two commits.** The full suite ran at
`4852e3680`. Three eval fixes then landed: the graders read every successful
call in a turn, a `reuseLiveSet` scenario no longer inherits a Set a non-reuse
scenario changed, and `synced-lfo-meter-invariance` asks for an LFO shape. The
33 scenarios those fixes touch were re-run at ×3 on `5ab932b03` and replace
their full-run trials. Product code moved 5 commits in between, none touching
what a successful clip or transform write returns. As run, before the stitch:
luna 331 (87%), haiku 370 (97%). Wall is scenario time. Run 19 is the first
recorded Anthropic API run.

**Runs 20 and 21 are the 2.5.0 pre-release check**, on a fresh remote script and
after the Skill and tool-description trims. Two regressions they found were
fixed after the run and are not in their totals: the automation Write section
had lost its line format (luna `automation-write-curve` 0/3, 36 envelope target
errors), and an empty Drum Rack hid the one-instrument refusal reason (luna
`device-preset-swap-by-name` 1/3). Wall is first to last trial.

**Runs 22 and 23 are the 2.5.0 final check**, run as one invocation with both
models interleaved, so wall is scenario time. They are graded with the old
`locator-navigation` check, which failed a copy placed by bar number; the grader
now checks only where the copy landed.

Runs 1-9, 14 and 18-27 are `--skip-judge`, so they are deterministic checks
only. Runs 10-13 and 15-17 ran the judge, but no trial failed on the judge
alone, so their numbers compare. Gemma and qwen run local (LM Studio,
`-b http://localhost:1234/v1`) and cost nothing, but their token totals measure
the same thing. Small-model mode skips 34 of the 93 scenarios (36 of 101 by run
11).

**Run 10 was stitched from four segments.** Codex refused luna three times in
three hours ("Selected model is at capacity"), and the harness stops after three
scenarios in a row never start. Each restart re-ran only the scenarios still
short of three real trials, and a scenario's three trials always come from one
segment. Its 2h52m is scenario time; the wall clock was ~4.5h. The abort message
now says when the provider, not Live, is the cause.

**Run 14 is a different model.** The eval's `luna` alias moved from
`gpt-5.6-luna` to `gpt-6-luna` on 2026-09-22, so compare it to runs 1-10 as a
model change, not a code change. Run 14 is also n=2, so a single failed trial
moves a cell further than in a ×3 run. Its two `path-topath-devices` trials are
regraded: they failed only on a grader that predated the `d+` append path, fixed
in the commit that recorded the run; as run, the total was 171 (86%). The 0/2
scenarios were re-run at ×2; those extra trials are not in its totals.

**Input tokens are the number to move** when trimming tool and param
descriptions. That is why a run records its totals and not only its failures.

**Runs 3-5 are n=1 and cannot detect a regression.** 11 of 59 small-model
scenarios flipped between runs 3 and 4 — same model, same commit, same flags. A
single red cell in a gemma column is noise, not a finding.

**Runs 24 and 25 are stitched and judge-free.** Both ran together with
`--skip-judge`, then were finished by same-day re-runs: Sonnet's Anthropic
credits ran out on its last 7 scenarios, and Terra hit the Codex usage limit
twice. The commits in between touched only the eval harness, the chat UI and
docs, so the device code is `e90a887ba`'s throughout. Sonnet's re-runs were the
first with prompt caching; 88.7M of its 91.4M input was uncached. Wall is
scenario time.

**Runs 26 and 27 have no commit.** They ran together, `--skip-judge`, early on
2026-10-29, before that day's commits; dev's tip at the start was `7ab0d197b`,
but which build was in Live wasn't recorded. Wall is scenario time.

**Runs 28-30 ran the judge** (`--jev`, with Haiku deciding when Jev was unsure),
so unlike runs 18-27 a trial can fail on the reply alone. Runs 29 and 30 ran
together; their folder has no `run.json`, so `49eea231d` (dev's tip at the
start) is a guess. Run 28 is qwen's first default-mode run, on a release build.
Its one errored trial (`automation-no-remote-script`, which needed a debug-only
switch) passed on a re-run and is not in the total. Wall is scenario time.

**Run 29 is a settings change, not a code change.** Luna ran at `thinking:high`:
7× run 26's reasoning tokens and 1.8× its output. Most of its gain over run 26
comes from that, so compare it with runs 26 and 30, not as a code result. Haiku
ran at the same effort in runs 27 and 30, so its moves are the ones that track
code.

**Runs 31-33 are the 2.6.0-rc1 check** (Live 12.4.16). None has a recorded
commit: `6c1b9b427` was dev's tip when they started, and the harness needed at
least `3909bb23e` for `--judge-thinking`. Runs 31 and 32 ran together on another
machine; run 33 ran alongside on this one. All three ran `--jev` with Luna at
high effort judging escalations, where runs 28-30 used Haiku, so a judge-decided
fail doesn't compare across that line. Run 33's 17 fails include 9 that could
never pass: the three `upgrade-*` scenarios need `ppal-manage`, which
small-model mode hides, and now skip there (214/222, 96%, without them). Luna's
one trial stopped by Codex's 25-step budget counts as a fail. Wall is scenario
time.

**Runs 34 and 35 are the held-out check for the judge pass bar** (Live 12.4.16).
They ran together as one invocation on a debug build of `fc8f151e6`, with the
same flags as runs 31 and 32: `--jev`, Luna at high effort judging escalations.
Wall is scenario time.

**Run 36 is muse-glimmer's first run** (`muse-glimmer:30b-mlx` on Ollama, 128K
context; Live 12.4.16). It ran `--decider jev` with Luna judging escalations.
Six trials errored in setup and three failed on a grader bug, both since fixed;
`rack-in-pad-read-layers`, `rack-in-pad-add-layer` and `locator-navigation` were
re-run (`2026-11-13T10-00-50Z`) and those trials replace the first ones in the
total. Input and wall cover the main run only; wall is scenario time.

**Run 37 is qwen3.8-flash-next's first run** (`qwen3.8-flash-next:125b-mlx` on
Ollama: 180B params, nvfp4, MLX runner; Live 12.4.16). Its Modelfile asks for a
256K context, so it ran from a derived tag with `num_ctx 65536`; it peaked at 86
GB on a 128 GB Mac. Debug build of `c8edb1676`, `--decider jev` with Luna
judging escalations; Jev decided 58 of 93 judged replies. Ollama reports no
model build to the harness, so the quant is recorded only here. Wall is scenario
time.

**Run 38 is deepseek-v4-flash's first run** (served by ds4-server over its
OpenAI-compatible API, 64K context; Live 12.4.16). The server reports no quant,
so none is recorded. The debug build was made ten minutes before `c398d5cc2` was
committed, so it may lack part of that commit. `--decider jev` with Luna judging
escalations; Jev decided 65 of 93 judged replies. No context overflow, timeout
or cut-off output. Wall is scenario time.

**Run 39 is qwen3.8-flash-next's second run**, on the same 64K-context tag and
quant as run 37 (Ollama, MLX runner; Live 12.4.16). Build of `0a04078a9`, made
ten minutes before the run. `--decider jev` with Luna judging escalations; Jev
decided 69 of 99 judged replies. No context overflow, timeout or errored trial,
even though the smoke test's single trial took 47.8K input tokens. The 7
`live-13-*` scenarios and `delete-targets` (which needs `--live-api`) skipped.
Wall is first to last trial.

**Run 40 is inkling-2-mini's first run** (`thinkingmachines/inkling-2-mini`,
Q8_0 GGUF, on LM Studio's llama.cpp engine at 100K context; Live 12.4.16).
`--thinking medium`. Debug build made just before `1704a8f2d`; no `src/` change
landed between it and `c7d029dfb`, the commit the harness ran. `--decider jev`
with Luna judging escalations; Jev decided 66 of 99 judged replies. No errored
trial or Live restart. Five turns hit the 32K output cap. The 7 `live-13-*`
scenarios and `delete-targets` (which needs `--live-api`) skipped. Wall is first
to last trial.

**Runs 41 and 42 are Luna and Haiku again** (Live 12.4.16), run together as one
invocation on a debug build of `a25c62a4e`, with the flags of runs 34 and 35:
`--decider jev`, Luna at high effort judging escalations. Jev decided 146 of 198
judged replies. No errored trial or Live restart; Live grew from 1.4 to 5.3 GB
over the run. The 7 `live-13-*` scenarios and `live-api-escape-hatch` (which
needs `--live-api`) skipped. Wall is scenario time.

**Run 43 is Qwen 4's first run** (`qwen/qwen4-35b-a3b`, Q8_0 GGUF, on LM
Studio's llama.cpp engine at 100K context; Live 12.4.16). No `--thinking`. Build
of `a25c62a4e` made a minute before the run. `--decider jev` with Luna judging
escalations; Jev decided 62 of 99 judged replies. No errored trial or Live
restart; Live grew from 1.6 to 3.4 GB. Live's VST3 system folders were switched
off for the run, so `plugin-set-param` was re-run with them on
(`2026-12-05T17-26-47Z`); it failed the same way, and those trials replace the
first ones. `partial-failure-honesty` and `device-kit-by-name` were re-run
(`2026-12-05T17-38-24Z`) after their checks were fixed; as first run the total
was 382. The 7 `live-13-*` scenarios and `live-api-escape-hatch` (which needs
`--live-api`) skipped. Input covers the main run only; wall is first to last
trial.

**Run 44 is Qwen 4 again, on Unsloth Studio** (`unsloth/Qwen4-35B-A3B-GGUF`,
UD-Q8_K_XL quant, in Unsloth Studio 0.1.931-beta on llama.cpp `b13099` at 262K
context, 4 parallel slots; Live 12.4.16). Run through the `local/` provider at
`-b http://127.0.0.1:8888/v1`. No `--thinking`, so Unsloth's default effort
(`high`) applied. Debug build of `8f18684dd`. `--decider jev` with Luna judging
escalations; Jev decided 80 of 126 judged replies. No errored trial or Live
restart. The 7 `live-13-*` scenarios and `live-api-escape-hatch` skipped. On the
139 scenarios run 43 also ran it passed 389/417 to run 43's 385/417, so the
server change cost nothing; the lower total is the 9 newer scenarios. Wall is
first to last trial.

**Run 45 is Qwen 4 on Unsloth again, the first run in a scratch config folder.**
Same server and quant as run 44, with the 128K local output cap. Debug build of
`52dc0f322`; the notation matrix no longer runs midi-json, so 12 fewer trials.
`--decider jev` with Luna judging escalations; Jev decided 65 of 126 judged
replies. No errored trial or Live restart. The same 8 scenarios skipped. Wall is
first to last trial.

**Runs 46 and 47 are Luna on Codex CLI 0.177.4** (Live 12.4.17), each scenario
in a scratch config folder, `--decider jev` with Haiku judging escalations. The
eval now turns off Codex's code mode and raises the connect output limit, so no
connect result was cut; in run 41 Codex cut most of them. Run 46 sent no
`--thinking` and fell to 89% (see [runs-46-47](scenario-results/runs-46-47.md));
its commit is what was checked out, and the build time wasn't recorded. Every
connect in it warned that the installed remote script was a different build. One
trial timed out. Run 47 is a debug build of `9ceddc04b` at high effort, on a
fresh remote script and a freshly started Live. Jev decided 92 of 128 (46) and
100 of 132 (47) judged replies. The 7 `live-13-*` scenarios and
`live-api-escape-hatch` skipped. Wall is first to last trial.

**Runs 48 and 49 ran together** on a debug build of `0db4e1dfe` (Live 12.4.17,
Codex CLI 0.177.4), with a fresh remote script and a freshly started Live.
`--decider jev` with Haiku judging escalations; Jev decided 183 of 294 judged
replies. Luna's `connect-to-ableton` trials are a re-run at `cde211380`
(`2027-01-01T02-00-31Z`): the check had failed it for fetching the connect
result in parts, and as run its total was 438. Live ran out of V8 memory and
crashed during one haiku trial (`path-arrangement-covers`), which isn't counted;
`57a9bad76` fixes that leak. The 7 `live-13-*` scenarios and
`live-api-escape-hatch` skipped. Input covers the main run only; wall is
scenario time.

**Run 50 is Qwen 4 on Ollama, as an 8-bit MLX build** (`qwen4-35b-a3b-8bit`,
`mxfp8` with the attention weights kept at BF16, in Ollama 0.40.26 at 128K
context, one parallel slot; Live 12.4.17). It is the first local Qwen 4 setup
that lost no tool calls; [local-model-builds.md](local-model-builds.md) has the
recipe. Run through the `local/` provider at `-b http://localhost:11434/v1`.
Debug build of `a79994143`, on a fresh remote script and a freshly started Live.
`--decider jev` with Haiku judging escalations; Jev decided 90 of 146 judged
replies. One trial errored on a tool call the model malformed, and isn't
counted. The same 8 scenarios skipped. Wall is first to last trial.
