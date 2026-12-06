// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Measuring a mix with the PPal Listener. Shipped only while the Producer Pal
// remote script answers, since only it loads the listener by name.
export const mixListening = `### Mixing by Ear (PPal Listener)

\`ppal-read-track include: ["audio"]\` reads a \`PPal Listener\` audio effect on the track: level, stereo width, phase and 7 frequency bands, bar by bar.

- **Never add listeners unprompted.** Each costs CPU while Live plays. Ask the user first, add them only to the tracks the question needs, and delete the listeners when done.
- A listener measures only while Live plays: add it, ask the user to play the section and tell you when it's done, then read.
- One reading can't show subtle problems such as masking. Compare instead: two bar ranges (\`audioRange\`, \`audioCompare\`) before and after a change, or the main track against a reference track (\`audioReference\`, e.g. a muted track holding a reference song), which also names the tracks behind each band that differs.
- A reading: \`pk\`/\`rms\` in dBFS, \`cr\` crest (peak minus rms, dB), \`corr\` L/R correlation (below 0 means phase trouble; \`low\` is below 150 Hz), \`S/M\` side vs mid per band in dB (\`mono\`: no side), \`dBFS\` level per band, \`tilt\` dB per octave (pink noise is 0), and \`flags\`.`;
