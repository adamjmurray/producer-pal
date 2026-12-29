// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live drops other tracks' routings to a track it removes. The entry names them,
// with the values that set them again on the new track.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { type PathLike, livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type RegisteredMockObject,
  clearMockRegistry,
  deleteMockObject,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { type DependentRouting } from "#src/tools/shared/remote-script/device-conversions/device-conversions-contract.ts";
import { updateTrack } from "../../update-track.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const REMOVED =
  "the track had no clips, so Live removed it: its devices, name, mixer, routing and monitoring are on the new track";
const TRACK = String(livePath.track(5));
const COMPRESSOR = String(livePath.track(6).device(1));

type Side = DependentRouting["routing"];

/** Put a track or device on a routing type and channel. */
function routeTo(
  object: RegisteredMockObject,
  side: Side,
  type: string,
  channel: string,
): void {
  for (const [property, name] of [
    [`${side}_type`, type],
    [`${side}_channel`, channel],
  ] as const) {
    object.properties[property] = [
      JSON.stringify({ [property]: { display_name: name, identifier: 1 } }),
    ];
  }
}

/** Offer a track or device only these routing types. */
function offer(
  object: RegisteredMockObject,
  side: Side,
  ...names: string[]
): void {
  const property = `available_${side}_types`;

  object.properties[property] = [
    JSON.stringify({
      [property]: names.map((name, identifier) => ({
        display_name: name,
        identifier,
      })),
    }),
  ];
}

/** What the remote script says about a routing on "Pre FX" of the source. */
function was(path: string, routing: Side = "input_routing"): DependentRouting {
  return { path, routing, channel: "Pre FX" };
}

