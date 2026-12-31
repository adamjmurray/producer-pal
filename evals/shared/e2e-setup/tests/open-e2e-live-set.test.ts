// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { killLiveProcess } from "#evals/scenarios/helpers/open-live-set/live-app/kill-live.ts";
import { livePid } from "#evals/scenarios/helpers/open-live-set/live-app/live-pid.ts";
import { readLiveSetLoads } from "#evals/scenarios/helpers/open-live-set/live-app/live-set-loads.ts";
import { openLiveSet } from "#evals/scenarios/open-live-set.ts";
import { forgetRemoteScriptPort } from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import { openE2eLiveSet } from "../open-e2e-live-set.ts";
import {
  remoteScriptAnswers,
  waitForRemoteScript,
} from "../remote-script-answers.ts";

vi.mock(
  import("#evals/scenarios/helpers/open-live-set/live-app/kill-live.ts"),
  () => ({
    killLiveProcess: vi.fn(),
  }),
);
vi.mock(
  import("#evals/scenarios/helpers/open-live-set/live-app/live-pid.ts"),
  () => ({
    livePid: vi.fn(),
  }),
);
vi.mock(
  import("#evals/scenarios/helpers/open-live-set/live-app/live-set-loads.ts"),
  () => ({ readLiveSetLoads: vi.fn() }),
);
vi.mock(import("#evals/scenarios/open-live-set.ts"), () => ({
  openLiveSet: vi.fn(),
}));
vi.mock(
  import("#src/mcp-server/rpc/remote-script/remote-script-client.ts"),
  () => ({ forgetRemoteScriptPort: vi.fn() }),
);
vi.mock(import("#evals/shared/sleep.ts"), () => ({ sleep: vi.fn() }));
vi.mock(import("../remote-script-answers.ts"), () => ({
  remoteScriptAnswers: vi.fn(),
  waitForRemoteScript: vi.fn(),
}));

const PID = 4242;
const SET = "/sets/a.als";

describe("openE2eLiveSet", () => {
  let warn = vi.spyOn(console, "warn");

  beforeEach(() => {
    vi.stubEnv("E2E_MAX_SET_LOADS", undefined);
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(livePid).mockResolvedValue(PID);
    vi.mocked(remoteScriptAnswers).mockResolvedValue(true);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  /** @param loads - How many Sets the counted Live has loaded */
  function liveHasLoaded(loads: number): void {
    vi.mocked(readLiveSetLoads).mockReturnValue({ pid: PID, loads });
  }

  it("just opens the Set below the limit", async () => {
    liveHasLoaded(999);
    await openE2eLiveSet(SET);

    expect(openLiveSet).toHaveBeenCalledExactlyOnceWith(SET);
    expect(killLiveProcess).not.toHaveBeenCalled();
    expect(waitForRemoteScript).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("just opens the Set when nothing was counted", async () => {
    vi.mocked(readLiveSetLoads).mockReturnValue(null);
    await openE2eLiveSet(SET);

    expect(openLiveSet).toHaveBeenCalledExactlyOnceWith(SET);
    expect(killLiveProcess).not.toHaveBeenCalled();
  });

  it.each([null, PID + 1])(
    "doesn't kill anything when the counted Live is gone (now %s)",
    async (pid) => {
      liveHasLoaded(1000);
      vi.mocked(livePid).mockResolvedValue(pid);
      await openE2eLiveSet(SET);

      expect(openLiveSet).toHaveBeenCalledExactlyOnceWith(SET);
      expect(killLiveProcess).not.toHaveBeenCalled();
    },
  );

  it("kills Live, opens the Set, then waits for the remote script", async () => {
    liveHasLoaded(1000);
    await openE2eLiveSet(SET);

    expect(killLiveProcess).toHaveBeenCalledExactlyOnceWith(PID);
    expect(openLiveSet).toHaveBeenCalledExactlyOnceWith(SET);
    expect(killLiveProcess).toHaveBeenCalledBefore(vi.mocked(openLiveSet));
    // The new Live may serve it on another port
    expect(forgetRemoteScriptPort).toHaveBeenCalledBefore(
      vi.mocked(waitForRemoteScript),
    );
    expect(waitForRemoteScript).toHaveBeenCalledAfter(vi.mocked(openLiveSet));
    expect(warn.mock.calls).toStrictEqual([
      [
        "Restarting Live: it has loaded 1000 Sets (limit 1000), and each one leaks memory.",
      ],
    ]);
  });

  it("doesn't wait for a remote script that wasn't answering before", async () => {
    liveHasLoaded(1000);
    vi.mocked(remoteScriptAnswers).mockResolvedValue(false);
    await openE2eLiveSet(SET);

    expect(killLiveProcess).toHaveBeenCalled();
    expect(waitForRemoteScript).not.toHaveBeenCalled();
  });

  it("doesn't open the Set when Live won't die", async () => {
    liveHasLoaded(1000);
    vi.mocked(killLiveProcess).mockRejectedValueOnce(new Error("still up"));

    await expect(openE2eLiveSet(SET)).rejects.toThrow("still up");
    expect(openLiveSet).not.toHaveBeenCalled();
  });

  it("takes the limit from E2E_MAX_SET_LOADS", async () => {
    vi.stubEnv("E2E_MAX_SET_LOADS", "3");

    liveHasLoaded(2);
    await openE2eLiveSet(SET);
    expect(killLiveProcess).not.toHaveBeenCalled();

    liveHasLoaded(3);
    await openE2eLiveSet(SET);
    expect(killLiveProcess).toHaveBeenCalledOnce();
  });

  it.each(["", "0", "-5", "1.5", "1e3", "off"])(
    "refuses E2E_MAX_SET_LOADS=%j",
    async (value) => {
      vi.stubEnv("E2E_MAX_SET_LOADS", value);

      await expect(openE2eLiveSet(SET)).rejects.toThrow(
        `E2E_MAX_SET_LOADS must be a whole number above 0, not "${value}".`,
      );
      expect(openLiveSet).not.toHaveBeenCalled();
    },
  );
});
