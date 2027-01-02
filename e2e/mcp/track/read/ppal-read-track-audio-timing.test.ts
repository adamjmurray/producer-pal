// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E test for where a PPal Listener splits what it hears: each bar, and each
 * beat played by itself, reads its own level with nothing from its neighbours.
 * The gen~ code that splits the audio runs only in Live, so this is the one test
 * that shows it agrees with the model the unit tests use
 * (scripts/live-api/devices/listener/tests/helpers/listener-audio-model.ts).
 * Run it at more than one audio buffer size and sample rate after changing either.
 *
 * Uses: e2e-test-set (a new audio track)
 *
 * Run with: npm run e2e:mcp -- ppal-read-track-audio-timing
 */
import { setTimeout as sleep } from "node:timers/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { writeWav } from "#evals/scenarios/defs/workflow/mixing/helpers/wav-file.ts";
import {
  type CreateTrackResult,
  extractToolResultText,
  parseToolResult,
  setupMcpTestContext,
} from "../../mcp-test-helpers";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../device/helpers/remote-script-test-helpers";

const TEMPO = 108;
const BEAT = 60 / TEMPO;
const BAR = 4 * BEAT;

// Bar by bar, loud next to quiet and silent, dBFS.
const BARS = [-6, -200, -12, -46, -6, -40];
// Beat by beat, in the bar after those.
const BEATS = [-6, -40, -12, -46];
const BEATS_BAR = BARS.length + 1;

// The levels fade in and out right at their lines. Live converts the file when it
// runs at another sample rate, and that smears a hard edge into the next level.
const FADE = 0.002;

function sampleAt(t: number): number {
  const bar = Math.floor(t / BAR + 1e-9);
  const inBars = bar < BARS.length;
  const length = inBars ? BAR : BEAT;
  const index = Math.floor(t / length + 1e-9);
  const db = inBars ? BARS[index] : BEATS[index % 4];
  const since = t - index * length;
  const fade = Math.min(1, since / FADE, (length - since) / FADE);

  return 10 ** ((db ?? -200) / 20) * fade * Math.sin(600 * Math.PI * since);
}

describe.skipIf(!REMOTE_SCRIPT_E2E)("ppal-read-track audio timing", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext({ once: true });
  let path = "";

  async function call(name: string, args: object): Promise<string> {
    return extractToolResultText(
      await ctx.client!.callTool({ name, arguments: { ...args } }),
    );
  }

  async function play(startTime: string, endTime: string): Promise<void> {
    await call("ppal-playback", {
      action: "play-arrangement",
      startTime,
      endTime,
      loop: false,
    });
  }

  function readBar(bar: number): Promise<string> {
    return call("ppal-read-track", {
      path,
      include: ["audio-analysis"],
      analysisRange: String(bar),
    });
  }

  // The peak a bar reads, dBFS; null when it wasn't measured.
  async function peakOf(bar: number): Promise<number | null> {
    const peak = /pk (-?[\d.]+)/.exec(await readBar(bar))?.[1];

    return peak == null ? null : Number(peak);
  }

  beforeAll(async () => {
    path = parseToolResult<CreateTrackResult>(
      await ctx.client!.callTool({
        name: "ppal-create-track",
        arguments: { type: "audio", name: "Levels" },
      }),
    ).path!;

    // The machine's default track preset can hold devices ahead of the listener.
    const { devices = [] } = parseToolResult<{ devices?: { id: string }[] }>(
      await ctx.client!.callTool({
        name: "ppal-read-track",
        arguments: { path, include: ["devices"] },
      }),
    );

    if (devices.length > 0) {
      await call("ppal-delete", {
        id: devices.map(({ id }) => id).join(","),
        type: "device",
      });
    }

    await call("ppal-create-clip", {
      path: `${path}[1|1]`,
      sampleFile: writeWav("listener-timing.wav", BEATS_BAR * BAR, (t) => [
        sampleAt(t),
        sampleAt(t),
      ]),
      warping: false,
    });
    await call("ppal-create-device", {
      deviceName: "PPal Listener",
      path: `${path}/d+`,
    });
  }, 60_000);

  it("reads each bar's own level, however loud the one before it", async () => {
    await play("1|1", `${BEATS_BAR}|1`);

    for (const [i, level] of BARS.entries()) {
      expect(await peakOf(i + 1), `bar ${i + 1}`).toBeCloseTo(level, 0);
      expect(await readBar(i + 1)).not.toContain("heard in part");
    }
  });

  it("calls a silent bar silent right after a loud one", async () => {
    await play("1|1", "3|1");

    expect(await readBar(2)).toContain("flags silent");
  });

  it("keeps the passes of a loop apart", async () => {
    await call("ppal-playback", {
      action: "play-arrangement",
      startTime: "5|1",
      loopStart: "5|1",
      loopEnd: "7|1",
      loop: true,
    });
    // Two passes and a bit.
    await sleep(4.5 * BAR * 1000);
    await call("ppal-playback", { action: "stop" });
    await call("ppal-playback", { action: "update-arrangement", loop: false });

    expect(await peakOf(6)).toBeCloseTo(BARS[5] as number, 0);
    expect(await peakOf(5)).toBeCloseTo(BARS[4] as number, 0);
  });

  // The ramp shows no jump at such a wrap: only the beat inside the loop is sure.
  it("reads each pass of a loop whole beats long, between beats", async () => {
    await play(`${BEATS_BAR}|1`, `${BEATS_BAR}|2`);
    expect(await peakOf(BEATS_BAR)).toBeCloseTo(BEATS[0] as number, 0);

    await call("ppal-playback", {
      action: "play-arrangement",
      startTime: `${BEATS_BAR}|1.5`,
      loopStart: `${BEATS_BAR}|1.5`,
      loopEnd: `${BEATS_BAR}|3.5`,
      loop: true,
    });
    // Three passes and a bit: read while it still loops.
    await sleep(6.5 * BEAT * 1000);

    const peak = await peakOf(BEATS_BAR);

    await call("ppal-playback", { action: "stop" });
    await call("ppal-playback", { action: "update-arrangement", loop: false });

    expect(peak).toBeCloseTo(BEATS[1] as number, 0);
  });

  it("reads one beat at a time", async () => {
    for (const round of [1, 2, 3]) {
      for (const [i, level] of BEATS.entries()) {
        await play(
          `${BEATS_BAR}|${i + 1}`,
          i === 3 ? `${BEATS_BAR + 1}|1` : `${BEATS_BAR}|${i + 2}`,
        );
        expect(
          await peakOf(BEATS_BAR),
          `round ${round}, beat ${i + 1}`,
        ).toBeCloseTo(level, 0);
      }
    }
  });
});
