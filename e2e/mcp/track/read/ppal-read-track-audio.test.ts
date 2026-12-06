// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E test for ppal-read-track's `audio` include: a PPal Listener measures a
 * drum loop while the arrangement plays, the read reports it (a range, a
 * compare, a reference), and ppal-delete takes the listener off again.
 * Needs the companion devices installed and the remote script, which loads
 * the listener by its browser name.
 *
 * Uses: e2e-test-set (t5 "Audio 2", plus a new audio track as the reference)
 *
 * Run with: npm run e2e:mcp -- ppal-read-track-audio
 */
import { describe, expect, it } from "vitest";
import { sleep } from "#evals/shared/sleep.ts";
import { AUDIO_TRACK, DRUM_LOOP_FILE_REPORTED } from "../../e2e-test-set.ts";
import {
  createTestDeviceAt,
  type CreateTrackResult,
  parseToolResult,
  setupMcpTestContext,
} from "../../mcp-test-helpers";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../device/helpers/remote-script-test-helpers";

const LISTENER = "PPal Listener";

// Four bars of 4/4 at the test Set's 108 BPM, plus time for the stop to land.
const PLAY_MS = Math.ceil((4 * 4 * 60_000) / 108) + 1500;

interface TrackRead {
  audio?: string;
  devices?: { name: string; path?: string }[];
}

describe.skipIf(!REMOTE_SCRIPT_E2E)("ppal-read-track include audio", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext();

  async function call<T>(name: string, args: object): Promise<T> {
    return parseToolResult<T>(
      await ctx.client!.callTool({ name, arguments: { ...args } }),
    );
  }

  async function readAudio(path: string, args: object = {}): Promise<string> {
    const read = await call<TrackRead>("ppal-read-track", {
      path,
      include: ["audio"],
      ...args,
    });

    return read.audio ?? "";
  }

  // The drum loop in bars 1-2, nothing in bars 3-4.
  async function addLoop(track: string): Promise<void> {
    for (const bar of [1, 2]) {
      await call("ppal-create-clip", {
        path: `${track}[${bar}|1]`,
        sampleFile: DRUM_LOOP_FILE_REPORTED,
      });
    }
  }

  it("measures a playing track, reads it, and deletes the listener", async () => {
    const mix = `t${AUDIO_TRACK}`;
    const reference = (
      await call<CreateTrackResult>("ppal-create-track", { type: "audio" })
    ).path!;

    await addLoop(mix);
    await addLoop(reference);

    const listener = await createTestDeviceAt(ctx.client!, LISTENER, mix);

    await createTestDeviceAt(ctx.client!, LISTENER, reference);

    // A track read lists the listener like any device.
    const devices = await call<TrackRead>("ppal-read-track", {
      path: mix,
      include: ["devices"],
    });

    expect(devices.devices).toContainEqual(
      expect.objectContaining({ name: LISTENER, path: listener }),
    );

    // The listener answers a moment after it loads.
    await expect
      .poll(async () => await readAudio(mix), { timeout: 10_000 })
      .toMatch(/^Listener has measured nothing yet/);

    await call("ppal-playback", {
      action: "play-arrangement",
      startTime: "1|1",
      loop: false,
    });
    await sleep(PLAY_MS);
    await call("ppal-playback", { action: "stop" });

    // Every measured bar by default.
    expect(await readAudio(mix)).toMatch(/^bars 1-4 \([\d.]+ s\): pk /);

    // The silent half differs from the loop.
    const compared = await readAudio(mix, {
      audioRange: "1-2",
      audioCompare: "3-4",
    });

    expect(compared).toMatch(/^bars 1-2 \([\d.]+ s\): pk /);
    expect(compared).toMatch(/\nbars 3-4 \([\d.]+ s\): .*flags silent/);
    expect(compared).toContain("bars 1-2 → bars 3-4");

    // The same loop on the reference: no band differs.
    const referenced = await readAudio(mix, {
      audioRange: "1-2",
      audioReference: reference,
    });

    expect(referenced).toContain(`vs reference ${reference} bars 1-2`);
    expect(referenced).toContain("no band differs");

    // ppal-delete takes it off, and the read asks for one again.
    await call("ppal-delete", { path: listener, type: "device" });

    const after = await call<TrackRead>("ppal-read-track", {
      path: mix,
      include: ["devices", "audio"],
    });

    expect(after.devices ?? []).not.toContainEqual(
      expect.objectContaining({ name: LISTENER }),
    );
    expect(after.audio).toMatch(/^No listener on this track/);
  });
});
