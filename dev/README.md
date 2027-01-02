# Dev

Internal developer documentation for the Producer Pal codebase. For the public
documentation site, see [docs/](../docs/) (published at
[producer-pal.org](https://producer-pal.org)).

A doc too big to read whole is a folder: its `README.md` is the index, and each
part is a file beside it.

## Start here

- [PRINCIPLES.md](PRINCIPLES.md) — first principles for tool design. Read before
  changing a tool's inputs, outputs, or failure behavior.
- [architecture/](architecture/README.md) — how the pieces fit together, the
  Skills fragments, how tools reach the remote script, the write queue, and the
  `~/.producer-pal` override layer.
- [architecture/install-paths.md](architecture/install-paths.md) — the two ways
  a new user is set up (the AI does it, or device first), and which code answers
  each step.
- [coding-standards/](coding-standards/README.md) — style guide and Live API
  reference.

## Tools

- [tools/adding-a-tool.md](tools/adding-a-tool.md) — checklist for a new tool.
- [tools/write-pipeline.md](tools/write-pipeline.md) — the shared pipeline every
  write tool runs through, and how to add one.
- [tools/tool-schemas.md](tools/tool-schemas.md) — shaping input schemas and
  per-mode param text.
- [specs/tool-behavior/](specs/tool-behavior/README.md) — how every tool answers
  a call: the path grammar, lists, refusals, skips, result entries, and the
  per-tool catalogs.
- [tools/read-tool-includes/](tools/read-tool-includes/README.md) — what the
  read tools return, and their `include` param.
- [tools/encrypted-aiff-sample-audio.md](tools/encrypted-aiff-sample-audio.md) —
  how `sample-audio` has Live decode Ableton's encrypted AIFF.
- [tools/memory-system/](tools/memory-system/README.md) — the LLM-managed memory
  and the `ppal-context` tool.

## Live API

- [live-api/object-reuse.md](live-api/object-reuse.md) — when a LiveAPI object
  can and can't be reused.
- [live-api/performance.md](live-api/performance.md) — what object lifetime
  costs, and how to measure it.
- [live-api/v8-heap-leak.md](live-api/v8-heap-leak.md) — why V8's memory grows
  with every Set load, and what the build does about it.
- [live-api/crashes.md](live-api/crashes.md) — what is known to crash Live, and
  how to diagnose a new crash.
- [live-api/arrangement-operations/](live-api/arrangement-operations/README.md)
  — lengthening, splitting and moving arrangement clips.
- [live-api/device-param-labels.md](live-api/device-param-labels.md) — reading
  units and ranges off device parameters.
- [live-api/specialized-devices/](live-api/specialized-devices/README.md) —
  native devices with their own LOM class, and how Drum Racks are modeled.
- [live-api/python-remote-script-api/](live-api/python-remote-script-api/README.md)
  — what only the Python API can do, and how to probe it.
- [live-api/live-13.md](live-api/live-13.md) — what Live 13 changes in the API,
  and what it can't do yet.
- [live-api/clip-envelopes.md](live-api/clip-envelopes.md) — which clip
  envelopes the Python API reaches, their units, curves and undo.
- [live-api/arrangement-automation.md](live-api/arrangement-automation.md) —
  what can read and write a track's arrangement automation lanes.
- [live-api/conversions.md](live-api/conversions.md) — `Live.Conversions`: audio
  clip to MIDI, Simpler or Drum Rack, and why the result is found by diff.
- [live-api/rack-macro-mappings.md](live-api/rack-macro-mappings.md) — what can
  be learned about rack macro mappings.
- [live-api/plugin-hosting.md](live-api/plugin-hosting.md) — reaching every
  VST/AU parameter by hosting the plug-in in a Max for Live wrapper.
- [live-api/launch-quantization.md](live-api/launch-quantization.md) — why a
  synced launch sets a clip's own quantization, and how it picks one.
- [live-api/auto-stop.md](live-api/auto-stop.md) — stopping the transport at a
  song position, or after a length has played, with a watch that outlives the
  request.
- [live-api/generated-plugin-devices.md](live-api/generated-plugin-devices.md) —
  spike findings: a device generated per plug-in, with a Live param per plug-in
  param.
- [live-api/mpe-adapter.md](live-api/mpe-adapter.md) — a Max MIDI effect,
  shipped with Producer Pal, whose per-pitch parameters, automated by clip
  envelopes, become per-note pitch bend, pressure and slide.
- [live-api/listener.md](live-api/listener.md) — a Max audio effect that
  measures a track's audio bar by bar for mixing advice.
- [live-api/capture.md](live-api/capture.md) — hearing processed tracks and Main
  in one pass, then comparing saved takes.

## Clients

- [clients/chat-ui/](clients/chat-ui/README.md) — the built-in chat web app.
- [clients/rest-api.md](clients/rest-api.md) — plain-HTTP access alongside MCP.
- [clients/desktop-extension.md](clients/desktop-extension.md) — the Claude
  Desktop bundle.
- [clients/long-tool-results.md](clients/long-tool-results.md) — which clients
  cut the connect result, and how to test one.
- [clients/audio-tool-results.md](clients/audio-tool-results.md) — which clients
  pass an audio block to the model, and how to test one.

## Quality

- [quality/testing.md](quality/testing.md) — what counts as a test, and how
  tests are organized.
- [quality/linting.md](quality/linting.md) — oxlint and oxfmt setup.
- [quality/mutation-testing/](quality/mutation-testing/README.md) — mutation
  testing and per-scope baselines.
- [quality/development-tools/](quality/development-tools/README.md) — CLI tools,
  Live API scripts and test Live Sets.
- [quality/eval-findings/](quality/eval-findings/README.md) — what eval runs
  have shown about model behavior.

## Process

- [process/releasing.md](process/releasing.md) — the release steps.
- [process/documentation-site.md](process/documentation-site.md) — the VitePress
  docs site.
- [process/docs-localization.md](process/docs-localization.md) — translating the
  docs site: tagging a page, running the script, adding a language.

## Reference

- [specs/](specs/README.md) — grammar specs for bar|beat, transforms and Stark,
  and how every tool answers a call (`specs/tool-behavior/`).
- [decisions/](decisions/README.md) — ADRs for rejected alternatives and choices
  expensive to reconstruct. Current rules live in specs and docs.
- [plans/](plans/README.md) — improvement plans not on the roadmap.
