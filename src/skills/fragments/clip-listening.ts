// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

const sampleListening = (fallback: string) => `### Hearing a Clip (sample-audio)

To hear a clip, call \`ppal-read-clip\` with \`include: ["sample-audio"]\`. If you can hear audio, that gives you the clip's audio to listen to in one call, no file access needed. Pick by the question:

- **Listen** for what the audio is, and first for "what do you hear?" or "what does this sound like?": what's played or said, instrument, rhythm, key, tempo, recording quality.
- **A PPal Listener** measures how a track sits in the mix while Live plays: levels, balance, stereo width, frequency balance, what a device changed.
- **Code on the \`sampleFile\`** (from \`include: ["sample"]\`; coding agents only) measures exact numbers: length, tempo estimate, spectrum.

You hear the whole source file: no clip start/end or loop, no warp, pitch or gain, and no track devices.${fallback}

Getting the audio back isn't hearing it: if your app needs you to pass it to your audio input, do that. If \`sampleAudio\` says \`attached\` and you still can't hear it, say so. If it says the file may be unreadable, try it, and say so if you can't hear it. \`not attached\` means there is nothing to hear.`;

export const clipListening = sampleListening(
  " To hear those, or several tracks together, record a short section to an audio track, then listen to the new clip.",
);

export const captureListening = `### Hearing the Arrangement

\`ppal-listen\` plays aloud. It needs stopped transport, recording off and one PPal Capture on Main. Use \`{path:"t1,t2,mt",start:"5|1",length:"2bar"}\` for one pass with separate WAVs in order. Tracks default to Post FX. Main is heard at the device. For timing, capture sources together.

Repeat after an edit with just \`sessionId\`. Compare two saved takes without playback using \`{action:"compare",sessionId,a:{captureId:"…"},b:{captureId:"…"}}\`. Pass both WAVs to your audio input and listen at original levels. Say if you couldn't hear them. Use \`action:"end-session"\` with \`sessionId\` to release routes.`;

export const clipAndCaptureListening = `${sampleListening("")}

${captureListening}`;
