# Producer Pal Drum Pad Specification

A Set and rack presets with the Producer Pal device inside a drum pad or a rack
chain. Our tools refuse to put the device there, so all are saved by hand from
Live `MIN_LIVE_VERSION` (12.3.x).

---

## ppal-drum-pad.als

For delete and duplicate refusing a drum pad that holds the Producer Pal device.
The device is in pad C1 and nowhere else in the Set, so a guard that fails
deletes the device and drops the connection.

| Property      | Value   |
| ------------- | ------- |
| Tempo         | 120 BPM |
| Return tracks | 2       |

### t0: Drums (MIDI)

```
d0: Drum Rack
├── pC1 "Producer_Pal" -> Producer Pal (the repo device)
└── pD1 "synth-snare"  -> Simpler "synth-snare"
```

pD1 is the pad a call can still clear or copy beside the refused one.

---

## presets/ppal-drum-pad-test-rack-preset.adg

The same Drum Rack, saved as a preset. For loading a preset that holds Producer
Pal: it loads without the Producer Pal device, because a Set can only have one.

Live only loads presets from the User Library or a Places folder. Saving it
there also made Live copy the device and sample into the User Library, and the
preset points at those copies, which no other machine has. So the test doesn't
load this file directly: it writes a copy into the User Library with the paths
pointed at the repo's `max-for-live-device/Producer_Pal.amxd` and
`e2e/live-sets/samples/drums/synth-snare.wav`, and deletes the copy afterwards.

---

## presets/ppal-chain-test-rack-preset.adg

Producer Pal in a plain rack chain. For the same case as the drum pad preset,
and staged the same way. Pitch is there to check that only Producer Pal is
removed.

```
MIDI Effect Rack "ppal-chain-test-rack-preset"
└── c0
    ├── d0: Producer Pal
    └── d1: Pitch
```

---

## presets/ppal-nested-chain-test-rack-preset.adg

That rack inside another one, so Producer Pal is two racks deep.

```
MIDI Effect Rack "ppal-nested-chain-test-rack-preset"
└── c0
    ├── d0: MIDI Effect Rack "Inner"
    │   └── c0
    │       ├── d0: Producer Pal
    │       └── d1: Pitch
    └── d1: Scale
```

### Saving the presets again

In Live 12.3, build the rack, then click Save Preset on the rack itself. Live
saves it in the User Library under `Presets/MIDI Effects/MIDI Effect Rack/`.
Move the file here, and delete the `Producer_Pal.amxd` copy Live leaves in
`Presets/MIDI Effects/Max MIDI Effect/Imported/`.
