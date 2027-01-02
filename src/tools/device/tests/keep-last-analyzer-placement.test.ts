// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Every tool that places a device runs its index through one rule: never past
// a PPal Analyzer whose Keep Last is on. One case per route.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { copyDeviceInPlace } from "#src/tools/actions/duplicate/helpers/device/remote-script-copy/in-place-device-copy.ts";
import {
  LIVE_API_DEVICE_TYPE_AUDIO_EFFECT,
  LIVE_API_DEVICE_TYPE_INSTRUMENT,
  LIVE_API_DEVICE_TYPE_MIDI_EFFECT,
} from "#src/tools/constants.ts";
import { newTargetNotes } from "#src/tools/shared/helpers/target-notes.ts";
import { createDevice } from "#src/tools/device/create/create-device.ts";
import { REMOTE_SCRIPT_ROUTES } from "#src/tools/device/create/helpers/remote-script-contract.ts";
import {
  registerTargetTrack,
  registerTempTrack,
  TEMP_TRACK,
} from "#src/tools/device/create/tests/browser/temp-track-test-helpers.ts";
import {
  mockWorkingDeviceMoves,
  updateDevice,
} from "#src/tools/device/update/tests/update-device-test-helpers.ts";
import { registerWrapperDevice } from "./helpers/plugin-host-wrapper-fixtures.ts";
import {
  installAnalyzers,
  registerChainWith,
} from "./helpers/keep-last-analyzer-fixtures.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

// t0 holds [fx, analyzer]: the analyzer sits at index 1, and "d+" is index 2.
const CHAIN = ["plain-fx", "analyzer"];

function insertCalls(track: RegisteredMockObject): unknown[][] {
  return track.call.mock.calls.filter(([method]) => method === "insert_device");
}