describe("updateTrack - convert, tracks routed to a removed source", () => {
  let other: RegisteredMockObject;
  let compressor: RegisteredMockObject;

  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
    registerMockObject("src", { path: livePath.track(0) });
    other = registerMockObject("other", { path: livePath.track(5) });
    compressor = registerMockObject("comp", {
      path: livePath.track(6).device(1),
    });
  });

  /**
   * Convert the source, and give what the entry says after the usual detail.
   * @param dependents - What the remote script says about the other tracks
   * @param rest - What else it says
   * @returns The rest of the detail
   */
  async function convert(
    dependents: DependentRouting[] | undefined,
    rest: object = {},
  ): Promise<string> {
    vi.mocked(requestNode).mockImplementationOnce((async () => {
      registerMockObject("kit", {
        path: livePath.track(0),
        properties: { name: "Kit" },
      });

      return {
        success: true,
        result: {
          available: true,
          result: {
            track_index: 0,
            source_removed: true,
            not_carried: [],
            automation_lost: false,
            ...(dependents && { dependent_routings: dependents }),
            ...rest,
          },
        },
      };
    }) as unknown as typeof requestNode);

    const entry = await updateTrack({ id: "src", convert: "drum-rack" });
    const { detail } = entry as { detail: string };

    expect(detail.startsWith(REMOVED)).toBe(true);

    return detail.slice(REMOVED.length);
  }

  it("says nothing of a routing Live kept: the new track, on the old channel", async () => {
    routeTo(other, "input_routing", "Kit", "Pre FX");
    routeTo(compressor, "input_routing", "Kit", "Pre FX");

    expect(await convert([was(TRACK), was(COMPRESSOR)])).toBe("");
  });

  it("names the channel alone when only that changed", async () => {
    routeTo(other, "input_routing", "Kit", "Post FX");

    expect(await convert([was(TRACK)])).toBe(
      '; routing lost on other tracks, to set again: t5 (id other) inputRoutingChannel "Pre FX"',
    );
  });

  it("names the type and channel of a track that isn't on the new one", async () => {
    routeTo(other, "output_routing", "Main", "Track In");

    expect(await convert([was(TRACK, "output_routing")])).toBe(
      '; routing lost on other tracks, to set again: t5 (id other) outputRoutingType "Kit" and outputRoutingChannel "Pre FX"',
    );
  });

  it("names a Compressor's sidechain by its own params", async () => {
    routeTo(compressor, "input_routing", "Kit", "Post FX");
    expect(await convert([was(COMPRESSOR)])).toBe(
      '; routing lost on other tracks, to set again: t6/d1 (id comp) sidechainChannel "Pre FX"',
    );

    routeTo(compressor, "input_routing", "No Input", "");
    registerMockObject("src", { path: livePath.track(0) });
    expect(await convert([was(COMPRESSOR)])).toBe(
      '; routing lost on other tracks, to set again: t6/d1 (id comp) sidechainSourceTrackId "kit" and sidechainChannel "Pre FX"',
    );
  });

  it("names each one lost, after what the new track itself lost", async () => {
    routeTo(other, "input_routing", "Kit", "Post FX");
    routeTo(other, "output_routing", "Main", "");

    expect(
      await convert([was(TRACK), was(TRACK, "output_routing")], {
        not_carried: ["volume"],
        routing_channels: { input_routing_channel: "Ch. 3" },
        automation_lost: true,
      }),
    ).toBe(
      ', except gainDb, inputRoutingChannel "Ch. 3"; its mixer automation is gone; routing lost on other tracks, to set again: t5 (id other) inputRoutingChannel "Pre FX", t5 (id other) outputRoutingType "Kit" and outputRoutingChannel "Pre FX"',
    );
  });

  it("names no channel where the routing had none", async () => {
    routeTo(other, "input_routing", "Kit", "Post FX");
    expect(await convert([{ ...was(TRACK), channel: null }])).toBe("");

    routeTo(other, "input_routing", "No Input", "");
    registerMockObject("src", { path: livePath.track(0) });
    expect(await convert([{ ...was(TRACK), channel: null }])).toBe(
      '; routing lost on other tracks, to set again: t5 (id other) inputRoutingType "Kit"',
    );
  });

  it("says nothing of a track that is gone by then", async () => {
    mockNonExistentObjects();

    expect(await convert([was(String(livePath.track(9)))])).toBe("");
  });

  it("says nothing of other tracks when an older remote script doesn't", async () => {
    expect(await convert(undefined)).toBe("");
  });

  it("only reads the other tracks, so it adds no undo step", async () => {
    await convert([was(TRACK), was(COMPRESSOR)]);

    expect(other.set).not.toHaveBeenCalled();
    expect(compressor.set).not.toHaveBeenCalled();
  });

  it("doesn't ask for a type the new track can't be", async () => {
    routeTo(other, "output_routing", "Main", "Track In");
    offer(other, "output_routing", "Main", "Bus");
    routeTo(compressor, "input_routing", "No Input", "");
    offer(compressor, "input_routing", "No Input", "Kit");

    expect(await convert([was(TRACK, "output_routing"), was(COMPRESSOR)])).toBe(
      '; routing lost on other tracks, to set again: t6/d1 (id comp) sidechainSourceTrackId "kit" and sidechainChannel "Pre FX"; routing lost on other tracks, which the new track can\'t take: t5 (id other) outputRoutingType',
    );
  });

  it("names the first 8 and counts the rest", async () => {
    const many = Array.from({ length: 10 }, (_, index) => {
      const path = livePath.track(10 + index);

      registerMockObject(`many-${index}`, { path });

      return { ...was(String(path)), channel: null };
    });
    const detail = await convert(many);

    expect(detail).toContain(
      't17 (id many-7) inputRoutingType "Kit", and 2 more',
    );
    expect(detail).not.toContain("many-8");
  });

  it("keeps the entry when the other tracks can't be looked at", async () => {
    other.get.mockImplementation(() => {
      throw new Error("no");
    });

    // The type counts as lost, and then what it offers can't be read.
    expect(await convert([was(TRACK)])).toBe(
      "; other tracks that were routed to it may have lost that routing",
    );
  });

  it("keeps the entry when the remote script's answer can't be read", async () => {
    expect(
      await convert([{ routing: "input_routing" } as DependentRouting]),
    ).toBe("; other tracks that were routed to it may have lost that routing");
  });

  describe("with several targets", () => {
    /**
     * Queue Live's answers: what each conversion changes in the Set, and what
     * the remote script says.
     * @param steps - One per conversion
     */
    function conversions(
      ...steps: Array<{
        change: () => void;
        index: number;
        removed: boolean;
        dependents?: DependentRouting[];
      }>
    ): void {
      for (const { change, index, removed, dependents } of steps) {
        vi.mocked(requestNode).mockImplementationOnce((async () => {
          change();

          return {
            success: true,
            result: {
              available: true,
              result: {
                track_index: index,
                source_removed: removed,
                ...(removed && {
                  not_carried: [],
                  automation_lost: false,
                  dependent_routings: dependents ?? [],
                }),
              },
            },
          };
        }) as unknown as typeof requestNode);
      }
    }

    /**
     * What a conversion leaves in the Set. The mocks close the gap a deleted
     * track leaves, so everything the test reads is put where Live has it.
     * @param gone - The ids Live deletes
     * @param now - Where the rest is, by id
     */
    function becomes(gone: string[], now: Record<string, PathLike>): void {
      for (const id of gone) {
        deleteMockObject(id);
      }

      for (const [id, path] of Object.entries(now)) {
        offer(
          registerMockObject(id, { path, properties: { name: "Kit" } }),
          "input_routing",
          "All Ins",
          "Kit",
        );
      }
    }

    /** Live replaces "src" with "kit", at t0. */
    const replacesSource = {
      change: (): void =>
        becomes(["src"], {
          kit: livePath.track(0),
          other: TRACK,
          bass: livePath.track(6),
          comp: COMPRESSOR,
        }),
      index: 0,
      removed: true,
    };

    /**
     * Convert several tracks, and give each entry's detail.
     * @param id - The tracks
     * @param rest - What else to ask
     * @returns The details
     */
    async function details(
      id: string,
      rest: object = {},
    ): Promise<Array<string | undefined>> {
      const entries = await updateTrack({ id, ...rest, convert: "drum-rack" });

      return (entries as Array<{ detail?: string }>).map(
        ({ detail }) => detail,
      );
    }

    it("names a track where a later conversion moved it", async () => {
      registerMockObject("kept", { path: livePath.track(1) });
      conversions(
        { ...replacesSource, dependents: [was(TRACK)] },
        {
          change: () =>
            becomes([], { kit2: livePath.track(2), other: livePath.track(6) }),
          index: 2,
          removed: false,
        },
      );

      expect(await details("src,kept")).toStrictEqual([
        `${REMOVED}; routing lost on other tracks, to set again: t6 (id other) inputRoutingType "Kit" and inputRoutingChannel "Pre FX"`,
        undefined,
      ]);
    });

    /** Live replaces "other" with "kit2", at t5. */
    const replacesOther = {
      change: (): void => becomes(["other"], { kit2: livePath.track(5) }),
      index: 5,
      removed: true,
    };

    it("names the track that replaced one that was routed to it", async () => {
      conversions(
        { ...replacesSource, dependents: [was(TRACK)] },
        replacesOther,
      );

      expect(await details("src,other")).toStrictEqual([
        `${REMOVED}; routing lost on other tracks, to set again: t5 (id kit2) inputRoutingType "Kit" and inputRoutingChannel "Pre FX"`,
        REMOVED,
      ]);
    });

    it("leaves out a routing type a later target set itself", async () => {
      becomes([], { src: livePath.track(0), other: TRACK });
      conversions(
        { ...replacesSource, dependents: [was(TRACK)] },
        replacesOther,
      );

      expect(
        await details("src,other", { inputRoutingType: "All Ins" }),
      ).toStrictEqual([REMOVED, REMOVED]);
    });

    it("names the track of a Compressor that is gone", async () => {
      registerMockObject("bass", { path: livePath.track(6) });
      conversions(
        { ...replacesSource, dependents: [was(COMPRESSOR)] },
        {
          change: () => becomes(["comp", "bass"], { kit2: livePath.track(6) }),
          index: 6,
          removed: true,
        },
      );

      const [first] = await details("src,bass");

      expect(first).toBe(
        `${REMOVED}; routing lost on other tracks, to set again: a Compressor on t6 (id kit2) sidechainSourceTrackId "kit" and sidechainChannel "Pre FX"`,
      );
    });

    it("says nothing of a track that is gone by the end", async () => {
      registerMockObject("kept", { path: livePath.track(1) });
      conversions(
        { ...replacesSource, dependents: [was(TRACK), was(COMPRESSOR)] },
        {
          change: () =>
            becomes(["comp", "bass", "other"], { kit2: livePath.track(2) }),
          index: 2,
          removed: false,
        },
      );

      expect(await details("src,kept")).toStrictEqual([REMOVED, undefined]);
    });
  });
});
