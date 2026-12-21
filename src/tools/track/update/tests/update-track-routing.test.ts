// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic), Claude Code (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { newTargetNotes } from "#src/tools/shared/helpers/target-notes.ts";
import { applyRoutingProperties } from "../helpers/track-routing-updates.ts";
import { updateTrack } from "../update-track.ts";
import "#src/live-api-adapter/live-api-extensions.ts";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";

const routingProperties = {
  available_input_routing_types: [
    '{"available_input_routing_types": [{"display_name": "Ext. In", "identifier": 17}, {"display_name": "Resampling", "identifier": 18}]}',
  ],
  available_input_routing_channels: [
    '{"available_input_routing_channels": [{"display_name": "1", "identifier": 1}, {"display_name": "2", "identifier": 2}]}',
  ],
  available_output_routing_types: [
    '{"available_output_routing_types": [{"display_name": "Track Out", "identifier": 25}, {"display_name": "Bass", "identifier": 30}, {"display_name": "Bass", "identifier": 31}, {"display_name": "Bus A, B", "identifier": 32}]}',
  ],
  available_output_routing_channels: [
    '{"available_output_routing_channels": [{"display_name": "Master", "identifier": 26}, {"display_name": "A", "identifier": 27}]}',
  ],
};

describe("updateTrack routing by name", () => {
  let track: RegisteredMockObject;

  beforeEach(() => {
    track = registerMockObject("123", {
      path: livePath.track(0),
      properties: routingProperties,
    });
  });

  it("resolves a display name to Live's identifier", () => {
    updateTrack({
      id: "123",
      inputRoutingType: "Resampling",
      inputRoutingChannel: "2",
      outputRoutingType: "Track Out",
      outputRoutingChannel: "Master",
    });

    expect(track.set).toHaveBeenCalledWith(
      "input_routing_type",
      '{"input_routing_type":{"identifier":18}}',
    );
    expect(track.set).toHaveBeenCalledWith(
      "input_routing_channel",
      '{"input_routing_channel":{"identifier":2}}',
    );
    expect(track.set).toHaveBeenCalledWith(
      "output_routing_type",
      '{"output_routing_type":{"identifier":25}}',
    );
    expect(track.set).toHaveBeenCalledWith(
      "output_routing_channel",
      '{"output_routing_channel":{"identifier":26}}',
    );
  });

  it("gives each track its own routing", () => {
    const other = registerMockObject("456", {
      path: livePath.track(1),
      properties: routingProperties,
    });

    updateTrack({
      id: "123,456",
      inputRoutingChannel: "1,2",
      inputRoutingType: "Ext. In",
    });

    expect(track.set).toHaveBeenCalledWith(
      "input_routing_channel",
      '{"input_routing_channel":{"identifier":1}}',
    );
    expect(other.set).toHaveBeenCalledWith(
      "input_routing_channel",
      '{"input_routing_channel":{"identifier":2}}',
    );
    expect(other.set).toHaveBeenCalledWith(
      "input_routing_type",
      '{"input_routing_type":{"identifier":17}}',
    );
  });

  it("reads \\, as a comma in a routing name", () => {
    const other = registerMockObject("456", {
      path: livePath.track(1),
      properties: routingProperties,
    });

    updateTrack({ id: "123,456", outputRoutingType: "Bus A\\, B,Track Out" });

    expect(track.set).toHaveBeenCalledWith(
      "output_routing_type",
      '{"output_routing_type":{"identifier":32}}',
    );
    expect(other.set).toHaveBeenCalledWith(
      "output_routing_type",
      '{"output_routing_type":{"identifier":25}}',
    );
  });

  it("refuses a routing list that doesn't match the tracks", () => {
    registerMockObject("456", { path: livePath.track(1) });

    expect(() =>
      updateTrack({ id: "123,456", outputRoutingChannel: "Master,A,A" }),
    ).toThrow("outputRoutingChannel names 3 entries");
    expect(track.set).not.toHaveBeenCalled();
  });

  it("matches names case-insensitively and ignores surrounding space", () => {
    updateTrack({ id: "123", inputRoutingType: "  ext. in  " });

    expect(track.set).toHaveBeenCalledWith(
      "input_routing_type",
      '{"input_routing_type":{"identifier":17}}',
    );
  });

  it("still accepts a numeric identifier", () => {
    updateTrack({ id: "123", outputRoutingType: "30" });

    expect(track.set).toHaveBeenCalledWith(
      "output_routing_type",
      '{"output_routing_type":{"identifier":30}}',
    );
  });

  it("uses the first of several options sharing a name, and says so", () => {
    const result = updateTrack({ id: "123", outputRoutingType: "Bass" });

    expect(track.set).toHaveBeenCalledWith(
      "output_routing_type",
      '{"output_routing_type":{"identifier":30}}',
    );
    // The routing landed, just not necessarily on the one meant, so no `ok`.
    expect(result).toStrictEqual({
      id: "123",
      path: "t0",
      detail:
        '2 outputRoutingType options are named "Bass"; used the first — ' +
        "send the identifier (30, 31) to pick another",
    });
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("refuses an unknown name", () => {
    // The routing was the whole call, so nothing landed on the lone track.
    expect(() =>
      updateTrack({ id: "123", outputRoutingType: "Nowhere" }),
    ).toThrow('the track has no outputRoutingType named "Nowhere"');

    expect(track.set).not.toHaveBeenCalledWith(
      "output_routing_type",
      expect.anything(),
    );
    expect(capturedWarnings()).toStrictEqual([]);
  });

  it("refuses a number that is not an available identifier", () => {
    expect(() => updateTrack({ id: "123", outputRoutingType: "99" })).toThrow(
      'the track has no outputRoutingType named "99"',
    );

    expect(track.set).not.toHaveBeenCalledWith(
      "output_routing_type",
      expect.anything(),
    );
  });

  it("refuses an identifier when the available list is empty", () => {
    const bare = registerMockObject("456", { path: livePath.track(1) });

    expect(() => updateTrack({ id: "456", outputRoutingType: "25" })).toThrow(
      "available: none",
    );

    expect(bare.set).not.toHaveBeenCalledWith(
      "output_routing_type",
      expect.anything(),
    );
  });

  it("says none rather than an empty list when nothing is available", () => {
    registerMockObject("456", { path: livePath.track(1) });

    expect(() =>
      updateTrack({ id: "456", outputRoutingType: "Nowhere" }),
    ).toThrow("available: none");
  });

  describe("deprecated *Id params", () => {
    it("still applies the routing", () => {
      updateTrack({
        id: "123",
        inputRoutingTypeId: "17",
        inputRoutingChannelId: "1",
        outputRoutingTypeId: "25",
        outputRoutingChannelId: "26",
      });

      expect(track.set).toHaveBeenCalledWith(
        "input_routing_type",
        '{"input_routing_type":{"identifier":17}}',
      );
      expect(track.set).toHaveBeenCalledWith(
        "input_routing_channel",
        '{"input_routing_channel":{"identifier":1}}',
      );
      expect(track.set).toHaveBeenCalledWith(
        "output_routing_type",
        '{"output_routing_type":{"identifier":25}}',
      );
      expect(track.set).toHaveBeenCalledWith(
        "output_routing_channel",
        '{"output_routing_channel":{"identifier":26}}',
      );
    });

    // The alias is named as sent in what a refusal says; its fix, the
    // published name, is for the docs.
    it.each([
      "inputRoutingTypeId",
      "inputRoutingChannelId",
      "outputRoutingTypeId",
      "outputRoutingChannelId",
    ])("names %s as sent when it is refused", (alias) => {
      expect(() => updateTrack({ id: "123", [alias]: "Nowhere" })).toThrow(
        `the track has no ${alias} named "Nowhere"`,
      );
    });

    it("names the alias in a note about options sharing a name", () => {
      const result = updateTrack({ id: "123", outputRoutingTypeId: "Bass" });

      expect(result).toStrictEqual({
        id: "123",
        path: "t0",
        detail:
          '2 outputRoutingTypeId options are named "Bass"; used the first — ' +
          "send the identifier (30, 31) to pick another",
      });
    });

    it("is refused beside the param that replaced it", () => {
      expect(() =>
        updateTrack({
          id: "123",
          outputRoutingType: "Track Out",
          outputRoutingTypeId: "30",
        }),
      ).toThrow(
        "outputRoutingType names the routing on its own - don't send outputRoutingTypeId with it (outputRoutingTypeId is deprecated)",
      );
      expect(track.set).not.toHaveBeenCalled();
    });
  });
});

describe("applyRoutingProperties", () => {
  it("routes the input of a track with no category of its own as a regular track", () => {
    const loose = registerMockObject("loose", {
      type: "Track",
      properties: { ...routingProperties, is_foldable: 0 },
    });

    applyRoutingProperties(
      LiveAPI.from("loose"),
      { inputRoutingType: "Resampling" },
      newTargetNotes(),
    );

    expect(loose.set).toHaveBeenCalledWith(
      "input_routing_type",
      '{"input_routing_type":{"identifier":18}}',
    );
  });
});
