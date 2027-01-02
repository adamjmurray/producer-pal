// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi, beforeEach } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { LIVE_API_DEVICE_TYPE_AUDIO_EFFECT } from "#src/tools/constants.ts";
import { duplicate } from "#src/tools/actions/duplicate/duplicate.ts";
import {
  DEVICE_COPY_NOTE,
  registerMockObject,
  registerPendingMockObject,
  setupDeviceDuplicationMocks,
} from "#src/tools/actions/duplicate/helpers/duplicate-test-helpers.ts";
import { remoteScriptDown } from "#src/tools/actions/duplicate/helpers/device/remote-script-down-test-helpers.ts";
import {
  mockNonExistentObjects,
  simulateMockDeletes,
} from "#src/test/mocks/mock-registry.ts";
import {
  LIVE_FAILURE,
  failOnSet,
} from "#src/tools/shared/tests/write-conformance/write-conformance-fixtures.ts";

// Mock moveDeviceToPath to track calls
vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

vi.mock(import("#src/tools/device/update/helpers/move-device.ts"), () => ({
  // Nothing says the destination is refused before the copy; the move decides.
  checkMoveDestination: vi.fn(() => null),
  // Reports a completed move; tests that need a failed one override it.
  moveDeviceToPath: vi.fn((): DeviceMove => ({ outcome: "moved" })),
}));

// Mock console.error to capture warnings
vi.mock(import("#src/shared/max/v8-max-console.ts"), () => ({
  maxError: vi.fn(),
  maxLog: vi.fn(),
  emitWarning: vi.fn(),
}));

// Import the mocks after vi.mock
import {
  type DeviceMove,
  moveDeviceToPath as moveDeviceToPathMock,
} from "#src/tools/device/update/helpers/move-device.ts";
import * as consoleMock from "#src/shared/max/v8-max-console.ts";

/**
 * A device on track 0, and the copy of it the temp track will hold.
 * @param id - The source device's id
 */
function registerSourceWithTempDevice(id: string): void {
  registerMockObject(id, {
    path: livePath.track(0).device(1),
    type: "PluginDevice",
  });
  registerMockObject("live_set", { path: livePath.liveSet });
  registerPendingMockObject("live_set/tracks/1/devices/1", {
    path: livePath.track(1).device(1),
  });
}

