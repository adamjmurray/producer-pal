// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A track Live deletes after converting it (it had no clips) takes the call's
// values with it, so they are written again on the new track. A track Live
// keeps holds them as before.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  clearMockRegistry,
  deleteMockObject,
  ignoresWritesTo,
  keepsParamValue,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { type TrackToDrumRackResult } from "#src/tools/shared/remote-script/device-conversions/device-conversions-contract.ts";
import { registerReturnTracks } from "../sends/send-return-fixtures.ts";
import { installAnalyzers } from "#src/tools/device/tests/helpers/keep-last-analyzer-fixtures.ts";
import { registerWrapperDevice } from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import { LIVE_FAILURE } from "#src/tools/shared/tests/write-conformance/write-conformance-fixtures.ts";
import { updateTrack } from "../../update-track.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

interface TrackMocks {
  track: RegisteredMockObject;
  volume: RegisteredMockObject;
  panning: RegisteredMockObject;
  send: RegisteredMockObject;
}

const OUTPUT_ROUTING = {
  available_output_routing_types: [
    '{"available_output_routing_types": [{"display_name": "Track Out", "identifier": 25}]}',
  ],
};

/**
 * Register a track with a mixer holding one send.
 * @param id - The track's id
 * @param index - Where it sits
 * @param properties - Extra properties for the track
 * @returns The track and its mixer's parameters
 */
function registerTrack(
  id: string,
  index: number,
  properties: Record<string, unknown> = {},
): TrackMocks {
  const path = livePath.track(index);

  registerMockObject(`${id}-mixer`, {
    path: path.mixerDevice(),
    properties: { sends: children(`${id}-send`) },
  });

  return {
    track: registerMockObject(id, {
      path,
      properties: { name: id, ...OUTPUT_ROUTING, ...properties },
    }),
    volume: registerMockObject(`${id}-volume`, {
      path: `${path.mixerDevice()} volume`,
    }),
    panning: registerMockObject(`${id}-panning`, {
      path: `${path.mixerDevice()} panning`,
    }),
    send: registerMockObject(`${id}-send`, {}),
  };
}

/** The ids a registered track and its parts go by. */
function partsOf(id: string): string[] {
  return [id, `${id}-mixer`, `${id}-volume`, `${id}-panning`, `${id}-send`];
}

