// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// update-clip's `envelopes` for a line sized at what one Max message holds: one
// that just fits is written, one byte more is refused before anything is
// changed (no hosted slot is mapped for it).

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { MAX_TIMEOUT_MS } from "#src/shared/config.ts";
import { MAX_SINGLE_MESSAGE_BYTES } from "#src/shared/mcp-responses.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import { ENVELOPE_ROUTES } from "#src/tools/clip/envelopes/remote-script-envelope-contract.ts";
import {
  setupMidiClipMock,
  setupUpdateClipMocks,
} from "#src/tools/clip/update/helpers/update-clip-test-helpers.ts";
import { updateClip } from "#src/tools/clip/update/update-clip.ts";
import {
  answerAsWrapper,
  answerRoutes,
  heardOp,
  setupTrack,
  type Wrapper,
} from "./hosted-envelope-test-helpers.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

/**
 * Bars 300 and up: every point spells its time in 4 digits, so all are one size.
 * @param count - How many points
 * @param longer - How many of the first points have one more digit
 * @returns The points, as notation
 */
function points(count: number, longer = 0): string {
  return Array.from(
    { length: count },
    (_, index) => `${index + 300}|1 0.1234567891${index < longer ? "2" : ""}`,
  ).join(" / ");
}

const TOO_MANY =
  /^envelope "[^"]+": not written: 900 points are too many to send in one write \(about \d{3} fit\)$/;

/**
 * Write envelopes with the longest timeout, whose expiry has the most digits.
 * @param envelopes - The envelopes param
 * @returns The call's result
 */
function writeEnvelopes(envelopes: string): ReturnType<typeof updateClip> {
  return updateClip(
    { id: "123", envelopes },
    { deadline: Date.now() + MAX_TIMEOUT_MS },
  );
}

/** The write route's calls so far. */
function writes(): unknown[][] {
  return vi
    .mocked(requestNode)
    .mock.calls.filter(([route]) => route === ENVELOPE_ROUTES.write);
}

/**
 * Find the most points one write to the target takes, from what a real write
 * sends: its request, with as many of its points as still fit.
 * @param target - The target, already placed so the request is its real one
 * @returns How many points fit, and how many bytes are left over
 */
async function mostThatFit(
  target: string,
): Promise<{ fit: number; spare: number }> {
  await writeEnvelopes(`${target}: ${points(300)}`);

  const [[route, args]] = writes() as [[string, { points: unknown[] }]];
  const all = Array.from({ length: 900 }, () => args.points[0]);
  const size = (count: number): number =>
    JSON.stringify({ route, args: { ...args, points: all.slice(0, count) } })
      .length;
  let fit = 0;

  while (size(fit + 1) <= MAX_SINGLE_MESSAGE_BYTES) {
    fit += 1;
  }

  return { fit, spare: MAX_SINGLE_MESSAGE_BYTES - size(fit) };
}

/**
 * Write a line that just fits, then one a byte over, to another target.
 * @param target - The target that just fits
 * @param over - The target the over-sized line goes to
 * @returns The two results
 */
async function fitThenOver(target: string, over: string) {
  const { fit, spare } = await mostThatFit(target);

  vi.mocked(requestNode).mockClear();

  const written = await writeEnvelopes(`${target}: ${points(fit, spare)}`);
  const sent = writes().length;
  const refused = await writeEnvelopes(`${over}: ${points(fit, spare + 1)}`);

  return { fit, written, sent, refused, sentAfter: writes().length };
}

/** What the clip's entry says of a line one byte over. */
function tooMany(target: string, fit: number): string {
  return `envelope "${target}": not written: ${fit} points are too many to send in one write (about ${fit - 1} fit)`;
}

describe("updateClip - an envelope line at the size of one Max message", () => {
  beforeEach(() => {
    clearMockRegistry();
    setupMidiClipMock(setupUpdateClipMocks().clip123);
    answerRoutes();
  });

  it("writes a line that just fits on a native param, and refuses a byte more", async () => {
    const run = await fitThenOver("volume", "volume");

    expect(run.written).toStrictEqual(
      expect.objectContaining({ envelopes: 1 }),
    );
    expect([run.sent, run.sentAfter]).toStrictEqual([1, 1]);
    expect(run.refused).toStrictEqual(
      expect.objectContaining({
        envelopes: 0,
        detail: tooMany("volume", run.fit),
      }),
    );
  });

  describe("on a hosted param", () => {
    let wrapper: Wrapper;

    beforeEach(() => {
      setupTrack();
      wrapper = answerAsWrapper();
    });

    it("writes a line that just fits, and refuses a byte more with nothing mapped", async () => {
      const run = await fitThenOver("t0/d0/h206", "t0/d0/h207");

      // Same-size requests: the first param takes slot 1, the second would take 2.
      expect(run.written).toStrictEqual(
        expect.objectContaining({ envelopes: 1 }),
      );
      expect([run.sent, run.sentAfter]).toStrictEqual([1, 1]);
      expect(heardOp(wrapper, "map")).toHaveLength(1);
      expect(run.refused).toStrictEqual(
        expect.objectContaining({
          envelopes: 0,
          detail: tooMany("t0/d0/h207", run.fit),
        }),
      );
    });

    it.each(["t0/d0/h206", "t0/d0/Cutoff"])(
      "maps no slot for a too-large line on %s",
      async (target) => {
        wrapper.lookup = () => ({
          success: true,
          matches: [{ index: 206, name: "Cutoff" }],
        });

        const result = await updateClip({
          id: "123",
          envelopes: `${target}: ${points(900)}`,
        });

        expect(heardOp(wrapper, "map")).toStrictEqual([]);
        expect(writes()).toStrictEqual([]);
        expect(result).toStrictEqual(
          expect.objectContaining({
            envelopes: 0,
            detail: expect.stringMatching(TOO_MANY) as string,
          }),
        );
      },
    );
  });

  it.each([
    ["a wrapper whose slots can't be read", {}, undefined],
    [
      "a mapped slot the wrapper lists no parameter for",
      { skipSlots: [2] },
      [{ slot: 2, index: 206, name: "Cutoff" }],
    ],
    ["a wrapper with no slot parameters", { skipSlots: [1, 2, 3, 4] }, []],
  ])(
    "still refuses a too-large line, mapping nothing, for %s",
    async (_name, track, mapped) => {
      setupTrack(track);

      const own = answerAsWrapper(mapped);

      if (mapped == null) {
        own.slots = () => ({ success: false, error: "no slots" });
      }

      const result = await updateClip({
        id: "123",
        envelopes: `t0/d0/h206: ${points(900)}`,
      });

      expect(heardOp(own, "map")).toStrictEqual([]);
      expect(writes()).toStrictEqual([]);
      expect(result).toStrictEqual(
        expect.objectContaining({
          detail: expect.stringMatching(TOO_MANY) as string,
        }),
      );
    },
  );
});
