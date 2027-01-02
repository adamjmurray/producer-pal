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
import { basename, dirname, join } from "node:path";
import Max from "max-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FLAC_CAUTION,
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
import { flacHeader } from "./flac/flac-test-helpers.ts";
import { registerSampleAudioRoute } from "./sample-audio-route.ts";

vi.mock(import("node:fs/promises"), async (original) => {
  const fs = await original();

  return { ...fs, open: vi.fn(fs.open) };
});

const realOpen = vi.mocked(open).getMockImplementation() as typeof open;

/**
 * Change how one file opens, and leave the others alone.
 * @param file - Its path
 * @param openIt - Stands in for opening it
 */
function replaceOpen(file: string, openIt: () => Promise<FileHandle>): void {
  vi.mocked(open).mockImplementation((...args) =>
    args[0] === file ? openIt() : realOpen(...args),
  );
}

/**
 * Change how one file is read, and watch it close.
 * @param file - Its path
 * @param read - Stands in for the handle's own read
 */
function replaceRead(file: string, read: () => Promise<never>): void {
  replaceOpen(file, async () => {
    const handle = await realOpen(file);

    vi.spyOn(handle, "read").mockImplementation(read);
    vi.spyOn(handle, "close");

    return handle;
  });
}

/** Fails the way a file another handle has locked does on Windows. */
const failLocked = (): Promise<never> =>
  Promise.reject(Object.assign(new Error("locked"), { code: "EBUSY" }));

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
    vi.mocked(open).mockImplementation(realOpen);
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
    expect(result.decodes[0]?.kind).toBe("encrypted-aiff");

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

  describe("with a FLAC", () => {
    /**
     * @param name - File name
     * @param header - What its header says about its samples
     * @param megabytes - Its size on disk
     * @returns Its path
     */
    function flacFile(
      name: string,
      header: Parameters<typeof flacHeader>[0],
      megabytes = 0.001,
    ): string {
      const file = audioFile(name, megabytes);

      writeFileSync(file, flacHeader(header), { flag: "r+" });

      return file;
    }

    it("plans how to decode it, with no caution", async () => {
      const result = await check([
        flacFile("mono.flac", { channels: 1, bits: 16 }),
        flacFile("8.FLAC", { bits: 8 }),
        flacFile("24.flac", { channels: 2, bits: 24 }),
        flacFile("32.flac", { channels: 2, bits: 32 }),
      ]);
      const plan = (sampleType: string): unknown => ({
        kind: "flac",
        sampleType,
        tempFile: expect.stringMatching(/\.wav$/),
      });

      expect(result).toStrictEqual({
        problems: [null, null, null, null],
        cautions: [null, null, null, null],
        decodes: [plan("int16"), plan("int16"), plan("int24"), plan("int24")],
      });
      expect(
        result.decodes.map((decode) => dirname(decode!.tempFile)),
      ).toStrictEqual(Array.from({ length: 4 }, () => decodedFolder));
    });

    it("sends one it can't plan for as stored, with a caution", async () => {
      const files = [
        flacFile("tagged.flac", { magic: "ID3\u0004" }),
        flacFile("unknown-length.flac", { frames: 0 }),
        flacFile("surround.flac", { channels: 3 }),
      ];

      expect(await check(files)).toStrictEqual({
        problems: files.map(() => null),
        cautions: files.map(() => FLAC_CAUTION),
        decodes: files.map(() => null),
      });
    });

    it("sends it as stored, with a caution, when there's no time to read the header", async () => {
      const timeout = vi
        .spyOn(AbortSignal, "timeout")
        .mockReturnValue(AbortSignal.abort());

      expect(await check([flacFile("a.flac", {})])).toStrictEqual({
        problems: [null],
        cautions: [FLAC_CAUTION],
        decodes: [null],
      });
      timeout.mockRestore();
    });

    it("counts it at the size of its WAV, not its own", async () => {
      // 2 channels of 24 bits: 6 bytes a frame, after the header's 104.
      const wavMegabytes = (1_000_000 * 6 + 104) / 1_000_000;
      const stereo = flacFile(
        "a.flac",
        { channels: 2, frames: 1_000_000, bits: 24 },
        3,
      );

      expect(
        await problems([stereo, audioFile("fits.wav", 10 - wavMegabytes)]),
      ).toStrictEqual([null, null]);
      expect(
        await problems([
          stereo,
          audioFile("over.wav", 10.000001 - wavMegabytes),
        ]),
      ).toStrictEqual([null, expect.stringContaining("would pass the 10 MB")]);
    });

    it("sends a small one as stored when its WAV is over the limit", async () => {
      const file = flacFile("a.flac", { channels: 2, frames: 3_000_000 }, 2);

      expect(await check([file])).toStrictEqual({
        problems: [null],
        cautions: [FLAC_CAUTION],
        decodes: [null],
      });
    });

    it("counts one bigger than its WAV at its own size, which a failed decode sends", async () => {
      // A WAV of about 2 KB from a 6 MB file, as with a big embedded picture.
      const file = flacFile("art.flac", {}, 6);

      expect(await problems([file, audioFile("b.wav", 4)])).toStrictEqual([
        null,
        null,
      ]);
      expect(await problems([file, audioFile("c.wav", 4.1)])).toStrictEqual([
        null,
        expect.stringContaining("would pass the 10 MB"),
      ]);
    });

    it("refuses one over the limit at its own size", async () => {
      expect(await problems([flacFile("a.flac", {}, 10.1)])).toStrictEqual([
        "the file is 10.1 MB, over the 10 MB limit per call",
      ]);
    });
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

  describe("with files that stall", () => {
    let limit: AbortController;
    let timeout: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      limit = new AbortController();
      timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);
    });

    afterEach(() => {
      timeout.mockRestore();
    });

    it.each(["stalled.wav", "stalled.aif"])(
      "still checks the others while one does: %s",
      async (name) => {
        const stalled = audioFile(name);
        const locked = audioFile("locked.wav");

        vi.mocked(open).mockImplementation((...args) => {
          if (args[0] === stalled) {
            return new Promise(() => {});
          }

          return args[0] === locked ? failLocked() : realOpen(...args);
        });

        const checking = check([
          stalled,
          locked,
          encryptedAiff("a.aif", { bits: 16 }),
        ]);

        // The encrypted AIFF is done by the time the last file is opened.
        await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(3));
        limit.abort();

        const { problems: refused, decodes } = await checking;

        expect(refused).toStrictEqual([null, null, null]);
        expect(decodes.map((decode) => decode?.kind)).toStrictEqual([
          undefined,
          "in-use",
          "encrypted-aiff",
        ]);
        expect(timeout).toHaveBeenCalledExactlyOnceWith(
          SAMPLE_AUDIO_HEADER_TIMEOUT_MS,
        );
      },
    );

    // Each one holds one of the 4 threads Node does all its file work on.
    it("opens two at most, and no more once time is up", async () => {
      vi.mocked(open).mockImplementation(() => new Promise(() => {}));

      const checking = problems(
        ["a.wav", "b.aif", "c.aif", "d.mp3"].map((name) => audioFile(name)),
      );

      await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(2));
      limit.abort();

      expect(await checking).toStrictEqual([null, null, null, null]);
      expect(
        vi
          .mocked(open)
          .mock.calls.map(([file]) => basename(file as string))
          .toSorted(),
      ).toStrictEqual(["b.aif", "c.aif"]);
    });

    it("closes an abandoned file once its read settles", async () => {
      let settle = (): void => {};
      const stalled = new Promise<never>((_resolve, reject) => {
        settle = () => reject(new Error("EIO"));
      });
      const read = vi.fn(() => stalled);
      const file = audioFile("stalled.aif");

      replaceRead(file, read);

      const checking = problems([file]);

      await vi.waitFor(() => expect(read).toHaveBeenCalled());
      limit.abort();
      expect(await checking).toStrictEqual([null]);

      const [handle] = (await openedFiles()) as [FileHandle];

      expect(handle.close).not.toHaveBeenCalled();
      settle();
      await vi.waitFor(() => expect(handle.close).toHaveBeenCalledTimes(1));
    });
  });

  it("counts a locked file at its size on disk", async () => {
    const locked = audioFile("take.wav", 6);

    replaceOpen(locked, failLocked);

    expect(await problems([locked, audioFile("b.wav", 4.1)])).toStrictEqual([
      null,
      expect.stringContaining("would pass the 10 MB"),
    ]);
  });

  it.each(["take.wav", "take.aif", "take.flac"])(
    "has Live decode a file it has locked, and takes the others: %s",
    async (name) => {
      const locked = audioFile(name);

      replaceOpen(locked, failLocked);

      const result = await check([locked, audioFile("free.mp3")]);

      expect(result).toStrictEqual({
        problems: [null, null],
        cautions: [null, null],
        decodes: [
          {
            kind: "in-use",
            sampleType: "int24",
            tempFile: expect.stringContaining("in-use-"),
          },
          null,
        ],
      });
    },
  );

  it("opens only files that could fit in a call", async () => {
    await problems([
      audioFile("a.wav"),
      audioFile("big.wav", 10.1),
      audioFile("b.mp3"),
      audioFile("big.aif", 13.4),
      audioFile("c.aifc"),
      audioFile("big.flac", 10.1),
      audioFile("d.flac"),
    ]);

    // In no set order: two are opened at a time.
    expect(
      vi
        .mocked(open)
        .mock.calls.map(([file]) => basename(file as string))
        .toSorted(),
    ).toStrictEqual(["a.wav", "b.mp3", "c.aifc", "d.flac"]);
  });

  it("closes a file whose read fails, and checks the next", async () => {
    const bad = audioFile("bad.aif");

    replaceRead(bad, () => Promise.reject(new Error("EIO")));

    expect(await problems([bad, audioFile("ok.aif")])).toStrictEqual([
      "can't read the file",
      null,
    ]);

    const handles = await openedFiles();

    expect(handles.map(({ fd }) => fd)).toStrictEqual([-1, -1]);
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
