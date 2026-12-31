---
translate: true
title: "The Bridge: JSON Over Patch Cables"
description:
  How Producer Pal connects its Node.js MCP server to the Live API engine inside
  one Max for Live device, by sending JSON over Max patch cables.
---

# The Bridge: JSON Over Patch Cables

[Running Inside Ableton Live](/how-it-works/running-inside-live) covers _why_
Producer Pal fuses a Node.js server and Live's full API into one Max for Live
device. This is how they actually talk to each other: two separate JavaScript
runtimes sending **JSON over Max patch cables**.

## Two runtimes in one device

Inside the Producer Pal device there are two JavaScript objects wired together
in the Max patch:

- **`node.script`** runs `mcp-server.mjs`, the full **Node.js** MCP server. This
  is where the AI connects, where npm packages and the network live, but it has
  **no** access to the Live API.
- **`v8`** runs `live-api-adapter.js`, a JavaScript engine with **direct access
  to the Live API**, but no Node.js, no npm, and no network.

Neither one can call the other directly. The only thing connecting them is the
Max patch itself: **patch cables** carrying Max messages back and forth. So
every request and response is a Max message sent down a cable from one runtime
to the other.

A Max message is a list of "atoms" (symbols and numbers). To move a tool call
across that wire, Producer Pal serializes everything to **JSON strings** and
ships them as atoms.

Here's the actual top-level patch:

![The main Producer Pal Max patch, showing the node.script and v8 objects wired together](/img/main-max-patch.png)

`node.script ./mcp-server.mjs` and `v8 ./live-api-adapter.js` are near the
center, with patch cables running between them. The rest is plumbing for the
device itself: the **`s ---…`** (send) and **`r ---…`** (receive) objects are
wireless connections to the device's other tabs (**Context** and **Setup**) and
to the server status display (the `p node-status` subpatcher shown as a
bpatcher). The bridge proper is just the `node.script` ↔ `v8` pair.

## A round trip

When the AI calls a tool, here's the path the data takes:

1. **Node → V8 (request).** The MCP server emits a Max message:

   ```
   mcp_request  <requestId>  <toolName>  <argsJSON>  <contextJSON>
   ```

   The `requestId` is a UUID used to match the eventual response back to the
   waiting promise. The patch routes this message to the `v8` object's
   `mcp_request()` handler.

2. **V8 does the work.** It parses the JSON, runs the tool against the Live API
   (launching clips, writing notes, reading tracks, whatever was asked), and
   builds a result object.

3. **V8 → Node (response).** It serializes the result back to JSON and sends it
   home as an `mcp_response` message, which the server matches to the original
   `requestId` and hands back to the AI.

Conceptually simple. Two things make it harder than it looks.

## Problem 1: messages have a maximum length

A single Max message atom can't be arbitrarily long. There's a hard ceiling
around **32,767 bytes** of UTF-8 (a Japanese character takes 3, an emoji 4).
Most responses stay well under it: the default
[`compact` format](/guide/optimizing#keep-responses-compact) is token-optimized,
and the read tools only return the `include` list they were asked for. But a big
enough read still gets there, like a clip holding thousands of notes. Send that
as one atom and Max silently truncates it, corrupting the message.

So the V8 side **chunks** the JSON string before sending, into pieces small
enough to survive the wire:

```
MAX_CHUNK_SIZE = 10000   // UTF-16 units: at most 30,000 bytes, whatever the text
MAX_CHUNKS     = 300     // up to ~3 MB per response
```

`planChunks()` slices the JSON left-to-right into chunks (never cutting an emoji
in half) and sends them as **multiple atoms in one message**. The receiver glues
them back together with a plain `join("")`. This relies on one guarantee Max
gives us: the atoms of a single message arrive **in the order they were sent**,
so no per-chunk sequence numbers are needed.

If a response somehow needs more than 300 chunks (~3 MB), Producer Pal refuses
to send a corrupt blob. It replaces the payload with a clear "response too
large" error instead. (You can find the chunking logic in
[`mcp-responses.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/shared/mcp-responses.ts).)

## Problem 2: getting warnings onto the right response

The second problem is subtler. While a tool runs, the V8 code may want to warn
the AI about something, like a deprecated param it still accepted. A warning
doesn't fail the call, so it needs to reach the AI as part of the response.

But there's a catch: **a runtime's log and error output doesn't travel down
patch cables.** When the `v8` object prints to the Max console, that text goes
to the Max window. It's not part of any message coming out of the object, so
warnings have to be deliberately collected and **stitched into the response
message** before it crosses back to Node.

The tricky part is _which_ response. A tool call is not the only thing running:
parallel tool calls are routine, and some of Producer Pal's own bookkeeping runs
after a response has already gone out. A warning that gets appended to whatever
response happens to leave next is worse than no warning at all: it tells one
request about a mistake another one made.

So `emitWarning()` hands each warning to the request in flight, which buffers it
and appends it to **its own** response (see
[`v8-warning-capture.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/shared/max/v8-warning-capture.ts)).
V8 is single-threaded, so keeping that pointed at the right request comes down
to a few rules: a request re-asserts itself after every `await` it performs, any
wait that lets another request run (a round trip to Node, or a short sleep)
steps out of the request and back in on resume, and a request that has already
responded never becomes current again. When nothing is in flight there is no
response to append to, so the warning goes to the Max console instead: a real
audience, and nobody else's tool result gets polluted.

The warnings cross over **inside the response JSON**, in a `warnings` list of
their own, so they are chunked along with everything else. After the last chunk,
V8 adds a marker that says the message is complete:

```
$$___END_OF_CHUNKS___$$
```

So the full response message that arrives back at the Node server looks like
this:

```
mcp_response  <requestId>  <chunk1> <chunk2> … <chunkN>   $$___END_OF_CHUNKS___$$
└─ message ─┘ └─ id ─────┘ └─ JSON, warnings included ──┘ └──── end marker ─────┘
```

The Node side then takes it apart:

- Everything **before** the marker is JSON chunks → reassemble and
  `JSON.parse()`.
- The **`warnings` list** comes out of the parsed JSON → each one is appended to
  the response as a `WARNING:` text block, with repeats collapsed to a `(xN)`
  count.

So warnings emitted while talking to the Live API end up as text the AI reads,
not messages lost in the Max console. The marker is also an integrity check: if
it's missing, the receiver throws loudly instead of parsing a malformed message.

It's more machinery than a single process would need, and it's what lets
[one device](/how-it-works/running-inside-live) offer a Node.js server and
real-time Live control at the same time.
