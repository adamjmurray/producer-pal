// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  decodedKind,
  deleteDecodedWavs,
  deleteOldDecodedWavs,
  isDecodedWav,
  newDecodedWav,
} from "./decoded-wav-files.ts";
import { stubTempFolder, writeDecodedWav } from "./decoded-wav-test-helpers.ts";

describe("decoded WAV files", () => {
  let dir: string;
  let folder: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ppal-decoded-"));
    folder = stubTempFolder(dir);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true });
  });

  it("names a new WAV each time, in a folder that exists", async () => {
    const first = await newDecodedWav("encrypted-aiff");
    const second = await newDecodedWav("encrypted-aiff");

    expect(first).toMatch(/\.wav$/);
    expect(first).not.toBe(second);
    expect(dirname(first)).toBe(folder);
    expect(existsSync(folder)).toBe(true);
    expect(isDecodedWav(first)).toBe(true);
  });

  it("still names one when the folder can't be made", async () => {
    writeFileSync(folder, "in the way");

    expect(isDecodedWav(await newDecodedWav("encrypted-aiff"))).toBe(true);
  });

  it.each(["encrypted-aiff", "in-use", "flac"] as const)(
    "tells what a WAV was made from: %s",
    async (kind) => {
      expect(decodedKind(await newDecodedWav(kind))).toBe(kind);
    },
  );

  it("gives no kind for a user's file, or one it didn't name", () => {
    expect(decodedKind(join(dir, "flac-loop.wav"))).toBeNull();
    expect(decodedKind(join(folder, "loop.wav"))).toBeNull();
  });

  it("deletes only decoded files", async () => {
    const users = join(dir, "user.wav");
    const decoded = writeDecodedWav(folder, "a.wav");

    writeFileSync(users, "wav");
    await deleteDecodedWavs([users, decoded, join(folder, "gone.wav")]);

    expect(existsSync(users)).toBe(true);
    expect(existsSync(decoded)).toBe(false);
  });

  it("sweeps files over two minutes old", async () => {
    const now = Date.now() / 1000;

    utimesSync(writeDecodedWav(folder, "old.wav"), now - 121, now - 121);
    utimesSync(writeDecodedWav(folder, "recent.wav"), now - 100, now - 100);
    await deleteOldDecodedWavs();

    expect(readdirSync(folder)).toStrictEqual(["recent.wav"]);
  });

  it("carries on past a leftover it can't delete", async () => {
    const stuck = join(folder, "folder.wav");
    const old = writeDecodedWav(folder, "old.wav");

    mkdirSync(stuck);
    utimesSync(stuck, 0, 0);
    utimesSync(old, 0, 0);
    await deleteOldDecodedWavs();

    expect(readdirSync(folder)).toStrictEqual(["folder.wav"]);
  });

  it("has nothing to sweep before the folder exists", async () => {
    await expect(deleteOldDecodedWavs()).resolves.toBeUndefined();
  });
});