describe("updateTrack - convert, values the call set", () => {
  let source: TrackMocks;

  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
    source = registerTrack("src", 0);
  });

  /**
   * Queue Live's answer to the conversion: the new track appears, and the
   * source goes with it when it had no clips.
   * @param sourceRemoved - Whether Live deletes the source
   * @param setup - What the new track needs on top of the usual
   * @param which - The source it converts, its new track, and where that sits
   * @param which.from - The source's id
   * @param which.kit - The new track's id
   * @param which.index - The new track's index
   * @param carried - What the remote script says about the source's settings
   * @returns The new track's mocks, filled in once the conversion has run
   */
  function liveConverts(
    sourceRemoved: boolean,
    setup?: (made: TrackMocks) => void,
    which?: { from: string; kit: string; index: number },
    carried: Partial<TrackToDrumRackResult> = {},
  ): TrackMocks {
    const made = {} as TrackMocks;
    const ids = which ?? {
      from: "src",
      kit: "kit",
      index: sourceRemoved ? 0 : 1,
    };

    vi.mocked(requestNode).mockImplementationOnce((async () => {
      if (sourceRemoved) {
        for (const id of partsOf(ids.from)) {
          deleteMockObject(id);
        }
      }

      Object.assign(made, registerTrack(ids.kit, ids.index));
      setup?.(made);

      return {
        success: true,
        result: {
          available: true,
          result: {
            track_index: ids.index,
            source_removed: sourceRemoved,
            ...(sourceRemoved && {
              not_carried: [],
              automation_lost: false,
              ...carried,
            }),
          },
        },
      };
    }) as unknown as typeof requestNode);

    return made;
  }

  it("writes the mixer, color and switches to the new track when Live removed the source", async () => {
    const made = liveConverts(true);

    const entry = await updateTrack({
      id: "src",
      gainDb: -6,
      pan: -0.5,
      mute: true,
      convert: "drum-rack",
    });

    expect(made.volume.set).toHaveBeenCalledWith("display_value", -6);
    expect(made.panning.set).toHaveBeenCalledWith("value", -0.5);
    expect(made.track.set).toHaveBeenCalledWith("mute", true);
    expect(entry).toStrictEqual({
      id: "src",
      converted: {
        track: { id: "kit", path: "t0", name: "kit" },
        sourceRemoved: true,
      },
      detail: expect.stringContaining("Live removed it"),
    });
  });

  it("writes the call's values over the ones the remote script carried", async () => {
    // The remote script has written the source's settings by the time it answers.
    const made = liveConverts(true, (kit) => {
      kit.volume.set("display_value", -12);
      kit.track.set("mute", false);
    });

    await updateTrack({
      id: "src",
      gainDb: -6,
      mute: true,
      convert: "drum-rack",
    });

    expect(made.volume.set.mock.calls).toStrictEqual([
      ["display_value", -12],
      ["display_value", -6],
    ]);
    expect(made.track.set.mock.calls).toStrictEqual([
      ["mute", false],
      ["mute", true],
    ]);
    expect(made.panning.set).not.toHaveBeenCalled();
  });

  describe("a routing channel", () => {
    const CHANNEL = "input_routing_channel";
    const channelIs = (name: string, identifier: number): string[] => [
      JSON.stringify({ [CHANNEL]: { display_name: name, identifier } }),
    ];
    const available = (property: string, names: string[]): string[] => [
      JSON.stringify({
        [`available_${property}s`]: names.map((name, index) => ({
          display_name: name,
          identifier: index + 1,
        })),
      }),
    ];
    const OPTIONS = {
      available_input_routing_types: available("input_routing_type", [
        "All Ins",
        "Computer Keyboard",
      ]),
      [`available_${CHANNEL}s`]: available(CHANNEL, ["All Channels", "Ch. 2"]),
      [CHANNEL]: channelIs("All Channels", 1),
    };

    /**
     * Convert a track, with routing of the call's own. The new track stays on
     * "All Channels" unless `write` says otherwise.
     * @param asked - The call's routing
     * @param sourceChannel - The channel the source was on by the time the
     *   remote script read it
     * @param write - What Live does with a write to the new track
     * @returns The entry's detail
     */
    async function convertWith(
      asked: { inputRoutingType?: string; inputRoutingChannel?: string },
      sourceChannel: string,
      write: (kit: TrackMocks) => void = () => {},
    ): Promise<string> {
      liveConverts(
        true,
        (kit) => {
          Object.assign(kit.track.properties, OPTIONS);
          kit.track.set.mockImplementation(() => {
            write(kit);
          });
        },
        undefined,
        { routing_channels: { [CHANNEL]: sourceChannel } },
      );
      Object.assign(source.track.properties, OPTIONS);

      const entry = await updateTrack({
        id: "src",
        ...asked,
        convert: "drum-rack",
      });

      return (entry as { detail: string }).detail;
    }

    it("is the call's own when it names one", async () => {
      expect(
        await convertWith({ inputRoutingChannel: "ch. 2" }, "Ch. 2", (kit) => {
          kit.track.properties[CHANNEL] = channelIs("Ch. 2", 2);
        }),
      ).not.toContain("except");
    });

    it.each([
      ["a name", "Ch. 2"],
      ["an identifier", "2"],
    ])(
      "is named as lost when Live dropped the call's own, sent as %s",
      async (_name, inputRoutingChannel) => {
        expect(await convertWith({ inputRoutingChannel }, "Ch. 2")).toContain(
          ', except inputRoutingChannel "Ch. 2"',
        );
      },
    );

    it("is the source's when the new track refused the call's own", async () => {
      const detail = await convertWith(
        { inputRoutingChannel: "Ch. 99" },
        "Ch. 3",
      );

      expect(detail).toContain('no inputRoutingChannel named "Ch. 99"');
      expect(detail).toContain(', except inputRoutingChannel "Ch. 3"');
    });

    it("isn't looked for when the call set the type but no channel", async () => {
      // The remote script may still have read the old type's channel.
      expect(
        await convertWith({ inputRoutingType: "Computer Keyboard" }, "Ch. 3"),
      ).not.toContain("except");
    });

    it("is still looked for when the new track refused the call's type", async () => {
      expect(
        await convertWith({ inputRoutingType: "Nope" }, "Ch. 3"),
      ).toContain(', except inputRoutingChannel "Ch. 3"');
    });
  });

  it("names a carried setting that was lost when the call's own was refused", async () => {
    liveConverts(true, undefined, undefined, {
      not_carried: ["left_split_stereo"],
    });

    const entry = await updateTrack({
      id: "src",
      leftPan: -0.5,
      convert: "drum-rack",
    });

    expect((entry as { detail: string }).detail).toMatch(
      /^leftPan\/rightPan had no effect.*, except leftPan$/u,
    );
  });

  it("names a carried setting that was lost when an earlier value stopped the call's own", async () => {
    liveConverts(
      true,
      (kit) => {
        kit.volume.set.mockImplementation(() => {
          throw new Error(LIVE_FAILURE);
        });
      },
      undefined,
      { not_carried: ["panning", "mute"] },
    );

    const entry = await updateTrack({
      id: "src",
      mute: true,
      gainDb: -6,
      pan: -0.5,
      convert: "drum-rack",
    });

    expect((entry as { detail: string }).detail).toMatch(/, except pan$/u);
  });

  it("writes the call's values before it waits on the routing channels", async () => {
    // A write after the wait would be an undo step of its own.
    const order: string[] = [];

    liveConverts(
      true,
      (kit) => {
        kit.volume.set.mockImplementation(() => order.push("write"));
        kit.track.get.mockImplementation((property: string) => {
          if (property === "input_routing_channel") {
            order.push("look");
          }

          return [];
        });
      },
      undefined,
      { routing_channels: { input_routing_channel: "Ch. 3" } },
    );

    await updateTrack({ id: "src", gainDb: -6, convert: "drum-rack" });

    expect(order.filter((step) => step === "write")).toHaveLength(1);
    expect(order[0]).toBe("write");
    expect(order).toContain("look");
  });

  it("reports the values the new track kept, not the ones asked for", async () => {
    const made = liveConverts(true, (kit) => {
      keepsParamValue(kit.volume, -6.02);
    });

    expect(
      await updateTrack({ id: "src", gainDb: -6, convert: "drum-rack" }),
    ).toStrictEqual({
      id: "src",
      gainDb: -6.02,
      converted: expect.objectContaining({ sourceRemoved: true }),
      detail: expect.stringContaining("gainDb read back as shown"),
    });
    expect(made.volume.set).toHaveBeenCalledOnce();
  });

  it("names the value the new track didn't take and what landed before it", async () => {
    const made = liveConverts(true, (kit) => {
      kit.panning.set.mockImplementation(() => {
        throw new Error(LIVE_FAILURE);
      });
    });

    const entry = await updateTrack({
      id: "src",
      name: "Kit",
      gainDb: -6,
      pan: -0.5,
      convert: "drum-rack",
    });

    expect(made.track.set).toHaveBeenCalledWith("name", "Kit");
    expect(made.volume.set).toHaveBeenCalledWith("display_value", -6);
    expect(entry).toStrictEqual({
      id: "src",
      converted: expect.objectContaining({ sourceRemoved: true }),
      detail: `the new track didn't take pan: ${LIVE_FAILURE}; already changed: name, gainDb; the track had no clips, so Live removed it: its devices, name, mixer, routing and monitoring are on the new track`,
    });
  });

  it("blames the value that failed, not an arm Live ignored before it", async () => {
    liveConverts(true, (kit) => {
      kit.track.properties.arm = 0;
      ignoresWritesTo(kit.track, "arm");
      kit.volume.set.mockImplementation(() => {
        throw new Error(LIVE_FAILURE);
      });
    });

    expect(
      await updateTrack({
        id: "src",
        arm: true,
        gainDb: -6,
        convert: "drum-rack",
      }),
    ).toStrictEqual(
      expect.objectContaining({
        detail: expect.stringMatching(
          new RegExp(
            `^arm had no effect: the track stayed unarmed; the new track didn't take gainDb: ${LIVE_FAILURE}; the track`,
          ),
        ),
      }),
    );
  });

  it("says so plainly when the first value fails, or the failing one has no name", async () => {
    registerReturnTracks("A-Reverb");
    liveConverts(true, (kit) => {
      kit.volume.set.mockImplementation(() => {
        throw new Error(LIVE_FAILURE);
      });
    });

    expect(
      await updateTrack({ id: "src", gainDb: -6, convert: "drum-rack" }),
    ).toStrictEqual(
      expect.objectContaining({
        detail: expect.stringMatching(
          new RegExp(
            `^the new track didn't take gainDb: ${LIVE_FAILURE}; the track`,
          ),
        ),
      }),
    );

    liveConverts(
      true,
      (kit) => {
        kit.send.set.mockImplementation(() => {
          throw new Error(LIVE_FAILURE);
        });
      },
      { from: "src2", kit: "kit2", index: 1 },
    );
    registerTrack("src2", 1);

    // A deprecated send param isn't one the write order knows by name.
    expect(
      await updateTrack({
        id: "src2",
        sendGainDb: -6,
        sendReturn: "A",
        convert: "drum-rack",
      }),
    ).toStrictEqual(
      expect.objectContaining({
        detail: expect.stringContaining(
          `the new track didn't take all of the values: ${LIVE_FAILURE}`,
        ),
      }),
    );
  });

  it("writes sends, routing, monitoring, solo and arm on the new track too", async () => {
    registerReturnTracks("A-Reverb");

    const made = liveConverts(true);

    await updateTrack({
      id: "src",
      sends: [{ return: "A-Reverb", gainDb: -12 }],
      outputRoutingType: "Track Out",
      monitoringState: "in",
      solo: true,
      arm: true,
      convert: "drum-rack",
    });

    expect(made.send.set).toHaveBeenCalledWith("display_value", -12);
    expect(made.track.set).toHaveBeenCalledWith(
      "output_routing_type",
      '{"output_routing_type":{"identifier":25}}',
    );
    expect(made.track.set).toHaveBeenCalledWith("current_monitoring_state", 0);
    expect(made.track.set).toHaveBeenCalledWith("solo", true);
    expect(made.track.set).toHaveBeenCalledWith("arm", true);
  });

  it("gives each removed source's entry its own new track", async () => {
    registerTrack("src2", 1);
    const first = liveConverts(true);
    const second = liveConverts(true, undefined, {
      from: "src2",
      kit: "kit2",
      index: 1,
    });

    expect(
      await updateTrack({
        ids: "src,src2",
        gainDb: -6,
        convert: "drum-rack",
      }),
    ).toStrictEqual([
      expect.objectContaining({
        id: "src",
        converted: expect.objectContaining({
          track: { id: "kit", path: "t0", name: "kit" },
        }),
      }),
      expect.objectContaining({
        id: "src2",
        converted: expect.objectContaining({
          track: { id: "kit2", path: "t1", name: "kit2" },
        }),
      }),
    ]);
    expect(first.volume.set).toHaveBeenCalledWith("display_value", -6);
    expect(second.volume.set).toHaveBeenCalledWith("display_value", -6);
  });

  it("leaves the values on the source when Live keeps it", async () => {
    liveConverts(false);

    expect(
      await updateTrack({
        id: "src",
        gainDb: -6,
        pan: -0.5,
        convert: "drum-rack",
      }),
    ).toStrictEqual({
      id: "src",
      path: "t0",
      converted: { track: { id: "kit", path: "t1", name: "kit" } },
    });
    expect(source.volume.set).toHaveBeenCalledWith("display_value", -6);
    expect(source.panning.set).toHaveBeenCalledWith("value", -0.5);
  });

  describe("an analyzer on the track", () => {
    beforeEach(() => {
      clearMockRegistry();
      source = registerTrack("src", 0, { devices: children("l-1") });
      registerWrapperDevice({
        id: "l-1",
        path: `${livePath.track(0)} devices 0`,
      });
      installAnalyzers({ "l-1": true });
    });

    it("isn't named when Live removed the source, whose devices are inside the new Drum Rack", async () => {
      liveConverts(true);
      const entry = await updateTrack({
        id: "src",
        gainDb: -6,
        convert: "drum-rack",
      });

      expect((entry as { detail: string }).detail).not.toContain("Analyzer");
    });

    it("is named, where it sits, when Live kept the source", async () => {
      liveConverts(false);

      expect(
        await updateTrack({ id: "src", gainDb: -6, convert: "drum-rack" }),
      ).toStrictEqual(
        expect.objectContaining({
          detail: expect.stringContaining(
            "the PPal Analyzer at t0/d0 comes before the track's gainDb",
          ),
        }),
      );
    });

    it("only loses the note when asking the analyzer fails", async () => {
      installAnalyzers(
        new Proxy(
          {},
          {
            get: () => {
              throw new Error("analyzer gone");
            },
          },
        ),
      );
      liveConverts(false);

      expect(
        await updateTrack({ id: "src", gainDb: -6, convert: "drum-rack" }),
      ).toStrictEqual({
        id: "src",
        path: "t0",
        converted: { track: { id: "kit", path: "t1", name: "kit" } },
      });
    });

    it("is named when nothing was converted", async () => {
      vi.mocked(requestNode).mockResolvedValue({
        success: true,
        result: { available: true, error: "Live said no" },
      });

      expect(
        await updateTrack({ id: "src", gainDb: -6, convert: "drum-rack" }),
      ).toStrictEqual({
        id: "src",
        path: "t0",
        detail: expect.stringContaining(
          "the PPal Analyzer at t0/d0 comes before the track's gainDb",
        ),
      });
    });
  });
});
