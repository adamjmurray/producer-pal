// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { REQUEST_TIMEOUT_MS } from "#src/live-api-adapter/protocols/request-channel.ts";
import { SAMPLE_AUDIO_ROUTE } from "#src/shared/max/contracts/sample-audio-contract.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { publishedEnumValues } from "#src/test/helpers/enum-options-test-helpers.ts";
import { mockNonExistentObjects } from "#src/test/mocks/mock-registry.ts";
import { resolveToolSchema } from "#src/tools/shared/tool-framework/resolve-tool-schema.ts";
import { toolDefReadClip } from "../../read-clip.def.ts";
import { readClip, readOneClip, type ReadClipResult } from "../../read-clip.ts";
import { attachClipAudio } from "../clip-sample-audio.ts";
import {
  createClipProps44,
  setupAudioClipMock,
  setupMidiClipMock,
} from "../../tests/read-clip-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const NOT_AUDIO = "not attached: not an audio clip";

function audioClip(sceneIndex: number, file: string | null): void {
  setupAudioClipMock({
    trackIndex: 0,
    sceneIndex,
    clipProps: { file_path: file },
  });
}

function answerCheck(
  problems: Array<string | null>,
  cautions: Array<string | null> = problems.map(() => null),
): void {
  vi.mocked(requestNode).mockResolvedValue({
    success: true,
    result: { problems, cautions },
  });
}

async function readAudio(
  path: string,
  include = ["sample-audio"],
  context: Partial<ToolContext> = {},
): Promise<{ result: unknown; context: Partial<ToolContext> }> {
  const result = await readClip({ path, include }, context);

  return { result, context };
}

