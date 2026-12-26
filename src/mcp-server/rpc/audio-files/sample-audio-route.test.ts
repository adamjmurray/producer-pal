// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { type FileHandle, open } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Max from "max-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SAMPLE_AUDIO_HEADER_TIMEOUT_MS,
  SAMPLE_AUDIO_ROUTE,
  type SampleAudioCheckResult,
} from "#src/shared/max/contracts/sample-audio-contract.ts";
import { dispatchNodeRoute } from "../../tests/config-dir-test-helpers.ts";
import { clearNodeRoutes } from "../node-request-protocol.ts";
import { abletonAiff, aiff, comm, ssnd } from "./aiff/aiff-test-helpers.ts";
import { registerSampleAudioRoute } from "./sample-audio-route.ts";

vi.mock(import("node:fs/promises"), async (original) => {
  const fs = await original();

  return { ...fs, open: vi.fn(fs.open) };
});

/**
 * Change how the next file opened is read, and watch it close.
 * @param read - Stands in for the handle's own read
 */
function replaceNextRead(read: () => Promise<never>): void {
  const realOpen = vi.mocked(open).getMockImplementation() as typeof open;

  vi.mocked(open).mockImplementationOnce(async (...args) => {
    const handle = await realOpen(...args);

    vi.spyOn(handle, "read").mockImplementation(read);
    vi.spyOn(handle, "close");

    return handle;
  });
}

/**
 * @returns Every file opened so far
 */
async function openedFiles(): Promise<FileHandle[]> {
  return await Promise.all(
    vi
      .mocked(open)
      .mock.results.map(({ value }) => value as Promise<FileHandle>),
  );
}

