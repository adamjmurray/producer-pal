# Reusing LiveAPI Objects

Building a LiveAPI object is expensive (`dev/live-api/performance.md` has what
it costs), so it is tempting to resolve one once and pass it around. That is
safe in some places and unsafe in others, and the line between them is not where
most people would guess.

## Release and pooling

Live arms a listener on every collection along a path-based object's path and
never takes it down, so held objects slow the whole Live Set. Constructing an
object is also costly and can't be undone short of a device reload. So objects
are tracked as built and **released when the request ends**: mode reset to 0,
path cleared, onto a free list the next request retargets. Nothing holds a
`LiveAPI` across requests (`live-api-adapter/live-api-release.ts`), except the
one object for the Producer Pal device
([below](#which-device-this_device-means)). A stale reference fails quietly:
just after release it reads as nonexistent, and once recycled it points at a
different Live object, with no error. Hence "build them where you use them".
Debug builds wrap every object handed out and warn in the Max console when one
is used after its request ended (`live-api-adapter/live-api-stale-check.ts`).

- Both path and id targets retarget a pooled object (`retargetToId`,
  `buildOrReuse` in `live-api-adapter/live-api-build.ts`).
- The free-list cap (`MAX_POOLED_OBJECTS`) is sized above the largest single
  request: too small hands memory back only to rebuild it on the next call.
- Silent failures are read back, not trusted: the cleared path, and the id after
  a retarget. A bad id is dropped without an error and leaves the object on the
  last request's target.
- Concurrent requests don't recycle: released objects return only when no
  request is open, and the free list hands out each object once. One slow
  request holds everyone's objects, and their listeners, until it finishes.
- Nothing here stops one request from shifting Set structure under another. Node
  runs write calls one at a time for that
  ([write-queue.md](../architecture/write-queue.md)), but a user editing Live
  while a write waits on the remote script still can.

Rejected alternatives (caching by id, building children by path, `freepeer()`,
`goto` for ids) are in
[ADR-0023](../decisions/0023-live-api-objects-are-pooled-per-request.md).

## The hazard

A LiveAPI object is pointed at a path. Mutate the Live Set so a different object
now sits there — create a clip in an empty slot, delete a device, insert a chain
— and what you are still holding may not be what you think.

**Holding across requests was measured and rejected**, on memory as well as
correctness: it cuts Live's memory growth to about a third but reinstates the
armed path listeners that `live-api-release.ts` exists to clear, and a cached
deleted object reports `exists()` true. See `dev/live-api/performance.md`. The
one `this_device` object is held anyway: one listener, and no other way of
getting it is safe.

**An id target is not exempt.** At mode 0 an id resolves to a path once and
follows that path afterward, so an object built from `id N` is exposed the same
way one built from `live_set tracks 2 clip_slots 3 clip` is. See the comment at
the top of `live-api-adapter/live-api-build.ts`. "It came from an id" is not a
reason to skip the check below.

### What is measured

All of the below on Live 12.4.3, with the probe in "Settling it". The short
version: **a held object tracks its object, not its index — and when that object
dies the handle half-notices.**

| What happened to the target                                  | The held object afterwards                                                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| **An earlier sibling was deleted**, shifting indices         | Follows the object. Its `path` is rewritten to the new index and every property still reads the same object.        |
| **It was deleted**                                           | `path` clears to `""`, but `id` and `exists()` stay stale. Property reads return nothing.                           |
| **It never existed** (empty slot, then a clip created there) | Never bound. `path` `""` and id `"0"` from the start, and it stays that way — it does not pick up the new occupant. |

Two consequences worth keeping straight.

**Index shift is safe.** Deleting `scenes 8` while holding `scenes 9` leaves the
held object reading the same scene, with its path rewritten to `scenes 8`. It
does not slide onto whatever now occupies the old index. Measured on both scenes
and arrangement clips. This is the opposite of the obvious fear, and it is why
`delete` sorting highest-index-first matters for the _arguments_ it passes, not
for objects it holds.

**A dead target disagrees with itself.** `path` tells the truth and `id` lies,
so `exists()` — which is derived from the id — reports `true` for a clip that is
gone. `confirmDeletion` in `tools/actions/delete/helpers/confirm-deleted.ts`
reads the list that held the object instead of looking up the dead id, which
prints `set id: invalid id` in the Max Console. Do not substitute `exists()` on
a held object for it.

**A device converted in place doesn't read as gone.** Right after the remote
script turns a Simpler into a Drum Rack (`sliced_simpler_to_drum_rack`), the
held Simpler's `path` has not cleared (measured on Live 12.4). So `objectIsGone`
says nothing there: look up the place again and compare ids. A device replaced
by a preset (`/hotswap`) has not been measured.

**An id-built object is not different.** Built from `id N`, an object resolves
to a path immediately and then behaves exactly like a path-built one in every
case above — including clearing its path on delete while keeping the stale id.

### Devices, `this_device`, and rack chains

Measured the same way, because holding the `this_device` object depends on it: a
remembered device does not keep reporting the host track it was resolved
against. A held device object follows its device through every index shift the
tools can cause, at any depth:

| What moved                                                    | The held `this_device` afterwards                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| A track inserted, then deleted, ahead of the host             | `tracks 11 -> 12 -> 11`, same id, `trackIndex` matching a fresh lookup         |
| A device moved in front of it on the host track, then deleted | `devices 0 -> 1 -> 0`, same id                                                 |
| The same, with Producer Pal wrapped in a rack                 | `tracks 11 devices 0 chains 0 devices 0` rewrites the track index the same way |
| A drum rack chain removed ahead of a held nested device       | `chains 3 -> chains 2`, same id as a fresh lookup of the new path              |
| **The device itself** moved to another track and back         | Path follows it to `tracks 0 devices 0` and back, same id                      |

Live has no `delete_chain`, so a chain index under an instrument or MIDI effect
rack cannot shift through the API at all; the drum rack row above uses the
park-on-a-free-pad technique from `delete-drum-chain.ts`.

Still not measured: the user editing the Set from the UI mid-request. Nothing
suggests it differs, but it is inference.

### Which device `this_device` means

`this_device` means the device an object belongs to, and that is settled when
the object is built. Measured on 12.4.16 with a hosted plug-in wrapper, which is
a Max device of its own:

| Where the object was built                                          | `goto("this_device")` on it    |
| ------------------------------------------------------------------- | ------------------------------ |
| In a tool call, before any wrapper request                          | Producer Pal                   |
| After a wrapper request answered inside the call (`info`, a probe)  | Producer Pal                   |
| After an awaited wrapper request answered later (`write`)           | **The wrapper**                |
| Before that await, and used after it                                | Producer Pal                   |
| After that await, then cleared, pooled and reused by later requests | **The wrapper**, on each reuse |

A new object built from `this_device` after that await is the wrapper too. On
the same objects `live_set`, the other stable targets, ordinary paths and ids
all resolve normally while the wrapper is in the Set. What it was first built
from (an id or a path) makes no difference.

**An object built for a wrapper dies with the wrapper.** Once the wrapper device
(or its track) is deleted, the object resolves nothing for good: `goto` leaves
it at `""` with id 0, `info` is empty, and undoing the delete does not bring it
back. Pooled, it made later requests report existing objects as missing.
Measured on 12.4.16: reload Producer Pal's code, add a hosted plug-in and write
to it before anything else, delete its track, and every lookup failed
(`ppal-connect` reported Live version "0" and no tracks) until the code
reloaded. With a pool already filled by earlier requests nothing new is built
during the wrapper calls, and the same steps broke nothing.

So a wrapper's object never reaches the pool. Each new object is first built
from `this_device` and its id compared with the held Producer Pal device's, then
cleared and pointed at its real target. One that isn't Producer Pal's is used
for that request, released, and not reused. The check costs only when an object
is built, which a warm pool never does. See `constructObject` in
`live-api-adapter/live-api-build.ts`.

This is why `this_device` never goes through the pool. One object is built from
it at the start of each tool call, where the caller is always Producer Pal's own
patch, and held for the life of the device. The previous section shows a held
device object stays on its device. When none is held, one is built rather than a
pooled one retargeted, which is only right outside the code after a wrapper
await. So the held object is replaced the moment it is given up, never on a
later lookup. See `prepareHostDevice` in `live-api-adapter/live-api-build.ts`.

Code after a wrapper await can't pool what it builds, so each such build beyond
what the last fill still owes raises a reserve (up to `MAX_POOLED_OBJECTS`), and
each tool call starts by building objects onto the free list up to it, for at
most 2 s (`topUpPool`). The per-object check is what makes this safe: a call can
start while another waits on a wrapper, which hasn't been measured. New objects
may join the free list while requests overlap, since none has been handed out.
Node's answers (`node_request`, `code_exec`) are assumed, not measured, to
resume in Producer Pal's own context.

A path that starts `this_device ` is no safer: sent to a pooled object it
resolves from the wrapper too (measured on 12.4.16 after hosted writes:
`this_device canonical_parent` and `this_device parameters 0` landed on the
wrapper's track and device in some rounds). So `buildOrReuse` rewrites it to
start at the held object's own path (`live_set tracks 11 devices 0 ...`, or the
path as sent when that is empty), which a pooled object resolves normally.
`goto`, `set-path` and `call-method` `goto` in `ppal-live-api` can't be
rewritten this way, so a `this_device` target there is refused up front; use the
call's `path` instead.

### What the mock models

`src/test/mocks/mock-registry.ts` models all three rows. A held mock object
binds to the registration rather than to a snapshot of it, so re-registering the
same id changes what the holder reads; a deleted target clears its holders'
paths while their ids go on lying; and an object built at an unregistered path
never picks up a registration made later. `describe("mock staleness")` in
`mock-registry.test.ts` pins them.

**Index shift is modeled, so tests can catch index-shift bugs.** A shift bug
hides in a mock that leaves later siblings where they were: the tool reads a
stale index, the mock answers anyway, and the suite is green. The edits live in
`registry/mock-live-set-edits.ts`:

- **Inserts** (`create_midi_track`, `create_audio_track`, `create_return_track`,
  `create_scene`, `duplicate_track`, `duplicate_scene`, `insert_device`,
  `insert_chain`, and an arrangement clip from `create_midi_clip`,
  `create_audio_clip` or `duplicate_clip_to_arrangement`) put a new object at
  its index. Every later registered sibling's path moves one along, with
  everything under it. A held object follows its object, as in Live.
- **Deletes** do the reverse: the target and everything under it die, and later
  siblings move down. Only with `simulateMockDeletes()`, as before, and a clip
  deleted with `deleteMockObject()` shifts its arrangement siblings too.
- **A scene is also a clip slot on every track**, so scene inserts and deletes
  shift `clip_slots` paths, and a scene insert makes a slot per track.
- **Each created object gets its own id**, from 90001 up, and is registered at
  its path. A registered child list (`tracks`, `scenes`, `devices`, `chains`,
  `clip_slots`, `arrangement_clips`) gains or loses the id. Arrangement clips go
  in start-time order when every sibling registers a `start_time`, else last.
- **`registerPendingMockObject()`** is for an object the test wants to be what a
  creating call makes. It isn't there until something is created at its path,
  and then it is used instead of a fresh one. Registering it up front with
  `registerMockObject()` would be the old object at that path, so the insert
  moves it, which is correct.
- **A delete leaves the last place empty**, and a session clip made in a slot
  sets its `has_clip` (deleting it clears it). A new track gets a clip slot for
  every scene, as a new scene gets one per track.
- **`simulateMockMoves()`** makes `move_device` move the device, and what is
  under it, to its container: the devices after it close up, and the ones at its
  new place shift down one. A test that copies a device through the temp track
  also calls `simulateMockDeletes()`, so deleting the temp track closes the
  tracks up again and the next copy lands where the last one did.

Not modeled: what a duplicate copies along (a copied track's devices and clips),
`move_device` unless a test asks, and an arrangement clip overwriting what it
lands on.

Three more gaps, so a green suite is still not proof:

- Deletes only take effect in a test that calls `simulateMockDeletes()`. Without
  it a `delete_*` is inert.
- `LiveAPI.from` builds a fresh instance every time — no memo, no pool. Two
  handles onto one target are always two objects.
- The user editing the Set mid-request still isn't modeled at all.

The memo's own design — only the stable targets, nothing indexed — was argued
from the mock as it was before this ("memoizing any path breaks 8 test files").
That decision is safe either way, but the evidence for it was never proof of how
Live behaves. The header comment of `live-api-adapter/live-api-build.ts` carries
the reasoning.

## The rule

Reuse is safe when nothing can change what the target names between the two
uses. In practice:

- **Safe:** building _fewer_ objects. Not constructing something you never read
  extends no lifetime and cannot go stale. `getChildCount` / `getChildAt` /
  `someChild` instead of `getChildren(...)`, or skipping a walk whose result is
  discarded, are always safe.
- **Safe:** the five `STABLE_TARGETS` in `live-api-adapter/live-api-build.ts`.
  Each names one object for the life of the Live Set.
- **Unsafe:** sending a pooled object to `this_device`, or building one from it
  after an awaited wrapper request. Use `LiveAPI.from("this_device")`, which
  hands back the held object.
- **Needs review:** holding an object across a read-only stretch. Sound unless
  the user edits the Set mid-request, which no request can rule out.
- **Safe:** holding an object across a mutation that only shifts indices —
  inserting or deleting a sibling. The object follows its target and rewrites
  its own path. Measured; see above.
- **Unsafe:** holding an object across a mutation that can **destroy or fill**
  its target, then trusting `id` or `exists()`. Both go stale. Re-look-up the
  target instead, and compare — which is what the tools that get this right
  already do.
- **Unsafe:** resolving a path that is empty and expecting the object to notice
  when something lands there. It never binds. Build it after the write.

Nothing may outlive the request either way, except the one held `this_device`
object; see `live-api-release.ts`.

## Reviewing for it

Look for a `LiveAPI` reference that is **live across a mutation**, not for reuse
in general:

1. Find where a `LiveAPI` variable is assigned, then used again later in the
   same function or passed down. Id-built counts; see above.
2. Ask what happens in between. A `.call()` with a writing method, a `.set()` or
   `setProperty`, or a loop iteration that writes another target all count.
3. Ask whether the second use reads something the mutation could have changed —
   `id`, `path`, `exists()`, a child list, or a property at that path.

Deleting or inserting siblings is the sharpest case, because it moves every
later index. `delete` handles this by sorting tracks, scenes, and devices
highest-index-first before the loop; anything that mutates a collection while
holding objects from it needs an equivalent, or an argument for why it doesn't.

All three true is a finding. Batch write tools are the highest-yield place to
look: they resolve shared context once and then write N targets through it.

A read tool that never writes is low risk. A tool that reads, writes, then reads
the same path again to check what happened is the exact shape that breaks.

## Settling it

What is left open needs a probe that holds one object while mutating through
another inside a single V8 request. `ppal-live-api` can do that in a build made
with `ENABLE_OBJECT_PROBE=true`: each operation takes an optional `path` that
runs it against its own object, leaving the object built from the call's
top-level `path` where it is.

```bash
ENABLE_OBJECT_PROBE=true npm run build:debug
```

```jsonc
{
  "path": "live_set tracks 0 clip_slots 0 clip", // held throughout
  "operations": [
    { "type": "exists" }, // read it
    {
      "path": "live_set tracks 0 clip_slots 0",
      "type": "call",
      "method": "create_clip",
      "args": [4],
    }, // mutate elsewhere
    { "type": "exists" }, // read it again
    { "type": "get-field", "property": "id" },
  ],
}
```

`goto` cannot substitute: it moves the only object there is, so the original
target becomes unreachable. Naming the path again builds a _fresh_ object, which
is the control to compare against, not the held handle under test.

`this_device` works as the top-level `path`, which is how the device rows above
were measured — hold it, then shift things through `live_set`
(`create_midi_track`, `delete_track`, `move_device`) and read `path`, `id` and
`trackIndex` back off the held object. A drum chain needs the park-on-a-free-pad
move: `set` the chain's `in_note` to an unused note, then `delete_all_chains` on
that pad.

Two things to keep in mind while measuring. A path-less operation always means
the default object, wherever it sits in the list. And each operation carrying a
path gets its own object — two operations naming the same path are two objects,
which is what makes the fresh-lookup control available.

The field is absent from every other build, so nothing here changes what users
see. Unit tests cannot stand in for the probe: the mock's `LiveAPI.from` builds
a fresh instance with no memo and no pool, so it cannot show whether two handles
onto one target really come apart.

e2e (`e2e/mcp/`) remains the way to settle a _specific site_ without settling
the general question. A test that deletes three clips in one call and checks the
right three died answers that site for good, whatever the underlying mechanism
turns out to be.
