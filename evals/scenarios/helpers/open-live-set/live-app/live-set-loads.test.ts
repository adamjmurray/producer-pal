// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync, writeFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePid } from "./live-pid.ts";
import { countLiveSetLoad, readLiveSetLoads } from "./live-set-loads.ts";

vi.mock(import("node:fs"), async (importOriginal) => ({
  ...(await importOriginal()),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

vi.mock(import("./live-pid.ts"), () => ({ livePid: vi.fn() }));

const PID = 4242;

describe("live-set-loads", () => {
  /** What the fake count file holds, or null when there is none. */
  let file: string | null = null;

  beforeEach(() => {
    file = null;
    vi.mocked(livePid).mockResolvedValue(PID);
    vi.mocked(readFileSync).mockImplementation(() => {
      if (file == null) {
        throw new Error("ENOENT");
      }

      return file;
    });
    vi.mocked(writeFileSync).mockImplementation((_path, content) => {
      file = content as string;
    });
  });

  it("adds up the loads of one Live", async () => {
    expect(readLiveSetLoads()).toBeNull();

    await countLiveSetLoad();
    await countLiveSetLoad();

    expect(readLiveSetLoads()).toStrictEqual({ pid: PID, loads: 2 });
  });

  it("starts over when Live's pid changes", async () => {
    file = JSON.stringify({ pid: PID - 1, loads: 900 });

    await countLiveSetLoad();

    expect(readLiveSetLoads()).toStrictEqual({ pid: PID, loads: 1 });
  });

  it.each(["", "{", "null", "7", "{}", `{"pid":${PID},"loads":"many"}`])(
    "counts from 0 when the file holds %j",
    async (corrupt) => {
      file = corrupt;
      expect(readLiveSetLoads()).toBeNull();

      await countLiveSetLoad();

      expect(readLiveSetLoads()).toStrictEqual({ pid: PID, loads: 1 });
    },
  );

  it("warns once, and doesn't throw, when it can't count", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    vi.mocked(writeFileSync).mockImplementation(() => {
      throw new Error("disk full");
    });
    await countLiveSetLoad();

    vi.mocked(livePid).mockResolvedValue(null);
    await countLiveSetLoad();

    expect(warn.mock.calls).toStrictEqual([
      ["Could not count this Live Set load: disk full"],
    ]);
  });
});
