// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { TOOL_NAMES } from "#src/mcp-server/create-mcp-server.ts";
import { assembleSkills, buildSkills } from "#src/skills/build-skills.ts";
import { clipListening } from "#src/skills/fragments/clip-listening.ts";
import {
  gettingHelp,
  gettingHelpSampleAudio,
} from "#src/skills/fragments/getting-help.ts";

const ALL_TOOLS = [...TOOL_NAMES];
const WITHOUT_READ_CLIP = ALL_TOOLS.filter((name) => name !== "ppal-read-clip");

const MEASURING =
  "Numbers from it, or from analyzing a file with code, are measurements: don't describe how audio sounds as if you heard it unless you did.";
const AUDIO_SENTENCES = [
  "**Audio:** what Producer Pal **can** do is set gain/pitch/warp settings, change clip length, place and arrange audio clips in the Arrangement, record armed tracks to new audio clips, and load/manage samples on Simpler instruments (including Drum Rack pads).",
  "With a PPal Listener on a track it can measure level, stereo width, phase and frequency balance.",
  MEASURING,
  "What it **can't** (yet): recognize musical content in audio (no detecting key/tempo from a waveform), or synthesize/generate audio from scratch.",
  "Coding-agent users can get analysis and generation from the companion skills `ableton-analyze-audio`, `ableton-audio-generator`, `ableton-export-audio` and `ableton-record-audio`.",
  "Say so plainly when asked rather than implying Producer Pal can.",
  "Audio→MIDI works only through Live's own clip conversion, and only while the remote script is running.",
];

describe("buildSkills - sample audio", () => {
  it("teaches listening to a clip only while the setting is on", () => {
    const on = buildSkills({ tools: ALL_TOOLS, sampleAudio: true });

    expect(on).toContain(clipListening);
    expect(on).toContain(gettingHelpSampleAudio);

    for (const sampleAudio of [false, undefined]) {
      const off = buildSkills({ tools: ALL_TOOLS, sampleAudio });

      expect(off).not.toContain("sample-audio");
      expect(off).toContain(gettingHelp);
      // Those two texts are the whole difference.
      expect(
        on
          .replace(`${clipListening}\n\n`, "")
          .replace(gettingHelpSampleAudio, gettingHelp),
      ).toBe(off);
    }
  });

  it("always says measuring isn't hearing, except in small-model mode", () => {
    for (const sampleAudio of [false, true]) {
      expect(buildSkills({ sampleAudio }).split(MEASURING)).toHaveLength(2);
    }

    expect(buildSkills({ smallModelMode: true })).not.toContain(MEASURING);
  });

  // The audio paragraph from before sample audio existed, plus the measuring
  // line. With the setting off, that line is all users gain.
  it("adds only the measuring line to Getting Help while the setting is off", () => {
    const paragraph = gettingHelp
      .split("\n")
      .find((line) => line.startsWith("**Audio:**"));

    expect(paragraph?.split(/(?<=\.) (?=[A-Z])/)).toStrictEqual(
      AUDIO_SENTENCES,
    );
  });

  it("differs from plain Getting Help in exactly two places", () => {
    const parts = [
      [
        "(no detecting key/tempo from a waveform)",
        "for you (if you can hear audio, listen with `sample-audio` to judge it yourself)",
      ],
      [
        "Coding-agent users can get analysis and generation from",
        "For generation, or for analysis if you can't hear audio, coding-agent users have",
      ],
    ] as const;

    const blank = (text: string, column: 0 | 1): string => {
      let rest = text;

      for (const part of parts) {
        expect(rest.split(part[column])).toHaveLength(2);
        rest = rest.replace(part[column], "…");
      }

      return rest;
    };

    expect(blank(gettingHelpSampleAudio, 1)).toBe(blank(gettingHelp, 0));
  });

  it("opens by telling the model how to hear a clip", () => {
    expect(clipListening).toMatch(
      /^### .+\n\nTo hear a clip, call `ppal-read-clip` with `include: \["sample-audio"\]`\./,
    );
  });

  it("puts it right before measuring with the listener", () => {
    expect(
      buildSkills({ tools: ALL_TOOLS, sampleAudio: true, remoteScript: true }),
    ).toContain(`${clipListening}\n\n### Mixing with the PPal Listener`);
  });

  it.each([
    ["in small-model mode", { smallModelMode: true }],
    ["without read-clip", { tools: WITHOUT_READ_CLIP }],
  ])("changes nothing %s", (_name, options) => {
    expect(buildSkills({ ...options, sampleAudio: true })).toBe(
      buildSkills(options),
    );
  });

  it("reaches a subagent, which has nobody to tell about limits", () => {
    const skills = buildSkills({
      tools: ALL_TOOLS,
      sampleAudio: true,
      audience: "subagent",
    });

    expect(skills).toContain(clipListening);
    expect(skills).not.toContain("## Getting Help");
  });

  it("leaves a user's own getting-help alone", () => {
    expect(
      buildSkills(
        { sampleAudio: true },
        { fragments: { "getting-help": "My own help." } },
      ),
    ).toContain("My own help.");
  });

  it("is listed as dropped only when a tool setting explains it", () => {
    const dropped = (tools: string[], sampleAudio: boolean): string[] =>
      assembleSkills({ tools, sampleAudio }).dropped;

    expect(dropped(ALL_TOOLS, false)).toStrictEqual([]);
    expect(dropped(WITHOUT_READ_CLIP, false)).not.toContain("clip-listening");
    expect(dropped(WITHOUT_READ_CLIP, true)).toContain("clip-listening");
  });
});

describe("buildSkills - processed audio", () => {
  const tools = [...ALL_TOOLS, "ppal-listen"];

  it("teaches processed listening independently of the sample audio switch", () => {
    for (const sampleAudio of [false, true]) {
      const skills = buildSkills({ tools, sampleAudio });

      expect(skills).toContain("ppal-listen");
      expect(skills).toContain("sessionId");
      expect(skills).toContain("captureId");
      expect(skills.includes("sample-audio")).toBe(sampleAudio);
      expect(skills).not.toContain("record a short section to an audio track");
    }
  });

  it("omits sample guidance when only processed listening is available", () => {
    const skills = buildSkills({ tools: ["ppal-listen"], sampleAudio: true });

    expect(skills).toContain("ppal-listen");
    expect(skills).not.toContain("sample-audio");
  });

  it("doesn't advertise a disabled or unknown tool", () => {
    for (const options of [
      {},
      { tools: ALL_TOOLS },
      { tools, smallModelMode: true },
    ]) {
      expect(buildSkills({ ...options, sampleAudio: true })).not.toContain(
        "ppal-listen",
      );
    }
  });

  it("respects a user's own listening fragment and off switch", () => {
    const overrides = {
      fragments: { "clip-listening": "My own listening guide." },
    };

    expect(buildSkills({ tools }, overrides)).toContain(
      "My own listening guide.",
    );
    expect(buildSkills({ tools }, overrides)).not.toContain("ppal-listen");
    expect(
      buildSkills({ tools }, { disabled: ["clip-listening"] }),
    ).not.toContain("ppal-listen");
  });
});
