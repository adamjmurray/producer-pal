# The Write Pipeline

Every write tool runs through `runWrite()` in
[`src/tools/shared/write-pipeline/`](../../src/tools/shared/write-pipeline/). A
tool fills in a `WriteSpec` (the hooks below); the pipeline owns what must not
differ between tools: target order, entries, skips, last-wins, replacement,
deadlines, and the lone-target rule. The behavior it produces is specified in
[specs/tool-behavior/](../specs/tool-behavior/README.md).

A tool never hand-rolls its own refuse, skip, entry, last-wins or deadline
logic. If a rule is missing, add a hook to the pipeline so every tool gets it.

## Stages

Types are in `write-pipeline-types.ts`; `runWrite()` is in `write-pipeline.ts`.

| Stage | Hook                | Does                                                                                                                          |
| ----- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1     | `parse`             | Read the args once. A throw refuses the call.                                                                                 |
| 2     | `targets`           | Name the targets, in the order the caller named them. Reads only.                                                             |
|       | `lists`             | Then compare per-target list lengths. A mismatch refuses the call.                                                            |
| 3     | `check`             | Look things up, never write. A throw refuses the call.                                                                        |
| 3b    | `before`            | Write what the call as a whole changes (tempo, transport), once. Runs after every refusal, so a refused call writes nothing.  |
| 4a    | `plan`              | Pure: choose the write order and what each target's write needs (`order`, `each`). A throw refuses the call.                  |
| 4b    | `write`             | Write one target; return its entry. A throw becomes that target's entry.                                                      |
| 5     | `settle`            | After every target: fix up paths, focus, warnings. May await a write that needs every entry.                                  |
|       | `loneSkipThrows`    | Whether a lone skipped target throws its detail (default yes).                                                                |
|       | `locate`            | Optional: where path-named objects sit, so a skip whose path another target moved says where its object went (below).         |
|       | `unheardWhenFrozen` | Optional: which written targets changed what Live renders into a frozen track, so an entry there says it isn't heard (below). |

Refusals (stages 1 to 4a) happen before the first write. Once targets are being
written, a failed target costs only its own entry; the rest still run. A
`settle` that throws after any target was written costs nothing either: the
pipeline returns every entry with a `WARNING:`
(`Final step failed: ...; results may be incomplete or out of date; read them again before relying on them.`).
With nothing written, the throw ends the call. A tool that fills call-level
result fields in `settle` (`playing`) must leave them out until then, not
default them: a placeholder would be reported as fact.

## Moved paths

A skip entry keeps the caller's path. A tool whose targets can move each other's
paths (an earlier target deletes, inserts or moves what a later path named)
gives the pipeline `locate` and sets `atStart` on each target it resolved from a
path: the object's id, or `null` when the path named nothing. After `settle`,
for each skipped target, the pipeline asks `locate.idAt(path)` what the path
names now. If that isn't `atStart`, it appends to the skip's `detail` where the
object is now (`locate.whereIs`) or, for `atStart: null`,
`nothing was there when the call began`. A target that is gone, an id, or has no
`atStart` gets nothing, and so does a call where nothing was written. A lookup
that throws leaves its entry as it was: the writes are done, so it can't cost
entries or warn. All sync, so it adds no suspension point.

Checked for every write tool: update-device (pad moves re-number chains),
delete, update-clip (a conversion's new track, moves, splits), update-track (a
conversion's new track) and duplicate (a source path; copies insert beside it)
can shift paths, so they have `locate`. The create tools name places for new
objects, in the caller's coordinates, so a skip names no existing object.
update-scene, update-live-set, playback and select write in place and never
insert, move or delete.

## Frozen tracks

A frozen track plays its freeze audio, so a change to what Live rendered into it
(notes, a device) isn't heard. The track's own mixer, a mixer clip envelope and
a clip trim are heard. A tool that can make an unheard change sets
`unheardWhenFrozen`, which gets the target, `checked`, the target's entry and
the phrases its write gave `step.landed`, and answers for that one write. It
goes by what landed, never by what the call asked for, so a write that can go
unheard has to report itself with `step.landed`. After `settle`, the pipeline
takes the track from each written entry's `path` or `deletedPath` (its `id` when
it has neither), reads `is_frozen` once per track, and adds the note to the
entry's `detail`. A lookup that throws leaves the entry as it was.

## Targets

`targets()` returns one `Target` per thing the caller named:

- **Applied** targets carry `named` (the caller's spelling, which addresses
  their entries), `data` for the write, and optionally `key`, `keys` and
  `covers`.
