// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { exec, type execFile } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countLiveSetLoad } from "./live-app/live-set-loads.ts";
import {
  startDialogWatcher,
  type DialogWatcher,
} from "./open-live-set-dialogs.ts";
import { launchLiveWindows } from "./windows/live-windows-ui.ts";
import { openLiveSet } from "../../open-live-set.ts";

vi.mock(import("node:child_process"), () => ({
  exec: vi.fn() as unknown as typeof exec,
  execFile: vi.fn() as unknown as typeof execFile,
}));
vi.mock(import("./live-app/live-set-loads.ts"), () => ({
  countLiveSetLoad: vi.fn(),
}));
vi.mock(import("./open-live-set-dialogs.ts"), async (importOriginal) => ({
  ...(await importOriginal()),
  runOsascript: vi.fn(async () => ({ output: null, error: null })),
  startDialogWatcher: vi.fn(),
}));
vi.mock(import("./windows/live-windows-ui.ts"), () => ({
  launchLiveWindows: vi.fn(),
  windowsDialogText: vi.fn(),
  windowsDismissDialog: vi.fn(),
  windowsWindowTitles: vi.fn(),
}));

/** Any file that exists: nothing opens it. */
const SET = import.meta.filename;

/**
 * Fake the command that asks Live to open the Set.
 * @param error - Why it fails, or null when it works
 */
function openCommandReturns(error: Error | null): void {
  vi.mocked(exec).mockImplementation(((
    _command: string,
    _options: unknown,
    callback: (error: Error | null) => void,
  ) => {
    callback(error);
  }) as unknown as typeof exec);
  vi.mocked(launchLiveWindows).mockImplementation(async () => {
    if (error) {
      throw new Error(`Failed to open project: ${error.message}`);
    }
  });
}

describe("openLiveSet", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("no server")));
    vi.mocked(startDialogWatcher).mockReturnValue({
      assertNotStuck: () => {
        throw new Error("Live is stuck");
      },
      stop: vi.fn(),
    } as unknown as DialogWatcher);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("counts a load that then fails: it may have leaked too", async () => {
    openCommandReturns(null);

    await expect(openLiveSet(SET)).rejects.toThrow("Live is stuck");
    expect(countLiveSetLoad).toHaveBeenCalledOnce();
  });

  it("doesn't count a Set Live was never asked to open", async () => {
    openCommandReturns(new Error("no such app"));

    await expect(openLiveSet(SET)).rejects.toThrow("no such app");
    expect(countLiveSetLoad).not.toHaveBeenCalled();
  });
});
