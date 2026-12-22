// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { isLiveRunning } from "./live-process.ts";

describe("isLiveRunning", () => {
  it("is true when pgrep finds Live on macOS", async () => {
    const run = vi.fn(async () => ({ stdout: "123\n" }));

    expect(await isLiveRunning("darwin", run)).toBe(true);
    expect(run).toHaveBeenCalledWith("pgrep", ["-x", "Live"], {
      timeout: expect.any(Number),
    });
  });

  it("throws when pgrep times out", async () => {
    const run = async (): Promise<{ stdout: string }> => {
      throw Object.assign(new Error("timed out"), {
        killed: true,
        code: null,
      });
    };

    await expect(isLiveRunning("darwin", run)).rejects.toThrow("timed out");
  });

  it("gives tasklist a timeout, and throws when it times out", async () => {
    const run = vi.fn(async (): Promise<{ stdout: string }> => {
      throw new Error("timed out");
    });

    await expect(isLiveRunning("win32", run)).rejects.toThrow("timed out");
    expect(run).toHaveBeenCalledWith("tasklist", expect.any(Array), {
      timeout: expect.any(Number),
    });
  });

  it("is false when pgrep finds nothing on macOS", async () => {
    const run = async (): Promise<{ stdout: string }> => {
      throw Object.assign(new Error("exit 1"), { code: 1 });
    };

    expect(await isLiveRunning("darwin", run)).toBe(false);
  });

  it("throws when pgrep itself fails", async () => {
    const run = async (): Promise<{ stdout: string }> => {
      throw Object.assign(new Error("spawn pgrep ENOENT"), { code: "ENOENT" });
    };

    await expect(isLiveRunning("darwin", run)).rejects.toThrow("ENOENT");
  });

  it("is true when tasklist lists a Live process on Windows", async () => {
    const run = async (): Promise<{ stdout: string }> => ({
      stdout:
        '"Ableton Live 12 Suite.exe","1234","Console","1","900,000 K"\r\n',
    });

    expect(await isLiveRunning("win32", run)).toBe(true);
  });

  it("is false when tasklist lists nothing on Windows", async () => {
    const run = async (): Promise<{ stdout: string }> => ({
      stdout: "INFO: No tasks are running which match the specified criteria.",
    });

    expect(await isLiveRunning("win32", run)).toBe(false);
  });

  it("is false on other platforms without looking", async () => {
    const run = vi.fn(async () => ({ stdout: "" }));

    expect(await isLiveRunning("linux", run)).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
});