- **Skipped** targets carry `skip`: why, in the words a lone target throws. They
  parsed but can't be applied.

`key` is the resolved identity: the same object has the same key whatever the
spelling (`id 12` and `t0`). A target acting on several objects (a name that
matches many locators) uses `keys` instead. Creating something new has no key
and never loses to a repeat: two creates are two targets.

## Outcomes

Each target ends as one of three outcomes, shown to `settle` in `done.outcomes`:

- `written`: its `write` returned, or threw after `step.landed` or
  `step.coverLanded` (its entry says what landed).
- `skipped`: it was skipped up front, its write threw before anything landed, or
  the deadline never reached it. The entry is
  `{ id | path, ok: false, detail }`.
- `superseded`: a later target replaced it, so nothing was written. The entry
  has a `detail` and no `ok`.

A lone target (one entry) is returned unwrapped. A lone skip throws its detail,
unless `loneSkipThrows` says another change in the call means the skip is the
answer.

## Last wins, covers and failed replacements

All decided before the first write (`plans/`), so the loop never has to undo:

- **Named twice** (`last-wins.ts`): targets sharing any `key` lose to the later
  one. A superseded target claims nothing, so it can't shadow an earlier one.
- **Covers** (`covers.ts`): a target declares what its write goes over: a
  session slot, or a stretch of one arrangement lane (`from`, `to` in beats,
  `as` for how an entry names it). A later target that goes over all of it
  replaces the earlier one (`overwritten later in this call by <where>`). One
  that goes over part cuts it short: the earlier target is still written, and
  `plan` is told (`superseded.shortenedBy`) so it can be written first.