describe("duplicate - device duplication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    remoteScriptDown();
  });

  it("refuses to duplicate the Producer Pal device", async () => {
    registerMockObject("this_device", {
      path: livePath.track(0).device(2),
    });

    const device = registerMockObject("device1", {
      path: livePath.track(0).device(2),
      type: "PluginDevice",
    });
    const liveSet = registerMockObject("live_set", { path: livePath.liveSet });

    await expect(duplicate({ type: "device", id: "device1" })).rejects.toThrow(
      "cannot duplicate the Producer Pal device",
    );
    // The temp-track workaround never ran, so no second device was spawned.
    expect(liveSet.call).not.toHaveBeenCalledWith("duplicate_track", 0);
    expect(device.call).not.toHaveBeenCalled();
  });

  it("should duplicate a device to position after original (no toPath)", async () => {
    registerMockObject("device1", {
      path: livePath.track(0).device(2),
      type: "PluginDevice",
    });

    const liveSet = registerMockObject("live_set", {
      path: livePath.liveSet,
    });

    const tempDevice = registerPendingMockObject(
      "live_set/tracks/1/devices/2",
      {
        path: livePath.track(1).device(2),
      },
    );

    const result = await duplicate({ type: "device", id: "device1" });

    expect(result).toStrictEqual({
      id: "live_set/tracks/1/devices/2",
      path: "t1/d2",
      detail: DEVICE_COPY_NOTE,
    });

    // Default count (1) and no name → neither the count warn nor the name set fire.
    expect(consoleMock.emitWarning).not.toHaveBeenCalledWith(
      expect.stringContaining("copies go one per toPath"),
    );
    expect(tempDevice.set).not.toHaveBeenCalledWith("name", expect.anything());

    // Should duplicate track 0
    expect(liveSet.call).toHaveBeenCalledWith("duplicate_track", 0);

    // Should move device to t0/d3 (position after original at d2)
    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.objectContaining({
        _path: String(livePath.track(1).device(2)),
      }),
      "t0/d3",
      expect.anything(),
      expect.any(String),
    );

    // Should delete the temp track
    expect(liveSet.call).toHaveBeenCalledWith("delete_track", 1);
  });

  it("should duplicate a device with toPath to different track", async () => {
    setupDeviceDuplicationMocks(1);

    const result = await duplicate({
      type: "device",
      id: "device1",
      toPath: "t2/d0",
    });

    expect(result).toStrictEqual({
      id: "live_set/tracks/1/devices/1",
      path: "t1/d1",
      detail: DEVICE_COPY_NOTE,
    });

    // Should move device to t3/d0 (adjusted because temp track inserted before t2)
    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.objectContaining({
        _path: String(livePath.track(1).device(1)),
      }),
      "t3/d0",
      expect.anything(),
      expect.any(String),
    );
  });

  it("should duplicate a device in a rack chain", async () => {
    registerMockObject("rack_device1", {
      path: livePath.track(1).device(0).chain(0).device(1),
      type: "PluginDevice",
    });

    const liveSet = registerMockObject("live_set", {
      path: livePath.liveSet,
    });

    registerPendingMockObject(
      "live_set/tracks/2/devices/0/chains/0/devices/1",
      {
        path: livePath.track(2).device(0).chain(0).device(1),
      },
    );

    const result = await duplicate({ type: "device", id: "rack_device1" });

    expect(result).toStrictEqual({
      id: "live_set/tracks/2/devices/0/chains/0/devices/1",
      path: "t2/d0/c0/d1",
      detail: DEVICE_COPY_NOTE,
    });

    // Should duplicate track 1
    expect(liveSet.call).toHaveBeenCalledWith("duplicate_track", 1);

    // Should move device (from temp track at index 2), naming the real source
    // so the chain-mixer warning reads the source chain, not the temp copy
    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.objectContaining({
        _path: String(livePath.track(2).device(0).chain(0).device(1)),
      }),
      "t1/d0/c0/d2",
      expect.objectContaining({ _id: "rack_device1" }),
      expect.any(String),
    );

    // Should delete the temp track at index 2
    expect(liveSet.call).toHaveBeenCalledWith("delete_track", 2);
  });

  it("refuses a count above 1, since a device copy goes one per toPath", async () => {
    setupDeviceDuplicationMocks();

    await expect(
      duplicate({ type: "device", id: "device1", count: 3 }),
    ).rejects.toThrow(
      'count is only for type "track" or "scene"; this call has type "device".',
    );
  });

  it("should throw error for device on return track", async () => {
    registerMockObject("return_device1", {
      path: livePath.returnTrack(0).device(0),
      type: "PluginDevice",
    });

    await expect(
      duplicate({ type: "device", id: "return_device1" }),
    ).rejects.toThrow("cannot duplicate devices on return and main tracks");
  });

  it("should throw error for device on master track", async () => {
    registerMockObject("master_device1", {
      path: livePath.masterTrack().device(0),
      type: "PluginDevice",
    });

    await expect(
      duplicate({ type: "device", id: "master_device1" }),
    ).rejects.toThrow("cannot duplicate devices on return and main tracks");
  });

  it("should set custom name on duplicated device", async () => {
    registerMockObject("device1", {
      path: livePath.track(0).device(0),
      type: "PluginDevice",
    });
    registerMockObject("live_set", { path: livePath.liveSet });
    const tempDevice = registerPendingMockObject(
      "live_set/tracks/1/devices/0",
      {
        path: livePath.track(1).device(0),
      },
    );

    await duplicate({ type: "device", id: "device1", name: "My Effect" });

    // Check that set was called with name
    expect(tempDevice.set).toHaveBeenCalledWith("name", "My Effect");
  });

  it("should not adjust destination for tracks before source", async () => {
    registerMockObject("device1", {
      path: livePath.track(5).device(0),
      type: "PluginDevice",
    });
    registerMockObject("live_set", { path: livePath.liveSet });
    registerPendingMockObject("live_set/tracks/6/devices/0", {
      path: livePath.track(6).device(0),
    });

    await duplicate({ type: "device", id: "device1", toPath: "t2/d0" });

    // Destination t2 is before source t5, should not be adjusted
    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.anything(),
      "t2/d0",
      expect.anything(),
      expect.any(String),
    );
  });

  // The old bare-index spelling is still accepted, so it needs the same temp
  // track adjustment as "t2" — without it the copy landed a track short, on
  // whatever the caller's t1 is, and was reported as a success.
  it("adjusts a bare track index for the temp track", async () => {
    setupDeviceDuplicationMocks(1);

    await duplicate({ type: "device", id: "device1", toPath: "2" });

    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.anything(),
      "t3",
      expect.anything(),
      // Warnings keep the spelling the caller sent.
      "2",
    );
  });

  it("should throw and cleanup if device not found in duplicated track", async () => {
    registerMockObject("device1", {
      path: livePath.track(0).device(0),
      type: "PluginDevice",
    });

    const liveSet = registerMockObject("live_set", {
      path: livePath.liveSet,
    });

    // Do NOT register "live_set tracks 1 devices 0" — this makes it non-existent
    mockNonExistentObjects();

    await expect(duplicate({ type: "device", id: "device1" })).rejects.toThrow(
      "device not found in duplicated track",
    );

    // Should still delete the temp track after error
    expect(liveSet.call).toHaveBeenCalledWith("delete_track", 1);
  });

  it("deletes the temp track when the move fails", async () => {
    // duplicate_track parks a full copy of the source track — devices, clips
    // and all — next to it. A throw between that and the cleanup leaked one
    // per failed call, and they accumulated.
    const { liveSet } = setupDeviceDuplicationMocks();

    vi.mocked(moveDeviceToPathMock).mockImplementationOnce(() => {
      throw new Error("nope");
    });

    await expect(
      duplicate({ type: "device", id: "device1", toPath: "t2/d0" }),
    ).rejects.toThrow("nope");

    expect(liveSet.call).toHaveBeenCalledWith("delete_track", 1);
  });

  it("refuses, in the caller's coordinates, a destination that does not exist", async () => {
    // Without this the temp device's id came back as a success, for a device
    // that the cleanup was about to delete.
    const { liveSet } = setupDeviceDuplicationMocks();

    vi.mocked(moveDeviceToPathMock).mockReturnValueOnce({
      outcome: "no-destination",
    });

    // The path handed to the move is t100 (shifted past the temp track); the
    // reason names the t99 the caller sent.
    await expect(
      duplicate({ type: "device", id: "device1", toPath: "t99" }),
    ).rejects.toThrow(
      't0/d0 (id device1) not copied — no destination at toPath "t99"',
    );
    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.anything(),
      "t100",
      expect.anything(),
      // The move reports failures in the caller's own coordinates, not t100's.
      "t99",
    );
    expect(liveSet.call).toHaveBeenCalledWith("delete_track", 1);
  });

  it("refuses a destination Live would not take the copy at", async () => {
    // The copy is still on the temp track, which the cleanup deletes, so
    // reporting its id named a device that no longer existed.
    const { liveSet } = setupDeviceDuplicationMocks();

    vi.mocked(moveDeviceToPathMock).mockReturnValueOnce({ outcome: "refused" });

    await expect(
      duplicate({ type: "device", id: "device1", toPath: "t2/d0" }),
    ).rejects.toThrow(
      'the copy of t0/d0 (id device1) could not be moved to "t2/d0"',
    );
    expect(liveSet.call).toHaveBeenCalledWith("delete_track", 1);
  });

  // The reason used to be a warning of its own, leaving the entry to say only
  // that the copy didn't move.
  it("puts the reason Live gave for the refusal in the entry", async () => {
    setupDeviceDuplicationMocks();

    vi.mocked(moveDeviceToPathMock).mockReturnValueOnce({
      outcome: "refused",
      reason:
        "the destination already has an instrument, and only one is allowed",
    });

    await expect(
      duplicate({ type: "device", id: "device1", toPath: "t2/d0" }),
    ).rejects.toThrow(
      'the copy of t0/d0 (id device1) could not be moved to "t2/d0": ' +
        "the destination already has an instrument, and only one is allowed",
    );
    expect(consoleMock.emitWarning).not.toHaveBeenCalled();
  });

  it("keeps the copies that worked when one destination fails", async () => {
    // Several copies whose mocked moves leave each on the temp track, which
    // Live deletes between copies, so the next temp track lands in its place.
    simulateMockDeletes();
    registerSourceWithTempDevice("device1");

    vi.mocked(moveDeviceToPathMock)
      .mockReturnValueOnce({ outcome: "moved" })
      .mockReturnValueOnce({ outcome: "refused" })
      .mockReturnValueOnce({ outcome: "moved" });

    const result = await duplicate({
      type: "device",
      id: "device1",
      toPath: "t2/d0, t3/d0, t4/d0",
    });

    // The bad destination in the middle keeps neither the copy before it nor
    // the one after it from being reported, and keeps its own slot between them.
    // The mocked moves leave each device on the temp track, which is deleted
    // by the time paths are read, so only the ids are there to check.
    expect(result).toStrictEqual([
      { id: "live_set/tracks/1/devices/1", detail: DEVICE_COPY_NOTE },
      {
        path: "t3/d0",
        ok: false,
        detail: 'the copy of t0/d1 (id device1) could not be moved to "t3/d0"',
      },
      { id: "live_set/tracks/1/devices/1", detail: DEVICE_COPY_NOTE },
    ]);
    expect(moveDeviceToPathMock).toHaveBeenCalledTimes(3);
    expect(consoleMock.emitWarning).not.toHaveBeenCalled();
  });

  it("reads a blank toPath as omitted, the way clips do", async () => {
    setupDeviceDuplicationMocks(1);

    const result = await duplicate({
      type: "device",
      id: "device1",
      toPath: "",
    });

    expect(result).toStrictEqual({
      id: "live_set/tracks/1/devices/1",
      path: "t1/d1",
      detail: DEVICE_COPY_NOTE,
    });
    // Omitted means "after the original on the source track".
    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.anything(),
      "t0/d2",
      expect.anything(),
      expect.any(String),
    );
  });

  it("refuses a toPath that was sent but names nothing", async () => {
    const { liveSet } = setupDeviceDuplicationMocks();

    await expect(
      duplicate({ type: "device", id: "device1", toPath: "," }),
    ).rejects.toThrow('invalid toPath "," - it names nothing');

    // Refused before anything was created.
    expect(liveSet.call).not.toHaveBeenCalledWith(
      "duplicate_track",
      expect.anything(),
    );
  });

  it("trims a single toPath instead of forwarding it raw", async () => {
    setupDeviceDuplicationMocks(1);

    await duplicate({ type: "device", id: "device1", toPath: "  t2/d0  " });

    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.anything(),
      "t3/d0",
      expect.anything(),
      expect.any(String),
    );
  });

  it("should not adjust non-track destination path (return/master)", async () => {
    setupDeviceDuplicationMocks();

    // Using a path that doesn't start with "t" should not be adjusted
    await duplicate({ type: "device", id: "device1", toPath: "rt0/d0" });

    // Should pass the path through unchanged (return track)
    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.anything(),
      "rt0/d0",
      expect.anything(),
      expect.any(String),
    );
  });

  it("should throw error for invalid device path without device segment", async () => {
    // Path with track but no device segment - triggers extractDevicePathWithinTrack error
    registerMockObject("device1", {
      path: livePath.track(0),
      type: "PluginDevice",
    });

    await expect(duplicate({ type: "device", id: "device1" })).rejects.toThrow(
      "cannot extract device path",
    );
  });

  it("should duplicate a device to multiple toPath destinations", async () => {
    setupDeviceDuplicationMocks(1);

    const result = await duplicate({
      type: "device",
      id: "device1",
      toPath: "t2/d0, t3/d0",
    });

    // Should call duplicateDevice twice (once per path)
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(2);
  });

  it("should duplicate a device from a multi-digit source track index", async () => {
    // extractRegularTrackIndex / extractDevicePathWithinTrack read the track
    // index with \d+; a \d-only match would read "12" as "1" and look for the
    // temp device on the wrong track, throwing "device not found".
    registerMockObject("device1", {
      path: livePath.track(12).device(0),
      type: "PluginDevice",
    });
    registerMockObject("live_set", { path: livePath.liveSet });
    registerPendingMockObject("live_set/tracks/13/devices/0", {
      path: livePath.track(13).device(0),
    });

    const result = await duplicate({ type: "device", id: "device1" });

    expect(result).toStrictEqual({
      id: "live_set/tracks/13/devices/0",
      path: "t13/d0",
      detail: DEVICE_COPY_NOTE,
    });
    // Default destination places the copy after the original on the source track.
    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.anything(),
      "t12/d1",
      expect.anything(),
      expect.any(String),
    );
  });

  it("should adjust a multi-digit destination track index after the source", async () => {
    // adjustTrackIndicesForTempTrack matches and rewrites the destination track
    // with \d+; a \d-only match would mangle "t12" into "t2"/"t132".
    registerMockObject("device1", {
      path: livePath.track(0).device(0),
      type: "PluginDevice",
    });
    registerMockObject("live_set", { path: livePath.liveSet });
    registerPendingMockObject("live_set/tracks/1/devices/0", {
      path: livePath.track(1).device(0),
    });

    await duplicate({ type: "device", id: "device1", toPath: "t12/d0" });

    // Temp track inserted at index 1 shifts t12 → t13.
    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.anything(),
      "t13/d0",
      expect.anything(),
      "t12/d0",
    );
  });

  it("should handle device path ending with chain segment (not device)", async () => {
    // When extractDevicePath returns a path that ends with a chain (not device),
    // it should use the fallback of returning the simplified path as-is
    // This tests the "return simplifiedPath" fallback in calculateDefaultDestination
    registerMockObject("device1", {
      path: livePath.track(0).device(0).chain(0),
      type: "PluginDevice",
    });
    registerMockObject("live_set", { path: livePath.liveSet });
    registerPendingMockObject("live_set/tracks/1/devices/0/chains/0", {
      path: livePath.track(1).device(0).chain(0),
    });

    const result = await duplicate({ type: "device", id: "device1" });

    expect(result).toBeDefined();
    // When last segment is "c0" (not "d"), use the simplified path as destination
    expect(moveDeviceToPathMock).toHaveBeenCalledWith(
      expect.anything(),
      "t0/d0/c0",
      expect.anything(),
      expect.any(String),
    );
  });

  // These were dropped in silence, so the caller read a copy inside the chain
  // as a timeline placement.
  it("refuses arrangement params on a device", async () => {
    setupDeviceDuplicationMocks(1);

    await expect(
      duplicate({
        type: "device",
        id: "device1",
        toPath: "t1/d0",
        arrangementStart: "5|1",
        arrangementLength: "4|0",
      }),
    ).rejects.toThrow(
      'arrangementStart is only for type "track", "scene" or "clip"',
    );
  });

  it("re-reads the source device for each destination", async () => {
    // A LiveAPI follows its path. The first copy lands in the source's own
    // container at or before its index, so Live shifts the source up one and
    // an object built before that now names whatever took its place.
    registerSourceWithTempDevice("src_device");
    registerPendingMockObject("live_set/tracks/1/devices/2", {
      path: livePath.track(1).device(2),
    });

    vi.mocked(moveDeviceToPathMock).mockImplementationOnce(() => {
      // The copy inserted at t0/d0 pushed the source from d1 to d2.
      registerMockObject("src_device", {
        path: livePath.track(0).device(2),
        type: "PluginDevice",
      });

      return { outcome: "moved" };
    });

    await duplicate({
      type: "device",
      id: "src_device",
      toPath: "t0/d0,t2/d0",
    });

    // The temp track mirrors the source track, so the copy the second
    // destination moves is the one at the source's CURRENT index.
    expect(vi.mocked(moveDeviceToPathMock).mock.calls[1]?.[0]).toHaveProperty(
      "_path",
      String(livePath.track(1).device(2)),
    );
  });

  it("stays quiet when no arrangement param was sent", async () => {
    setupDeviceDuplicationMocks(1);

    await duplicate({ type: "device", id: "device1", toPath: "t1/d0" });

    expect(consoleMock.emitWarning).not.toHaveBeenCalledWith(
      expect.stringContaining("has no arrangement position"),
    );
  });

  // A device slot holds one device, so the destinations are shared out across
  // the sources rather than broadcast to all of them.
  it("gives each source in a list its own share of toPath", async () => {
    mockNonExistentObjects();
    simulateMockDeletes();
    registerMockObject("device1", {
      path: livePath.track(0).device(0),
      type: "PluginDevice",
    });
    registerMockObject("device2", {
      path: livePath.track(2).device(0),
      type: "PluginDevice",
    });
    registerMockObject("live_set", { path: livePath.liveSet });
    registerPendingMockObject("live_set/tracks/1/devices/0", {
      path: livePath.track(1).device(0),
    });
    registerPendingMockObject("live_set/tracks/3/devices/0", {
      path: livePath.track(3).device(0),
    });

    const result = await duplicate({
      type: "device",
      id: "device1,device2",
      toPath: "t4/d0,t5/d0",
      name: "one,two",
    });

    // The mocked moves leave each device on its temp track, which is deleted
    // by the time paths are read, so only the ids are there to check.
    expect(result).toStrictEqual([
      { id: "live_set/tracks/1/devices/0", detail: DEVICE_COPY_NOTE },
      { id: "live_set/tracks/3/devices/0", detail: DEVICE_COPY_NOTE },
    ]);
    expect(
      vi.mocked(moveDeviceToPathMock).mock.calls.map((c) => c[3]),
    ).toStrictEqual(["t4/d0", "t5/d0"]);
  });
});

