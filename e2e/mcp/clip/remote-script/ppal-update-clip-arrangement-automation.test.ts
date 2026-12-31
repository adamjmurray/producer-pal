// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests that ppal-update-clip `envelopes` on an arrangement clip writes the
 * track's automation lane over exactly the clip's span, and gives the clip
 * back unchanged under a new id.
 *
 * The lane can't be read directly: each check moves the playhead and reads the
 * track's pan on a later call (see arrangement-lane-test-helpers.ts).
 *
 * Uses: e2e-test-set — t3 "Lead" (MIDI, one clip at 9|1 spanning 8 bars), t4
 * "Audio 1" (audio, a "kick" clip at 17|1), t5 "Audio 2" (audio, no
 * arrangement clips), t8 for an anchor clip that keeps the song long enough to
 * read past the clips. A mixer lane needs a track with an instrument: t8 has no
 * devices, so its mixer lines are refused. It comes with the Set, so the user's
 * default track preset never reaches it.
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- clip/remote-script/ppal-update-clip-arrangement-automation
 */
import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_MIDI_TRACK } from "../../e2e-test-set.ts";
import {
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
import {
  beats,
  callTool,
  clipAt,
  readArrangementClips,
} from "../helpers/arrangement-clip-query-test-helpers.ts";
import {
  createUnwarpedDrumLoop,
  DRUM_LOOP_BEATS,
} from "../helpers/audio-warp-test-helpers.ts";
import { laneAt } from "../helpers/arrangement-lane-test-helpers.ts";
import { settledTool } from "../helpers/envelope-route-test-helpers.ts";
import { createClipInSlot } from "../helpers/ppal-clip-transforms-test-helpers.ts";

const MIDI_TRACK = 3;
const AUDIO_TRACK = 4;
const EMPTY_AUDIO_TRACK = 5;
/** Where t3's clip starts (bar 9) and t4's clip starts (bar 17), in beats. */
const MIDI_CLIP_START = 32;
const AUDIO_CLIP_START = 64;
const TOLERANCE = 0.03;
/** Bar 400, far past everything the cases write. */
const ANCHOR_BAR = 400;

describe.skipIf(!REMOTE_SCRIPT_E2E)(
  "ppal-update-clip — envelopes on an arrangement clip",
  () => {
    requireRemoteScript();

    const ctx = setupMcpTestContext();

    skipBeforeLive(ctx, "12.4", ENVELOPE_WRITE_NEEDS);

    const lane = (track: number, songBeats: number): Promise<number> =>
      laneAt(ctx.client!, track, songBeats);

    const update = (args: Record<string, unknown>) =>
      settledTool<UpdateClipResult>(ctx.client!, "ppal-update-clip", args);

    /** A clip read less its id, which an envelopes write changes. */
    const readWithoutId = async (id: string) => {
      const { id: _id, ...rest } = parseToolResult<ReadClipResult>(
        await callTool(ctx.client!, "ppal-read-clip", {
          id,
          include: ["notes", "timing", "sample", "warp"],
        }),
      );

      return rest;
    };

    const clipOn = async (
      track: number,
      position: string,
    ): Promise<ReadClipResult> =>
      clipAt(
        await readArrangementClips(ctx.client!, track),
        position,
      ) as ReadClipResult;

    const expectLane = async (
      track: number,
      checks: Array<[songBeats: number, expected: number]>,
    ): Promise<void> => {
      for (const [songBeats, expected] of checks) {
        const read = await lane(track, songBeats);

        expect(
          Math.abs(read - expected),
          `lane at ${String(songBeats)}: read ${String(read)}, wanted ${String(expected)}`,
        ).toBeLessThan(TOLERANCE);
      }
    };

    beforeEach(async () => {
      await setConfig({ liveApiEnabled: true });
      await createClipInSlot(
        ctx,
        `t${String(EMPTY_MIDI_TRACK)}[${String(ANCHOR_BAR)}|1]`,
        { notes: "C3 1|1", length: "1bar" },
      );
    });

    it("writes a MIDI clip's lane over its span and gives the clip back under a new id", async () => {
      const first = await clipOn(MIDI_TRACK, "9|1");

      await update({
        id: first.id,
        name: "Lane test",
        notes: "C3 1|1 E3 3|1",
      });

      const before = await clipOn(MIDI_TRACK, "9|1");
      const kept = await readWithoutId(before.id as string);
      const baseline = await lane(MIDI_TRACK, MIDI_CLIP_START - 8);
      const spanBeats = beats(before.arrangementLength as string);

      const result = await update({
        id: before.id,
        envelopes: "pan: 1|1 -0.8 / 5|1 0.8",
      });

      expect(result).toStrictEqual(
        expect.objectContaining({ envelopes: 1, path: "t3[9|1]" }),
      );
      expect(result.id).not.toBe(before.id);
      await expectLane(MIDI_TRACK, [
        [MIDI_CLIP_START - 4, baseline],
        [MIDI_CLIP_START + 0.5, -0.8 + (0.5 / 16) * 1.6],
        [MIDI_CLIP_START + 8, 0],
        [MIDI_CLIP_START + 20, 0.8],
        [MIDI_CLIP_START + spanBeats + 4, baseline],
      ]);

      const after = await clipOn(MIDI_TRACK, "9|1");

      expect(after.id).toBe(result.id);
      expect(await readWithoutId(after.id as string)).toStrictEqual(kept);
    });

    // The envelopes go on last, so they cover the span the clip was resized to.
    it("writes the lane over a looping clip's new span when arrangementLength comes too", async () => {
      const track = `t${String(MIDI_TRACK)}`;
      const start = 400;
      const id = await createClipInSlot(ctx, `${track}[101|1]`, {
        notes: "C3 1|1",
        length: "1bar",
        looping: true,
      });
      const baseline = await lane(MIDI_TRACK, start - 4);

      const result = await update({
        id,
        arrangementLength: "4bar",
        envelopes: "pan: 1|1 0.6",
      });

      expect(result).toStrictEqual(
        expect.objectContaining({ envelopes: 1, path: `${track}[101|1]` }),
      );
      expect(result.detail).toBeUndefined();
      await expectLane(MIDI_TRACK, [
        [start + 0.5, 0.6],
        // Past the clip's old 1-bar end
        [start + 14, 0.6],
        [start + 20, baseline],
      ]);

      const clip = await clipOn(MIDI_TRACK, "101|1");

      expect(clip).toStrictEqual(
        expect.objectContaining({ id: result.id, looping: true }),
      );
      expect(beats(clip.arrangementLength as string)).toBe(16);
    });

    it("leaves the clips beside it alone", async () => {
      await createClipInSlot(ctx, `t${String(MIDI_TRACK)}[5|1]`, {
        notes: "C3 1|1",
        length: "1bar",
      });
      await createClipInSlot(ctx, `t${String(MIDI_TRACK)}[17|1]`, {
        notes: "C3 1|1",
        length: "1bar",
      });

      const clips = await readArrangementClips(ctx.client!, MIDI_TRACK);
      const neighbors = [clipAt(clips, "5|1")?.id, clipAt(clips, "17|1")?.id];
      const target = clipAt(clips, "9|1") as ReadClipResult;

      await update({ id: target.id, envelopes: "pan: 1|1 0.5" });

      const after = await readArrangementClips(ctx.client!, MIDI_TRACK);

      expect(after).toHaveLength(3);
      expect([
        clipAt(after, "5|1")?.id,
        clipAt(after, "17|1")?.id,
      ]).toStrictEqual(neighbors);
    });

    it("leaves the lane where it was when the clip moves on the arrangement", async () => {
      const clip = await clipOn(MIDI_TRACK, "9|1");
      const baseline = await lane(MIDI_TRACK, MIDI_CLIP_START - 8);
      const written = await update({ id: clip.id, envelopes: "pan: 1|1 0.6" });
      const moved = await update({ id: written.id, toPath: "t3[41|1]" });
      const movedStart = 160;

      expect(moved).toStrictEqual(
        expect.objectContaining({ path: "t3[41|1]" }),
      );
      await expectLane(MIDI_TRACK, [
        [MIDI_CLIP_START + 4, 0.6],
        [movedStart + 4, baseline],
      ]);
    });

    it("refuses an empty line, since a lane can't be cleared, and changes nothing", async () => {
      const before = await clipOn(MIDI_TRACK, "9|1");
      const baseline = await lane(MIDI_TRACK, MIDI_CLIP_START + 8);

      const result = await update({ id: before.id, envelopes: "pan:" });

      expect(result).toStrictEqual(
        expect.objectContaining({
          id: before.id,
          envelopes: 0,
          detail: expect.stringContaining("not cleared") as string,
        }),
      );
      await expectLane(MIDI_TRACK, [[MIDI_CLIP_START + 8, baseline]]);
      expect((await clipOn(MIDI_TRACK, "9|1")).id).toBe(before.id);
    });

    // Live makes no lane for an envelope that never leaves the current value.
    it("says a line flat at the current value got no lane, without blaming Lock Envelopes", async () => {
      const clip = await clipOn(MIDI_TRACK, "9|1");
      const current = await lane(MIDI_TRACK, MIDI_CLIP_START - 8);

      const result = await update({
        id: clip.id,
        envelopes: `pan: 1|1 ${String(current)}`,
      });

      expect(result).toStrictEqual(
        expect.objectContaining({
          envelopes: 0,
          detail: "pan: no lane written: it stays at the value it already has",
        }),
      );
      await expectLane(MIDI_TRACK, [[MIDI_CLIP_START + 8, current]]);
    });

    it("ignores points past the clip end when it says why a line got no lane", async () => {
      const path = `t${String(MIDI_TRACK)}[101|1]`;
      const id = await createClipInSlot(ctx, path, {
        notes: "C3 1|1",
        length: "4bar",
      });

      // t3 sends nothing to either return, so 0 is its send's current value.
      const result = await update({
        id,
        envelopes: "send0: 1|1 0 / 5|1 0 / 6|1 1",
      });

      expect(result).toStrictEqual(
        expect.objectContaining({
          envelopes: 0,
          detail:
            'envelope "send0": point 6|1 is past the clip end (5|1), so it never plays; send0: no lane written: it stays at the value it already has',
        }),
      );
    });

    it("counts the lane that was written beside a line that got none", async () => {
      const clip = await clipOn(MIDI_TRACK, "9|1");
      const current = await lane(MIDI_TRACK, MIDI_CLIP_START - 8);

      const result = await update({
        id: clip.id,
        envelopes: `pan: 1|1 ${String(current)}\nvolume: 1|1 0.3`,
      });

      expect(result).toStrictEqual(
        expect.objectContaining({
          envelopes: 1,
          detail: "pan: no lane written: it stays at the value it already has",
        }),
      );
      expect(
        await laneAt(ctx.client!, MIDI_TRACK, MIDI_CLIP_START + 8, "volume"),
      ).toBeCloseTo(0.3, 2);
    });

    it("refuses mixer lines on a track with no instrument, and changes nothing", async () => {
      const path = `t${String(EMPTY_MIDI_TRACK)}[5|1]`;
      const id = await createClipInSlot(ctx, path, {
        notes: "C3 1|1",
        length: "4bar",
      });

      const result = await update({
        id,
        envelopes: "volume: 1|1 0.3\npan: 1|1 -0.8 / 3|1 0.8",
      });
      const why =
        "not written: the track has no instrument, so its mixer can't be automated on the arrangement; add one first";

      expect(result).toStrictEqual(
        expect.objectContaining({
          id,
          envelopes: 0,
          detail: `envelope "volume": ${why}; envelope "pan": ${why}; the clip and its lane are unchanged`,
        }),
      );
      expect((await clipOn(EMPTY_MIDI_TRACK, "5|1")).id).toBe(id);
    });

    it("says the remote script isn't running, and changes nothing", async () => {
      const before = await clipOn(MIDI_TRACK, "9|1");
      const baseline = await lane(MIDI_TRACK, MIDI_CLIP_START + 8);

      // Makes the running script look uninstalled.
      await setConfig({ remoteScriptEnabled: false });
      await sleep(50);

      const result = await update({
        id: before.id,
        envelopes: "pan: 1|1 0.5",
      });

      expect(result).toStrictEqual(
        expect.objectContaining({
          id: before.id,
          envelopes:
            "the Producer Pal remote script isn't running, so clip automation can't be reached",
          detail: "the clip and its lane are unchanged",
        }),
      );
      await setConfig({ remoteScriptEnabled: true });
      await sleep(50);
      await expectLane(MIDI_TRACK, [[MIDI_CLIP_START + 8, baseline]]);
      expect((await clipOn(MIDI_TRACK, "9|1")).id).toBe(before.id);
    });

    it("writes an audio clip's lane and keeps its file, gain and warp markers", async () => {
      const clip = await clipOn(AUDIO_TRACK, "17|1");
      const before = await readWithoutId(clip.id as string);
      const baseline = await lane(AUDIO_TRACK, AUDIO_CLIP_START - 8);
      const spanBeats = beats(clip.arrangementLength as string);

      const result = await update({
        id: clip.id,
        envelopes: "pan: 1|1 -0.8 / 3|1 0.8",
      });

      expect(result).toStrictEqual(
        expect.objectContaining({ envelopes: 1, path: "t4[17|1]" }),
      );
      expect(result.id).not.toBe(clip.id);
      await expectLane(AUDIO_TRACK, [
        [AUDIO_CLIP_START - 4, baseline],
        [AUDIO_CLIP_START + 4, 0],
        [AUDIO_CLIP_START + 10, 0.8],
        [AUDIO_CLIP_START + spanBeats + 0.5, baseline],
      ]);
      expect(await readWithoutId(result.id)).toStrictEqual(before);
    });

    it("writes an unwarped audio clip's lane over its span and leaves it unwarped", async () => {
      // Unwarped session clips refuse envelopes; the lane is on the track.
      const id = await createUnwarpedDrumLoop(ctx.client!, "t5[3|1]");
      const clip = await clipOn(EMPTY_AUDIO_TRACK, "3|1");
      const start = 8;
      const spanBeats = beats(clip.arrangementLength as string);
      const baseline = await lane(EMPTY_AUDIO_TRACK, start - 4);

      expect(spanBeats).toBe(DRUM_LOOP_BEATS);
      expect((await readWithoutId(id)).warping).toBe(false);

      const result = await update({
        id,
        envelopes: "pan: 1|1 -0.8 / 2|1 0.8",
      });

      expect(result).toStrictEqual(
        expect.objectContaining({ envelopes: 1, path: "t5[3|1]" }),
      );
      expect(result.id).not.toBe(id);
      await expectLane(EMPTY_AUDIO_TRACK, [
        [start - 4, baseline],
        [start + 0.5, -0.8 + (0.5 / spanBeats) * 1.6],
        [start + spanBeats / 2, 0],
        [start + spanBeats - 0.5, 0.8 - (0.5 / spanBeats) * 1.6],
        [start + spanBeats + 2, baseline],
      ]);
      expect((await readWithoutId(result.id)).warping).toBe(false);
    });

    it("leaves no extra clip beside an unwarped audio clip that is off the grid", async () => {
      const id = await createUnwarpedDrumLoop(ctx.client!, "t5[3|1.71]");
      const spans = async () =>
        (await readArrangementClips(ctx.client!, EMPTY_AUDIO_TRACK)).map(
          ({ path, arrangementLength }) => ({ path, arrangementLength }),
        );
      const before = await spans();

      const result = await update({ id, envelopes: "pan: 1|1 0.5" });

      expect(result).toStrictEqual(expect.objectContaining({ envelopes: 1 }));
      expect(before).toHaveLength(1);
      expect(await spans()).toStrictEqual(before);
    });
  },
);
