// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import * as maxConsole from "#src/shared/max/v8-max-console.ts";
import {
  type ClipDestinations,
  resolveClipDestinations,
  warnInapplicableClipParams,
} from "#src/tools/actions/duplicate/helpers/clip/clip-destinations.ts";

/**
 * The resolved shape for a session destination.
 * @param slots - The clip slots the copies go to
 * @returns A ClipDestinations to compare against
 */
function sessionResult(slots: ClipDestinations["slots"]): ClipDestinations {
  return {
    destination: "session",
    slots,
    arrangementTargets: [],
    arrangementPositions: [],
    arrangementRefusals: [],
  };
}

/**
 * The resolved shape for an arrangement destination.
 * @param arrangementTargets - The tracks and lanes the copies go to
 * @param arrangementPositions - The position each target's own path named
 * @param arrangementRefusals - The entry each unusable destination keeps
 * @returns A ClipDestinations to compare against
 */
function arrangementResult(
  arrangementTargets: ClipDestinations["arrangementTargets"],
  arrangementPositions: ClipDestinations["arrangementPositions"],
  arrangementRefusals: ClipDestinations["arrangementRefusals"] = arrangementTargets.map(
    () => null,
  ),
): ClipDestinations {
  return {
    destination: "arrangement",
    slots: [],
    arrangementTargets,
    arrangementPositions,
    arrangementRefusals,
  };
}

/**
 * The entry a clip slot named in an arrangement toPath contributes.
 * @param trackIndex - The slot's track
 * @param sceneIndex - The slot's scene
 * @returns The skip entry to compare against
 */
function slotRefusal(trackIndex: number, sceneIndex: number) {
  return {
    path: `t${trackIndex}/s${sceneIndex}`,
    ok: false as const,
    detail:
      "a clip slot can't take an arrangement copy; " +
      `name a track's arrangement instead, as "t${trackIndex}[5|1]"`,
  };
}