// A later copy inserted ahead of an earlier one pushes it along, so each copy's
// path is read once every copy has landed.
describe("duplicate - device copies pushed by later copies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    remoteScriptDown();
    registerMockObject("live_set", { path: livePath.liveSet });
  });

  /**
   * The mocked moves stand in for Live: the first lands copyA and puts the next
   * temp copy where the second turn looks for it; the second lands copyB and
   * pushes copyA along.
   * @param nextTemp - Where the second turn's temp copy sits
   * @param landings - Where each move leaves copyA and copyB
   */
  function mockTwoMoves(
    nextTemp: string,
    landings: [first: string, second: string, pushedFirst: string],
  ): void {
    vi.mocked(moveDeviceToPathMock)
      .mockImplementationOnce(() => {
        registerMockObject("copyA", { path: landings[0] });
        registerPendingMockObject("copyB", { path: nextTemp });

        return { outcome: "moved" };
      })
      .mockImplementationOnce(() => {
        registerMockObject("copyB", { path: landings[1] });
        registerMockObject("copyA", { path: landings[2] });

        return { outcome: "moved" };
      });
  }

  it("reports a copy where a later destination pushed it", async () => {
    registerMockObject("src", {
      path: livePath.track(0).device(3),
      type: "PluginDevice",
    });
    registerPendingMockObject("copyA", { path: livePath.track(1).device(3) });
    mockTwoMoves(String(livePath.track(1).device(3)), [
      String(livePath.track(1).device(2)),
      String(livePath.track(1).device(0)),
      String(livePath.track(1).device(3)),
    ]);

    expect(
      await duplicate({ type: "device", id: "src", toPath: "t1/d2,t1/d0" }),
    ).toStrictEqual([
      { id: "copyA", path: "t1/d3", detail: DEVICE_COPY_NOTE },
      { id: "copyB", path: "t1/d0", detail: DEVICE_COPY_NOTE },
    ]);
  });

  it("reports a copy where a later source's copy pushed it", async () => {
    registerMockObject("device1", {
      path: livePath.track(0).device(0),
      type: "PluginDevice",
      properties: { type: LIVE_API_DEVICE_TYPE_AUDIO_EFFECT },
    });
    registerMockObject("device2", {
      path: livePath.track(0).device(1),
      type: "PluginDevice",
      properties: { type: LIVE_API_DEVICE_TYPE_AUDIO_EFFECT },
    });
    registerPendingMockObject("copyA", { path: livePath.track(1).device(0) });
    mockTwoMoves(String(livePath.track(1).device(1)), [
      String(livePath.track(1).device(0)),
      String(livePath.track(1).device(0)),
      String(livePath.track(1).device(1)),
    ]);

    expect(
      await duplicate({
        type: "device",
        id: "device1,device2",
        toPath: "t1/d+,t1/d0",
      }),
    ).toStrictEqual([
      { id: "copyA", path: "t1/d1", detail: DEVICE_COPY_NOTE },
      { id: "copyB", path: "t1/d0", detail: DEVICE_COPY_NOTE },
    ]);
  });
});