describe("sampleAudio.check route", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ppal-sample-audio-"));
    clearNodeRoutes();
    registerSampleAudioRoute();
    vi.mocked(Max.outlet).mockClear();
    vi.mocked(open).mockClear();
  });

  afterEach(() => {
    rmSync(dir, { recursive: true });
  });

  function audioFile(name: string, megabytes = 0.001): string {
    const file = join(dir, name);

    writeFileSync(file, "");
    truncateSync(file, Math.round(megabytes * 1_000_000));

    return file;
  }

  async function check(files: string[]): Promise<SampleAudioCheckResult> {
    const response = (await dispatchNodeRoute(SAMPLE_AUDIO_ROUTE, {
      files,
    })) as unknown as { result: SampleAudioCheckResult };

    return response.result;
  }

  async function problems(files: string[]): Promise<unknown> {
    const result = await check(files);

    return result.problems;
  }

  function aiffFile(name: string, compression: string): string {
    const file = join(dir, name);

    writeFileSync(
      file,
      aiff("AIFC", comm({ compression }), ssnd([1, 2, 3, 4])),
    );

    return file;
  }

  it("takes any type a Live clip holds, whatever the extension's case", async () => {
    expect(
      await problems([
        audioFile("a.wav"),
        audioFile("b.AIF"),
        audioFile("c.mp3"),
        audioFile("d.flac"),
      ]),
    ).toStrictEqual([null, null, null, null]);
  });

  it("says why a file can't be read, and still takes the others", async () => {
    mkdirSync(join(dir, "folder.wav"));

    expect(
      await problems([
        join(dir, "gone.wav"),
        audioFile("odd.xyz"),
        join(dir, "folder.wav"),
        audioFile("ok.wav"),
      ]),
    ).toStrictEqual([
      "file not found",
      'unsupported file type ".xyz"',
      "can't read the file",
      null,
    ]);
  });

  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
    "says so when it has no permission to read the file",
    async () => {
      const file = audioFile("locked.wav");

      chmodSync(file, 0);

      expect(await problems([file])).toStrictEqual(["can't read the file"]);
    },
  );

  it("counts the limit over the whole call, and lets a later small file in", async () => {
    expect(
      await problems([
        audioFile("a.wav", 6),
        audioFile("b.wav", 4.1),
        audioFile("c.wav", 4),
        audioFile("d.wav", 10.01),
      ]),
    ).toStrictEqual([
      null,
      "its 4.1 MB would pass the 10 MB limit per call; read this clip in another call",
      null,
      "the file is 10.1 MB, over the 10 MB limit per call",
    ]);
  });

  it("refuses Ableton's own encoding, outside the limit, and takes the rest", async () => {
    const able = audioFile("able.aif", 9);

    writeFileSync(able, abletonAiff(), { flag: "r+" });

    expect(
      await problems([able, audioFile("a.wav", 9), audioFile("b.wav", 1)]),
    ).toStrictEqual([
      "Ableton's compressed AIFF, which models can't read",
      null,
      null,
    ]);
  });

  it("takes an AIFF whose header is cut off", async () => {
    const file = join(dir, "cut.aif");

    writeFileSync(file, aiff("AIFC").subarray(0, 10));

    expect(await problems([file])).toStrictEqual([null]);
  });

  it("doesn't let a stalled AIFF cost the other files theirs", async () => {
    const limit = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(limit.signal);
    let settle = (): void => {};
    const stalled = new Promise<never>((_resolve, reject) => {
      settle = () => reject(new Error("EIO"));
    });
    const read = vi.fn(() => stalled);

    replaceNextRead(read);

    const checking = problems([
      audioFile("a.wav"),
      audioFile("stalled.aif"),
      audioFile("later.aif"),
      audioFile("b.wav"),
    ]);

    await vi.waitFor(() => expect(read).toHaveBeenCalled());
    limit.abort();

    expect(await checking).toStrictEqual([null, null, null, null]);
    expect(timeout).toHaveBeenCalledExactlyOnceWith(
      SAMPLE_AUDIO_HEADER_TIMEOUT_MS,
    );
    // No time was left to open the later AIFF.
    expect(open).toHaveBeenCalledTimes(1);

    // The abandoned read still closes its file when it settles.
    const [handle] = (await openedFiles()) as [FileHandle];

    expect(handle.close).not.toHaveBeenCalled();
    settle();
    await vi.waitFor(() => expect(handle.close).toHaveBeenCalledTimes(1));
    timeout.mockRestore();
  });

  it("opens only AIFFs that could fit in a call", async () => {
    await problems([
      audioFile("a.wav"),
      audioFile("b.mp3"),
      audioFile("big.aif", 10.01),
      audioFile("c.aifc"),
    ]);

    expect(vi.mocked(open).mock.calls).toStrictEqual([[join(dir, "c.aifc")]]);
  });

  it("closes a file whose read fails, and checks the next", async () => {
    replaceNextRead(() => Promise.reject(new Error("EIO")));

    expect(
      await problems([audioFile("bad.aif"), audioFile("ok.aif")]),
    ).toStrictEqual(["can't read the file", null]);

    const [handle] = (await openedFiles()) as [FileHandle];

    expect(handle.close).toHaveBeenCalledTimes(1);
  });

  it("closes every file it opens", async () => {
    const able = audioFile("able.aif");

    writeFileSync(able, abletonAiff());
    await problems([able, audioFile("plain.aiff")]);

    const handles = await openedFiles();

    // A closed handle's descriptor is -1.
    expect(handles.map(({ fd }) => fd)).toStrictEqual([-1, -1]);
  });

  it("sends formats a model may not read, each with a caution", async () => {
    const files = [
      audioFile("a.wav"),
      audioFile("b.FLAC"),
      aiffFile("c.aif", "ima4"),
      aiffFile("d.aif", "sowt"),
      audioFile("e.aac"),
      audioFile("f.m4a"),
      audioFile("g.mp4"),
      aiffFile("h.aif", "able"),
    ];

    expect(await check(files)).toStrictEqual({
      problems: [
        ...files.slice(1).map(() => null),
        "Ableton's compressed AIFF, which models can't read",
      ],
      cautions: [
        null,
        "FLAC, which your model may not be able to read",
        "compressed AIFF, which your model may not be able to read",
        null,
        "raw AAC, which your model may not be able to read",
        null,
        null,
        null,
      ],
    });
  });

  it("counts a file with a caution, and gives none to one left out", async () => {
    expect(
      await check([
        audioFile("a.flac", 6),
        audioFile("b.flac", 5),
        audioFile("c.wav", 4),
      ]),
    ).toStrictEqual({
      problems: [
        null,
        "its 5 MB would pass the 10 MB limit per call; read this clip in another call",
        null,
      ],
      cautions: ["FLAC, which your model may not be able to read", null, null],
    });
  });

  it("gives no caution when there's no time to read the header", async () => {
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort());

    expect(await check([aiffFile("a.aif", "ima4")])).toStrictEqual({
      problems: [null],
      cautions: [null],
    });
    timeout.mockRestore();
  });
});
