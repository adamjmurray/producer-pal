// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  createReadStream,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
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
import {
  stubTempFolder,
  writeDecodedWav,
} from "./decoded-wavs/decoded-wav-test-helpers.ts";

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
  let decodedFolder: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ppal-attach-"));
    decodedFolder = stubTempFolder(dir);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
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
        text: `WARNING: sample-audio not attached: Ableton's encrypted AIFF, which models can't read: ${file}`,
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

  describe("with a WAV that Live decoded", () => {
    async function attachAll(
      files: string[],
      signal?: AbortSignal,
    ): Promise<string[]> {
      const { content } = await attachSampleAudio(
        { content: [], audioFiles: files },
        signal,
      );

      return content.map(({ type, text: words }) =>
        type === "text" ? words : type,
      );
    }

    it("sends it as a WAV and deletes it, but no file of the user's", async () => {
      const users = join(dir, "user.wav");

      writeFileSync(users, "user");

      const { content } = await attachSampleAudio({
        content: [text],
        audioFiles: [
          writeDecodedWav(decodedFolder, "encrypted-aiff-a.wav", "abc"),
          users,
        ],
      });

      expect(content).toStrictEqual([
        text,
        {
          type: "audio",
          data: Buffer.from("abc").toString("base64"),
          mimeType: "audio/wav",
        },
        {
          type: "audio",
          data: Buffer.from("user").toString("base64"),
          mimeType: "audio/wav",
        },
      ]);
      expect(readdirSync(decodedFolder)).toStrictEqual([]);
      expect(readdirSync(dir)).toContain("user.wav");
    });

    it("says Live couldn't decode one that was never written", async () => {
      expect(
        await attachAll([
          join(decodedFolder, "encrypted-aiff-gone.wav"),
          writeDecodedWav(decodedFolder, "encrypted-aiff-b.wav"),
        ]),
      ).toStrictEqual([
        "WARNING: sample-audio not attached: Live couldn't decode Ableton's encrypted AIFF",
        "audio",
      ]);
      expect(readdirSync(decodedFolder)).toStrictEqual([]);
    });

    it("deletes one over the limit, without showing its path", async () => {
      const big = Buffer.alloc(SAMPLE_AUDIO_LIMIT_BYTES + 1);

      expect(
        await attachAll([
          writeDecodedWav(decodedFolder, "encrypted-aiff-a.wav", big),
        ]),
      ).toStrictEqual([
        "WARNING: sample-audio not attached: over the 10 MB limit per call: an encrypted AIFF that Live decoded",
      ]);
      expect(readdirSync(decodedFolder)).toStrictEqual([]);
    });

    it("deletes every one when the request is aborted", async () => {
      const late =
        "WARNING: sample-audio not attached: ran out of time reading an encrypted AIFF that Live decoded";

      expect(
        await attachAll(
          [
            writeDecodedWav(decodedFolder, "encrypted-aiff-a.wav"),
            writeDecodedWav(decodedFolder, "encrypted-aiff-b.wav"),
          ],
          AbortSignal.abort(),
        ),
      ).toStrictEqual([late, late]);
      expect(readdirSync(decodedFolder)).toStrictEqual([]);
    });

    it("calls a FLAC's WAV what it is when it can't be sent", async () => {
      const big = Buffer.alloc(SAMPLE_AUDIO_LIMIT_BYTES + 1);

      expect(
        await attachAll([
          join(decodedFolder, "flac-gone.wav"),
          writeDecodedWav(decodedFolder, "flac-big.wav", big),
        ]),
      ).toStrictEqual([
        "WARNING: sample-audio not attached: can't read a FLAC that Max decoded",
        "WARNING: sample-audio not attached: over the 10 MB limit per call: a FLAC that Max decoded",
      ]);
      expect(readdirSync(decodedFolder)).toStrictEqual([]);
    });

    it("calls a locked file's WAV what it is when it isn't there", async () => {
      expect(
        await attachAll([join(decodedFolder, "in-use-gone.wav")]),
      ).toStrictEqual([
        "WARNING: sample-audio not attached: can't read a file in use that Live decoded",
      ]);
    });

    it("deletes every one when attaching throws partway", async () => {
      const response = {
        content: Object.freeze([]) as unknown as [],
        audioFiles: [
          writeDecodedWav(decodedFolder, "encrypted-aiff-a.wav"),
          writeDecodedWav(decodedFolder, "encrypted-aiff-b.wav"),
        ],
      };

      await expect(attachSampleAudio(response)).rejects.toThrow(TypeError);
      expect(readdirSync(decodedFolder)).toStrictEqual([]);
    });
  });

  it("leaves a response without files alone", async () => {
    expect(await attachSampleAudio({ content: [text] })).toStrictEqual({
      content: [text],
    });
  });
});
