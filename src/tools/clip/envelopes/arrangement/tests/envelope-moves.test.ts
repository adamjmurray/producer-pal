// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  type BeatSpan,
  envelopeMoves,
} from "#src/tools/clip/envelopes/arrangement/envelope-moves.ts";
import { type EnvelopeReadResult } from "#src/tools/clip/envelopes/remote-script-envelope-contract.ts";

/**
 * @param points - Each event's time and value
 * @param spans - The parts of the clip that play
 * @param truncated - Whether the read left events out
 * @returns Whether the envelope leaves 0 there
 */
function moves(
  points: Array<[time: number, value: number]>,
  spans: BeatSpan[],
  truncated = false,
): boolean | null {
  return envelopeMoves(
    {
      events: points.map(([time, value]) => ({ time, value })),
      truncated,
    } as EnvelopeReadResult,
    { value: 0, tolerance: 0.0001 },
    spans,
  );
}

const CLIP = [{ from: 0, to: 16 }];

describe("envelopeMoves", () => {
  it.each<[string, Array<[number, number]>, boolean]>([
    ["one point on the value", [[0, 0]], false],
    ["one point off it", [[0, 0.5]], true],
    [
      "a ramp from the clip's end on",
      [
        [0, 0],
        [16, 0],
        [20, 1],
      ],
      false,
    ],
    [
      "a ramp that starts inside and ends past the end",
      [
        [0, 0],
        [12, 0],
        [20, 1],
      ],
      true,
    ],
    [
      "a ramp whose only inside point is on the value",
      [
        [0, 0],
        [20, 1],
      ],
      true,
    ],
    [
      "a jump on the clip's end",
      [
        [0, 0],
        [16, 0],
        [16, 1],
      ],
      false,
    ],
    [
      "a jump inside",
      [
        [0, 0],
        [8, 0],
        [8, 1],
        [20, 1],
      ],
      true,
    ],
    [
      "a jump back at the start",
      [
        [0, 1],
        [0, 0],
      ],
      false,
    ],
    ["a first point past the end, off the value", [[20, 1]], true],
  ])("judges %s", (_name, points, expected) => {
    expect(moves(points, CLIP)).toBe(expected);
  });

  it("looks only at the parts that play", () => {
    // Off the value from beat 4 to 8 only
    const points: Array<[number, number]> = [
      [4, 0],
      [4, 1],
      [8, 1],
      [8, 0],
    ];

    expect(
      moves(points, [
        { from: 0, to: 4 },
        { from: 8, to: 12 },
      ]),
    ).toBe(false);
    expect(
      moves(points, [
        { from: 0, to: 4 },
        { from: 6, to: 12 },
      ]),
    ).toBe(true);
  });

  it.each<[string, Array<[number, number]>, boolean]>([
    [
      "a ramp that starts before it and ends inside",
      [
        [0, 1],
        [6, 0],
      ],
      true,
    ],
    [
      "a ramp across it with both ends off the value",
      [
        [0, 1],
        [12, -1],
      ],
      true,
    ],
    ["a lone point before it, off the value", [[1, 1]], true],
    [
      "a jump away at its start",
      [
        [0, 0],
        [4, 0],
        [4, 1],
      ],
      true,
    ],
  ])("judges %s, for a part that starts later", (_name, points, expected) => {
    expect(moves(points, [{ from: 4, to: 8 }])).toBe(expected);
  });

  it("looks at the whole envelope when the parts aren't known", () => {
    expect(
      moves(
        [
          [0, 0],
          [16, 0],
          [20, 1],
        ],
        [],
      ),
    ).toBe(true);
    expect(
      moves(
        [
          [0, 0],
          [16, 0],
        ],
        [],
      ),
    ).toBe(false);
  });

  it("settles a cut-off read only when its events reach the end of what plays", () => {
    expect(
      moves(
        [
          [0, 0],
          [16, 0],
        ],
        CLIP,
        true,
      ),
    ).toBe(false);
    expect(
      moves(
        [
          [0, 0],
          [8, 0],
        ],
        CLIP,
        true,
      ),
    ).toBeNull();
    expect(
      moves(
        [
          [0, 0],
          [8, 1],
        ],
        CLIP,
        true,
      ),
    ).toBe(true);
  });

  it("can't say when a cut-off read ends off the value before what plays", () => {
    const points: Array<[number, number]> = [
      [0, 0],
      [1, 0],
      [1, 1],
    ];

    expect(moves(points, [{ from: 4, to: 8 }], true)).toBeNull();
    expect(moves(points, [{ from: 4, to: 8 }])).toBe(true);
  });

  it("can't say without events", () => {
    expect(moves([], CLIP)).toBeNull();
  });
});
