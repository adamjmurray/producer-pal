// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { createReadStream, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SAMPLE_AUDIO_LIMIT_BYTES,
  SAMPLE_AUDIO_READ_TIMEOUT_MS,
} from "#src/shared/max/contracts/sample-audio-contract.ts";
import { abletonAiff } from "./aiff/aiff-test-helpers.ts";
import { attachSampleAudio } from "./attach-sample-audio.ts";

vi.mock(import("node:fs"), async (original) => {
  const fs = await original();

  return { ...fs, createReadStream: vi.fn(fs.createReadStream) };
});

/**
 * Make the next file read never answer, as on a drive that dropped off.
 */
function hangNextRead(): void {
  vi.mocked(createReadStream).mockReturnValueOnce(
    new Readable({ read() {} }) as unknown as ReturnType<
      typeof createReadStream
    >,
  );
}

describe("attachSampleAudio", () => {
  const text = { type: "text", text: "{}" };
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ppal-attach-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true });
  });

  it("sends an uncompressed AIFF as WAV", async () => {
    const { content } = await attachSampleAudio({
      content: [text],
      audioFiles: [resolve("e2e/live-sets/samples/sample.aiff")],
    });
    const block = content[1] as unknown as Record<string, string>;
    const wav = Buffer.from(block.data as string, "base64");

    expect(block.mimeType).toBe("audio/wav");
    expect(wav.toString("latin1", 0, 4)).toBe("RIFF");
    expect(wav).toHaveLength(44 + 24056 * 2);
  });

  it("sends an AIFF it can't convert untouched", async () => {
    const file = join(dir, "a.aif");

    writeFileSync(file, "FORM????AIFC");

    const { content } = await attachSampleAudio({
      content: [text],
      audioFiles: [file],
    });

    expect(content[1]).toStrictEqual({
      type: "audio",
      data: Buffer.from("FORM????AIFC").toString("base64"),
      mimeType: "audio/aiff",
    });
  });

  it("warns about a file that became Ableton's own encoding", async () => {
    const file = join(dir, "able.aif");

    writeFileSync(file, abletonAiff());

    const { content } = await attachSampleAudio({
      content: [text],
      audioFiles: [file],
    });

    expect(content).toStrictEqual([
      text,
      {
        type: "text",
        text: `WARNING: sample-audio not attached: Ableton's compressed AIFF, which models can't play: ${file}`,
      },
    ]);
  });

  it("appends each file untouched, in order, and drops the list", async () => {
    const wav = join(dir, "a.wav");
    const mp3 = join(dir, "b.mp3");
    const bytes = Buffer.from([0, 255, 128, 7]);

    writeFileSync(wav, bytes);
    writeFileSync(mp3, "mp3");

    expect(
      await attachSampleAudio({ content: [text], audioFiles: [wav, mp3] }),
    ).toStrictEqual({
      content: [
        text,
        {
          type: "audio",
          data: bytes.toString("base64"),
          mimeType: "audio/wav",
        },
        {
          type: "audio",
          data: Buffer.from("mp3").toString("base64"),
          mimeType: "audio/mpeg",
        },
      ],
    });
  });

  it("warns about a file that went away after the check", async () => {
    const gone = join(dir, "gone.wav");
    const { content } = await attachSampleAudio({
      content: [text],
      audioFiles: [gone],
    });

    expect(content[1]).toStrictEqual({
      type: "text",
      text: `WARNING: sample-audio not attached: can't read ${gone}`,
    });
  });

  it("warns about a file type it has no MIME type for", async () => {
    const file = join(dir, "a.xyz");

    writeFileSync(file, "?");

    const { content } = await attachSampleAudio({
      content: [text],
      audioFiles: [file],
    });

    expect(content[1]).toStrictEqual({
      type: "text",
      text: `WARNING: sample-audio not attached: unsupported file type: ${file}`,
    });
  });

  it("counts the bytes it reads against the limit, not the checked size", async () => {
    const small = join(dir, "small.wav");
    const grown = join(dir, "grown.wav");
    const last = join(dir, "last.wav");

    writeFileSync(small, "abc");
    writeFileSync(grown, Buffer.alloc(SAMPLE_AUDIO_LIMIT_BYTES - 2));
    writeFileSync(last, Buffer.alloc(SAMPLE_AUDIO_LIMIT_BYTES - 3));

    const { content } = await attachSampleAudio({
      content: [text],
      audioFiles: [small, grown, last],
    });

    expect(content.map(({ type }) => type)).toStrictEqual([
      "text",
      "audio",
      "text",
      "audio",
    ]);
    expect(content[2]?.text).toBe(
      `WARNING: sample-audio not attached: over the 10 MB limit per call: ${grown}`,
    );
  });

  it("gives up on every file left once the time limit passes", async () => {
    const limit = new AbortController();
    const after = join(dir, "after.wav");
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(limit.signal);
    const file = join(dir, "stuck.wav");

    writeFileSync(after, "wav");
    hangNextRead();

    const attaching = attachSampleAudio({
      content: [text],
      audioFiles: [file, after],
    });

    limit.abort();

    const { content } = await attaching;

    expect(content).toStrictEqual([
      text,
      {
        type: "text",
        text: `WARNING: sample-audio not attached: ran out of time reading ${file}`,
      },
      {
        type: "text",
        text: `WARNING: sample-audio not attached: ran out of time reading ${after}`,
      },
    ]);
    expect(timeout).toHaveBeenCalledExactlyOnceWith(
      SAMPLE_AUDIO_READ_TIMEOUT_MS,
    );
    timeout.mockRestore();
  });

  it("stops reading when the request is aborted", async () => {
    const request = new AbortController();

    hangNextRead();

    const attaching = attachSampleAudio(
      { content: [text], audioFiles: ["/stuck.wav"] },
      request.signal,
    );

    request.abort();

    const { content } = await attaching;

    expect(content[1]?.text).toBe(
      "WARNING: sample-audio not attached: ran out of time reading /stuck.wav",
    );
  });

  it("doesn't open a file once the request is aborted", async () => {
    const file = join(dir, "a.wav");

    writeFileSync(file, "wav");
    vi.mocked(createReadStream).mockClear();

    const { content } = await attachSampleAudio(
      { content: [text], audioFiles: [file] },
      AbortSignal.abort(),
    );

    expect(content[1]?.text).toBe(
      `WARNING: sample-audio not attached: ran out of time reading ${file}`,
    );
    expect(createReadStream).not.toHaveBeenCalled();
  });

  it("leaves a response without files alone", async () => {
    expect(await attachSampleAudio({ content: [text] })).toStrictEqual({
      content: [text],
    });
  });
});
