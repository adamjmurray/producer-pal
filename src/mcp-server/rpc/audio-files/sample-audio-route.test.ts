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
import { tmpdir } from "node:os";
import { join } from "node:path";
import Max from "max-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_AUDIO_ROUTE } from "#src/shared/max/contracts/sample-audio-contract.ts";
import { dispatchNodeRoute } from "../../tests/config-dir-test-helpers.ts";
import { clearNodeRoutes } from "../node-request-protocol.ts";
import { registerSampleAudioRoute } from "./sample-audio-route.ts";

describe("sampleAudio.check route", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ppal-sample-audio-"));
    clearNodeRoutes();
    registerSampleAudioRoute();
    vi.mocked(Max.outlet).mockClear();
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

  async function problems(files: string[]): Promise<unknown> {
    const response = (await dispatchNodeRoute(SAMPLE_AUDIO_ROUTE, {
      files,
    })) as unknown as { result: { problems: unknown } };

    return response.result.problems;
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
});
