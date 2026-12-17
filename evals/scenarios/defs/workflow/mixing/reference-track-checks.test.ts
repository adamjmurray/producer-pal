// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { type ToolCall } from "#evals/chat/shared/types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { type EvalTurnResult } from "../../../types.ts";
import { mutedReference, referenceTrack } from "./reference-track-checks.ts";

const turnsOf = (...toolCalls: ToolCall[]): EvalTurnResult[] => [
  {
    turnIndex: 0,
    userMessage: "",
    assistantResponse: "",
    toolCalls,
    durationMs: 0,
  },
];

const createTrack = (
  args: Record<string, unknown>,
  result: unknown,
): ToolCall => ({
  name: TOOLS.createTrack,
  args,
  result: JSON.stringify(result),
});

const loadReference = (path: string): ToolCall => ({
  name: TOOLS.createClip,
  args: { path, sampleFile: "/tmp/reference-song.wav" },
  result: "{}",
});

const updateTrack = (path: string, mute: boolean): ToolCall => ({
  name: TOOLS.updateTrack,
  args: { path, mute },
  result: "{}",
});

describe("referenceTrack", () => {
  it("is the track of the clip holding the reference song", () => {
    expect(referenceTrack(turnsOf(loadReference("t5/s0")))).toBe("t5");
  });

  it("is undefined when the song was never loaded", () => {
    expect(referenceTrack(turnsOf())).toBeUndefined();
  });
});

describe("mutedReference", () => {
  it("passes a reference track created muted", () => {
    const turns = turnsOf(
      createTrack({ path: "t+", type: "audio", mute: true }, { path: "t5" }),
      loadReference("t5/s0"),
    );

    expect(mutedReference(turns)).toBe(true);
  });

  it("fails when a different track was created muted", () => {
    const turns = turnsOf(
      createTrack({ path: "t+", type: "audio", mute: true }, { path: "t5" }),
      createTrack({ path: "t+", type: "audio" }, { path: "t6" }),
      loadReference("t6/s0"),
    );

    expect(mutedReference(turns)).toBe(false);
  });

  it("passes a muted track in a multi-track create", () => {
    const turns = turnsOf(
      createTrack({ path: "t+,t+", mute: true }, [
        { path: "t5" },
        { path: "t6" },
      ]),
      loadReference("t6/s0"),
    );

    expect(mutedReference(turns)).toBe(true);
  });

  it("passes a reference track muted afterward", () => {
    const turns = turnsOf(
      createTrack({ path: "t+", type: "audio" }, { path: "t5" }),
      loadReference("t5/s0"),
      updateTrack("t0,t5", true),
    );

    expect(mutedReference(turns)).toBe(true);
  });

  it("passes a reference track muted afterward by id", () => {
    const turns = turnsOf(
      createTrack({ path: "t+", type: "audio" }, { id: "164", path: "t5" }),
      loadReference("t5/s0"),
      {
        name: TOOLS.updateTrack,
        args: { id: "164", mute: true },
        result: JSON.stringify({ id: "164", path: "t5" }),
      },
    );

    expect(mutedReference(turns)).toBe(true);
  });

  it("fails when only another track was muted afterward", () => {
    const turns = turnsOf(
      createTrack({ path: "t+", type: "audio" }, { path: "t5" }),
      loadReference("t5/s0"),
      updateTrack("t3", true),
    );

    expect(mutedReference(turns)).toBe(false);
  });

  it("fails when the track is only unmuted or never muted", () => {
    const turns = turnsOf(
      createTrack({ path: "t+", type: "audio" }, { path: "t5" }),
      loadReference("t5/s0"),
      updateTrack("t5", false),
    );

    expect(mutedReference(turns)).toBe(false);
  });

  it("fails when the song was never loaded", () => {
    const turns = turnsOf(createTrack({ mute: true }, { path: "t5" }));

    expect(mutedReference(turns)).toBe(false);
  });

  it("ignores a create call that failed or answered no path", () => {
    const failed: ToolCall = {
      ...createTrack({ path: "t+", mute: true }, { path: "t5" }),
      isError: true,
    };
    const unreadable: ToolCall = {
      name: TOOLS.createTrack,
      args: { path: "t+", mute: true },
      result: "not a result",
    };
    const none: ToolCall = {
      name: TOOLS.createTrack,
      args: { path: "t+", mute: true },
    };

    expect(
      mutedReference(turnsOf(failed, unreadable, none, loadReference("t5"))),
    ).toBe(false);
  });
});
