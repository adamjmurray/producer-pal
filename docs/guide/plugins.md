---
translate: true
title: Full Plug-in Control
description:
  Let Producer Pal read, set and automate every parameter of a VST3, AU or VST2
  plug-in, with no mapping by hand. What it needs, what works, and the limits.
---

# Full Plug-in Control

Live only lets Producer Pal reach the plug-in parameters you map by hand in
Configure mode (see
[Limitations](/features/limitations#vst-au-plug-in-internals-can-t-be-controlled-directly)).
A plug-in added with **full control** has no such limit: the AI can read, set
and automate every parameter, with no mapping.

It works by loading the plug-in inside a wrapper, a custom Max for Live device
that installs with Producer Pal.

Ask for it when you add a plug-in, like "add Serum 2 to the bass track with full
control". The AI also uses it on its own when you ask it to set or automate a
plug-in's parameters.

The trade-off is in automation: a parameter needs one of the wrapper's slots
before it can be automated, and Live shows the lanes as "Slot 001" and so on
instead of the parameter's name. See [Automation](#automation) below.

## What You Need

- The [remote script](/guide/remote-script)
- Live 12.4 or later
- The two wrapper devices, **PPal Plug-in Effect** and **PPal Plug-in
  Instrument**. They install with Producer Pal, into your User Library. If one
  is missing, install from the Chat UI's **Settings → Installation**, or ask the
  AI to install Producer Pal. Live's browser can take a few seconds to see them.

## What Works

- **Formats:** VST3, AU and VST2 instruments and effects. When a plug-in is
  installed in several formats, Producer Pal uses VST3, then AU, then VST2. Ask
  for a format by name to load that one instead.
- **Every parameter**, read and set in the plug-in's own units, by number or by
  the text it shows (`"1/16"`, `"-6 dB"`). A value the plug-in never shows, or
  one in a unit it doesn't use (`"500 ms"` on a frequency), is refused, with
  what it does show. A wrong unit can
  [slip through](/support/known-issues#a-value-in-the-wrong-unit-can-be-set-without-a-warning)
  on settings that show bare numbers or note lengths. When a plug-in gives
  several parameters the same name, Producer Pal numbers the repeats: "Attack",
  "Attack (2)".
- **Automation:** the AI can automate the plug-in's parameters on clips. See
  [Automation](#automation) below.
- **Plug-in window:** the wrapper has an **Open Plug-in** button that opens the
  plug-in's own window. If you rename the device, the wrapper also shows the
  plug-in's name next to the button.
- **Saving:** the plug-in's settings save with your Set, and a duplicated track
  or device keeps them.
- **Racks:** a plug-in with full control can go inside a rack chain.
- **Latency:** Live compensates for the plug-in's latency, and follows it when
  the plug-in changes it.

## Audition presets

Ask Producer Pal to find “ba” or “bass” on a hosted instrument. Search ignores
case and matches part of a name, bank or tag. “Bass” also finds BA and BS
prefixes. Search leaves the sound alone. **Loading a preset replaces the current
sound**, so save any edits you want to keep first.

Use the matching format when adding the instrument. On macOS, the local catalogs
cover these formats and libraries.

| Format | Instrument             | Scope                                  |
| ------ | ---------------------- | -------------------------------------- |
| AU     | Nexus                  | Installed library and user FXP presets |
| AU     | Vital                  | Installed Vital presets                |
| AU     | DUNE 3                 | Native DUNE 3 FXP presets              |
| AU     | KORG multi/poly native | Installed performances                 |
| AU     | EZkeys 2               | Session Grand factory presets          |
| AU     | EZdrummer 3            | Plain v5 expansion presets             |
| AU     | Omnisphere             | Part one only                          |
| VST3   | Serum 2                | Instrument presets                     |

Other hosted plug-ins can offer named programs in their current bank, including
Sylenth1 VST3. A plug-in may report only generic slots. New files can take up to
five minutes to appear. Use the matching Producer Pal and plug-in host builds.

Search ignores case and ranks preset names first, then banks, categories, tags
and other metadata. Full instrument names also match common prefixes like `SQ`
for sequence and `LD` for lead. A bass search includes `BA`, `BS` and `REESE -`
patches. Search for `808` directly to include drum sounds. Serum 2 returns tags
from preset headers and adds categories and tags from its browser database when
available.

1. Call `ppal-read-device` with `path: "t1/inst"` and `presetSearch: "bass"`.
   Use `""` to list everything. Keep the device id.
2. Pass one result's `preset` and the same device id to `ppal-update-device`.
   Play the same MIDI phrase and listen after each change. Repeat one at a time.
3. For the next page use the same search with `presetOffset` set to
   `nextPresetOffset`. Keep the preferred preset id to recall it at the end.

## Limits

- **A plug-in already in your Set can't be switched to full control, or back.**
  Live's API can't read or set a normally loaded plug-in's settings, so they
  wouldn't carry over. To switch, save a preset in the plug-in's own window, ask
  the AI to add the plug-in the other way, load the preset in the new one, and
  delete the old one.
- **A plug-in installed while Live is running** can show in Live's browser
  before Live's plug-in database has it. Restart Live to add a new VST3 or VST2
  plug-in with full control.
- **Stereo only.** Live gets the first two outputs of a multi-output instrument,
  and an effect gets no sidechain input.
- **Parameter access** covers controls exposed to the host. For other settings
  and unsupported preset libraries, use the plug-in window.
- **Not supported:** AUv3 plug-ins, VST2 shell plug-ins (such as Waves'
  WaveShell), and AU MIDI effects.
- **A plug-in that ignores its saved state** when the Set opens is left with
  that state kept until you change the plug-in: your change is saved, over the
  saved sound. If it sounds wrong, reopen the Set before changing anything.
- **Undo** reverts the plug-in's whole previous state at once, not one parameter
  at a time.
- **Setting a value sweeps the parameter.** To set a value in the plug-in's
  units, Producer Pal moves the parameter through its range for a moment to find
  it, which you may hear if sound is playing through the plug-in. A button
  parameter, like "Next Preset", would react to every step, so
  [some are blocked](#blocked-parameters).
- **Sharing a Set:** the other person needs Max for Live, the plug-in, and the
  wrapper device. Live's **Collect All and Save** copies the wrappers the Set
  uses into its project folder, as long as its User Library option is on (Live's
  default). Those copies stop new plug-ins being added with full control in that
  Set: see
  [Known Issues](/support/known-issues#full-control-fails-after-collect-all-and-save).

## Blocked Parameters

Some plug-ins, such as Arturia's, have parameters that act like buttons: next
preset, or add to favorites. Setting one would press it over 100 times, so
Producer Pal refuses to set any parameter with "preset" in its name.

You can change what is blocked in `~/.producer-pal/settings.json`. Open the file
in a text editor, or create it if it doesn't exist, and keep anything else
already in it:

```json
{
  "blockedPluginParams": ["preset", "randomize"]
}
```

- A parameter is blocked when its name contains any of these, in upper or lower
  case.
- Your list replaces the built-in one, so keep `"preset"` in it unless you want
  preset parameters set. An empty list (`[]`) blocks nothing.
- To apply a change, click **Stop** then **Start** on the device's **Setup**
  tab. A list that can't be used is reported in the Max console.
- It needs the wrapper devices from Producer Pal 2.7.0 or later.
- [Automation](#automation) written as plain 0 to 1 values still works, because
  that doesn't search for the value. Values in the plug-in's own units are
  blocked.

## Automation

Ask Producer Pal to automate a parameter by name, like "sweep the cutoff up
across the clip". Live can only automate its own parameters, so the wrapper has
128 automation slots, and Producer Pal assigns one to each parameter you
automate. You can also
[assign a slot yourself](#assign-a-slot-yourself-with-map). Either way, you can
edit its lane by hand.

- **Live shows slot names**, like "Slot 002", in the automation chooser, lane
  headers, the clip envelope editor, and on Push. To draw automation by hand,
  check the wrapper's panel: its knobs show the slots 16 at a time (pick a page
  with the tabs), each labeled with the same slot name and the parameter it
  drives.
- **The panel's knobs act like the plug-in's own.** A knob shows the parameter's
  current value, whatever moved it, and turning one changes the parameter and
  its slot. Knobs for unassigned slots are greyed out.
- **All 128 slots are always listed** in the automation chooser.
- **Lanes show 0 to 100%**, not the plug-in's units.
- **Ask in the plug-in's units**, like "ramp the cutoff from 500 Hz to 2 kHz".
  To find where those values sit, Producer Pal moves the parameter for an
  instant and puts it back, which you may hear if the Set is playing.
- **Slots follow the plug-in's window.** Turn a knob or load a preset there and
  its slot in Live moves too, once you stop. Undoing that takes two steps: the
  first puts the slots and the plug-in back, and the second may seem to do
  nothing (it restores the plug-in's saved state). A slot with automation keeps
  its automation, and an edit made while Live plays isn't copied to its slot.
- **While Live plays**, an edit in the plug-in's window to an automated
  parameter may not save with the Set until you make another edit with Live
  stopped. A program change while automation is moving saves a few seconds after
  you stop, with
  [one exception](/support/known-issues#a-preset-picked-right-after-automated-playback-may-not-be-saved).

This automation follows the same rules as any other
[clip automation](/guide/automation). The wrapper must be on the clip's own
track.

### Assign a Slot Yourself With Map

1. Stop playback, and click **Open Plug-in** to open the plug-in's window.
2. Turn on **Map** in the wrapper's panel.
3. Click a knob in the panel. A border shows it's waiting for a control.
4. Move a control in the plug-in's window. The knob takes that parameter.

The knob keeps waiting, so if you picked the wrong control, just move another
one. When you're done, click another knob to assign the next slot, or turn
**Map** off. Loading a preset while a knob is waiting can change its parameter
too.

To free a slot, click its knob with **Map** on, then click the red **X**. Its
automation stays in Live, but does nothing until you assign the slot again.

A control that already has a slot isn't picked again. The panel's knobs can't be
turned while **Map** is on.
