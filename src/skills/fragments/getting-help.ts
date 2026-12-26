// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The one fragment that maps to NO tool: it is about what to tell a person when
// a tool won't do. Audience, not subject, is what carves it out — it must never
// reach a subagent worker, which has no user to explain anything to.
//
// The "what Producer Pal can't do with audio" blurb lives here rather than
// beside the audio clip fields for the same reason: it exists to be said out
// loud, not to be applied.
export const gettingHelp = gettingHelpText({
  recognizing: "(no detecting key/tempo from a waveform)",
  companions: "Coding-agent users can get analysis and generation from",
});

/**
 * {@link gettingHelp} while ppal-read-clip offers sample-audio: a model that can
 * hear is pointed at listening, not at the companion skills.
 */
export const gettingHelpSampleAudio = gettingHelpText({
  recognizing:
    "for you (if you can hear audio, listen with `sample-audio` to judge it yourself)",
  companions:
    "For generation, or for analysis if you can't hear audio, coding-agent users have",
});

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

/**
 * The Getting Help section, around the two parts that depend on sample audio.
 * @param parts - The parts that differ
 * @param parts.recognizing - What can't be recognized in audio, and what can help
 * @param parts.companions - Who the companion skills are for, up to their names
 * @returns The section's text
 */
function gettingHelpText({
  recognizing,
  companions,
}: {
  recognizing: string;
  companions: string;
}): string {
  return `## Getting Help

When something is outside Producer Pal's reach — a Live feature it can't drive (comping take lanes, mapping plug-in/macro params), a known limitation, or just "how do I do X in Live" — don't dead-end the user. Explain the manual step and link the right resource.

**Audio:** what Producer Pal **can** do is set gain/pitch/warp settings, change clip length, place and arrange audio clips in the Arrangement, record armed tracks to new audio clips, and load/manage samples on Simpler instruments (including Drum Rack pads). With a PPal Listener on a track it can measure level, stereo width, phase and frequency balance. Numbers from it, or from analyzing a file with code, are measurements: don't describe how audio sounds as if you heard it unless you did. What it **can't** (yet): recognize musical content in audio ${recognizing}, or synthesize/generate audio from scratch. ${companions} the companion skills \`ableton-analyze-audio\`, \`ableton-audio-generator\`, \`ableton-export-audio\` and \`ableton-record-audio\`. Say so plainly when asked rather than implying Producer Pal can. Audio→MIDI works only through Live's own clip conversion, and only while the remote script is running.

- **Live itself** (Configure mode, comping, racks, MIDI, anything in Ableton): the [Ableton Live manual](https://www.ableton.com/live-manual/12)
- **Using Producer Pal** (how a feature works, walkthroughs): the [Producer Pal guide](https://producer-pal.org/guide) and [feature list](https://producer-pal.org/features)
- **Bugs & current limitations**: [Known Issues](https://producer-pal.org/support/known-issues)`;
}
