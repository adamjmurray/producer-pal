// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-update-clip's `envelopes` param, which only the Producer
 * Pal remote script can write.
 *
 * Every assertion goes through ppal-read-clip, so the round trip is checked in
 * the notation a caller actually writes.
 *
 * Uses: e2e-test-set — t8 is the empty MIDI track.
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- clip/update/ppal-update-clip-envelopes
 */
import { describe, expect, it } from "vitest";
import { EMPTY_MIDI_TRACK } from "../../e2e-test-set.ts";
import {
  type ClipEnvelopeResult,
  createTestDeviceAt,
  getToolErrorMessage,
  parseToolResult,
  type ReadClipResult,
  setConfig,
  setupMcpTestContext,
  sleep,
  type UpdateClipResult,
} from "../../mcp-test-helpers.ts";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../device/helpers/remote-script-test-helpers.ts";
import {
  ENVELOPE_WRITE_NEEDS,
  skipBeforeLive,
} from "../../workflow/helpers/server-capability-test-helpers.ts";
import { postEnvelopeRoute } from "../helpers/envelope-route-test-helpers.ts";
import { createClipInSlot } from "../helpers/ppal-clip-transforms-test-helpers.ts";

const TRACK = `t${String(EMPTY_MIDI_TRACK)}`;

/** A jump and a ramp, in raw pan values (-1..1). */
const NOTATION = "1|1 -0.5 _ 2|1 0.5 / 3|1 0";

const REENABLED_DETAIL =
  'envelope "pan": re-enabled its automation, which was overridden';

type Coefficients = [number, number, number, number];

/** Live's `automation_state` once the user has moved an automated parameter. */
const OVERRIDDEN = 2;

