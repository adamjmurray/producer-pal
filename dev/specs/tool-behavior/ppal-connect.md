# ppal-connect

The first call in a chat. It says Producer Pal is connected, what runs, and
hands the model what it needs to work. It reads the Set and changes nothing, so
it has no entries, skips or refusals of its own.

It has two modes, picked by one optional boolean, `versionCheck`.

## Full connect (default)

The result is one text block from the device (`connected`, `producerPalVersion`,
`abletonLiveVersion`, and the Live Set overview), then blocks added Node-side,
because only Node can read files and headers. In this order:

1. Portal version line, when the request came through a portal.
2. Remote script line.
3. Companion device line, only when one needs installing.
4. Read-all notice, only when the result is long.
5. Skills.
6. Project context.
7. Global context.
8. Memory index.
9. Next step, always last: which of project context, global context and memory
   are empty, and what to do now.

The overview lists regular and return tracks as `{ path, name }`, the path and
name a `ppal-read-live-set` track entry carries, in Live's flat order with group
members included. An empty list is left out. One longer than 256 is replaced by
the text `Too many to list here: use ppal-read-live-set`, so a missing list
isn't read as no tracks; the counts still say how many there are.

A block with nothing to say is left out. A block that fails to build is left out
alone, and the others still arrive.

### The remote script line

It says what to do about the remote script, and only that: not installed,
installed but not running, another program on the port, the installed copy
behind this build (or newer, or another build), or Live running another copy
than the installed one (restart Live). A current, running script is just its
version.

Small-model mode doesn't manage versions, so it drops the two version-only
states: a running script with a copy that is behind, newer or another build, or
that Live hasn't reloaded, reads as the plain running line (the running version,
no instruction). A copy that is behind and not running says it isn't running.
Not installed, not running and another program on the port stay.

### The companion device line

`companionDevices:` names each companion device (the plug-in host wrappers, the
MPE adapter and the analyzer) in the User Library that is missing or differs
from this build, and says to call `ppal-manage install-producer-pal`, or, for a
caller without `ppal-manage`, to have the user install them in the Chat UI's
Settings → Installation. Devices that are in place add no line. Nor does a file
under an old name (`PPal Listener.amxd`): a model might delete it, and a Live
Set can still need it. The install results leave it out too. `ppal-library` and
the similar names in a refusal list whatever files the library has, that one
included.

