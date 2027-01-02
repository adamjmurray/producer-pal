// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for the PPal MPE Adapter: a clip envelope on `E2 Bend` bends that
 * pitch and no other, and the curves follow the clip through copies and undo.
 *
 * The bend is measured, not only read back: a PPal Analyzer on the track measures
 * each bar. C2 (131 Hz) and E2 (165 Hz) are both in its `bass` band, and E2 up
 * 36 semitones (1319 Hz) is in `mid`.
 *
 * Needs the companion devices installed and the remote script, which loads
 * them by browser name and writes the envelopes.
 *
 * Uses: e2e-test-set, on a new track
 *
 * Run with: npm run e2e:mcp -- clip/remote-script/ppal-mpe-adapter
 */
import { describe, expect, it } from "vitest";
import {
  callToolAndSettle,
  type ClipEnvelopeResult,
  createMidiTrack,
  createTestDeviceAt,
  parseToolResult,
  type ReadClipResult,
  setupMcpTestContext,
} from "../../mcp-test-helpers.ts";
import {
  ENVELOPE_WRITE_NEEDS,
  skipBeforeLive,
} from "../../workflow/helpers/server-capability-test-helpers.ts";
import { createClipInSlot } from "../helpers/ppal-clip-transforms-test-helpers.ts";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../device/helpers/remote-script-test-helpers.ts";

const ADAPTER = "PPal MPE Adapter";

/** C2 for a bar, then E2 for a bar */
const NOTES = "n/1 C2 1|1 E2 2|1";

interface Copy {
  path: string;
}

