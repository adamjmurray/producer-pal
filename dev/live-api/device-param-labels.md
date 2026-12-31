# Device Parameter Labels

A `DeviceParameter` exposes no unit and no display range — only `min`, `max` and
`value` as raw numbers, plus `str_for_value(raw)`, which returns whatever string
Live would print. So everything we tell a model about a param, and everything we
do with a value it writes back, is reverse-engineered from those labels.

Read: `param-reading.ts` builds the param result. Write:
`update-device-param-setters.ts` picks a path, and `param-display-search.ts`
maps a display value back to a raw one.

## The shapes Live prints

| Shape              | Example                    | Handled by                              |
| ------------------ | -------------------------- | --------------------------------------- |
| Number with a unit | `"1.00 kHz"`, `"-6 dB"`    | `parseLabel` pattern                    |
| Bare number        | `"4.00"`, `8`              | `parseLabel` fallback + the units table |
| Bare thousands     | `"999"`, `"22.0k"`         | `parseLabel` bare-`k` pattern + units   |
| Enum               | `"Peak"`, `"Expand"`       | `is_quantized` + `value_items`          |
| Division ladder    | `"1/16"`, `"1 / 16"`       | `isDivisionParam` → enumerated options  |
| Ratio              | `"4.00 : 1"`, `"1 : 2.00"` | `parseLabel` ratio patterns             |
| Pan                | `"50L"`, `"C"`             | `isPanLabel`                            |
| Note name          | `"C4"`                     | `parseLabel` pattern                    |
| A word at one end  | `"A"`, `"inf : 1"`         | sentinel trim in `readNumericRange`     |

## Traps

**A bare-number label arrives as a JS number, not a string.** Max converts it.
Always go through `strForValue`, which coerces — an uncoerced number fails
`parseLabel`'s type guard and drops the param back to raw units on both paths.

**A label with two numbers in it means one of them.** The no-unit fallback takes
the leading number, which is right for `"4.00 : 1"` and wrong for `"1 : 2.00"` —
every expansion ratio would read as 1, collapsing its range to a point. The two
ratio patterns handle both forms, and the fallback refuses anything with a colon
so an unrecognized ratio (`"inf : 1"`) reaches the sentinel trim instead.

**Live spaces the same construct differently per param.** Auto Filter's
`LFO S&H` reads `"1 / 16"`; its `LFO Rate` reads `"1/16"`. Division matching is
whitespace-insensitive on both sides for this reason.

**An option written loosely still matches.** After the exact and unit matches
fail, an enum option is picked by a key that ignores case, whitespace and a
hyphen between words (`Mid / Side` for `Mid/Side`, `Lowpass` for `Low-pass`), if
exactly one option has that key. Division rates use the same key (`4 d`, `1/4D`,
`1 / 32`). A minus sign is never dropped. A tie refuses; no stock device has
one.

**A division ladder is not fractions all the way down.** Sync rates run from bar
counts up to fractions — `"8"`, `"4"`, `"2"`, `"1"`, `"1/2"` … `"1/64"`.
Detection has to check the max end too, because a param sitting in the bar half
shows a bare number at both its current value and its minimum. Analog's and
Tension's rates also carry a dotted or triplet `d`/`t` (`4d`, `1/32t`), which
detection allows; without it a param sitting on `4d` stopped reading as a ladder
and echoed `4` for a write that landed on `4d`.

**The display doesn't always rise with the raw value.** Multiband Dynamics'
ratios count down. `param-display-search.ts` negates the display for those so
one binary search serves both directions; the search would otherwise walk the
wrong way and land anywhere.

**Some plug-ins print the same label at every value.** Every Valhalla plug-in
answers `str_for_value` with its current display, whatever value is asked about.
With the same label at both ends there is no display range, so the param is read
and written in raw units: read-device reports the raw value (at Live's six
significant digits), `min` and `max` with no unit, and update-device takes a
bare number in that range and refuses anything else. A write is checked by its
raw value; comparing labels would prove nothing. Other params clamp a value past
their range; here it is refused, because the range shown can't be read: 30 there
most likely means 30 % on the plug-in, not its maximum.

The current label is still true of the current value, so reads and write entries
report it as `display` (`value: 0.42, display: "250 ms"`). It is read-only: the
caller sets a raw value, reads `display`, and adjusts. `str_for_value` shows the
new label in the same tick as the write (Valhalla VST3s, Live 12.3 and 12.4), so
a write reads it back with no wait. The param's `__str__` text is one write
behind; don't read the label from it.

Only VST3 builds collapse like this. An AU or VST2 build answers `str_for_value`
with the number it was given, so it reads as a plain 0 to 1 param with no
`display`.

One param can drive another: ValhallaDelay's delay time in ms follows its sync
mode and note value. Write them together and the plug-in overwrites the ms value
after the call returns, so that entry's value and `display` are already stale.

**A display range that parses to a single number is not writable.** Ends that
print differently but parse the same (`"1 : 1.00"` and `"1 : 1.0"`) leave no way
back from a display value, and the search would return the middle of the raw
range while reporting success, so the write is skipped. A param whose _raw_
range is a single point is different — it has exactly one value, and the linear
branch lands on it.

**Recorded units are keyed by range, not just by name.** `known-param-units.ts`
holds units Live states in its UI but never returns. A param that shares a name
with a recorded one is not the same control: Erosion's `Filter Width` is octaves
over 0.1–2.5, while every 0.5–9 param that sounds like it — `Filter Width` on
Beat Repeat, Delay, Filter Delay and Overdrive, Corpus `Width`, Reverb
`Input Width`, Roar `FB Width` and `Env Width` — is a bandwidth control Live
gives no unit. The range is part of the key so a Live version that moves a range
drops the entry rather than reporting a stale unit.

**A recorded unit's spelling stands for itself on write.** `parseLabel` has no
pattern for "octaves", so a write like `"1.5 octaves"` matches it only by
comparing directly to the param's own recorded unit — not by teaching
`parseLabel` a new pattern.

**A param name is not unique within a device.** Corpus exposes two called
`Width`: a filter bandwidth on 0.5–9 and a stereo width on 0–100 %. A write by
that name matches both, so it warns with each param's id and writes neither —
picking the first lands a value on a control the caller may not have meant and
reports success. Corpus is the only stock device with a repeated name, but a
rack with two macros renamed the same is easy to build — there only the raw
names collide, so the `name (original_name)` form read-device reports still
picks one out.

**A macro's name can't be set through the Live API**, so that case has to be
built by hand in Live. Probed: `set name "Zap"` on a rack macro returns 1 —
Live's usual ack — and both `name` and `original_name` are unchanged on a fresh
read. The ack means nothing here.

## Checking a param for real

Labels are the only source of truth, and they can only be read from a running
Live. `ppal-live-api` (a debug build, plus
`POST /config {"liveApiEnabled":true}`) reads raw `min`/`max` and calls
`str_for_value` at any raw value — enough to see a param's real ladder. A unit
that appears only in prose has to be read by hovering the control in Live and
reading the Info View; it is not in the LOM.
