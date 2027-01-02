# Arrangement automation

Producer Pal can tell which parameters have a lane in the open Set, but not read
its points. `--include automation` reads them from the file, and `all` includes
it. Tested only on Live 12 files.

**The data is as of the last save**, not what is open in Live. Ask the user to
save first if they changed automation since, and say this when you report
values. `automationNote` repeats it and gives the file's modified time, which is
usually the save time, but a copy or sync can change it.

## What was read

- `automationNote` is there: the automation was read. A track without an
  `automation` list has no lanes.
- `automationError` is there instead: this Set's automation could not be read,
  so a missing list says nothing about lanes. The rest of the Set is still good.
- Neither is there: `automation` was not asked for.

## A lane

Each `automation` list has one entry per lane. `mainTrack` holds tempo and time
signature.

```json
{
  "parameter": "Volume",
  "unit": "dB",
  "before": { "at": "5|1", "value": -12 },
  "points": [
    { "at": "9|1", "value": -12, "curve": [0.25, 0.75, 0.25, 0.75] },
    { "at": "13|1", "value": 0 }
  ],
  "next": { "at": "21|1", "value": -6 }
}
```

- `at` is bar|beat, counted through the Set's time signature changes. Producer
  Pal's tools assume one meter for the whole song, so don't pass these positions
  to them in a Set that changes meter.
- `--bars 9-16` (or `--bars 9`) limits `points` to those bars. `before` is the
  last point ahead of them and `next` the first one after. A `before` with no
  `at` is the value held until the lane's first point, or `"unknown"` if the
  file doesn't say. After the last point, its value holds.
- Between two points the value ramps, and two points at one position are a jump.
  `"stepped": true` lanes (switches and choices) hold each value until the next
  point instead.
- `curve` is the bezier `x1, y1, x2, y2` of the segment the point starts, x
  along its time and y from its value to the next one. No `curve` means
  straight.
- Volume and sends print in dB (`"-inf"` is off), but Live ramps them by fader
  position. Don't work out the dB between two points by averaging.
- `device` is the path of devices and rack chains down to the parameter. A
  device goes by the name you gave it, else its plug-in or `.amxd` name, else
  Live's type name. No `device` means the track's mixer. A repeated name gets
  `(2)`.
- A lane that can't be matched to one parameter reads
  `unknown parameter (target N)`. Don't guess what it moves.
- Device and plug-in values are as the file stores them, which may not be the
  unit Live shows. Don't invent a unit or a parameter's limits.

## Long lanes

A lane prints up to 100 points (`--max-points`), and a Set up to 2000, the main
track first. The rest is summed up in `omitted`: `count`, `from`, and `min` and
`max` for ramped lanes. To see more, start `--bars` at `from`'s bar, or raise
`--max-points` if one bar holds more.

## Not included

Envelopes inside clips, and whether Live is following a lane or the user has
overridden it.