describe.skipIf(!REMOTE_SCRIPT_E2E)("PPal MPE Adapter", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext();

  skipBeforeLive(ctx, "12.4", ENVELOPE_WRITE_NEEDS);

  const call = async <T>(name: string, args: object): Promise<T> =>
    parseToolResult<T>(await callToolAndSettle(ctx.client!, name, { ...args }));

  /**
   * A new track with the adapter, then an MPE instrument, and the two-note clip
   * in its first slot.
   * @returns The track's path and the adapter's
   */
  async function createMpeTrack(): Promise<{ track: string; adapter: string }> {
    const track = `t${await createMidiTrack(ctx.client!)}`;
    const adapter = await createTestDeviceAt(
      ctx.client!,
      ADAPTER,
      `${track}/d+`,
    );

    await createTestDeviceAt(ctx.client!, "Wavetable", `${track}/d+`);
    await createClipInSlot(ctx, `${track}/s0`, {
      notes: NOTES,
      length: "2bar",
      looping: true,
    });

    return { track, adapter };
  }

  /**
   * Write a clip's envelopes.
   * @param path - The clip's slot
   * @param envelopes - The lines
   */
  async function writeEnvelopes(
    path: string,
    envelopes: string[],
  ): Promise<void> {
    const entry = await call<{ envelopes?: number }>("ppal-update-clip", {
      path,
      envelopes: envelopes.join("\n"),
    });

    expect(entry.envelopes).toBe(envelopes.length);
  }

  /**
   * A clip's envelopes, as `parameter: events`, with the device each is on.
   * @param path - The clip's slot
   * @returns One entry per envelope
   */
  async function readEnvelopes(
    path: string,
  ): Promise<Array<{ line: string; device?: string }>> {
    const { envelopes } = await call<ReadClipResult>("ppal-read-clip", {
      path,
      include: ["envelopes"],
    });

    return ((envelopes ?? []) as ClipEnvelopeResult[]).map(
      ({ parameter, events, device }) => ({
        line: `${parameter}: ${events}`,
        device,
      }),
    );
  }

  /**
   * Play the two-bar clip once through and measure each of its bars.
   * @param track - The track, with an analyzer on it
   * @returns For each bar, whether it sounded in `bass` or in `mid`
   */
  async function hearBars(track: string): Promise<string[]> {
    await call("ppal-playback", {
      action: "play-session-clips",
      path: `${track}/s0`,
      endAfter: "2bar",
    });

    const whole = await readAudio(track, "s0");
    const [, start] = /\(bars (\d+)-/.exec(whole) ?? [];

    if (start == null) {
      throw new Error(`no measured bars in: ${whole}`);
    }

    const first = Number(start);

    return [
      loudestOf(await readAudio(track, String(first))),
      loudestOf(await readAudio(track, String(first + 1))),
    ];
  }

  async function readAudio(
    track: string,
    analysisRange: string,
  ): Promise<string> {
    const { audioAnalysis } = await call<{ audioAnalysis?: string }>(
      "ppal-read-track",
      {
        path: track,
        include: ["audio-analysis"],
        analysisRange,
      },
    );

    return audioAnalysis ?? "";
  }

  it("bends the pitch its curve names, and no other", async () => {
    const { track, adapter } = await createMpeTrack();

    await createTestDeviceAt(ctx.client!, "PPal Analyzer", `${track}/d+`);

    // With no curve, the adapter passes both notes through as they are.
    expect(await hearBars(track)).toStrictEqual(["bass", "bass"]);

    await writeEnvelopes(`${track}/s0`, [`${adapter}/E2 Bend: 1|1 36`]);

    expect(await hearBars(track)).toStrictEqual(["bass", "mid"]);
  }, 60_000);

  it("keeps bend, pressure and slide curves in copies of the clip and the track", async () => {
    const { track, adapter } = await createMpeTrack();
    const lines = [
      "E2 Bend: 1|1 0 / 2|1 12",
      "E2 Pressure: 1|1 0.5",
      "C2 Slide: 1|1 0.25",
    ];
    const on = (device: string) =>
      expect.arrayContaining(lines.map((line) => ({ line, device })));

    await writeEnvelopes(
      `${track}/s0`,
      lines.map((line) => `${adapter}/${line}`),
    );
    expect(await readEnvelopes(`${track}/s0`)).toStrictEqual(on(adapter));

    await call("ppal-duplicate", {
      type: "clip",
      path: `${track}/s0`,
      toPath: `${track}/s1`,
    });
    expect(await readEnvelopes(`${track}/s1`)).toStrictEqual(on(adapter));

    // The copied track's curves drive its own adapter, not the source's.
    const copy = await call<Copy>("ppal-duplicate", {
      type: "track",
      path: track,
    });

    expect(copy.path).not.toBe(track);
    expect(await readEnvelopes(`${copy.path}/s0`)).toStrictEqual(
      on(adapter.replace(track, copy.path)),
    );
  }, 60_000);

  it("takes the curves off in one undo, leaving the notes", async () => {
    const { track, adapter } = await createMpeTrack();
    const slot = `${track}/s0`;

    await writeEnvelopes(slot, [
      `${adapter}/E2 Bend: 1|1 0 / 2|1 12`,
      `${adapter}/E2 Pressure: 1|1 0.5`,
    ]);
    expect(await readEnvelopes(slot)).toHaveLength(2);

    await call("ppal-manage", { action: "undo" });

    expect(await readEnvelopes(slot)).toStrictEqual([]);
    expect(
      (
        await call<ReadClipResult>("ppal-read-clip", {
          path: slot,
          include: ["notes"],
        })
      ).notes,
    ).toMatch(/C2 1\|1\s+E2 2\|1/);
  }, 60_000);
});

/**
 * Which of the two bands these tests move a note between is louder.
 * @param audio - An analyzer's reading
 * @returns The band
 */
function loudestOf(audio: string): "bass" | "mid" {
  const level = (band: string): number => {
    const value = new RegExp(` ${band} ≤?(-?\\d+)`).exec(audio)?.[1];

    if (value == null) {
      throw new Error(`no ${band} level in: ${audio}`);
    }

    return Number(value);
  };

  return level("bass") > level("mid") ? "bass" : "mid";
}