describe.skipIf(!REMOTE_SCRIPT_E2E)(
  "ppal-update-clip — clip automation envelopes",
  () => {
    requireRemoteScript();

    const ctx = setupMcpTestContext();

    skipBeforeLive(ctx, "12.4", ENVELOPE_WRITE_NEEDS);

    /**
     * Write one clip's automation.
     * @param id - The clip to write
     * @param envelopes - The `envelopes` param
     * @returns The clip's result entry
     */
    async function writeEnvelopes(
      id: string,
      envelopes: string,
    ): Promise<UpdateClipResult> {
      const result = parseToolResult<UpdateClipResult>(
        await ctx.client!.callTool({
          name: "ppal-update-clip",
          arguments: { id, envelopes },
        }),
      );

      await sleep(100);

      return result;
    }

    /**
     * Read one clip's automation back.
     * @param id - The clip to read
     * @returns Whatever its `envelopes` came back as
     */
    async function readEnvelopes(
      id: string,
    ): Promise<ClipEnvelopeResult[] | string | undefined> {
      return parseToolResult<ReadClipResult>(
        await ctx.client!.callTool({
          name: "ppal-read-clip",
          arguments: { id, include: ["envelopes"] },
        }),
      ).envelopes;
    }

    /**
     * A 4-bar clip on the empty MIDI track, in its first slot.
     * @returns The clip's id
     */
    async function emptyClip(): Promise<string> {
      return createClipInSlot(ctx, `${TRACK}/s0`, {
        notes: "C3 1|1",
        length: "4bar",
      });
    }

    it("round-trips a mixer envelope through the notation", async () => {
      const id = await emptyClip();

      expect(await writeEnvelopes(id, `pan: ${NOTATION}`)).toStrictEqual(
        expect.objectContaining({
          envelopes: 1,
        }),
      );

      const envelopes = await readEnvelopes(id);

      expect(envelopes).toHaveLength(1);
      expect((envelopes as ClipEnvelopeResult[])[0]).toStrictEqual(
        expect.objectContaining({
          // Live's own name for the parameter, which is not ours to predict.
          parameter: expect.any(String) as string,
          // Each point may carry Live's display string, which is not ours either.
          events: expect.stringMatching(
            /^1\|1 -0\.5.*_ 2\|1 0\.5.*\/ 3\|1 0/,
          ) as string,
        }),
      );
    });

    /**
     * The curve Live stored on each event of the clip's pan envelope, read
     * straight from the remote script. A curve Live straightened is absent.
     * @returns One entry per event: its time, and its coefficients when curved
     */
    async function storedCurves(): Promise<
      { time: number; coefficients?: Coefficients }[]
    > {
      const read = await postEnvelopeRoute("read", {
        track: TRACK,
        slot: 0,
        parameter: "pan",
      });

      return (
        read.body.events as { time: number; coefficients?: Coefficients }[]
      ).map(({ time, coefficients }) => ({ time, coefficients }));
    }

    it.each([
      [
        "rising ramp bending above",
        "-1",
        "~0.5",
        "1",
        [0.125, 0.625, 0.375, 0.875],
      ],
      ["rising ramp bending below", "-1", "~-1", "1", [1, 0, 1, 0]],
      [
        "falling ramp bending above",
        "1",
        "~0.5",
        "-1",
        [0.625, 0.125, 0.875, 0.375],
      ],
      ["falling ramp bending below", "1", "~-1", "-1", [0, 1, 0, 1]],
    ])("keeps a curve on a %s", async (_name, from, curve, to, expected) => {
      const id = await emptyClip();

      await writeEnvelopes(id, `pan: 1|1 ${from} ${curve} 2|1 ${to}`);

      const [envelope] = (await readEnvelopes(id)) as ClipEnvelopeResult[];

      // The same notation back, apart from Live's display beside each value.
      expect(envelope?.events).toMatch(
        new RegExp(`^1\\|1 ${from}\\b.* ${curve} 2\\|1 ${to}\\b`),
      );

      // Live kept the curve, and the end of the segment has none of its own.
      const [start, end] = await storedCurves();

      expect(start?.coefficients).toBeDefined();

      for (const [i, value] of expected.entries()) {
        expect(start?.coefficients?.[i]).toBeCloseTo(value, 2);
      }

      expect(end?.coefficients).toBeUndefined();
    });

    it("reads ~0 back as a straight ramp, with no curve stored", async () => {
      const id = await emptyClip();

      await writeEnvelopes(id, "pan: 1|1 -1 ~0 2|1 1");

      const [envelope] = (await readEnvelopes(id)) as ClipEnvelopeResult[];

      expect(envelope?.events).toMatch(/^1\|1 -1\b.* \/ 2\|1 1\b/);
      expect((await storedCurves())[0]?.coefficients).toBeUndefined();
    });

    it("keeps a step beside a curve", async () => {
      const id = await emptyClip();

      await writeEnvelopes(id, "pan: 1|1 -1 _ 2|1 1 ~0.5 3|1 -1");

      const [envelope] = (await readEnvelopes(id)) as ClipEnvelopeResult[];

      expect(envelope?.events).toMatch(
        /^1\|1 -1\b.* _ 2\|1 1\b.* ~0\.5 3\|1 -1\b/,
      );

      // The step is two events at beat 4, and the curve sits on the second.
      const events = await storedCurves();

      expect(events.map((event) => event.time)).toStrictEqual([0, 4, 4, 8]);
      expect(events[1]?.coefficients).toBeUndefined();
      expect(events[2]?.coefficients?.[0]).toBeCloseTo(0.625, 2);
    });

    /**
     * A read-back envelope without Live's display beside each value.
     * @param id - The clip to read
     * @returns The clip's one envelope, as bare notation
     */
    async function bareEvents(id: string): Promise<string> {
      const [envelope] = (await readEnvelopes(id)) as ClipEnvelopeResult[];

      return (envelope?.events ?? "").replaceAll(/\s*\([^()]*\)/g, "");
    }

    it("writes a repeated point as flat steps with a random value each", async () => {
      const id = await emptyClip();

      expect(
        await writeEnvelopes(id, "pan: 1|1x8@n/8 rand(-1, 1)"),
      ).toStrictEqual(expect.objectContaining({ envelopes: 1 }));

      const points = (await bareEvents(id)).split(" _ ");
      const values = points.map((point) => Number(point.split(" ")[1]));

      expect(points.map((point) => point.split(" ")[0])).toStrictEqual([
        "1|1",
        "1|1.5",
        "1|2",
        "1|2.5",
        "1|3",
        "1|3.5",
        "1|4",
        "1|4.5",
      ]);
      expect(values.every((value) => value >= -1 && value <= 1)).toBe(true);
      // Eight rolls that all match would mean one roll was reused.
      expect(new Set(values).size).toBeGreaterThan(1);
    });

    it("rolls between display values, and refuses a range past the parameter's", async () => {
      const id = await emptyClip();

      expect(
        await writeEnvelopes(id, "pan: 1|1x8@n/8 rand((50L), (25R))"),
      ).toStrictEqual(expect.objectContaining({ envelopes: 1 }));

      const values = (await bareEvents(id))
        .split(" _ ")
        .map((point) => Number(point.split(" ")[1]));

      expect(values).toHaveLength(8);
      expect(values.every((value) => value >= -1 && value <= 0.5)).toBe(true);
      expect(new Set(values).size).toBeGreaterThan(1);

      // Refused on the range, not on a roll: it never lands.
      expect(await writeEnvelopes(id, "volume: 1|1 rand()")).toStrictEqual(
        expect.objectContaining({
          envelopes: 0,
          detail: expect.stringContaining(
            "rand() is -1 to 1, outside the parameter's range 0..1",
          ) as string,
        }),
      );
    });

    it("arrives at each point of a repeat with the connector before it", async () => {
      const id = await emptyClip();

      await writeEnvelopes(
        id,
        "pan: 1|1 -1 / 1|2x3@n/4 0.5 ~0.5 2|1x2@1bar -1",
      );

      expect(await bareEvents(id)).toBe(
        "1|1 -1 / 1|2 0.5 / 1|3 0.5 / 1|4 0.5 ~0.5 2|1 -1 / 3|1 -1",
      );
    });

    it("rolls a curve amount inside its rand() range", async () => {
      const id = await emptyClip();

      await writeEnvelopes(id, "pan: 1|1 -1 ~rand(0.4, 0.6) 2|1 1");

      const amount = /^1\|1 -1 ~(\S+) 2\|1 1$/.exec(await bareEvents(id))?.[1];

      expect(Number(amount)).toBeGreaterThanOrEqual(0.4);
      expect(Number(amount)).toBeLessThanOrEqual(0.6);
    });

    it("refuses a malformed repeat or rand(), and writes nothing", async () => {
      const id = await emptyClip();

      for (const [line, message] of [
        ["pan: 1|1x8 0", "1|1x16@n/16"],
        ["pan: 1|1 rand(a)", "rand takes numbers"],
        ["pan: 1|1 0 ~rand(-2, 2) 2|1 1", "numbers from -1 to 1"],
      ] as const) {
        const result = await ctx.client!.callTool({
          name: "ppal-update-clip",
          arguments: { id, envelopes: line },
        });

        expect(getToolErrorMessage(result)).toContain(message);
      }

      expect(await readEnvelopes(id)).toStrictEqual([]);
    });

    it("refuses a bare ~ and an amount outside -1..1, and writes nothing", async () => {
      const id = await emptyClip();

      for (const line of ["pan: 1|1 0 ~ 2|1 1", "pan: 1|1 0 ~2 2|1 1"]) {
        const result = await ctx.client!.callTool({
          name: "ppal-update-clip",
          arguments: { id, envelopes: line },
        });

        expect(getToolErrorMessage(result)).toContain("~0.5");
      }

      expect(await readEnvelopes(id)).toStrictEqual([]);
    });

    it("writes a parameter named by the id a read gave back", async () => {
      const id = await emptyClip();

      await writeEnvelopes(id, `pan: ${NOTATION}`);

      const written = (await readEnvelopes(id)) as ClipEnvelopeResult[];
      const parameterId = written[0]?.id;

      expect(parameterId).toBeDefined();
      expect(
        await writeEnvelopes(id, `${String(parameterId)}: 1|1 0.25`),
      ).toStrictEqual(expect.objectContaining({ envelopes: 1 }));
      expect((await readEnvelopes(id)) as ClipEnvelopeResult[]).toStrictEqual([
        expect.objectContaining({
          events: expect.stringMatching(/^1\|1 0\.25/) as string,
        }),
      ]);
    });

    it("writes a parameter named by its device path and name", async () => {
      const device = await createTestDeviceAt(ctx.client!, "Reverb", TRACK);
      const id = await emptyClip();

      // The name holds a slash, which must not read as more path.
      expect(
        await writeEnvelopes(id, `${device}/Dry/Wet: 1|1 0.25`),
      ).toStrictEqual(expect.objectContaining({ envelopes: 1 }));
      expect((await readEnvelopes(id)) as ClipEnvelopeResult[]).toStrictEqual([
        expect.objectContaining({
          parameter: expect.stringContaining("Dry/Wet") as string,
          events: expect.stringMatching(/^1\|1 0\.25/) as string,
        }),
      ]);
    });

    it("rolls whole options on an option-list parameter, inside the ends", async () => {
      const device = await createTestDeviceAt(ctx.client!, "Reverb", TRACK);
      const id = await emptyClip();

      // Device On is an Off/On list on every device.
      const roll = async (range: string): Promise<number[]> => {
        expect(
          await writeEnvelopes(id, `${device}/Device On: 1|1x16@n/16 ${range}`),
        ).toStrictEqual(expect.objectContaining({ envelopes: 1 }));

        return (await bareEvents(id))
          .split(" _ ")
          .map((point) => Number(point.split(" ")[1]));
      };

      // A fraction would mean it rolled between the options.
      const values = await roll("rand(0, 1)");

      expect(values.every((value) => value === 0 || value === 1)).toBe(true);
      expect(new Set(values).size).toBe(2);

      // On (1) is the only option from 0.4 to 1.
      expect(new Set(await roll("rand(0.4, 1)"))).toStrictEqual(new Set([1]));
    });

    it("writes values given as what Live displays", async () => {
      const id = await emptyClip();

      expect(
        await writeEnvelopes(
          id,
          "volume: 1|1 (-12 dB) / 2|1 (0 dB)\npan: 1|1 (50L) _ 2|1 (25R)",
        ),
      ).toStrictEqual(expect.objectContaining({ envelopes: 2 }));

      const events = ((await readEnvelopes(id)) as ClipEnvelopeResult[]).map(
        (envelope) => envelope.events,
      );

      expect(events).toStrictEqual([
        expect.stringMatching(/\(-12\.0 dB\).*\(0\.0 dB\)/) as string,
        expect.stringMatching(/\(50L\).*\(25R\)/) as string,
      ]);
    });

    it("writes the nearest end for a display value past the range", async () => {
      const id = await emptyClip();
      const result = await writeEnvelopes(
        id,
        "volume: 1|1 (30 dB)\npan: 1|1 (60R)",
      );

      expect(result).toStrictEqual(
        expect.objectContaining({
          envelopes: 2,
          detail: expect.stringMatching(
            /envelope "volume": past the range, wrote \(30 dB\) as 6\.0 dB.*envelope "pan": past the range, wrote \(60R\) as 50R/,
          ) as string,
        }),
      );
    });

    it("reports a refused line and still writes the others", async () => {
      const id = await emptyClip();

      // Volume tops out at 1, so the first line is refused by the route.
      const result = await writeEnvelopes(
        id,
        `volume: 1|1 5\npan: ${NOTATION}`,
      );

      expect(result).toStrictEqual(
        expect.objectContaining({
          envelopes: 1,
          detail: expect.stringMatching(
            /^envelope "volume": .*outside/,
          ) as string,
        }),
      );

      const envelopes = (await readEnvelopes(id)) as ClipEnvelopeResult[];

      expect(envelopes).toHaveLength(1);
      expect(envelopes[0]?.events).toMatch(/^1\|1 -0\.5/);
    });

    it("clears an envelope when the line has nothing after the colon", async () => {
      const id = await emptyClip();

      await writeEnvelopes(id, `pan: ${NOTATION}`);

      expect(await writeEnvelopes(id, "pan:")).toStrictEqual(
        expect.objectContaining({ envelopes: 1 }),
      );
      expect(await readEnvelopes(id)).toStrictEqual([]);
    });

    /**
     * Run raw Live API operations on an object.
     * @param id - The object's Live API id
     * @param operations - The operations to run
     * @returns One result per operation
     */
    async function liveApi(
      id: string,
      operations: unknown[],
    ): Promise<unknown[]> {
      return parseToolResult<{ results: unknown[] }>(
        await ctx.client!.callTool({
          name: "ppal-live-api",
          arguments: { path: `id ${id}`, operations },
        }),
      ).results;
    }

    /**
     * Wait for a parameter's `automation_state`, which Live updates a moment
     * after playback starts, stops or the parameter moves.
     * @param parameterId - The parameter's Live API id
     * @param wanted - The state to wait for
     */
    async function waitForAutomationState(
      parameterId: string,
      wanted: number,
    ): Promise<void> {
      let state: unknown;

      for (let attempt = 0; attempt < 20; attempt++) {
        [state] = await liveApi(parameterId, [
          { type: "get-property", property: "automation_state" },
        ]);

        if (state === wanted) {
          return;
        }

        await sleep(100);
      }

      expect(state).toBe(wanted);
    }

    it("writes no re-enable detail when nothing was overridden", async () => {
      const id = await emptyClip();

      await writeEnvelopes(id, `pan: ${NOTATION}`);

      const result = await writeEnvelopes(id, "pan: 1|1 0.25");

      expect(result.envelopes).toBe(1);
      expect(result.detail).toBeUndefined();
    });

    it("re-enables an overridden parameter and says so", async () => {
      await setConfig({ liveApiEnabled: true });

      const id = await emptyClip();

      await writeEnvelopes(id, `pan: ${NOTATION}`);

      const parameterId = ((await readEnvelopes(id)) as ClipEnvelopeResult[])[0]
        ?.id as string;

      expect(parameterId).toBeDefined();

      try {
        await ctx.client!.callTool({
          name: "ppal-playback",
          arguments: { action: "play-session-clips", id },
        });
        // Launch quantization can delay the start, so wait for the envelope.
        await waitForAutomationState(parameterId, 1);

        // Moving the parameter while the clip plays overrides its automation.
        await liveApi(parameterId, [
          { type: "set", property: "value", value: 0.3 },
        ]);
        await waitForAutomationState(parameterId, OVERRIDDEN);

        expect(await writeEnvelopes(id, "pan: 1|1 0.25")).toStrictEqual(
          expect.objectContaining({
            envelopes: 1,
            detail: REENABLED_DETAIL,
          }),
        );

        // Re-enabling takes effect a moment after the write returns.
        await waitForAutomationState(parameterId, 1);
      } finally {
        await ctx.client!.callTool({
          name: "ppal-playback",
          arguments: { action: "stop-all-session-clips" },
        });
      }

      // Once the clip stops the override is gone, so a write says nothing.
      await waitForAutomationState(parameterId, 0);

      const plain = await writeEnvelopes(id, "pan: 1|1 -0.25");

      expect(plain.envelopes).toBe(1);
      expect(plain.detail).toBeUndefined();
    });
  },
);
