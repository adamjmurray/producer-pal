// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Measuring a mix with the PPal Listener. Shipped only while the Producer Pal
// remote script answers, since only it loads the listener by name.
export const mixListening = `### Mixing with the PPal Listener

\`ppal-read-track include: ["audio"]\` reads a \`PPal Listener\` audio effect on the track: level, stereo width, phase and 7 frequency bands, bar by bar.

**Workflow**, unless the user says otherwise:

1. **Never add listeners unprompted:** each costs CPU while Live plays. Ask first, then add them only to the tracks the question needs (\`path: "t1/d+"\`): a listener measures only what reaches it, so it keeps itself last.
2. **Tell the user how you'll mix:** with devices before the listener, so the listener measures each change, leaving the track's fader, pan and mute to them for fine-tuning.
3. **Measure.** A listener measures only while Live plays. Play it yourself when you can stop it at its end: an Arrangement section with playback's \`endTime\`, a Session clip or scene with \`endAfter\` (a bar or two longer when a reverb or delay tail matters). Otherwise ask the user to play it and tell you when it's done. Then read. Bars are song bars; for a Session clip, read its slot (\`audioRange: "s2"\`: its latest run of bars). Leave out \`audioRange\` to read every measured bar.
4. **Change the sound before the listener:** add a Utility (level, pan, width; \`Output\` is its level), EQ Eight (tone) or a compressor (dynamics) with \`d+\`, which lands just before the listener unless its Keep Last is off (check the result path). Don't change the track's fader, pan or mute unless the user asks: they come after the listener, so no reading shows them.
5. **Confirm:** play it again the same way, then read and compare.
6. **When the user is done,** delete every listener you added without waiting to be asked. Keep the devices you mixed with.

- **Find the track behind a jump on \`mt\`:** a read of \`mt\` or a group names the tracks behind each band, after faders and pans (\`; L\` names the louder side's). A part where nothing else plays sounds louder than its share of the mix's level, so balance by these shares, not by comparing each track's own \`lufs\`.
- One reading can't show subtle problems such as masking. Compare instead: two bar ranges or clips (\`audioRange\`, \`audioCompare\`) before and after a change, or the main track against a reference track (\`audioReference\`), which also names the tracks behind each band that differs.
- **Reference song file:** create a muted audio track, put the file in it at the section's first bar (\`t5[9|1]\`; in Session, the slot of the scene the user will play), add listeners there and on the main track, play the section the same way, then read \`mt\` (not each track) with \`audioReference: "t5"\`.
- **Setting a compressor or limiter:** use \`spread\` and \`above\` to pick a threshold, ratio or ceiling, and \`spike\` the device and attack. All three mean something only for the audio arriving at that device, so put the listener right before it and set its \`Keep Last\` device param to off, or it moves back to the end when a device is added. The scales of \`spread\` and \`above\` are K-weighted LUFS and sample-peak dBFS, not necessarily the device's meter. Read \`spike\` over 4 or more bars: about 16 or more means brief spikes (a clipper suits, or a compressor with a fast attack to catch them, slow to let them through), about 13 or less sustained peaks (a limiter suits; clipping would be heard), between is unclear. It says nothing about release: set that from the tempo and how fast the part decays.
- A reading: \`pk\` peak in dBFS, \`lufs\` how loud it sounds (rests left out; balance tracks on it), \`cr\` crest (peak minus average level, dB), \`spread\` quiet/typical/loud loudness (10th, 50th, 95th percentile of 400 ms, in LUFS; quiet gaps left out), \`above\` the share of samples whose peak is over each level in dBFS (levels with under 0.01% are left out; \`none\`: nothing over -24), \`spike\` crest at the loudest peaks (peak minus level over 100 ms, dB), \`spread\`, \`above\` or \`spike\` missing means an older listener or too little audio, not quiet music, \`corr\` L/R correlation (below 0 means phase trouble; \`low\` is below 150 Hz), \`S/M\` side vs mid per band in dB (\`mono\`: no side, \`all-side\`: left and right cancel, \`silent\`: nothing in the band), \`dBFS\` level per band (\`≤\`: a quiet band's ceiling), \`L-R\` left minus right per band (\`mt\` and groups only), \`tilt\` dB per octave (pink noise is 0), and \`flags\`.
- \`low_crest\`: \`cr\` under 6 dB. Normal for steady parts (bass, pads, held notes); on a part that should have hits, a sign of too much compression.`;
