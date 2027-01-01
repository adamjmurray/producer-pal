# Scenario results by run

Which scenarios failed in which run, and what moved between runs. Run numbers
refer to [recorded-runs.md](../recorded-runs.md).

**Recording a run means recording every failure,** not just what moved: each
scenario that failed a trial, its tally per model, and a one-line cause. The
result files are gitignored, so a failure left out here can never be compared
against a later run. Generate the table, then add the causes by hand:

```bash
scripts/eval-report --failures <runId> [<runId> ...]
```

Several run IDs stitch a run that was finished by re-runs: for each scenario and
model the newest directory wins, and refused or errored trials never count.

| File                           | Runs                                                        |
| ------------------------------ | ----------------------------------------------------------- |
| [runs-02-13.md](runs-02-13.md) | Failures in runs 2-9, what moved through run 10, qwen 11-13 |
| [runs-14-23.md](runs-14-23.md) | What moved, luna and haiku (no full failure lists)          |
| [runs-24-25.md](runs-24-25.md) | Sonnet 5.5 and GPT-6.1 Terra, every failure                 |
| [runs-26-30.md](runs-26-30.md) | Luna, haiku and qwen around 2.5.1, every failure            |
| [runs-31-33.md](runs-31-33.md) | Luna, haiku and qwen on 2.6.0-rc1, every failure            |
| [runs-34-35.md](runs-34-35.md) | Luna and haiku, judge pass-bar check, every failure         |
| [runs-36.md](runs-36.md)       | muse-glimmer small-model, every failure                     |
| [runs-37.md](runs-37.md)       | qwen3.8-flash-next, every failure                           |
| [runs-38.md](runs-38.md)       | deepseek-v4-flash, every failure                            |
| [runs-39.md](runs-39.md)       | qwen3.8-flash-next again, every failure                     |
| [runs-40.md](runs-40.md)       | inkling-2-mini, every failure                               |
| [runs-41-42.md](runs-41-42.md) | Luna and haiku, every failure                               |
| [runs-43.md](runs-43.md)       | qwen4-35b-a3b, every failure                                |
| [runs-44.md](runs-44.md)       | qwen4-35b-a3b on Unsloth Studio, every failure              |
| [runs-45.md](runs-45.md)       | qwen4-35b-a3b in a scratch config folder, every failure     |
| [runs-46-47.md](runs-46-47.md) | Luna without and with high thinking, every failure          |
| [runs-48-49.md](runs-48-49.md) | Luna and haiku, every failure                               |
| [runs-50.md](runs-50.md)       | qwen4-35b-a3b 8-bit on Ollama, every failure                |
