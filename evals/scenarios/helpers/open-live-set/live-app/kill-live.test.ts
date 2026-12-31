// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { execFile } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ABLETON_APP } from "../ableton-app.ts";
import { killLive, killLiveProcess } from "./kill-live.ts";
import { liveImageName } from "../windows/live-windows-ui.ts";

vi.mock(import("node:child_process"), () => ({
  execFile: vi.fn() as unknown as typeof execFile,
  execFileSync: vi.fn(),
  spawn: vi.fn(),
}));

const PID = 4242;

/**
 * Fake every command killLive runs.
 * @param failing - Commands that fail, as `pgrep` does when Live is gone
 */
function commandsFail(...failing: string[]): void {
  vi.mocked(execFile).mockImplementation(((
    command: string,
    _args: string[],
    callback: (error: Error | null, stdout: string) => void,
  ) => {
    callback(failing.includes(command) ? new Error("exit 1") : null, "");
  }) as unknown as typeof execFile);
}

/** @returns Each command that ran, as one string */
function commandsRun(): string[] {
  return vi
    .mocked(execFile)
    .mock.calls.map(([command, args]) =>
      [command, ...(args as string[])].join(" "),
    );
}

/** @returns An error as process.kill throws it */
function killError(code: string): Error {
  return Object.assign(new Error(code), { code });
}

describe("kill-live", () => {
  // Always faked: a real one would signal whatever process has PID.
  let kill = vi.spyOn(process, "kill");

  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(execFile).mockReset();
    kill = vi.spyOn(process, "kill").mockReturnValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe("killLive", () => {
    it("only asks politely when Live goes quietly", async () => {
      vi.stubGlobal("process", { ...process, platform: "darwin" });
      commandsFail("pgrep");

      const killed = killLive();

      await vi.runAllTimersAsync();
      await killed;

      expect(commandsRun()).toStrictEqual(["killall Live", "pgrep -x Live"]);
    });

    it("forces a Live that is still up 15 seconds later", async () => {
      vi.stubGlobal("process", { ...process, platform: "darwin" });
      commandsFail();

      const killed = killLive();

      await vi.advanceTimersByTimeAsync(14_999);
      expect(commandsRun()).toStrictEqual(["killall Live"]);

      await vi.runAllTimersAsync();
      await killed;

      expect(commandsRun().at(-1)).toBe("killall -9 Live");
    });

    it("force-kills by image name on Windows", async () => {
      vi.stubGlobal("process", { ...process, platform: "win32" });
      commandsFail();

      await killLive();

      expect(commandsRun()).toStrictEqual([
        `taskkill /F /IM ${liveImageName(ABLETON_APP)}`,
      ]);
    });
  });

  describe("killLiveProcess", () => {
    /**
     * Make the fake process exit on a signal, a second later.
     * @param fatal - The signal that ends it
     */
    function diesOn(fatal: NodeJS.Signals): void {
      let diesAt = Number.POSITIVE_INFINITY;

      kill.mockImplementation((_pid, signal) => {
        if (Date.now() >= diesAt) {
          throw killError("ESRCH");
        }

        if (signal === fatal) {
          diesAt = Date.now() + 1000;
        }

        return true;
      });
    }

    it("waits until the process is gone", async () => {
      diesOn("SIGTERM");

      let done = false;
      const killed = killLiveProcess(PID).then(() => (done = true));

      await vi.advanceTimersByTimeAsync(900);
      expect(done).toBe(false);

      await vi.advanceTimersByTimeAsync(300);
      await killed;

      expect(kill).toHaveBeenCalledWith(PID, "SIGTERM");
      expect(kill).not.toHaveBeenCalledWith(PID, "SIGKILL");
      // Only ever by pid: a name would match other Lives
      expect(execFile).not.toHaveBeenCalled();
    });

    it("escalates to SIGKILL", async () => {
      diesOn("SIGKILL");

      const killed = killLiveProcess(PID);

      await vi.runAllTimersAsync();
      await killed;

      expect(kill).toHaveBeenCalledWith(PID, "SIGKILL");
    });

    it("returns at once when the process is already gone", async () => {
      kill.mockImplementation(() => {
        throw killError("ESRCH");
      });

      await killLiveProcess(PID);

      expect(kill).not.toHaveBeenCalledWith(PID, "SIGKILL");
    });

    it("fails within 20 seconds when the process won't die", async () => {
      kill.mockImplementation(() => {
        throw killError("EPERM");
      });

      await Promise.all([
        expect(killLiveProcess(PID)).rejects.toThrow(
          "Live (pid 4242) is still running after SIGKILL",
        ),
        vi.advanceTimersByTimeAsync(20_000),
      ]);
    });
  });
});