describe("readClip include sample-audio", () => {
  beforeEach(() => {
    vi.mocked(requestNode).mockReset();
  });

  it("marks the clip attached and hands its file to the request", async () => {
    audioClip(0, "/takes/a.wav");
    answerCheck([null]);

    const { result, context } = await readAudio("t0/s0");

    expect(result).toStrictEqual(
      expect.objectContaining({ type: "audio", sampleAudio: "attached" }),
    );
    expect(result).not.toHaveProperty("sampleFile");
    expect(requestNode).toHaveBeenCalledExactlyOnceWith(
      SAMPLE_AUDIO_ROUTE,
      { files: ["/takes/a.wav"] },
      REQUEST_TIMEOUT_MS,
    );
    expect(context.audioFiles).toStrictEqual(["/takes/a.wav"]);
  });

  it("works on an arrangement clip", async () => {
    setupAudioClipMock({
      clipId: "arr1",
      path: livePath.track(0).arrangementClip(0),
      clipProps: createClipProps44({
        is_arrangement_clip: 1,
        start_time: 0,
        end_time: 4,
        file_path: "/takes/a.wav",
      }),
    });
    answerCheck([null]);

    expect(
      await readClip({ id: "arr1", include: ["sample-audio"] }),
    ).toStrictEqual(expect.objectContaining({ sampleAudio: "attached" }));
  });

  it("gives every clip on a refused file the reason, and sends the rest", async () => {
    const problem = "Ableton's compressed AIFF, which models can't read";

    audioClip(0, "/packs/able.aif");
    audioClip(1, "/takes/ok.wav");
    audioClip(2, "/packs/able.aif");
    answerCheck([problem, null]);

    const { result, context } = await readAudio("t0/s0,t0/s1,t0/s2");

    expect(
      (result as Array<{ sampleAudio?: string }>).map((e) => e.sampleAudio),
    ).toStrictEqual([
      `not attached: ${problem}`,
      "attached",
      `not attached: ${problem}`,
    ]);
    expect(context.audioFiles).toStrictEqual(["/takes/ok.wav"]);
  });

  it("notes each clip that has none, and still attaches the others", async () => {
    mockNonExistentObjects();
    setupMidiClipMock({ trackIndex: 0, sceneIndex: 0, clipProps: {} });
    audioClip(1, "/takes/gone.wav");
    audioClip(2, "");
    audioClip(3, "/takes/ok.wav");
    answerCheck(["file not found", null]);

    const { result, context } = await readAudio(
      "t0/s0,t0/s1,t0/s2,t0/s3,t0/s4",
    );

    expect(
      (result as Array<{ sampleAudio?: string }>).map((e) => e.sampleAudio),
    ).toStrictEqual([
      NOT_AUDIO,
      "not attached: file not found",
      "not attached: the clip has no file",
      "attached",
      // An empty slot is a miss, whatever was asked of it.
      undefined,
    ]);
    expect(context.audioFiles).toStrictEqual(["/takes/ok.wav"]);
  });

  it("sends a file once, however many clips use it", async () => {
    audioClip(0, "/takes/a.wav");
    audioClip(1, "/takes/b.wav");
    audioClip(2, "/takes/a.wav");
    audioClip(3, "/takes/a.wav");
    answerCheck([null, null]);

    const { result, context } = await readAudio("t0/s0,t0/s1,t0/s2,t0/s3");
    const entries = result as ReadClipResult[];
    const shared = `attached: same file as clip ${entries[0]!.id}`;

    // Node counts what it is sent, so one path here is one count of the limit.
    expect(vi.mocked(requestNode).mock.calls[0]?.[1]).toStrictEqual({
      files: ["/takes/a.wav", "/takes/b.wav"],
    });
    expect(entries.map((e) => e.sampleAudio)).toStrictEqual([
      "attached",
      "attached",
      shared,
      shared,
    ]);
    expect(context.audioFiles).toStrictEqual(["/takes/a.wav", "/takes/b.wav"]);
  });

  it("sends a file with a caution, on the first clip that uses it", async () => {
    const caution = "FLAC, which your model may not be able to read";

    audioClip(0, "/takes/gone.wav");
    audioClip(1, "/takes/a.flac");
    audioClip(2, "/takes/b.wav");
    audioClip(3, "/takes/a.flac");
    answerCheck(["file not found", null, null], [null, caution, null]);

    const { result, context } = await readAudio("t0/s0,t0/s1,t0/s2,t0/s3");
    const entries = result as ReadClipResult[];

    expect(entries.map((e) => e.sampleAudio)).toStrictEqual([
      "not attached: file not found",
      `attached: ${caution}`,
      "attached",
      `attached: same file as clip ${entries[1]!.id}`,
    ]);
    expect(context.audioFiles).toStrictEqual(["/takes/a.flac", "/takes/b.wav"]);
  });

  it("sends a clip named by both path and id once", async () => {
    audioClip(0, "/takes/a.wav");
    answerCheck([null]);

    const { id } = readOneClip({ trackIndex: 0, sceneIndex: 0 });
    const context: Partial<ToolContext> = {};
    const result = await readClip(
      { path: "t0/s0", id: id!, include: ["sample-audio"] },
      context,
    );

    expect(
      (result as ReadClipResult[]).map((e) => e.sampleAudio),
    ).toStrictEqual(["attached", `attached: same file as clip ${id}`]);
    expect(context.audioFiles).toStrictEqual(["/takes/a.wav"]);
  });

  it("gives every clip on a file that can't be sent the reason", async () => {
    audioClip(0, "/takes/big.wav");
    audioClip(1, "/takes/big.wav");
    answerCheck(["too big"]);

    const { result, context } = await readAudio("t0/s0,t0/s1");

    expect(
      (result as ReadClipResult[]).map((e) => e.sampleAudio),
    ).toStrictEqual(["not attached: too big", "not attached: too big"]);
    expect(context.audioFiles).toStrictEqual([]);
  });

  it("asks Node nothing when no clip has a file", async () => {
    setupMidiClipMock({ trackIndex: 0, sceneIndex: 0, clipProps: {} });

    const { result, context } = await readAudio("t0/s0");

    expect(result).toStrictEqual(
      expect.objectContaining({ sampleAudio: NOT_AUDIO }),
    );
    expect(requestNode).not.toHaveBeenCalled();
    expect(context.audioFiles).toStrictEqual([]);
  });

  it("gives the reason when Node can't answer", async () => {
    audioClip(0, "/takes/a.wav");
    vi.mocked(requestNode).mockResolvedValue({
      success: false,
      error: "no answer",
    });

    const { result, context } = await readAudio("t0/s0");

    expect(result).toStrictEqual(
      expect.objectContaining({ sampleAudio: "not attached: no answer" }),
    );
    expect(context.audioFiles).toStrictEqual([]);
  });

  it("waits for Node no longer than the request has left", async () => {
    vi.useFakeTimers();

    try {
      audioClip(0, "/takes/a.wav");
      answerCheck([null]);
      await readAudio("t0/s0", undefined, { deadline: Date.now() + 1500 });

      expect(vi.mocked(requestNode).mock.calls[0]?.[2]).toBe(1500);
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks Node nothing once the request is out of time", async () => {
    setupMidiClipMock({ trackIndex: 0, sceneIndex: 0, clipProps: {} });
    audioClip(1, "/takes/a.wav");

    const entries: ReadClipResult[] = [
      readOneClip({ trackIndex: 0, sceneIndex: 0 }),
      readOneClip({ trackIndex: 0, sceneIndex: 1 }),
    ];

    expect(await attachClipAudio(entries, Date.now())).toStrictEqual([]);
    expect(entries.map((e) => e.sampleAudio)).toStrictEqual([
      NOT_AUDIO,
      "not attached: the request ran out of time",
    ]);
    expect(requestNode).not.toHaveBeenCalled();
  });

  it("is left out of '*'", async () => {
    audioClip(0, "/takes/a.wav");

    const { result, context } = await readAudio("t0/s0", ["*"]);

    expect(result).not.toHaveProperty("sampleAudio");
    expect(context).not.toHaveProperty("audioFiles");
  });
});

describe("ppal-read-clip schema", () => {
  const { inputSchema } = toolDefReadClip.toolOptions;

  it.each([{}, { sampleAudioEnabled: false }, { smallModelMode: true }])(
    "hides and refuses sample-audio with %j",
    (context) => {
      const { published, validating } = resolveToolSchema(inputSchema, context);

      expect(
        publishedEnumValues(toolDefReadClip, "include", context),
      ).not.toContain("sample-audio");
      expect(published.include!.description).not.toContain("sample-audio");
      expect(validating.include!.safeParse(["sample-audio"]).success).toBe(
        false,
      );
    },
  );

  it("offers it when the setting is on, but not to a small model", () => {
    const { published } = resolveToolSchema(inputSchema, {
      sampleAudioEnabled: true,
    });

    expect(published.include!.safeParse(["sample-audio"]).success).toBe(true);
    expect(published.include!.description).toContain("10 MB per call");
    expect(
      publishedEnumValues(toolDefReadClip, "include", {
        sampleAudioEnabled: true,
        smallModelMode: true,
      }),
    ).not.toContain("sample-audio");
  });
});
