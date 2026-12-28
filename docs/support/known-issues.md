---
translate: true
description:
  Known bugs in Producer Pal for Ableton Live, with workarounds where there are
  any. Undo behavior, library search, plug-in settings, and more.
---

# Known Issues

Known bugs and rough edges.

::: tip Looking for what Producer Pal can't do?

Clip envelopes lost on some moves, VST/AU plug-in internals, recognizing or
generating audio, and drum pitch maps are
**[Limitations](/features/limitations)**: design boundaries rather than bugs, so
they aren't listed here.

:::

## Undo/Redo Behavior

With the [remote script](/guide/remote-script) installed, each Producer Pal tool
call that changes the Set is its own undo step, so Cmd+Z / Ctrl+Z undoes one at
a time. One message to the AI can take several tool calls, and so several undos.
The AI can undo and redo for you too (the [Manage](/features/tools#ppal-manage)
tool). That uses Live's own history, which also holds your edits in Live, so an
undo can revert something you did.

A few tool calls are two undo steps, because Live won't merge the changes:

- Converting a track or drum pad (to a Drum Rack, to its own track, or a Simpler
  sliced to a Drum Rack) in a call that also changes something else, like a
  name. That's two steps for each thing converted.
- Changing a parameter of a [hosted plug-in](/guide/plugins) that has one of the
  wrapper's automation slots.

Without the remote script, Live groups all Live API changes into a single undo
step until you interact with Live's UI (clicking, typing, etc.). So if you make
multiple requests to Producer Pal without clicking in Live between them, Cmd+Z /
Ctrl+Z may undo everything at once. On the other hand, heavier operations can
get split across multiple undo steps, so you might need to press undo several
times. This comes from Live's own undo model as exposed through the Live API.

**Workaround:** Install the remote script. Without it, save your Live Set before
big changes, and click somewhere in Live's UI between requests if you want
separate undo steps.

## Recent Project Context Can Be Lost on a Device Upgrade (Pre-2.1.0 Devices)

Your **project context** lives inside the Producer Pal device, so it travels
with your Live Set. A newer `.amxd` starts as a fresh, empty device, so an
upgrade used to lose it. Version 2.1.0 fixes that with a backup:
`Producer Pal Project Context.md`, saved in your Live Project folder. One file,
shared by every Set in it. It restores automatically the first time the AI uses
a tool after upgrading. Updating the device through the AI (the
[Manage](/features/tools#ppal-manage) tool) replaces it in place and keeps the
context.

**Upgrading from a device older than 2.1.0 has nothing to restore from.** Those
devices never wrote the backup. Copy the context out of the old device before
you replace it.

The backup is (re)written whenever the context changes through a Producer Pal
tool call, a chat, or an edit in the device or Chat UI. From 2.1.0 on, one
narrow sequence can still leave the newest context un-backed-up:

1. Change the project context,
2. save the Set for the **first time**, or **Save As** to a new project folder,
   then
3. later replace the device with a newer version, with no Producer Pal activity
   in between.

The backup lives in the project's folder, and it's that first save which
establishes the folder. A Max for Live device has no reliable way to know when
the Live Set is saved, so Producer Pal can only write the backup while it's
already doing something: a tool call, chat, or context edit. If nothing touches
the context after that first save, no backup has been written there yet.

**To be safe:** after saving and before upgrading, use Producer Pal once. Any
chat, tool call, or context edit writes the backup.

**Right after an upgrade, the context box looks empty.** The restore runs the
first time the AI uses a tool, so until you start a chat there's nothing in it
yet. Start the chat and your notes come back. Typing into the empty box before
then keeps what you type, but leaves the backup alone until the next time you
load the device.

**If context does go missing after an upgrade:** copy it out of the old device
before removing it, or open one of Live's automatic project backups (Live keeps
several).

## Library Search Misses New Plug-ins and Samples

Live saves new library entries, like a sample you just added, in a place
Producer Pal can't read until Live quits. Until then, `ppal-library` won't find
them, even though Live's browser shows them. Asking for a plug-in by name still
loads it.

Plug-ins are different when the [remote script](/guide/remote-script) is
running: the plug-in list comes from Live's browser and is current. Without the
remote script, the plug-in list has the same delay as samples.

**Workaround:** quit and reopen Live. Reopening a Set is not enough.

## Some Plug-in Settings Can't Be Set in Their Own Units

Some plug-ins, such as ValhallaFreqEcho, don't tell Live what a setting would
read at other values. For those settings Producer Pal can't take the plug-in's
own units (Hz, ms, %), so it sets them on Live's internal scale, usually 0 to 1.
The AI sees what the plug-in shows for the current value ("250 ms", "Free"), but
can't jump straight to a value: it sets a number, reads what the plug-in shows,
and adjusts. Reaching an exact value can take a few tries.

**Workaround:** add the plug-in with [full control](/guide/plugins), which sets
its parameters in their own units.

## A Change Made in Some Plug-ins' Own Window May Not Be Saved

With Audio Modeling SWAM Violin 3, or Baby Audio Crystalline, Super VHS or
Comeback Kid, added with [full control](/guide/plugins), a change you make in
the plug-in's own window may be missing after you reopen the Set or duplicate
the device. These plug-ins take a moment to update the settings they save.
Changes Producer Pal makes are kept.

**Workaround:** after your change, ask Producer Pal to set any setting of that
plug-in. That saves all of its settings.

## A Value in the Wrong Unit Can Be Set Without a Warning

With a plug-in added with [full control](/guide/plugins), a value in a unit the
setting doesn't show is usually refused. It can still slip through when the
setting shows no unit Producer Pal knows: only bare numbers, only note lengths
(`1/16`), or a less common unit such as `bar`, `x` or `oct`. Producer Pal then
goes by the number alone. For example, `500 ms` on a rate that shows `1/4` and
`32 bar` is set as 500 of whatever the setting uses, and lands on its highest
value.

On a setting that shows only bare numbers, this happens only when the number is
within its range. Past the range, the value is refused.

The AI is told the value it landed on. If the number was past the setting's
range, it is usually told that too. Otherwise, as in the example, it isn't told
that the value differs from what you asked for.

**Workaround:** ask for the value the way the plug-in shows it, such as `1/8`.

## A Preset Picked Right After Automated Playback May Not Be Saved

This affects a plug-in added with [full control](/guide/plugins) that has
automated parameters. If you pick a preset in the plug-in's own window during
playback or within a few seconds of stopping it, Producer Pal can miss the
change. This mainly happens when the preset moves no parameters besides the
automated ones. The preset plays, but reopening the Set brings back the old one.
Loading a sample or wavetable can be missed the same way.

**Workaround:** wait a few seconds after stopping before picking the preset. If
you already picked it, turn any knob in the plug-in's window afterwards: that
saves the plug-in's settings, preset included.

## Full Control Fails After Collect All and Save

Adding a plug-in with [full control](/guide/plugins) can fail in a Set saved
with Live's **Collect All and Save**, with an error that the wrapper's name
"matches 2 devices". With its User Library option on (Live's default), Collect
All and Save copies the wrapper devices into the project folder, and Live's
browser then lists each wrapper twice under the same name. Plug-ins already in
the Set keep working. A fix is planned.

**Workaround:** in the Collect All and Save dialog, set **Files from User
Library** to **No**. The project folder then won't hold the wrappers, so whoever
you share the Set with needs Producer Pal installed. In a Set that already has
the copies, don't delete them: the plug-ins already in the Set use them.

## Moving a Set Between macOS and Windows Is Untested With Full Control

A Set with a VST3 plug-in added with [full control](/guide/plugins) has not been
tested saved on macOS and opened on Windows, or the reverse. The plug-in may
fail to load or lose its settings.

**Workaround:** keep a copy of the Set before opening it on the other system.

## A Plug-in From a Custom Folder Can Reopen at Its Defaults

A plug-in added with [full control](/guide/plugins) can come back at its default
settings when you reopen the Set. This happens when the plug-in's VST3 is in
Live's custom plug-in folder and a VST2 of the same plug-in, with the same name,
is also installed. On reopen, the VST2 gets loaded in place of the VST3, and it
can't read the VST3's settings. A plug-in you just installed or moved can do the
same until Live picks it up, which can take a restart or two.

Your settings are still saved in the Set until you change that plug-in, and
changing it saves over them.

**Workaround:** keep the plug-in's VST3 in the standard system plug-in folder.

## Live's Memory Grows Over Very Long Sessions

Each request uses a tiny bit of Live's memory, which Live gives back only when
you quit. Normal use never gets near a problem. We have seen Live run out of
memory and crash once, after two and a half days of nonstop automated testing.

**Workaround:** if you leave Live running for days with heavy Producer Pal use,
quit and reopen it now and then. Reopening a Set is not enough.

## Claude Desktop Caches Tool Definitions

If you change a setting that rewrites the tool definitions (**small model
mode**, the **[notation](/features/midi-notation)** or
**[Sample Audio](/features/tools#sample-audio)**) in the Max for Live device
while Claude Desktop is running, Claude Desktop will continue using the
previously cached definitions. For example, if you launch Claude Desktop with
small model mode enabled and then disable it, Claude Desktop will remain stuck
in small model mode; switch the notation to Stark and it will keep writing
bar|beat.

**Workaround:** Either fully quit Claude Desktop (not just close the window) and
relaunch it, or go to Settings → Desktop app → Extensions → Producer Pal →
Configure and toggle the "Enabled" switch off and on.

## `npx` Fails Inside the Source Repository

This one only affects people working from a clone of the
[source repository](https://github.com/adamjmurray/producer-pal). A normal
install is unaffected.

If your AI tool runs `npx -y producer-pal` with its working directory set to the
repository, `npx` finds the local `package.json`, also named `producer-pal` but
with no command for `npx` to run, and stops there instead of fetching the
published package. It exits right away with
`could not determine executable to run`, so the AI reports that the MCP server
closed the connection during startup.

**Workaround:** use `producer-pal@latest` in your MCP config. A version tag
makes `npx` resolve against npm instead of matching the local `package.json`.
Failing that, run your AI tool from a folder outside the repository, or point
the MCP server's working directory somewhere else. Every tool configures that
differently, so consult your AI tool's MCP documentation.

---

If you encounter additional issues, check the
[list of open issues](https://github.com/adamjmurray/producer-pal/issues) to see
if it's already been reported. If not,
[file a new issue](https://github.com/adamjmurray/producer-pal/issues/new/choose).
