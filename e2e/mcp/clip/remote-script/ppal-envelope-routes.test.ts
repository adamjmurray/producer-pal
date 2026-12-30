// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for the remote script's envelope routes called directly: reading a
 * range given in the query string, clearing every envelope on a clip, refusing
 * the main track and a return track with no clip there, and skipping a change
 * whose expiry has run out. Also reads and clears a clip's envelopes on a track
 * with a MIDI Effect Rack, whose chains have no volume or pan to look at.
 *
 * Uses: e2e-test-set — t8 is the empty MIDI track; t2 has a MIDI Effect Rack
 * (d0) ahead of a Drift (d1).
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- clip/remote-script/ppal-envelope-routes
 */
import { resolveRemoteScriptPort } from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import { describe, expect, it } from "vitest";
import { EMPTY_MIDI_TRACK } from "../../e2e-test-set.ts";
import {
  type ReadClipResult,
  setupMcpTestContext,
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
  postEnvelopeRoute,
  settledTool,
} from "../helpers/envelope-route-test-helpers.ts";
import { createClipInSlot } from "../helpers/ppal-clip-transforms-test-helpers.ts";

const TRACK = `t${String(EMPTY_MIDI_TRACK)}`;

describe.skipIf(!REMOTE_SCRIPT_E2E)("remote script envelope routes", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext();

  skipBeforeLive(ctx, "12.4", ENVELOPE_WRITE_NEEDS);

  /**
   * A 1-bar clip in the first slot of the empty MIDI track, with a volume
   * envelope.
   */
  async function clipWithVolumeEnvelope(): Promise<void> {
    await createClipInSlot(ctx, `${TRACK}/s0`, {
      notes: "C3 1|1",
      length: "1bar",
    });

    const written = await postEnvelopeRoute("write", {
      track: TRACK,
      slot: 0,
      parameter: "volume",
      points: [
        { time: 0, value: 0.5 },
        { time: 2, value: 0.9 },
      ],
    });

    expect(written.status).toBe(200);
  }

  it("reads a range given as query-string params", async () => {
    await clipWithVolumeEnvelope();

    const port = String(await resolveRemoteScriptPort());
    const query = new URLSearchParams({
      track: TRACK,
      slot: "0",
      parameter: "volume",
      from: "1.5",
      to: "4",
    });
    const response = await fetch(
      `http://127.0.0.1:${port}/envelope/read?${String(query)}`,
      { method: "POST" },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual(
      expect.objectContaining({ exists: true, from: 1.5, to: 4 }),
    );
  });

  it("clears every envelope with no parameter, and says nothing remains", async () => {
    await clipWithVolumeEnvelope();

    const cleared = await postEnvelopeRoute("clear", {
      track: TRACK,
      slot: 0,
    });

    expect(cleared).toStrictEqual({
      status: 200,
      body: { cleared: true, all: true, remaining: false },
    });
    expect(
      (await postEnvelopeRoute("list", { track: TRACK, slot: 0 })).body,
    ).toStrictEqual({ envelopes: [] });
  });

  it("does not claim a clear when the clip had no envelopes to remove", async () => {
    await createClipInSlot(ctx, `${TRACK}/s0`, {
      notes: "C3 1|1",
      length: "1bar",
    });

    expect(
      await postEnvelopeRoute("clear", { track: TRACK, slot: 0 }),
    ).toStrictEqual({
      status: 200,
      body: { cleared: false, all: true, remaining: false },
    });
  });

  it("skips a write and a clear whose expiry has run out, changing nothing", async () => {
    await clipWithVolumeEnvelope();

    const target = { track: TRACK, slot: 0, parameter: "volume" };
    const before = (await postEnvelopeRoute("read", target)).body;

    for (const [route, extra] of [
      ["write", { points: [{ time: 0, value: 0.1 }] }],
      ["clear", {}],
    ] as const) {
      const skipped = await postEnvelopeRoute(route, {
        ...target,
        ...extra,
        expires_in_ms: 0,
      });

      expect(skipped.status).toBe(504);
      expect(skipped.body.error).toMatch(/expired before Live ran it/);
      expect(skipped.body.started).toBeUndefined();
    }

    expect((await postEnvelopeRoute("read", target)).body).toStrictEqual(
      before,
    );
  });

  it("refuses the main track, which has no clips", async () => {
    for (const route of ["list", "write", "clear"] as const) {
      const refused = await postEnvelopeRoute(route, {
        track: "mt",
        slot: 0,
        parameter: "volume",
        points: [{ time: 0, value: 0.5 }],
      });

      expect(refused.status).toBe(400);
      expect(refused.body.error).toBe(
        "track must be t0, t1... or rt0, rt1... (the main track has no clips)",
      );
    }
  });

  it("refuses a return track that holds no clip there", async () => {
    // Live 12 has no return-track slots at all (400); Live 13's are empty (404).
    for (const route of ["list", "write", "clear"] as const) {
      const refused = await postEnvelopeRoute(route, {
        track: "rt0",
        slot: 0,
        parameter: "volume",
        points: [{ time: 0, value: 0.5 }],
      });

      expect([400, 404]).toContain(refused.status);
      expect(refused.body.error).toMatch(
        /no clip slots|slot 0 is empty|no slot 0/,
      );
    }
  });

  describe("on a track with a MIDI Effect Rack", () => {
    const RACK_TRACK = "t2";

    /** After the rack, so a search for its envelope has to pass the chains. */
    const DRIFT = `${RACK_TRACK}/d1`;

    /**
     * A clip in the track's empty second slot, with one envelope on the Drift.
     * @returns The clip's id
     */
    async function clipWithDriftEnvelope(): Promise<string> {
      const id = await createClipInSlot(ctx, `${RACK_TRACK}/s1`, {
        notes: "C3 1|1",
        length: "1bar",
      });

      expect(await updateEnvelopes(id, `${DRIFT}/Device On: 1|1 1`)).toBe(1);

      return id;
    }

    /**
     * Write a clip's envelopes with ppal-update-clip.
     * @param id - The clip to write
     * @param envelopes - The `envelopes` param
     * @returns How many envelopes it reports written
     */
    async function updateEnvelopes(
      id: string,
      envelopes: string,
    ): Promise<unknown> {
      return (
        await settledTool<UpdateClipResult>(ctx.client!, "ppal-update-clip", {
          id,
          envelopes,
        })
      ).envelopes;
    }

    /**
     * Read a clip's envelopes with ppal-read-clip.
     * @param id - The clip to read
     * @returns Whatever its `envelopes` came back as
     */
    async function readEnvelopes(
      id: string,
    ): Promise<ReadClipResult["envelopes"]> {
      return (
        await settledTool<ReadClipResult>(ctx.client!, "ppal-read-clip", {
          id,
          include: ["envelopes"],
        })
      ).envelopes;
    }

    it("lists an envelope past the rack's chains, and clears it by name", async () => {
      const id = await clipWithDriftEnvelope();

      expect(await readEnvelopes(id)).toStrictEqual([
        expect.objectContaining({
          device: DRIFT,
          events: expect.stringMatching(/^1\|1 1/) as string,
        }),
      ]);

      expect(await updateEnvelopes(id, `${DRIFT}/Device On:`)).toBe(1);
      expect(await readEnvelopes(id)).toStrictEqual([]);
    });

    it("clears every envelope at once", async () => {
      const id = await clipWithDriftEnvelope();

      expect(
        await postEnvelopeRoute("clear", { track: RACK_TRACK, slot: 1 }),
      ).toStrictEqual({
        status: 200,
        body: { cleared: true, all: true, remaining: false },
      });
      expect(await readEnvelopes(id)).toStrictEqual([]);
    });
  });
});
