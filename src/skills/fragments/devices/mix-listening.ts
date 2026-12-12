// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Measuring a mix with the PPal Listener. Shipped only while the Producer Pal
// remote script answers, since only it loads the listener by name.
export const mixListening = `### Mixing by Ear (PPal Listener)

\`ppal-read-track include: ["audio"]\` reads a \`PPal Listener\` audio effect on the track: level, stereo width, phase and 7 frequency bands, bar by bar.

- **Never add listeners unprompted.** Each costs CPU while Live plays. Ask the user first, add them only to the tracks the question needs, and when the user is done, delete every listener you added without waiting to be asked.
- A listener measures what reaches it, so add it last in the chain (\`path: "t1/d+"\`). It measures only while Live plays: add it, ask the user to play the section and tell you when it's done, then read. Bars are song bars; for a Session clip, read its slot (\`audioRange: "s2"\`: its latest run of bars). Leave out \`audioRange\` to read every measured bar.
- One reading can't show subtle problems such as masking. Compare instead: two bar ranges or clips (\`audioRange\`, \`audioCompare\`) before and after a change, or the main track against a reference track (\`audioReference\`), which also names the tracks behind each band that differs.
- **Reference song file:** create a muted audio track, put the file in it at the section's first bar (\`t5[9|1]\`; in Session, the slot of the scene the user will play), add listeners there and on the main track, have the user play the section, then read \`mt\` (not each track) with \`audioReference: "t5"\`.
- **Judge how loud a track sounds by \`lufs\`, never \`rms\`:** a bright track sounds louder than a dull one at the same rms.
- A reading: \`pk\`/\`rms\` in dBFS, \`lufs\` loudness as heard (K-weighted, rests left out), \`cr\` crest (peak minus rms, dB), \`corr\` L/R correlation (below 0 means phase trouble; \`low\` is below 150 Hz), \`S/M\` side vs mid per band in dB (\`mono\`: no side, \`silent\`: nothing in the band), \`dBFS\` level per band (\`≤\`: a quiet band's ceiling), \`tilt\` dB per octave (pink noise is 0), and \`flags\`.`;