It stays out while the remote script line still has something to install or
start (the script isn't running, or its copy is behind this build): the tools
can't load these devices until then. `install-producer-pal` installs them with
the script; the Chat UI's remote script button doesn't, so the line follows on a
later connect. It also stays out when the User Library looks like another
build's: the installed script is newer than this build, or the device's copy
there is newer or a different build of the same version (the rule the install
notice uses). It reads the device copy only when a companion device is behind. A
development device has no copy to compare, and gets the line. Small-model mode,
which doesn't manage installs, never gets it.

### The read-all notice

Many clients cut a long tool result or save it to a file and show the model only
part of it. So a result over 16,000 characters says, just above the Skills, how
long it is (rounded to the thousand), that it ends with what to do next, and to
read all of it if the client cut it or saved it to a file. A client that keeps
only the start still shows it. A call served in parts doesn't get it: each part
fits.

### Parts, for Mistral Vibe and Codex

Two clients cut a long result and can't be told to read the rest:

- **Mistral Vibe** (the CLI and the desktop app) saves a result over 16,000
  characters to a file and shows the model about 8,000 of them. The CLI has no
  setting for it.
- **Codex** (the CLI and the ChatGPT app) keeps about 10,000 tokens of a tool
  result, from a code-mode script cell and from a direct call alike. Its config
  can raise that for a direct call, but not in the ChatGPT app, which runs every
  tool from a cell.

A call from either whose result is over 15,000 bytes (Vibe) or 38,000 (Codex)
gets it in parts, one call each; a smaller one comes whole. Bytes here are the
result's JSON in UTF-8, as a client might count them; each limit is a little
under the client's cut, leaving room for a part's own header and next-step line.
Every part's blocks stay within that limit, and a part holds at most 12,000
characters of Skills and context for Vibe, 24,000 for Codex.

- Each part holds the next stretch of the result, headed
  `(Connecting: part N of M)`. Every part but the last ends
  `Connecting: part N of M loaded. Connecting is not finished yet. Next: call ppal-connect with {"page": N+1}, in a call of its own.`
- The blocks that come before the Skills (the overview, the version lines) and
  the next step come last: with the end of the Skills where they fit, else in a
  part of their own. A block over the byte limit (in practice the overview) is
  split between its entries, nothing left out, and a part that stops partway
  through it says `The text above continues in the next part.`

The overview waits until after the Skills on purpose: with it in part 1, the
model reports the connection and stops. Parts break before a heading where one
fits. `page` is accepted from any caller but never published in the schema; a
page past the end gives the last part. Each call works the parts out afresh, so
if the Set, the version lines or the remote script (which shapes the Skills)
change between calls, the part count can change; every part still names the next
page. A version check is never served in parts.

Vibe is known by its User-Agent (`MistralAI-Vibe…`) on a direct connection, and
through a portal by the MCP client name (`mistral-vibe` for the CLI,
`vibe_desktop` for the app) the portal forwards in `x-producer-pal-client-name`.

Codex is known by `x-codex-turn-metadata` in the call's `_meta`. The server is
stateless, so it reads the `tools/call` request, not `clientInfo`. The portal
forwards the caller's `_meta` (minus any progress token) for this, from 2.7.0
on. The marker is undocumented: if Codex drops it, the result comes whole again
and is cut as before.

## Version check (`versionCheck: true`)

For re-checking after an install, update or Live restart, in a chat that already
connected. It exists so those flows don't re-send the Skills, contexts and
memory index. Not for the first connect in a chat: it carries none of what the
model needs to work.

The result is the device's
`{ connected, producerPalVersion, abletonLiveVersion }` with no Live Set
overview (the Set isn't read), then:

1. Portal version line, when the request came through a portal.
2. Remote script line.
3. Companion device line, only when one needs installing.
4. **New-chat line**, only when nothing needs fixing (below).

Skills, project context, global context, memory index and the next step are not
sent. `false` or no `versionCheck` is a full connect. It is a strict boolean:
over MCP a string such as `"true"` is refused by schema validation, like every
other boolean param.

Small-model mode doesn't offer it: version management is left out there, and a
small model that picks it for its first connect never gets the Skills. Sent over
MCP anyway, it is dropped with the unexpected-argument warning and the call is a
full connect. REST still accepts it, as it does every param a mode hides.

### The new-chat line

> Everything is up to date. If this chat only connected and updated Producer
> Pal, tell the user to start a new chat: this one loaded its skills and tools
> before the update.

It appears only when all of these hold:

- The remote script is running this build's version, the installed copy is not
  behind or newer than this build, and Live runs the installed copy. Not
  installed, not running, behind, newer, restart due, or another program on the
  port each leave a remote script line (or a mismatch) to deal with first, and
  no new-chat line. In small-model mode a script that is behind or needs a
  restart is not reported (see above), but it still withholds this line, so the
  check ends without it rather than claiming everything is current.
- No companion device is missing or differs from this build. Small-model mode
  gets no companion device line, but a device that needs installing still
  withholds this one.
- The portal's version, when there is one, equals the device's. A portal older
  than the device gets its update advice in the portal line. A portal newer than
  the device means the device is older than the portal; the portal appends its
  own update hint after the result, and the new-chat line stays out. In
  small-model mode (set on the portal, or on the device when the portal sets
  none) the portal appends no hint: version management confuses local models.
  The portal reads the device's setting from its MCP initialize result
  (`capabilities.experimental.producerPal.smallModelMode`), because the
  DNS-rebinding guard refuses `GET /config` on a Host it doesn't trust, such as
  a custom tunnel domain. A device that doesn't report it, or whose reply can't
  be read, is asked at `GET /config` instead. If that fails too, the setting is
  taken as off.
- The remote script status could be read. It is read once per connect and shared
  by the remote script line and this one, so they can't disagree. If it can't be
  read, neither adds a line.

A device too old to know `versionCheck` strips the argument (its schema is
`.loose()`), answers a full connect and adds
`WARNING: ignored unexpected argument(s): versionCheck`. It never emits the
new-chat line, and the portal's hint still follows it.

## Pointing at the check

Every result that sends the model back to `ppal-connect` after an install or an
update says to call it with `versionCheck: true`. Where the chat may not have
called `ppal-connect` yet (the `update-producer-pal` result and its failure
messages, and the `ppal-manage` install result once Producer Pal is running), it
follows the call with "(If this chat hasn't called ppal-connect yet, call it
without versionCheck.)". The call itself comes first, as an instruction ("Now
call ..."), never as one option among two.

The portal knows more than the device: until a plain `ppal-connect` has worked
through it, no chat on it can have connected, so its `update-producer-pal`
results say only to call plain `ppal-connect` (no versionCheck, no aside). A
plain connect that failed, a version check, or an offline answer doesn't count.
The remote script lines that tell the user to restart Live sit inside a connect
result, so they say only `versionCheck: true`.

`add-producer-pal` is the exception. It runs when Producer Pal wasn't running in
the Set, so the chat may never have connected; its results say to call a full
`ppal-connect`.
