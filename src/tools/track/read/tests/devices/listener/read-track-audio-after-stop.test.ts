// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A listener stores its last bar a moment after the transport stops, so an
// audio read sent straight after a stop has to wait for it.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callTool } from "#src/live-api-adapter/live-api-adapter.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { stopPlaybackIfNeeded } from "#src/tools/live-set/helpers/locator-updates.ts";
import { clearAutoStop } from "#src/tools/session/helpers/playback/auto-stop/auto-stop.ts";
import { playback } from "#src/tools/session/playback.ts";
import { setupTransport } from "#src/tools/session/tests/auto-stop/auto-stop-test-helpers.ts";
import { resetTransportStop } from "../../../helpers/audio/listener-settling.ts";
import { reading, setupListenerTracks, T0 } from "./listener-fixtures.ts";

// The slowest listener measured in Live.
const STORES_AFTER_MS = 100;

const OLD = "pk -20";
const NEW = "pk -5";

/** When the transport stopped, on the clock a wait moves. */
let stoppedAt = 0;

async function readAudio(include = ["audio"]): Promise<string> {
  const result = (await callTool(
    "ppal-read-track",
    { path: "t0", include },
    {} as ToolContext,
  )) as { audio?: string };

  return String(result.audio);
}

/** A track whose listener stores its bar a moment after the stop. */
function setupLateListener(): void {
  setupListenerTracks([
    {
      path: T0,
      id: "t0",
      listener: () =>
        reading([1, 4], {
          peak: Date.now() - stoppedAt >= STORES_AFTER_MS ? -5 : -20,
        }),
    },
  ]);
}

describe("audio read straight after a stop", () => {
  beforeEach(() => {
    resetTransportStop();
    // Before setupTransport, whose Live Set has to be the one that stands.
    setupLateListener();
  });

  afterEach(async () => {
    clearAutoStop();
    resetTransportStop();
    await Promise.resolve();
    vi.unstubAllGlobals();
  });

  it("waits after a play that stopped at its endTime", async () => {
    setupTransport();
    await playback({
      action: "play-arrangement",
      startTime: "1|1",
      endTime: "2|1",
    });
    stoppedAt = Date.now();

    expect(await readAudio()).toContain(NEW);
  });

  it("waits after a stop", async () => {
    setupTransport({ playing: true });
    void playback({ action: "stop" });
    stoppedAt = Date.now();

    expect(await readAudio()).toContain(NEW);
  });

  it("waits after a stop made to edit locators", async () => {
    setupTransport({ playing: true });
    stopPlaybackIfNeeded(LiveAPI.from(livePath.liveSet));
    stoppedAt = Date.now();

    expect(await readAudio()).toContain(NEW);
  });

  it("doesn't wait with no stop, or without audio", async () => {
    setupTransport({ playing: true });

    stoppedAt = Date.now();
    expect(await readAudio()).toContain(OLD);

    void playback({ action: "stop" });

    const before = Date.now();

    await readAudio(["mixer"]);
    expect(Date.now()).toBe(before);
  });

  it("doesn't wait once the stop is long past", async () => {
    const world = setupTransport({ playing: true });

    void playback({ action: "stop" });
    stoppedAt = Date.now();
    world.stall(1000);

    const before = Date.now();

    expect(await readAudio()).toContain(NEW);
    expect(Date.now()).toBe(before);
  });
});
