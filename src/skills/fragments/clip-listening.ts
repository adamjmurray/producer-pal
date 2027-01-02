// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// When to listen to a clip and when to measure it. Shipped only while
// ppal-read-clip offers sample-audio. A model that can hear, asked what it
// heard, analyzed the sample file with code instead of asking for its audio.
// That measuring isn't hearing is said in getting-help, which ships
// with or without sample audio.
export const clipListening = `### Hearing a Clip (sample-audio)

To hear a clip, call \`ppal-read-clip\` with \`include: ["sample-audio"]\`. If you can hear audio, that gives you the clip's audio to listen to in one call, no file access needed. Pick by the question:

- **Listen** for what the audio is, and first for "what do you hear?" or "what does this sound like?": what's played or said, instrument, rhythm, key, tempo, recording quality.
- **A PPal Analyzer** measures how a track sits in the mix while Live plays: levels, balance, stereo width, frequency balance, what a device changed.
- **Code on the \`sampleFile\`** (from \`include: ["sample"]\`; coding agents only) measures exact numbers: length, tempo estimate, spectrum.

You hear the whole source file: no clip start/end or loop, no warp, pitch or gain, and no track devices. To hear those, or several tracks together, record a short section to an audio track, then listen to the new clip.

Getting the audio back isn't hearing it: if your app needs you to pass it to your audio input, do that. If \`sampleAudio\` says \`attached\` and you still can't hear it, say so. If it says the file may be unreadable, try it, and say so if you can't hear it. \`not attached\` means there is nothing to hear, and says why: if the clip is still recording, read it again once it stops.`;
