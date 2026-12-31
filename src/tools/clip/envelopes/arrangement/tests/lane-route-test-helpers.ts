// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The test file must `vi.mock` node-request-v8-protocol.ts for these to work.

import { vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import {
  ENVELOPE_ROUTES,
  type ParameterInfo,
} from "#src/tools/clip/envelopes/remote-script-envelope-contract.ts";

/** An envelope the remote script lists, and what a read of it answers. */
export interface LaneEnvelope {
  device?: string;
  parameter_name?: string;
  parameter_index?: number;
  /** Over a parameter at 0 in a -1 to 1 range */
  parameter?: Partial<ParameterInfo>;
  /** Its events, a bare value one beat after the last: a ramp unless given */
  points?: Array<number | { time: number; value: number }>;
  /** More fields of the read's answer */
  read?: object;
  /** Has the read refused, left unanswered, or thrown instead */
  readFails?: "refused" | "unanswered" | "throws";
}

/**
 * Answer the envelope list and read routes for one clip. Any other route
 * succeeds.
 * @param envelopes - What the clip automates, or null for no remote script
 */
export function answerLaneRoutes(envelopes: LaneEnvelope[] | null): void {
  vi.mocked(requestNode).mockReset();
  vi.mocked(requestNode).mockImplementation((route, args) => {
    if (envelopes == null) {
      return Promise.resolve({ success: true, result: { available: false } });
    }

    if (route === ENVELOPE_ROUTES.list) {
      return answer({ envelopes: envelopes.map(listed) });
    }

    return route === ENVELOPE_ROUTES.read
      ? readAnswer(envelopes, args as Record<string, unknown>)
      : answer({});
  });
}

/**
 * @returns How many envelopes were read
 */
export function laneReads(): number {
  return vi
    .mocked(requestNode)
    .mock.calls.filter(([route]) => route === ENVELOPE_ROUTES.read).length;
}

// --- Helpers below main exports ---

/**
 * @param result - What the remote script says
 * @returns The route's answer
 */
function answer(result: unknown): ReturnType<typeof requestNode> {
  return Promise.resolve({
    success: true,
    result: { available: true, result },
  });
}

/**
 * @param envelope - The envelope
 * @returns Its entry in the list route's answer
 */
function listed(envelope: LaneEnvelope): object {
  const { points: _points, read: _read, readFails: _fails, ...rest } = envelope;

  return {
    ...rest,
    parameter: { min: -1, max: 1, value: 0, ...rest.parameter },
  };
}

/**
 * @param envelopes - What the clip automates
 * @param args - Which one the read asked for
 * @returns The read route's answer
 */
function readAnswer(
  envelopes: LaneEnvelope[],
  args: Record<string, unknown>,
): ReturnType<typeof requestNode> {
  const envelope = envelopes.find(
    ({ device, parameter_name: name, parameter_index: index }) =>
      device === args.device && (name ?? index) === args.parameter,
  );

  switch (envelope?.readFails) {
    case "throws":
      throw new Error("boom");
    case "unanswered":
      return Promise.resolve({ success: false, error: "timed out" });
    case "refused":
      return Promise.resolve({
        success: true,
        result: { available: true, error: "no such parameter" },
      });
    default:
      return answer({
        events: (envelope?.points ?? [-1, 1]).map((point, time) =>
          typeof point === "number" ? { time, value: point } : point,
        ),
        ...envelope?.read,
      });
  }
}
