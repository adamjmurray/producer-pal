// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  truncateSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { type FileHandle, open } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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
import {
  stubTempFolder,
  writeDecodedWav,
} from "./decoded-wavs/decoded-wav-test-helpers.ts";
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
  let decodedFolder: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ppal-sample-audio-"));
    decodedFolder = stubTempFolder(dir);
    clearNodeRoutes();
    registerSampleAudioRoute();
    vi.mocked(open).mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true });
  });

  function audioFile(name: string, megabytes = 0.001): string {
    const file = join(dir, name);

    writeFileSync(file, "");
    truncateSync(file, Math.round(megabytes * 1_000_000));

    return file;
  }

  async function check(files: string[]): Promise<SampleAudioCheckResult> {
    // The response read back is the first one sent.
    vi.mocked(Max.outlet).mockClear();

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

  /**
   * @param name - File name
   * @param format - What its header says about its samples
   * @param megabytes - Its size on disk
   * @returns The path of a file in Ableton's own encoding
   */
  function encryptedAiff(
    name: string,
    format: Parameters<typeof abletonAiff>[0],
    megabytes = 0.001,
  ): string {
    const file = audioFile(name, megabytes);

    writeFileSync(file, abletonAiff(format), { flag: "r+" });

    return file;
  }

  it("plans how to decode Ableton's own encoding", async () => {
    const result = await check([
      encryptedAiff("8.aif", { bits: 8 }),
      audioFile("a.wav"),
      encryptedAiff("16.aif", { bits: 16 }),
      encryptedAiff("24.aif", { bits: 24 }),
      encryptedAiff("32.aif", { bits: 32 }),
    ]);

    expect(result.problems).toStrictEqual([null, null, null, null, null]);
    expect(result.cautions).toStrictEqual([null, null, null, null, null]);
    expect(
      result.decodes.map((decode) => decode?.sampleType ?? null),
    ).toStrictEqual(["int16", null, "int16", "int24", "int24"]);

    const tempFiles = result.decodes.flatMap((decode) =>
      decode == null ? [] : [decode.tempFile],
    );

    expect(new Set(tempFiles).size).toBe(4);
    expect(new Set(tempFiles.map(dirname))).toStrictEqual(
      new Set([decodedFolder]),
    );
    expect(tempFiles.every((file) => file.endsWith(".wav"))).toBe(true);
    expect(existsSync(decodedFolder)).toBe(true);
  });

  it("counts one at the size of its WAV, not its own", async () => {
    // 2 channels of 24 bits: 6 bytes a frame, after the header's 104.
    const frames = 1_000_000;
    const wavMegabytes = (frames * 6 + 104) / 1_000_000;
    const stereo = encryptedAiff("a.aif", { channels: 2, frames, bits: 24 });

    expect(
      await problems([stereo, audioFile("fits.wav", 10 - wavMegabytes)]),
    ).toStrictEqual([null, null]);
    expect(
      await problems([stereo, audioFile("over.wav", 10.000001 - wavMegabytes)]),
    ).toStrictEqual([null, expect.stringContaining("would pass the 10 MB")]);
  });

  it("gives no plan for one whose WAV is over the limit", async () => {
    const result = await check([
      encryptedAiff("big.aif", { frames: 6_000_000, bits: 16 }),
      audioFile("a.wav", 5),
      encryptedAiff("late.aif", { frames: 3_000_000, bits: 16 }),
    ]);

    expect(result).toStrictEqual({
      problems: [
        "the file is 12.1 MB, over the 10 MB limit per call",
        null,
        "its 6.1 MB would pass the 10 MB limit per call; read this clip in another call",
      ],
      cautions: [null, null, null],
      decodes: [null, null, null],
    });
  });

  it("takes one over the limit whose WAV isn't", async () => {
    const file = encryptedAiff("a.aif", { frames: 3_250_000, bits: 32 }, 13);

    expect(await problems([file])).toStrictEqual([null]);
  });

  /** @returns Paths of a leftover old enough to sweep, and a recent file */
  function decodedWavs(): { old: string; recent: string } {
    const old = writeDecodedWav(decodedFolder, "old.wav");

    utimesSync(old, 0, 0);

    return { old, recent: writeDecodedWav(decodedFolder, "recent.wav") };
  }

  it("sweeps old leftovers at startup, but not what another Live may be using", async () => {
    const { old, recent } = decodedWavs();

    clearNodeRoutes();
    registerSampleAudioRoute();

    await vi.waitFor(() => expect(existsSync(old)).toBe(false));
    expect(existsSync(recent)).toBe(true);
  });

  it("sweeps old leftovers on each check", async () => {
    const { old, recent } = decodedWavs();

    await check([audioFile("a.wav")]);

    expect(existsSync(old)).toBe(false);
    expect(existsSync(recent)).toBe(true);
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
      audioFile("big.aif", 13.4),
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
    ];

    expect(await check(files)).toStrictEqual({
      problems: files.map(() => null),
      cautions: [
        null,
        "FLAC, which your model may not be able to read",
        "compressed AIFF, which your model may not be able to read",
        null,
        "raw AAC, which your model may not be able to read",
        null,
        null,
      ],
      decodes: files.map(() => null),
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
      decodes: [null, null, null],
    });
  });

  it("gives no caution when there's no time to read the header", async () => {
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort());

    expect(await check([aiffFile("a.aif", "ima4")])).toStrictEqual({
      problems: [null],
      cautions: [null],
      decodes: [null],
    });
    timeout.mockRestore();
  });
});
