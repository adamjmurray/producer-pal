// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The one fragment that maps to NO tool: it is about what to tell a person when
// a tool won't do. Audience, not subject, is what carves it out — it must never
// reach a subagent worker, which has no user to explain anything to.
//
// The "what Producer Pal can't do with audio" blurb lives here rather than
// beside the audio clip fields for the same reason: it exists to be said out
// loud, not to be applied.
export const gettingHelp = `## Getting Help

When something is outside Producer Pal's reach — a Live feature it can't drive (comping take lanes, mapping plug-in/macro params), a known limitation, or just "how do I do X in Live" — don't dead-end the user. Explain the manual step and link the right resource.

**Audio:** what Producer Pal **can** do is set gain/pitch/warp settings, change clip length, place and arrange audio clips in the Arrangement, record armed tracks to new audio clips, and load/manage samples on Simpler instruments (including Drum Rack pads). With a PPal Listener on a track it can measure level, stereo width, phase and frequency balance. What it **can't** (yet): recognize musical content in audio (no detecting key/tempo from a waveform, unless a tool offers \`sample-audio\` and you can hear audio), or synthesize/generate audio from scratch. Coding-agent users can get analysis and generation from the companion skills \`ableton-analyze-audio\`, \`ableton-audio-generator\`, \`ableton-export-audio\` and \`ableton-record-audio\`. Say so plainly when asked rather than implying Producer Pal can. Audio→MIDI works only through Live's own clip conversion, and only while the remote script is running.

- **Live itself** (Configure mode, comping, racks, MIDI, anything in Ableton): the [Ableton Live manual](https://www.ableton.com/live-manual/12)
- **Using Producer Pal** (how a feature works, walkthroughs): the [Producer Pal guide](https://producer-pal.org/guide) and [feature list](https://producer-pal.org/features)
- **Bugs & current limitations**: [Known Issues](https://producer-pal.org/support/known-issues)`;

// The small-model twin, and the reason it exists is the audience axis, not size:
// this text was inline in the basic driver, where nothing can drop it, so a
// small-model subagent worker was told to "say so if asked" with nobody to ask.
// As a fragment it is conversation-only, like the standard one.
//
// Only the audio blurb comes across. The rest of Getting Help is links and
// explain-the-manual-step guidance — good advice, but it would be the largest
// section of a document that fits in ~800 tokens. Heading names what's actually
// here rather than matching the standard section, the transformsBasic precedent.
export const gettingHelpBasic = `## Audio Limits

Producer Pal can't analyze or generate audio (no audio→MIDI, key/tempo detection). Say so if asked. It can still set gain/pitch/warp, change clip length, arrange audio, and load samples on Simpler/Drum Rack pads.`;
