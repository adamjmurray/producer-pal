# Write Queue

Write calls run one at a time, and reads wait for the writes ahead of them. The
one exception is a `stop` behind a call that waits for playback to end. The
decision and its rejected alternatives are in
[ADR-0059](../decisions/0059-write-calls-run-one-at-a-time.md).

Every tool call reaches V8 through `callLiveApi` in
`src/mcp-server/max-api-adapter.ts`, whether it came over MCP (portal, chat UI,
any MCP client) or REST. There, `withWriteQueue`
(`src/mcp-server/rpc/write-queue/`) sends write calls one at a time, in arrival
order, across all clients. A read waits for the writes that arrived before it,
then runs alongside whatever comes next; reads never wait for each other. When a
write answers, the reads waiting on it are sent first, then the next write
starts, so V8 receives calls in arrival order. A read doesn't need to answer
before the next write goes.

V8 runs other requests while one waits on the remote script, and models send
parallel tool calls. Without the queue, one write could insert a track while
another held track and slot numbers across a wait, and the rest of the second
write landed on the wrong track. And a read sent in parallel with a write saw it
half done: two of the three envelopes it was writing.

- **Arrival order is the client's job.** Calls a model sends together may each
  open a connection, and then arrive in any order (5 of 9 steps after 6 s idle),
  which the queue can't see. So our own clients (the portal, the chat UI, voice,
  the evals) send through `inOrderFetch` (`src/shared/mcp/in-order-fetch.ts`):
  each request goes once the server has sent headers for the one before, which
  it does on arrival. Waiting for the whole answer instead would hide the wait
  from the timeout below, so a late write could land after its caller gave up. A
  request with no headers after 1 s stops holding the rest, so order can still
  be lost on a connection that slow. A longer limit would add up over several
  calls and hide that wait from the timeout too. Other clients can still get it
  wrong; the Skills tell models to send a call that depends on another after it
  answers.
- **What counts as a write:** a call to a tool that isn't `readOnlyHint`, unless
  its def's `changesSet` says these args leave the Set alone (a read action, a
  read-only `ppal-live-api` batch, firing clips except a synced launch).
  `ppal-manage` counts: undo and redo change the Set. Ending the undo step
  (`endUndoStep`, the queue's `afterWrite`) uses the same check, minus
  `ppal-manage`.
- **Playback holds** (the def's `holdsQueue`): `wait-for-stop`, and a play with
  `endTime` or `endAfter`. They answer once the transport has stopped, up to 30
  s later, and a read sent along with one is of what it played. They take a turn
  even when they write nothing, and then end no undo step.
- **A `stop` doesn't wait for a playback hold to answer** (the def's
  `skipsHold`). V8 runs it beside the hold, which ends the hold.
  - It never overtakes a queued write: it goes only once the hold is in V8 and
    nothing else is ahead of it. With a second timed play queued ahead, it waits
    for that play to start, then ends it. Sent sooner, it would end the first
    play and the second would start after it. A plain `play-session-clips` ahead
    of it (the def's `startsPlayback`) holds it back too, though the queue holds
    that call like a read. Real reads ahead of it don't.
  - It joins the hold's turn: the turn passes once both have answered and their
    undo steps are closed. Reads sent after the stop wait for both, reads sent
    before it only for the hold.
  - One at a time: a second stop waits for the first, since each can write the
    start position. If the first was refused, the next one goes.
  - A hold that timed out but still runs in V8 is skipped the same way.
  - `play-session-clips-synced` with `endAfter` is not skipped. It may still be
    waiting to fire, a stop ends that wait, and the clips would then fire.
  - `stop-all-session-clips` still waits. It leaves the transport running, so
    the hold would go on and then claim a full play of silenced clips.
  - If the play and the stop both wrote the start position or loop, Live can
    merge the two into one undo step: the stop may write before the play's step
    is closed.
- **The timeout counts from arrival.** A call that waited (in the queue, or on
  the link check ahead of it) is sent with what is left of its timeout, so its
  V8 deadline shrinks too, and the caller always hears back within its timeout,
  under the MCP client's own. A call that gets down to `MIN_RUN_BUDGET_MS` (5 s,
  or half its whole timeout if shorter) before it can run answers "Not run ...
  Nothing changed", naming the link check or the queue, whichever used the time;
  the exact texts are in
  [refusals](../specs/tool-behavior/refusals.md#a-call-that-waits-for-a-write).
- **A caller that disconnects** stops waiting without running: the HTTP request
  closing aborts the MCP handler's signal (and a REST response's), which rides
  down as `RequestOverrides.signal`. MCP `notifications/cancelled` aborts
  nothing: POST /mcp builds a new server per request, and the portal doesn't
  forward it. Once a write is in V8 it can't be stopped.
- **A write that times out** answers its caller, but V8 may still be running it.
  Node keeps listening for V8's late answer, and the write keeps the turn, and
  the reads behind it, until that answer comes. Node gives up after
  `LATE_ANSWER_CAP_MS` (55 s) and frees the queue: every wait inside V8 ends by
  the call's deadline or within 45 s, so no answer comes later than that. V8
  tells Node each time its script loads (the `v8.started` route), and Node then
  answers every call V8 had and stops waiting for late ones, so a reload doesn't
  hold the queue. A late answer that still never comes means V8 is stuck.
- **Limits.** A user editing Live during a wait can still shift things under a
  write. A write that arrives after a read can still land while that read waits
  on the remote script (read-clip envelopes, read-device macros or Simpler), so
  the read may report part of it; it changes nothing.

Node also ends Live's undo step after each write; see
[write-pipeline.md](../tools/write-pipeline.md#one-undo-step-per-call).
