# Live crashes

What is known to crash Live, and how to diagnose a new crash. Each entry links
to the doc with the details. When you find a new one, document it where it
belongs and add a line here.

## Known crashes

### API calls

| Trigger                                                                               | Live                | In Producer Pal                | Details                                                                                            |
| ------------------------------------------------------------------------------------- | ------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------- |
| `duplicate_clip_to_arrangement` from an arrangement clip onto an existing clip        | 12.x, no fix known  | Worked around, one gap (below) | [arrangement-operations](arrangement-operations/README.md#duplicate_clip_to_arrangement-crash-bug) |
| Creating an arrangement clip strictly inside another                                  | 12.3; fixed in 12.4 | Guarded                        | [tool spec](../specs/tool-behavior/skip-entries-by-tool/clips.md)                                  |
| `copy_pad` on a rack with `has_drum_pads` of 0 (a Drum Rack nested in a pad)          | Not recorded        | Guarded                        | [drum-racks.md](specialized-devices/drum-racks.md)                                                 |
| Replacing a Simpler's sample and converting it to a Drum Rack in one main-thread call | 12.4                | Split into two requests        | [conversions.md](conversions.md)                                                                   |
| Converting a clip-less track to a Drum Rack when it is its group's only track         | 12.4                | Refused                        | [conversions.md](conversions.md#track-devices-to-a-drum-rack-pad)                                  |
| Listing `app.browser.sounds` from a remote script                                     | 12.4.6, once        | Avoided                        | [remote script README](../../remote-script/README.md)                                              |

**The gap:** writing `envelopes` on an arrangement clip copies the parked clip
back over the stamped one without clearing it first
([steps](arrangement-automation.md#writing-a-lane-under-an-existing-arrangement-clip)).
That is the first trigger in the table, yet it nearly always works. One crash
during such a write was reported on 12.4.6; the cause is not proven.

### Max devices and hosted plug-ins

All in [plugin-hosting.md](plugin-hosting.md):

- An `.amxd` whose `project` block lacks fields Max expects crashes Live on
  load.
- Unbinding a `pattr` with `bindto ""`.
- Deleting the plug-in wrapper device, then undoing (twice). Hotswap the `.amxd`
  instead.
- Beat Scholar and Pigments crashed in their own code while hosted (once each).

### Running out of memory

- V8's heap grows with every Set load and request until Live quits
  ([performance.md](performance.md)). Seen after days of evals or thousands of
  Set loads, not in normal use.
- On Windows, each Analog leaks about 9.5 MB per Set load
  ([performance.md](performance.md#lives-own-memory-per-set-load-windows)).

## Find the crash report

**Live's own report** is a zip, made the next time Live opens after the crash:

- macOS: `~/Library/Application Support/Ableton/Live Reports/`
- Windows: `%AppData%\Ableton\Live Reports\`

Its `Crash/` folder has the system crash report and `Preferences/Log.txt` is
Live's log. **Don't post the zip publicly.** It can also hold a copy of the Live
Set, your preferences and your Live unlock file.

**On macOS, the crash report alone** is there right after the crash, as
`Live-<date>-<time>.ips` in `~/Library/Logs/DiagnosticReports/` or its `Retired`
subfolder.

**On Windows**, Ableton says only its own tools can read the crash log. Use
`Log.txt`, and send the zip to Ableton.

**Live's log** is `Log.txt`, in the preferences folder of the Live version that
crashed:

- macOS: `~/Library/Preferences/Ableton/Live <version>/`
- Windows: `%AppData%\Ableton\Live <version>\Preferences\`

Ableton's guides:
[where to find crash reports](https://help.ableton.com/hc/en-us/articles/209071629-Where-to-find-Crash-Reports)
and
[reading them](https://help.ableton.com/hc/en-us/articles/5301568366354-Reading-Ableton-Live-Crash-Reports).

## Read it

Open the `.ips` in Console (double-click it), or give it to an AI: it is one
line of JSON, then a JSON body. Look at:

1. **The exception**: `exception` and `termination`. A bad access at address 0
   is a null pointer.
2. **The crashed thread**: `threads[faultingThread]`, top frames first. Each
   frame's `imageIndex` points into `usedImages`, which says whose code it is.
   Live's own frames have no names, only offsets, so the named frames around
   them are the clue.
3. **The last lines of `Log.txt`** before the crash time.
4. **The last Producer Pal calls** before it, with their arguments.

What the top of the crashed thread tells you:

| Frames                                                                   | Likely cause                                                                                  |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `v8` … `FatalProcessOutOfMemory`                                         | Max's JavaScript ran out of memory. Whatever call was running is a bystander.                 |
| `mfl_device_api_handlemessage`, `jsliveapi_call`, with Live frames above | A Live API call from a Max device. Match the time to the last tool call.                      |
| `boost::python` with no Max frames below                                 | Probably a remote script, ours or another. Calls from Max go through these frames too.        |
| `NSAccessibility…` / `_AXXMIGCopyAttributeValue`                         | Another program was reading Live's windows (UI scripting, a window manager, a screen reader). |
| A plug-in's name                                                         | That plug-in.                                                                                 |
| `project_deserialize_searchpath`                                         | A malformed `.amxd`.                                                                          |

The stack shows where Live died, not always why: something earlier may have left
a bad object behind. A crash that can be repeated beats any stack.

## Report it

In a Producer Pal issue, post the exception, the crashed thread's frames, the
last lines of `Log.txt`, the last tool calls, and the Live and Producer Pal
versions. Check them for file paths and names you'd rather not share. Send the
zip itself to Ableton (crashes@ableton.com).