describe("resolveClipDestinations", () => {
  describe("session destinations", () => {
    it("reads slots off toPath", () => {
      expect(
        resolveClipDestinations("t2/s1,t3/s0", undefined, null),
      ).toStrictEqual(
        sessionResult([
          { trackIndex: 2, sceneIndex: 1 },
          { trackIndex: 3, sceneIndex: 0 },
        ]),
      );
    });

    it("still reads the deprecated toSlot", () => {
      expect(
        resolveClipDestinations(undefined, "2/1, 3/0", null),
      ).toStrictEqual(
        sessionResult([
          { trackIndex: 2, sceneIndex: 1 },
          { trackIndex: 3, sceneIndex: 0 },
        ]),
      );
    });

    // A toSlot that names nothing reads as unset, so the caller is told what to
    // send — under the param they should be using, not the deprecated one.
    it("reads a toSlot that names no slot as omitted, and says so", () => {
      const warn = vi.spyOn(maxConsole, "emitWarning");

      expect(() => resolveClipDestinations(undefined, ",", null)).toThrow(
        "clip requires toPath",
      );
      expect(warn).toHaveBeenCalledWith('toSlot "," names nothing');
    });

    // z.coerce.string() turns a JSON null into "null" before we see it, so a
    // caller unsetting toSlot must not read as naming a second destination.
    it("reads a coerced null alongside a real toPath as omitted", () => {
      expect(resolveClipDestinations("t2/s1", "null", null)).toStrictEqual(
        sessionResult([{ trackIndex: 2, sceneIndex: 1 }]),
      );
    });

    // The conflict check asks whether both params named a destination. A toSlot
    // of "," named none, so honoring toPath is not picking between two.
    it("honors toPath when toSlot names nothing", () => {
      expect(resolveClipDestinations("t2/s1", ",", null)).toStrictEqual(
        sessionResult([{ trackIndex: 2, sceneIndex: 1 }]),
      );
    });

    // A blank param names nothing, so it reads as omitted — which is what lets
    // toSlot: "" alongside a real toPath still honor the toPath.
    it("reads a blank destination param as omitted", () => {
      expect(() => resolveClipDestinations(undefined, "  ", null)).toThrow(
        "clip requires toPath",
      );

      expect(resolveClipDestinations("t2/s1", "  ", null)).toStrictEqual(
        sessionResult([{ trackIndex: 2, sceneIndex: 1 }]),
      );
    });
  });

  describe("arrangement destinations", () => {
    it("reads tracks off toPath", () => {
      expect(
        resolveClipDestinations("t2,t3", undefined, "arrangementStart"),
      ).toStrictEqual(
        arrangementResult(
          [
            { trackIndex: 2, takeLane: null },
            { trackIndex: 3, takeLane: null },
          ],
          [null, null],
        ),
      );
    });

    it("leaves the track list empty when toPath is omitted", () => {
      // Empty means the source clip's own track, resolved later against the clip.
      expect(
        resolveClipDestinations(undefined, undefined, "arrangementStart"),
      ).toStrictEqual(arrangementResult([], []));
    });

    // toPath is where the copy goes; arrangementStart only says where on a
    // track. With no track named, the position has nothing to apply to.
    // The warning names whichever param the positions came in.
    it.each(["arrangementStart", "locator"])(
      "drops a %s position when toPath names only clip slots",
      (startParam) => {
        const warnSpy = vi.spyOn(maxConsole, "emitWarning");

        expect(
          resolveClipDestinations("t2/s1", undefined, startParam),
        ).toStrictEqual(sessionResult([{ trackIndex: 2, sceneIndex: 1 }]));
        expect(warnSpy).toHaveBeenCalledWith(
          expect.stringContaining(`${startParam} ignored`),
        );
      },
    );

    // The dropped slot stays in the list as a null. Name and color are counted
    // per requested destination, so removing it would hand the track the first
    // name — and a two-entry list collapsing to one stops splitting at all.
    // The slot keeps its place with the entry it will contribute: nothing warns,
    // because that entry says it.
    it("drops the clip slots when toPath also names a track", () => {
      const warnSpy = vi.spyOn(maxConsole, "emitWarning");

      expect(
        resolveClipDestinations("t2/s1,t3", undefined, "arrangementStart"),
      ).toStrictEqual(
        arrangementResult(
          [null, { trackIndex: 3, takeLane: null }],
          [null, null],
          [slotRefusal(2, 1), null],
        ),
      );
      expect(warnSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('toPath "t2/s1" ignored'),
      );
    });

    // Another source's share holds the arrangement entry, so this slot-only
    // share is refused on its own entry, just as in one source's mixed list.
    it("refuses a slot-only share when the call names the arrangement", () => {
      const warnSpy = vi.spyOn(maxConsole, "emitWarning");

      expect(
        resolveClipDestinations("t2/s1", undefined, "arrangementStart", {
          arrangement: true,
          position: true,
        }),
      ).toStrictEqual(arrangementResult([null], [null], [slotRefusal(2, 1)]));
      expect(warnSpy).not.toHaveBeenCalled();
    });

    // Another source's share carries a position, so this track needs its own.
    it("refuses a track share with no position beside a positioned one", () => {
      expect(() =>
        resolveClipDestinations("t2", undefined, "arrangementStart", {
          arrangement: true,
          position: true,
        }),
      ).toThrow('toPath "t2" names no position; add one, as "t2[5|1]"');
    });

    // The dropped slot keeps its place as a null, so the two lane entries stay
    // where the caller wrote them.
    it("keeps both lane entries when a dropped slot shares the list", () => {
      vi.spyOn(maxConsole, "emitWarning");

      expect(
        resolveClipDestinations(
          "t2/s1,t3/l0,t3/l0",
          undefined,
          "arrangementStart",
        ),
      ).toStrictEqual(
        arrangementResult(
          [
            null,
            { trackIndex: 3, takeLane: 0 },
            { trackIndex: 3, takeLane: 0 },
          ],
          [null, null, null],
          [slotRefusal(2, 1), null, null],
        ),
      );
    });

    // Warn, don't throw: the same conflict on toPath drops the weaker of the
    // two, and toSlot shouldn't be the harsher spelling of the same mistake.
    it("drops the arrangement position when the deprecated toSlot names a slot", () => {
      const warnSpy = vi.spyOn(maxConsole, "emitWarning");

      expect(
        resolveClipDestinations(undefined, "2/1", "arrangementStart"),
      ).toStrictEqual(sessionResult([{ trackIndex: 2, sceneIndex: 1 }]));
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          "arrangementStart ignored: toSlot names a clip slot",
        ),
      );
    });

    // The mirror case. Nothing names a clip slot, so arrangementStart is the
    // only destination left and it carries the call — where this used to refuse
    // the copy and ask for the deprecated param.
    it("honors the arrangement position when toSlot names nothing", () => {
      const warnSpy = vi.spyOn(maxConsole, "emitWarning");

      expect(
        resolveClipDestinations(undefined, ",", "arrangementStart"),
      ).toStrictEqual(arrangementResult([], []));
      expect(warnSpy).toHaveBeenCalledWith('toSlot "," names nothing');
    });
  });

  it("refuses toPath sent with the deprecated toSlot", () => {
    // Honoring one and dropping the other is the silent-destination bug toPath
    // exists to end, so neither wins.
    expect(() => resolveClipDestinations("t2/s1", "3/0", null)).toThrow(
      "toPath names the destination on its own - don't send toSlot with it (toSlot is deprecated)",
    );
  });

  it("names both possibilities for a bare track with no position", () => {
    expect(() => resolveClipDestinations("t2", undefined, null)).toThrow(
      /"t2" names a track but not a spot on it.*a position for its arrangement, as "t2\[5\|1\]".*"t2\/s<scene>" for a clip slot/s,
    );
  });

  it("throws when nothing names a destination", () => {
    expect(() => resolveClipDestinations(undefined, undefined, null)).toThrow(
      'clip requires toPath — "t0/s1" for a clip slot, "t2[5|1]" for the arrangement',
    );
  });

  it("rejects a destination no clip can occupy", () => {
    expect(() =>
      resolveClipDestinations("t1/d0", undefined, "arrangementStart"),
    ).toThrow(/clips go to a track \("t0"\), a take lane on it/);
    expect(() =>
      resolveClipDestinations("mt", undefined, "arrangementStart"),
    ).toThrow(/clips go to a track \("t0"\), a take lane on it/);
  });
});

describe("warnInapplicableClipParams", () => {
  const session = resolveClipDestinations("t2/s1", undefined, null);
  const arrangement = resolveClipDestinations(
    "t2",
    undefined,
    "arrangementStart",
  );

  it("warns that a session copy ignores arrangementLength", () => {
    const warnSpy = vi.spyOn(maxConsole, "emitWarning");

    warnInapplicableClipParams(session, "4bar");

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("arrangementLength ignored"),
    );
  });

  it("warns that a session copy ignores sourceStart", () => {
    const warnSpy = vi.spyOn(maxConsole, "emitWarning");

    warnInapplicableClipParams(session, undefined, "3|1");

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("sourceStart ignored"),
    );
  });

  it("says nothing for params the copy actually uses", () => {
    const warnSpy = vi.spyOn(maxConsole, "emitWarning");

    warnInapplicableClipParams(arrangement, "4bar", "3|1");
    warnInapplicableClipParams(session, undefined);

    expect(warnSpy).not.toHaveBeenCalled();
  });
});