- **Replacement fails** (`settle-supersession.ts`): after the loop, a target
  left unwritten for a later one that then failed, or never wrote its ground,
  was not replaced by anything. Its entry becomes a skip saying so (or the
  deadline's detail). A target is only reported as cut short when both writes
  really landed. This is why a write that declares `covers` must call
  `step.coverLanded()` once that ground is written, even if a later step of its
  write throws.

## Inside `write`

- `step.landed(phrase, partial?)`: say that something of this target changed
  Live. A throw after that keeps the target's normal entry (plus `partial`) with
  a detail `already changed: <phrases>`, not an `ok: false` skip.
- `step.coverLanded()`: see above.
- `markSetChanged()` (`set-changed.ts`): say that Live made something that stays
  even if the target ends as a skip (empty chains or scenes made on the way, a
  stray copy, a temp track or scratch clip Live won't delete). The entry is
  unchanged; only the undo verdict is. Call it where the change is made: it
  marks the request, so a deep helper needs no `step`. A remote-script change
  that never answered calls `markMayHaveLanded()` (`remote-script-route.ts`)
  instead: it may have landed, so its step is closed. `remoteScriptChange` does
  this itself.
- `withPieces(entry, extra)`: return the target's own entry plus extra entries
  that ride behind it (a clip split into pieces).
- `call.ignored(params, why)`: warn that a whole-call param did nothing, as
  `X ignored: why`.
- `call.landed(phrase)`: say that something the whole call changes (the
  transport) has changed Live. A throw from `before`, or from `settle` when no
  target was written, then ends the call with `; already changed: <phrases>`,
  since no entry can carry it. A target's own throw still becomes that target's
  entry. Every tool whose `before` or `settle` writes must call it; one that
  catches the failure and says it on the target's entry (duplicate's routing)
  has nothing to record. The conformance suite makes each tool show it or say
  why not.

A throw is the target's skip when nothing had landed. Throw the words a lone
target would show the model.

Each target looks its objects up again, so splitting costs about 5.7 id lookups
per clip, up from 4 before the pipeline. That cost is accepted.

## Sync until a hook returns a promise

`runWrite()` is synchronous and returns a plain result. It becomes a promise
only when a hook returns one (`afterMaybe()`), so a tool with no awaited step
keeps its sync API and its sync tests. Don't make hooks `async` without a
reason.

## Warning capture

V8 buffers warnings per request and has no async context
([`v8-warning-capture.ts`](../../src/shared/max/v8-warning-capture.ts)). The
pipeline keeps warnings on the right response by never creating its own timing:

- The pipeline makes no promises or timers of its own. The only async steps are
  the ones a hook awaits.
- Targets run one after another. The next starts only after the previous one
  finishes, so awaited steps never overlap.
- A hook that awaits follows the capture rules (suspend, resume on every path
  back out, `catch` included).
- No `void`-ed async calls in hooks. A fire-and-forget call is a suspension
  point and needs `detachWarningCapture()`.

A hook that adds an await without these breaks warnings silently.

## One undo step per call

Live merges every change into one undo step until something closes it. Node
closes it after each write call: the write queue runs `endUndoStep`
([`end-undo-step.ts`](../../src/mcp-server/rpc/remote-script/forwarded/end-undo-step.ts))
once V8 is done with a write, which sends `POST /undo/end` to the remote script.
The next write waits for the answer (up to 1 s), so parallel calls get a step
each; the caller and held reads don't wait. Past 1 s, the next write's changes
may join the step: the end carries a deadline just under that second, and Live
skips an end it reaches after it. One that starts runs whole before the next
write changes anything, so the next write's step is never closed halfway. (A
script older than the deadline field counts from when it takes the request, so
it can't promise this.) It never begins a step: a begin left open by a crash or
timeout would merge everything after it. A timed-out write gets its end once V8
answers late; none if Node gives up waiting, since V8 may still be changing the
Set. A Live without the remote script keeps one merged step. Checked on Live
12.3 and 12.4. How Live groups steps is in
[Undo steps](../live-api/python-remote-script-api/README.md#undo-steps). A tool
that is not read-only (`readOnlyHint`) gets this with no code of its own, except
`ppal-manage`: an end clears the guard that stops its next undo from removing
Producer Pal.

One exception: a call that converts devices (a track's devices to a Drum Rack, a
drum pad to a track, a Simpler's slices to a Drum Rack) and also changes
something else is two steps for each converted target, its other changes and its
conversion. Live won't merge them; see [Undo](../live-api/conversions.md#undo).

A call that changes nothing gets no end, because an end also clears the undo
guard that `ppal-manage` keeps (see
[ppal-manage](../specs/tool-behavior/ppal-manage.md)). Two ways to know:

- **The pipeline proves it.** `runWrite()` reports a verdict to the request: it
  changed nothing when it was refused before the first write (stages 1 to 4a),
  or when no target was written and nothing was noted with `call.landed` or
  `markSetChanged()`. V8 puts `changedNothing` on the response, Node notes it,
  and skips the end. Anything else (a throw from `before` or `settle`, a write
  that landed then threw, a response V8 never marked) counts as a change. This
  is why `write` must say `step.landed`, and `before` and `settle` must say
  `call.landed`, for every change they make: a change not noted looks like none,
  and so does a skip that left something behind without `markSetChanged()`. A
  tool that writes outside `runWrite()` calls `recordWriteRun(false)`. A tool
  whose written targets can leave the Set alone (a fired clip) sets
  `landingsChangeSet` to say no, and calls `markSetChanged()` where it does
  change it (a synced launch writing `launch_quantization`).
- **The def says so.** A tool outside the pipeline, or one whose actions never
  touch the Set, declares `changesSet(args)` in its def (`ppal-context`: reads,
  and global or memory writes; `ppal-playback`: session clip actions, except a
  synced launch; `ppal-live-api`: a call of only reading operations). When
  unsure, say true.

Don't open undo steps inside a tool or route: a begin closes the step holding
the call's other changes.

## Adding a write tool

1. Write a `WriteSpec` with `runWrite()`. Put anything that is one tool's own
   (what a target is, how it's looked up and written) in the hooks; leave
   ordering, skips, entries, last-wins and deadlines to the pipeline.
2. Add the tool to `WRITE_TOOLS` in
   [`write-tools-use-pipeline.test.ts`](../../src/tools/shared/write-pipeline/tests/write-tools-use-pipeline.test.ts).
   That meta test checks that every dispatched tool is a write tool or a
   read-only one, that every write tool runs through `runWrite()` and nothing
   else does, and that every write tool has a conformance adapter.
3. Add an adapter to
   [`write-conformance-adapters.ts`](../../src/tools/shared/tests/write-conformance/write-conformance-adapters.ts)
   (see `adapters/`). The conformance suite runs every write tool through the
   same cases: order, lone entry, named twice, replaced later, unparsable
   (targets and destinations), unappliable, failure midway and after a change,
   wrong list length, refusals write nothing (and change nothing), count with
   destinations, lone skip, a skip that left something behind, final step
   throws, a whole-call step throws after changing Live. A case that can't apply
   is listed under `na` with why.
4. Add per-tool tests for what the hooks do. Cover the pipeline's rules through
   the conformance suite, not by re-testing them per tool.
5. Add a behavior case to `e2e/mcp/` for any change to what the tool does in
   Live.

A new rule that applies to every write tool goes into the pipeline and the
conformance suite together, then into the
[tool behavior spec](../specs/tool-behavior/README.md).