// The device is where the caller asked once the move has landed, so whatever
// goes wrong after it is on that entry, and the other destinations still copy.
describe("duplicate - a device copy that landed before something failed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps a device whose name won't take, and still makes the others", async () => {
    const { liveSet, tempDevice } = setupDeviceDuplicationMocks();

    failOnSet(tempDevice, "name");

    const result = await duplicate({
      type: "device",
      id: "device1",
      toPath: "t2/d0,t3/d0",
      name: "A,B",
    });

    const detail = `the device was copied, but naming it failed: ${LIVE_FAILURE}; ${DEVICE_COPY_NOTE}`;

    expect(result).toStrictEqual([
      { id: "live_set/tracks/1/devices/0", path: "t2/d0", detail },
      { id: "live_set/tracks/1/devices/0", path: "t2/d0", detail },
    ]);
    expect(moveDeviceToPathMock).toHaveBeenCalledTimes(2);
    expect(liveSet.call).toHaveBeenCalledWith("delete_track", 1);
  });

  it("keeps a device whose temp track can't be deleted, and says the track is left", async () => {
    const { liveSet } = setupDeviceDuplicationMocks();

    liveSet.methods.delete_track = () => {
      throw new Error("Live is busy");
    };

    const result = await duplicate({
      type: "device",
      id: "device1",
      toPath: "t2/d0,t3/d0",
    });

    const detail = `the device was copied, but the temporary track copy at t1 couldn't be deleted: Live is busy; ${DEVICE_COPY_NOTE}`;

    expect(result).toStrictEqual([
      { id: "live_set/tracks/1/devices/0", path: "t2/d0", detail },
      { id: "live_set/tracks/1/devices/0", path: "t2/d0", detail },
    ]);
  });

  it("names the temp track a failed copy left behind in its reason", async () => {
    const { liveSet } = setupDeviceDuplicationMocks();

    liveSet.methods.delete_track = () => {
      throw new Error("Live is busy");
    };

    vi.mocked(moveDeviceToPathMock).mockReturnValueOnce({
      outcome: "refused",
    });

    await expect(
      duplicate({ type: "device", id: "device1", toPath: "t2/d0" }),
    ).rejects.toThrow(
      'could not be moved to "t2/d0"; the temporary track copy at t1 couldn\'t be deleted: Live is busy',
    );
  });
});
