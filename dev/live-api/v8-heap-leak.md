# Max's V8 memory leak

Max never frees a closed `v8` object's script. This covers how we found that,
what our build does about it, the measurements, and how to reproduce it. All of
it was measured on macOS in December 2026. V8's heap can't be read by itself on
Windows: see [Windows](#windows).

## The problem

Every `v8` object in a Live process shares one V8 heap. When a device closes,
Max keeps its script's **global scope** reachable until Live quits, along with
everything the globals lead to. The heap grows with each Set load until V8 runs
out at about 1.5 GB and Live crashes with `FatalProcessOutOfMemory`.

It is Max's bug, not Live's: standalone Max crashes the same way when `v8`
objects are added and removed.

It takes thousands of Set loads in one Live process, so users rarely meet it.
Full e2e runs and long eval runs do.

## The workaround

Max calls a script function named `notifydeleted` when it frees the object. We
can't free the global scope, but we can empty it.
`config/rolldown-plugin-free-on-close.mjs` does this to `live-api-adapter.js`:

- The whole script runs inside a function, so nothing in it is global.
- Max gets a small global stand-in for each function it calls. Each one forwards
  to the real function through one variable, `__bundle`.
- `notifydeleted` clears `__bundle` and removes every property the script added
  to `globalThis`, `LiveAPI`, `LiveAPI.prototype` and `Array.prototype`.

**One leftover brings the whole leak back.** The first prototypes failed on
these:

- Zod puts `__zod_globalConfig` and `__zod_globalRegistry` on `globalThis`. The
  registry alone keeps the whole script alive.
- Our `LiveAPI` getters couldn't be deleted until `defineGetter` made them
  `configurable`.

`src/test/meta/build/free-on-close.test.ts` builds the real script, runs it with
stand-ins for Max's globals, closes it, and fails on anything still attached. It
can't see a change to a Max class its stand-ins lack, or something attached by a
tool call other than the one it makes.

What we checked about closing, in Live 12.3, 12.4.17 and 13.0b32:

- `notifydeleted` fired on every close. A `freebang` object fires too, just
  before it, but needs a patch change.
- Each `v8` object has its own `globalThis`, `LiveAPI` and `Array.prototype`, so
  cleaning up one device can't affect another.
- No scheduled `Task` ran after `notifydeleted`, so a call in flight at close
  never resumes with our `LiveAPI` methods gone.

## Measurements

Heap is the `App-Specific Tag 16` line of `footprint -p <pid>`.

### What leaks

Ten copies of a minimal device per Set, 12 loads, Live 12.4.17 (Max 9.1.5):

| Device                                             | MB per load |
| -------------------------------------------------- | ----------: |
| None, or a device without `v8`                     |         0.0 |
| Empty `v8.codebox`                                 |         1.7 |
| … creating a `LiveAPI` observer                    |         1.9 |
| … creating 100 `LiveAPI` objects                   |         1.7 |
| … running a repeating `Task`                       |         2.0 |
| … holding a 1 MB array                             |        12.3 |
| … holding a 1 MB array, cleared in `notifydeleted` |         2.3 |

So `LiveAPI` objects, observers and Tasks aren't the leak; what the globals hold
is. An empty object still costs about 0.17 MB in Max 9.1.5 and 0.5 MB in Max 9.2
(Live 13). Only Cycling '74 can fix that part.

Script size alone doesn't matter: 1.9 MB of source text that never runs leaked
no more than an empty script.

The companion devices leak 0.19–0.22 MB per copy per load on Live 12, about the
same as an empty `v8`, so they don't use the workaround.

### What the workaround saves

| Test                                         | Before                               | After                                  |
| -------------------------------------------- | ------------------------------------ | -------------------------------------- |
| Full device, 18 loads, Live 12.4.17          | 0.68 MB per load                     | Level                                  |
| Full MCP e2e run, about 1,470 Sets, Live 13  | 1.36 MB per Set, crashed at 1,534 MB | 0.28 MB per Set, peak 566 MB, no crash |
| Full MCP e2e run, 1,460 Sets, Live 12.4.17   | Not measured                         | 0.30 MB per Set, peak 454 MB, no crash |
| Two full devices per Set, 150 loads, 12.4.17 | Not measured                         | 0.26 MB per load; one device, 0.13 MB  |
| 30 copies of the script per Set, Live 13     | Crashed after 48 loads               | Still running after 102 loads          |

The last row used a prototype of the workaround.

Crashes seen before the workaround, each a `FatalProcessOutOfMemory` while the
device was loading:

- 12.4.17: in both of two full e2e runs, each on a fresh Live. The measured one
  crashed after 1,348 loads, with the heap at about 1,400 MB.
- 12.4.16: after about 2,500 loads across e2e runs.
- 12.4.5: after 2.5 days of eval runs.

### Windows

Checked on Live 12.4.17 in January 2027. The tools still answered after the
device was deleted and the delete undone, after it was moved to another track,
and after a second Set was opened and the first reopened.

A full MCP e2e run didn't crash: one Live process opened 1,502 Sets in 2 h 42
min, with the harness's restart turned off. On macOS, Live 12.4.17 without the
workaround crashed after 1,348.

Windows shows only the memory of all of Live, so V8's share is unknown:

| Set loads        | Private memory | Open handles |
| ---------------- | -------------: | -----------: |
| 2 (start)        |       1,081 MB |        2,725 |
| 1,424 (the peak) |       4,250 MB |        4,582 |
| 1,502 (end)      |       4,184 MB |        4,647 |

- **Memory wasn't level.** It grew fast for the first 300 loads, then about 1.5
  MB per load. On macOS, all of Live 13 grew about 1.4 MB per load with the
  workaround, and V8 was only 0.28 MB of that.
- **Handles grew about 1.3 per load.** That is close to the
  [socket leak](#a-separate-leak-node-for-max-sockets) below, but nobody has
  checked that it is the same one.

Not measured: a build without the workaround to compare against.

### Measuring it reliably

- Live 13 collects garbage lazily, so short runs there mislead. Either force
  collection first by opening a Set whose script allocates nonstop, or count
  loads until Live crashes.
- Put many copies of the script in one Set, using a bare device around it, to
  make the leak stand out. Two full Producer Pal devices clash over the port.
- Two Lives can be measured at once if neither has the full device.
- `E2E_MEASURE_HEAP=true` records the heap over an e2e run
  (`e2e/mcp/README.md`).

### A separate leak: Node for Max sockets

Live also keeps sockets open after a device with `node.script` closes, with or
without the workaround above. Once about 1,000 files are open, macOS logs
`ExcUserFault_Live` reports from Live's network discovery thread. They aren't
crashes. To count the sockets:
`lsof -nP -a -U -p <pid> | grep -c n4m.connections`

Sockets left per load, 6 to 8 loads each:

| Device                                     | Live 12.4.17 |      Live 13 |
| ------------------------------------------ | -----------: | -----------: |
| Full device                                |          1.3 |          1.6 |
| Full device, `script stop` on close        |          0.2 | Not measured |
| Bare `node.script`                         |          0.9 |          1.1 |
| Bare `node.script`, `script stop` on close |      1.0–1.3 |          1.0 |

A bare `node.script` leaks, so this is Max's bug too. Sending `script stop` from
a `freebang` or `closebang` helped only the full device, and we don't know why.
Producer Pal doesn't do this yet.

## Reproducing Max's bug

### In standalone Max

Crashed Max 9.2.0 after about 25 objects, in under a minute. Save other work
first.

1. Save this as `big.js`. The array is only big to make the crash quick:

   ```js
   const data = new Array(6553600).fill(0).map((_, i) => i + 0.5);
   ```

2. Save this next to it as `add-remove.js`. It runs in the old `js` engine, so
   only `big.js` uses V8:

   ```js
   var obj = null;
   var task = new Task(step, this);

   function loadbang() {
     task.interval = 1200;
     task.repeat();
   }

   function step() {
     if (obj) this.patcher.remove(obj);
     obj = this.patcher.newdefault(50, 150, "v8", "big.js");
   }
   ```

3. Make a patch with one object, `js add-remove.js`, save it in the same folder,
   and reopen it.

### In Live

Crashed Live 12.4.17 and 13.0b32 after about 25 loads.

1. Make a Max MIDI Effect with a `v8.codebox` holding the `big.js` line above.
2. Save a Set with that device in it, then save a copy under another name.
3. Open the two Sets in turn without quitting Live:

   ```bash
   open -a "Ableton Live 12 Suite" "Leak A.als"
   ```

Adding `function notifydeleted() { data = null; }`, with `let` in place of
`const`, stops the growth. That shows the globals are what stays reachable.

### The crash stack

```
v8::internal::V8::FatalProcessOutOfMemory
v8::internal::Heap::FatalProcessOutOfMemory
v8::internal::Heap::CollectGarbage
…
v8_compile
```

The last line varies. Whatever was running when memory ran out is a bystander.