describe("placing a device before a Keep Last analyzer", () => {
  beforeEach(() => {
    installAnalyzers({ analyzer: true });
  });

  describe("create-device, native", () => {
    let track: RegisteredMockObject;

    beforeEach(() => {
      track = registerChainWith(CHAIN);
    });

    it.each(["t0/d+", "t0/d2", "t0/d1", "t0"])(
      "puts %s before the analyzer",
      async (path) => {
        // The path reports where it landed, not where it was asked to.
        expect(await createDevice({ device: "Utility", path })).toStrictEqual({
          id: "inserted",
          path: "t0/d1",
        });
        expect(track.call).toHaveBeenCalledWith("insert_device", "Utility", 1);
      },
    );

    it("leaves an index before the analyzer alone", async () => {
      await createDevice({ device: "Utility", path: "t0/d0" });

      expect(track.call).toHaveBeenCalledWith("insert_device", "Utility", 0);
    });

    it("places as asked with Keep Last off", async () => {
      installAnalyzers({ analyzer: false });
      await createDevice({ device: "Utility", path: "t0/d+" });

      expect(track.call).toHaveBeenCalledWith("insert_device", "Utility");
    });

    it("places as asked beside an analyzer built before Keep Last", async () => {
      installAnalyzers({});
      await createDevice({ device: "Utility", path: "t0/d+" });

      expect(track.call).toHaveBeenCalledWith("insert_device", "Utility");
    });
  });

  // Live refuses an index the device's type can't sit at, and sorts an append
  // by type, so these check the exact call: with an index or without one.
  describe("create-device, native, not an audio effect", () => {
    it.each([
      ["Arpeggiator", "t0/d+", ["plain-synth", "analyzer"]],
      ["Scale", "t0", ["plain-synth", "analyzer"]],
      ["MIDI Effect Rack", "t0/d+", ["analyzer"]],
      ["Operator", "t0/d+", CHAIN],
      ["Operator", "t0", ["analyzer"]],
    ])("appends %s at %s with no index", async (device, path, ids) => {
      const track = registerChainWith(ids);

      await createDevice({ device, path });

      expect(insertCalls(track)).toStrictEqual([["insert_device", device]]);
    });

    it.each([
      ["t0/d0", 0],
      ["t0/d1", 1],
      ["t0/d2", 1],
    ])("hands Live a named index: %s", async (path, index) => {
      const track = registerChainWith(["plain-midi-fx", "analyzer"]);

      await createDevice({ device: "Arpeggiator", path });

      expect(insertCalls(track)).toStrictEqual([
        ["insert_device", "Arpeggiator", index],
      ]);
    });
  });

  describe("create-device, loaded from Live's browser", () => {
    let liveSet: RegisteredMockObject;

    // Answers the remote script: a resolved item, and a device that arrives on
    // the temp track.
    function answerRemoteScript(name: string): void {
      const { tempTrack } = registerTempTrack(liveSet);

      registerMockObject("loaded", { path: TEMP_TRACK.device(0) });
      vi.mocked(requestNode).mockImplementation(async (route) => {
        if (route === REMOTE_SCRIPT_ROUTES.resolve) {
          return {
            success: true,
            result: {
              available: true,
              item: { type: "mfl-device", path: name, name },
            },
          };
        }

        tempTrack.properties.devices = children("loaded");

        return { success: true, result: { available: true } };
      });
    }

    beforeEach(() => {
      ({ liveSet } = registerTargetTrack());
      // t0 is [existing]; make its device the analyzer.
      registerChainWith(CHAIN);
      liveSet.methods.delete_track = vi.fn();
    });

    it("puts a plug-in before the analyzer", async () => {
      answerRemoteScript("Pro-Q 4");
      await createDevice({ device: "Pro-Q 4", path: "t0/d+" });

      expect(liveSet.call).toHaveBeenCalledWith(
        "move_device",
        "id loaded",
        "id track-0",
        1,
      );
    });

    it("tells an analyzer it was placed, so it looks at its new chain", async () => {
      const heard = installAnalyzers({ analyzer: true, loaded: true });

      answerRemoteScript("PPal Analyzer");
      registerWrapperDevice({
        id: "loaded",
        path: String(TEMP_TRACK.device(0)),
      });
      await createDevice({ device: "PPal Analyzer", path: "t0/d+" });

      expect(heard).toContainEqual({ deviceId: "loaded", op: "listener_info" });
    });

    it.each(["PPal Analyzer", "PPal Listener", "PPal Listener.amxd"])(
      "puts a second analyzer last, loaded as %s",
      async (name) => {
        answerRemoteScript(name);
        await createDevice({ device: name, path: "t0/d+" });

        expect(liveSet.call).toHaveBeenCalledWith(
          "move_device",
          "id loaded",
          "id track-0",
          2,
        );
      },
    );
  });

  describe("update-device", () => {
    let liveSet: RegisteredMockObject;

    beforeEach(() => {
      liveSet = mockWorkingDeviceMoves();
      registerChainWith(CHAIN);
      registerMockObject("mover", {
        path: livePath.track(1).device(0),
        properties: { type: 2 },
      });
      registerMockObject("track-1", {
        path: livePath.track(1),
        type: "Track",
        properties: { devices: children("mover") },
      });
    });

    it("moves a device from another track before the analyzer", () => {
      updateDevice({ ids: "mover", toPath: "t0/d+" });

      expect(liveSet.call).toHaveBeenCalledWith(
        "move_device",
        "id mover",
        "id track-0",
        1,
      );
    });

    // Moves plain-fx to d+ in a chain of the given devices: where Live is told
    // to put it, and the order it leaves.
    it.each([
      ["already in the chain before the analyzer", CHAIN, 1],
      ["from after the analyzer", ["analyzer", "plain-fx"], 0],
    ])("moves a device %s to just before it", (_name, ids, index) => {
      const track = registerChainWith(ids);

      updateDevice({ ids: "plain-fx", toPath: "t0/d+" });

      expect(track.properties.devices).toStrictEqual(
        children("plain-fx", "analyzer"),
      );
      expect(liveSet.call).toHaveBeenCalledWith(
        "move_device",
        "id plain-fx",
        "id track-0",
        index,
      );
    });

    it("moves the analyzer itself to the end", () => {
      registerChainWith(["analyzer", "plain-fx"]);
      updateDevice({ ids: "analyzer", toPath: "t0/d+" });

      expect(liveSet.call).toHaveBeenCalledWith(
        "move_device",
        "id analyzer",
        "id track-0",
        2,
      );
    });

    it("moves as asked with Keep Last off", () => {
      installAnalyzers({ analyzer: false });
      updateDevice({ ids: "mover", toPath: "t0/d+" });

      expect(liveSet.call).toHaveBeenCalledWith(
        "move_device",
        "id mover",
        "id track-0",
        2,
      );
    });
  });

  describe("update-device, wrapInRack", () => {
    // Wraps a device of the given Live type into a rack on t0.
    function wrapOnto(toPath: string, ids: string[], type: number): unknown {
      mockWorkingDeviceMoves();
      const track = registerChainWith(ids);

      registerMockObject("mover", {
        path: livePath.track(1).device(0),
        type: "RackDevice",
        properties: { type },
      });
      registerMockObject("new-rack", {
        path: "new-rack",
        type: "RackDevice",
        properties: { chains: children("chain-0") },
      });
      track.methods.insert_device = () => ["id", "new-rack"];

      updateDevice({ ids: "mover", wrapInRack: true, toPath });

      return insertCalls(track);
    }

    it.each(["t0/d+", "t0/d2", "t0/d1"])(
      "puts an audio effect rack for %s before the analyzer",
      (toPath) => {
        expect(
          wrapOnto(toPath, CHAIN, LIVE_API_DEVICE_TYPE_AUDIO_EFFECT),
        ).toStrictEqual([["insert_device", "Audio Effect Rack", 1]]);
      },
    );

    // d2 is the end of the chain, which a wrap has always read as an append.
    it.each(["t0/d+", "t0/d2"])(
      "appends a MIDI effect rack at %s with no index",
      (toPath) => {
        const ids = ["plain-synth", "analyzer"];

        expect(
          wrapOnto(toPath, ids, LIVE_API_DEVICE_TYPE_MIDI_EFFECT),
        ).toStrictEqual([["insert_device", "MIDI Effect Rack"]]);
      },
    );
  });

  describe("update-device, wrapInRack around an instrument", () => {
    it("appends the instrument rack with no index", () => {
      const liveSet = mockWorkingDeviceMoves();
      const track = registerChainWith(CHAIN);

      registerMockObject("mover", {
        path: livePath.track(1).device(0),
        properties: { type: LIVE_API_DEVICE_TYPE_INSTRUMENT },
      });
      registerMockObject("new-rack", {
        path: "new-rack",
        type: "RackDevice",
        properties: { chains: children("chain-0") },
      });
      registerTempTrack(liveSet);
      track.methods.insert_device = () => ["id", "new-rack"];

      updateDevice({ ids: "mover", wrapInRack: true, toPath: "t0/d+" });

      expect(insertCalls(track)).toStrictEqual([
        ["insert_device", "Instrument Rack"],
      ]);
    });
  });

  describe("update-device, wrapInRack, around an analyzer", () => {
    it("tells a wrapped analyzer it moved", () => {
      mockWorkingDeviceMoves();
      registerChainWith(CHAIN).methods.insert_device = () => ["id", "new-rack"];
      registerMockObject("new-rack", {
        path: "new-rack",
        type: "RackDevice",
        properties: { chains: children("chain-0") },
      });
      registerWrapperDevice({
        id: "mover",
        path: String(livePath.track(1).device(0)),
      });
      const heard = installAnalyzers({ analyzer: true, mover: true });

      updateDevice({ ids: "mover", wrapInRack: true });

      expect(heard).toContainEqual({ deviceId: "mover", op: "listener_info" });
    });
  });

  describe("duplicate", () => {
    it("leaves a copy that would land after the analyzer to the route that moves it", async () => {
      registerChainWith(["analyzer", "plain-fx"]);

      expect(
        await copyDeviceInPlace(
          LiveAPI.from("plain-fx"),
          undefined,
          undefined,
          "t0/d1",
          newTargetNotes(),
        ),
      ).toBeNull();
      expect(requestNode).not.toHaveBeenCalled();
    });
  });
});
